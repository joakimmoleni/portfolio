(() => {
  'use strict';
  const source = document.currentScript.src;
  // The rest of the program. A part that has already arrived is not fetched again
  // when an interrupted start is retried.
  function part(name) {
    const src = source.replace('/cmd.js', `/cmd-${name}.js`);
    if (document.querySelector(`script[data-part="${name}"]`)) return;
    return new Promise((resolve, reject) => {
      const script = Object.assign(document.createElement('script'), {src, onload: resolve});
      script.dataset.part = name;
      script.onerror = () => { script.remove(); reject(new Error(src)); };
      document.head.append(script);
    });
  }

  PortfolioPrograms.define('cmd', async api => {
    await part('core');
    await Promise.all([part('disk'), part('commands')]);
    const {choose} = api;
    const {parse, DiskError, openDisk, openVi, punch, interpret, nextCard, drawCard, rows} = CommandCore;
    const {does, listed, system, longDate, dayTime} = CommandSet;
    const coarse = matchMedia('(pointer: coarse)'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const interrupted = Symbol('^C');

    const {panel, open, close} = api.makeWindow('cmd', {className: 'cmd', escape: false, onOpen, onClose, onMinimize: () => pauseView?.(), body: `
      <div class="cmd-screen" data-view="prompt">
        <div class="cmd-log" role="log" aria-live="polite" aria-label="Utskrift" data-en-aria-label="Output"></div>
        <form class="cmd-line"><label for="cmd-input"></label><input id="cmd-input" type="text" aria-label="Kommandorad" data-en-aria-label="Command line" maxlength="2000" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="go"></form>
      </div>
      <div class="cmd-screen cmd-vi" data-view="vi" hidden>
        <pre tabindex="-1"></pre>
        <div class="cmd-vi-status"><span role="status"></span><span></span></div>
        <textarea class="cmd-raw" rows="1" aria-label="vim" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false"></textarea>
      </div>
      <div class="cmd-screen cmd-punch" data-view="punch" hidden>
        <canvas role="img"></canvas>
        <form><label for="cmd-card" data-en="Punch">Stansa</label><input id="cmd-card" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go"><span aria-hidden="true"></span></form>
        <div class="cmd-punch-keys"><button type="button" class="system-button" data-run></button><button type="button" class="system-button" data-step data-en="One card">Ett kort</button><button type="button" class="system-button" data-lace data-en="Lace card">Spetskort</button><button type="button" class="system-button" data-quit data-en="Quit">Avsluta</button></div>
        <p role="status"></p>
      </div>
      <div class="cmd-keys" role="group" aria-label="Förslag" data-en-aria-label="Suggestions"></div>`});
    const $ = selector => panel.querySelector(selector);
    const screen = $('.cmd-screen'), log = $('.cmd-log'), line = $('.cmd-line'), input = $('#cmd-input'), keys = $('.cmd-keys');

    let disk, env, history, recall, level, fresh = true, view = 'prompt';
    let job = null, sink = null, waiting = null, suggestions = [], completion = null, session = 0, pauseView = null, viewKeys = [];

    function reset() {
      session++;
      disk = openDisk(CommandDisk.contents(choose), value => Array.isArray(value) ? choose(...value) : value);
      env = new Map(Object.entries({
        COMPUTERNAME: 'MOLENI', OS: 'JM_OS', PATH: 'C:\\WINNT\\SYSTEM32;C:\\WINNT;C:\\PROGRAM;C:\\SPEL',
        PROMPT: '$P$G', USERNAME: choose('besökare', 'visitor'), WINDIR: 'C:\\WINNT'
      }));
      history = [];
      recall = 0;
      level = 0;
      suggestions = ['help', 'dir', 'cd joakim', 'tree', 'ping portfolio', 'vim'];
      log.replaceChildren();
      input.value = '';
      con.title('');
      con.colour();
      try { if (localStorage.getItem('moleni-found-ebcdic') === '1') con.unlock(); } catch { /* The way back in is the way in. */ }
      show('prompt');
    }

    // What a command can reach.
    const con = {
      t: choose,
      get disk() { return disk; },
      get env() { return env; },
      get history() { return history; },
      get piped() { return !!sink; },
      get still() { return reduced.matches; },
      get columns() {
        const probe = document.createElement('canvas').getContext('2d'), style = getComputedStyle(log);
        probe.font = `${style.fontSize} ${style.fontFamily}`;
        return Math.max(24, Math.floor(log.clientWidth / probe.measureText('M').width));
      },
      out(text) { if (sink) sink.push(String(text)); else append(String(text)); },
      // An aside belongs on the screen even when the output goes to a file.
      note(text) { append(text); },
      clear() { log.replaceChildren(); },
      banner() { con.out(system + choose('\nSkriv help om det var länge sedan.\n', '\nType help if it has been a while.\n')); },
      live() {
        const node = append('');
        node.setAttribute('aria-hidden', 'true');
        return text => { node.textContent = text; toEnd(); };
      },
      wait: ms => new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, ms);
        job.signal.addEventListener('abort', () => { clearTimeout(timer); reject(interrupted); }, {once: true});
      }),
      ask: (label, options = {}) => new Promise((resolve, reject) => {
        const {signal} = job;
        waiting = {label, resolve, ...options};
        signal.addEventListener('abort', () => { waiting = null; reject(interrupted); }, {once: true});
        render();
      }),
      suggest(list) { suggestions = list; },
      fault(code) {
        con.out({
          path: choose('Det går inte att hitta sökvägen.', 'The system cannot find the path specified.'),
          file: choose('Det går inte att hitta filen.', 'The system cannot find the file specified.'),
          drive: choose('Det går inte att hitta enheten.', 'The system cannot find the drive specified.'),
          ready: choose('Enheten är inte klar.', 'The device is not ready.'),
          denied: choose('Åtkomst nekad.', 'Access is denied.'),
          exists: choose('Det finns redan en fil eller katalog med det namnet.', 'A file or directory with that name already exists.'),
          syntax: choose('Filnamnet, katalognamnet eller volymetiketten har fel syntax.', 'The filename, directory name, or volume label syntax is incorrect.'),
          inuse: choose('Det går inte att komma åt filen eftersom den används av en annan process.', 'The process cannot access the file because it is being used by another process.'),
          self: choose('Det går inte att kopiera filen till sig själv.', 'The file cannot be copied onto itself.')
        }[code]);
        return 1;
      },
      free() {
        const sum = node => node.dir ? node.items.reduce((total, item) => total + sum(item), 0) : node.bytes || 0;
        return 2097446912 - sum(disk.directory('\\')[0]);
      },
      title(text) {
        const heading = $('.titlebar h2 span');
        if (text) api.text(heading, text, text);
        else api.text(heading, 'Kommandotolken', 'Command Prompt');
      },
      colour(code = '07') {
        const palette = ['#000', '#000080', '#008000', '#008080', '#800000', '#800080', '#808000', '#c0c0c0', '#808080', '#5c5cff', '#0f0', '#0ff', '#ff5050', '#f0f', '#ff0', '#fff'];
        const [back, ink] = code.padStart(2, '0');
        if (back.toLowerCase() === ink.toLowerCase()) return false;
        panel.style.setProperty('--cmd-back', palette[parseInt(back, 16)]);
        panel.style.setProperty('--cmd-ink', palette[parseInt(ink, 16)]);
        return true;
      },
      tasks: () => [...document.querySelectorAll('.running-tasks button:not([hidden])')].map((button, i) =>
        [button.textContent, 212 + i * 36, Math.ceil(document.getElementById(button.getAttribute('aria-controls')).outerHTML.length / 1024)]),
      unlock() {
        const root = disk.directory('\\')[0];
        if (!disk.child(root, '029')) root.items.push(CommandDisk.keypunch());
        if (!/\\029/.test(env.get('PATH'))) env.set('PATH', env.get('PATH') + ';C:\\029');
      },
      found: api.found, launch, vi, punch: runPunch, close
    };

    function append(text) {
      const node = document.createElement('div');
      node.textContent = /\n$|^$/.test(text) ? text + '\n' : text; // The last line break is not shown.
      log.append(node);
      while (log.childElementCount > 400) log.firstChild.remove();
      toEnd();
      return node;
    }
    const toEnd = () => { screen.scrollTop = screen.scrollHeight; };
    function promptText() {
      const parts = {P: disk.cwd, G: '>', L: '<', B: '|', Q: '=', S: ' ', T: dayTime(), D: longDate(con), V: system, _: '\n', $: '$'};
      return (env.get('PROMPT') || '$P$G').replace(/\$(.)/g, (whole, key) => parts[key.toUpperCase()] ?? '');
    }
    const variable = name => env.get(name.toUpperCase()) ?? {ERRORLEVEL: String(level), CD: disk.cwd, RANDOM: String(Math.floor(Math.random() * 32768)), DATE: longDate(con), TIME: dayTime()}[name.toUpperCase()];

    // Pages and programs are opened by pressing the controls that already do it.
    const press = selector => { const control = document.querySelector(selector); control?.click(); return !!control; };
    async function launch(name) {
      const key = name.toLowerCase().trim().replace(/\.(exe|html?|scr)$/, '');
      const page = [['skrivbord', 'skrivbordet', 'desktop', 'home', 'index'], ['om', 'om mig', 'about', 'about me'], ['projekt', 'projects'], ['cv', 'resume', 'ispf'], ['kontakt', 'contact']].findIndex(list => list.includes(key));
      if (page >= 0) { document.querySelectorAll('#startPanel .start-links > a')[page].click(); return true; }
      const extra = {winamp: 'winamp', mirc: 'mirc', notepad: 'notepad', anteckningar: 'notepad', edit: 'notepad'}[key];
      if (extra) return press(`[data-extras-menu] [data-open-extra="${extra}"]`);
      const game = {rally: 'rally', 'spökvarvet': 'rally', periapsis: 'space', periaps: 'space', space: 'space'}[key];
      if (game) return press(`#${game}-open`) || press(`[data-extras-menu] a[href*="spel=${game}"]`);
      const program = api.list().find(item => [item.sv.toLowerCase(), item.en.toLowerCase(), ...item.aliases.split(' ')].includes(key));
      if (program?.id === 'cmd') return !await does.start(con, {args: [], tail: ''});
      if (program) return api.open(program.id, input);
      if (api.knows(key)) return api.run(key);
      const node = executable(name);
      return !!node && !await execute(node, {name, args: [], tail: '', input: null});
    }
    function executable(name) {
      const places = /[\\/:]/.test(name) ? [''] : ['', ...(env.get('PATH') || '').split(';').filter(Boolean).map(dir => dir.replace(/\\?$/, '\\'))];
      for (const place of places) for (const extension of ['', '.exe', '.bat', '.scr']) {
        try {
          const {node} = disk.find(place + name + extension);
          if (node && !node.dir) return node;
        } catch { /* A directory in PATH may be gone. */ }
      }
    }
    async function execute(node, call) {
      const label = disk.label(node);
      if (node.run === 'punch') return runPunch(call.args.join(' '));
      if (node.run === 'cmd') return con.banner();
      if (node.run) return await launch(node.run) ? 0 : 1;
      if (/\.bat$/i.test(label)) return batch(await disk.read(node));
      const text = await disk.read(node);
      if (/\.(cbl|asm|ini)$/i.test(label)) return vi(text, {name: label, readonly: true});
      con.out(text);
    }
    let depth = 0;
    async function batch(text) {
      if (depth > 8) { con.out(choose('För många kommandofiler i varandra.', 'Batch recursion exceeds stack limits.')); return 1; }
      depth++;
      try {
        for (const row of text.split('\n')) if (row.trim()) await run(row.trim().replace(/^@/, ''));
      } finally { depth--; }
      return level;
    }
    async function dispatch(call) {
      const name = call.name.replace(/\.exe$/, '');
      if (/^[a-z]:$/.test(name)) { if (name !== 'c:') throw new DiskError(/[ab]/.test(name) ? 'ready' : 'drive'); return 0; }
      if (Object.hasOwn(does, name)) return call.args[0] === '/?' ? does.help(con, {args: [name]}) : does[name](con, {...call, name});
      const node = executable(call.name);
      if (node) return execute(node, call);
      if (await launch(call.name)) return 0;
      con.out(choose(`'${call.name}' känns inte igen som ett internt kommando, externt kommando,\nkörbart program eller kommandofil.`, `'${call.name}' is not recognized as an internal or external command,\noperable program or batch file.`));
      con.suggest(['help', 'dir']);
      return 9009;
    }
    async function run(text) {
      const statements = parse(text, variable);
      if (!statements) { con.out(choose('Syntaxen för kommandot är felaktig.', 'The syntax of the command is incorrect.')); level = 1; return; }
      for (const {join, pipe, out} of statements) {
        if ((join === '&&' && level) || (join === '||' && !level)) continue;
        const outer = sink;
        let piped = null;
        try {
          for (const [at, call] of pipe.entries()) {
            const captured = at < pipe.length - 1 || out;
            sink = captured ? [] : outer;
            try {
              level = Number(await dispatch({...call, input: piped})) || 0;
            } catch (error) {
              if (error === interrupted || error?.name === 'AbortError') throw error;
              if (error instanceof DiskError) level = con.fault(error.code);
              else { console.error(error); level = con.fault('ready'); }
            }
            piped = captured ? sink.join('\n') : null;
          }
          if (out && !/^nul$/i.test(out.path)) {
            const old = out.append ? disk.find(out.path).node : null;
            const before = old ? await disk.read(old) : '';
            disk.write(out.path, before + (piped ? piped + '\n' : ''));
          }
        } catch (error) {
          if (!(error instanceof DiskError)) throw error;
          sink = outer;
          level = con.fault(error.code);
        } finally { sink = outer; }
      }
    }
    async function enter(text) {
      const mine = session;
      append(promptText() + text);
      if (text.trim() && history.at(-1) !== text) history.push(text);
      if (history.length > 50) history.shift();
      recall = history.length;
      job = new AbortController();
      render();
      try { await run(text); }
      catch (error) {
        if (error !== interrupted) console.error(error);
        else if (mine === session) append('^C');
      }
      if (mine !== session) return;
      job = waiting = null;
      if (log.childElementCount && text.trim()) append('');
      render();
    }
    function submit(value) {
      input.value = '';
      completion = null;
      if (!waiting) { if (!job) enter(value); return; }
      const {label, resolve} = waiting;
      append(label + value);
      waiting = null;
      render();
      resolve(value);
    }
    function interrupt() {
      if (job) job.abort();
      else { append(promptText() + input.value + '^C'); input.value = ''; }
    }

    function complete(back) {
      if (!completion) {
        const [, head, word] = input.value.match(/^([^]*?)("[^"]*|[^\s"]*)$/);
        const first = !head.trim() || /[|&]\s*$/.test(head), plain = word.replace(/^"/, '');
        const command = head.trim().split(/\s+/)[0].toLowerCase();
        const files = disk.complete(plain, {onlyDirs: ['cd', 'chdir', 'rd', 'md'].includes(command)});
        const named = first ? listed : ['start', 'help'].includes(command) ? (command === 'help' ? listed : choose(['cv', 'projekt', 'kontakt', 'skrivbord', 'asm', 'minsvep', 'rally', 'periapsis', 'winamp', 'mirc', 'notepad'], ['cv', 'projects', 'about', 'contact', 'desktop', 'asm', 'mines', 'rally', 'periapsis', 'winamp', 'mirc', 'notepad'])) : [];
        const matches = [...named.filter(name => plain && name.startsWith(plain.toLowerCase())), ...files];
        if (!matches.length) return;
        completion = {head, matches, at: back ? 0 : -1};
      }
      const {head, matches} = completion;
      completion.at = (completion.at + (back ? -1 : 1) + matches.length) % matches.length;
      const match = matches[completion.at];
      input.value = head + (/\s/.test(match) ? `"${match}"` : match);
      input.setSelectionRange(input.value.length, input.value.length);
    }
    function browse(step) {
      recall = Math.max(0, Math.min(history.length, recall + step));
      input.value = history[recall] || '';
      input.setSelectionRange(input.value.length, input.value.length);
      completion = null;
    }

    function render() {
      line.firstChild.textContent = waiting ? waiting.label : job ? '' : promptText();
      line.toggleAttribute('data-busy', !!job && !waiting);
      input.readOnly = !!job && !waiting;
      renderKeys();
      toEnd();
    }
    // A few keys phones lack, then whatever makes sense to run from here.
    function renderKeys() {
      const items = view !== 'prompt' ? viewKeys
        : waiting ? [...(waiting.choices || []).map(choice => [choice.toUpperCase(), () => submit(choice)]), ...(waiting.key ? [['Enter', () => answerKey('Enter')]] : []), ...(waiting.end ? [['^Z', () => submit(input.value + '^Z')]] : []), ['Ctrl+C', interrupt]]
        : job ? [['Ctrl+C', interrupt]]
        : [['Tab', () => complete()], ['↑', () => browse(-1)], ...suggestions.map(text => [text, () => submit(text)])];
      keys.replaceChildren(...items.map(([label, action, spoken]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'system-button';
        button.textContent = label;
        if (spoken) button.setAttribute('aria-label', spoken);
        button.addEventListener('click', action);
        return button;
      }));
      keys.scrollLeft = 0;
    }
    function answerKey(key) {
      const {resolve} = waiting;
      waiting = null;
      input.value = '';
      render();
      resolve(key);
    }
    function show(name, next = []) {
      view = name;
      viewKeys = next;
      for (const node of panel.querySelectorAll('[data-view]')) node.hidden = node.dataset.view !== name;
      render();
    }
    const fields = {prompt: '#cmd-input', vi: '.cmd-raw', punch: '#cmd-card'};
    const focusView = () => $(fields[view]).focus({preventScroll: true});
    const selecting = () => !getSelection().isCollapsed || input.selectionStart !== input.selectionEnd;
    // Both views run until they are left, or until the window closes under them.
    function takeOver(name, viewButtons, setup) {
      const typing = panel.contains(document.activeElement) && document.activeElement !== panel;
      return new Promise((resolve, reject) => {
        const {signal} = job, listeners = new AbortController();
        const done = value => {
          listeners.abort();
          pauseView = null;
          if (signal.aborted) return;
          show('prompt');
          if (typing) focusView();
          resolve(value);
        };
        signal.addEventListener('abort', () => { listeners.abort(); pauseView = null; reject(interrupted); }, {once: true, signal: listeners.signal});
        show(name, viewButtons);
        setup(done, listeners.signal);
        if (typing || !coarse.matches) focusView();
      });
    }

    function vi(text, options = {}) {
      const editor = openVi(text, options);
      const raw = $('.cmd-raw'), pre = $('.cmd-vi pre'), [left, right] = $('.cmd-vi-status').children;
      let splash = !options.name && !text, held = '';
      let done;
      const feed = key => {
        splash = false;
        editor.key(key);
        if (editor.closed) done(0);
        else draw();
      };
      function draw() {
        const {lines, row, col, mode, command, numbers} = editor;
        const digits = String(lines.length).length + 2;
        const numbered = lines.map((value, i) => (numbers ? String(i + 1).padStart(digits - 1) + ' ' : '') + value);
        const at = col + (numbers ? digits : 0), here = numbered[row];
        const cursor = document.createElement('mark'), filler = document.createElement('i');
        cursor.textContent = here[at] || ' ';
        cursor.dataset.mode = mode;
        const style = getComputedStyle(pre), room = Math.floor(pre.clientHeight / parseFloat(style.lineHeight)) - lines.length;
        const about = ['', choose('vim, i miniatyr', 'vim, in miniature'), '', ...choose(['i           börja skriva', 'Esc         sluta skriva', ':w fil      spara', ':q          gå ut'], ['i           start typing', 'Esc         stop typing', ':w file     save', ':q          get out'])];
        filler.textContent = Array.from({length: Math.max(0, room)}, (_, i) => '\n~' + (splash && about[i] ? '    ' + about[i] : '')).join('');
        pre.replaceChildren(numbered.slice(0, row).map(value => value + '\n').join('') + here.slice(0, at), cursor, here.slice(at + 1) + numbered.slice(row + 1).map(value => '\n' + value).join(''), filler);
        cursor.scrollIntoView({block: 'nearest', inline: 'nearest'});
        left.textContent = mode === 'command' ? command : editor.message;
        right.textContent = `${row + 1},${col + 1}`;
      }
      const viButtons = ['Esc', ':', 'i', 'h', 'j', 'k', 'l', 'x', 'dd', 'u', 'Enter'].map(label => [label, () => {
        if (label === 'Esc') feed('Escape');
        else if (label === 'Enter') feed(label);
        else for (const char of label) if (!editor.closed) feed(char);
      }]);
      return takeOver('vi', viButtons, (finish, signal) => {
        done = finish;
        raw.value = '';
        raw.addEventListener('keydown', event => {
          if (event.isComposing || event.keyCode === 229) return;
          let key = event.key;
          if (event.ctrlKey && !event.altKey && !event.metaKey && ['r', 'c', '['].includes(key.toLowerCase())) {
            if (key.toLowerCase() === 'c' && !getSelection().isCollapsed) return;
            key = 'Ctrl-' + key.toUpperCase();
          } else if (!['Escape', 'Enter', 'Backspace', 'Delete', 'Home', 'End', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key) && !(key === 'Tab' && editor.mode === 'insert' && !event.shiftKey)) return;
          event.preventDefault();
          raw.value = held = '';
          feed(key);
        }, {signal});
        // Printable keys arrive as text. A phone keyboard may revise a whole word
        // while composing, so only the difference from last time is passed on.
        raw.addEventListener('input', event => {
          const value = raw.value;
          let same = 0;
          while (same < held.length && held[same] === value[same]) same++;
          const typed = [...Array(held.length - same).fill('Backspace'), ...Array.from(value.slice(same), char => char === '\n' ? 'Enter' : char)];
          held = value;
          if (!event.isComposing) raw.value = held = '';
          for (const key of typed) if (!editor.closed) feed(key);
        }, {signal});
        raw.addEventListener('compositionend', () => { raw.value = held = ''; }, {signal});
        window.addEventListener('resize', draw, {signal});
        draw();
      });
    }

    function runPunch(text = '') {
      const canvas = $('canvas'), field = $('#cmd-card'), status = $('.cmd-punch [role=status]'), runButton = $('[data-run]');
      const box = 2000;
      let columns, card, count, seen, running, frame, last;
      return takeOver('punch', [], (finish, signal) => {
        columns = canvas.clientWidth < 560 ? 40 : 80;
        field.maxLength = columns;
        const label = () => { runButton.textContent = running ? choose('Paus', 'Pause') : choose('Kör', 'Run'); runButton.hidden = reduced.matches; };
        const number = value => String(value).replace(/\B(?=(\d{3})+$)/g, choose(' ', ','));
        function say(sv, en) { status.textContent = choose(sv, en); }
        function start(next, tell = true) {
          card = next;
          count = 1;
          seen = [card.join()];
          halt();
          if (tell) say('Kort 1. Klicka på kortet för ett enstaka hål.', 'Card 1. Click the card for a single hole.');
          draw();
        }
        function write(value) {
          const wanted = punch(value), missing = Array.from(value).find((char, i) => wanted[i] === null);
          start(Array.from({length: columns}, (_, i) => wanted[i] || 0));
          if (missing) say(`Stansen har ingen tangent för ${missing}`, `The keypunch has no key for ${missing}`);
        }
        function halt() { running = false; cancelAnimationFrame(frame); label(); }
        function step() {
          if (count >= box) { halt(); say('Lådan är slut. Det går 2 000 kort i en låda.', 'The box is empty. There are 2,000 cards in a box.'); return; }
          card = nextCard(card);
          count++;
          const key = card.join(), before = seen.lastIndexOf(key);
          seen.push(key);
          if (seen.length > 64) seen.shift();
          if (!card.some(Boolean)) { halt(); say(`Kort ${number(count)} är tomt.`, `Card ${number(count)} is blank.`); }
          else if (before >= 0) {
            halt();
            const twin = count - (seen.length - 1 - before);
            say(`Kort ${number(count)} är likadant som kort ${number(twin)}. Resten kan du räkna ut.`, `Card ${number(count)} is the same as card ${number(twin)}. You can work out the rest.`);
          } else if (!running) say(`Kort ${number(count)}. Skrivaren läser: ${interpret(card).trim() || '–'}`, `Card ${number(count)}. The printer reads: ${interpret(card).trim() || '–'}`);
          draw();
        }
        function tick(now) {
          if (!running) return;
          if (now - last > 130) { last = now; step(); }
          if (running) frame = requestAnimationFrame(tick); // Stops by itself in a hidden tab.
        }
        function toggleRun() {
          if (reduced.matches) { step(); return; }
          if (running) { halt(); say(`Kort ${number(count)}.`, `Card ${number(count)}.`); return; }
          running = true;
          last = 0;
          status.textContent = '';
          label();
          frame = requestAnimationFrame(tick);
        }
        const area = () => {
          const width = canvas.clientWidth, height = canvas.clientHeight, left = width * .025, top = height * .115;
          return {width, height, left, top, across: (width * .945) / columns, down: (height * .84) / rows};
        };
        function draw() {
          const {width, height, left, top, across, down} = area(), ratio = Math.min(3, devicePixelRatio || 1);
          canvas.width = width * ratio;
          canvas.height = height * ratio;
          const ctx = canvas.getContext('2d');
          ctx.scale(ratio, ratio);
          const deck = Math.min(6, 1 + Math.floor(count / 40)), w = width - 7, h = height - 7;
          for (let i = deck; i >= 0; i--) {
            ctx.fillStyle = i ? (i % 2 ? '#b9ac86' : '#d6caa4') : '#eee3c2';
            ctx.beginPath();
            ctx.moveTo(i + width * .03, i);
            for (const [x, y] of [[w, 0], [w, h], [0, h], [0, height * .1]]) ctx.lineTo(i + x, i + y);
            ctx.fill();
          }
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#2b2a35';
          ctx.font = `${Math.min(across * 1.45, down * .8)}px "Courier New", monospace`;
          Array.from(interpret(card), (char, x) => ctx.fillText(char, left + across * (x + .5), top * .55));
          ctx.font = `${Math.min(across * .95, down * .55)}px Arial, sans-serif`;
          for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
            const cx = left + across * (x + .5), cy = top + down * (y + .5);
            if (card[x] >> y & 1) { ctx.fillStyle = '#17150f'; ctx.fillRect(cx - across * .32, cy - down * .36, across * .64, down * .72); }
            else if (y > 1) { ctx.fillStyle = '#978860'; ctx.fillText(y - 2, cx, cy); }
          }
          field.nextSibling.textContent = choose('Kort ', 'Card ') + number(count);
          canvas.setAttribute('aria-label', choose(`Hålkort ${count}. Skrivaren läser: `, `Punched card ${count}. The printer reads: `) + (interpret(card).trim() || '–'));
        }
        function quit() {
          halt();
          const final = card, total = count;
          finish(0);
          append(drawCard(final));
          append(choose(`Kort ${number(total)}. Ta det med dig.`, `Card ${number(total)}. Take it with you.`));
        }
        let stroke = null;
        function mark(event) {
          const {left, top, across, down} = area(), rect = canvas.getBoundingClientRect();
          const x = Math.floor((event.clientX - rect.left - left) / across), y = Math.floor((event.clientY - rect.top - top) / down);
          if (x < 0 || y < 0 || x >= columns || y >= rows) return;
          stroke ??= !(card[x] >> y & 1);
          const next = [...card];
          next[x] = stroke ? next[x] | 1 << y : next[x] & ~(1 << y);
          start(next, false);
          say(`Skrivaren läser: ${interpret(card).trim() || '–'}`, `The printer reads: ${interpret(card).trim() || '–'}`);
        }
        const on = (target, type, action) => target.addEventListener(type, action, {signal});
        on(canvas, 'click', event => { if (event.pointerType === 'touch') { stroke = null; mark(event); } });
        on(canvas, 'pointerdown', event => { if (event.pointerType !== 'touch' && event.button === 0) { stroke = null; mark(event); canvas.setPointerCapture(event.pointerId); } });
        on(canvas, 'pointermove', event => { if (canvas.hasPointerCapture(event.pointerId) && event.pointerType !== 'touch') mark(event); });
        on(field, 'input', () => write(field.value));
        on(field.form, 'submit', event => { event.preventDefault(); toggleRun(); });
        on(runButton, 'click', toggleRun);
        on($('[data-step]'), 'click', () => { halt(); step(); });
        on($('[data-lace]'), 'click', () => { field.value = ''; start(Array(columns).fill(4095)); say('Ett spetskort. De brukar fastna i läsaren.', 'A lace card. They tend to jam the reader.'); });
        on($('[data-quit]'), 'click', quit);
        on($('.cmd-punch'), 'keydown', event => { if (event.key === 'Escape' && !event.isComposing) { event.preventDefault(); event.stopPropagation(); quit(); } });
        on(window, 'resize', draw);
        on(window, 'portfolio-language', () => { label(); draw(); });
        signal.addEventListener('abort', () => { running = false; cancelAnimationFrame(frame); });
        pauseView = halt;
        field.value = text.toUpperCase().slice(0, columns);
        write(field.value);
      });
    }

    line.addEventListener('submit', event => { event.preventDefault(); submit(input.value); });
    input.addEventListener('input', () => { completion = null; if (waiting?.key) answerKey(input.value.slice(-1)); });
    panel.addEventListener('keydown', event => {
      if (view !== 'prompt' || event.isComposing || event.defaultPrevented) return;
      const {key} = event, ctrl = event.ctrlKey && !event.altKey && !event.metaKey, field = event.target === input;
      const handled = action => { event.preventDefault(); action(); };
      if (ctrl && key.toLowerCase() === 'c') { if (!selecting()) handled(interrupt); }
      else if (ctrl && key.toLowerCase() === 'l') handled(() => { con.clear(); render(); });
      else if (ctrl && key.toLowerCase() === 'z' && waiting?.end) handled(() => submit(input.value + '^Z'));
      else if (key === 'Escape') handled(() => { if (job) interrupt(); else if (input.value) { input.value = ''; completion = null; } else close(); });
      else if (event.target.closest('button') || ctrl || event.metaKey || event.altKey) return;
      else if (waiting?.key && (key.length === 1 || key === 'Enter')) handled(() => answerKey(key));
      else if (field && key === 'Tab' && input.value && !job && (!event.shiftKey || completion)) handled(() => complete(event.shiftKey));
      else if (field && !job && (key === 'ArrowUp' || key === 'ArrowDown')) handled(() => browse(key === 'ArrowUp' ? -1 : 1));
      else if (!field && key.length === 1) input.focus({preventScroll: true}); // The letter lands in the field.
    });
    // Clicking anywhere in the black gives the keyboard back, unless text is being selected.
    for (const node of panel.querySelectorAll('.cmd-screen:not(.cmd-punch)')) node.addEventListener('click', () => { if (getSelection().isCollapsed) focusView(); });
    keys.addEventListener('pointerdown', event => event.preventDefault()); // Keep the phone keyboard as it is.
    window.addEventListener('portfolio-language', () => { if (!fresh) render(); });

    // Keep the prompt above an on-screen keyboard.
    const viewport = window.visualViewport;
    function fit() {
      if (!panel.hidden && coarse.matches && viewport) panel.style.setProperty('--cmd-room', Math.round(viewport.height) + 'px');
      if (!panel.hidden) toEnd();
    }
    function onOpen(...args) {
      if (fresh) {
        fresh = false;
        reset();
        con.banner();
        viewport?.addEventListener('resize', fit);
      }
      fit();
      render();
      if (!coarse.matches) focusView();
      if (args[0] && !job) submit(args.join(' '));
    }
    function onClose() {
      fresh = true;
      session++;
      job?.abort();
      job = waiting = sink = null;
      viewport?.removeEventListener('resize', fit);
      show('prompt');
    }
    disk = openDisk({name: '', dir: true, items: []});
    env = new Map();
    return {open, close};
  });
})();
