# Assembler Bench

`assets/js/programs/asm-engine.js` holds the assembler and the processor, with no DOM. `asm-samples.js` holds the programs in the menu, `asm.js` and `assets/css/programs/asm.css` the window. Nothing loads until someone opens it. `node --test scripts/test-asm.mjs` covers the engine and the samples.

`assemble(source)` returns listing rows, messages, relocatable bytes and symbols. `load(program)` relocates them to 00008000. `step(m)` fetches and executes bytes from storage. The source is never consulted, so self-modifying code works.

## What it understands

- The instructions are the lines of `catalogue`, plus extended branch mnemonics in both forms. No floating point, no relative or 64-bit instructions.
- CSECT, DSECT, START, USING, DROP, EQU, ORG, CNOP, LTORG, literals, DC and DS (A B C F H P X Y Z, and D and E for space or zero), PRINT, END.
- `YREGS`, and `WTO` as `'text'`, `'text',MF=L` or `MF=(E,address)`. No other macros.
- Columns are free, but column 72 continues a line, as always.

## Adding an instruction

LOAD AND TEST is `12 LTR RR - sign` in the catalogue: code, mnemonic, format, storage operand, condition code family. The comment above the table explains each column. To add COMPARE LOGICAL LONG:

1. Catalogue: `0F CLCL RR - compare`. It assembles now. Add `CLCL` to `evenPairs`, since both registers must be even, and extend the MVCL test in `machine()` to it.
2. `execute`: `CLCL(m, i) { … }`. Registers are in `m.regs`, `i.r1` and `i.a2` are already decoded. Read storage through `at(m, address, length, operand)`, which raises S0C4, and set `m.cc`.
3. `names` in `asm.js`: `CLCL COMPARE LONG`.
4. `scripts/test-asm.mjs`: one encoding (`'CLCL  2,4': '0F24'`) and one case for each condition code. Take expected values from Principles of Operation, not from a run.

## Choices

- System/370, 24-bit addresses, EC-mode PSW. BAL and BALR leave ILC, CC and program mask in the top byte.
- The program mask starts at zero, as MVS gives it. Overflow sets CC 3 and carries on. `SPM` turns on S0C8 and S0CA.
- Packed results get C or D. A zero is positive, except after MP and DP and when digits were lost.
- EBCDIC is code page 278, so Å Ä Ö are X'5B', X'7B' and X'7C', and valid in names. Change `page` for another.
- Two million instructions give S322, 500 WTOs S722. The return code is the low 12 bits of R15.

## Where it differs from the machine

- The region is 12 KB. Every reference outside it is S0C4 reason 4, including low storage, which real programs may read. Uninitialised storage is zero.
- Storage operands are checked before anything is stored. Hardware may stop halfway through.
- Where the architecture leaves something open, one answer is fixed: an instruction that cannot be fetched counts as two bytes, badly overlapping packed fields are always S0C7.
- Forward references work in more places than HLASM allows. Message numbers and most of the wording are HLASM's, but there are far fewer of them.
- Floating-point instructions give S0C1. Severity 8 or higher does not run.
