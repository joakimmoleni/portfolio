// Expected values are written by hand from Principles of Operation, never copied from the engine.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
const read = file => readFileSync(new URL(`../assets/js/programs/${file}`, import.meta.url), 'utf8');
const asm = vm.runInThisContext(read('asm-engine.js') + '\nAsm370');
const samples = vm.runInThisContext(read('asm-samples.js') + '\nAsm370Samples');

const LOAD = 0x8000;
const hexOf = bytes => Array.from(bytes, byte => asm.hex(byte, 2)).join('');
const errorsOf = program => program.errors.filter(error => error.severity > 0).map(error => error.id);
// A column-1 word is a label. Everything else is indented for us.
const layout = text => text.trim().split('\n').map(line => line.trim())
  .map(line => /^[A-Z0-9]+: /.test(line) ? line.replace(/^(\w+): */, (_, name) => name.padEnd(9)) : ' '.repeat(9) + line).join('\n');
const build = (code, data = '') => asm.assemble(`${layout('T: CSECT\nUSING *,15\n' + code)}\n${data && layout(data)}\n         END\n`);
function start(code, data) {
  const program = build(code + '\nBR 14', data);
  assert.deepEqual(errorsOf(program), []);
  const m = asm.load(program);
  m.at = name => LOAD + program.symbols.get(name).value;
  m.field = (name, length = program.symbols.get(name).length) => hexOf(asm.bytesAt(m, m.at(name), length));
  m.program = program;
  return m;
}
const go = (code, data) => asm.run(start(code, data));
const r = (m, n) => asm.hex(m.regs[n]);
const object = code => {
  const program = asm.assemble(`T        CSECT\n         USING *,12\nA        DS    CL8\nB        DS    CL8\nX        ${code}\n         END\n`);
  assert.deepEqual(errorsOf(program), [], code);
  return hexOf(program.rows[4].object);
};
const abends = (m, system) => {
  assert.equal(m.state, 'abend');
  assert.equal(m.abend.system, system);
  return m;
};

test('object code matches encodings worked out by hand', () => {
  const known = {
    'LR    12,15': '18CF', 'BALR  12,0': '05C0', 'BASR  12,0': '0DC0', 'BR    14': '07FE', 'NOPR  0': '0700', 'BNER  5': '0775',
    'SPM   4': '0440', 'SVC   35': '0A23', 'MVCL  2,4': '0E24', 'SLR   15,15': '1FFF', 'BCTR  3,0': '0630',
    'STM   14,12,12(13)': '90ECD00C', 'LM    14,12,12(13)': '98ECD00C', 'L     13,4(,13)': '58D0D004', 'L     1,8(2,3)': '58123008',
    'L     1,0(2)': '58120000', 'LA    1,4095': '41100FFF', 'LA    3,A(4)': '4134C000', 'ST    1,B': '5010C008',
    'BCT   4,A': '4640C000', 'B     *+8': '47F0C018', 'BNE   A': '4770C000', 'BC    8,A': '4780C000', 'NOP   0': '47000000',
    'SLL   1,32': '89100020', 'SRDA  2,32': '8E200020', 'SLA   3,1(4)': '8B304001', 'BXLE  2,4,A': '8724C000',
    'STCM  1,7,A': 'BE17C000', 'ICM   2,15,A': 'BF2FC000', 'CLM   3,B\'0001\',A': 'BD31C000',
    "MVI   A,C'*'": '925CC000', 'CLI   0(1),X\'40\'': '95401000', 'TM    A,X\'80\'': '9180C000',
    'MVC   A,B': 'D207C000C008', 'MVC   A+1(7),A': 'D206C001C000', 'MVC   0(80,1),0(2)': 'D24F10002000', 'XC    A(1),A': 'D700C000C000',
    'CLC   A(0),B': 'D500C000C008', 'EX    1,A': '4410C000', 'TR    A,0(5)': 'DC07C0005000', 'ED    A,B': 'DE07C000C008',
    'PACK  A,B(5)': 'F274C000C008', 'UNPK  A(3),B(2)': 'F321C000C008', 'ZAP   A(3),B(1)': 'F820C000C008', 'AP    A(16),B(8)': 'FAF7C000C008',
    'SRP   A,64-1,5': 'F075C000003F', 'MP    A(8),B(2)': 'FC71C000C008', 'DP    A(8),B(2)': 'FD71C000C008', 'MVO   A(4),B(3)': 'F132C000C008'
  };
  for (const [source, expected] of Object.entries(known)) assert.equal(object(source), expected, source);
});

