// A System/370 assembler and processor without a DOM. assemble() turns source text into
// relocatable bytes and a listing, load() puts the bytes in storage, and step() executes
// whatever those bytes say. See content/assembler-bench.md for the subset and the choices.
const Asm370 = (() => {
  'use strict';

  /* EBCDIC, code page 278 (Finland/Sweden). In a US code page Å Ä Ö are $ # @. */
  const page = ' \xa0â{àáã}çñ§.<(+!&`êëèíîïìß¤Å*);^-/Â#ÀÁÃ$ÇÑö,%_>?ø\\ÊËÈÍÎÏÌé:ÄÖ\'="' +
    'Øabcdefghi«»ðýþ±°jklmnopqrªºæ¸Æ]µüstuvwxyz¡¿ÐÝÞ®¢£¥·©[¶¼½¾¬|¯¨´×' +
    'äABCDEFGHI\xadô¦òóõåJKLMNOPQR¹û~ùúÿÉ÷STUVWXYZ²Ô@ÒÓÕ0123456789³ÛÜÙÚ\x9f';
  const codes = new Map([...page].map((character, i) => [character, i + 64]));
  const encode = text => Array.from(text, character => codes.get(character) ?? 0x6f);
  const printable = byte => /[\xa0\xad\x9f]/.test(page[byte - 64] ?? '\x9f') ? '.' : page[byte - 64];
  const decode = bytes => Array.from(bytes, printable).join('');
  const hex = (value, digits = 8) => (value >>> 0).toString(16).toUpperCase().padStart(digits, '0');

  /* Code, mnemonic, format, storage operand, condition code. The operand is its length in bytes,
     b for a branch target, x for an EX target, m for a register range, k for a byte mask. */
  const catalogue = `
    04 SPM  R1 - spm      05 BALR RR - -        06 BCTR RR - -        07 BCR  MR - -
    0A SVC  I  - -        0D BASR RR - -        0E MVCL RR - length
    10 LPR  RR - sign     11 LNR  RR - sign     12 LTR  RR - sign     13 LCR  RR - sign
    14 NR   RR - logical  15 CLR  RR - compare  16 OR   RR - logical  17 XR   RR - logical
    18 LR   RR - -        19 CR   RR - compare  1A AR   RR - sign     1B SR   RR - sign
    1C MR   RR - -        1D DR   RR - -        1E ALR  RR - carry    1F SLR  RR - carry
    40 STH  RX 2 -        41 LA   RX 0 -        42 STC  RX 1 -        43 IC   RX 1 -
    44 EX   RX x -        45 BAL  RX b -        46 BCT  RX b -        47 BC   MX b -
    48 LH   RX 2 -        49 CH   RX 2 compare  4A AH   RX 2 sign     4B SH   RX 2 sign
    4C MH   RX 2 -        4D BAS  RX b -        4E CVD  RX 8 -        4F CVB  RX 8 -
    50 ST   RX 4 -        54 N    RX 4 logical  55 CL   RX 4 compare  56 O    RX 4 logical
    57 X    RX 4 logical  58 L    RX 4 -        59 C    RX 4 compare  5A A    RX 4 sign
    5B S    RX 4 sign     5C M    RX 4 -        5D D    RX 4 -        5E AL   RX 4 carry
    5F SL   RX 4 carry    86 BXH  RS b -        87 BXLE RS b -        88 SRL  SH 0 -
    89 SLL  SH 0 -        8A SRA  SH 0 sign     8B SLA  SH 0 sign     8C SRDL SH 0 -
    8D SLDL SH 0 -        8E SRDA SH 0 sign     8F SLDA SH 0 sign     90 STM  RS m -
    91 TM   SI 1 mask     92 MVI  SI 1 -        94 NI   SI 1 logical  95 CLI  SI 1 compare
    96 OI   SI 1 logical  97 XI   SI 1 logical  98 LM   RS m -        BD CLM  RM k compare
    BE STCM RM k -        BF ICM  RM k sign
    D1 MVN  S1 - -        D2 MVC  S1 - -        D3 MVZ  S1 - -        D4 NC   S1 - logical
    D5 CLC  S1 - compare  D6 OC   S1 - logical  D7 XC   S1 - logical  DC TR   S1 - -
    DD TRT  S1 - scan     DE ED   S1 - sign     DF EDMK S1 - sign     F0 SRP  S3 - sign
    F1 MVO  S2 - -        F2 PACK S2 - -        F3 UNPK S2 - -        F8 ZAP  S2 - sign
    F9 CP   S2 - compare  FA AP   S2 - sign     FB SP   S2 - sign     FC MP   S2 - -
    FD DP   S2 - -`;
  const byCode = [], byName = new Map();
  for (const [, code, name, format, size, sets] of catalogue.matchAll(/([0-9A-F]{2}) (\w+) +(\w+) +(\S+) (\S+)/g)) {
    const entry = {code: parseInt(code, 16), name, format, size, sets};
    byCode[entry.code] = entry;
    byName.set(name, entry);
  }
  const branches = {B: 15, NOP: 0, BH: 2, BL: 4, BE: 8, BNH: 13, BNL: 11, BNE: 7,
    BO: 1, BP: 2, BM: 4, BZ: 8, BNP: 13, BNM: 11, BNZ: 7, BNO: 14};
  const evenPairs = new Set(['MR', 'DR', 'M', 'D', 'SRDL', 'SLDL', 'SRDA', 'SLDA', 'MVCL']);
  const readsOnly = new Set(['CLC', 'CP', 'CLI', 'TM', 'TRT']);
  const lengthOf = code => code < 0x40 ? 2 : code < 0xc0 ? 4 : 6;

  /* ---------------------------------------------------------------- Assembler */
  const letters = 'A-Z$#@_ÅÄÖ';
  const symbolPattern = new RegExp(`[${letters}][${letters}0-9]*`, 'y');
  const wholeSymbol = new RegExp(`^[${letters}][${letters}0-9]{0,62}$`);
  const attribute = new RegExp(`(?:^|[^${letters}0-9])L$`, 'i');

  class Problem extends Error {
    constructor(id, text) { super(text); this.id = id; }
  }
  const fail = (id, text) => { throw new Problem(id, text); };

  // The operand field ends at the first blank outside quotes. The apostrophe in L'FIELD is no quote.
  function fieldEnd(text, i) {
    let quoted = false;
    for (; i < text.length; i++) {
      if (text[i] === "'") {
        if (quoted || !attribute.test(text.slice(0, i)) || !/[^\s']/.test(text[i + 1] ?? '')) quoted = !quoted;
      } else if (text[i] === ' ' && !quoted) return i;
    }
    if (quoted) fail('063E', 'No ending apostrophe');
    return i;
  }

  // Values carry the control sections they are relative to: LABEL is {BULLAR: 1}, LABEL-LABEL is {}.
  const add = (a, b, sign) => {
    const parts = {...a.parts};
    for (const [name, n] of Object.entries(b.parts)) if (!(parts[name] = (parts[name] || 0) + sign * n)) delete parts[name];
    return {value: a.value + sign * b.value, parts, length: a.length};
  };
  const absolute = item => {
    if (Object.keys(item.parts).length) fail('032E', 'Relocatable value found when absolute value required');
    return item.value;
  };
  const roundUp = (value, step) => Math.ceil(value / step) * step;
  const toBytes = (value, length) => {
    let rest = BigInt.asUintN(length * 8, BigInt(value));
    const bytes = new Array(length);
    for (let i = length; i--; rest >>= 8n) bytes[i] = Number(rest & 255n);
    return bytes;
  };
  const defaults = {C: 0, X: 0, B: 0, P: 0, Z: 0, H: 2, Y: 2, F: 4, A: 4, E: 4, D: 8};

  function reader(text, scope) {
    let i = 0;
    const accept = character => text[i] === character && !!++i;
    const upper = () => (text[i] || '').toUpperCase();
    function until(close) {
      const start = i;
      for (let depth = 0, quoted = false; i < text.length; i++) {
        if (text[i] === "'" && close === ')' && (quoted || !attribute.test(text.slice(0, i)))) quoted = !quoted;
        else if (!quoted && close === ')' && text[i] === '(') depth++;
        else if (!quoted && text[i] === close && !depth--) return text.slice(start, i++);
      }
      return fail(close === "'" ? '063E' : '145E', close === "'" ? 'No ending apostrophe' : 'Operator, right parenthesis, or end-of-expression expected');
    }
    function quoted() {
      if (!accept("'")) fail('148E', 'Self-defining term lacks ending quote or has bad character');
      let value = until("'");
      while (accept("'")) value += "''" + until("'");
      return value;
    }
    function symbol() {
      symbolPattern.lastIndex = i;
      const name = symbolPattern.exec(text.toUpperCase())?.[0];
      if (!name) fail(i < text.length ? '074E' : '041E', i < text.length ? `Illegal syntax in expression - ${text.slice(i, i + 12)}` : 'Term expected; text is unclassifiable');
      i += name.length;
      return name;
    }
    function term() {
      if (accept('+')) return term();
      if (accept('-')) return add({value: 0, parts: {}, length: 1}, term(), -1);
      if (accept('(')) {
        const inner = expression();
        if (!accept(')')) fail('145E', 'Operator, right parenthesis, or end-of-expression expected');
        return inner;
      }
      if (accept('*')) return {...scope.here, length: scope.size};
      const number = /^\d+/.exec(text.slice(i))?.[0];
      if (number) {
        i += number.length;
        if (Number(number) > 0x7fffffff) fail('146E', 'Self-defining term too long or value too large');
        return {value: Number(number), parts: {}, length: 1};
      }
      if (text[i + 1] === "'" && 'LXBC'.includes(upper())) {
        const type = upper();
        i++;
        if (type === 'L') {
          i++;
          const length = accept('*') ? scope.size : scope.symbol(symbol()).length;
          return {value: length, parts: {}, length: 1};
        }
        const bytes = nominalBytes(type, quoted());
        if (!bytes.length || bytes.length > 4) fail('146E', 'Self-defining term too long or value too large');
        return {value: bytes.reduce((n, byte) => n << 8 | byte, 0), parts: {}, length: 1};
      }
      return {...scope.symbol(symbol())};
    }
    function product() {
      let left = term();
      for (;;) {
        const times = accept('*');
        if (!times && !accept('/')) return left;
        const right = term(), a = absolute(left), b = absolute(right);
        // The assembler language defines division by zero as zero.
        left = {value: times ? Math.imul(a, b) : b ? Math.trunc(a / b) : 0, parts: {}, length: left.length};
      }
    }
    function expression() {
      let left = product();
      while (text[i] === '+' || text[i] === '-') {
        const sign = text[i++] === '+' ? 1 : -1;
        left = add(left, product(), sign);
      }
      return left;
    }
    function constant() {
      let dup = 1, length = null;
      const digits = /^\d+/.exec(text.slice(i))?.[0];
      if (digits) { dup = Number(digits); i += digits.length; }
      else if (accept('(')) { dup = absolute(expression()); if (!accept(')')) fail('179S', 'Delimiter error, expected right parenthesis'); }
      if (dup < 0) fail('172E', 'Negative duplication factor');
      const type = upper();
      if (!(type in defaults)) fail('065E', `Unknown type - ${type || 'blank'}`);
      i++;
      if (upper() === 'L') {
        i++;
        const explicit = /^\d+/.exec(text.slice(i))?.[0];
        if (explicit) { length = Number(explicit); i += explicit.length; }
        else if (accept('(')) { length = absolute(expression()); if (!accept(')')) fail('179S', 'Delimiter error, expected right parenthesis'); }
        const most = {C: 65535, X: 65535, B: 256, P: 16, Z: 16, F: 8, H: 8, D: 8, E: 8, A: 4, Y: 2}[type];
        if (length === null || length < 1 || length > most) fail('068S', `Length error - ${length ?? type}`);
      }
      const address = type === 'A' || type === 'Y';
      let nominal = null;
      if (address ? text[i] === '(' : text[i] === "'") nominal = address ? (i++, until(')')) : quoted();
      return build({dup, type, length, nominal}, scope);
    }
    function literal() {
      const start = i++;
      const item = constant();
      if (!item.bytes) fail('030E', 'Invalid literal usage');
      return scope.literal(text.slice(start, i), item);
    }
    function operand() {
      const start = i;
      if (i >= text.length || text[i] === ',') fail('040S', 'Missing operand');
      const isLiteral = text[i] === '=';
      const value = isLiteral ? literal() : expression();
      let subs = null;
      if (accept('(')) {
        subs = [];
        do subs.push(text[i] === ',' || text[i] === ')' ? null : absolute(expression())); while (accept(','));
        if (!accept(')')) fail('179S', 'Delimiter error, expected right parenthesis');
      }
      return {...value, subs, isLiteral, text: text.slice(start, i)};
    }
    function list(read) {
      const items = [];
      do items.push(read()); while (accept(','));
      if (i < text.length) fail('145E', `Operator, right parenthesis, or end-of-expression expected - ${text.slice(i, i + 12)}`);
      return items;
    }
    return {operands: () => text ? list(operand) : [], constants: () => list(() => {
      const item = constant();
      scope.here = {...scope.here, value: roundUp(scope.here.value, item.align) + item.size};
      return item;
    }), expressions: () => list(expression)};
  }

  function nominalBytes(type, text) {
    if (type === 'C') return encode(text.replaceAll("''", "'").replaceAll('&&', '&'));
    const [width, legal] = type === 'X' ? [2, /^[0-9A-F]+$/i] : [8, /^[01]+$/];
    if (!legal.test(text)) fail('148E', 'Self-defining term lacks ending quote or has bad character');
    const full = text.padStart(Math.ceil(text.length / width) * width, '0');
    return full.match(new RegExp(`.{${width}}`, 'g')).map(part => parseInt(part, type === 'X' ? 16 : 2));
  }

  function decimalBytes(type, text) {
    const [, sign, whole, fraction] = /^([+-]?)(\d*)\.?(\d*)$/.exec(text) || [];
    const digits = (whole ?? '') + (fraction ?? '');
    if (!digits) fail('148E', 'Self-defining term lacks ending quote or has bad character');
    if (digits.length > (type === 'P' ? 31 : 16)) fail('068S', 'Length error');
    const nibble = sign === '-' ? 0xd : 0xc;
    if (type === 'Z') return Array.from(digits, (digit, n) => (n === digits.length - 1 ? nibble : 0xf) << 4 | digit);
    const all = (digits.length % 2 ? '' : '0') + digits + nibble.toString(16);
    return all.match(/../g).map(pair => parseInt(pair, 16));
  }

  function build({dup, type, length, nominal}, scope) {
    const natural = defaults[type];
    if (dup * (length ?? (natural || 1)) > 65536) fail('067S', 'Illegal duplication factor');
    const align = length === null && natural ? natural : 1;
    if (nominal === null) {
      const unit = length ?? (natural || 1);
      return {align, unit, size: dup * unit, bytes: null, addresses: []};
    }
    if (type === 'A' || type === 'Y') {
      const unit = length ?? natural, bytes = [], addresses = [];
      const start = scope.data ? roundUp(scope.here.value, align) : scope.here.value;
      for (let n = 0; n < dup; n++) {
        // In DC 256AL1(*-TABLE) the location counter moves with every copy.
        const local = {...scope, get here() { return {...scope.here, value: start + bytes.length}; }};
        for (const item of reader(nominal, local).expressions()) {
          const relative = Object.keys(item.parts).length;
          const limit = 2 ** (unit * 8);
          // Until the last pass a symbol further down is still unknown and proves nothing.
          if (scope.final && (relative && unit < 3 || !relative && (item.value < -limit / 2 || item.value >= limit))) fail('072E', 'Data item too large');
          if (relative) addresses.push({offset: bytes.length, length: unit, item});
          bytes.push(...toBytes(item.value, unit));
          if (bytes.length > 65536) fail('067S', 'Illegal duplication factor');
        }
      }
      return {align, unit, size: bytes.length, bytes, addresses};
    }
    const one = value => {
      if (type === 'F' || type === 'H') {
        const [, digits, exponent] = /^([+-]?\d+)(?:E(\d))?$/i.exec(value) || fail('148E', 'Self-defining term lacks ending quote or has bad character');
        const number = BigInt(digits) * 10n ** BigInt(exponent || 0), unit = length ?? natural;
        if (BigInt.asIntN(unit * 8, number) !== number) fail('072E', 'Data item too large');
        return toBytes(number, unit);
      }
      if (type === 'D' || type === 'E') {
        if (!/^[+-]?0*\.?0*$/.test(value) || !value) fail('065E', 'Unknown type - this bench has no floating point');
        return new Array(length ?? natural).fill(0);
      }
      const bytes = type === 'P' || type === 'Z' ? decimalBytes(type, value) : nominalBytes(type, value);
      if (length === null) return bytes;
      if (type === 'C') return [...bytes.slice(0, length), ...new Array(Math.max(0, length - bytes.length)).fill(0x40)];
      const missing = length - bytes.length;
      return missing < 0 ? bytes.slice(-missing) : [...new Array(missing).fill(type === 'Z' ? 0xf0 : 0), ...bytes];
    };
    const values = type === 'C' ? [one(nominal)] : nominal.split(',').map(value => one(value.trim()));
    const once = values.flat();
    if (once.length * dup > 65536) fail('067S', 'Illegal duplication factor');
    const bytes = [];
    for (let n = 0; n < dup; n++) bytes.push(...once);
    return {align, unit: values[0].length || 1, size: bytes.length, bytes, addresses: []};
  }

  // Columns 1-71 hold the statement, 72 marks a continuation, which starts in column 16.
  function statements(source) {
    const lines = source.replace(/\r/g, '').replace(/\t/g, '        ').split('\n');
    if (lines.at(-1) === '') lines.pop();
    const result = [];
    for (let i = 0; i < lines.length; i++) {
      const statement = {line: i, source: [lines[i]], text: lines[i].slice(0, 71)};
      const comment = /^\.?\*/.test(lines[i]);
      while (/\S/.test(lines[i][71] ?? '') && i + 1 < lines.length) {
        i++;
        statement.source.push(lines[i]);
        if (/\S/.test(lines[i].slice(0, 15))) statement.broken = true;
        // A list cut off after a comma may leave the rest of the line blank.
        if (/,\s*$/.test(statement.text)) statement.text = statement.text.trimEnd();
        if (!comment) statement.text += lines[i].slice(15, 71);
      }
      result.push(statement);
    }
    return result;
  }

  function assemble(source) {
    const input = statements(source);
    let symbols = new Map(), sections = new Map(), rows, errors, entry, title;

    // Every pass runs the same code. The first two settle the symbols, only the last one is kept.
    for (let pass = 1; pass <= 3; pass++) {
      const final = pass === 3, known = symbols;
      const usings = new Map();
      let origin = 0, stmt = 0, section = null, pool = {index: 0, items: new Map()}, print = true, ended = false, messages = 0;
      for (const item of sections.values()) {
        item.origin = item.dummy ? 0 : origin;
        if (!item.dummy) origin = roundUp(origin + item.max, 8);
      }
      const previous = sections;
      symbols = new Map(); sections = new Map(); rows = []; errors = []; entry = null;

      const report = (row, id, text) => {
        const message = {id: 'ASMA' + id, severity: {I: 0, W: 4, E: 8, S: 12}[id.at(-1)], text, stmt: row.stmt, line: row.line};
        row.messages.push(message);
        errors.push(message);
      };
      const enter = (name, dummy) => {
        if (!sections.has(name)) sections.set(name, {name, dummy, loc: 0, max: 0, origin: previous.get(name)?.origin ?? 0, data: [], addresses: []});
        section = sections.get(name);
        title ??= name;
      };
      const here = () => {
        if (!section) enter('', false);
        return {value: section.loc, parts: {[section.name]: 1}};
      };
      const place = item => Object.entries(item.parts).reduce((n, [name, count]) => n + count * (sections.get(name) ?? previous.get(name)).origin, item.value);
      const align = n => { here(); section.loc = roundUp(section.loc, n); section.max = Math.max(section.max, section.loc); };
      const define = (name, item) => {
        if (!name) return;
        if (symbols.has(name)) fail('043E', `Previously defined symbol - ${name}`);
        symbols.set(name, item);
      };
      const emit = (row, bytes, addresses = []) => {
        if (final) {
          const real = bytes.slice();
          for (const {offset, length, item} of addresses) {
            real.splice(offset, length, ...toBytes(place(item), length));
            const count = Object.entries(item.parts).reduce((n, [name, sign]) => n + (sections.get(name)?.dummy ? 0 : sign), 0);
            if (count) section.addresses.push({offset: section.loc + offset, length, count});
          }
          if (!section.dummy) section.data.push([section.loc, real]);
          row.object = real;
        }
        section.loc += bytes.length;
        section.max = Math.max(section.max, section.loc);
      };
      const flush = parent => {
        if (!pool.items.size) return;
        const rank = ({item}) => item.size % 8 ? item.size % 4 ? item.size % 2 ? 3 : 2 : 1 : 0;
        for (const {key, text, item, owner} of [...pool.items.values()].sort((a, b) => rank(a) - rank(b))) {
          if (item.align > 1) align(item.align);
          symbols.set(key, {...here(), length: item.unit});
          const row = newRow({source: [' '.repeat(23) + text], line: owner});
          row.loc = place(here());
          row.kind = 'literal';
          row.parent = parent;
          emit(row, item.bytes, item.addresses);
        }
        pool = {index: pool.index + 1, items: new Map()};
      };
      const newRow = ({source: text, line}) => {
        const row = {stmt: ++stmt, line, source: text[0], more: text.slice(1), messages: [], object: null, loc: null, addr1: null, addr2: null, kind: ''};
        rows.push(row);
        return row;
      };

      // Find a base register for an implicit address: smallest displacement, then highest register.
      function resolve(item, text) {
        let best = null, beyond = Infinity;
        const target = Object.keys(item.parts), same = base => target.length === Object.keys(base.parts).length && target.every(name => item.parts[name] === base.parts[name]);
        for (const [register, base] of usings) {
          if (!same(base)) continue;
          const distance = item.value - base.value;
          if (distance < 0 || distance > 4095) beyond = Math.min(beyond, distance < 0 ? Infinity : distance - 4095);
          else if (!best || distance < best.d || distance === best.d && register > best.b) best = {b: register, d: distance};
        }
        if (best) return best;
        if (!target.length && item.value >= 0 && item.value <= 4095) return {b: 0, d: item.value};
        if (!final) return {b: 0, d: 0};
        if (beyond < Infinity) fail('034E', `Operand ${text} beyond active USING range by ${beyond} bytes`);
        return fail('307E', `No active USING for operand ${text}`);
      }

      function machine(row, name, text) {
        const branch = /^(?:NOPR|B\w{0,2}R)$/.test(name) ? branches[name.slice(0, -1)] : branches[name];
        const op = byName.get(name) ?? (branch === undefined ? null : byName.get(name.endsWith('R') ? 'BCR' : 'BC'));
        const size = lengthOf(op.code);
        row.kind = 'code';
        const list = scopeFor(row, size, text).operands();
        // A branch mnemonic is BC with the mask already filled in.
        if (branch !== undefined && !byName.has(name)) list.unshift({value: branch, parts: {}, length: 1, subs: null});
        const expected = {R1: 1, I: 1, RR: 2, MR: 2, RX: 2, MX: 2, RS: 3, SH: 2, RM: 3, SI: 2, S1: 2, S2: 2, S3: 3}[op.format];
        if (list.length < expected) fail('040S', 'Missing operand');
        if (list.length > expected) fail('173S', 'Delimiter error, expected blank');
        const [first, second, third] = list;
        const register = item => {
          const n = typeof item === 'number' ? item : item.subs ? NaN : absolute(item);
          if (!(n >= 0 && n <= 15)) fail('029E', 'Incorrect register specification');
          return n;
        };
        const plain = (item, most, id, words) => {
          const n = item.subs || item.isLiteral ? NaN : absolute(item);
          if (!(n >= 0 && n <= most)) fail(id, words);
          return n;
        };
        const immediate = (item, most = 255) => plain(item, most, '031E', 'Invalid immediate field');
        // The extra slot is an index register or a length, depending on the format.
        function storage(item, extra, column) {
          const subs = item.subs || [];
          if (subs.length > (extra ? 2 : 1)) fail('179S', 'Delimiter error, expected right parenthesis');
          const slot = extra ? subs[0] ?? null : null;
          const base = extra ? subs[1] ?? null : subs[0] ?? null;
          let where;
          if (base !== null) {
            if (Object.keys(item.parts).length) fail('034E', `Operand ${item.text} has both a base register and a relocatable displacement`);
            if (item.value < 0 || item.value > 4095) fail('028E', 'Invalid displacement');
            where = {b: register(base), d: item.value};
            row[column] = item.value;
          } else {
            where = resolve(item, item.text);
            row[column] = place(item);
            const unit = {b: 2, x: 2, m: 4, 2: 2, 4: 4, 8: 8}[op.size];
            if (final && unit && extra !== 'length' && slot === null && item.value % unit) report(row, '033I', `Storage alignment for ${item.text} unfavorable`);
          }
          return {...where, slot, pair: [where.b << 4 | where.d >> 8, where.d & 255], implied: item.length};
        }
        const byteLength = (place, most) => {
          const n = place.slot ?? place.implied;
          if (n < 0 || n > most) fail('068S', `Length error - ${n}`);
          return Math.max(0, n - 1);
        };
        if (first.isLiteral && !readsOnly.has(op.name) && !/^[RM]/.test(op.format) || list.at(-1).isLiteral && /^ST|^CVD$/.test(op.name)) fail('030E', 'Invalid literal usage');
        if (evenPairs.has(op.name) && (register(first) % 2 || op.name === 'MVCL' && register(second) % 2)) fail('029E', 'Incorrect register specification - an even register is required');
        let bytes;
        if (op.format === 'I') bytes = [immediate(first)];
        else if (op.format === 'R1') bytes = [register(first) << 4];
        else if (op.format === 'RR' || op.format === 'MR') bytes = [register(first) << 4 | register(second)];
        else if (op.format === 'RX' || op.format === 'MX') {
          const at = storage(second, 'index', 'addr2');
          bytes = [register(first) << 4 | register(at.slot ?? 0), ...at.pair];
        } else if (op.format === 'RS' || op.format === 'RM') bytes = [register(first) << 4 | register(second), ...storage(third, null, 'addr2').pair];
        else if (op.format === 'SH') bytes = [register(first) << 4, ...storage(second, null, 'addr2').pair];
        else if (op.format === 'SI') bytes = [immediate(second), ...storage(first, null, 'addr1').pair];
        else {
          const to = storage(first, 'length', 'addr1');
          const from = storage(second, op.format === 'S2' ? 'length' : null, 'addr2');
          const l1 = byteLength(to, op.format === 'S1' ? 256 : 16);
          const low = op.format === 'S2' ? byteLength(from, 16) : op.format === 'S3' ? immediate(third, 9) : 0;
          bytes = [op.format === 'S1' ? l1 : l1 << 4 | low, ...to.pair, ...from.pair];
        }
        emit(row, [op.code, ...bytes]);
      }

      function scopeFor(row, size, text, data = false) {
        const at = here();
        const scope = {
          here: at, size, data, final,
          symbol(name) {
            const item = symbols.get(name) ?? known.get(name);
            if (item) return item;
            if (final) fail('044E', `Undefined symbol - ${name}`);
            return {value: 0, parts: {}, length: 1};
          },
          literal(value, item) {
            // =A(*) means a new address every time, so those are never shared.
            const id = value.toUpperCase().includes('*') && /^=\d*[AY]/i.test(value) ? value + '@' + row.stmt : value.replace(/^=[^']*/, part => part.toUpperCase());
            const key = `${id} ${pool.index}`;
            if (!pool.items.has(key)) pool.items.set(key, {key, text: value, item, owner: row.line});
            return {...known.get(key) ?? {value: 0, parts: {}}, length: item.unit};
          }
        };
        return reader(text, scope);
      }

      function expand(parent, lines) {
        for (const text of lines) {
          const row = newRow({source: [text], line: parent.line});
          row.generated = true;
          row.parent = parent;
          row.hidden = !print;
          run(row, text);
        }
      }
      function wto(row, name, text) {
        const list = /^\(?('(?:[^']|'')*')\)?(?:,MF=(L))?(?:,(?:ROUTCDE|DESC)=\([\d,]*\))*$/i.exec(text);
        const execute = /^MF=\(E,(.+)\)$/i.exec(text);
        if (execute) {
          const register = /^\((.+)\)$/.exec(execute[1]);
          const set = !register ? `LA    1,${execute[1]}` : /^R?1$/i.test(register[1]) ? null : `LR    1,${register[1]}`;
          const label = name.padEnd(8) + ' ';
          expand(row, set ? [`${label}${set}`, '         SVC   35                  ISSUE SVC 35'] : [`${label}SVC   35                  ISSUE SVC 35`]);
          return;
        }
        if (!list) fail('254E', "WTO on this bench takes 'text', 'text',MF=L or MF=(E,address)");
        const length = nominalBytes('C', list[1].slice(1, -1)).length;
        if (!length || length > 126) fail('254E', 'WTO message text must be 1 to 126 characters');
        const parts = [
          `         DC    AL2(${length + 4})`.padEnd(35) + 'TEXT LENGTH',
          "         DC    B'0000000000000000'  MCSFLAGS",
          `         DC    C${list[1]}`
        ];
        if (list[2]) { expand(row, [`${name.padEnd(8) + ' '}DS    0F`, ...parts]); return; }
        const after = `IHB${String(++messages).padStart(4, '0')}A`;
        expand(row, [...name ? [`${name.padEnd(8) + ' '}DS    0H`] : [], '         CNOP  0,4', `         BAL   1,${after}`.padEnd(35) + 'BRANCH AROUND MESSAGE',
          ...parts, `${after} DS    0H`, '         SVC   35                  ISSUE SVC 35']);
      }

      function run(row, text) {
        if (!text.trim()) return;
        if (/^\.?\*/.test(text)) { row.kind = 'comment'; return; }
        const name = /^\S*/.exec(text)[0].toUpperCase();
        const opStart = name.length + /^\s*/.exec(text.slice(name.length))[0].length;
        const op = /^\S*/.exec(text.slice(opStart))[0].toUpperCase();
        const start = opStart + op.length + /^\s*/.exec(text.slice(opStart + op.length))[0].length;
        let field = null;
        const operands = () => field ??= text.slice(start, fieldEnd(text, start));
        if (name && !wholeSymbol.test(name)) fail('147E', 'Symbol too long, or first character not a letter');
        const isMachine = byName.has(op) || op in branches || /R$/.test(op) && op.slice(0, -1) in branches;
        if (isMachine) {
          align(2);
          row.loc = place(here());
          // The name and the length count even when the operands are wrong, as in the real listing.
          const plain = op in branches ? 'BC' : byName.has(op) ? op : 'BCR';
          const size = lengthOf(byName.get(plain).code), started = section.loc;
          let problem;
          try { define(name, {...here(), length: size}); } catch (error) { problem = error; }
          try { machine(row, op, operands()); } catch (error) { if (section.loc === started) emit(row, new Array(size).fill(0)); throw error; }
          if (problem) throw problem;
          return;
        }
        switch (op) {
          case 'CSECT': case 'START': case 'DSECT': {
            enter(name, op === 'DSECT');
            if (!symbols.has(name)) define(name, {value: 0, parts: {[name]: 1}, length: 1});
            row.loc = place(here());
            row.addr1 = section.origin;
            row.addr2 = section.origin + (previous.get(name)?.max ?? 0);
            return;
          }
          case 'EQU': {
            if (!name) fail('167E', 'Required name missing');
            const [item, length] = scopeFor(row, 1, operands()).expressions();
            define(name, {...item, length: length ? absolute(length) : item.length});
            row.addr1 = place(item);
            row.addr2 = symbols.get(name).length;
            return;
          }
          case 'USING': {
            const [base, ...registers] = scopeFor(row, 1, operands()).expressions();
            if (!registers.length) fail('040S', 'Missing operand');
            registers.forEach((item, n) => {
              const register = absolute(item);
              if (register < 0 || register > 15) fail('029E', 'Incorrect register specification');
              usings.set(register, {value: base.value + 4096 * n, parts: base.parts});
              if (!n) row.using = register;
            });
            row.addr1 = place(base);
            return;
          }
          case 'DROP': {
            if (!operands()) { usings.clear(); return; }
            for (const item of scopeFor(row, 1, operands()).expressions()) {
              if (!usings.delete(absolute(item)) && final) report(row, '045W', 'Register or label not previously used');
            }
            return;
          }
          case 'DC': case 'DS': {
            here();
            const items = scopeFor(row, 1, operands(), true).constants();
            if (op === 'DC' && items.some(item => !item.bytes && item.size)) fail('040S', 'Missing operand - DC needs a nominal value');
            align(items[0].align);
            const at = here();
            define(name, {...at, length: items[0].unit});
            row.loc = place(at);
            row.kind = 'data';
            const object = [];
            for (const item of items) {
              align(item.align);
              while (final && object.length && object.length < section.loc - at.value) object.push(0);
              if (op === 'DC' && item.bytes) { emit(row, item.bytes, item.addresses); if (final) object.push(...row.object); }
              else { section.loc += item.size; section.max = Math.max(section.max, section.loc); }
            }
            row.object = object.length ? object : null;
            row.size = section.loc - at.value;
            return;
          }
          case 'ORG': {
            here();
            const target = operands() ? scopeFor(row, 1, operands()).expressions()[0] : null;
            if (target && (Object.keys(target.parts).length !== 1 || target.parts[section.name] !== 1 || target.value < 0) && final) fail('038S', 'Operand value falls outside of current section/LOCTR');
            // The listing shows where the location counter was, and in ADDR2 where it went.
            row.loc = row.addr1 = place(here());
            section.loc = target ? target.value : section.max;
            section.max = Math.max(section.max, section.loc);
            row.addr2 = place(here());
            return;
          }
          case 'CNOP': {
            const [byte, word] = scopeFor(row, 1, operands()).expressions().map(absolute);
            if (!(word === 4 || word === 8) || byte % 2 || byte < 0 || byte >= word) fail('159S', 'Operands must be absolute, proper multiples, and within limits');
            align(2);
            define(name, {...here(), length: 1});
            row.loc = place(here());
            const count = (byte - section.loc % word + word) % word / 2;
            if (count) emit(row, Array.from({length: count * 2}, (_, n) => n % 2 ? 0 : 7));
            row.kind = 'code';
            return;
          }
          case 'LTORG':
            align(8);
            define(name, {...here(), length: 1});
            row.loc = place(here());
            flush(row);
            return;
          case 'END': {
            if (operands() && /^[^\s,]+$/.test(operands())) entry = scopeFor(row, 1, operands()).expressions()[0];
            ended = true;
            return;
          }
          case 'WTO': row.kind = 'macro'; wto(row, name, operands()); return;
          case 'YREGS':
            row.kind = 'macro';
            expand(row, Array.from({length: 16}, (_, n) => `R${n}`.padEnd(9) + `EQU   ${n}`));
            return;
          case 'PRINT':
            if (/(^|,)NOGEN/i.test(operands())) print = false;
            else if (/(^|,)GEN/i.test(operands())) print = true;
            return;
          case 'TITLE': case 'EJECT': case 'SPACE': case 'AMODE': case 'RMODE': case 'ENTRY': return;
          case '': fail('142E', 'Operation code not complete on first record');
          // falls through
          default: fail('057E', `Undefined operation code - ${op}`);
        }
      }
      const attempt = (row, action) => {
        try { action(); }
        catch (error) {
          if (!(error instanceof Problem)) throw error;
          report(row, error.id, error.message);
        }
      };

      for (const statement of input) {
        const row = newRow(statement);
        if (statement.broken) report(row, '144E', 'Begin-to-continue columns not blank');
        attempt(row, () => run(row, statement.text));
        if (ended) break;
      }
      if (!ended) report(newRow({source: ['         END'], line: input.length - 1}), '140W', 'END record missing');
      if (pool.items.size) {
        const first = [...sections.values()].find(item => !item.dummy);
        if (first) section = first;
        here();
        section.loc = section.max;
        align(8);
        flush(null);
      }
    }

    const real = [...sections.values()].filter(item => !item.dummy);
    const size = real.reduce((n, item) => Math.max(n, item.origin + item.max), 0);
    const text = new Uint8Array(size), addresses = [];
    for (const item of real) {
      for (const [offset, bytes] of item.data) text.set(bytes, item.origin + offset);
      for (const fix of item.addresses) addresses.push({...fix, offset: item.origin + fix.offset});
    }
    const absoluteSymbols = new Map();
    for (const [name, item] of symbols) {
      if (name.includes(' ') || Object.keys(item.parts).some(part => !real.includes(sections.get(part)))) continue;
      const count = Object.values(item.parts).reduce((a, b) => a + b, 0);
      absoluteSymbols.set(name, {value: Object.entries(item.parts).reduce((n, [part, sign]) => n + sign * sections.get(part).origin, item.value), relocatable: count === 1, length: item.length});
    }
    return {
      name: (title || 'GO').slice(0, 8), rows, errors, text, addresses, symbols: absoluteSymbols,
      entry: entry ? entry.value + (sections.get(Object.keys(entry.parts)[0])?.origin ?? 0) : real[0]?.origin ?? 0,
      severity: errors.reduce((n, error) => Math.max(n, error.severity), 0)
    };
  }

  /* ---------------------------------------------------------------- Machine */
  const region = {low: 0x7000, size: 0x3000}, loadPoint = 0x8000;
  const saveArea = 0x7fb0, parameters = 0x7fa0;
  const exit = 0xfda7c8; // Where BR 14 goes: an address in the "nucleus", outside the region.
  const limits = {instructions: 2_000_000, messages: 500};

  // reason is the interruption code, which is also what the dump prints as the reason code.
  class Interruption extends Error {
    constructor(code, operands = []) { super('0C' + code.toString(16).toUpperCase()); this.code = code; this.operands = operands; }
  }
  class Abend extends Error {
    constructor(system, user = 0) { super(system); this.system = system; this.user = user; }
  }

  function load(program, address = loadPoint) {
    if (address + program.text.length > region.low + region.size) throw new RangeError('S80A');
    const memory = new Uint8Array(region.size);
    const m = {memory, view: new DataView(memory.buffer), regs: new Int32Array(16), pc: address + program.entry, cc: 0, mask: 0, ilc: 0,
      count: 0, log: [], state: 'ready', setBy: null, address, size: program.text.length, abend: null};
    memory.set(program.text, address - region.low);
    for (const {offset, length, count} of program.addresses) {
      let value = 0n;
      const start = address - region.low + offset;
      for (let i = 0; i < length; i++) value = value << 8n | BigInt(memory[start + i]);
      memory.set(toBytes(value + BigInt(count * address), length), start);
    }
    // Entry conditions from the caller: an empty PARM, a save area, the way back and our own address.
    m.view.setUint32(parameters - region.low, 0x80000000 | parameters + 8);
    m.regs[1] = parameters;
    m.regs[13] = saveArea;
    m.regs[14] = exit;
    m.regs[15] = m.pc;
    return m;
  }
  const psw = m => [hex(0x078d0000 | (m.cc << 4 | m.mask) << 8), hex(m.pc)];

  function at(m, address, length, operand = 0) {
    address &= 0xffffff;
    const offset = address - region.low;
    if (offset < 0 || offset + length > region.size) throw new Interruption(4, [{address, length, operand, why: 'outside'}]);
    return offset;
  }
  const word = (m, address) => m.view.getInt32(at(m, address, 4, 2));
  const half = (m, address) => m.view.getInt16(at(m, address, 2, 2));

  // Fetch and check a packed decimal field.
  function packed(m, address, length, operand) {
    const start = at(m, address, length, operand);
    let digits = '';
    for (let i = 0; i < length; i++) {
      const byte = m.memory[start + i], last = i === length - 1;
      const bad = byte >> 4 > 9 ? 'digit' : last ? (byte & 15) < 10 && 'sign' : (byte & 15) > 9 && 'digit';
      if (bad) throw new Interruption(7, [{address, length, operand, why: bad, byte: address + i}]);
      digits += last ? byte >> 4 : byte.toString(16).padStart(2, '0');
    }
    const sign = m.memory[start + length - 1] & 15;
    return {size: BigInt(digits), minus: sign === 0xb || sign === 0xd};
  }
  // Store with the preferred sign codes C and D. Returns true when digits were lost.
  function store(m, address, length, size, minus) {
    const digits = size.toString().padStart(length * 2 - 1, '0').slice(1 - length * 2) + (minus ? 'd' : 'c');
    const start = at(m, address, length, 1);
    for (let i = 0; i < length; i++) m.memory[start + i] = parseInt(digits.slice(i * 2, i * 2 + 2), 16);
    return size >= 10n ** BigInt(length * 2 - 1);
  }
  const signed = ({size, minus}) => minus ? -size : size;
  const magnitude = n => n < 0n ? -n : n;
  function decimalResult(m, i, value, minus) {
    const lost = store(m, i.a1, i.l1, magnitude(value), minus);
    m.cc = lost ? 3 : value ? minus ? 1 : 2 : 0;
    if (lost && m.mask & 4) throw new Interruption(10);
  }
  // Packed operands may share storage only when they end in the same byte.
  function overlap(i, allowed = (one, two) => one === two) {
    const one = i.a1 + i.l1, two = i.a2 + i.l2;
    if (i.a1 < two && i.a2 < one && !allowed(one, two)) throw new Interruption(7, [{address: i.a1, length: i.l1, operand: 1, why: 'overlap'}, {address: i.a2, length: i.l2, operand: 2, why: 'overlap'}]);
  }
  function both(m, i) { at(m, i.a1, i.l1, 1); at(m, i.a2, i.l2, 2); }

  const signOf = n => n < 0 ? 1 : n > 0 ? 2 : 0;
  const compare = (a, b) => a === b ? 0 : a < b ? 1 : 2;
  const even = register => { if (register % 2) throw new Interruption(6); };
  const pair = (m, r) => BigInt.asIntN(64, BigInt(m.regs[r]) << 32n | BigInt(m.regs[r + 1] >>> 0));
  const setPair = (m, r, value) => { m.regs[r] = Number(BigInt.asIntN(32, value >> 32n)); m.regs[r + 1] = Number(BigInt.asIntN(32, value)); };
  const link = m => (m.ilc / 2) << 30 | m.cc << 28 | m.mask << 24 | m.pc;
  const jump = (m, address) => { m.pc = address & 0xffffff; };

  function arithmetic(m, r, exact) {
    m.regs[r] = exact;
    const lost = m.regs[r] !== exact;
    m.cc = lost ? 3 : signOf(exact);
    if (lost && m.mask & 8) throw new Interruption(8);
  }
  function logicalAdd(m, r, b, carryIn) {
    const sum = (m.regs[r] >>> 0) + (b >>> 0) + carryIn;
    m.regs[r] = sum;
    m.cc = (sum > 0xffffffff ? 2 : 0) + (m.regs[r] ? 1 : 0);
  }
  const bits = (m, r, value) => { m.regs[r] = value; m.cc = value ? 1 : 0; };
  function divide(m, r, divisor) {
    even(r);
    const dividend = pair(m, r), quotient = divisor ? dividend / BigInt(divisor) : 1n << 40n;
    if (BigInt.asIntN(32, quotient) !== quotient) throw new Interruption(9);
    m.regs[r] = Number(dividend % BigInt(divisor));
    m.regs[r + 1] = Number(quotient);
  }
  function multiply(m, r, factor) { even(r); setPair(m, r, BigInt(m.regs[r + 1]) * BigInt(factor)); }
  // Arithmetic left shifts keep the sign and notice every bit that differs from it on the way out.
  function shiftLeft(m, value, width, n) {
    const limit = 1n << BigInt(width - 1), exact = value << BigInt(n), lost = exact >= limit || exact < -limit;
    m.cc = lost ? 3 : value < 0n ? 1 : value > 0n ? 2 : 0;
    return {value: (exact & limit - 1n) - (value < 0n ? limit : 0n), lost};
  }

  // One byte at a time from the left, so an overlapping move spreads the first byte.
  function bytewise(m, i, combine) {
    both(m, i);
    const to = i.a1 - region.low, from = i.a2 - region.low;
    let any = 0;
    for (let n = 0; n < i.l1; n++) any |= m.memory[to + n] = combine(m.memory[to + n], m.memory[from + n]);
    return any ? 1 : 0;
  }
  // The bytes of a register that a 4-bit mask selects, left to right.
  const selected = mask => [24, 16, 8, 0].filter((_, n) => mask & 8 >> n);

  function edit(m, i, mark) {
    const start = at(m, i.a1, i.l1, 1), result = m.memory.slice(start, start + i.l1);
    const fill = result[0];
    let source = i.a2, waiting = null, significant = false, any = false;
    for (let n = 0; n < i.l1; n++) {
      const pattern = result[n];
      if (pattern === 0x22) { result[n] = fill; significant = any = false; continue; }
      if (pattern !== 0x20 && pattern !== 0x21) { if (!significant) result[n] = fill; continue; }
      let digit, plus = false;
      if (waiting === null) {
        const byte = m.memory[at(m, source, 1, 2)];
        digit = byte >> 4;
        if (digit > 9) throw new Interruption(7, [{address: source, length: 1, operand: 2, why: 'digit', byte: source}]);
        source++;
        const right = byte & 15;
        if (right < 10) waiting = right;
        else plus = right !== 0xb && right !== 0xd;
      } else { digit = waiting; waiting = null; }
      if (digit) {
        any = true;
        if (mark && !significant) m.regs[1] = m.regs[1] & 0xff000000 | i.a1 + n;
      }
      result[n] = significant || digit ? 0xf0 | digit : fill;
      significant = !plus && (significant || !!digit || pattern === 0x21);
    }
    m.memory.set(result, start);
    m.cc = any ? significant ? 1 : 2 : 0;
  }

  function supervisor(m, number) {
    if (number === 3) { jump(m, exit); return; }
    if (number === 13) throw new Abend(hex(m.regs[1] >>> 12 & 0xfff, 3), m.regs[1] & 0xfff);
    if (number !== 35) throw new Abend('F' + hex(number, 2));
    const list = m.regs[1] & 0xffffff, length = m.view.getUint16(at(m, list, 2, 1));
    if (length < 5 || length > 130) throw new Abend('D23');
    if (m.log.length >= limits.messages) throw new Abend('722');
    const text = at(m, list + 4, length - 4, 1);
    m.log.push(decode(m.memory.subarray(text, text + length - 4)));
    m.regs[1] = m.log.length;
    m.regs[15] = 0;
  }

    const execute = {
    SPM(m, i) { m.cc = m.regs[i.r1] >> 28 & 3; m.mask = m.regs[i.r1] >> 24 & 15; },
    BALR(m, i) { const to = m.regs[i.r2]; m.regs[i.r1] = link(m); if (i.r2) jump(m, to); },
    BASR(m, i) { const to = m.regs[i.r2]; m.regs[i.r1] = m.pc; if (i.r2) jump(m, to); },
    BCTR(m, i) { const to = m.regs[i.r2]; if (--m.regs[i.r1] && i.r2) jump(m, to); },
    BCR(m, i) { if (i.r2 && i.r1 & 8 >> m.cc) jump(m, m.regs[i.r2]); },
    SVC(m, i) { supervisor(m, i.i2); },
    MVCL(m, i) {
      even(i.r1); even(i.r2);
      const to = m.regs[i.r1] & 0xffffff, from = m.regs[i.r2] & 0xffffff;
      const room = m.regs[i.r1 + 1] & 0xffffff, size = m.regs[i.r2 + 1] & 0xffffff, moved = Math.min(room, size);
      m.regs[i.r1] = to; m.regs[i.r2] = from;
      if (moved && to > from && to < from + moved) { m.cc = 3; return; }
      if (room) {
        const start = at(m, to, room, 1);
        if (moved) { const source = at(m, from, moved, 2); m.memory.copyWithin(start, source, source + moved); }
        m.memory.fill(m.regs[i.r2 + 1] >>> 24, start + moved, start + room);
      }
      m.regs[i.r1] = to + room; m.regs[i.r2] = from + moved;
      m.regs[i.r1 + 1] -= room; m.regs[i.r2 + 1] -= moved;
      m.cc = compare(room, size);
    },
    LPR(m, i) { arithmetic(m, i.r1, Math.abs(m.regs[i.r2])); },
    LNR(m, i) { arithmetic(m, i.r1, -Math.abs(m.regs[i.r2]) || 0); },
    LTR(m, i) { arithmetic(m, i.r1, m.regs[i.r2]); },
    LCR(m, i) { arithmetic(m, i.r1, -m.regs[i.r2] || 0); },
    NR(m, i) { bits(m, i.r1, m.regs[i.r1] & m.regs[i.r2]); },
    OR(m, i) { bits(m, i.r1, m.regs[i.r1] | m.regs[i.r2]); },
    XR(m, i) { bits(m, i.r1, m.regs[i.r1] ^ m.regs[i.r2]); },
    CLR(m, i) { m.cc = compare(m.regs[i.r1] >>> 0, m.regs[i.r2] >>> 0); },
    CR(m, i) { m.cc = compare(m.regs[i.r1], m.regs[i.r2]); },
    LR(m, i) { m.regs[i.r1] = m.regs[i.r2]; },
    AR(m, i) { arithmetic(m, i.r1, m.regs[i.r1] + m.regs[i.r2]); },
    SR(m, i) { arithmetic(m, i.r1, m.regs[i.r1] - m.regs[i.r2]); },
    ALR(m, i) { logicalAdd(m, i.r1, m.regs[i.r2], 0); },
    SLR(m, i) { logicalAdd(m, i.r1, ~m.regs[i.r2], 1); },
    MR(m, i) { multiply(m, i.r1, m.regs[i.r2]); },
    DR(m, i) { divide(m, i.r1, m.regs[i.r2]); },

    STH(m, i) { m.view.setInt16(at(m, i.a2, 2, 1), m.regs[i.r1]); },
    STC(m, i) { m.memory[at(m, i.a2, 1, 1)] = m.regs[i.r1]; },
    ST(m, i) { m.view.setInt32(at(m, i.a2, 4, 1), m.regs[i.r1]); },
    LA(m, i) { m.regs[i.r1] = i.a2; },
    IC(m, i) { m.regs[i.r1] = m.regs[i.r1] & ~255 | m.memory[at(m, i.a2, 1, 2)]; },
    EX(m, i) {
      if (i.a2 % 2) throw new Interruption(6);
      const target = fetch(m, i.a2);
      if (target[0] === 0x44) throw new Interruption(3);
      if (i.r1) target[1] |= m.regs[i.r1] & 255;
      m.executed = target;
      perform(m, target);
    },
    BAL(m, i) { m.regs[i.r1] = link(m); jump(m, i.a2); },
    BAS(m, i) { m.regs[i.r1] = m.pc; jump(m, i.a2); },
    BCT(m, i) { if (--m.regs[i.r1]) jump(m, i.a2); },
    BC(m, i) { if (i.r1 & 8 >> m.cc) jump(m, i.a2); },
    L(m, i) { m.regs[i.r1] = word(m, i.a2); },
    LH(m, i) { m.regs[i.r1] = half(m, i.a2); },
    C(m, i) { m.cc = compare(m.regs[i.r1], word(m, i.a2)); },
    CH(m, i) { m.cc = compare(m.regs[i.r1], half(m, i.a2)); },
    CL(m, i) { m.cc = compare(m.regs[i.r1] >>> 0, word(m, i.a2) >>> 0); },
    A(m, i) { arithmetic(m, i.r1, m.regs[i.r1] + word(m, i.a2)); },
    AH(m, i) { arithmetic(m, i.r1, m.regs[i.r1] + half(m, i.a2)); },
    S(m, i) { arithmetic(m, i.r1, m.regs[i.r1] - word(m, i.a2)); },
    SH(m, i) { arithmetic(m, i.r1, m.regs[i.r1] - half(m, i.a2)); },
    AL(m, i) { logicalAdd(m, i.r1, word(m, i.a2), 0); },
    SL(m, i) { logicalAdd(m, i.r1, ~word(m, i.a2), 1); },
    M(m, i) { even(i.r1); multiply(m, i.r1, word(m, i.a2)); },
    MH(m, i) { m.regs[i.r1] = Math.imul(m.regs[i.r1], half(m, i.a2)); },
    D(m, i) { even(i.r1); divide(m, i.r1, word(m, i.a2)); },
    N(m, i) { bits(m, i.r1, m.regs[i.r1] & word(m, i.a2)); },
    O(m, i) { bits(m, i.r1, m.regs[i.r1] | word(m, i.a2)); },
    X(m, i) { bits(m, i.r1, m.regs[i.r1] ^ word(m, i.a2)); },
    CVD(m, i) { const value = BigInt(m.regs[i.r1]); store(m, i.a2, 8, magnitude(value), value < 0n); },
    CVB(m, i) {
      const value = signed(packed(m, i.a2, 8, 2)), kept = BigInt.asIntN(32, value);
      m.regs[i.r1] = Number(kept);
      if (kept !== value) throw new Interruption(9, [{address: i.a2, length: 8, operand: 2, why: 'large'}]);
    },

    BXH(m, i) { indexed(m, i, (sum, end) => sum > end); },
    BXLE(m, i) { indexed(m, i, (sum, end) => sum <= end); },
    SRL(m, i) { const n = i.a2 & 63; m.regs[i.r1] = n > 31 ? 0 : m.regs[i.r1] >>> n; },
    SLL(m, i) { const n = i.a2 & 63; m.regs[i.r1] = n > 31 ? 0 : m.regs[i.r1] << n; },
    SRA(m, i) { m.regs[i.r1] >>= Math.min(31, i.a2 & 63); m.cc = signOf(m.regs[i.r1]); },
    SLA(m, i) {
      const {value, lost} = shiftLeft(m, BigInt(m.regs[i.r1]), 32, i.a2 & 63);
      m.regs[i.r1] = Number(value);
      if (lost && m.mask & 8) throw new Interruption(8);
    },
    SRDL(m, i) { even(i.r1); setPair(m, i.r1, BigInt.asUintN(64, pair(m, i.r1)) >> BigInt(i.a2 & 63)); },
    SLDL(m, i) { even(i.r1); setPair(m, i.r1, pair(m, i.r1) << BigInt(i.a2 & 63)); },
    SRDA(m, i) {
      even(i.r1);
      const value = pair(m, i.r1) >> BigInt(i.a2 & 63);
      setPair(m, i.r1, value);
      m.cc = signOf(value);
    },
    SLDA(m, i) {
      even(i.r1);
      const {value, lost} = shiftLeft(m, pair(m, i.r1), 64, i.a2 & 63);
      setPair(m, i.r1, value);
      if (lost && m.mask & 8) throw new Interruption(8);
    },
    STM(m, i) {
      const count = (i.r3 - i.r1 + 16) % 16 + 1, start = at(m, i.a2, count * 4, 1);
      for (let n = 0; n < count; n++) m.view.setInt32(start + n * 4, m.regs[(i.r1 + n) % 16]);
    },
    LM(m, i) {
      const count = (i.r3 - i.r1 + 16) % 16 + 1, start = at(m, i.a2, count * 4, 2);
      for (let n = 0; n < count; n++) m.regs[(i.r1 + n) % 16] = m.view.getInt32(start + n * 4);
    },
    CLM(m, i) {
      const places = selected(i.r3), start = places.length ? at(m, i.a2, places.length, 2) : 0;
      m.cc = 0;
      places.forEach((shift, n) => { m.cc ||= compare(m.regs[i.r1] >>> shift & 255, m.memory[start + n]); });
    },
    STCM(m, i) {
      const places = selected(i.r3), start = places.length ? at(m, i.a2, places.length, 1) : 0;
      places.forEach((shift, n) => { m.memory[start + n] = m.regs[i.r1] >>> shift; });
    },
    ICM(m, i) {
      const places = selected(i.r3), start = places.length ? at(m, i.a2, places.length, 2) : 0;
      let any = 0;
      places.forEach((shift, n) => {
        const byte = m.memory[start + n];
        any |= byte;
        m.regs[i.r1] = m.regs[i.r1] & ~(255 << shift) | byte << shift;
      });
      m.cc = !any ? 0 : m.memory[start] & 128 ? 1 : 2;
    },

    TM(m, i) { const test = m.memory[at(m, i.a1, 1, 1)] & i.i2; m.cc = !test ? 0 : test === i.i2 ? 3 : 1; },
    MVI(m, i) { m.memory[at(m, i.a1, 1, 1)] = i.i2; },
    NI(m, i) { m.cc = (m.memory[at(m, i.a1, 1, 1)] &= i.i2) ? 1 : 0; },
    CLI(m, i) { m.cc = compare(m.memory[at(m, i.a1, 1, 1)], i.i2); },
    OI(m, i) { m.cc = (m.memory[at(m, i.a1, 1, 1)] |= i.i2) ? 1 : 0; },
    XI(m, i) { m.cc = (m.memory[at(m, i.a1, 1, 1)] ^= i.i2) ? 1 : 0; },

    MVN(m, i) { bytewise(m, i, (a, b) => a & 0xf0 | b & 15); },
    MVC(m, i) { bytewise(m, i, (a, b) => b); },
    MVZ(m, i) { bytewise(m, i, (a, b) => b & 0xf0 | a & 15); },
    NC(m, i) { m.cc = bytewise(m, i, (a, b) => a & b); },
    OC(m, i) { m.cc = bytewise(m, i, (a, b) => a | b); },
    XC(m, i) { m.cc = bytewise(m, i, (a, b) => a ^ b); },
    CLC(m, i) {
      both(m, i);
      const one = i.a1 - region.low, two = i.a2 - region.low;
      let n = 0;
      while (n < i.l1 - 1 && m.memory[one + n] === m.memory[two + n]) n++;
      m.cc = compare(m.memory[one + n], m.memory[two + n]);
    },
    TR(m, i) {
      const start = at(m, i.a1, i.l1, 1);
      for (let n = 0; n < i.l1; n++) at(m, i.a2 + m.memory[start + n], 1, 2);
      for (let n = 0; n < i.l1; n++) m.memory[start + n] = m.memory[at(m, i.a2 + m.memory[start + n], 1, 2)];
    },
    TRT(m, i) {
      const start = at(m, i.a1, i.l1, 1);
      m.cc = 0;
      for (let n = 0; n < i.l1; n++) {
        const found = m.memory[at(m, i.a2 + m.memory[start + n], 1, 2)];
        if (!found) continue;
        m.regs[1] = m.regs[1] & 0xff000000 | i.a1 + n;
        m.regs[2] = m.regs[2] & ~255 | found;
        m.cc = n === i.l1 - 1 ? 2 : 1;
        return;
      }
    },
    ED(m, i) { edit(m, i, false); },
    EDMK(m, i) { edit(m, i, true); },

    SRP(m, i) {
      const round = i.l2 - 1, amount = (i.a2 & 63) << 26 >> 26;
      const value = packed(m, i.a1, i.l1, 1);
      if (round > 9) throw new Interruption(7, [{address: i.a1, length: i.l1, operand: 3, why: 'round'}]);
      const size = amount < 0 ? (value.size + BigInt(round) * 10n ** BigInt(-amount - 1)) / 10n ** BigInt(-amount) : value.size * 10n ** BigInt(amount);
      decimalResult(m, i, size, value.minus && size > 0n);
    },
    MVO(m, i) {
      both(m, i);
      let to = i.a1 + i.l1 - 1 - region.low, from = i.a2 + i.l2 - 1 - region.low, left = i.l2;
      let low = m.memory[to] & 15;
      for (let n = 0; n < i.l1; n++) {
        const byte = left-- > 0 ? m.memory[from--] : 0;
        m.memory[to--] = (byte & 15) << 4 | low;
        low = byte >> 4;
      }
    },
    PACK(m, i) {
      both(m, i);
      let to = i.a1 + i.l1 - 1 - region.low, from = i.a2 + i.l2 - 1 - region.low, left = i.l2 - 1;
      const digit = () => left-- > 0 ? m.memory[from--] & 15 : 0;
      const last = m.memory[from--];
      m.memory[to--] = last << 4 | last >> 4;
      for (let n = 1; n < i.l1; n++) { const right = digit(); m.memory[to--] = digit() << 4 | right; }
    },
    UNPK(m, i) {
      both(m, i);
      let to = i.a1 + i.l1 - 1 - region.low, from = i.a2 + i.l2 - 1 - region.low, left = i.l2 - 1;
      const last = m.memory[from--];
      m.memory[to--] = last << 4 | last >> 4;
      for (let n = 1; n < i.l1; n += 2) {
        const byte = left-- > 0 ? m.memory[from--] : 0;
        m.memory[to--] = 0xf0 | byte & 15;
        if (n + 1 < i.l1) m.memory[to--] = 0xf0 | byte >> 4;
      }
    },
    ZAP(m, i) {
      both(m, i);
      overlap(i, (one, two) => one >= two);
      const {size, minus} = packed(m, i.a2, i.l2, 2);
      decimalResult(m, i, size, minus && size > 0n);
    },
    CP(m, i) {
      both(m, i); overlap(i);
      m.cc = compare(signed(packed(m, i.a1, i.l1, 1)), signed(packed(m, i.a2, i.l2, 2)));
    },
    AP(m, i) { decimalAdd(m, i, 1n); },
    SP(m, i) { decimalAdd(m, i, -1n); },
    MP(m, i) {
      if (i.l2 > 8 || i.l2 >= i.l1) throw new Interruption(6);
      both(m, i); overlap(i);
      const a = packed(m, i.a1, i.l1, 1), b = packed(m, i.a2, i.l2, 2);
      if (m.memory.subarray(i.a1 - region.low, i.a1 - region.low + i.l2).some(Boolean)) throw new Interruption(7, [{address: i.a1, length: i.l1, operand: 1, why: 'zeros'}]);
      store(m, i.a1, i.l1, a.size * b.size, a.minus !== b.minus);
    },
    DP(m, i) {
      if (i.l2 > 8 || i.l2 >= i.l1) throw new Interruption(6);
      both(m, i); overlap(i);
      const a = packed(m, i.a1, i.l1, 1), b = packed(m, i.a2, i.l2, 2), room = i.l1 - i.l2;
      if (!b.size || a.size / b.size >= 10n ** BigInt(room * 2 - 1)) throw new Interruption(11, [{address: i.a2, length: i.l2, operand: 2, why: b.size ? 'quotient' : 'zero'}]);
      store(m, i.a1, room, a.size / b.size, a.minus !== b.minus);
      store(m, i.a1 + room, i.l2, a.size % b.size, a.minus);
    }
  };
  function decimalAdd(m, i, direction) {
    both(m, i); overlap(i);
    const sum = signed(packed(m, i.a1, i.l1, 1)) + direction * signed(packed(m, i.a2, i.l2, 2));
    decimalResult(m, i, sum, sum < 0n);
  }
  // R3 is the increment. The limit is in R3 itself when it is odd, otherwise in the next register.
  function indexed(m, i, test) {
    const end = m.regs[i.r3 | 1];
    m.regs[i.r1] += m.regs[i.r3];
    if (test(m.regs[i.r1], end)) jump(m, i.a2);
  }

  const privileged = new Set([0x08, 0x09, 0x80, 0x82, 0x83, 0x9c, 0x9d, 0x9e, 0x9f, 0xac, 0xad, 0xae, 0xb1, 0xb6, 0xb7]);

  function fetch(m, address) {
    const start = at(m, address, 2);
    const length = [2, 4, 4, 6][m.memory[start] >> 6];
    at(m, address, length);
    return m.memory.slice(start, start + length);
  }
  function fields(m, bytes) {
    const [, second, third, fourth, fifth, sixth] = bytes, op = byCode[bytes[0]];
    const base = (high, low, index = 0) => (high >> 4 ? m.regs[high >> 4] : 0) + (index ? m.regs[index] : 0) + ((high & 15) << 8 | low) & 0xffffff;
    const i = {r1: second >> 4, r2: second & 15, r3: second & 15, i2: second};
    if (!op || bytes.length === 2) return i;
    if (bytes.length === 4) {
      if (op.format === 'SI') i.a1 = base(third, fourth);
      else i.a2 = base(third, fourth, op.format === 'RX' || op.format === 'MX' ? i.r2 : 0);
      return i;
    }
    i.a1 = base(third, fourth);
    i.a2 = base(fifth, sixth);
    i.l1 = op.format === 'S1' ? second + 1 : i.r1 + 1;
    i.l2 = op.format === 'S1' ? second + 1 : i.r2 + 1;
    return i;
  }
  function perform(m, bytes) {
    const op = byCode[bytes[0]];
    if (!op) throw new Interruption(privileged.has(bytes[0]) ? 2 : 1);
    execute[op.name](m, fields(m, bytes));
    if (op.sets !== '-') m.setBy = op.sets;
  }

  function step(m) {
    if (m.state !== 'ready') return m;
    const from = m.pc;
    let bytes = null;
    m.executed = null;
    try {
      if (m.count >= limits.instructions) throw new Abend('322');
      if (from % 2 || from < region.low || from + 2 > region.low + region.size) {
        // The length of an instruction that cannot be fetched is unpredictable. This machine says two.
        m.ilc = 2;
        m.pc = from + 2 & 0xffffff;
        throw new Interruption(from % 2 ? 6 : 4, [{address: from, length: 2, operand: 0, why: from % 2 ? 'odd' : 'outside'}]);
      }
      bytes = fetch(m, from);
      m.ilc = bytes.length;
      m.pc = from + bytes.length & 0xffffff;
      m.count++;
      perform(m, bytes);
      if (m.pc === exit) m.state = 'ended';
    } catch (error) {
      if (!(error instanceof Interruption) && !(error instanceof Abend)) throw error;
      m.state = 'abend';
      const program = error instanceof Interruption;
      m.abend = {system: program ? error.message : error.system, user: error.user ?? 0, reason: program ? error.code : 0, program,
        at: from, bytes, executed: m.executed, operands: (error.operands ?? []).map(item => ({...item, bytes: bytesAt(m, item.address, item.length)}))};
    }
    return m;
  }
  function run(m, breakpoints = new Set()) {
    do step(m); while (m.state === 'ready' && !breakpoints.has(m.pc));
    return m;
  }

  /* ---------------------------------------------------------------- For the display */
  function bytesAt(m, address, length) {
    const start = address - region.low;
    return start < 0 || start + length > region.size ? null : m.memory.slice(start, start + length);
  }
  // The fields of one instruction, straight from its bytes.
  function describe(bytes) {
    const op = byCode[bytes?.[0]];
    if (!op || bytes.length !== lengthOf(op.code)) return null;
    const digits = Array.from(bytes, byte => hex(byte, 2)).join('');
    const layout = {
      R1: 'R1 -', I: 'I2:2', RR: 'R1 R2', MR: 'M1 R2', RX: 'R1 X2 B2 D2:3', MX: 'M1 X2 B2 D2:3', RS: 'R1 R3 B2 D2:3', SH: 'R1 - B2 D2:3',
      RM: 'R1 M3 B2 D2:3', SI: 'I2:2 B1 D1:3', S1: 'L:2 B1 D1:3 B2 D2:3', S2: 'L1 L2 B1 D1:3 B2 D2:3', S3: 'L1 I3 B1 D1:3 B2 D2:3'
    }[op.format];
    let i = 2;
    const parts = [{label: 'OP', digits: digits.slice(0, 2)}];
    for (const part of layout.split(' ')) {
      const [label, width = 1] = part.split(':');
      parts.push({label, digits: digits.slice(i, i += Number(width))});
    }
    const format = {R1: 'RR', I: 'RR', MR: 'RR', MX: 'RX', SH: 'RS', RM: 'RS', S1: 'SS', S2: 'SS', S3: 'SS'}[op.format] ?? op.format;
    return {name: op.name, format, sets: op.sets, parts};
  }
  // Storage the instruction at the current address is about to use, as far as it can be told in advance.
  function upcoming(m) {
    if (m.state !== 'ready' || m.pc % 2 || !bytesAt(m, m.pc, 6)) return [];
    let bytes = fetch(m, m.pc), i = fields(m, bytes);
    if (bytes[0] === 0x44 && i.a2 % 2 === 0 && bytesAt(m, i.a2, 6)) {
      const mask = i.r1 ? m.regs[i.r1] & 255 : 0;
      bytes = fetch(m, i.a2);
      bytes[1] |= mask;
      i = fields(m, bytes);
    }
    const op = byCode[bytes[0]];
    if (!op) return [];
    if (op.format === 'SI') return [{address: i.a1, length: 1}];
    if (bytes.length === 6) {
      const list = [{address: i.a1, length: i.l1}];
      if (!['TR', 'TRT', 'ED', 'EDMK', 'SRP'].includes(op.name)) list.push({address: i.a2, length: i.l2});
      return list;
    }
    const length = op.size === 'm' ? ((i.r3 - i.r1 + 16) % 16 + 1) * 4 : op.size === 'k' ? selected(i.r3).length : Number(op.size) || 0;
    return length ? [{address: i.a2, length}] : [];
  }
  function decimal(m, address, length) {
    try { return signed(packed(m, address, length, 0)); } catch { return null; }
  }

  return {assemble, load, step, run, psw, describe, upcoming, decimal, encode, decode, hex, bytesAt, region, exit, saveArea, limits, fieldEnd};
})();
