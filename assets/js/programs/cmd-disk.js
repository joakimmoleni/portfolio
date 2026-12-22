// What is on C:. Career facts are read from the CV and the pages when someone
// asks for them, so they are never written down twice.
const CommandDisk = (() => {
  'use strict';
  const file = (name, date, text, more) => ({name, date, text, ...more});
  const program = (name, date, bytes, run, more) => ({name, date, bytes, run, ...more});
  const folder = (name, date, items, more) => ({name, date, dir: true, items, ...more});

  function contents(choose) {
    let cv;
    const fetched = async path => {
      const response = await fetch(path);
      if (!response.ok) throw new Error(path);
      return response;
    };
    // A failed request is not kept, so the next attempt gets a fresh one.
    const resume = () => cv ??= fetched('./assets/data/resume-data.json').then(response => response.json()).catch(error => { cv = null; throw error; });
    const page = (name, date, path, more) => ({
      name, date, readonly: true, ...more,
      load: async () => (await fetched(path)).text().then(text => text.replace(/\r\n?/g, '\n'))
    });
    const local = (item, key) => choose(item[key + '_sv'] ?? item[key], item[key]);
    const cvText = async () => {
      const data = await resume(), {personal} = data;
      return [
        personal.name.toUpperCase(), `${local(personal, 'title')}, ${local(personal, 'location')}`, '',
        local(data, 'profile'), '',
        ...data.experience.map(job => `${job.company}\n  ${local(job, 'years')}  ${local(job, 'role')}`),
        '', choose('Resten: start cv', 'The rest: start cv'), ''
      ].join('\n');
    };
    const contactText = async () => {
      const {personal} = await resume();
      return `${personal.name}\n\n${choose('Mejl    ', 'Email   ')}  ${personal.email}\nGitHub    ${personal.github}\nLinkedIn  ${personal.linkedin}\n\n${choose('start kontakt', 'start contact')}\n`;
    };
    const jobText = id => async () => {
      const job = (await resume()).experience.find(item => item.id === id);
      return `${job.company}\n${local(job, 'role')}, ${local(job, 'years')}\n\n${local(job, 'highlights').map(line => '- ' + line).join('\n')}\n\n${choose('Mer: start projekt', 'More: start projects')}\n`;
    };
    const nested = ['Ny mapp (2)', 'Ny mapp (3)', 'Ny mapp (4)'].reduceRight((items, name, i) => [
      folder([name, name.replace('Ny mapp', 'New Folder')], '1999-08-14 23:5' + (i + 6), items, {hidden: i === 0})
    ], [file(['LÄSMIG.TXT', 'README.TXT'], '1999-08-14 23:59', ['Hit hittar ingen, tänkte man.\n', 'Nobody will ever find this, was the thinking.\n'])]);

    return folder('', '2000-02-17 08:00', [
      file('AUTOEXEC.BAT', '2000-02-17 09:14', [
        '@echo off\nrem Den här filen läses inte längre av någon.\nrem Utom av dig.\nset EDITOR=vim\n',
        '@echo off\nrem Nobody reads this file any more.\nrem Except you.\nset EDITOR=vim\n'
      ]),
      file('BOOT.INI', '2000-02-17 08:02', [
        '[boot loader]\ntimeout=30\ndefault=multi(0)disk(0)rdisk(0)partition(1)\\WINNT\n[operating systems]\nmulti(0)disk(0)rdisk(0)partition(1)\\WINNT="JM OS 2000" /fastdetect\nmulti(0)disk(0)rdisk(0)partition(2)\\S390="Den stora datorn" /nomouse\n',
        '[boot loader]\ntimeout=30\ndefault=multi(0)disk(0)rdisk(0)partition(1)\\WINNT\n[operating systems]\nmulti(0)disk(0)rdisk(0)partition(1)\\WINNT="JM OS 2000" /fastdetect\nmulti(0)disk(0)rdisk(0)partition(2)\\S390="The big computer" /nomouse\n'
      ], {hidden: true, system: true, readonly: true}),
      {name: 'PAGEFILE.SYS', date: '2000-02-17 08:00', bytes: 201326592, hidden: true, system: true, locked: true},
      folder('INETPUB', '2000-02-17 10:21', [
        folder('WWWROOT', '2000-02-17 10:21', [
          page('INDEX.HTM', '2000-02-17 10:24', './index.html', {head: 22}),
          page('HUMANS.TXT', '2000-02-17 10:31', './humans.txt'),
          page('ROBOTS.TXT', '2000-02-17 10:31', './robots.txt')
        ])
      ]),
      folder('JOAKIM', '2000-02-17 09:20', [
        {name: 'CV.TXT', date: '2000-02-17 09:26', load: cvText},
        file('IEFBR14.ASM', '2000-02-17 09:41', [
          '* Version 2. I den första saknades raden om register 15.\nIEFBR14  CSECT\n         SR    15,15\n         BR    14\n         END\n',
          '* Version 2. The first one was missing the line about register 15.\nIEFBR14  CSECT\n         SR    15,15\n         BR    14\n         END\n'
        ]),
        {name: ['KONTAKT.TXT', 'CONTACT.TXT'], date: '2000-02-17 09:27', load: contactText},
        ...nested,
        folder(['PROJEKT', 'PROJECTS'], '2000-02-17 09:33', [
          {name: 'CELLSOL.TXT', date: '2000-02-17 09:34', load: jobText('cell-solar')},
          {name: 'FRAGSHT.TXT', date: '2000-02-17 09:34', load: jobText('fragsheet')},
          {name: 'SEB.TXT', date: '2000-02-17 09:35', load: jobText('seb')}
        ]),
        file('ROWS.CBL', '2000-02-17 16:58', [
          '       PROCEDURE DIVISION.\n      * Hitta felet. Det är en pixel stort.\n           IF WS-COUNT > 0\n               ADD 1 TO WS-ROWS.\n               PERFORM WRITE-ROW\n           GOBACK.\n',
          '       PROCEDURE DIVISION.\n      * Find the bug. It is one pixel in size.\n           IF WS-COUNT > 0\n               ADD 1 TO WS-ROWS.\n               PERFORM WRITE-ROW\n           GOBACK.\n'
        ])
      ]),
      folder(['PROGRAM', 'PROGRAMS'], '2000-02-17 11:02', [
        program('ASM.EXE', '2000-03-02 19:12', 40961, 'asm'),
        program('MIRC.EXE', '2000-02-20 21:40', 1052672, 'mirc'),
        program('WINAMP.EXE', '2000-02-20 21:33', 846336, 'winamp')
      ]),
      folder('SPEL', '2000-02-26 14:07', [
        program('MINSVEP.EXE', '2000-02-26 14:07', 95504, 'mines'),
        program('PERIAPS.EXE', '2000-02-26 14:19', 184320, 'periapsis'),
        program('RALLY.EXE', '2000-02-26 14:12', 153600, 'rally')
      ]),
      folder('WINNT', '2000-02-17 08:00', [
        program('NOTEPAD.EXE', '1999-12-07 12:00', 50960, 'notepad'),
        file('WIN.INI', '2000-02-17 08:44', [
          '; för program som är äldre än datorn\n[Desktop]\nWallpaper=Stockholm\n[Extensions]\ncbl=vim.exe ^.cbl\nasm=vim.exe ^.asm\ntxt=notepad.exe ^.txt\n',
          '; for programs older than the computer\n[Desktop]\nWallpaper=Stockholm\n[Extensions]\ncbl=vim.exe ^.cbl\nasm=vim.exe ^.asm\ntxt=notepad.exe ^.txt\n'
        ]),
        file('Y2K.LOG', '2000-01-01 00:00', [
          '1999-12-31 23:59:58  Alla på plats.\n1999-12-31 23:59:59  Ingen säger något.\n2000-01-01 00:00:00\n2000-01-01 00:00:01  Inget hände.\n2000-01-01 00:00:02  Det var det som var jobbet.\n',
          '1999-12-31 23:59:58  Everyone in place.\n1999-12-31 23:59:59  Nobody says anything.\n2000-01-01 00:00:00\n2000-01-01 00:00:01  Nothing happened.\n2000-01-01 00:00:02  That was the job.\n'
        ], {readonly: true}),
        folder('SYSTEM32', '2000-02-17 08:00', [
          program('CMD.EXE', '1999-12-07 12:00', 236304, 'cmd'),
          folder('DRIVERS', '2000-02-17 08:00', [folder('ETC', '2000-02-17 08:00', [
            file('HOSTS', '2000-02-17 08:00', [
              '127.0.0.1       localhost\n127.0.0.1       portfolio\n\n# Fler behövs inte.\n',
              '127.0.0.1       localhost\n127.0.0.1       portfolio\n\n# No others needed.\n'
            ])
          ])]),
          program('JULIA.SCR', '2000-03-11 01:26', 64000, 'julia')
        ])
      ])
    ]);
  }

  // Appears after a successful logon.
  const keypunch = () => folder('029', '1964-04-07 08:00', [
    file(['LÄSMIG.TXT', 'README.TXT'], '1964-04-07 08:00', [
      'Varje tecken är en kolumn. Varje hål är en bit.\n\nKör, och nästa kort stansas efter hur det förra såg ut: ett hål med två\neller tre grannar blir kvar, och där tre möts blir det ett nytt.\nKanterna sitter ihop.\n\nSkrivaren längst upp läser vad det råkar stå. En låda rymmer 2 000 kort.\n',
      'Every character is a column. Every hole is a bit.\n\nRun it, and the next card is punched from the look of the last: a hole with\ntwo or three neighbours stays, and where three meet there is a new one.\nThe edges are joined.\n\nThe printer along the top reads whatever happens to be there.\nA box holds 2,000 cards.\n'
    ]),
    program(['STANS.EXE', 'PUNCH.EXE'], '1964-04-07 08:00', 960, 'punch')
  ]);
  return {contents, keypunch};
})();
