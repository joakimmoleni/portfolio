/* The same running window has one entry on the taskbar and one in Start. */
(() => {
  'use strict';
  const bar = document.querySelector('.taskbar');
  const start = document.getElementById('startPanel');
  if (!bar || !start) return;
  const tasks = document.createElement('div');
  tasks.className = 'running-tasks';
  tasks.hidden = true;
  bar.querySelector('.task-button').after(tasks);
  const group = document.createElement('section');
  group.className = 'running-menu';
  group.hidden = true;
  const heading = document.createElement('h2');
  PortfolioLanguage.text(heading, 'Öppna fönster', 'Open windows');
  group.append(heading);
  start.querySelector('.start-links').prepend(group);
  const entries = new Map();
  const main = document.querySelector('.main-window') || document.querySelector('main');
  const mainTask = bar.querySelector('a.task-button');
  let active = main;

  function sync() {
    let any = false;
    for (const [panel, entry] of entries) {
      any ||= entry.open;
      entry.task.hidden = entry.menu.hidden = !entry.open;
      entry.task.setAttribute('aria-pressed', String(entry.open && active === panel && !panel.hidden));
      const title = PortfolioLanguage.choose(entry.title, entry.englishTitle);
      entry.task.title = title;
      entry.task.setAttribute('aria-label', title);
      const verb = panel.hidden ? PortfolioLanguage.choose('Återställ', 'Restore') : PortfolioLanguage.choose('Visa', 'Show');
      entry.menu.title = verb + ' ' + title;
    }
    tasks.hidden = group.hidden = !any;
    bar.toggleAttribute('data-running', any);
    mainTask.dataset.inactive = String(main.hidden || active !== main);
  }
  window.addEventListener('portfolio-language', sync);
  function select(panel) {
    if (!panel || (panel !== main && !entries.has(panel))) return;
    if (active !== panel) active?.dispatchEvent(new Event('desktop-deactivate'));
    active = panel;
    for (const other of [main, ...entries.keys()]) other.dataset.inactive = String(other !== panel);
    sync();
  }
  function opened(panel) {
    const entry = entries.get(panel);
    if (!entry) return;
    entry.open = true;
    panel.hidden = false;
    select(panel);
  }
  function closed(panel) {
    const entry = entries.get(panel);
    if (!entry) return;
    entry.open = false;
    if (active === panel) select(main);
    else sync();
  }
  // Reuse the native title bars. Small screens keep the original centred layout.
  function allowMoving(panel) {
    if (!window.ResizeObserver) return;
    const movable = matchMedia('(min-width: 760px) and (pointer: fine)');
    const handle = panel.querySelector('.titlebar');
    if (!handle) return;
    let drag;
    function position(x, y) {
      const maxX = document.documentElement.clientWidth - panel.offsetWidth;
      const maxY = bar.getBoundingClientRect().top - panel.offsetHeight;
      panel.style.setProperty('--window-x', Math.max(0, Math.min(x, maxX)) + 'px');
      panel.style.setProperty('--window-y', Math.max(0, Math.min(y, maxY)) + 'px');
      panel.dataset.moved = '';
    }
    handle.addEventListener('pointerdown', event => {
      if (!movable.matches || event.button !== 0 || !event.isPrimary || event.target.closest('button,a,input')) return;
      const rect = panel.getBoundingClientRect();
      drag = { x: event.clientX - rect.x, y: event.clientY - rect.y, id: event.pointerId };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', event => {
      if (drag?.id === event.pointerId) position(event.clientX - drag.x, event.clientY - drag.y);
    });
    handle.addEventListener('lostpointercapture', () => { drag = null; });
    handle.addEventListener('dblclick', event => {
      if (!event.target.closest('button,a')) delete panel.dataset.moved;
    });
    const fit = () => {
      if (movable.matches && panel.hasAttribute('data-moved') && panel.offsetWidth) position(panel.offsetLeft, panel.offsetTop);
    };
    new ResizeObserver(fit).observe(panel);
    window.addEventListener('resize', fit);
  }
  function register(panel, { title, englishTitle = title, icon, restore, minimize, remember = false }) {
    function button() {
      const control = document.createElement('button');
      control.type = 'button';
      control.setAttribute('aria-controls', panel.id);
      control.title = title;
      const image = document.createElement('img');
      image.src = icon;
      image.alt = '';
      const label = document.createElement('span');
      PortfolioLanguage.text(label, title, englishTitle);
      control.append(image, label);
      return control;
    }
    allowMoving(panel);
    const task = button(), menu = button();
    task.className = 'task-button';
    task.setAttribute('aria-label', title);
    tasks.append(task);
    group.append(menu);
    function hide() {
      panel.hidden = true;
      if (minimize) minimize();
      select(main);
      task.focus({preventScroll: true});
    }
    function show() {
      const disclosure = start.querySelector('.start-extras');
      if (disclosure) disclosure.open = false;
      start.hidden = true;
      document.getElementById('startButton').setAttribute('aria-expanded','false');
      panel.hidden = false;
      restore();
      opened(panel);
    }
    task.addEventListener('click', () => active === panel && !panel.hidden ? hide() : show());
    menu.addEventListener('click', show);
    panel.querySelector('[data-window-minimize], [data-mirc-minimize]')?.addEventListener('click', hide);
    if (panel instanceof HTMLDialogElement) panel.addEventListener('close', () => { if (!panel.open) closed(panel); });
    entries.set(panel, { task, menu, title, englishTitle, open: false, hide, remember });
    sync();
  }
  function selectTarget(event) {
    const panel = event.target.closest?.('.main-window, .extras-window, .about-dialog, .rally-window, main');
    if (panel && !panel.hidden) select(panel.closest('.main-window') || panel);
  }
  document.addEventListener('focusin', selectTarget);
  document.addEventListener('pointerdown', selectTarget);
  document.addEventListener('focusin', event => {
    if (bar.contains(event.target) || start.contains(event.target)) active?.dispatchEvent(new Event('desktop-deactivate'));
  });
  // Keep the main program in the document so links, print and history still work.
  const desktop = document.querySelector('.desktop');
  if (desktop) {
    const titlebar = main.querySelector('.titlebar');
    const help = titlebar.querySelector('[data-about]');
    if (!help.closest('.window-actions')) {
      const actions = document.createElement('div');
      actions.className = 'window-actions';
      titlebar.append(actions);
      actions.append(help);
    }
    const minimize = document.createElement('button');
    const maximize = document.createElement('button');
    for (const button of [minimize, maximize]) {
      button.className = 'title-button';
      button.type = 'button';
    }
    minimize.dataset.mainMinimize = '';
    maximize.dataset.mainMaximize = '';
    help.after(minimize, maximize);
    function labels() {
      const enlarged = desktop.hasAttribute('data-maximized');
      minimize.title = PortfolioLanguage.choose('Minimera', 'Minimise');
      maximize.title = enlarged ? PortfolioLanguage.choose('Återställ', 'Restore') : PortfolioLanguage.choose('Maximera', 'Maximise');
      for (const button of [minimize, maximize]) button.setAttribute('aria-label', button.title);
    }
    labels();
    window.addEventListener('portfolio-language', labels);
    const toggleSize = () => {
      desktop.toggleAttribute('data-maximized');
      labels();
    };
    maximize.addEventListener('click', toggleSize);
    titlebar.addEventListener('dblclick', event => {
      if (!event.target.closest('button,a')) toggleSize();
    });
    let scroll = 0;
    minimize.addEventListener('click', () => {
      scroll = window.scrollY;
      main.hidden = true;
      desktop.dataset.minimized = '';
      mainTask.focus({preventScroll:true});
      sync();
    });
    function restoreMain() {
      main.hidden = false;
      delete desktop.dataset.minimized;
      window.scrollTo(0, scroll);
      select(main);
      const content = document.querySelector('main');
      content.tabIndex = -1;
      content.focus({preventScroll:true});
    }
    // Preserve the current chapter, case or CV panel on restore.
    document.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest('a[href^="#"]');
      if (!link || !main.contains(document.getElementById(link.hash.slice(1)))) return;
      if (link !== mainTask && !main.hidden) return;
      for (const [panel, entry] of entries) if (entry.open && !panel.hidden) entry.hide();
      if (main.hidden) {
        event.preventDefault();
        restoreMain();
      } else {
        select(main);
        document.querySelector('main')?.focus({preventScroll:true});
      }
    });
    window.addEventListener('hashchange', () => {
      if (main.hidden && main.contains(document.getElementById(location.hash.slice(1)))) restoreMain();
    });
  }

  // Restore non-modal tools without stealing focus or opening the touch keyboard.
  // Games have their own lifecycle and only exist on the home page.
  function snapshot() {
    const windows = {};
    for (const [panel, entry] of entries) {
      if (!entry.remember || !entry.open || (panel instanceof HTMLDialogElement && !panel.open)) continue;
      const state = { hidden: !!panel.hidden, active: panel === active };
      windows[panel.id] = state;
      if (panel.dataset.moved !== undefined) {
        state.x = parseFloat(panel.style.getPropertyValue('--window-x'));
        state.y = parseFloat(panel.style.getPropertyValue('--window-y'));
      }
    }
    return windows;
  }
  function restoreWindows(windows) {
    let front = main;
    for (const [panel, entry] of entries) {
      if (!entry.remember) continue;
      const state = windows[panel.id];
      entry.open = typeof state?.hidden === 'boolean';
      panel.hidden = true;
      if (panel instanceof HTMLDialogElement) {
        if (entry.open && !panel.open) panel.show();
        if (!entry.open && panel.open) panel.close();
      }
      delete panel.dataset.moved;
      if (!entry.open) continue;
      if (Number.isFinite(state.x) && Number.isFinite(state.y)) {
        panel.style.setProperty('--window-x', state.x + 'px');
        panel.style.setProperty('--window-y', state.y + 'px');
        panel.dataset.moved = '';
      }
      panel.hidden = state.hidden;
      if (!panel.hidden && state.active) front = panel;
    }
    select(front);
  }

  const menu = start.querySelector('[data-extras-menu]');
  const shortcuts = document.querySelector('.desktop-shortcuts');
  for (const [key, title, icon, width] of [['rally','Spökvarvet','rally',36], ['space','Periapsis','periapsis',40]]) {
    const opener = document.getElementById(key + '-open');
    const panel = document.getElementById(key + '-window');
    const startButton = document.getElementById('startButton');
    let returnTo = opener;
    function launcher(onDesktop) {
      const control = document.createElement(opener ? 'button' : 'a');
      const image = document.createElement('img');
      image.src = './assets/images/' + icon + '-icon.svg';
      image.alt = '';
      image.width = onDesktop ? width : 24;
      image.height = onDesktop ? 32 : 24;
      const label = document.createElement('span');
      label.textContent = title;
      control.append(image, label);
      if (onDesktop) control.dataset.shortcut = key;
      if (!opener) {
        control.href = './index.html?spel=' + key;
        return control;
      }
      control.type = 'button';
      control.hidden = true;
      control.setAttribute('aria-haspopup', 'dialog');
      control.setAttribute('aria-controls', panel.id);
      control.addEventListener('click', () => {
        if (!onDesktop) {
          start.hidden = true;
          start.querySelector('.start-extras').open = false;
          startButton.setAttribute('aria-expanded', 'false');
        }
        opener.click();
        returnTo = onDesktop ? control : startButton;
      });
      return control;
    }
    const shortcut = launcher(true);
    const menuItem = launcher(false);
    shortcuts?.append(shortcut);
    menu?.append(menuItem);
    if (!opener) continue;
    opener.addEventListener('click', () => { returnTo = opener; });
    panel.addEventListener('close', () => {
      if (panel.open) return;
      const url = new URL(location.href);
      if (url.searchParams.get('spel') === key) {
        url.searchParams.delete('spel');
        history.replaceState(history.state, '', url);
      }
      const target = returnTo.getClientRects().length ? returnTo : opener;
      target.focus({preventScroll:true});
    });
    window.addEventListener('DOMContentLoaded', () => {
      shortcut.hidden = menuItem.hidden = opener.hidden;
      if (!opener.hidden && new URLSearchParams(location.search).get('spel') === key) opener.click();
    });
  }
  window.DesktopWindows = {register, opened, closed, snapshot, restoreWindows};
})();
