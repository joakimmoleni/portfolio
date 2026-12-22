// Shut down, start again. The lettering is drawn here: two units wide, on a grid,
// with 4 as x-height and 12 as baseline.
(() => {
  'use strict';
  const {choose, render} = PortfolioLanguage;
    const glyphs = {
    ' ': [3, ''], '.': [2, 'M1 10V12'],
    a: [6, 'M0 5H5V12M5 11H1V8H5'], b: [6, 'M1 0V11H5V5H1'], c: [6, 'M6 5H1V11H6'],
    d: [6, 'M5 0V11H1V5H5'], e: [6, 'M1 8H5V5H1V11H6'], f: [5, 'M5 1H2V12M0 5H5'],
    g: [6, 'M5 11H1V5H5V15H0'], i: [2, 'M1 4V12M1 1V3'], k: [6, 'M1 0V12M6 4 2 8 6 12'],
    l: [2, 'M1 0V12'], m: [10, 'M1 12V5H9V12M5 5V12'], n: [6, 'M1 12V5H5V12'],
    o: [6, 'M1 5H5V11H1Z'], p: [6, 'M1 16V5H5V11H1'], r: [5, 'M1 12V5H5'],
    s: [6, 'M6 5H1V8H5V11H0'], t: [5, 'M2 1V11H5M0 5H5'], u: [6, 'M1 4V11H5M5 4V12'],
    v: [6, 'M1 4V8L3 11 5 8V4'], w: [10, 'M1 4V11H9V4M5 5V11'], y: [6, 'M1 4V11H5M5 4V15H0'],
    I: [2, 'M1 0V12'], J: [6, 'M5 0V11H0V8'], M: [10, 'M1 12V2L5 7 9 2V12'], N: [8, 'M1 12V2L7 10V0'],
    ä: [6, 'M0 5H5V12M5 11H1V8H5M1 1V3M5 1V3'], é: [6, 'M1 8H5V5H1V11H6M2 3 5 0']
  };
  function lettering(...lines) {
    const rows = lines.map(line => {
      let x = 0, paths = '';
      for (const letter of line) {
        const [width, d] = glyphs[letter];
        paths += `<path transform="translate(${x})" d="${d}"/>`;
        x += width + 2;
      }
      return {paths, width: x - 2};
    });
    const width = Math.max(...rows.map(row => row.width));
    const height = rows.length * 23 - 7;
    return `<svg class="desk-lettering" viewBox="-1 -1 ${width + 2} ${height + 2}" aria-hidden="true">
      <defs><linearGradient id="desk-amber" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="16"><stop stop-color="#ffd27a"/><stop offset=".45" stop-color="#ff9a2e"/><stop offset="1" stop-color="#d9560b"/></linearGradient></defs>
      ${rows.map((row, i) => `<g transform="translate(${(width - row.width) / 2} ${i * 23})">${row.paths}</g>`).join('')}</svg>`;
  }

  // A black modal that any key, click or tap dismisses.
  function screen(className, label, body, done) {
    const page = document.createElement('dialog');
    page.className = 'desk-power ' + className;
    page.setAttribute('aria-label', label);
    page.tabIndex = -1;
    page.innerHTML = body;
    render(page);
    document.body.append(page);
    page.addEventListener('keydown', event => {
      if (event.repeat || ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
      event.preventDefault();
      page.close();
    });
    page.addEventListener('click', () => page.close());
    page.addEventListener('close', () => { page.remove(); done?.(); });
    page.showModal();
    page.focus();
    return page;
  }
  function boot() {
    const back = () => {
      DesktopPlay.refresh();
      document.getElementById('startButton').focus({preventScroll: true});
    };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let timer;
    const page = screen('desk-boot', choose('Startar', 'Starting'), `
      ${lettering('Joakim Moléni')}
      <div class="desk-progress"><i></i></div>
      <p><span data-en="Counting pixels">Räknar bildpunkter</span><span data-en="Looking for the mouse">Letar efter musen</span><span data-en="Found it under the CV">Den låg under CV:t</span></p>`,
      () => { clearTimeout(timer); back(); });
    timer = setTimeout(() => page.close(), reduced ? 900 : 1900);
  }
  const outcomes = {
    off() {
      PortfolioPrograms.found('shutdown');
      const lines = choose(['Nu är det säkert att', 'stänga av datorn.'], ['It is now safe to', 'turn off your computer.']);
      screen('desk-safe', lines.join(' '), `${lettering(...lines)}
        <p data-en="Press any key or tap the screen to turn it on again.">Tryck på valfri tangent eller på skärmen för att slå på den igen.</p>`, boot);
    },
    restart: boot,
    sleep() {
      screen('desk-asleep', choose('Viloläge. Tryck på valfri tangent för att väcka datorn.', 'Standby. Press any key to wake the computer.'), '<i></i>',
        () => document.getElementById('startButton').focus({preventScroll: true}));
    }
  };
  DesktopPlay.define('power', () => {
    const panel = DesktopPlay.dialog('desk-shutdown', ['Avsluta', 'Shut down'], `
      <form method="dialog">
        <svg aria-hidden="true" viewBox="0 0 32 32" shape-rendering="crispEdges"><path fill="#222" d="M2 3h28v21H2zm8 21h12v3H10zm-3 3h18v2H7z"/><path fill="#d4d0c8" d="M3 4h26v19H3z"/><path fill="#fff" d="M3 4h26v1H3zm0 1h1v18H3z"/><path fill="#0b1020" d="M6 7h20v13H6z"/><path fill="#ff9a2e" d="M9 11h14v1H9zm2 3h10v1H11z"/><path fill="#808080" d="M11 25h10v1H11zm-3 3h16v1H8z"/></svg>
        <fieldset><legend data-en="What should the computer do?">Vad ska datorn göra?</legend>
          <label><input type="radio" name="power" value="off" checked autofocus><span data-en="Shut down">Avsluta</span></label>
          <label><input type="radio" name="power" value="restart"><span data-en="Restart">Starta om</span></label>
          <label><input type="radio" name="power" value="sleep"><span data-en="Standby">Viloläge</span></label></fieldset>
        <div class="desk-actions"><button class="system-button" value="ok">OK</button>
          <button type="button" class="system-button" data-close data-en="Cancel">Avbryt</button></div>
      </form>`);
    panel.addEventListener('close', () => {
      if (panel.returnValue === 'ok') outcomes[new FormData(panel.querySelector('form')).get('power')]();
    });
  });
})();
