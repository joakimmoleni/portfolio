// What the hands remember about a desktop. The rules are plain functions so they can
// be tested without one. Everything large lives in desktop-play-<part>.js until asked for.
const DesktopRules = (() => {
  'use strict';
  // Calls back true when the last tokens match. Pressing up three times still counts.
  function sequence(wanted) {
    let recent = [];
    return token => {
      recent = [...recent, token].slice(-wanted.length);
      if (recent.length < wanted.length || recent.some((item, i) => item !== wanted[i])) return false;
      recent = [];
      return true;
    };
  }
  // Midnight is a prize and stays on until it is switched off. A picked wallpaper
  // hides the finish-line image without deleting it.
  function wallpaper({midnight, choice, image}) {
    return midnight ? 'midnight' : choice || (image ? 'finish' : 'blue');
  }
  const funniest = ['asm', 'mines', 'space', 'rally', 'cmd', 'about', 'projects', 'index', 'contact', 'resume'];
  function arrange(icons, order, lang = 'sv') {
    const rank = ({key}) => funniest.includes(key) ? funniest.indexOf(key) : funniest.length / 2;
    const compare = {
      name: (a, b) => a.name.localeCompare(b.name, lang),
      size: (a, b) => a.size - b.size,
      fun: (a, b) => rank(a) - rank(b)
    }[order];
    const last = icon => icon.key === 'bin';
    return [...icons.filter(icon => !last(icon)).sort(compare), ...icons.filter(last)];
  }
  // Milliseconds until the screen saver is due. Zero means now.
  function idle({saver, quiet, busy, limit = 120000}) {
    if (!saver) return Infinity;
    return busy ? limit : Math.max(0, limit - quiet);
  }
  return {sequence, wallpaper, arrange, idle};
})();

