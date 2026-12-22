import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const file = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const program = name => file(`assets/js/programs/${name}.js`);
const core = vm.runInNewContext(program('cmd-core') + '\nCommandCore', {});
const {pages, decode, encode, toHex, fromHex, findHex, holesFor, punch, interpret, nextCard, drawCard, parse, openDisk, openVi} = core;
// Values made in the other realm have other prototypes.
const plain = value => JSON.parse(JSON.stringify(value));
const is = (actual, expected, message) => assert.deepEqual(plain(actual), expected, message);

// The first lines of every page, right after the doctype.
const comment = `<!-- /JOAKIM MOLENI                     |
     |  # #     # #          #  #       |
     |## # # ### #        ##            |
     |0000000000000000000000#0##00000000|
     |#1#11111111111111111111111#1111111|
     |222#222222222222222222#22222222222|
     |333333333#33333333333333##33333333|
     |44444#4#44444444444444444444444444|
     |5555555555##55555555555#5555555555|
     |6#666666#666666666666#666666666666|
     |7777777777777777777777777777777777|
     |8888888888888888888888888888888888|
     |9999#9999999#9999999#9999999999999|
D3D6C7D6D540D6D7C5D96B40E6D6D9C440C9D540C3D6D3E4D4D5E240F2F160F2F7 -->`;

test('code page 1143 has the Swedish letters where a Swedish mainframe has them', () => {
  assert.equal(toHex(encode('ÅÄÖåäö')), '5B7B7CD0C06A');
  assert.equal(toHex(encode('éÉ€@#$§')), '79E05AEC63674A');
  assert.equal(decode([0x5b, 0x7b, 0x7c, 0xd0, 0xc0, 0x6a], '037'), '$#@}{¦');
  assert.equal(toHex(encode('Hej 2000')), 'C8859140F2F0F0F0');
});
test('both code pages are one to one and survive a round trip', () => {
  const ascii = Array.from({length: 95}, (_, i) => String.fromCharCode(32 + i)).join('');
  for (const [name, page] of Object.entries(pages)) {
    assert.equal(page.length, 0xff - 0x40);
    assert.equal(new Set(page).size, page.length);
    const text = ascii + 'ÅÄÖåäöéÉüß' + (name === '1143' ? '€' : '¤') + '\n';
    assert.equal(decode(encode(text, name), name), text);
  }
});
test('hex is read the ways people write it, and refused otherwise', () => {
  for (const text of ['C1C2', 'c1 c2', '0xC1 0xC2', "X'C1C2'"]) is(fromHex(text), [0xc1, 0xc2]);
  for (const text of ['', 'C1C', 'hej', 'C1G2']) assert.equal(fromHex(text), null);
});

test('letters are punched in zones and digits, and read back', () => {
  const row = {12: 0, 11: 1};
  const holes = (...rows) => rows.reduce((mask, name) => mask | 1 << (row[name] ?? name + 2), 0);
  is(punch('AJSZ5'), [holes(12, 1), holes(11, 1), holes(0, 2), holes(0, 9), holes(5)]);
  is(punch('-/&.,'), [holes(11), holes(0, 1), holes(12), holes(12, 3, 8), holes(0, 3, 8)]);
  // Å, Ä and Ö took the places of $, # and @ on the card as well.
  is(punch('ÅÄÖ'), [holes(11, 3, 8), holes(3, 8), holes(4, 8)]);
  const keys = Array.from({length: 0xbf}, (_, i) => i + 0x40).filter(byte => holesFor(byte) !== null).map(byte => decode([byte])).join('');
  assert.ok(keys.length > 60);
  assert.equal(interpret(punch(keys)), keys);
});
test('the next card follows Life across all four edges', () => {
  const blank = Array(12).fill(0);
  const bar = [...blank];
  bar[0] = 1 << 11 | 1 | 1 << 1;
  const turned = nextCard(bar);
  is(turned.map((column, x) => column && x), [0, 1, ...Array(9).fill(0), 11]);
  is([turned[11], turned[0], turned[1]], [1, 1, 1]);
  is(nextCard(turned), bar);
  is(nextCard(Array(12).fill(4095)), blank);
});

test('a line splits into pipes, conditions, files and arguments', () => {
  is(parse('type "min fil.txt" | find "a|b" /i >> ut.txt && echo klart'), [
    {join: '', pipe: [
      {name: 'type', tail: ' "min fil.txt" ', args: ['min fil.txt']},
      {name: 'find', tail: ' "a|b" /i ', args: ['a|b', '/i']}
    ], out: {path: 'ut.txt', append: true}},
    {join: '&&', pipe: [{name: 'echo', tail: ' klart', args: ['klart']}], out: null}
  ]);
  is(parse('cd..')[0].pipe[0], {name: 'cd', tail: '..', args: ['..']});
  is(parse('DIR/a')[0].pipe[0], {name: 'dir', tail: '/a', args: ['/a']});
  is(parse('echo 1 ^> 2')[0].pipe[0].tail, ' 1 > 2');
  is(parse('echo %user% %nej%', name => name === 'user' ? 'du' : undefined)[0].pipe[0].args, ['du', '%nej%']);
  is(parse(':q!')[0].pipe[0].name, ':q!');
  is(parse('   '), []);
  for (const line of ['| more', 'dir |', 'echo hej >', '&& dir', 'dir > a > b']) assert.equal(parse(line), null, line);
});