test('constants, alignment, literals and expressions', () => {
  const dc = {
    "DC    C'ABC'": 'C1C2C3', "DC    CL5'AB'": 'C1C2404040', "DC    CL2'ABC'": 'C1C2', "DC    C'IT''S &&'": 'C9E37DE24050', "DC    2C'AB'": 'C1C2C1C2',
    "DC    X'1ABC'": '1ABC', "DC    X'ABC'": '0ABC', "DC    XL3'FF'": '0000FF', "DC    XL1'1234'": '34', "DC    B'101'": '05',
    "DC    F'1,-1'": '00000001FFFFFFFF', "DC    H'-2'": 'FFFE', "DC    FL3'256'": '000100', "DC    3H'7'": '000700070007',
    "DC    P'123'": '123C', "DC    P'12'": '012C', "DC    P'-7'": '7D', "DC    PL3'1'": '00001C', "DC    PL1'123'": '3C', "DC    P'1.50'": '150C',
    "DC    Z'123'": 'F1F2C3', "DC    ZL4'-12'": 'F0F0F1D2', 'DC    AL2(8+2*3)': '000E', 'DC    A(X-A)': '00000010', 'DC    4AL1(*-X)': '00010203',
    "DC    AL1(L'A,C'A',B'11')": '08C103', "DC    D'0'": '0000000000000000', "DC    C'Å'": '5B', 'DC    A(X)': '00000010'
  };
  for (const [source, expected] of Object.entries(dc)) assert.equal(object(source), expected, source);
  const m = start('NOPR 0', 'A1: DC C\'A\'\nF1: DS F\nH1: DS 3H\nD1: DS 0D\nS1: DS CL80\nE1: EQU *-S1\nE2: EQU S1+3\nF2: DC F\'5\'');
  const at = name => m.program.symbols.get(name).value;
  assert.deepEqual(['A1', 'F1', 'H1', 'D1', 'S1', 'E1', 'F2'].map(at), [4, 8, 12, 24, 24, 80, 104]);
  assert.equal(m.program.symbols.get('E2').length, 80);
  // Duplicate literals share storage. The pool puts the longest alignment first.
  const pool = build("CLI =C'A',C'A'\nL 1,=F'1'\nLH 2,=H'2'\nA 1,=F'1'\nMVC 0(8,1),=CL8'X'");
  assert.deepEqual(pool.rows.filter(row => row.kind === 'literal').map(row => [row.source.trim(), row.loc]),
    [["=CL8'X'", 0x18], ["=F'1'", 0x20], ["=H'2'", 0x24], ["=C'A'", 0x26]]);
  assert.equal(pool.rows.find(row => row.source.includes('A 1,')).object[0], 0x5a);
});

test('sections, USING, DSECT, ORG, relocation and continued lines', () => {
  let program = asm.assemble([
    'MAIN     CSECT', '         USING MAIN,12,11', '         USING REC,3', '         L     1,TOTAL', '         LA    2,FAR', '         B     DONE', 'DONE     BR    14',
    "TABLE    DC    256X'00'", '         ORG   TABLE+C\'A\'', "         DC    C'1'", '         ORG', "AFTER    DC    A(DONE)", '         DS    CL4000', 'FAR      DS    F',
    'REC      DSECT', 'KEY      DS    CL6', 'TOTAL    DS    F', '         END   MAIN'
  ].join('\n'));
  assert.deepEqual(errorsOf(program), []);
  assert.equal(hexOf(program.rows[3].object), '58103008');
  assert.equal(hexOf(program.rows[4].object).slice(0, 5), '4120B');
  assert.equal(program.symbols.get('AFTER').value, 0x110);
  const org = program.rows[8];
  assert.deepEqual([org.loc, org.addr1, org.addr2], [0x10e, 0x10e, 0x0e + 0xc1]);
  assert.equal(program.text[14 + 0xc1], 0xf1);
  const m = asm.load(program);
  assert.equal(hexOf(asm.bytesAt(m, LOAD + 0x110, 4)), '0000800C');
  assert.equal(program.symbols.has('TOTAL'), false);
  program = asm.assemble("T        CSECT\n         USING *,15\n" + "         WTO   'ONE".padEnd(71, '.') + 'X\n' + ' '.repeat(15) + "TWO'\n         BR    14\n         END");
  assert.deepEqual(errorsOf(program), []);
  assert.match(asm.run(asm.load(program)).log[0], /^ONE\.+TWO$/);
});

test('messages point at the statement and use the HLASM numbers', () => {
  const first = code => { const {errors} = build(code, 'A1: DS CL4\nW1: DS F\nBIG: DS CL5000\nFAR: DS F'); return errors[0] && errors[0].id + ' ' + errors[0].stmt; };
  assert.equal(first('LHI 1,2'), 'ASMA057E 3');
  assert.equal(first('NOPR 0\nL 1,NOWHERE'), 'ASMA044E 4');
  assert.equal(first('A1: NOPR 0'), 'ASMA043E 4');
  assert.equal(first("MVC A1,C'X"), 'ASMA063E 3');
  assert.equal(first('L 1,FAR'), 'ASMA034E 3');
  assert.equal(first('DROP 15\nL 1,W1'), 'ASMA307E 4');
  assert.equal(first('LR 16,1'), 'ASMA029E 3');
  assert.equal(first('MR 3,5'), 'ASMA029E 3');
  assert.equal(first('LA 1,5000'), 'ASMA307E 3');
  assert.equal(first('LA 1,5000(0,2)'), 'ASMA028E 3');
  assert.equal(first('MVI A1,256'), 'ASMA031E 3');
  assert.equal(first('LR 1'), 'ASMA040S 3');
  assert.equal(first('LR 1,2,3'), 'ASMA173S 3');
  assert.equal(first('AP A1(17),A1'), 'ASMA068S 3');
  assert.equal(first("ST 1,=F'1'"), 'ASMA030E 3');
  assert.equal(first('L 1,A1+1'), 'ASMA033I 3');
  assert.equal(first('L 1,A1(3,4)'), 'ASMA034E 3');
  assert.equal(first("DC F'2147483648'"), 'ASMA072E 3');
  assert.equal(first("DC Q'1'"), 'ASMA065E 3');
  assert.equal(asm.assemble('T        CSECT\n         BR    14').errors[0].id, 'ASMA140W');
  // An instruction with a bad operand still takes its space, so later addresses are right.
  assert.equal(build('L 1,NOWHERE', 'A1: DS F').symbols.get('A1').value, 4);
});

