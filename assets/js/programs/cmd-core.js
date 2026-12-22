// The parts of the command prompt that need no page: code pages, punched cards,
// command-line parsing, an in-memory disk and a very small vi.
const CommandCore = (() => {
  'use strict';

  // EBCDIC 0x40–0xFE. 1143 is what a Swedish or Finnish system uses (278 with a
  // euro sign). 037 is the American page. Most characters agree. Å, Ä and Ö do not.
  const pages = {
    1143: ' \xa0â{àáã}çñ§.<(+!&`êëèíîïìß€Å*);^-/Â#ÀÁÃ$ÇÑö,%_>?ø\\ÊËÈÍÎÏÌé:ÄÖ\'="Øabcdefghi«»ðýþ±°jklmnopqrªºæ¸Æ]µüstuvwxyz¡¿ÐÝÞ®¢£¥·©[¶¼½¾¬|¯¨´×äABCDEFGHI\xadô¦òóõåJKLMNOPQR¹û~ùúÿÉ÷STUVWXYZ²Ô@ÒÓÕ0123456789³ÛÜÙÚ',
    '037': ' \xa0âäàáãåçñ¢.<(+|&éêëèíîïìß!$*);¬-/ÂÄÀÁÃÅÇÑ¦,%_>?øÉÊËÈÍÎÏÌ`:#@\'="Øabcdefghi«»ðýþ±°jklmnopqrªºæ¸Æ¤µ~stuvwxyz¡¿ÐÝÞ®^£¥·©§¶¼½¾[]¯¨´×{ABCDEFGHI\xadôöòóõ}JKLMNOPQR¹ûüùúÿ\\÷STUVWXYZ²ÔÖÒÓÕ0123456789³ÛÜÙÚ'
  };
  const newline = 0x15;
  function decode(bytes, page = '1143') {
    return Array.from(bytes, byte => byte === newline || byte === 0x25 ? '\n' : pages[page][byte - 0x40] ?? '.').join('');
  }
  function encode(text, page = '1143') {
    return Array.from(text, char => {
      if (char === '\n') return newline;
      const at = pages[page].indexOf(char);
      return at < 0 ? 0x6f : at + 0x40; // 0x6F is the question mark in both.
    });
  }
  const toHex = bytes => bytes.map(byte => byte.toString(16).toUpperCase().padStart(2, '0')).join('');
  // Accepts C1C2, "C1 C2", 0xC1 and X'C1C2'.
  function fromHex(text) {
    const digits = text.replace(/0x/gi, '').replace(/^\s*x?'|'\s*$/gi, '').replace(/[\s,]/g, '');
    if (!digits || digits.length % 2 || /[^\da-f]/i.test(digits)) return null;
    return digits.match(/../g).map(pair => parseInt(pair, 16));
  }
  // The longest run of hex in a listing, so that a page can be piped straight in.
  function findHex(text) {
    const runs = (text.match(/\b(?:[\da-f]{2} ?){8,}(?![\da-f])/gi) || []).map(run => run.trim());
    return runs.sort((a, b) => b.length - a.length)[0] || null;
  }

  // A column of a card is twelve bits: rows 12, 11, 0, 1 … 9 from the top.
  const rows = 12;
  const digit = n => 1 << n + 2;
  const zones = [1, 2, 4, 0]; // 12, 11, 0 and no zone
  function holesFor(byte) {
    const high = byte >> 4, low = byte & 15;
    if (byte === 0x40) return 0;
    if (byte === 0x50) return 1;
    if (byte === 0x60) return 2;
    if (byte === 0x61) return 4 | digit(1);
    if (high >= 12 && low < 10 && (low || high === 15) && byte !== 0xe1) return zones[high - 12] | digit(low);
    if (high >= 4 && high < 8 && low >= 10 && byte !== 0x6a) return zones[high - 4] | digit(8) | digit(low - 8);
    return null; // The keypunch has no such key.
  }
  const readable = new Map();
  for (let byte = 0x40; byte < 0xff; byte++) {
    const holes = holesFor(byte);
    if (holes !== null) readable.set(holes, decode([byte]));
  }
  const punch = text => Array.from(text.toUpperCase(), char => pages[1143].includes(char) ? holesFor(encode(char)[0]) : null);
  const interpret = card => Array.from(card, column => readable.get(column) || ' ').join('');
  // Conway's rules on a card whose edges meet.
  function nextCard(card) {
    const width = card.length;
    return card.map((column, x) => {
      const near = [card[(x + width - 1) % width], column, card[(x + 1) % width]];
      let next = 0;
      for (let y = 0; y < rows; y++) {
        let count = 0;
        for (const side of near) for (const dy of [rows - 1, 0, 1]) count += side >> (y + dy) % rows & 1;
        const alive = column >> y & 1;
        if (count === 3 || (alive && count === 4)) next |= 1 << y; // The count includes the hole itself.
      }
      return next;
    });
  }
  function drawCard(card, printed = interpret(card)) {
    return ['/' + printed.padEnd(card.length) + '|', ...Array.from({length: rows}, (_, y) =>
      '|' + card.map(column => column >> y & 1 ? '#' : y > 1 ? y - 2 : ' ').join('') + '|')].join('\n');
  }

  // One line of input: name args | name args > file && name args
  function parse(line, env = () => undefined) {
    const source = line.replace(/%([^%\s]+)%/g, (whole, name) => env(name) ?? whole);
    const statements = [];
    let statement = {join: '', pipe: [], out: null};
    let text = '', quoted = false, target = null;
    const endCommand = () => {
      const raw = text.trim();
      if (target) {
        const [, path, rest] = raw.match(/^("[^"]*"|\S*)\s*(.*)$/);
        if (!path) return false;
        statement.out = {path: path.replace(/"/g, ''), append: target === '>>'};
        if (rest) return false;
        if (!statement.pipe.length) return false;
      } else {
        if (!raw) return false;
        statement.pipe.push(command(text));
      }
      text = '';
      return true;
    };
    for (let i = 0; i < source.length; i++) {
      const char = source[i];
      if (char === '^' && !quoted && i + 1 < source.length) { text += source[++i]; continue; }
      if (char === '"') quoted = !quoted;
      if (quoted || !'|&>'.includes(char)) { text += char; continue; }
      const double = source[i + 1] === char;
      if (double) i++;
      if (char === '|' && !double) {
        if (target || !endCommand()) return null;
      } else if (char === '>') {
        if (target || !endCommand()) return null;
        target = double ? '>>' : '>';
      } else {
        if (!endCommand()) return null;
        statements.push(statement);
        target = null;
        statement = {join: char + (double ? char : ''), pipe: [], out: null};
      }
    }
    if (!text.trim() && !target && !statement.pipe.length && !statement.join) return statements;
    if (!endCommand()) return statement.join === '&' && !text.trim() ? statements : null;
    statements.push(statement);
    return statements;
  }
  function command(text) {
    // cd.., cd\, dir/w and echo. need no space after the name.
    const [, name, tail] = text.trimStart().match(/^((?:cd|chdir|dir|md|mkdir|rd|rmdir|type|del|echo|cls|ver|vol)(?=[.\\/])|"[^"]*"|\S+)([^]*)$/i);
    const args = (tail.match(/(?:"[^"]*"?|[^\s"])+/g) || []).map(arg => arg.replace(/"/g, ''));
    return {name: name.replace(/"/g, '').toLowerCase(), tail, args};
  }

  class DiskError extends Error {
    constructor(code) { super(code); this.code = code; }
  }
  // Nodes: {name, date, dir, items, text | load | bytes, hidden, system, readonly,
  // locked, run, head}. name and text may be [Swedish, English].
  function openDisk(root, pick = value => Array.isArray(value) ? value[0] : value) {
    let cwd = [root];
    const label = node => pick(node.name);
    const names = node => [].concat(node.name).map(name => name.toLowerCase());
    const child = (dir, name) => dir.items.find(node => names(node).includes(name.toLowerCase()));
    const fail = code => { throw new DiskError(code); };
    const wildcard = pattern => new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\\\.\*/g, '.*').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');

    // Returns the chain of directories leading to the last name, and that name.
    function split(path) {
      const match = path.trim().match(/^(?:([a-z]):)?(.*)$/i);
      if (match[1] && match[1].toLowerCase() !== 'c') fail(/[ab]/i.test(match[1]) ? 'ready' : 'drive');
      const rest = match[2].replace(/\//g, '\\');
      let chain = rest.startsWith('\\') ? [root] : [...cwd];
      const parts = rest.split('\\').filter(Boolean);
      const last = parts.length && !/^\.+$/.test(parts.at(-1)) ? parts.pop() : null;
      for (const part of parts) {
        if (part === '.') continue;
        if (/^\.{2,}$/.test(part)) { chain = chain.slice(0, Math.max(1, chain.length - part.length + 1)); continue; }
        const next = child(chain.at(-1), part);
        if (!next?.dir) fail('path');
        chain.push(next);
      }
      return {chain, last};
    }
    const show = chain => 'C:\\' + chain.slice(1).map(label).join('\\');
    function find(path) {
      const {chain, last} = split(path);
      if (last === null) return {chain, last, node: chain.at(-1)};
      return {chain, last, node: child(chain.at(-1), last)};
    }
    function directory(path = '.') {
      const {chain, last, node} = find(path);
      if (!node?.dir) fail('path');
      return last === null ? chain : [...chain, node];
    }
    // Files matching a path that may end in a pattern.
    function glob(path, {all = false, dirs = false} = {}) {
      const {chain, last, node} = find(path);
      const dir = chain.at(-1);
      if (node && last) return [{chain, node}];
      if (last === null) return dir.items.filter(item => (all || !item.hidden) && (dirs || !item.dir)).map(item => ({chain, node: item}));
      if (!/[*?]/.test(last)) return [];
      const test = wildcard(last);
      return dir.items.filter(item => (all || !item.hidden) && (dirs || !item.dir) && test.test(label(item))).map(item => ({chain, node: item}));
    }
    const legal = name => name && name.length <= 64 && !/[<>:"/\\|?*]/.test(name) || fail('syntax');
    function stamp(now = new Date()) {
      const two = n => String(n).padStart(2, '0');
      return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}:${two(now.getMinutes())}`;
    }
    function write(path, text) {
      const {chain, last, node} = find(path);
      if (last === null || node?.dir) fail('denied');
      if (node?.locked) fail('inuse');
      if (node?.readonly) fail('denied');
      legal(last);
      const file = node || {name: last};
      for (const key of ['load', 'bytes', 'head', 'run']) delete file[key];
      Object.assign(file, {text, date: stamp()});
      if (!node) chain.at(-1).items.push(file);
      return file;
    }
    async function read(node) {
      if (node.dir) fail('denied');
      if (node.locked) fail('inuse');
      if (node.bytes !== undefined) return 'MZ\u2590\0\u2665\0\0\0\u2666\0\0\0  \0\0\u2555\0\0\0\n\u25ba\u2553\u00ba\u2568\0\u25bc!\u2555\u2514L!This program cannot be run in DOS mode.'.replace(/\0/g, ' ');
      return node.load ? node.load() : pick(node.text ?? '');
    }
    async function size(node) {
      if (node.dir) return 0;
      if (node.bytes !== undefined) return node.bytes;
      const text = await read(node);
      return text.length + (text.match(/\n/g) || []).length; // Lines end in CR LF.
    }
    function remove({chain, node}) {
      if (node.locked) fail('inuse');
      if (node.readonly) fail('denied');
      if (cwd.includes(node)) fail('inuse');
      const {items} = chain.at(-1);
      items.splice(items.indexOf(node), 1);
    }
    function makeDirectory(path) {
      const chain = split(path.match(/^(?:[a-z]:)?[\\/]?/i)[0]).chain;
      let made = false;
      for (const part of path.replace(/^[a-z]:/i, '').split(/[\\/]/).filter(Boolean)) {
        if (part === '.') continue;
        if (part === '..') { if (chain.length > 1) chain.pop(); continue; }
        legal(part);
        let next = child(chain.at(-1), part);
        if (next && !next.dir) fail('exists');
        if (!next) {
          next = {name: part, dir: true, items: [], date: stamp()};
          chain.at(-1).items.push(next);
          made = true;
        }
        chain.push(next);
      }
      if (!made) fail('exists');
    }
    function copy(from, to) {
      const sources = glob(from);
      if (!sources.length || sources.some(({node}) => node.dir)) fail('file');
      const target = to === undefined ? {node: cwd.at(-1)} : find(to);
      for (const {node} of sources) {
        const into = target.node?.dir ? target.node : target.chain.at(-1);
        const name = target.node?.dir ? label(node) : legal(target.last) && target.last;
        const existing = child(into, name);
        if (existing === node) fail('self');
        if (node.locked) fail('inuse');
        if (existing?.dir || existing?.readonly) fail('denied');
        if (existing) into.items.splice(into.items.indexOf(existing), 1);
        into.items.push({...node, name: target.node?.dir ? node.name : name, readonly: false});
      }
      return sources.length;
    }
    function rename(from, to) {
      const {chain, last, node} = find(from);
      if (!last || !node) fail('file');
      if (node.locked) fail('inuse');
      legal(to);
      const other = child(chain.at(-1), to);
      if (other && other !== node) fail('exists');
      node.name = to;
    }
    // What Tab offers for the word being typed.
    function complete(word, {onlyDirs = false} = {}) {
      const cut = Math.max(word.lastIndexOf('\\'), word.lastIndexOf('/'), word.lastIndexOf(':')) + 1;
      const head = word.slice(0, cut), tail = word.slice(cut).toLowerCase();
      let chain;
      try { chain = directory(head || '.'); } catch { return []; }
      return chain.at(-1).items.filter(node => (!node.hidden || tail) && (node.dir || !onlyDirs) && label(node).toLowerCase().startsWith(tail))
        .map(node => head + label(node)).sort((a, b) => a.localeCompare(b, 'sv'));
    }
    return {
      get cwd() { return show(cwd); },
      get chain() { return [...cwd]; },
      cd(path) { cwd = directory(path); },
      find, directory, glob, write, read, size, remove, makeDirectory, copy, rename, complete, label, show, child, wildcard,
      format() { root.items.length = 0; cwd = [root]; }
    };
  }

  // Messages stay in English, as they do for anyone who has seen them before.
  function openVi(text, {name = '', readonly = false, save = () => null} = {}) {
    const lines = text.split('\n');
    if (lines.length > 1 && lines.at(-1) === '') lines.pop();
    const vi = {
      lines, name, readonly, row: 0, col: 0, mode: 'normal', command: '', numbers: false, closed: false, changed: false,
      message: name ? `"${name}" ${text ? '' : '[New] '}${readonly ? '[readonly] ' : ''}${text ? lines.length : 0}L, ${text.length}B` : ''
    };
    let saved = lines.join('\n');
    let count = '', pending = '', register = null, lastSearch = '';
    let undo = [], redo = [], before = null;
    const line = () => vi.lines[vi.row];
    const snapshot = () => ({lines: [...vi.lines], row: vi.row, col: vi.col});
    const contents = () => vi.lines.join('\n');
    function clamp() {
      vi.row = Math.max(0, Math.min(vi.row, vi.lines.length - 1));
      vi.col = Math.max(0, Math.min(vi.col, line().length - (vi.mode === 'insert' ? 0 : 1)));
    }
    function change(action) {
      const old = snapshot();
      action();
      if (!vi.lines.length) { vi.lines = ['']; vi.message = '--No lines in buffer--'; }
      if (contents() !== old.lines.join('\n')) { undo.push(old); redo = []; }
    }
    function travel(from, to, message) {
      const state = from.pop();
      if (!state) { vi.message = message; return; }
      to.push(snapshot());
      Object.assign(vi, {lines: [...state.lines], row: state.row, col: state.col});
    }
    function insert(col) {
      before ??= snapshot();
      vi.mode = 'insert';
      vi.col = col;
      vi.message = '-- INSERT --';
    }
    function leaveInsert() {
      if (contents() !== before.lines.join('\n')) { undo.push(before); redo = []; }
      before = null;
      vi.mode = 'normal';
      vi.message = '';
      vi.col--;
    }
    function put(value) {
      vi.lines[vi.row] = line().slice(0, vi.col) + value + line().slice(vi.col);
      vi.col += value.length;
    }
    function insertKey(key) {
      if (key === 'Escape' || key === 'Ctrl-C' || key === 'Ctrl-[') leaveInsert();
      else if (key === 'Enter') {
        vi.lines.splice(vi.row, 1, line().slice(0, vi.col), line().slice(vi.col));
        vi.row++;
        vi.col = 0;
      } else if (key === 'Backspace') {
        if (vi.col) vi.lines[vi.row] = line().slice(0, --vi.col) + line().slice(vi.col + 1);
        else if (vi.row) {
          const rest = vi.lines.splice(vi.row--, 1)[0];
          vi.col = line().length;
          vi.lines[vi.row] += rest;
        }
      } else if (key === 'Delete') vi.lines[vi.row] = line().slice(0, vi.col) + line().slice(vi.col + 1);
      else if (key === 'Tab') put('    ');
      else if (key.length === 1) put(key);
      else move(key, 1);
    }
    function word(step) {
      const starts = [];
      vi.lines.forEach((value, row) => {
        if (!value) starts.push([row, 0]);
        for (const match of value.matchAll(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]+/gu)) starts.push([row, match.index]);
      });
      const here = ([row, col]) => row - vi.row || col - vi.col;
      const next = step > 0 ? starts.find(at => here(at) > 0) : starts.findLast(at => here(at) < 0);
      if (next) [vi.row, vi.col] = next;
      else if (step > 0) { vi.row = vi.lines.length - 1; vi.col = line().length; }
    }
    function move(key, times) {
      const by = {h: [0, -1], l: [0, 1], j: [1, 0], k: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowDown: [1, 0], ArrowUp: [-1, 0], Enter: [1, 0], ' ': [0, 1], Backspace: [0, -1]}[key];
      if (by) { vi.row += by[0] * times; vi.col += by[1] * times; }
      else if (key === 'w' || key === 'b') while (times--) word(key === 'w' ? 1 : -1);
      else if (key === '0' || key === 'Home') vi.col = 0;
      else if (key === '^') vi.col = line().search(/\S|$/);
      else if (key === '$' || key === 'End') vi.col = line().length;
      else return false;
      return true;
    }
    function search(value, step = 1) {
      if (!value) return;
      lastSearch = value;
      const total = vi.lines.length;
      for (let i = 0; i <= total; i++) {
        const row = (vi.row + step * i + total) % total;
        const from = step > 0 ? (i ? 0 : vi.col + 1) : (i ? Infinity : vi.col - 1);
        const at = step > 0 ? vi.lines[row].indexOf(value, from) : from < 0 ? -1 : vi.lines[row].lastIndexOf(value, from);
        if (at >= 0) { vi.row = row; vi.col = at; vi.message = '/' + value; return; }
      }
      vi.message = 'E486: Pattern not found: ' + value;
    }
    function store(target, force) {
      if (!target) { vi.message = 'E32: No file name'; return false; }
      if (readonly && target === vi.name && !force) { vi.message = "E45: 'readonly' option is set (add ! to override)"; return false; }
      const problem = save(target, contents(), force);
      if (problem) { vi.message = problem; return false; }
      vi.name = vi.name || target;
      saved = contents();
      vi.message = `"${target}" ${vi.lines.length}L, ${saved.length}B written`;
      return true;
    }
    function execute(input) {
      vi.message = '';
      const [, name, bang, argument] = input.trim().match(/^([a-z]*)(!?)\s*(.*)$/i);
      if (/^\d+$/.test(input.trim())) { vi.row = Number(input) - 1; vi.col = 0; }
      else if (['q', 'quit', 'qa', 'qall'].includes(name) && !argument) {
        if (contents() !== saved && !bang) vi.message = 'E37: No write since last change (add ! to override)';
        else vi.closed = true;
      } else if (['w', 'write'].includes(name)) store(argument || vi.name, !!bang);
      else if (['wq', 'x', 'xit', 'wqa', 'xa'].includes(name)) vi.closed = (name[0] === 'x' && contents() === saved) || store(argument || vi.name, !!bang);
      else if (name === 'set' && /^(no)?nu(mber)?$/.test(argument)) vi.numbers = !argument.startsWith('no');
      else if (['h', 'help'].includes(name)) vi.message = 'i insert  Esc back  x dd u  /find  :w  :q  :q!';
      else if (input.trim()) vi.message = 'E492: Not an editor command: ' + input.trim();
    }
    function commandKey(key) {
      if (key === 'Escape' || key === 'Ctrl-C') { vi.mode = 'normal'; vi.command = ''; }
      else if (key === 'Backspace') {
        vi.command = vi.command.slice(0, -1);
        if (!vi.command) vi.mode = 'normal';
      } else if (key === 'Enter') {
        const input = vi.command;
        vi.mode = 'normal';
        vi.command = '';
        if (input[0] === '/') search(input.slice(1) || lastSearch);
        else execute(input.slice(1));
      } else if (key.length === 1) vi.command += key;
    }
    function normalKey(key) {
      vi.message = '';
      if (key === 'Ctrl-C') { vi.message = 'Type  :qa!  and press <Enter> to abandon all changes and exit Vim'; count = pending = ''; return; }
      if (key === 'Escape') { count = pending = ''; return; }
      if (/^[1-9]$/.test(key) || (key === '0' && count)) { count = (count + key).slice(0, 4); return; }
      if ('dygZ'.includes(key) && !pending) { pending = key; return; }
      const chord = pending ? pending + key : '', given = count, times = Number(count) || 1;
      pending = count = '';
      if (chord === 'dd' || chord === 'yy') {
        register = {lines: vi.lines.slice(vi.row, vi.row + times)};
        if (chord === 'dd') change(() => { vi.lines.splice(vi.row, times); vi.col = 0; });
      } else if (chord === 'gg' || key === 'G') {
        vi.row = given ? times - 1 : chord ? 0 : vi.lines.length - 1;
        vi.col = 0;
      } else if (chord === 'ZZ') execute('x');
      else if (chord === 'ZQ') execute('q!');
      else if (chord) return;
      else if (key === ':' || key === '/') { vi.mode = 'command'; vi.command = key; }
      else if (key === 'i') insert(vi.col);
      else if (key === 'I') insert(line().search(/\S|$/));
      else if (key === 'a') insert(Math.min(vi.col + 1, line().length));
      else if (key === 'A') insert(line().length);
      else if (key === 'o' || key === 'O') {
        before = snapshot();
        if (key === 'o') vi.row++;
        vi.lines.splice(vi.row, 0, '');
        insert(0);
      } else if (key === 'x' || key === 'Delete') {
        if (!line()) return;
        register = {text: line().slice(vi.col, vi.col + times)};
        change(() => { vi.lines[vi.row] = line().slice(0, vi.col) + line().slice(vi.col + times); });
      } else if (key === 'D') change(() => { vi.lines[vi.row] = line().slice(0, vi.col); });
      else if (key === 'p' && register) change(() => {
        if (register.lines) { vi.lines.splice(++vi.row, 0, ...register.lines); vi.col = 0; }
        else { vi.col = Math.min(vi.col + 1, line().length); put(register.text); vi.col--; }
      });
      else if (key === 'u') travel(undo, redo, 'Already at oldest change');
      else if (key === 'Ctrl-R') travel(redo, undo, 'Already at newest change');
      else if (key === 'n' || key === 'N') lastSearch ? search(lastSearch, key === 'n' ? 1 : -1) : vi.message = 'E35: No previous regular expression';
      else move(key, times);
    }
    vi.key = key => {
      ({insert: insertKey, command: commandKey, normal: normalKey})[vi.mode](key);
      clamp();
      vi.changed = contents() !== saved;
      return vi;
    };
    Object.defineProperty(vi, 'text', {get: contents});
    return vi;
  }

  return {pages, decode, encode, toHex, fromHex, findHex, rows, holesFor, punch, interpret, nextCard, drawCard, parse, DiskError, openDisk, openVi};
})();