function disk() {
  const folder = (name, items, more) => ({name, dir: true, date: '2000-01-01 00:00', items, ...more});
  return openDisk(folder('', [
    folder('A', [{name: 'ONE.TXT', date: '', text: 'ett\ntvå\n'}, {name: 'TWO.TXT', date: '', text: '2'}, folder('B', [])]),
    folder('Ny mapp', [], {hidden: true}),
    {name: 'LOCK.SYS', date: '', bytes: 9, locked: true, hidden: true},
    {name: 'READ.ME', date: '', text: 'x', readonly: true}
  ]));
}
const code = expected => error => error.code === expected;

test('paths cannot leave the disk', () => {
  const d = disk();
  d.cd('a\\b');
  assert.equal(d.cwd, 'C:\\A\\B');
  d.cd('..\\..\\..\\..');
  assert.equal(d.cwd, 'C:\\');
  d.cd('C:/A/./B/../');
  assert.equal(d.cwd, 'C:\\A');
  d.cd('\\ny mapp');
  assert.equal(d.cwd, 'C:\\Ny mapp');
  assert.throws(() => d.cd('nope'), code('path'));
  assert.throws(() => d.cd('READ.ME'), code('path'));
  assert.throws(() => d.cd('D:\\'), code('drive'));
  assert.throws(() => d.cd('A:'), code('ready'));
  for (const name of ['__proto__', 'constructor', 'toString']) assert.throws(() => d.cd(name), code('path'));
});
test('files are written, copied, renamed and removed in memory only', async () => {
  const d = disk();
  d.write('A\\NY.TXT', 'hej');
  assert.equal(await d.read(d.find('a\\ny.txt').node), 'hej');
  assert.equal(await d.size(d.find('A\\ONE.TXT').node), 10);
  assert.equal(d.copy('A\\*.TXT', 'A\\B'), 3);
  is(d.glob('A\\B\\*.*').map(({node}) => node.name), ['ONE.TXT', 'TWO.TXT', 'NY.TXT']);
  d.write('A\\B\\ONE.TXT', 'annat');
  assert.equal(await d.read(d.find('A\\ONE.TXT').node), 'ett\ntvå\n');
  d.rename('A\\TWO.TXT', 'TRE.TXT');
  assert.throws(() => d.rename('A\\TRE.TXT', 'one.txt'), code('exists'));
  d.glob('A\\?RE.TXT').forEach(d.remove);
  assert.equal(d.find('A\\TRE.TXT').node, undefined);
  assert.throws(() => d.copy('A\\ONE.TXT', 'A\\ONE.TXT'), code('self'));
  assert.throws(() => d.write('READ.ME', ''), code('denied'));
  assert.throws(() => d.remove(d.find('LOCK.SYS')), code('inuse'));
  assert.throws(() => d.write('vad?.txt', ''), code('syntax'));
  d.makeDirectory('X\\Y\\Z');
  d.cd('X\\Y');
  assert.throws(() => d.remove(d.find('C:\\X')), code('inuse'));
  assert.throws(() => d.makeDirectory('Z'), code('exists'));
});
test('Tab offers names and keeps hidden ones to those who already know', () => {
  const d = disk();
  is(d.complete(''), ['A', 'READ.ME']);
  is(d.complete('n'), ['Ny mapp']);
  is(d.complete('a\\o'), ['a\\ONE.TXT']);
  is(d.complete('', {onlyDirs: true}), ['A']);
  is(d.complete('nope\\'), []);
});