const load = (register, value) => `L ${register},=X'${value}'`;
test('signed arithmetic: result and condition code', () => {
  const cases = [
    ['AR 1,2', '00000001', 'FFFFFFFF', '00000000', 0], ['AR 1,2', '00000001', 'FFFFFFFE', 'FFFFFFFF', 1], ['AR 1,2', '00000001', '00000001', '00000002', 2],
    ['AR 1,2', '7FFFFFFF', '00000001', '80000000', 3], ['AR 1,2', '80000000', 'FFFFFFFF', '7FFFFFFF', 3], ['AR 1,2', '80000000', '80000000', '00000000', 3],
    ['SR 1,2', '00000005', '00000005', '00000000', 0], ['SR 1,2', '80000000', '00000001', '7FFFFFFF', 3], ['SR 1,2', '00000000', '80000000', '80000000', 3],
    ['LCR 1,2', '00000000', '00000005', 'FFFFFFFB', 1], ['LCR 1,2', '00000000', '80000000', '80000000', 3], ['LCR 1,2', '00000007', '00000000', '00000000', 0],
    ['LPR 1,2', '00000000', 'FFFFFFFB', '00000005', 2], ['LPR 1,2', '00000000', '80000000', '80000000', 3], ['LNR 1,2', '00000000', '00000005', 'FFFFFFFB', 1],
    ['LNR 1,2', '00000000', '00000000', '00000000', 0], ['LNR 1,2', '00000000', '80000000', '80000000', 1],
    ['LTR 1,2', '00000000', '80000000', '80000000', 1], ['LTR 1,2', '00000000', '00000000', '00000000', 0], ['LTR 1,2', '00000000', '00000009', '00000009', 2],
    ['CR 1,2', '00000001', '00000001', '00000001', 0], ['CR 1,2', 'FFFFFFFF', '00000001', 'FFFFFFFF', 1], ['CR 1,2', '00000001', 'FFFFFFFF', '00000001', 2],
    ['CLR 1,2', 'FFFFFFFF', '00000001', 'FFFFFFFF', 2], ['CLR 1,2', '00000001', 'FFFFFFFF', '00000001', 1],
    ['ALR 1,2', '00000000', '00000000', '00000000', 0], ['ALR 1,2', '00000001', '00000001', '00000002', 1], ['ALR 1,2', 'FFFFFFFF', '00000001', '00000000', 2], ['ALR 1,2', 'FFFFFFFF', '00000002', '00000001', 3],
    ['SLR 1,2', '00000001', '00000002', 'FFFFFFFF', 1], ['SLR 1,2', '00000005', '00000005', '00000000', 2], ['SLR 1,2', '00000005', '00000002', '00000003', 3], ['SLR 1,2', '00000000', '00000000', '00000000', 2],
    ['NR 1,2', '0000FF00', '00FF0000', '00000000', 0], ['OR 1,2', '0000FF00', '00FF0000', '00FFFF00', 1], ['XR 1,2', '0000FF00', '0000FF00', '00000000', 0]
  ];
  for (const [code, one, two, result, cc] of cases) {
    const m = go(`${load(1, one)}\n${load(2, two)}\n${code}`);
    assert.deepEqual([r(m, 1), m.cc], [result, cc], `${code} ${one} ${two}`);
  }
  const memory = go("LA 1,5\nAH 1,=H'-6'\nLR 2,1\nCH 1,=H'-1'", '');
  assert.deepEqual([r(memory, 1), memory.cc], ['FFFFFFFF', 0]);
  assert.equal(r(go("LA 1,300\nMH 1,=H'-2'"), 1), 'FFFFFDA8');
  assert.equal(r(go(`${load(1, '00010000')}\nMH 1,=X'7FFF'\nMH 1,=H'4'`), 1), 'FFFC0000');
  assert.equal(go("LA 1,1\nCL 1,=X'FFFFFFFF'").cc, 1);
  assert.equal(go(`${load(1, '7FFFFFFF')}\nAL 1,=F'1'`).cc, 1);
  assert.equal(go("SR 1,1\nSL 1,=F'1'").cc, 1);
});

test('register pairs: multiply, divide and their limits', () => {
  let m = go(`${load(3, 'FFFFFFFE')}\n${load(5, '00000003')}\nMR 2,5`);
  assert.deepEqual([r(m, 2), r(m, 3)], ['FFFFFFFF', 'FFFFFFFA']);
  m = go(`${load(3, '80000000')}\nM 2,=X'80000000'`);
  assert.deepEqual([r(m, 2), r(m, 3)], ['40000000', '00000000']);
  m = go("L 2,=F'-7'\nSRDA 2,32\nD 2,=F'2'");
  assert.deepEqual([r(m, 2), r(m, 3)], ['FFFFFFFF', 'FFFFFFFD']);
  m = go("L 2,=F'7'\nSRDA 2,32\nLA 5,2\nLCR 5,5\nDR 2,5");
  assert.deepEqual([r(m, 2), r(m, 3)], ['00000001', 'FFFFFFFD']);
  m = abends(go('SR 2,2\nLA 3,9\nSR 5,5\nDR 2,5'), '0C9');
  assert.equal(r(m, 3), '00000009');
  abends(go("L 2,=F'1'\nSR 3,3\nD 2,=F'1'"), '0C9');
  m = go("L 2,=F'-1'\nL 3,=X'80000000'\nD 2,=F'1'");
  assert.equal(r(m, 3), '80000000');
});