(() => {
  'use strict';
  const start = document.getElementById('startPanel');
  if (!start || !window.PortfolioPrograms) return;
  const {choose, text} = PortfolioLanguage;
  const root = document.documentElement;
  const rail = document.querySelector('.desktop-shortcuts');
  const themeToggle = document.getElementById('themeToggle');
  const version = new URL(document.currentScript.src).search;
  const memory = new Map();
  function read(key) {
    try { return localStorage.getItem('moleni-' + key) ?? memory.get(key); }
    catch { return memory.get(key); }
  }
  function save(key, value) {
    memory.set(key, value || undefined);
    try { value ? localStorage.setItem('moleni-' + key, value) : localStorage.removeItem('moleni-' + key); }
    catch { /* The choice lasts as long as the page. */ }
  }

  const parts = new Map();
  const loading = new Map();
  function load(name) {
    if (!loading.has(name)) loading.set(name, new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `./assets/js/desktop-play-${name}.js${version}`;
      script.onload = resolve;
      script.onerror = () => { script.remove(); loading.delete(name); reject(new Error(script.src)); };
      document.head.append(script);
    }));
    return loading.get(name);
  }
  async function play(name, ...args) {
    if (document.querySelector('dialog:modal')) return;
    try { await load(name); }
    catch (error) {
      console.error(error);
      PortfolioPrograms.notice(choose('Det där gick inte att hämta', 'That could not be fetched'),
        choose('Kontrollera anslutningen och försök igen.', 'Check your connection and try again.'));
      return;
    }
    if (!document.querySelector('dialog:modal')) parts.get(name)(...args);
  }

  // Icons
  const icons = () => [...rail.children].filter(icon => !icon.hidden);
  const iconKey = icon => icon.dataset.discover || icon.dataset.shortcut || icon.dataset.program
    || (icon.hash && icon.pathname === location.pathname ? 'index' : icon.pathname?.match(/(\w+)\.html$/)?.[1]);
  let order;
  try { order = sessionStorage.getItem('moleni-icons'); } catch { /* Starts out unsorted. */ }
  function sort() {
    const focused = document.activeElement;
    const list = [...rail.children].map(node => {
      const label = node.querySelector('span');
      // The one size a desktop icon can vouch for is the space its name takes up.
      return {node, key: iconKey(node), name: label.textContent, size: label.offsetWidth * label.offsetHeight};
    });
    rail.append(...DesktopRules.arrange(list, order, root.lang).map(({node}) => node));
    if (rail.contains(focused)) focused.focus({preventScroll: true});
  }
  function arrange(kind) {
    order = kind;
    try { sessionStorage.setItem('moleni-icons', kind); } catch { /* This page only. */ }
    sort();
    refresh();
  }
  if (['name', 'size', 'fun'].includes(order)) sort();
  else order = null;
  window.addEventListener('portfolio-language', () => { if (order && order !== 'fun') sort(); });
  let blink;
  function refresh() {
    clearTimeout(blink);
    rail.dataset.blink = '';
    blink = setTimeout(() => delete rail.dataset.blink, 110);
  }

  // Only the bare desktop answers. Windows, links and text keep the browser's own behaviour.
  const onDesktop = ({target, clientX}) => clientX < root.clientWidth
    && (target === root || target === document.body || target === rail || target.matches?.('.desktop'));

  function lasso({pageX: x0, pageY: y0}) {
    const drag = new AbortController();
    const {signal} = drag;
    let box;
    function end() {
      drag.abort();
      box?.remove();
    }
    window.addEventListener('pointermove', event => {
      if (!(event.buttons & 1)) return end();
      const x = Math.max(0, Math.min(event.pageX, root.scrollWidth - 1));
      const y = Math.max(0, Math.min(event.pageY, root.scrollHeight - 1));
      if (!box) {
        if (Math.hypot(x - x0, y - y0) < 4) return;
        box = document.createElement('div');
        box.className = 'desk-lasso';
        document.body.append(box);
      }
      box.style.cssText = `left:${Math.min(x, x0)}px;top:${Math.min(y, y0)}px;width:${Math.abs(x - x0)}px;height:${Math.abs(y - y0)}px`;
      const a = box.getBoundingClientRect();
      for (const icon of icons()) {
        const b = icon.getBoundingClientRect();
        icon.toggleAttribute('data-picked', a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
      }
    }, {signal});
    for (const name of ['pointerup', 'pointercancel', 'blur', 'contextmenu']) window.addEventListener(name, end, {signal});
    document.addEventListener('selectstart', event => event.preventDefault(), {signal});
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); unpick(); end(); }
    }, {signal});
  }
  function unpick() {
    for (const icon of document.querySelectorAll('[data-picked]')) icon.removeAttribute('data-picked');
  }
  document.addEventListener('pointerdown', event => {
    unpick();
    if (event.pointerType === 'mouse' && event.button === 0 && !event.ctrlKey && onDesktop(event)) lasso(event);
  });

  // Context menu
  const contents = () => [
    {label: ['Ordna ikoner', 'Arrange icons'], off: !rail.getClientRects().length, items: [
      ['name', 'Efter namn', 'By name'],
      ['size', 'Efter storlek', 'By size'],
      ['fun', 'Efter hur roliga de är', 'By how fun they are']
    ].map(([kind, ...label]) => ({label, checked: order === kind, run: () => arrange(kind)}))},
    {label: ['Uppdatera', 'Refresh'], run: refresh},
    null,
    {label: ['Visa som webbsida', 'View as web page'], href: './clean.html'},
    null,
    {label: ['Nytt', 'New'], items: [
      {label: ['Textdokument', 'Text document'], run: () => document.querySelector('[data-open-extra="notepad"]')?.click()}
    ]},
    null,
    {label: ['Egenskaper', 'Properties'], run: () => play('display')}
  ];
  let closeMenu = () => {};
  function openMenu(x, y) {
    closeMenu();
    const before = document.activeElement;
    const life = new AbortController();
    const {signal} = life;
    function build(items, label) {
      const menu = document.createElement('div');
      menu.className = 'window desk-menu';
      menu.setAttribute('role', 'menu');
      menu.setAttribute('aria-label', label);
      for (const item of items) {
        const row = document.createElement('div');
        row.setAttribute('role', item ? 'none' : 'separator');
        menu.append(row);
        if (!item) continue;
        const control = document.createElement(item.href ? 'a' : 'button');
        if (item.href) {
          control.href = item.href;
          control.dataset.languageLink = 'true';
        } else control.type = 'button';
        control.tabIndex = -1;
        control.setAttribute('role', 'checked' in item ? 'menuitemradio' : 'menuitem');
        if ('checked' in item) control.setAttribute('aria-checked', String(item.checked));
        if (item.off) control.setAttribute('aria-disabled', 'true');
        control.textContent = choose(...item.label);
        row.append(control);
        if (item.items) {
          control.setAttribute('aria-haspopup', 'menu');
          control.setAttribute('aria-expanded', 'false');
          const sub = build(item.items, control.textContent);
          sub.hidden = true;
          row.append(sub);
        }
        control.addEventListener('click', event => {
          if (item.off) event.preventDefault();
          else if (item.items) expand(control, true);
          else {
            closeMenu(true);
            item.run?.();
          }
        });
      }
      return menu;
    }
    const menu = build(contents(), choose('Skrivbordet', 'Desktop'));
    const siblings = control => [...control.closest('[role=menu]').children].flatMap(row => row.firstElementChild || []);
    function expand(control, enter) {
      for (const other of siblings(control)) {
        const sub = other.nextElementSibling;
        if (!sub || other.hasAttribute('aria-disabled')) continue;
        sub.hidden = other !== control;
        other.setAttribute('aria-expanded', String(!sub.hidden));
        if (sub.hidden) continue;
        // Open to the right, else to the left, else wherever it still fits.
        const item = control.getBoundingClientRect(), {width, height} = sub.getBoundingClientRect();
        const left = item.right + width <= innerWidth ? item.right - 3 : Math.max(2, item.left - width + 3);
        sub.style.left = left - menu.getBoundingClientRect().left + 'px';
        sub.style.top = Math.min(item.top - 4, innerHeight - height - 2) - menu.getBoundingClientRect().top + 'px';
        if (enter) sub.querySelector('[role^=menuitem]').focus();
      }
    }
    closeMenu = restore => {
      closeMenu = () => {};
      life.abort();
      if (restore && before?.isConnected && before !== document.body) before.focus({preventScroll: true});
      menu.remove();
    };
    menu.addEventListener('pointerover', event => {
      const control = event.pointerType === 'mouse' && event.target.closest('[role^=menuitem]');
      if (!control) return;
      control.focus({preventScroll: true});
      expand(control);
    });
    menu.addEventListener('contextmenu', event => event.preventDefault());
    menu.addEventListener('keydown', event => {
      const control = event.target.closest('[role^=menuitem]') || menu.querySelector('[role^=menuitem]');
      const all = siblings(control), i = all.indexOf(control);
      const inner = control.closest('[role=menu]');
      const parent = inner !== menu && inner.previousElementSibling;
      const {key} = event;
      const go = target => {
        event.preventDefault();
        event.stopPropagation();
        target?.focus();
      };
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (key === 'ArrowDown') go(document.activeElement === menu ? all[0] : all[(i + 1) % all.length]);
      else if (key === 'ArrowUp') go(document.activeElement === menu ? all.at(-1) : all.at(i - 1));
      else if (key === 'Home') go(all[0]);
      else if (key === 'End') go(all.at(-1));
      else if (key === 'ArrowRight') { go(control); if (control.hasAttribute('aria-haspopup')) expand(control, true); }
      else if ((key === 'ArrowLeft' || key === 'Escape') && parent) {
        go(parent);
        inner.hidden = true;
        parent.setAttribute('aria-expanded', 'false');
      }
      else if (key === 'Escape' || key === 'Tab') { go(); closeMenu(true); }
      else if (key.length === 1 && key !== ' ') {
        const match = [...all.slice(i + 1), ...all.slice(0, i + 1)].find(item => item.textContent.toLowerCase().startsWith(key.toLowerCase()));
        go(match);
      }
    });
    document.addEventListener('pointerdown', event => { if (!menu.contains(event.target)) closeMenu(); }, {signal, capture: true});
    document.addEventListener('focusin', event => { if (!menu.contains(event.target)) closeMenu(); }, {signal});
    for (const name of ['resize', 'blur', 'pagehide', 'portfolio-language']) window.addEventListener(name, () => closeMenu(), {signal});
    document.addEventListener('scroll', () => closeMenu(), {signal});
    PortfolioLanguage.localLinks(menu);
    menu.tabIndex = -1;
    document.body.append(menu);
    const {width, height} = menu.getBoundingClientRect();
    menu.style.left = Math.max(2, x + width > innerWidth ? x - width : x) + 'px';
    menu.style.top = Math.max(2, y + height > innerHeight ? y - height : y) + 'px';
    menu.focus({preventScroll: true});
    return menu;
  }
  document.addEventListener('contextmenu', event => {
    if (!onDesktop(event)) return;
    event.preventDefault();
    openMenu(event.clientX, event.clientY);
  });

  // Touch: a long press opens the menu, since Safari has no contextmenu event. Swipes
  // and two taps on the clock stand in for a keyboard with arrow keys.
  const directions = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight'];
  const typed = DesktopRules.sequence([...directions, 'b', 'a']);
  const swiped = DesktopRules.sequence([...directions, 'tap', 'tap']);
  const inPrograms = target => target.closest?.('input, textarea, select, [contenteditable], dialog, .extras-window, .rally-window');
  let touch, press;
  const dropPress = () => clearTimeout(press);
  document.addEventListener('touchstart', event => {
    dropPress();
    const [{clientX: x, clientY: y, target}] = event.touches;
    touch = event.touches.length === 1 && !inPrograms(target) ? {x, y} : null;
    if (touch && onDesktop({target, clientX: x})) press = setTimeout(() => {
      touch = null;
      openMenu(x, y);
      // Lifting the finger must not press whatever now lies under it.
      document.addEventListener('touchend', lift => lift.preventDefault(), {once: true, passive: false});
    }, 550);
  }, {passive: true});
  document.addEventListener('touchmove', event => {
    const [{clientX, clientY}] = event.touches;
    if (!touch || Math.hypot(clientX - touch.x, clientY - touch.y) > 10) dropPress();
  }, {passive: true});
  document.addEventListener('touchcancel', dropPress, {passive: true});
  document.addEventListener('touchend', event => {
    dropPress();
    if (!touch || event.touches.length) return;
    const [{clientX, clientY}] = event.changedTouches;
    const dx = clientX - touch.x, dy = clientY - touch.y;
    touch = null;
    let token = event.target.closest?.('.tray') ? 'tap' : 'other';
    if (Math.hypot(dx, dy) > 28) token = Math.abs(dx) > Math.abs(dy)
      ? dx > 0 ? 'ArrowRight' : 'ArrowLeft'
      : dy > 0 ? 'ArrowDown' : 'ArrowUp';
    if (swiped(token)) play('stuck');
  }, {passive: true});

  document.addEventListener('keydown', event => {
    const {target, key} = event;
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (key === 'ContextMenu' || key === 'F10' && event.shiftKey) {
      const icon = rail.contains(target) && target.closest('a, button');
      if (!icon && target !== document.body) return;
      event.preventDefault();
      const {left, bottom} = icon ? icon.getBoundingClientRect() : {left: 24, bottom: 24};
      openMenu(left + 24, bottom - 12);
    } else if (!inPrograms(target) && typed(key.length === 1 ? key.toLowerCase() : key)) play('stuck');
  });

  // Wallpaper and colours
  const own = ['blue', 'stockholm', 'cards', 'listing'];
  const look = {
    get wallpaper() {
      return DesktopRules.wallpaper({
        midnight: root.hasAttribute('data-midnight'),
        choice: own.find(id => id === read('wallpaper')),
        image: root.hasAttribute('data-rally-wallpaper')
      });
    },
    set wallpaper(id) {
      window.PortfolioDiscoveries?.midnight(id === 'midnight');
      if (id !== 'midnight') save('wallpaper', id === 'finish' || id === 'blue' && !look.finish ? null : id);
      paint();
    },
    get finish() { return root.hasAttribute('data-rally-wallpaper'); },
    get midnight() { return window.PortfolioDiscoveries?.progress()[0] >= 5; },
    get scheme() {
      if (root.dataset.theme !== 'dark') return 'standard';
      return read('scheme') === 'phosphor' ? 'phosphor' : 'dark';
    },
    set scheme(id) {
      if ((root.dataset.theme === 'dark') === (id === 'standard')) themeToggle.click();
      save('scheme', id === 'phosphor' ? id : null);
      paint();
    },
    get saver() { return ['stars', 'julia'].find(id => id === read('saver')); },
    set saver(id) { save('saver', id); watch(); }
  };
  function paint() {
    // Leaving dark by any route also leaves the scheme that builds on it.
    if (root.dataset.theme !== 'dark' && read('scheme')) save('scheme', null);
    if (look.scheme === 'phosphor') root.dataset.scheme = 'phosphor';
    else delete root.dataset.scheme;
    const picked = look.wallpaper;
    if (own.includes(picked) && (picked !== 'blue' || look.finish)) root.dataset.wallpaper = picked;
    else delete root.dataset.wallpaper;
  }
  paint();
  new MutationObserver(paint).observe(root, {attributeFilter: ['data-theme', 'data-midnight', 'data-rally-wallpaper']});
  window.addEventListener('storage', () => { paint(); watch(); });
  // The existing toggle, reset button and finish-line button still have the last word.
  themeToggle.addEventListener('click', () => { save('scheme', null); paint(); });
  for (const button of [document.getElementById('rally-wallpaper'), themeToggle.nextElementSibling]) {
    button?.addEventListener('click', () => { save('wallpaper', null); paint(); });
  }

  // Screen saver. Without a choice there is no timer and nothing listens.
  let idle, watching;
  const busy = () => document.hidden || document.fullscreenElement
    || document.querySelector('dialog:modal, dialog[open]:is(.rally-window, .extras-window), .extras-window:not(dialog, [hidden]), .desk-stuck')
    || [...document.querySelectorAll('video, audio')].some(media => !media.paused);
  function watch() {
    clearTimeout(idle);
    watching?.abort();
    if (!look.saver) return;
    watching = new AbortController();
    let last = Date.now();
    const active = () => { last = Date.now(); };
    for (const name of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll', 'visibilitychange']) {
      document.addEventListener(name, active, {signal: watching.signal, passive: true, capture: true});
    }
    window.addEventListener('afterprint', active, {signal: watching.signal});
    (function check() {
      const wait = DesktopRules.idle({saver: look.saver, quiet: Date.now() - last, busy: busy()});
      if (!wait) runSaver(look.saver, true);
      idle = setTimeout(check, wait || 120000);
    })();
  }
  function runSaver(kind, unattended) {
    const focused = document.activeElement;
    if (kind === 'stars') window.dispatchEvent(new Event('portfolio-starfield'));
    else PortfolioPrograms.open('julia', focused === document.body ? null : focused, 'saver');
    if (!unattended) return;
    // Whoever comes back should not have to look for a close button.
    const life = new AbortController();
    let from;
    const wake = event => {
      if (event.type === 'pointermove') {
        from ??= event;
        if (Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) < 8) return;
      }
      life.abort();
      if (event.type === 'keydown') { event.preventDefault(); event.stopPropagation(); }
      if (kind === 'stars') document.querySelector('.starfield')?.close();
      else document.querySelector('#program-julia:not([hidden]) [data-program-close]')?.click();
    };
    for (const name of ['pointermove', 'pointerdown', 'keydown', 'wheel']) window.addEventListener(name, wake, {signal: life.signal, capture: true, passive: false});
  }
  watch();

  // Shut down
  const off = document.createElement('button');
  off.type = 'button';
  off.className = 'desk-off';
  off.setAttribute('aria-haspopup', 'dialog');
  off.innerHTML = '<svg aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#222" d="M1 1h14v11H1zM5 13h6v2H5z"/><path fill="#7a7f88" d="M2 2h12v9H2z"/><path fill="#10141c" d="M3 3h10v7H3z"/><path fill="#ff9a2e" d="M5 5h6v1H5zm1 2h4v1H6z"/></svg><span></span>';
  text(off.lastChild, 'Avsluta…', 'Shut down…');
  start.querySelector('.start-links').append(document.createElement('hr'), off);
  function shutdown() {
    if (!start.hidden) document.getElementById('startButton').click();
    play('power');
  }
  off.addEventListener('click', shutdown);
  window.addEventListener('portfolio-shutdown', shutdown);

  // The finale waits for games and dialogs, and for the next page if the visitor leaves first.
  const complete = () => {
    const [n, all] = window.PortfolioDiscoveries?.progress() || [0, 1];
    return n === all;
  };
  function finale() {
    if (!complete()) return;
    PortfolioPrograms.command('finale', () => play('finale'));
    if (read('finale')) return;
    const occupied = 'dialog:modal, dialog.rally-window[open]';
    if (document.querySelector(occupied)) {
      document.addEventListener('close', () => setTimeout(finale), {once: true, capture: true});
      return;
    }
    save('finale', '1');
    play('finale');
  }
  window.addEventListener('portfolio-complete', () => setTimeout(finale, 900));
  setTimeout(finale, 900);

  PortfolioPrograms.command('konami', () => play('stuck'));
  for (const name of ['shutdown', 'avsluta']) PortfolioPrograms.command(name, shutdown);
  for (const name of ['display', 'desk.cpl', 'bildskärm']) PortfolioPrograms.command(name, () => play('display'));

  window.DesktopPlay = {
    define: (name, open) => parts.set(name, open),
    look, runSaver, refresh, icons,
    // A modal that cleans up after itself. Titles and bodies are authored markup only.
    dialog(className, [sv, en], body) {
      const dialog = document.createElement('dialog');
      dialog.className = 'window desk-dialog ' + className;
      dialog.setAttribute('aria-labelledby', 'desk-title');
      dialog.innerHTML = `<header class="titlebar"><h2 id="desk-title"></h2><button type="button" class="title-button" data-close aria-label="Stäng" data-en-aria-label="Close">×</button></header>${body}`;
      text(dialog.querySelector('h2'), sv, en);
      PortfolioLanguage.render(dialog);
      dialog.addEventListener('click', event => { if (event.target.closest('[data-close]')) dialog.close(); });
      dialog.addEventListener('close', () => dialog.remove());
      document.body.append(dialog);
      dialog.showModal();
      return dialog;
    }
  };
})();
