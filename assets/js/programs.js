// Programs that are fetched the first time someone opens them. Each file calls
// PortfolioPrograms.define(id, setup). The desktop stays light for everyone else.
(() => {
  'use strict';
  const {choose, text} = PortfolioLanguage;
  const start = document.getElementById('startPanel');
  const menu = start?.querySelector('[data-extras-menu]');
  if (!menu || !window.DesktopWindows) return;
  const version = '20261223';

  // id, Swedish, English, icon, Run aliases, style sheet, listed in Start
  const catalogue = [
    {id: 'cmd', sv: 'Kommandotolken', en: 'Command Prompt', aliases: 'cmd command dos prompt terminal', listed: true},
    {id: 'asm', sv: 'Assemblerbänken', en: 'Assembler Bench', aliases: 'asm hlasm assembler s370 test', listed: true},
    {id: 'mines', sv: 'Minsvep', en: 'Minesweeper', aliases: 'mines minesweeper winmine minröj minsvep', listed: true},
    {id: 'julia', sv: 'Julia', en: 'Julia', aliases: 'julia julia.scr wasm simd', listed: false}
  ];
  const defined = new Map();
  const loading = new Map();
  const windows = new Map();

  function fetchFile(tag, attributes) {
    return new Promise((resolve, reject) => {
      const node = Object.assign(document.createElement(tag), attributes);
      node.onload = resolve;
      node.onerror = () => { node.remove(); reject(new Error(attributes.src || attributes.href)); };
      document.head.append(node);
    });
  }
  function load(id) {
    if (!loading.has(id)) {
      const files = [
        fetchFile('link', {rel: 'stylesheet', href: `./assets/css/programs/${id}.css?v=${version}`}),
        fetchFile('script', {src: `./assets/js/programs/${id}.js?v=${version}`})
      ];
      const pending = Promise.all(files).then(() => defined.get(id)(api));
      // A dropped connection should not make the program unavailable until reload.
      pending.catch(() => loading.delete(id));
      loading.set(id, pending);
    }
    return loading.get(id);
  }
  function closeStart() {
    start.hidden = true;
    start.querySelector('.start-extras').open = false;
    document.getElementById('startButton').setAttribute('aria-expanded', 'false');
  }
  async function open(id, trigger, ...args) {
    const program = catalogue.find(item => item.id === id);
    if (!program) return false;
    const origin = trigger && !start.contains(trigger) ? trigger : document.getElementById('startButton');
    closeStart();
    document.documentElement.toggleAttribute('data-busy', true);
    try {
      const instance = await load(id);
      instance.open({trigger: origin, args});
      return true;
    } catch (error) {
      console.error(error);
      notice(choose('Programmet gick inte att hämta', 'The program could not be fetched'),
        choose('Kontrollera anslutningen och öppna det igen.', 'Check your connection and open it again.'));
      return false;
    } finally {
      document.documentElement.removeAttribute('data-busy');
    }
  }
  function notice(title, message) {
    const dialog = document.createElement('dialog');
    dialog.className = 'window discovery';
    dialog.setAttribute('aria-labelledby', 'program-notice');
    dialog.innerHTML = '<header class="titlebar"><h2 id="program-notice"></h2></header><div class="discovery-body"><p></p><button type="button" class="system-button" autofocus>OK</button></div>';
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('p').textContent = message;
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove(), {once: true});
    document.body.append(dialog);
    dialog.showModal();
  }

  // One non-modal window per program, with the same title bar, taskbar entry,
  // dragging, Escape and focus return as the other desktop programs.
  function makeWindow(id, {className = '', body, focus, onOpen, onClose, onMinimize, escape = true}) {
    const program = catalogue.find(item => item.id === id);
    const icon = `./assets/images/${id}-icon.svg`;
    const panel = document.createElement('section');
    panel.id = 'program-' + id;
    panel.className = 'window extras-window program-window ' + className;
    panel.tabIndex = -1;
    panel.hidden = true;
    panel.setAttribute('aria-labelledby', panel.id + '-title');
    panel.innerHTML = `<header class="titlebar extras-titlebar">
        <h2 id="${panel.id}-title"><img class="extras-program-icon" src="${icon}" width="20" height="20" alt=""><span></span></h2>
        <div class="extras-title-actions"><button type="button" class="title-button" data-window-minimize aria-label="Minimera" data-en-aria-label="Minimise">_</button><button type="button" class="title-button" data-program-close aria-label="Stäng" data-en-aria-label="Close">×</button></div>
      </header>`;
    text(panel.querySelector('h2 span'), program.sv, program.en);
    if (typeof body === 'string') panel.insertAdjacentHTML('beforeend', body);
    else panel.append(body);
    PortfolioLanguage.render(panel);
    document.body.append(panel);
    let returnTo;
    function show({trigger, args = []} = {}) {
      if (trigger) returnTo = trigger;
      panel.hidden = false;
      window.DesktopWindows.opened(panel);
      (focus ? panel.querySelector(focus) : panel)?.focus({preventScroll: true});
      onOpen?.(...args);
    }
    function close() {
      if (panel.hidden && !windows.get(id).running) return;
      windows.get(id).running = false;
      onClose?.();
      window.DesktopWindows.closed(panel);
      panel.hidden = true;
      const target = returnTo?.isConnected && returnTo.getClientRects().length ? returnTo : document.getElementById('startButton');
      target.focus({preventScroll: true});
    }
    window.DesktopWindows.register(panel, {
      title: program.sv, englishTitle: program.en, icon,
      restore: () => show(), minimize: () => onMinimize?.()
    });
    panel.querySelector('[data-program-close]').addEventListener('click', close);
    panel.addEventListener('keydown', event => {
      if (escape && event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) {
        event.preventDefault();
        close();
      }
    });
    const handle = {panel, close, open(options) { windows.get(id).running = true; show(options); }};
    windows.set(id, {running: false});
    return handle;
  }

  for (const {id, sv, en, aliases, listed} of catalogue) {
    if (!listed) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.program = id;
    button.dataset.runAliases = aliases;
    button.innerHTML = `<img src="./assets/images/${id}-icon.svg" width="24" height="24" alt=""><span></span>`;
    text(button.lastChild, sv, en);
    menu.append(button);
    // Phones have no icon column, so the home page also carries its own openers.
    const shortcut = button.cloneNode(true);
    shortcut.dataset.shortcut = id;
    delete shortcut.dataset.runAliases;
    Object.assign(shortcut.firstChild, {width: 32, height: 32});
    const rail = document.querySelector('.desktop-shortcuts');
    rail?.insertBefore(shortcut, rail.querySelector('[data-discover=bin]'));
  }
  // Any authored <button data-program="asm" hidden> becomes a working opener.
  for (const button of document.querySelectorAll('[data-program]')) button.hidden = false;
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-program]');
    if (button) open(button.dataset.program, button);
  });

  // Unlisted commands for Run and the command prompt.
  const commands = new Map();
  for (const {id, aliases, listed} of catalogue) if (!listed) for (const alias of aliases.split(' ')) commands.set(alias, () => open(id));
  const api = {
    open, makeWindow, notice, choose, text,
    define: (id, setup) => defined.set(id, setup),
    command: (name, action) => commands.set(name, action),
    knows: name => commands.has(name),
    run(name) { const action = commands.get(name); action?.(); return !!action; },
    found: key => window.dispatchEvent(new CustomEvent('portfolio-found', {detail: key})),
    list: () => catalogue.map(item => ({...item}))
  };
  window.PortfolioPrograms = api;
})();