test('shifts keep signs, use six bits and notice overflow', () => {
  const cases = [
    ['SLA 1,1', '3FFFFFFF', '7FFFFFFE', 2], ['SLA 1,1', '40000000', '00000000', 3], ['SLA 1,1', 'C0000000', '80000000', 1], ['SLA 1,1', '80000000', '80000000', 3],
    ['SLA 1,2', '40000001', '00000004', 3], ['SLA 1,31', 'FFFFFFFF', '80000000', 1], ['SLA 1,63', '00000001', '00000000', 3], ['SLA 1,0', '00000000', '00000000', 0],
    ['SRA 1,1', 'FFFFFFFF', 'FFFFFFFF', 1], ['SRA 1,40', '80000000', 'FFFFFFFF', 1], ['SRA 1,1', '00000001', '00000000', 0]
  ];
  for (const [code, before, after, cc] of cases) {
    const m = go(`${load(1, before)}\n${code}`);
    assert.deepEqual([r(m, 1), m.cc], [after, cc], `${code} ${before}`);
  }
  assert.equal(r(go(`${load(1, '80000001')}\nSRL 1,1`), 1), '40000000');
  assert.equal(r(go(`${load(1, '80000001')}\nSLL 1,32`), 1), '00000000');
  assert.equal(r(go(`${load(1, '00000001')}\nLA 2,65\nSLL 1,0(2)`), 1), '00000002');
  let m = go(`${load(2, '00000001')}\n${load(3, '80000000')}\nSLDL 2,1`);
  assert.deepEqual([r(m, 2), r(m, 3)], ['00000003', '00000000']);
  m = go(`${load(2, '80000000')}\nSR 3,3\nSRDL 2,4`);
  assert.deepEqual([r(m, 2), r(m, 3)], ['08000000', '00000000']);
  m = go(`${load(2, '40000000')}\nSR 3,3\nSLDA 2,1`);
  assert.deepEqual([r(m, 2), m.cc], ['00000000', 3]);
});

test('branches, loops and what a link register holds', () => {
  let m = go('BALR 12,0\nBAL 2,*+4\nBAS 3,*+4');
  assert.deepEqual([r(m, 12), r(m, 2), r(m, 3)], ['40008002', '80008006', '0000800A']);
  m = go('CR 1,15\nBALR 12,0');
  assert.equal(r(m, 12), '50008004', 'condition code sits below the length code');
  // Under EX the link length code is that of the EX.
  m = go('EX 0,I1', 'I1: BALR 12,0');
  assert.equal(r(m, 12), '80008004');
  assert.equal(r(go('LA 1,3\nSR 2,2\nL1: LA 2,5(,2)\nBCT 1,L1'), 2), '0000000F');
  assert.equal(r(go('SR 1,1\nBCTR 1,0'), 1), 'FFFFFFFF');
  m = go('SR 1,1\nLA 4,4\nLA 5,12\nSR 2,2\nL1: LA 2,1(,2)\nBXLE 1,4,L1');
  assert.deepEqual([r(m, 1), r(m, 2)], ['00000010', '00000004']);
  m = go("LA 1,12\nL 4,=F'-4'\nSR 5,5\nSR 2,2\nL1: LA 2,1(,2)\nBXH 1,4,L1");
  assert.deepEqual([r(m, 1), r(m, 2)], ['00000000', '00000003']);
  m = go('L 2,=X\'FF000010\'\nLA 1,0(,2)');
  assert.equal(r(m, 1), '00000010', 'LA clears the top byte in 24-bit mode');
  for (const [name, taken] of Object.entries({BE: [0], BNE: [1, 2, 3], BL: [1], BM: [1], BH: [2], BP: [2], BO: [3], BNO: [0, 1, 2], BNH: [0, 1, 3], BNL: [0, 2, 3], B: [0, 1, 2, 3], NOP: []})) {
    for (let cc = 0; cc < 4; cc++) {
      const run = go(`L 3,=X'${cc}0000000'\nSPM 3\nSR 4,4\nSPM 3\n${name} OUT\nLA 4,1\nOUT: NOPR 0`);
      assert.equal(run.regs[4] === 0, taken.includes(cc), `${name} with CC ${cc}`);
    }
  }
});

