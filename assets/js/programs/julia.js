// julia.scr: a Julia set as screen saver, and a race between three ways to draw it.
(() => {
  'use strict';
  const here = new URL(document.currentScript.src);
  const file = path => new URL(path + here.search, here).href;
  const source = 'https://github.com/joakimmoleni/portfolio/blob/main/assets/wasm/julia.wat';
  const limit = 192;                 // Iterations in the moving picture.
  const budget = 8;                  // Milliseconds per picture, half a frame at 60 Hz.
  const still = 31;                  // Seconds along the path for reduced motion.
  const scene = {w: 960, h: 600, max: 1000, cr: -.7435, ci: .1314};

  PortfolioPrograms.define('julia', async ({choose, found}) => {
    await new Promise((resolve, reject) => {
      document.head.append(Object.assign(document.createElement('script'), {src: file('./julia-core.js'), onload: resolve, onerror: reject}));
    });
    const program = await JuliaCore.load(file('../../wasm/julia.wasm'));
    const colours = JuliaCore.palette(limit);
    const decimal = (value, digits) => value.toFixed(digits).replace('.', choose(',', '.')).replace('-', '−');
    let seconds = Math.random() * 200;
    let scale = 1;

    function open() {
      if (document.querySelector('.julia')) return;
      const screen = document.createElement('dialog');
      screen.className = 'julia';
      screen.setAttribute('aria-label', 'Julia');
      screen.innerHTML = `<canvas aria-hidden="true"></canvas>
        <p class="julia-readout" aria-hidden="true"></p>
        <div class="julia-bar">
          <button type="button" class="system-button" autofocus data-en="Back to desktop">Tillbaka till skrivbordet</button>
          <button type="button" class="system-button" data-race aria-expanded="false" data-en="Race">Tävla</button>
        </div>
        <section class="window julia-race" aria-labelledby="julia-race-title" tabindex="-1" hidden>
          <header class="titlebar"><h2 id="julia-race-title" data-en="Three ways to the same picture">Tre vägar till samma bild</h2>
            <button type="button" class="title-button" data-race-close aria-label="Stäng" data-en-aria-label="Close">×</button></header>
          <div class="julia-race-body">
            <p data-race-frame></p>
            <dl></dl>
            <p role="status"></p>
            <p data-race-why hidden></p>
            <div class="julia-race-end"><a target="_blank" rel="noopener noreferrer">julia.wat · GitHub ↗</a>
              <button type="button" class="system-button" data-race-again data-en="Race again" disabled>Kör igen</button></div>
          </div>
        </section>`;
      screen.querySelector('a').href = source;
      PortfolioLanguage.render(screen);
      document.body.append(screen);
      const canvas = screen.querySelector('canvas');
      const readout = screen.querySelector('.julia-readout');
      const panel = screen.querySelector('.julia-race');
      const raceButton = screen.querySelector('[data-race]');
      const ctx = canvas.getContext('2d', {alpha: false});
      const reduced = matchMedia('(prefers-reduced-motion: reduce)');
      let frame, last, image, pixels, average, settled, idle, worker;

      // The picture is computed lying down. Style sheets turn it upright on a phone.
      function fit(size) {
        const long = Math.max(innerWidth, innerHeight), short = Math.min(innerWidth, innerHeight);
        const w = Math.max(64, Math.round(long * size / 4) * 4), h = Math.max(32, Math.round(short * size / 2) * 2);
        if (canvas.width === w && canvas.height === h && image) return;
        canvas.width = w;
        canvas.height = h;
        image = ctx.createImageData(w, h);
        pixels = new Uint32Array(image.data.buffer);
      }
      function draw(at) {
        const {width: w, height: h} = canvas;
        const {cr, ci} = JuliaCore.path(at);
        const step = Math.max(2.45 / h, 3.1 / w) * (1 + .12 * Math.sin(at / 19));
        const half = w * h / 2, top = w * h - 1;
        const counts = program ? program.view(half) : new Int32Array(half);
        if (program) program.simd(0, w, h, h / 2, limit, cr, ci, step);
        else JuliaCore.escape(counts, w, h, h / 2, limit, cr, ci, step);
        // Half a turn maps the set onto itself: the lower half is the upper one backwards.
        for (let i = 0; i < half; i++) pixels[i] = pixels[top - i] = colours[counts[i] >> 2];
        ctx.putImageData(image, 0, 0);
        return [cr, ci];
      }
      function label([cr, ci], ms) {
        readout.textContent = `c = ${decimal(cr, 4)} ${ci < 0 ? '−' : '+'} ${decimal(Math.abs(ci), 4)}i\n` +
          `${canvas.width} × ${canvas.height} · ${decimal(ms, 1)} ms`;
      }
      function tick(now) {
        seconds += Math.min(.05, (now - (last ?? now)) / 1000);
        last = now;
        fit(scale);
        const start = performance.now();
        const c = draw(seconds);
        const ms = performance.now() - start;
        average = average === undefined ? ms : average + (ms - average) * .1;
        // Change size seldom and only when it matters. Each change is a small jolt.
        if (++settled % 30 === 0) {
          label(c, average);
          const next = Math.max(.25, Math.min(Math.min(devicePixelRatio, 1.5), scale * Math.sqrt(budget / average)));
          if (average > budget * 1.35 || next > scale * 1.15) { scale = next; average = undefined; }
        }
        frame = requestAnimationFrame(tick);
      }
      function restart() {
        cancelAnimationFrame(frame);
        last = average = undefined;
        settled = 0;
        if (panel.hidden && !reduced.matches) return void (frame = requestAnimationFrame(tick));
        if (!reduced.matches) return;
        fit(Math.min(devicePixelRatio, 2));
        const start = performance.now();
        const c = draw(still);
        label(c, performance.now() - start);
      }
      function wake() {
        clearTimeout(idle);
        delete screen.dataset.idle;
        if (panel.hidden) idle = setTimeout(() => { screen.dataset.idle = ''; }, 3000);
      }

      function race() {
        const names = {js: 'JavaScript', scalar: 'WebAssembly', simd: 'WebAssembly, SIMD'};
        const list = panel.querySelector('dl');
        const status = panel.querySelector('[role=status]');
        const why = panel.querySelector('[data-race-why]');
        const again = panel.querySelector('[data-race-again]');
        let medians;
        panel.querySelector('[data-race-frame]').textContent = choose(
          `${scene.w} × ${scene.h} punkter, högst ${scene.max} varv i varje. Millisekunder per bild, kortast vinner.`,
          `${scene.w} × ${scene.h} pixels, at most ${scene.max} iterations each. Milliseconds per picture, shortest wins.`);
        list.replaceChildren(...Object.entries(names).map(([key, name]) => {
          const row = document.createElement('div');
          row.dataset.entry = key;
          row.innerHTML = '<dt></dt><dd><i></i><span>–</span></dd>';
          row.querySelector('dt').textContent = name;
          return row;
        }));
        why.hidden = true;
        again.disabled = true;
        status.textContent = choose('Värmer upp.', 'Warming up.');
        const failed = () => {
          stop();
          status.textContent = choose('Loppet gick inte att starta här.', 'The race could not start here.');
          again.disabled = false;
        };
        const times = (a, b) => decimal(a / b, 1);
        stop();
        try { worker = new Worker(file('./julia-worker.js')); }
        catch { failed(); return; }
        worker.onerror = failed;
        worker.onmessage = ({data}) => {
          if (data.medians) {
            medians = data.medians;
            const slowest = Math.max(...Object.values(medians));
            for (const [key, ms] of Object.entries(medians)) {
              const row = list.querySelector(`[data-entry=${key}]`);
              row.querySelector('i').style.width = ms / slowest * 100 + '%';
              row.querySelector('span').textContent = decimal(ms, 1) + ' ms';
            }
          }
          if (!data.done) return;
          stop();
          again.disabled = false;
          const {js, scalar, simd} = medians;
          if (!simd) {
            status.textContent = choose('SIMD-versionen gick inte att starta här, så JavaScript fick springa ensamt.', 'The SIMD version would not start here, so JavaScript ran alone.');
          } else {
            const gain = js / scalar;
            status.textContent = choose(
              `Med SIMD går det ${times(js, simd)} gånger så fort som i JavaScript. WebAssembly utan SIMD: ${times(js, scalar)}.`,
              `SIMD is ${times(js, simd)} times as fast as JavaScript. WebAssembly without it: ${times(js, scalar)}.`) +
              (data.same ? ' ' + choose('De två WebAssembly-bilderna är lika, bit för bit.', 'The two WebAssembly pictures are identical, bit for bit.') : '');
            why.textContent = gain < 1.3
              ? choose('Utan SIMD blir det i stort sett samma maskininstruktioner som av JavaScript, ett tal i taget, och då finns inget att vinna.',
                'Without SIMD it compiles to much the same machine instructions as the JavaScript, one number at a time, so there is nothing to win.')
              : choose('Här vinner WebAssembly även utan SIMD. Så är det inte i alla webbläsare.',
                'Here WebAssembly wins even without SIMD. That is not so in every browser.');
            why.hidden = false;
          }
          found('julia');
        };
        worker.postMessage({wasm: file('../../wasm/julia.wasm'), scene});
      }
      function stop() { worker?.terminate(); worker = undefined; }
      function openRace() {
        panel.hidden = false;
        raceButton.setAttribute('aria-expanded', 'true');
        wake();
        cancelAnimationFrame(frame); // The picture stands still so the runners get the machine.
        panel.focus({preventScroll: true});
        race();
      }
      function closeRace() {
        stop();
        panel.hidden = true;
        raceButton.setAttribute('aria-expanded', 'false');
        raceButton.focus({preventScroll: true});
        wake();
        restart();
      }
      const back = () => panel.hidden ? screen.close() : closeRace();

      screen.addEventListener('click', event => {
        if (event.target.closest('[data-race]')) return panel.hidden ? openRace() : closeRace();
        if (event.target.closest('[data-race-close]')) return closeRace();
        if (event.target.closest('[data-race-again]')) return race();
        if (event.target.closest('.julia-bar button')) return screen.close();
        if (!panel.contains(event.target)) back();
      });
      screen.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); back(); return; }
        wake();
        const passive = event.repeat || event.ctrlKey || event.metaKey || event.altKey || /^(?:Tab|Shift|Control|Alt|Meta)$/.test(event.key) ||
          event.target === raceButton && /^(?:Enter| )$/.test(event.key);
        if (panel.hidden && !passive) { event.preventDefault(); screen.close(); }
      });
      // The back gesture on a phone arrives as cancel, without a key.
      screen.addEventListener('cancel', event => { event.preventDefault(); back(); });
      screen.addEventListener('pointermove', wake);
      window.addEventListener('resize', restart);
      reduced.addEventListener('change', restart);
      screen.addEventListener('close', () => {
        cancelAnimationFrame(frame);
        clearTimeout(idle);
        stop();
        window.removeEventListener('resize', restart);
        reduced.removeEventListener('change', restart);
        screen.remove();
      });
      screen.showModal();
      wake();
      restart();
    }
    return {open};
  });
})();
