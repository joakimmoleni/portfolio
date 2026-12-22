// Minsvep. The rules and the proof live in mines-core.js, this is the chart table.
(() => {
  'use strict';
  const here = new URL(document.currentScript.src);
  const names = {small: ['Viken', 'The Bay'], medium: ['Fjärden', 'The Sound'], large: ['Farleden', 'The Channel']};
  const grain = 12; // Chart pixels per cell.
  const press = 400; // Milliseconds before a finger counts as holding.

  // Swedish charts paint shallow water blue and deep water white. At night the
  // plotter turns that around. Order: land, coast, contour, then shallow to deep.
  const day = ['#efd894', '#6d5b35', '#86a9c4', '#9fc7e6', '#c3dff1', '#e1f0f8', '#fbfdfc'];
  const night = ['#5b5030', '#a08d58', '#2d5069', '#173f5c', '#113149', '#0c2437', '#081826'];
  const sprites = {
    pine: ['..a..', '.aaa.', '.aba.', 'aaaba', '.aba.', 'aaaab', '..c..'],
    cottage: ['..c....', '.ddddd.', 'ddddddd', 'reereer', 'rrrrrrr', 'reerccr'],
    beacon: ['.kkk.', '.yyy.', 'kkkkk', '.www.', '.rrr.', '.www.', '.rrr.', 'wwwww']
  };
  const paint = {a: '#2f6b46', b: '#4d8f5c', c: '#5a3d29', d: '#3b3d46', r: '#a93c30', e: '#ffe9a8', k: '#2b2f36', y: '#ffd35c', w: '#f7f4ea'};
  const boat = '<path fill="#444c55" d="M12 0h1v4h-1z"/><path fill="#f3f0e4" d="M9 4h6v2H9zM7 6h10v3H7z"/><path fill="#2f5a80" d="M10 5h2v1h-2zM13 5h1v1h-1zM8 7h1v1H8zM10 7h1v1h-1zM12 7h1v1h-1zM14 7h1v1h-1z"/><path fill="#6d7a86" d="M1 8h2v2H1zM21 8h2v2h-2zM1 9h22v1H1zM2 10h20v1H2z"/><path fill="#8c3328" d="M2 11h19v1H2zM3 12h17v1H3z"/>';

  const memory = new Map();
  function read(key) {
    try { return localStorage.getItem('moleni-mines-' + key) ?? memory.get(key); }
    catch { return memory.get(key); }
  }
  function save(key, value) {
    memory.set(key, value);
    try { localStorage.setItem('moleni-mines-' + key, value); } catch { /* It lasts as long as the page. */ }
  }
  const best = size => Number(read(size)) || 0;
  const clock = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');

  function drawChart(canvas, {cols, rows, isLand, near, mines, seed}, route) {
    const [land, coast, contour, ...depths] = document.documentElement.dataset.theme === 'dark' ? night : day;
    const w = canvas.width = cols * grain, h = canvas.height = rows * grain;
    const ctx = canvas.getContext('2d');
    const next = MinesCore.random(seed + 1);
    const bumps = Array.from({length: 256}, () => next(1000) / 1000);
    const islets = [...isLand.keys()].filter(cell => isLand[cell]).map(cell => [cell % cols + .5, Math.floor(cell / cols) + .5]);
    const smooth = t => t * t * (3 - 2 * t);
    function noise(x, y) {
      const x0 = Math.floor(x), y0 = Math.floor(y), u = smooth(x - x0), v = smooth(y - y0);
      const at = (i, j) => bumps[(x0 + i) * 37 + (y0 + j) * 101 & 255];
      return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
    }
    // Round land that stays inside its cells, then distance from it as depth.
    const zone = new Int8Array(w * h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const x = (px + .5) / grain, y = (py + .5) / grain;
      let mass = 0, nearest = 99;
      for (const [cx, cy] of islets) {
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        nearest = Math.min(nearest, d);
        if (d < 1.1) mass += (1 - d / 1.1) ** 2;
      }
      const depth = Math.sqrt(nearest) + 1.7 * noise(x / 2.3, y / 2.3) - .7;
      zone[py * w + px] = mass + .12 * noise(x * 3, y * 3) > .7 ? -1 : depth < 1 ? 0 : depth < 1.8 ? 1 : depth < 2.8 ? 2 : 3;
    }
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const here = zone[py * w + px];
      const beside = [px ? zone[py * w + px - 1] : here, py ? zone[(py - 1) * w + px] : here];
      const edge = beside.some(other => other !== here);
      ctx.fillStyle = edge ? here < 0 || beside.includes(-1) ? coast : contour : here < 0 ? land : depths[here];
      ctx.fillRect(px, py, 1, 1);
    }
    // One cottage and one beacon per chart. The rest is forest.
    const order = islets.map(place => [next(1000), place]).sort((a, b) => a[0] - b[0]);
    order.forEach(([, [cx, cy]], i) => {
      const name = i === 0 ? 'beacon' : i === 1 ? 'cottage' : next(5) ? 'pine' : null;
      if (!name) return;
      const art = sprites[name];
      const left = Math.round(cx * grain - art[0].length / 2), top = Math.round(cy * grain - art.length / 2) - (name === 'beacon' ? 1 : 0);
      art.forEach((line, y) => [...line].forEach((key, x) => {
        if (key === '.') return;
        ctx.fillStyle = paint[key];
        ctx.fillRect(left + x, top + y, 1, 1);
      }));
    });
    if (!route) return;
    // The cleared channel, in the magenta that charts use for recommended tracks.
    let line = route.map(cell => [cell % cols + .5, Math.floor(cell / cols) + .5]);
    for (let round = 0; round < 3; round++) {
      line = line.flatMap(([x, y], i) => {
        const [nx, ny] = line[i + 1] || [x, y];
        return i === line.length - 1 ? [[x, y]] : [...(i ? [] : [[x, y]]), [x * .75 + nx * .25, y * .75 + ny * .25], [x * .25 + nx * .75, y * .25 + ny * .75]];
      });
    }
    ctx.fillStyle = document.documentElement.dataset.theme === 'dark' ? '#ff8fd0' : '#b0187c';
    let travelled = 0;
    line.slice(1).forEach(([x, y], i) => {
      const [fromX, fromY] = line[i], length = Math.hypot(x - fromX, y - fromY) * grain;
      for (let step = 0; step < length; step++, travelled++) {
        if (travelled % 9 < 5) ctx.fillRect(Math.round((fromX + (x - fromX) * step / length) * grain - 1), Math.round((fromY + (y - fromY) * step / length) * grain - 1), 2, 2);
      }
    });
  }

  PortfolioPrograms.define('mines', async ({makeWindow, choose, text, found}) => {
    if (!globalThis.MinesCore) await new Promise((resolve, reject) => {
      document.head.append(Object.assign(document.createElement('script'), {src: new URL('./mines-core.js' + here.search, here).href, onload: resolve, onerror: reject}));
    });
    let size = names[read('size')] ? read('size') : 'small';
    let game, cells, current, marking = false, stale = true;
    let elapsed = 0, since = null, ticking, session, holding, held = false, pointer = 'mouse';

    const handle = makeWindow('mines', {
      className: 'mines', focus: '.mines-grid [tabindex="0"]', onOpen, onClose, onMinimize: pause,
      body: `<div class="mines-body">
        <div class="mines-sizes" role="group" aria-label="Sjökort" data-en-aria-label="Chart">${Object.keys(names).map(key => `<button type="button" data-size="${key}"></button>`).join('')}</div>
        <div class="mines-panel">
          <p class="mines-meter"><span class="visually-hidden" data-en="Mines left to mark:">Minor kvar att märka ut:</span><b data-left></b></p>
          <button type="button" class="system-button mines-boat" data-new aria-label="Nytt sjökort" title="Nytt sjökort" data-en-aria-label="New chart" data-en-title="New chart">
            <svg viewBox="0 0 24 16" shape-rendering="crispEdges" aria-hidden="true"><g>${boat}<path class="mines-pennant" fill="#e6b32e" d="M13 0h6v1h-2v1h2v1h-6z"/></g><path fill="#4f8fbe" d="M0 13h24v3H0z"/><path fill="#d6efff" d="M1 13h4v1H1zM9 14h5v1H9zM18 13h5v1h-5z"/></svg></button>
          <p class="mines-meter"><span class="visually-hidden" data-en="Time:">Tid:</span><b data-time></b></p>
        </div>
        <div class="mines-scroll"><div class="mines-chart"><canvas aria-hidden="true"></canvas><div class="mines-grid" role="grid" aria-label="Sjökort" data-en-aria-label="Chart"></div></div></div>
        <div class="mines-foot"><p role="status"></p><button type="button" class="system-button" data-mark aria-pressed="false" data-en="Mark">Märk ut</button></div>
        <p class="visually-hidden" aria-live="polite" data-heard></p>
        <details><summary><span data-chart></span><span data-best></span></summary>
          <p data-en="Click to sweep, right-click to mark. On a touch screen, hold to mark. On a keyboard: arrows, Enter and F. Click a number once its mines are marked and the rest around it is swept.">Klicka för att svepa, högerklicka för att märka ut. På pekskärm håller du in. På tangentbordet: pilar, Enter och F. Klicka på en siffra när dess minor är utmärkta så sveps resten runt den.</p>
          <p data-proof></p></details>
      </div>`
    });
    const {panel} = handle;
    const get = selector => panel.querySelector(selector);
    const grid = get('.mines-grid'), status = get('[role=status]'), heard = get('[data-heard]'), chart = get('canvas');

    function reset(seed) {
      stop();
      stale = false;
      elapsed = 0;
      game = MinesCore.create({size, tall: innerWidth < 650, seed: seed || 1 + Math.floor(Math.random() * 9999)});
      const {cols, rows, isLand} = game;
      get('.mines-chart').style.setProperty('--cols', cols);
      get('.mines-chart').dataset.size = size;
      grid.setAttribute('aria-colcount', cols);
      grid.setAttribute('aria-rowcount', rows);
      cells = [];
      grid.replaceChildren(...Array.from({length: rows}, (_, y) => {
        const row = document.createElement('div');
        row.setAttribute('role', 'row');
        row.setAttribute('aria-rowindex', y + 1);
        for (let x = 0; x < cols; x++) {
          const cell = y * cols + x;
          if (isLand[cell]) continue;
          const button = document.createElement('button');
          button.type = 'button';
          button.tabIndex = -1;
          button.dataset.cell = cell;
          button.style.gridArea = `${y + 1}/${x + 1}`;
          button.setAttribute('role', 'gridcell');
          button.setAttribute('aria-colindex', x + 1);
          cells[cell] = button;
          row.append(button);
        }
        return row;
      }));
      select(game.water[0]);
      get('.mines-scroll').scrollTo(0, 0);
      render();
      drawChart(chart, game);
    }
    function select(cell) {
      if (cells[current]) cells[current].tabIndex = -1;
      current = cell;
      cells[cell].tabIndex = 0;
    }

    function describe(cell) {
      const {open, marked, mines, counts, status, hit} = game;
      const over = status === 'lost' || status === 'won';
      if (cell === hit) return ['hit', '', choose('minan', 'the mine')];
      if (over && marked[cell]) return mines[cell] ? ['marked', '', choose('mina, utmärkt', 'mine, marked')] : ['wrong', '', choose('utmärkt, men ingen mina', 'marked, but no mine')];
      if (status === 'lost' && mines[cell]) return ['mine', '', choose('mina', 'mine')];
      if (status === 'lost' && cell === game.hint) return ['hint', '', choose('osvept, var säker', 'unswept, was safe')];
      if (marked[cell]) return ['marked', '', choose('utmärkt', 'marked')];
      if (!open[cell]) return ['hidden', '', choose('osvept', 'unswept')];
      const n = counts[cell];
      return ['open', n || '', n === 0 ? choose('fritt vatten', 'clear water') : n === 1 ? choose('1 mina intill', '1 mine nearby') : choose(n + ' minor intill', n + ' mines nearby')];
    }
    function render() {
      for (const cell of game.water) {
        const [state, label, spoken] = describe(cell);
        const button = cells[cell];
        button.dataset.state = state;
        button.dataset.n = label;
        button.textContent = label;
        button.setAttribute('aria-label', choose('Rad', 'Row') + ` ${Math.floor(cell / game.cols) + 1}, ` + choose('kolumn', 'column') + ` ${cell % game.cols + 1}: ${spoken}`);
      }
      panel.dataset.outcome = game.status;
      get('[data-left]').textContent = game.left;
      for (const button of panel.querySelectorAll('.mines-sizes button')) {
        text(button, ...names[button.dataset.size]);
        button.setAttribute('aria-pressed', String(button.dataset.size === size));
      }
      get('[data-chart]').textContent = choose('Sjökort ', 'Chart ') + game.seed;
      get('[data-best]').textContent = best(size) ? choose('Bästa tid ', 'Best time ') + clock(best(size)) : '';
      status.textContent = verdict();
      get('[data-proof]').textContent = proof();
      showTime();
    }
    function verdict() {
      const time = clock(elapsed);
      if (game.status === 'won') return choose(`Farleden är fri. ${time}.`, `The channel is clear. ${time}.`) + (game.record ? ' ' + choose('Bästa tiden hittills.', 'Best time so far.') : '');
      if (game.status === 'lost') return {
        mined: choose('Mina. Den gick att räkna ut.', 'A mine. That one could be worked out.'),
        elsewhere: choose('Mina. Den inringade rutan var säker.', 'A mine. The circled square was safe.'),
        guess: choose('Mina. Det var en gissning.', 'A mine. That was a guess.')
      }[game.verdict];
      return game.status === 'ready' ? choose('Börja var du vill. Första svepet är alltid fritt.', 'Start anywhere. The first sweep is always clear.') : '';
    }
    function proof() {
      if (game.status === 'ready') return choose('Minorna läggs ut när du har valt första rutan. Sedan provsveps kortet.', 'The mines are laid once you have picked the first square. Then the chart is test-swept.');
      if (!game.proven) return choose('Det här kortet är inte provsvept.', 'This chart has not been test-swept.');
      return choose(
        `Kortet är provsvept av ett program som bara får läsa två siffror i taget, och räkna minorna som är kvar. Fastnar det flyttas en mina och provet görs om. ${game.tries === 1 ? 'Här räckte det med ett försök' : `Här tog det ${game.tries} försök`}. Du behöver alltså inte gissa.`,
        `This chart was test-swept by a program that may only read two numbers at a time and count the mines left. If it gets stuck, a mine is moved and the test starts over. This one took ${game.tries === 1 ? 'one try' : game.tries + ' tries'}. So there is no need to guess.`);
    }

    function showTime() { get('[data-time]').textContent = clock(elapsed + (since === null ? 0 : performance.now() - since)); }
    function run() {
      if (since !== null || game.status !== 'playing' || document.hidden || panel.hidden) return;
      since = performance.now();
      ticking = setInterval(showTime, 250);
    }
    function pause() {
      if (since !== null) elapsed += performance.now() - since;
      stop();
    }
    function stop() {
      since = null;
      clearInterval(ticking);
    }

    function act(cell, mark) {
      const before = game.status;
      let opened = [];
      if (mark && !game.open[cell]) game.mark(cell);
      else opened = game.open[cell] ? game.chord(cell) : game.sweep(cell);
      if (before === 'ready') run();
      if (before !== game.status && game.status !== 'playing') finish();
      render();
      if (game.status === 'playing') heard.textContent = opened.length > 1
        ? choose(`${opened.length} rutor svepta`, `${opened.length} squares swept`) : describe(cell)[2];
    }
    function finish() {
      pause();
      heard.textContent = '';
      if (game.hint !== null) cells[game.hint].scrollIntoView({block: 'nearest', inline: 'nearest'});
      if (game.status !== 'won') return;
      const ms = Math.max(1, Math.round(elapsed));
      game.record = !best(size) || ms < best(size);
      if (game.record) save(size, String(ms));
      drawChart(chart, game, game.fairway());
      found('mines');
    }

    grid.addEventListener('focusin', event => { if (event.target.dataset.cell) select(Number(event.target.dataset.cell)); });
    grid.addEventListener('click', event => {
      const button = event.target.closest('[data-cell]');
      if (button && !held) act(Number(button.dataset.cell), marking);
      held = false;
    });
    grid.addEventListener('contextmenu', event => {
      event.preventDefault();
      const button = event.target.closest('[data-cell]');
      if (button && pointer === 'mouse') act(Number(button.dataset.cell), true);
    });
    grid.addEventListener('pointerdown', event => {
      pointer = event.pointerType;
      held = false;
      clearTimeout(holding);
      const button = event.target.closest('[data-cell]');
      if (!button || pointer === 'mouse') return;
      const x = event.clientX, y = event.clientY;
      const hold = new AbortController();
      const cancel = () => { clearTimeout(holding); hold.abort(); };
      holding = setTimeout(() => {
        held = true;
        act(Number(button.dataset.cell), true);
        cancel();
      }, press);
      window.addEventListener('pointermove', move => { if (Math.hypot(move.clientX - x, move.clientY - y) > 9) cancel(); }, {signal: hold.signal});
      for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, cancel, {signal: hold.signal});
    });
    grid.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const {cols, rows, isLand} = game;
      const x = current % cols, y = Math.floor(current / cols);
      const go = (dx, dy, fromX = x, fromY = y) => {
        event.preventDefault();
        for (let i = fromX, j = fromY; i >= 0 && i < cols && j >= 0 && j < rows; i += dx, j += dy) {
          if (j * cols + i === current && (i === x && j === y) || isLand[j * cols + i]) continue;
          cells[j * cols + i].focus();
          return;
        }
      };
      if (event.key === 'ArrowLeft') go(-1, 0);
      else if (event.key === 'ArrowRight') go(1, 0);
      else if (event.key === 'ArrowUp') go(0, -1);
      else if (event.key === 'ArrowDown') go(0, 1);
      else if (event.key === 'Home') go(1, 0, 0);
      else if (event.key === 'End') go(-1, 0, cols - 1);
      else if (event.key.toLowerCase() === 'f') { event.preventDefault(); if (!event.repeat) act(current, true); }
      else if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    panel.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if ('new' in button.dataset) reset();
      else if (button.dataset.size) {
        size = button.dataset.size;
        save('size', size);
        reset();
      } else if ('mark' in button.dataset) {
        marking = !marking;
        button.setAttribute('aria-pressed', String(marking));
      }
    });

    function onOpen() {
      if (!session) {
        session = new AbortController();
        const {signal} = session;
        window.addEventListener('portfolio-language', render, {signal});
        document.addEventListener('visibilitychange', () => document.hidden ? pause() : run(), {signal});
        const theme = new MutationObserver(() => drawChart(chart, game, game.status === 'won' && game.fairway()));
        theme.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
        signal.addEventListener('abort', () => theme.disconnect());
      }
      run();
    }
    function onClose() {
      stop();
      clearTimeout(holding);
      session?.abort();
      session = null;
      stale = true;
    }
    return {
      // PortfolioPrograms.open('mines', null, '4711') opens that very chart.
      open({trigger, args = []} = {}) {
        const seed = Number(args[0]);
        const wanted = Number.isInteger(seed) && seed > 0 && seed < 1e6 && seed;
        if (stale || wanted) reset(wanted);
        handle.open({trigger});
      }
    };
  });
})();