test('storage moves and logic', () => {
  let m = go("MVI A,C'-'\nMVC A+1(L'A-1),A", 'A: DC CL6\'SECRET\'\nB: DC C\'!\'');
  assert.equal(m.field('A'), '606060606060');
  assert.equal(m.field('B'), '4F');
  m = go('XC A,A\nLR 3,1', "A: DC XL4'0102'");
  assert.deepEqual([m.field('A'), m.cc], ['00000000', 0]);
  assert.equal(go('OC A,A', "A: DC XL4'0100'").cc, 1);
  assert.equal(go('NC A,B', "A: DC X'F0'\nB: DC X'0F'").cc, 0);
  for (const [one, two, cc] of [["C'AB'", "C'AB'", 0], ["C'AB'", "C'AC'", 1], ["C'A1'", "C'AB'", 2], ["X'7F'", "X'80'", 1]]) assert.equal(go('CLC A,B', `A: DC ${one}\nB: DC ${two}`).cc, cc);
  for (const [mask, cc] of [['00', 0], ['0A', 0], ['80', 3], ['C0', 1], ['A5', 3], ['FF', 1]]) assert.equal(go(`TM A,X'${mask}'`, "A: DC X'A5'").cc, cc, `TM A5 ${mask}`);
  assert.equal(go("CLI A,X'01'", "A: DC X'FF'").cc, 2);
  m = go("OI A,X'0F'\nXI A,X'FF'", "A: DC X'F0'");
  assert.deepEqual([m.field('A'), m.cc], ['00', 0]);
  m = go('MVN A,B\nMVZ C,B', "A: DC X'1234'\nB: DC X'ABCD'\nC: DC X'1234'");
  assert.deepEqual([m.field('A'), m.field('C')], ['1B3D', 'A2C4']);
  m = go("L 2,=X'11223344'\nSTCM 2,B'0101',A\nSR 3,3\nICM 3,B'1010',B\nCLM 2,B'1000',=X'12'", "A: DS XL2\nB: DC X'80FF'");
  assert.deepEqual([m.field('A'), r(m, 3), m.cc], ['2244', '8000FF00', 1]);
  assert.equal(go("ICM 3,15,A", "A: DC F'0'").cc, 0);
  assert.equal(go("ICM 3,15,A", "A: DC F'-1'").cc, 1);
  assert.equal(go("ICM 3,15,A", "A: DC F'1'").cc, 2);
  m = go('LR 3,15\nDROP 15\nUSING T,3\nLR 4,14\nLM 14,1,A\nSTM 15,0,B\nLR 14,4', "A: DC F'1,2,3,4'\nB: DS 2F");
  assert.deepEqual([r(m, 15), r(m, 0), r(m, 1), m.field('B', 8)], ['00000002', '00000003', '00000004', '0000000200000003']);
});

test('EX borrows its length, TR and TRT follow the table, MVCL pads', () => {
  let m = go('LA 1,2\nEX 1,M1', "M1: MVC A(0),B\nA: DC C'-----'\nB: DC C'ABCDE'");
  assert.equal(asm.decode(asm.bytesAt(m, m.at('A'), 5)), 'ABC--');
  assert.equal(m.field('M1', 6).slice(0, 4), 'D200', 'the target in storage is left alone');
  const table = "A: DC C'k9ä'\nT1: DC 256AL1(*-T1)\nORG T1+C'k'\nDC C'K'\nORG";
  m = go('TR A,T1', table);
  assert.equal(asm.decode(asm.bytesAt(m, m.at('A'), 3)), 'K9ä');
  const scan = "A: DC C'AB,D'\nT1: DC 256X'00'\nORG T1+C','\nDC X'08'\nORG";
  m = go("L 1,=X'FF000000'\nL 2,=F'-1'\nTRT A,T1", scan);
  assert.deepEqual([m.cc, m.regs[1] & 0xffffff, m.regs[1] >>> 24, r(m, 2)], [1, m.at('A') + 2, 0xff, 'FFFFFF08']);
  assert.equal(go('TRT A(3),T1', scan).cc, 2);
  assert.equal(go('TRT A(2),T1', scan).cc, 0);
  m = go("LA 2,A\nLA 3,6\nLA 4,B\nLA 5,2\nICM 5,8,=C'*'\nMVCL 2,4", "A: DS CL6\nB: DC C'XY'");
  assert.deepEqual([m.field('A'), m.cc, m.regs[2], r(m, 3), r(m, 5)], ['E7E85C5C5C5C', 2, m.at('A') + 6, '00000000', '5C000000']);
  m = go('LA 2,A+1\nLA 3,4\nLA 4,A\nLA 5,4\nMVCL 2,4', "A: DC C'ABCDE'");
  assert.deepEqual([m.cc, m.field('A')], [3, 'C1C2C3C4C5']);
});