const keys = (vi, ...list) => { for (const item of list) for (const key of item.length > 1 && /^[a-zåäö0-9:/!$^ ]+$/.test(item) ? item : [item]) vi.key(key); return vi; };
test('vim moves, inserts, deletes, repeats and undoes', () => {
  const vi = openVi('ett\ntvå\ntre\n', {name: 'A.TXT'});
  keys(vi, 'jx');
  assert.equal(vi.text, 'ett\nvå\ntre');
  keys(vi, 'u', 'i', 'xy', 'Enter', 'z', 'Escape');
  assert.equal(vi.text, 'ett\nxy\nztvå\ntre');
  assert.equal(vi.mode, 'normal');
  keys(vi, 'u');
  assert.equal(vi.text, 'ett\ntvå\ntre');
  assert.equal(vi.changed, false);
  keys(vi, 'gg', '2dd');
  assert.equal(vi.text, 'tre');
  keys(vi, 'p');
  assert.equal(vi.text, 'tre\nett\ntvå');
  keys(vi, 'gg', '$', 'a', '!', 'Escape', 'o', 'ny', 'Escape');
  assert.equal(vi.text, 'tre!\nny\nett\ntvå');
  keys(vi, 'G', '0', 'l');
  is([vi.row, vi.col], [3, 1]);
  keys(vi, 'jjjj', 'llll');
  is([vi.row, vi.col], [3, 2]);
  keys(vi, '/ny', 'Enter');
  is([vi.row, vi.col], [1, 0]);
  keys(vi, 'dd', 'u', 'Ctrl-R');
  assert.equal(vi.text, 'tre!\nett\ntvå');
  keys(openVi(''), 'dd', 'x', 'k', 'w', 'b', 'Backspace');
});
test('vim lets go when asked properly', () => {
  const saved = [];
  const open = more => openVi('a', {name: 'A.TXT', save: (name, text) => { saved.push([name, text]); return null; }, ...more});
  assert.ok(keys(open(), ':q', 'Enter').closed);
  const vi = keys(open(), 'i', 'b', 'Escape', ':q', 'Enter');
  assert.equal(vi.closed, false);
  assert.equal(vi.message, 'E37: No write since last change (add ! to override)');
  assert.ok(keys(vi, ':q!', 'Enter').closed);
  is(saved, []);
  assert.ok(keys(open(), 'x', ':wq', 'Enter').closed);
  assert.ok(keys(open(), 'Z', 'Z').closed);
  is(saved, [['A.TXT', '']]);
  assert.match(keys(open({readonly: true}), 'x', ':w', 'Enter').message, /^E45/);
  assert.match(keys(openVi(''), ':w', 'Enter').message, /^E32/);
  assert.match(keys(open(), ':nej', 'Enter').message, /^E492/);
  assert.match(keys(open(), 'Ctrl-C').message, /:qa!/);
});

test('the trail can be followed from the page source to the keypunch', () => {
  const lines = comment.split('\n');
  assert.ok(lines.length <= 14 && lines.every(line => line.length <= 72 && /^[ -~]*$/.test(line)));
  assert.equal((comment.match(/--/g) || []).length, 2, 'only the delimiters may hold a double hyphen');
  // 1. The last line is EBCDIC, and the prompt finds it without help.
  assert.equal(decode(fromHex(findHex(comment))), 'LOGON OPER, WORD IN COLUMNS 21-27');
  // 2. The card says more than what is printed on it.
  const card = lines.slice(1, 13).map(line => line.slice(6, 40));
  const holes = Array.from({length: 34}, (_, x) => card.reduce((mask, line, y) => mask | (line[x] === '#') << y, 0));
  const read = interpret(holes);
  assert.equal(read.slice(0, 13), 'JOAKIM MOLENI');
  assert.equal(drawCard(holes, 'JOAKIM MOLENI').split('\n').map((line, i) => (i ? '     ' : '<!-- ') + line).join('\n'), lines.slice(0, 13).join('\n'));
  // 3. The word is what the logon command compares with.
  const word = JSON.parse(program('cmd-commands').match(/const word = (\[.*?\]);/)[1]);
  is(punch(read.slice(20, 27)), word);
});
test('pages that carry the card carry the right one', () => {
  for (const name of ['index', 'about', 'projects', 'contact', 'resume']) {
    const source = file(name + '.html').replace(/\r\n/g, '\n');
    if (/^<!DOCTYPE html>\n<!--/i.test(source)) assert.ok(source.slice(source.indexOf('\n') + 1).startsWith(comment + '\n'), name);
  }
});

test('the disk tells the truth and every command answers', async () => {
  const context = vm.createContext({CommandCore: core, fetch: async path => ({ok: true, json: async () => JSON.parse(file(path)), text: async () => file(path)}), performance, console});
  vm.runInContext(program('cmd-disk') + program('cmd-commands') + '\nObject.assign(globalThis, {CommandDisk, CommandSet});', context);
  const data = JSON.parse(file('assets/data/resume-data.json'));
  for (const en of [false, true]) {
    const choose = (sv, english) => en ? english : sv;
    const d = openDisk(context.CommandDisk.contents(choose), value => Array.isArray(value) ? choose(...value) : value);
    const visit = async node => {
      if (node.dir) for (const item of node.items) await visit(item);
      else if (!node.locked) assert.ok((await d.read(node)).length, d.label(node));
    };
    await visit(d.directory('\\')[0]);
    const cv = await d.read(d.find('\\JOAKIM\\CV.TXT').node);
    for (const job of data.experience) assert.ok(cv.includes(job.company));
    for (const name of context.CommandSet.listed) assert.equal(typeof context.CommandSet.does[name], 'function', name);
  }
});
