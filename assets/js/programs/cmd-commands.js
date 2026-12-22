// The commands. Each gets the console and {args, tail, input, name}, and may
// return an error level. Nothing here touches the network or the real machine.
const CommandSet = (() => {
  'use strict';
  const {fromHex, toHex, findHex, encode, decode, punch} = CommandCore;
  const two = n => String(n).padStart(2, '0');
  const system = 'JM OS 2000 [Version 5.00.2195]';
  // The word on the card, kept the way the card keeps it.
  const word = [2050, 258, 20, 129, 36, 36, 9];
  const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);
  const flagsOf = args => {
    const flags = {}, rest = [];
    for (const arg of args) {
      const match = arg.match(/^\/([a-z])(?::\S*)?$/i);
      if (match) flags[match[1].toLowerCase()] = true;
      else rest.push(arg);
    }
    return {flags, rest};
  };

  const help = {
    attrib: ['Visar filattribut eller ändrar dem.\n\nATTRIB [+R|-R] [+H|-H] [fil]', 'Displays or changes file attributes.\n\nATTRIB [+R|-R] [+H|-H] [file]'],
    cd: ['Visar eller byter katalog.\n\nCD [katalog]\nCD ..\nCD \\', 'Displays or changes the directory.\n\nCD [directory]\nCD ..\nCD \\'],
    cls: ['Rensar skärmen. Ctrl+L gör samma sak.', 'Clears the screen. So does Ctrl+L.'],
    color: ['Byter färg på bakgrund och text.\n\nCOLOR [bt]\n\n0 svart     8 grå\n1 blå       9 ljusblå\n2 grön      A ljusgrön\n3 turkos    B ljusturkos\n4 röd       C ljusröd\n5 lila      D ljuslila\n6 gul       E ljusgul\n7 vit       F klarvit\n\nCOLOR 1F är lagom. COLOR utan tillägg ställer tillbaka.', 'Sets the background and text colours.\n\nCOLOR [bt]\n\n0 Black     8 Gray\n1 Blue      9 Light Blue\n2 Green     A Light Green\n3 Aqua      B Light Aqua\n4 Red       C Light Red\n5 Purple    D Light Purple\n6 Yellow    E Light Yellow\n7 White     F Bright White\n\nCOLOR 1F is about right. COLOR on its own restores the default.'],
    copy: ['Kopierar filer.\n\nCOPY källa [mål]\nCOPY CON fil    skriv filen direkt, avsluta med ^Z', 'Copies files.\n\nCOPY source [destination]\nCOPY CON file   type the file straight in, end with ^Z'],
    del: ['Tar bort filer. Det finns ingen papperskorg härifrån.\n\nDEL fil', 'Deletes files. There is no Recycle Bin from here.\n\nDEL file'],
    dir: ['Visar vad som finns i en katalog.\n\nDIR [katalog] [/W] [/B] [/A]\n\n/W  flera i bredd\n/B  bara namn\n/A  allt, även det dolda', 'Lists what is in a directory.\n\nDIR [directory] [/W] [/B] [/A]\n\n/W  wide\n/B  names only\n/A  everything, hidden files included'],
    ebcdic: ['Läser hex som EBCDIC, eller skriver text som hex.\n\nEBCDIC C8C5D1\nEBCDIC fil\nEBCDIC /E text\n/037  den amerikanska teckentabellen\n\nAnnars gäller 1143, som är 278 med eurotecken. Å är 5B, Ä 7B och Ö 7C.\nI 037 är samma tre byte $, # och @. Det har hänt förut.\n\nTar emot från andra kommandon: type fil.txt | ebcdic', 'Reads hex as EBCDIC, or writes text as hex.\n\nEBCDIC C8C5D1\nEBCDIC file\nEBCDIC /E text\n/037  the American code page\n\nThe default is 1143, which is 278 with a euro sign. Å is 5B, Ä 7B and Ö 7C.\nIn 037 those three bytes are $, # and @. It has happened before.\n\nTakes a pipe: type file.txt | ebcdic'],
    echo: ['Skriver ut text.\n\nECHO text\nECHO text > fil.txt', 'Prints text.\n\nECHO text\nECHO text > file.txt'],
    exit: ['Stänger fönstret.', 'Closes the window.'],
    find: ['Letar efter en text. Citattecknen är inte valfria.\n\nFIND "text" [fil] [/I] [/N] [/V] [/C]', 'Searches for text. The quotes are not optional.\n\nFIND "text" [file] [/I] [/N] [/V] [/C]'],
    findstr: ['Letar efter något av flera ord. Citattecknen är valfria här.\n\nFINDSTR "ord ord" [fil] [/I] [/N]', 'Searches for any of several words. Here the quotes are optional.\n\nFINDSTR "word word" [file] [/I] [/N]'],
    format: ['Formaterar en disk.\n\nFORMAT C:\n\nDen frågar först.', 'Formats a disk.\n\nFORMAT C:\n\nIt does ask first.'],
    hollerith: ['Ett hålkort har tolv rader. Överst två utan tryckt siffra, 12 och 11.\nSedan 0 till 9. Ett tecken per kolumn.\n\nA–I   rad 12 och 1–9\nJ–R   rad 11 och 1–9\nS–Z   rad 0  och 2–9\n0–9   en rad räcker', 'A punched card has twelve rows. The top two, 12 and 11, carry no printed digit.\nThen come 0 to 9. One character per column.\n\nA–I   row 12 and 1–9\nJ–R   row 11 and 1–9\nS–Z   row 0  and 2–9\n0–9   one row will do'],
    logon: ['Loggar på.\n\nLOGON användarnamn\n\nNamnen står inte här. Källkoden till sidan är pratsammare:\ntype C:\\INETPUB\\WWWROOT\\INDEX.HTM', 'Logs you on.\n\nLOGON userid\n\nThe names are not listed here. The page source is more talkative:\ntype C:\\INETPUB\\WWWROOT\\INDEX.HTM'],
    md: ['Skapar en katalog.\n\nMD katalog', 'Creates a directory.\n\nMD directory'],
    more: ['Visar en sida i taget. Q avbryter.\n\nMORE fil\nTYPE fil | MORE', 'Shows one page at a time. Q quits.\n\nMORE file\nTYPE file | MORE'],
    path: ['Visar eller ändrar var program söks.\n\nPATH [katalog;katalog]', 'Displays or sets where programs are looked for.\n\nPATH [directory;directory]'],
    ping: ['Frågar om någon är hemma.\n\nPING portfolio [-t]', 'Asks whether anyone is home.\n\nPING portfolio [-t]'],
    prompt: ['Ändrar prompten.\n\nPROMPT $P$G\n\n$P katalog   $G >   $L <   $B |   $Q =\n$T klockan   $D datum   $_ ny rad   $S mellanslag', 'Changes the prompt.\n\nPROMPT $P$G\n\n$P directory   $G >   $L <   $B |   $Q =\n$T time   $D date   $_ new line   $S space'],
    rd: ['Tar bort en katalog.\n\nRD katalog [/S] [/Q]\n\n/S  med innehåll\n/Q  utan att fråga', 'Removes a directory.\n\nRD directory [/S] [/Q]\n\n/S  contents and all\n/Q  without asking'],
    ren: ['Byter namn på en fil.\n\nREN gammalt nytt', 'Renames a file.\n\nREN old new'],
    set: ['Visar eller ändrar variabler.\n\nSET [namn=[värde]]\nECHO %namn%', 'Displays or sets variables.\n\nSET [name=[value]]\nECHO %name%'],
    shutdown: ['Stänger av datorn.', 'Shuts down the computer.'],
    start: ['Öppnar ett program eller en sida här på datorn.\n\nSTART cv | projekt | om | kontakt | skrivbord\nSTART asm | minsvep | rally | periapsis | winamp | mirc | notepad', 'Opens a program or a page on this computer.\n\nSTART cv | projects | about | contact | desktop\nSTART asm | mines | rally | periapsis | winamp | mirc | notepad'],
    title: ['Ändrar fönstrets rubrik.\n\nTITLE text', 'Sets the window title.\n\nTITLE text'],
    tracert: ['Visar vägen till en dator.\n\nTRACERT portfolio', 'Shows the way to a computer.\n\nTRACERT portfolio'],
    tree: ['Ritar katalogträdet.\n\nTREE [katalog] [/F]\n\n/F  med filer', 'Draws the directory tree.\n\nTREE [directory] [/F]\n\n/F  include files'],
    type: ['Visar vad som står i en fil.\n\nTYPE fil', 'Displays the contents of a file.\n\nTYPE file'],
    vim: ['Redigerar en fil.\n\nVIM [fil]\n\nh j k l  flytta      i a o  skriv      Esc  sluta skriva\nx dd     ta bort     u      ångra      /    sök\n:w       spara       :q     gå ut', 'Edits a file.\n\nVIM [file]\n\nh j k l  move        i a o  insert     Esc  stop inserting\nx dd     delete      u      undo       /    search\n:w       save        :q     get out']
  };
  const groups = [
    [['Filer', 'Files'], 'dir cd type more tree find findstr copy ren del md rd attrib vim'],
    [['Datorn', 'Computer'], 'ver vol mem set path date time systeminfo tasklist whoami format shutdown'],
    [['Nät', 'Network'], 'ping tracert ipconfig'],
    [['Fönstret', 'Window'], 'start echo ebcdic color title prompt cls logon exit']
  ];

  const abends = {
    s0c1: ['Operation exception. Hoppet gick till något som inte är kod.', 'Operation exception. The branch landed on something that isn’t code.'],
    s0c4: ['Protection exception. Fråga basregistret först.', 'Protection exception. Ask the base register first.'],
    s0c7: ['Data exception. Det var mellanslag i fältet. Assemblerbänken har ett eget exempel: start asm', 'Data exception. The field was full of spaces. The Assembler Bench has one of its own: start asm'],
    s222: ['Operatören avbröt jobbet. Operatören hade sina skäl.', 'The operator cancelled the job. The operator had reasons.'],
    s322: ['Jobbet fick slut på tid. Antingen är slingan för lång eller så är TIME för kort.', 'The job ran out of time. Either the loop is too long or TIME is too short.'],
    s806: ['Modulen hittades inte. Titta i STEPLIB.', 'Module not found. Look in STEPLIB.'],
    sd37: ['Utrymmet tog slut. SPACE=(TRK,1) verkade rimligt just då.', 'Out of space. SPACE=(TRK,1) seemed reasonable at the time.']
  };
  const dayTime = () => { const now = new Date(); return `${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`; };
  const longDate = (con, date = new Date()) => con.t(
    `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`,
    `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()}`);
  const number = (con, value) => String(value).replace(/\B(?=(\d{3})+$)/g, con.t(' ', ','));
  const noFile = con => { con.out(con.t('Det går inte att hitta filen.', 'The system cannot find the file specified.')); return 1; };
  const syntax = con => { con.out(con.t('Syntaxen för kommandot är felaktig.', 'The syntax of the command is incorrect.')); return 1; };
  const moose = `   \\
    \\    |\\__/|_        _|\\__/|
     \\   \\_     \\______/     _/
           \\____  o  o  ____/
                \\|    |/
                 |    |_________
                 |    |         \\
                 (_''_)          |'
                    ~ |  _____   |
                      | |     | ||
                      |_|     |_||`;
  const train = `    __________________________   __________________________
   /  __  __  | |  __  __  |  |-|  |  __  __  | |  __  __  \\
  /  |__||__| | | |__||__| |  |-|  | |__||__| | | |__||__|  \\
 |____________|_|__________|__|-|__|__________|_|____________|
     (o)-(o)        (o)-(o)       (o)-(o)        (o)-(o)`;

  async function dir(con, {args}) {
    const {disk} = con, {flags, rest} = flagsOf(args);
    const path = rest[0] || '.';
    const at = disk.find(path), inside = at.node?.dir;
    const chain = inside ? disk.directory(path) : at.chain;
    const items = (inside ? chain.at(-1).items.filter(item => flags.a || !item.hidden) : disk.glob(path, {all: flags.a, dirs: true}).map(hit => hit.node))
      .sort((a, b) => disk.label(a).localeCompare(disk.label(b), 'sv'));
    if (flags.b) { items.forEach(item => con.out(disk.label(item))); return items.length ? 0 : noFile(con); }
    volume(con);
    con.out('\n ' + con.t('Innehåll i katalogen ', 'Directory of ') + disk.show(chain) + '\n');
    if (!items.length && !inside) return noFile(con);
    const sizes = await Promise.all(items.map(item => item.locked ? item.bytes : disk.size(item).catch(() => 0)));
    if (flags.w) {
      const names = items.map(item => item.dir ? `[${disk.label(item)}]` : disk.label(item));
      const width = Math.max(...names.map(name => name.length), 1) + 2, across = Math.max(1, Math.floor(con.columns / width));
      for (let i = 0; i < names.length; i += across) con.out(names.slice(i, i + across).map(name => name.padEnd(width)).join('').trimEnd());
    } else {
      const row = (date, size, name) => {
        const [day, time] = date.split(' ');
        con.out(`${con.t(day, day.split('-').reverse().join('/'))}  ${con.columns < 50 ? '' : time + '  '}${size ?? '  <DIR>    '}  ${name}`);
      };
      if (inside && chain.length > 1) for (const dots of ['.', '..']) row(chain.at(-1).date, null, dots);
      items.forEach((item, i) => row(item.date, item.dir ? null : number(con, sizes[i]).padStart(11), disk.label(item)));
    }
    const files = items.filter(item => !item.dir).length, used = sizes.reduce((sum, size) => sum + size, 0);
    con.out(con.t(`${String(files).padStart(8)} fil(er) ${number(con, used).padStart(13)} byte`, `${String(files).padStart(8)} File(s) ${number(con, used).padStart(13)} bytes`));
    con.out(con.t(`${String(items.length - files).padStart(8)} katalog(er) ${number(con, con.free()).padStart(9)} byte ledigt`, `${String(items.length - files).padStart(8)} Dir(s) ${number(con, con.free()).padStart(14)} bytes free`));
    const quote = name => /\s/.test(name) ? `"${name}"` : name;
    con.suggest([...(chain.length > 1 ? ['cd ..'] : []), ...items.filter(item => !item.locked).map(item =>
      (item.dir ? 'cd ' : item.run ? '' : 'type ') + quote(disk.label(item)))]);
  }
  function volume(con) {
    con.out(con.t(` Volymen i enhet C är MOLENI\n Volymens serienummer är D4D6-D3C5`, ` Volume in drive C is MOLENI\n Volume Serial Number is D4D6-D3C5`));
  }
  function tree(con, {args}) {
    const {disk} = con, {flags, rest} = flagsOf(args);
    const chain = disk.directory(rest[0] || '.');
    con.out(con.t('Mapparna på volymen MOLENI', 'Folder PATH listing for volume MOLENI'));
    con.out(chain.length > 1 ? disk.show(chain) : 'C:.');
    const visit = (dir, indent) => {
      const seen = dir.items.filter(item => !item.hidden), folders = seen.filter(item => item.dir);
      if (flags.f) for (const item of seen) if (!item.dir) con.out(indent + (folders.length ? '│   ' : '    ') + disk.label(item));
      folders.forEach((item, i) => {
        const last = i === folders.length - 1;
        con.out(indent + (last ? '└───' : '├───') + disk.label(item));
        visit(item, indent + (last ? '    ' : '│   '));
      });
    };
    visit(chain.at(-1), '');
  }
  async function type(con, {args, input}) {
    if (!args.length) { if (input === null) return syntax(con); con.out(input); return; }
    for (const path of args) {
      const hits = con.disk.glob(path);
      if (!hits.length) return noFile(con);
      for (const {node} of hits) {
        const text = await con.disk.read(node), lines = text.replace(/\n$/, '').split('\n');
        if (args.length > 1 || hits.length > 1) con.out(`\n${con.disk.label(node)}\n`);
        const head = con.piped ? undefined : node.head;
        con.out(lines.slice(0, head).join('\n'));
        if (head < lines.length) {
          con.note(con.t(`\n${lines.length - node.head} rader till. Allt syns med vim.`, `\n${lines.length - node.head} more lines. vim shows all of them.`));
          con.suggest(['help ebcdic', 'help logon', 'dir']);
        }
      }
    }
  }
  async function more(con, {args, input}) {
    let text = input;
    if (args[0]) {
      const [hit] = con.disk.glob(args[0]);
      if (!hit) return noFile(con);
      text = await con.disk.read(hit.node);
    }
    if (text === null) return syntax(con);
    const lines = text.replace(/\n$/, '').split('\n');
    for (let i = 0; i < lines.length; i += 20) {
      con.out(lines.slice(i, i + 20).join('\n'));
      if (i + 20 < lines.length && /^q$/i.test(await con.ask(con.t('-- Mer --', '-- More --'), {key: true}))) return;
    }
  }
  async function search(con, {args, tail, input, name}) {
    const strict = name === 'find';
    const {flags, rest} = flagsOf(args.map(arg => name === 'grep' ? arg.replace(/^-([a-z])$/i, '/$1') : arg));
    if (strict && !/"[^"]*"/.test(tail)) { con.out(con.t('FIND: Felaktigt parameterformat', 'FIND: Parameter format not correct')); return 2; }
    const [needle, ...paths] = rest;
    if (needle === undefined || (!paths.length && input === null)) return syntax(con);
    const fold = text => flags.i ? text.toLowerCase() : text;
    const words = (strict ? [needle] : needle.split(' ').filter(Boolean)).map(fold);
    const sources = paths.length ? paths.flatMap(path => con.disk.glob(path)) : [null];
    if (!sources.length) return noFile(con);
    let total = 0;
    for (const source of sources) {
      const label = source && con.disk.label(source.node).toUpperCase();
      const lines = (source ? await con.disk.read(source.node) : input).split('\n');
      const hits = lines.map((line, i) => [line, i + 1]).filter(([line]) => words.some(word => fold(line).includes(word)) !== !!flags.v);
      total += hits.length;
      if (strict && source) con.out('\n---------- ' + label + (flags.c ? ': ' + hits.length : ''));
      else if (flags.c) con.out(String(hits.length));
      if (!flags.c) for (const [line, at] of hits) con.out((!strict && sources.length > 1 ? label + ':' : '') + (flags.n ? (strict ? `[${at}]` : at + ':') : '') + line);
    }
    return total ? 0 : 1;
  }
  async function ebcdic(con, {args, tail, input}) {
    const table = args.some(arg => arg === '/037') ? '037' : '1143';
    const text = tail.replace(/(^|\s)\/(037|1143|278)(?=\s|$)/g, ' ').trim();
    if (/^\/e\b/i.test(text)) {
      const plain = text.slice(2).trim();
      if (!plain) return syntax(con);
      con.out(toHex(encode(plain, table)).replace(/(..)(?=.)/g, plain.length > 24 ? '$1' : '$1 '));
      return;
    }
    let bytes = text ? fromHex(text) : null;
    if (!bytes && text) {
      const [hit] = con.disk.glob(text.replace(/"/g, ''));
      if (hit) input = await con.disk.read(hit.node);
    }
    if (!bytes && input) bytes = fromHex(findHex(input) || '');
    if (bytes) { con.out(decode(bytes, table)); return; }
    con.out(text || input ? con.t('Det där är inte hex. Två tecken per byte, 0–9 och A–F.', 'That isn’t hex. Two characters a byte, 0–9 and A–F.') : con.t(...help.ebcdic));
    return 1;
  }
  const months = 'JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER'.split(' ');
  function tso(con, call) {
    const [command] = call.args;
    if (!command) return logon(con, call);
    if (/^logon$/i.test(command)) return logon(con, {args: call.args.slice(1)});
    if (!/^time$/i.test(command)) { con.out(`IKJ56500I COMMAND ${command.toUpperCase()} NOT FOUND`); return 12; }
    const now = new Date();
    con.out(`IKJ56650I TIME-${[now.getHours() % 12 || 12, now.getMinutes(), now.getSeconds()].map(two).join(':')} ${now.getHours() < 12 ? 'AM' : 'PM'}. CPU-00:00:00 SERVICE-0 SESSION-${new Date(performance.now()).toISOString().slice(11, 19)} ${months[now.getMonth()]} ${now.getDate()},${now.getFullYear()}`);
  }
  async function logon(con, {args}) {
    let [user, answer] = args.join(' ').match(/[^\s/,]+/g) || [];
    user ??= (await con.ask('IKJ56700A ENTER USERID - ')).trim();
    if (!user) return 1;
    if (user.toUpperCase() !== 'OPER') { con.out(`IKJ56420I USERID ${user.toUpperCase().slice(0, 8)} NOT AUTHORIZED TO USE TSO`); return 8; }
    answer ??= await con.ask(con.t('Kortet, kolumn 21–27: ', 'The card, columns 21–27: '));
    if (!same(punch(answer.trim()), word)) {
      con.out('IKJ56421I PASSWORD NOT AUTHORIZED FOR USERID');
      con.out(con.t('Kortet är tryckt till och med kolumn 13. Resten står bara i hålen. Se help hollerith.', 'The card is printed up to column 13. The rest is only in the holes. See help hollerith.'));
      con.suggest(['help hollerith', 'type C:\\INETPUB\\WWWROOT\\INDEX.HTM', 'logon oper']);
      return 8;
    }
    const now = new Date();
    con.out(`IKJ56455I OPER LOGON IN PROGRESS AT ${dayTime()} ON ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`);
    con.found('ebcdic');
    con.unlock();
    con.out(con.t('Stansen står i C:\\029. Den är fortfarande varm.', 'The keypunch is in C:\\029. It’s still warm.'));
    await con.wait(1400);
    con.disk.cd('C:\\029');
    await con.punch('ROSETTA');
    con.suggest([con.t('stans', 'punch'), 'dir', con.t('type läsmig.txt', 'type readme.txt')]);
  }
  async function confirm(con, question) {
    const yes = con.t('j', 'y'), no = 'n';
    for (;;) {
      const answer = (await con.ask(`${question} (${yes.toUpperCase()}/N)? `, {choices: [yes, no]})).trim().toLowerCase();
      if (answer[0] === yes || answer[0] === 'y') return true;
      if (answer[0] === no) return false;
    }
  }
  async function format(con, {args}) {
    if (!/^c:?\\?$/i.test(args[0] || '')) return args[0] ? con.fault('ready') : syntax(con);
    con.out(con.t('VARNING! ALLA DATA PÅ HÅRDDISKENHETEN C:\nKOMMER ATT FÖRSVINNA.', 'WARNING, ALL DATA ON NON-REMOVABLE DISK\nDRIVE C: WILL BE LOST!'));
    if (!await confirm(con, con.t('Fortsätta formateringen', 'Proceed with Format'))) return 1;
    con.out(con.t('Formaterar 2048 MB', 'Formatting 2048M'));
    const progress = con.live();
    for (let i = 0; i <= 100; i += 4) {
      progress(con.t(`${i} procent färdigt.`, `${i} percent completed.`));
      await con.wait(i === 96 ? 900 : 55);
    }
    con.disk.format();
    con.out(con.t('Formateringen är klar.\n\nDisken är tom. En kopia läses in när fönstret öppnas nästa gång.', 'Format complete.\n\nThe disk is empty. A copy is read back the next time the window opens.'));
  }
  async function ping(con, {args}) {
    const forever = args.some(arg => /^[-/]t$/i.test(arg)), host = args.find(arg => !/^[-/]/.test(arg));
    if (!host) { con.out(con.t(...help.ping)); return 1; }
    if (!/^(localhost|127(\.\d{1,3}){3}|portfolio(\.moleni\.se)?)$/i.test(host)) {
      con.out(con.t(`Okänd värd ${host}.`, `Unknown host ${host}.`));
      con.note(con.t('Nätverkskabeln är inte i. Det är med flit.', 'The network cable is not plugged in. That is deliberate.'));
      return 1;
    }
    con.out(con.t(`\nSkickar signaler till ${host} [127.0.0.1] med 32 byte data:\n`, `\nPinging ${host} [127.0.0.1] with 32 bytes of data:\n`));
    let sent = 0;
    const count = forever ? 600 : 4;
    while (sent < count) {
      con.out(con.t('Svar från 127.0.0.1: byte=32 tid<10ms TTL=128', 'Reply from 127.0.0.1: bytes=32 time<10ms TTL=128'));
      if (++sent < count) await con.wait(forever ? 1000 : 500);
    }
    con.out(con.t(`\nPing-statistik för 127.0.0.1:\n    Paket: Skickade = ${sent}, Mottagna = ${sent}, Förlorade = 0 (0 %)`, `\nPing statistics for 127.0.0.1:\n    Packets: Sent = ${sent}, Received = ${sent}, Lost = 0 (0% loss)`));
  }
  async function tracert(con, {args}) {
    const host = args.find(arg => !/^[-/]/.test(arg));
    if (!/^(localhost|127(\.\d{1,3}){3}|portfolio(\.moleni\.se)?)$/i.test(host || '')) {
      con.out(host ? con.t(`Det går inte att matcha målsystemnamnet ${host}.`, `Unable to resolve target system name ${host}.`) : con.t(...help.tracert));
      return 1;
    }
    con.out(con.t(`\nSpårar vägen till ${host} [127.0.0.1]\növer högst 30 hopp:\n`, `\nTracing route to ${host} [127.0.0.1]\nover a maximum of 30 hops:\n`));
    const hops = [['<10', 'startmenyn', 'start-menu'], ['<10', 'skrivbordet', 'desktop'], ['*', 'kaffemaskinen', 'coffee-machine'], ['<10', host + ' [127.0.0.1]', host + ' [127.0.0.1]']];
    for (const [i, [ms, sv, en]] of hops.entries()) {
      await con.wait(ms === '*' ? 1500 : 450);
      con.out(`${String(i + 1).padStart(3)}  ${(ms === '*' ? '   *   ' : ' <10 ms').repeat(con.columns < 50 ? 1 : 3)}  ${ms === '*' ? con.t('Begäran gjorde timeout. ', 'Request timed out. ') + `(${con.t(sv, en)})` : con.t(sv, en)}`);
    }
    con.out(con.t('\nSpårningen är klar. Du var redan framme.', '\nTrace complete. You were already there.'));
  }
  async function commute(con) {
    const lines = train.split('\n'), width = Math.max(...lines.map(line => line.length));
    const draw = con.live(true), space = con.columns;
    const shifted = at => lines.map(line => at >= 0 ? (' '.repeat(at) + line).slice(0, space).trimEnd() : line.slice(-at, -at + space)).join('\n');
    if (con.still) draw(shifted(0));
    else {
      for (let at = space - 1; at > -width; at -= 2) { draw(shifted(at)); await con.wait(45); }
      draw('');
    }
    con.out(con.t('Ej i trafik. Nästa: 14 min.\nMenade du dir?', 'Not in service. Next: 14 min.\nDid you mean dir?'));
  }
  async function git(con, {args}) {
    const [verb] = args;
    if (verb === 'status') con.out(con.t('På grenen main\ninget att checka in, arbetskatalogen är ren', 'On branch main\nnothing to commit, working tree clean'));
    else if (verb === 'blame') {
      const [hit] = con.disk.glob(args[1] || 'C:\\INETPUB\\WWWROOT\\INDEX.HTM');
      if (!hit) return noFile(con);
      const lines = (await con.disk.read(hit.node)).split('\n').slice(0, 5);
      lines.forEach((line, i) => con.out(`(Joakim Moléni ${i + 1}) ${line}`.slice(0, Math.max(40, con.columns))));
      con.note(con.t('Och så vidare. Det är samma namn hela vägen ned.', 'And so on. It’s the same name all the way down.'));
    } else if (verb === 'log') con.out(con.t('Den finns på riktigt: github.com/joakimmoleni/portfolio', 'There is a real one: github.com/joakimmoleni/portfolio'));
    else if (verb === 'push') { con.out(new Date().getDay() === 5 ? con.t('Det är fredag.', 'It’s Friday.') : 'Everything up-to-date'); return new Date().getDay() === 5 ? 1 : 0; }
    else if (verb) { con.out(`git: '${verb}' is not a git command. See 'git --help'.`); return 1; }
    else con.out('git status\ngit log\ngit blame\ngit push');
  }
  async function copy(con, {args}) {
    const {rest} = flagsOf(args);
    if (!rest.length || rest.length > 2) return syntax(con);
    let count = 1;
    if (/^con:?$/i.test(rest[0]) && rest[1]) {
      const lines = [];
      for (;;) {
        const line = await con.ask('', {end: true});
        const at = line.search(/\^z|\x1a/i);
        if (at >= 0) { if (at) lines.push(line.slice(0, at)); break; }
        lines.push(line);
      }
      con.disk.write(rest[1], lines.map(line => line + '\n').join(''));
    } else count = con.disk.copy(...rest);
    con.out(con.t(`${String(count).padStart(8)} fil(er) kopierades.`, `${String(count).padStart(8)} file(s) copied.`));
  }
  async function del(con, {args, name}) {
    if (name === 'rm' && args.some(arg => /^-\w*[rf]/.test(arg)) && args.some(arg => /^\/\*?$/.test(arg))) { con.out(con.t('Fel snedstreck.', 'Wrong slash.')); return 1; }
    const {flags, rest} = flagsOf(name === 'rm' ? args.filter(arg => !arg.startsWith('-')) : args);
    if (!rest.length) return syntax(con);
    for (const path of rest) {
      const hits = con.disk.glob(path), [first] = hits;
      if (!hits.length) return noFile(con);
      const inside = first.node.dir ? first.node.items.filter(item => !item.dir && !item.hidden).map(node => ({chain: [...first.chain, first.node], node})) : hits;
      if ((first.node.dir || /^\*(\.\*)?$/.test(path.split(/[\\/]/).pop()) || !path.split(/[\\/]/).pop()) && !flags.q
        && !await confirm(con, con.disk.show(inside[0]?.chain || first.chain) + '\\*, ' + con.t('är du säker', 'are you sure'))) return 1;
      inside.forEach(con.disk.remove);
    }
  }
  async function rd(con, {args}) {
    const {flags, rest} = flagsOf(args);
    if (!rest.length) return syntax(con);
    const hit = con.disk.find(rest[0]);
    if (!hit.node) return noFile(con);
    if (!hit.node.dir) { con.out(con.t('Katalognamnet är ogiltigt.', 'The directory name is invalid.')); return 1; }
    if (!hit.last || con.disk.chain.includes(hit.node)) return con.fault('inuse');
    if (hit.node.items.length && !flags.s) { con.out(con.t('Katalogen är inte tom.', 'The directory is not empty.')); return 1; }
    if (flags.s && !flags.q && !await confirm(con, `${con.disk.show([...hit.chain, hit.node])}, ${con.t('är du säker', 'are you sure')}`)) return 1;
    con.disk.remove(hit);
  }
  async function attrib(con, {args}) {
    const changes = args.filter(arg => /^[+-][rhsa]$/i.test(arg)), paths = args.filter(arg => !changes.includes(arg) && !/^\/\w$/.test(arg));
    const hits = con.disk.glob(paths[0] || '*', {all: true, dirs: !!paths.length});
    if (!hits.length) return noFile(con);
    const keys = {r: 'readonly', h: 'hidden', s: 'system'};
    for (const {chain, node} of hits) {
      for (const change of changes) if (keys[change[1].toLowerCase()]) node[keys[change[1].toLowerCase()]] = change[0] === '+';
      if (!changes.length) con.out(`A  ${node.system ? 'S' : ' '}${node.hidden ? 'H' : ' '}${node.readonly ? 'R' : ' '}     ${con.disk.show([...chain, node])}`);
    }
  }
  async function vim(con, {args, name}) {
    const path = args.find(arg => !/^[-+]/.test(arg));
    const hit = path && con.disk.find(path);
    if (hit?.node?.dir) { con.out(`"${path}" is a directory`); return 1; }
    if (path && !hit.node && !hit.last) return syntax(con);
    const text = hit?.node ? await con.disk.read(hit.node) : '';
    await con.vi(text, {
      name: path || '', readonly: !!hit?.node?.readonly || name === 'view',
      save(target, body, force) {
        try {
          const node = con.disk.find(target).node;
          if (force && node && !node.locked) node.readonly = false;
          con.disk.write(target, body + '\n');
          return null;
        } catch { return `"${target}" E212: Can't open file for writing`; }
      }
    });
    con.found('vim');
  }

  const say = (...pair) => con => con.out(con.t(...pair));
  const does = {
    help(con, {args}) {
      const topic = (args[0] || '').replace(/^\/|\.exe$/g, '').toLowerCase();
      const name = {chdir: 'cd', mkdir: 'md', rmdir: 'rd', erase: 'del', rename: 'ren', vi: 'vim', clear: 'cls', card: 'hollerith', kort: 'hollerith', 'hålkort': 'hollerith', tso: 'logon'}[topic] || topic;
      if (help[name]) { con.out(con.t(...help[name])); return; }
      if (topic) { con.out(does[topic] ? con.t('Det finns inte så mycket mer att säga om det.', 'There isn’t much more to say about that one.') : con.t(`Hjälpen känner inte till ${topic}.`, `Help has nothing on ${topic}.`)); return 1; }
      const indent = 11;
      for (const [title, names] of groups) {
        let line = con.t(...title).padEnd(indent);
        for (const name of names.split(' ')) {
          if (line.length + name.length > con.columns - 1) { con.out(line.trimEnd()); line = ' '.repeat(indent); }
          line += name + ' ';
        }
        con.out(line.trimEnd());
      }
      con.out(con.t('\nhelp dir berättar mer om dir. Tabb fyller i resten av ett namn.\nAllt står inte här.', '\nhelp dir says more about dir. Tab fills in the rest of a name.\nNot everything is listed.'));
      con.suggest(['dir', 'tree', 'help vim', 'help ebcdic', 'help start', 'help logon']);
    },
    cls: con => con.clear(),
    cd(con, {args}) {
      const path = args.filter(arg => !/^\/d$/i.test(arg)).join(' ');
      if (!path) con.out(con.disk.cwd);
      else con.disk.cd(path);
      if (path) con.suggest(['dir', 'cd ..', 'tree']);
    },
    dir, tree, type, more, find: search, ebcdic, logon, format, ping, tracert, copy, del, rd, attrib, vim, git,
    md(con, {args}) { if (!args.length) return syntax(con); args.forEach(con.disk.makeDirectory); },
    ren(con, {args}) { if (args.length !== 2) return syntax(con); con.disk.rename(...args); },
    echo(con, {tail}) {
      const text = tail.replace(/^[ .:]/, '');
      if (!text && !tail) con.out(con.t('ECHO är på.', 'ECHO is on.'));
      else if (!/^\s*(on|off)\s*$/i.test(text)) con.out(text);
    },
    set(con, {tail}) {
      const [, name, value] = tail.trim().match(/^([^=]*)=?([^]*)$/);
      if (tail.includes('=')) { if (!name) return syntax(con); con.env.set(name.trim().toUpperCase(), value); if (!value) con.env.delete(name.trim().toUpperCase()); return; }
      const hits = [...con.env].filter(([key]) => key.startsWith(name.toUpperCase())).sort();
      hits.forEach(pair => con.out(pair.join('=')));
      if (!hits.length) { con.out(con.t(`Miljövariabeln ${name} är inte definierad`, `Environment variable ${name} not defined`)); return 1; }
    },
    path(con, {tail}) { if (tail.trim()) con.env.set('PATH', tail.trim().replace(/^=/, '')); else con.out('PATH=' + (con.env.get('PATH') || '')); },
    prompt(con, {tail}) { con.env.set('PROMPT', tail.trim() || '$P$G'); },
    title(con, {tail}) { con.title(tail.trim().slice(0, 80)); },
    color(con, {args}) {
      if (args[0] && !/^[\da-f]{1,2}$/i.test(args[0])) return syntax(con);
      return con.colour(args[0]) ? 0 : 1;
    },
    ver: con => con.out('\n' + system),
    vol: volume,
    date(con, {args}) { con.out(args.length && !/^\/t$/i.test(args[0]) ? con.t('Klienten saknar en nödvändig behörighet. Det hade varit praktiskt.', 'A required privilege is not held by the client. It would have been handy.') : con.t('Dagens datum: ', 'The current date is: ') + longDate(con)); },
    time(con, {args}) { con.out(args.length && !/^\/t$/i.test(args[0]) ? con.t('Klienten saknar en nödvändig behörighet. Klockan går vidare.', 'A required privilege is not held by the client. Time moves on.') : con.t('Aktuell tid: ', 'The current time is: ') + dayTime()); },
    mem: say('\n    655360 byte totalt konventionellt minne\n    655360 byte ledigt för program\n         0 byte upptaget av ramverk', '\n    655360 bytes total conventional memory\n    655360 bytes available to programs\n         0 bytes used by frameworks'),
    chcp(con, {args}) {
      if (!args[0]) con.out(con.t('Aktiv teckentabell: 850', 'Active code page: 850'));
      else if (args[0] === '1143' || args[0] === '278') con.out(con.t('En bra teckentabell. Fel dator bara.', 'A fine code page. Just the wrong computer.'));
      else if (args[0] === '65001') con.out(con.t('Om några år.', 'Give it a few years.'));
      else if (!/^(437|850|865|1252)$/.test(args[0])) { con.out(con.t('Ogiltig teckentabell', 'Invalid code page')); return 1; }
    },
    ipconfig: con => con.out(con.t('\nIP-konfiguration\n\n    IP-adress . . . . . . : 127.0.0.1\n    Nätmask . . . . . . . : 255.0.0.0\n    Standard-gateway  . . : ytterdörren', '\nIP Configuration\n\n    IP Address. . . . . . : 127.0.0.1\n    Subnet Mask . . . . . : 255.0.0.0\n    Default Gateway . . . : the front door')),
    whoami: say('besökare\nMer än så vet datorn inte om dig.', 'visitor\nThat is all the computer knows about you.'),
    systeminfo(con) {
      const minutes = Math.floor(performance.now() / 60000), seconds = Math.floor(performance.now() / 1000) % 60;
      const rows = con.t([
        ['Värdnamn', 'MOLENI'], ['Operativsystem', system], ['Arkitektur', 'HTML, CSS, JavaScript'], ['Byggsteg', 'inga'], ['Beroenden', '0'],
        ['Processor', 'din'], ['Kakor', 'inga'], ['Besöksräknare', 'nej'], ['Drifttid', `${minutes} min ${seconds} s`]
      ], [
        ['Host Name', 'MOLENI'], ['OS', system], ['Architecture', 'HTML, CSS, JavaScript'], ['Build steps', 'none'], ['Dependencies', '0'],
        ['Processor', 'yours'], ['Cookies', 'none'], ['Visitor counter', 'no'], ['Uptime', `${minutes} min ${seconds} s`]
      ]);
      con.out('\n' + rows.map(([key, value]) => (key + ':').padEnd(18) + value).join('\n'));
    },
    tasklist(con) {
      con.out('\n' + con.t('Program                    PID   Minne', 'Image Name                 PID   Mem Usage') + '\n' + '='.repeat(38));
      con.out(`${con.t('Väntan', 'Waiting').padEnd(24)}${'0'.padStart(6)}${'0 K'.padStart(8)}`);
      for (const [name, id, size] of con.tasks()) con.out(`${name.slice(0, 23).padEnd(24)}${String(id).padStart(6)}${(size + ' K').padStart(8)}`);
    },
    async start(con, {args, tail}) {
      const target = tail.trim().replace(/^""\s*/, '').replace(/"/g, '');
      if (!target) { con.out(con.t('Ett sådant här fönster räcker.', 'One of these windows is enough.')); return; }
      if (/^[a-z]+:\/\/|^www\.|^mailto:/i.test(target)) { con.out(con.t('Härifrån öppnas bara det som finns på datorn.', 'This only opens what is on the computer.')); return 1; }
      if (await con.launch(target)) return 0;
      con.out(con.t(`Det går inte att hitta filen ${args[0]}.`, `The system cannot find the file ${args[0]}.`));
      return 1;
    },
    exit: con => con.close(),
    shutdown(con, {args}) {
      if (args.some(arg => /^[-/]a$/i.test(arg))) { con.out(con.t('Ingen avstängning pågår.', 'No shutdown is in progress.')); return 1; }
      window.dispatchEvent(new Event('portfolio-shutdown'));
    },
    history: con => con.out(con.history.map((line, i) => `${String(i).padStart(3)}: ${line}`).join('\n')),
    async pause(con) { await con.ask(con.t('Tryck på valfri tangent för att fortsätta . . . ', 'Press any key to continue . . . '), {key: true}); },
    rem() {},
    cmd: con => con.banner(),

    // Unlisted. Visitors bring their habits with them.
    ls(con, {args}) { return dir(con, {args: [...args.filter(arg => !arg.startsWith('-')), ...(args.some(arg => /^-\w*a/.test(arg)) ? ['/a'] : []), ...(args.some(arg => /^-\w*l/.test(arg)) ? [] : ['/w'])]}); },
    pwd: con => con.out(con.disk.cwd),
    man: (con, call) => call.args.length ? does.help(con, call) : con.out(con.t('Vilken sida?', 'What manual page do you want?')),
    sudo: say('Du är redan administratör. Det var alla år 2000.', 'You are already an administrator. In 2000 everyone was.'),
    npm(con, {args}) {
      if (!/^(i|install|ci|add)?$/.test(args[0] || '')) { con.out(con.t('Det behövs inte.', 'There is no need.')); return 1; }
      con.out('\nadded 0 packages, and audited 1 package in 0ms\n\nfound 0 vulnerabilities');
    },
    emacs: say('Det körs redan ett operativsystem.', 'An operating system is already running.'),
    ':q': say('Du är redan ute.', 'You are already out.'),
    make(con, {args}) {
      if (!args.length) { con.out('make: *** No targets specified and no makefile found.  Stop.'); return 2; }
      if (/^(coffee|kaffe)$/i.test(args[0])) con.out(`make: '${args[0]}' is up to date.`);
      else { con.out(`make: *** No rule to make target '${args[0]}'.  Stop.`); return 2; }
    },
    submit(con) {
      con.out('IKJ56250I JOB VISITOR(JOB00007) SUBMITTED');
      con.note(con.t('Utskriften hamnar i CV:t. Skriv submit där också.', 'The output ends up in the CV. Try submit there as well.'));
      con.suggest(['start cv']);
    },
    ispf: con => con.launch('cv'),
    iefbr14: con => con.out('IEF142I VISITOR STEP1 - STEP WAS EXECUTED - COND CODE 0000'),
    xyzzy: say('Ingenting händer. RC=0.', 'Nothing happens. RC=0.'),
    curl(con) { con.out(con.t('Härifrån går inga anrop ut. Nätverksfliken i webbläsaren kan intyga.', 'No requests leave from here. The browser’s network tab will vouch for it.')); return 1; },
    deltree(con) { con.out(con.t('Försvann med Windows 98. rd /s finns kvar.', 'Went away with Windows 98. rd /s is still here.')); return 1; },
    98: say('Den här datorn är uppgraderad.', 'This computer has been upgraded.'),
    sl: commute,
    cowsay(con, {tail}) {
      const text = (tail.trim() || 'RC=0').slice(0, 120), width = Math.min(text.length, Math.max(16, con.columns - 6), 40);
      const lines = text.match(new RegExp(`.{1,${width}}(?=\\s|$)|.{1,${width}}`, 'gu')).map(line => line.trim()), span = Math.max(...lines.map(line => line.length));
      con.out([' ' + '_'.repeat(span + 2), ...lines.map(line => `| ${line.padEnd(span)} |`), ' ' + '-'.repeat(span + 2)].join('\n'));
      con.out(moose);
      con.note(con.t('Det fanns ingen ko.', 'There was no cow.'));
    },
    hej: con => { con.out(con.t('Hej. Skriv dir, så är vi i gång.', 'Hello. Type dir and we’re off.')); con.suggest(['dir', 'help']); }
  };
  Object.assign(does, {
    chdir: does.cd, mkdir: does.md, rmdir: does.rd, erase: del, rm: del, rename: does.ren, clear: does.cls, cat: type, findstr: search, grep: search,
    vi: vim, view: vim, tso, wget: does.curl, telnet: does.curl, ftp: does.curl, ssh: does.curl, nslookup: does.curl,
    '?': does.help, hello: does.hej, hi: does.hej, moose: does.cowsay, 'älg': does.cowsay, cp: copy, mv: does.ren, logout: does.exit
  });
  for (const name of [':q!', ':wq', ':x', ':qa!', 'zz']) does[name] = does[':q'];
  for (const [code, pair] of Object.entries(abends)) does[code] = con => { con.out(con.t(...pair)); return 1; };
  return {does, listed: groups.flatMap(([, names]) => names.split(' ')), system, longDate, dayTime};
})();