const decimals = (code, one, two, more = '') => {
  const m = go(code, `A: DC X'${one}'\nB: DC X'${two}'\n${more}`);
  return m.state === 'abend' ? m.abend.system : [m.field('A'), m.cc];
};
test('packed decimal: signs, zero, overflow and condition codes', () => {
  const cases = [
    ['AP A,B', '123C', '001C', '124C', 2], ['AP A,B', '123F', '001F', '124C', 2], ['AP A,B', '005A', '010E', '015C', 2], ['AP A,B', '005B', '1C', '004D', 1],
    ['AP A,B', '005C', '005D', '000C', 0], ['AP A,B', '000D', '000D', '000C', 0], ['AP A,B', '999C', '001C', '000C', 3], ['AP A,B', '999D', '001D', '000D', 3], ['AP A,B', '999D', '002D', '001D', 3],
    ['AP A,B', '9C', '00010C', '9C', 3], ['AP A,B', '5C', '00001C', '6C', 2], ['AP A,A', '012C', '0C', '024C', 2],
    ['SP A,B', '005C', '005C', '000C', 0], ['SP A,B', '005C', '007C', '002D', 1], ['SP A,B', '000D', '000C', '000C', 0], ['SP A,A', '7D', '0C', '0C', 0],
    ['ZAP A,B', 'FFFFFF', '123F', '00123C', 2], ['ZAP A,B', '4040', '0D', '000C', 0], ['ZAP A,B', '00', '012D', '2D', 3], ['ZAP A,B', '00', '010D', '0D', 3], ['ZAP A,B', '0000', '5B', '005D', 1],
    ['CP A,B', '000D', '0C', '000D', 0], ['CP A,B', '001C', '2F', '001C', 1], ['CP A,B', '001C', '00002D', '001C', 2], ['CP A,B', '999D', '999C', '999D', 1],
    ['SRP A,1,0', '00123C', '00', '01230C', 2], ['SRP A,3,0', '00123D', '00', '23000D', 3], ['SRP A,64-1,5', '00125D', '00', '00013D', 1], ['SRP A,64-1,5', '00124C', '00', '00012C', 2],
    ['SRP A,64-3,0', '00125D', '00', '00000C', 0], ['SRP A,64-3,5', '00500F', '00', '00001C', 2], ['SRP A,0,0', '00000B', '00', '00000C', 0], ['SRP A,64-32,9', '99999C', '00', '00000C', 0], ['SRP A,3,0', '12000D', '00', '00000D', 3]
  ];
  for (const [code, one, two, result, cc] of cases) assert.deepEqual(decimals(code, one, two), [result, cc], `${code} ${one} ${two}`);
});

test('decimal multiply and divide', () => {
  // The condition code stays what it was: CR 1,1 leaves 0, CR 1,15 leaves 1.
  assert.deepEqual(decimals('CR 1,15\nMP A,B', '00012C', '5D'), ['00060D', 1]);
  assert.deepEqual(decimals('CR 1,15\nMP A,B', '00000C', '5D'), ['00000D', 1], 'a zero product keeps its algebraic sign');
  assert.equal(decimals('MP A,B', '12345C', '5C'), '0C7', 'no room of zero bytes');
  assert.equal(decimals('MP A,B', '005C', '005C'), '0C6');
  assert.deepEqual(decimals('CR 1,15\nDP A,B', '0000017C', '5D'), ['00003D2C', 1]);
  assert.deepEqual(decimals('CR 1,1\nDP A,B', '0000017D', '5C'), ['00003D2D', 0]);
  assert.deepEqual(decimals('CR 1,1\nDP A,B', '0000100D', '5C'), ['00020D0D', 0], 'a zero remainder keeps the sign of the dividend');
  assert.equal(decimals('DP A,B', '00177C', '0C'), '0CB');
  assert.equal(decimals('DP A,B', '10000C', '1C'), '0CB');
  assert.equal(decimals('DP A,B', '017C', '005C'), '0C6');
});

test('invalid packed data gives S0C7 and names the byte', () => {
  for (const [one, two] of [['404040', '1C'], ['000000', '1C'], ['0A1C', '1C'], ['A01C', '1C'], ['001C', 'F1F2'], ['001C', '11']]) assert.equal(decimals('AP A,B', one, two), '0C7', `${one} ${two}`);
  const m = go('AP A,B', "A: DC P'0'\nB: DC C'12'");
  assert.equal(m.abend.reason, 7);
  assert.equal(m.abend.at, 0x8000);
  assert.equal(m.pc, 0x8006, 'the PSW points past the failing instruction');
  assert.equal(m.ilc, 6);
  const [{operand, why, byte, bytes}] = m.abend.operands;
  assert.deepEqual([operand, why, byte, hexOf(bytes)], [2, 'digit', m.at('B'), 'F1F2']);
  assert.equal(m.field('A'), '0C');
  assert.equal(decimals('ZAP A,B', '00', '40'), '0C7');
  assert.equal(decimals('CP A,B', '00', '1C'), '0C7');
  assert.equal(decimals('SRP A,1,0', '40', '00'), '0C7');
  assert.equal(decimals('CVB 1,A', '4040404040404040', '00'), '0C7');
  // Operands may share storage only if they end together.
  assert.deepEqual(decimals('AP A,A+1(1)', '011C', '00'), ['012C', 2]);
  assert.equal(decimals('AP A,A(1)', '1C1C', '00'), '0C7');
  assert.deepEqual(decimals('ZAP A(2),A(1)', '1C00', '00'), ['001C', 2]);
  assert.equal(decimals('ZAP A(1),A(2)', '001C', '00'), '0C7');
});

