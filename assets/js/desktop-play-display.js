// Display Properties. Choices are tried out on the small monitor and applied with OK or Apply.
DesktopPlay.define('display', () => {
  'use strict';
  const {look, dialog, runSaver} = DesktopPlay;
  const {choose, text} = PortfolioLanguage;
  const wallpapers = [
    ['blue', '(Ingen)', '(None)'],
    ['stockholm', 'Stockholm', 'Stockholm'],
    ['cards', 'Hålkort', 'Punched cards'],
    ['listing', 'Listpapper', 'Listing paper'],
    ...look.midnight ? [['midnight', 'Midnatt', 'Midnight']] : [],
    ...look.finish ? [['finish', 'Målbilden', 'Finish line']] : []
  ];
  const savers = [
    ['', '(Ingen)', '(None)'],
    ['stars', 'Stjärnfält', 'Starfield'],
    ['julia', 'Julia', 'Julia']
  ];
  const schemes = [
    ['standard', 'Standard', 'Standard'],
    ['dark', 'Mörkt', 'Dark'],
    ['phosphor', 'Grön fosfor, hög kontrast', 'Green phosphor, high contrast']
  ];
  const list = (name, items) => `<div class="desk-list">${items.map(([id, sv, en]) =>
    `<label><input type="radio" name="${name}" value="${id}"><span data-en="${en}">${sv}</span></label>`).join('')}</div>`;
  const tabs = [
    ['wallpaper', 'Bakgrund', 'Background', `<fieldset><legend data-en="Wallpaper">Bakgrundsbild</legend>${list('wallpaper', wallpapers)}</fieldset>`],
    ['saver', 'Skärmsläckare', 'Screen saver', `<fieldset><legend data-en="Screen saver">Skärmsläckare</legend>${list('saver', savers)}
      <div class="desk-row"><p data-en="Starts after 2 minutes without input.">Startar efter 2 minuter utan rörelse.</p>
      <button type="button" class="system-button" data-preview data-en="Preview">Förhandsgranska</button></div></fieldset>`],
    ['scheme', 'Inställningar', 'Settings', `<fieldset><legend data-en="Colour scheme">Färgschema</legend>${list('scheme', schemes)}</fieldset>
      <p class="desk-facts"></p>`]
  ];
  const panel = dialog('desk-display', ['Egenskaper för Bildskärm', 'Display Properties'], `
    <form method="dialog">
      <div class="desk-tabs" role="tablist" aria-label="Bildskärm" data-en-aria-label="Display">${tabs.map(([id, sv, en]) =>
        `<button type="button" role="tab" id="desk-tab-${id}" aria-controls="desk-panel-${id}" data-en="${en}">${sv}</button>`).join('')}</div>
      <div class="desk-sheet">
        <div class="desk-monitor" aria-hidden="true"><div class="desk-screen"><i class="desk-mini"></i><canvas width="152" height="104" hidden></canvas></div></div>
        ${tabs.map(([id,,, body]) => `<div role="tabpanel" id="desk-panel-${id}" aria-labelledby="desk-tab-${id}">${body}</div>`).join('')}
      </div>
      <div class="desk-actions"><button class="system-button">OK</button>
        <button type="button" class="system-button" data-close data-en="Cancel">Avbryt</button>
        <button type="button" class="system-button" data-apply data-en="Apply">Verkställ</button></div>
    </form>`);
  const form = panel.querySelector('form');
  const screen = panel.querySelector('.desk-screen');
  const canvas = screen.querySelector('canvas');
  const apply = panel.querySelector('[data-apply]');
  const tabButtons = [...panel.querySelectorAll('[role=tab]')];
  const current = () => ({wallpaper: look.wallpaper, saver: look.saver || '', scheme: look.scheme});
  const draft = () => Object.fromEntries(new FormData(form));
  for (const [name, value] of Object.entries(current())) {
    form.querySelector(`[name="${name}"][value="${value}"]`).checked = true;
  }
  text(panel.querySelector('.desk-facts'),
    `Skärmområdet är ${window.screen.width} × ${window.screen.height} bildpunkter. Det får du ändra själv.`,
    `The screen area is ${window.screen.width} × ${window.screen.height} pixels. That one is up to you.`);

  let selected;
  function select(id, focus) {
    selected = id;
    for (const tab of tabButtons) {
      const on = tab.id === 'desk-tab-' + id;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !on;
      if (on && focus) tab.focus();
    }
    preview();
  }
  panel.querySelector('.desk-tabs').addEventListener('click', event => {
    const tab = event.target.closest('[role=tab]');
    if (tab) select(tab.id.slice(9));
  });
  panel.querySelector('.desk-tabs').addEventListener('keydown', event => {
    const i = tabs.findIndex(([id]) => id === selected);
    const next = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: -1}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(tabs.at(next % tabs.length)[0], true);
  });

  let frame;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function preview() {
    cancelAnimationFrame(frame);
    const {wallpaper, saver, scheme} = draft();
    screen.dataset.wallpaper = wallpaper;
    screen.dataset.theme = scheme === 'standard' ? 'light' : 'dark';
    screen.dataset.scheme = scheme;
    canvas.hidden = selected !== 'saver' || !saver;
    panel.querySelector('[data-preview]').disabled = !saver;
    const now = current();
    apply.disabled = Object.entries(draft()).every(([key, value]) => now[key] === value);
    if (canvas.hidden) return;
    const paint = {stars, julia}[saver](canvas.getContext('2d'));
    (function draw(time) {
      paint(time);
      if (!reduced) frame = requestAnimationFrame(draw);
    })(0);
  }
  function stars(ctx) {
    const field = Array.from({length: 120}, () => [Math.random() - .5, Math.random() - .5, Math.random()]);
    return time => {
      ctx.fillStyle = '#010415';
      ctx.fillRect(0, 0, 152, 104);
      for (const [x, y, z0] of field) {
        const z = 1 - (z0 + time / 4000) % 1;
        ctx.fillStyle = z < .4 ? '#fff5cb' : '#7fa5e0';
        ctx.fillRect(Math.round(76 + x / z * 152), Math.round(52 + y / z * 104), z < .3 ? 2 : 1, z < .3 ? 2 : 1);
      }
    };
  }
  function julia(ctx) {
    const image = ctx.createImageData(76, 52);
    const pixels = new Uint32Array(image.data.buffer);
    const small = new OffscreenCanvas(76, 52), brush = small.getContext('2d');
    let shown = -1;
    return time => {
      const step = Math.floor(time / 80);
      if (step === shown) return;
      shown = step;
      const angle = 2 + step / 60, a = .7885 * Math.cos(angle), b = .7885 * Math.sin(angle);
      for (let i = 0; i < pixels.length; i++) {
        let x = (i % 76 - 38) / 24, y = (Math.floor(i / 76) - 26) / 24, n = 0;
        while (n < 40 && x * x + y * y < 4) { [x, y] = [x * x - y * y + a, 2 * x * y + b]; n++; }
        // Little-endian ABGR.
        pixels[i] = n === 40 ? 0xff150401 : 0xff000000 | Math.min(255, 50 + n * 9) << 16 | Math.min(255, n * 11) << 8 | Math.min(255, n * n / 4);
      }
      brush.putImageData(image, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, 152, 104);
    };
  }
  function commit() {
    const chosen = draft(), now = current();
    for (const [key, value] of Object.entries(chosen)) if (now[key] !== value) look[key] = value;
    preview();
  }
  form.addEventListener('change', preview);
  form.addEventListener('submit', commit);
  apply.addEventListener('click', () => { commit(); panel.querySelector('.desk-actions button').focus(); });
  panel.querySelector('[data-preview]').addEventListener('click', () => {
    const {saver} = draft();
    // Julia is an ordinary window and would open behind this one.
    if (saver === 'julia') panel.close();
    runSaver(saver);
  });
  panel.addEventListener('close', () => cancelAnimationFrame(frame));
  select('wallpaper');
  form.querySelector('[name=wallpaper]:checked').focus();
});
