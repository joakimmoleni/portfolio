// Start → Run only activates existing controls. The input never becomes a URL or code.
(() => {
  'use strict';
  const start = document.getElementById('startPanel');
  const startButton = document.getElementById('startButton');
  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'run-launcher';
  launcher.setAttribute('aria-haspopup', 'dialog');
  launcher.setAttribute('aria-keyshortcuts', 'Alt+K');
  launcher.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M1 4h22v16H1z" fill="#ddd" stroke="#333"/><path fill="#174384" d="M2 5h20v4H2z"/><path d="M4 12h16v5H4z" fill="white" stroke="#888"/><path stroke="#222" fill="none" d="m6 13 2 1.5L6 16m4 0h4"/></svg><span data-en="Run…">Kör…</span><kbd>Alt + K</kbd>';
  start.querySelector('.start-extras').after(launcher);
  const dialog = document.createElement('dialog');
  dialog.className = 'window run-box';
  dialog.setAttribute('aria-labelledby','runTitle');
  dialog.innerHTML = `
    <header class="titlebar"><h2 id="runTitle" data-en="Run">Kör</h2>
      <button class="title-button" type="button" aria-label="Stäng" data-en-aria-label="Close">×</button></header>
    <form>
      <label for="runInput" data-en="Open a page or program">Öppna en sida eller ett program</label>
      <input id="runInput" type="text" autocomplete="off" spellcheck="false" maxlength="64" autocapitalize="off" autofocus>
      <div class="run-items"></div>
      <p role="status" hidden data-en="No match. Try cv, winamp or mirc.">Ingen träff. Prova cv, winamp eller mirc.</p>
      <div class="run-actions"><button type="submit" class="system-button">OK</button>
        <button type="button" class="system-button" data-en="Cancel">Avbryt</button></div>
    </form>`;
  document.body.append(dialog);
  PortfolioLanguage.render(launcher);
  PortfolioLanguage.render(dialog);
  const input = dialog.querySelector('input');
  const items = dialog.querySelector('.run-items');
  const empty = dialog.querySelector('[role=status]');
  const choices = [];
  function add(control, aliases) {
    const button = document.createElement('button');
    button.type = 'button';
    const icon = control.querySelector('svg,img') || document.querySelector('.properties-icon');
    if (icon) button.append(icon.cloneNode(true));
    const label = document.createElement('span');
    button.append(label);
    items.append(button);
    button.addEventListener('click', () => {
      dialog.close();
      control.click();
    });
    choices.push({ button, control, label, aliases });
  }
  const pages = ['desktop skrivbord home', 'about om mig', 'projects projekt', 'cv resume ispf', 'kontakt contact'];
  start.querySelectorAll('.start-links > a').forEach((link,i) => add(link, pages[i]));
  start.querySelectorAll('[data-extras-menu] :is(button,a)').forEach(item => add(item, item.dataset.runAliases || item.dataset.openExtra || ''));
  add(start.querySelector('.start-web a'), 'web webb html');
  add(start.querySelector('[data-about]'), 'winver system');
  const query = () => input.value.toLowerCase().trim().replace(/\.exe$/, '');
  function filter() {
    const value = query();
    for (const {button, label, control, aliases} of choices) {
      label.textContent = control.textContent.trim();
      button.hidden = control.hidden || !(label.textContent.toLowerCase().includes(value) || aliases.split(' ').some(alias => alias.startsWith(value)));
    }
    const first = items.querySelector('button:not([hidden])');
    for (const {button} of choices) button.classList.toggle('run-match', !!value && button === first);
    empty.hidden = !!first || ['starfield.scr','bsod','crash'].includes(value) || !!window.PortfolioPrograms?.knows(value);
  }
  function show() {
    if (document.querySelector('dialog:modal')) return;
    if (!start.hidden) startButton.focus();
    input.value = '';
    filter();
    dialog.showModal();
    items.scrollTop = 0;
  }
  launcher.addEventListener('click', show);
  document.addEventListener('keydown', event => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.code === 'KeyK'
        && !event.isComposing && !event.repeat && !event.defaultPrevented && !event.target.closest('.rally-window,.extras-window')) {
      event.preventDefault();
      show();
    }
  });
  input.addEventListener('input', filter);
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const stops = [input, ...items.querySelectorAll('button:not([hidden])')];
    const i = stops.indexOf(event.target);
    if (i < 0) return;
    event.preventDefault();
    stops[(i + (event.key === 'ArrowDown' ? 1 : -1) + stops.length) % stops.length].focus();
  });
  dialog.querySelectorAll('.title-button,.run-actions button[type=button]').forEach(button => {
    button.addEventListener('click', () => dialog.close());
  });
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (query() === 'starfield.scr') {
      dialog.close();
      starfield();
      window.dispatchEvent(new Event('portfolio-stars'));
    } else if (['bsod','crash'].includes(query())) {
      dialog.close();
      window.dispatchEvent(new Event('portfolio-blue'));
    } else if (window.PortfolioPrograms?.knows(query())) {
      const command = query();
      dialog.close();
      PortfolioPrograms.run(command);
    } else if (query()) items.querySelector('button:not([hidden])')?.click();
    else input.focus();
  });

  window.addEventListener('portfolio-starfield', starfield);
  // One deliberately unlisted screen saver. No timers or listeners survive closing it.
  function starfield() {
    const screen = document.createElement('dialog');
    screen.className = 'starfield';
    screen.setAttribute('aria-label', PortfolioLanguage.choose('Stjärnfält', 'Starfield'));
    screen.innerHTML = '<canvas aria-hidden="true"></canvas><button type="button" class="system-button" data-en="Back to desktop">Tillbaka till skrivbordet</button>';
    document.body.append(screen);
    PortfolioLanguage.render(screen);
    const canvas = screen.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const stars = Array.from({length: 550}, () => [Math.random()-.5, Math.random()-.5, Math.random()]);
    let frame, last;
    function draw(now) {
      const dt = reduced.matches ? 0 : Math.min(.05, (now-(last || now))/1000);
      last = now;
      const w = Math.ceil(innerWidth/2), h = Math.ceil(innerHeight/2);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.fillStyle = '#010415';
      ctx.fillRect(0,0,w,h);
      for (const star of stars) {
        star[2] -= dt*.28;
        if (star[2] < .01) star[2] = 1;
        const [dx,dy,z] = star;
        const x = w*dx/z, y = h*dy/z;
        ctx.strokeStyle = z < .4 ? '#fff5cb' : z < .68 ? '#b1daff' : '#5671b5';
        ctx.beginPath();
        ctx.moveTo(w/2+x,h/2+y);
        ctx.lineTo(w/2+x*(1+.012/z)+.6,h/2+y*(1+.012/z)+.6);
        ctx.stroke();
      }
      if (!reduced.matches) frame = requestAnimationFrame(draw);
    }
    function restart() { cancelAnimationFrame(frame); draw(performance.now()); }
    screen.addEventListener('click', () => screen.close());
    screen.addEventListener('close', () => {
      cancelAnimationFrame(frame);
      reduced.removeEventListener('change', restart);
      screen.remove();
    });
    screen.showModal();
    reduced.addEventListener('change', restart);
    restart();
  }
})();