test('PACK, UNPK, MVO, CVB and CVD', () => {
  const cases = [
    ['PACK A,B', '000000', 'F1F2F3', '00123F'], ['PACK A,B', '0000', 'F1F2F3F4', '234F'], ['PACK A,B', '00', 'F5', '5F'], ['PACK A,A', 'F1F2F3', '00', '00123F'], ['PACK A,B', '0000', 'C1C2D3', '123D'], ['PACK A,B', '00', '40', '04'],
    ['UNPK A,B', '000000', '123C', 'F1F2C3'], ['UNPK A,B', '0000000000', '123C', 'F0F0F1F2C3'], ['UNPK A,B', '0000', '00123D', 'F2D3'], ['UNPK A,B', '00000000', '12345C', 'F2F3F4C5'],
    ['MVO A,B', '0000000C', '123456', '0123456C'], ['MVO A,B', '00005D', '123456', '23456D'], ['MVO A,B', '00000F', '12', '00012F']
  ];
  for (const [code, one, two, result] of cases) assert.equal(decimals(code, one, two)[0], result, `${code} ${one} ${two}`);
  for (const [field, value] of [['000002147483647C', '7FFFFFFF'], ['000002147483648D', '80000000'], ['000000000000001F', '00000001'], ['000000000000000D', '00000000']]) {
    const m = go('CVB 1,A', `A: DC X'${field}'`);
    assert.deepEqual([m.state, r(m, 1)], ['ended', value]);
  }
  // Out of range completes with the low-order bits and then interrupts.
  let m = abends(go('CVB 1,A', "A: DC X'000002147483648C'"), '0C9');
  assert.equal(r(m, 1), '80000000');
  m = abends(go('CVB 1,A', "A: DC X'000004294967297C'"), '0C9');
  assert.equal(r(m, 1), '00000001');
  for (const [value, field] of [['7FFFFFFF', '000002147483647C'], ['80000000', '000002147483648D'], ['00000000', '000000000000000C'], ['FFFFFFFF', '000000000000001D']]) {
    assert.equal(go(`${load(1, value)}\nCVD 1,D1`, 'D1: DS D').field('D1'), field);
  }
});

test('ED fills, floats and reports the last field', () => {
  const edit = (pattern, source, code = 'ED A,B') => {
    const m = go(code, `A: DC X'${pattern}'\nB: DC X'${source}'`);
    return m.state === 'abend' ? m.abend.system : [asm.decode(asm.bytesAt(m, m.at('A'), pattern.length / 2)), m.cc, m.regs[1] - m.at('A')];
  };
  const is = (actual, text, cc) => assert.deepEqual(actual.slice(0, 2), [text, cc]);
  is(edit('402020202120', '00061C'), '    61', 2);
  is(edit('402020202120', '00000C'), '     0', 0);
  // 1,234,567 in cents with a floating minus: fill, comma, decimal point and CR for credit.
  const money = '4020206B2020214B202040C3D9';
  is(edit(money, '1234567D'), ' 12,345.67 CR', 1);
  is(edit(money, '1234567C'), ' 12,345.67   ', 2);
  is(edit(money, '0000005C'), '       .05   ', 2);
  is(edit(money, '0000000D'), '       .00 CR', 0);
  is(edit('5C2020214B2020', '00042C'), '****.42', 2);
  // Fields are separated by 22, and only the last one decides the condition code.
  is(edit('40202022202020', '12000C'), ' 12    ', 0);
  assert.equal(edit('402020', 'A1'), '0C7');
  // EDMK leaves the address of the first significant digit in register 1, or nothing at all.
  assert.deepEqual(edit('402020202120', '00061C', 'EDMK A,B'), ['    61', 2, 4]);
  assert.equal(go('EDMK A,B', "A: DC X'402020202120'\nB: DC X'00000C'").regs[1], 0x7fa0);
});

test('EX of an EX, bad opcodes and every program interruption', () => {
  abends(go("DC X'0000'"), '0C1');
  abends(go("DC X'82000000'"), '0C2');
  abends(go('EX 0,*'), '0C3');
  let m = abends(go("L 1,=X'00000010'\nL 2,0(,1)"), '0C4');
  assert.deepEqual([m.abend.operands[0].address, m.pc], [0x10, 0x8008]);
  abends(go('SR 1,1\nST 1,0(,1)'), '0C4');
  m = abends(go("L 1,=X'00FF0000'\nBR 1"), '0C4');
  assert.deepEqual([m.abend.at, m.pc], [0xff0000, 0xff0002]);
  m = abends(go('B *+5'), '0C6');
  assert.deepEqual([m.abend.at, m.pc, m.ilc], [0x8005, 0x8007, 2]);
  abends(go("DC X'1C35'"), '0C6');
  abends(go("DC X'8E300020'"), '0C6');
  abends(go('EX 0,A+1', 'A: DS F'), '0C6');
  const enable = mask => `L 3,=X'0${mask}000000'\nSPM 3\n`;
  // Overflow interrupts only when its mask bit is on, and the result is stored first.
  m = go(`${load(1, '7FFFFFFF')}\nA 1,=F'1'`);
  assert.deepEqual([m.state, m.cc], ['ended', 3]);
  m = abends(go(`${enable(8)}${load(1, '7FFFFFFF')}\nA 1,=F'1'`), '0C8');
  assert.deepEqual([r(m, 1), m.cc, asm.psw(m)[0]], ['80000000', 3, '078D3800']);
  abends(go(`${enable(8)}${load(1, '40000000')}\nSLA 1,1`), '0C8');
  assert.equal(go(`${enable(4)}${load(1, '40000000')}\nSLA 1,1`).state, 'ended');
  m = abends(go(`${enable(4)}AP A,A`, "A: DC P'9'"), '0CA');
  assert.deepEqual([m.field('A'), m.cc], ['8C', 3]);
  assert.equal(go('AP A,A', "A: DC P'9'").state, 'ended');
  abends(go('L1: B L1'), '322');
  abends(go("LR 12,15\nDROP 15\nUSING T,12\nL1: WTO 'AGAIN'\nB L1"), '722');
  abends(go('SVC 200'), 'FC8');
  m = abends(go('LA 1,99\nSVC 13'), '000');
  assert.equal(m.abend.user, 99);
});

