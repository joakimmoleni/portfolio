// The programs in the menu. Standard columns: name 1, operation 10, operands 16.
const Asm370Samples = [
  {
    id: 'bullar', sv: 'Bullräknaren', en: 'The bun counter', total: 61,
    note: ['Fyra plåtar bullar ska räknas ihop. Tryck på Kör. Det går inte så bra, men dumpen säger varför.',
      'Four trays of buns to add up. Press Run. It doesn’t go well, but the dump says why.'],
    source: `* FOUR TRAYS OF CINNAMON BUNS. HOW MANY IS THAT?
         PRINT NOGEN
BULLAR   CSECT
         YREGS
         STM   R14,R12,12(R13)     SAVE THE CALLER'S REGS
         LR    R12,R15             R15 IS OUR OWN ADDRESS
         USING BULLAR,R12
*
         ZAP   TOTAL,=P'0'         NOTHING COUNTED YET
         LA    R3,PLÅTAR           FIRST TRAY
         LA    R4,4                FOUR OF THEM
NEXT     AP    TOTAL,0(2,R3)       ADD THIS TRAY
         LA    R3,2(,R3)           ON TO THE NEXT
         BCT   R4,NEXT
*
         MVC   ANTAL,=X'402020202120'
         ED    ANTAL,TOTAL         MAKE IT READABLE
         WTO   MF=(E,MSG)          AND SAY IT
*
         LM    R14,R12,12(R13)     PUT EVERYTHING BACK
         SLR   R15,R15             RETURN CODE 0
         BR    R14
*
PLÅTAR   DC    C'12'               BUNS PER TRAY, AS TYPED
         DC    C'08'
         DC    C'24'
         DC    C'17'
TOTAL    DS    PL3
WORK     DS    PL2                 ROOM FOR A PACKED TRAY
MSG      WTO   'BULLAR TOTALT: ......',MF=L
ANTAL    EQU   MSG+4+15,6
         END   BULLAR
`
  },
  {
    id: 'hej', sv: 'Hej', en: 'Hello',
    note: ['WTO är ett makro. Listningen visar vad det blir: hoppa över texten, peka ut den, be operativsystemet skriva.',
      'WTO is a macro. The listing shows what it becomes: jump over the text, point at it, ask the system to print it.'],
    source: `* THE SHORTEST PROGRAM WORTH RUNNING
HEJ      CSECT
         USING HEJ,15
         ST    14,12(13)           WTO MAY USE R14
         WTO   'HEJ FRÅN STOCKHOLM'
         L     14,12(13)
         BR    14                  WTO LEFT A ZERO IN R15
         END   HEJ
`
  },
  {
    id: 'summa', sv: 'Summan av 1 till 10', en: 'The sum of 1 to 10',
    note: ['BCT räknar ner och hoppar tills registret är noll. Stega och håll ögonen på R3 och R4.',
      'BCT counts down and branches until the register is zero. Step through it and watch R3 and R4.'],
    source: `* 10 + 9 + 8 ... + 1
SUMMA    CSECT
         USING SUMMA,15
         STM   14,12,12(13)        SAVE THE CALLER'S REGS
         SR    3,3                 THE SUM
         LA    4,10                THE COUNTER
LOOP     AR    3,4
         BCT   4,LOOP              AGAIN, UNTIL R4 IS ZERO
*
         CVD   3,DOUBLE            BINARY TO PACKED
         UNPK  SVAR,DOUBLE         PACKED TO ZONED
         OI    SVAR+1,X'F0'        THE SIGN IS IN THE WAY
         WTO   MF=(E,MSG)
         LM    14,12,12(13)        PUT EVERYTHING BACK
         SLR   15,15               RETURN CODE 0
         BR    14
*
DOUBLE   DS    D
MSG      WTO   'SUMMAN ÄR ..',MF=L
SVAR     EQU   MSG+4+10,2
         END   SUMMA
`
  },
  {
    id: 'sudda', sv: 'Sudda ett fält', en: 'Clear a field',
    note: ['MVC flyttar ett tecken i taget från vänster. Flyttar man fältet ett steg in i sig självt hinner det första tecknet ikapp.',
      'MVC moves one byte at a time from the left. Move a field one step into itself and the first byte catches up.'],
    source: `* A MOVE THAT TRIPS OVER ITSELF, ON PURPOSE
SUDDA    CSECT
         USING SUDDA,12
         STM   14,12,12(13)        SAVE THE CALLER'S REGS
         LR    12,15
         WTO   MF=(E,MSG)          BEFORE
         MVI   TEXT,C'-'           ONE CHARACTER
         MVC   TEXT+1(L'TEXT-1),TEXT    THE REST FOLLOW
         WTO   MF=(E,MSG)          AFTER
         LM    14,12,12(13)        PUT EVERYTHING BACK
         SLR   15,15               RETURN CODE 0
         BR    14
*
MSG      WTO   'KOM IHÅG ATT KÖPA JÄST',MF=L
TEXT     EQU   MSG+4,22
         END   SUDDA
`
  },
  {
    id: 'versaler', sv: 'Versaler', en: 'Upper case',
    note: ['TR slår upp varje tecken i en tabell. EX lånar ut längden, som annars sitter fast i instruktionen.',
      'TR looks every character up in a table. EX lends it a length that is otherwise fixed in the instruction.'],
    source: `* UPPER CASE THROUGH A TABLE
VERSALER CSECT
         USING VERSALER,15
         STM   14,12,12(13)        SAVE THE CALLER'S REGS
         LA    3,L'TEXT-1          THE MACHINE COUNTS FROM ZERO
         EX    3,ÄNDRA
         WTO   MF=(E,MSG)
         LM    14,12,12(13)        PUT EVERYTHING BACK
         SLR   15,15               RETURN CODE 0
         BR    14
ÄNDRA    TR    TEXT(0),TABELL      EX FILLS IN THE LENGTH
*
MSG      WTO   'kardemumma, två skedar',MF=L
TEXT     EQU   MSG+4,22
*
TABELL   DC    256AL1(*-TABELL)    EVERY CHARACTER IS ITSELF
         ORG   TABELL+C'a'         EXCEPT THESE
         DC    C'ABCDEFGHI'
         ORG   TABELL+C'j'
         DC    C'JKLMNOPQR'
         ORG   TABELL+C's'
         DC    C'STUVWXYZ'
         ORG   TABELL+C'å'
         DC    C'Å'
         ORG   TABELL+C'ä'
         DC    C'Ä'
         ORG   TABELL+C'ö'
         DC    C'Ö'
         ORG
         END   VERSALER
`
  }
];