test('entry conditions, PSW, WTO and the way home', () => {
  const m = start("STM 14,12,12(13)\nWTO 'HEJ DÅ, ÅÄÖ'\nLA 15,8\nL 14,12(,13)");
  assert.deepEqual([m.pc, r(m, 15), r(m, 13), m.regs[14] === asm.exit], [0x8000, '00008000', asm.hex(asm.saveArea), true]);
  assert.deepEqual(asm.psw(m), ['078D0000', '00008000']);
  assert.deepEqual(asm.upcoming(m), [{address: asm.saveArea + 12, length: 60}]);
  asm.run(m);
  assert.deepEqual([m.state, m.regs[15], ...m.log], ['ended', 8, 'HEJ DÅ, ÅÄÖ']);
  const list = go("WTO MF=(E,M1)", "M1: WTO 'LATER',MF=L");
  assert.deepEqual(list.log.slice(), ['LATER']);
  // The expansion is the ordinary one: CNOP, BAL around the text, SVC 35.
  const rows = build("WTO 'HEJ'\nBR 14").rows.filter(row => row.generated && row.object);
  assert.deepEqual(rows.map(row => hexOf(row.object)), ['4510F00C', '0007', '0000', 'C8C5D1', '0A23']);
});

test('breakpoints stop before the statement and a run can go on', () => {
  const m = start('LA 1,1\nLA 1,2\nLA 1,3');
  asm.run(m, new Set([0x8008]));
  assert.deepEqual([m.pc, m.regs[1], m.state], [0x8008, 2, 'ready']);
  asm.run(m, new Set([0x8008]));
  assert.deepEqual([m.regs[1], m.state], [3, 'ended']);
});

test('the byte view of an instruction', () => {
  const view = asm.describe([0xfa, 0x32, 0xc0, 0x1a, 0xd0, 0x20]);
  assert.equal(view.name + ' ' + view.format, 'AP SS');
  assert.deepEqual(view.parts.map(({label, digits}) => label + ' ' + digits), ['OP FA', 'L1 3', 'L2 2', 'B1 C', 'D1 01A', 'B2 D', 'D2 020']);
  assert.equal(asm.describe([0]), null);
});

const source = id => samples.find(sample => sample.id === id).source;
function play(text) {
  const program = asm.assemble(text);
  assert.deepEqual(errorsOf(program), []);
  const m = asm.run(asm.load(program));
  m.program = program;
  return m;
}
const total = m => { const {value, length} = m.program.symbols.get('TOTAL'); return asm.decimal(m, LOAD + value, length); };
test('the samples do what the menu says', () => {
  assert.deepEqual(play(source('hej')).log.slice(), ['HEJ FRÅN STOCKHOLM']);
  assert.deepEqual(play(source('summa')).log.slice(), ['SUMMAN ÄR 55']);
  assert.deepEqual(play(source('sudda')).log.slice(), ['KOM IHÅG ATT KÖPA JÄST', '-'.repeat(22)]);
  assert.deepEqual(play(source('versaler')).log.slice(), ['KARDEMUMMA, TVÅ SKEDAR']);
  for (const {id, source: text} of samples) {
    if (id !== 'bullar') assert.deepEqual([play(text).state, play(text).regs[15]], ['ended', 0], id);
    assert.ok(text.split('\n').every(line => line.length < 72), id);
  }
});
test('the bun counter dumps, and more than one repair brings it home', () => {
  const broken = play(source('bullar'));
  abends(broken, '0C7');
  assert.deepEqual([broken.abend.operands[0].operand, hexOf(broken.abend.operands[0].bytes)], [2, 'F1F2']);
  const pack = source('bullar').replace('NEXT     AP    TOTAL,0(2,R3) ', 'NEXT     PACK  WORK,0(2,R3)\n         AP    TOTAL,WORK    ');
  const constants = source('bullar').replace(/C'(12|08|24|17)' /g, "PL2'$1'").replace(/C'(12|08|24|17)'/g, "PL2'$1'");
  for (const repaired of [pack, constants]) {
    const m = play(repaired);
    assert.deepEqual([m.state, m.regs[15], total(m), ...m.log], ['ended', 0, 61n, 'BULLAR TOTALT:     61']);
  }
});

test('a sample hands registers 2 to 13 back the way it got them', () => {
  for (const {id, source: text} of samples) {
    if (id === 'bullar') continue;
    const m = asm.load(asm.assemble(text)), before = [...m.regs].slice(2, 14);
    asm.run(m);
    assert.deepEqual([...m.regs].slice(2, 14), before, id);
  }
});

test('É and the backslash sit where code page 278 has them', () => {
  assert.equal(object("DC C'É'"), 'E0');
  assert.equal(object("DC C'\\'"), '71');
});

test('an absurd duplication factor is refused at once', () => {
  for (const statement of ['DC 1000000A(1)', 'DS 99999999999F']) {
    assert.ok(errorsOf(asm.assemble(`T        CSECT\nX        ${statement}\n         END\n`)).length, statement);
  }
});
