'use strict';

(() => {
  const startButton = document.getElementById('startButton');
  const startPanel = document.getElementById('startPanel');
  const aboutDialog = document.getElementById('aboutDialog');
  const themeToggle = document.getElementById('themeToggle');
  const programs = startPanel?.querySelector('.start-extras');
  const programsSummary = programs?.querySelector('summary');
  let aboutTrigger = startButton;

  function closeStart(restoreFocus = false) {
    if (!startPanel || !startButton) return;
    startPanel.hidden = true;
    if (programs) programs.open = false;
    startButton.setAttribute('aria-expanded', 'false');
    if (restoreFocus) startButton.focus();
  }
  startButton?.addEventListener('click', () => {
    const opening = startPanel.hidden;
    startPanel.hidden = !opening;
    startButton.setAttribute('aria-expanded', String(opening));
    if (opening) startPanel.querySelector('a')?.focus();
    else if (programs) programs.open = false;
  });
  startPanel?.addEventListener('click', event => {
    if (event.target.closest('a')) closeStart();
  });
  document.addEventListener('click', event => {
    if (!startPanel?.contains(event.target) && !startButton?.contains(event.target)) closeStart();
  });
  document.addEventListener('focusin', event => {
    if (startPanel && !startPanel.hidden && !startPanel.contains(event.target) && event.target !== startButton) closeStart();
  });
  document.addEventListener('keydown', event => {
    if (!event.defaultPrevented && event.key === 'Escape' && startPanel && !startPanel.hidden) {
      event.preventDefault();
      closeStart(true);
    }
  });
  programs?.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight' && event.target === programsSummary) {
      event.preventDefault();
      programs.open = true;
      programs.querySelector('a[href], button:not([hidden]):not(:disabled)')?.focus();
    } else if (programs.open && (event.key === 'ArrowLeft' || event.key === 'Escape')) {
      event.preventDefault();
      programs.open = false;
      programsSummary.focus();
    }
  });
  if (aboutDialog) {
    const showAbout = () => {
      aboutDialog.hidden = false;
      if (!aboutDialog.open) aboutDialog.show();
      aboutDialog.querySelector('[data-close]')?.focus();
      window.DesktopWindows.opened(aboutDialog);
    };
    window.DesktopWindows.register(aboutDialog, {
      title: 'Om den här datorn', englishTitle: 'About this computer', icon: './favicon.svg', remember: true, restore: showAbout
    });
    aboutDialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); aboutDialog.close(); }
    });
    for (const button of document.querySelectorAll('[data-about]')) {
      button.hidden = false;
      button.addEventListener('click', () => {
        aboutTrigger = startPanel?.contains(button) ? startButton : button;
        closeStart();
        showAbout();
      });
    }
    aboutDialog.querySelector('[data-close]')?.addEventListener('click', () => aboutDialog.close());
    aboutDialog.addEventListener('close', () => {
      if (!document.activeElement?.closest('.extras-window')) aboutTrigger?.focus();
    });
  }

  function applyTheme(theme) {
    const dark = theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    themeToggle?.setAttribute('aria-pressed', String(dark));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#182b41' : '#3a6ea5';
  }
  applyTheme(document.documentElement.dataset.theme);
  const wallpaperKey = 'moleni-desktop-wallpaper-v1';
  if (startPanel && themeToggle) {
    const reset = document.createElement('button');
    reset.type = 'button';
    PortfolioLanguage.text(reset, 'Återställ skrivbordsbakgrund', 'Restore desktop wallpaper');
    themeToggle.after(reset);
    function applyWallpaper(image) {
      const root = document.documentElement;
      const valid = typeof image === 'string' && image.length < 250000 && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(image);
      reset.hidden = !valid;
      root.toggleAttribute('data-rally-wallpaper', valid);
      if (valid) root.style.setProperty('--rally-wallpaper', 'url("' + image + '")');
      else root.style.removeProperty('--rally-wallpaper');
    }
    function restoreWallpaper() {
      try { applyWallpaper(localStorage.getItem(wallpaperKey)); }
      catch { applyWallpaper(null); }
    }
    restoreWallpaper();
    window.addEventListener('pageshow', event => { if (event.persisted) restoreWallpaper(); });
    window.addEventListener('storage', event => {
      if (event.storageArea === localStorage && (event.key === wallpaperKey || event.key === null)) restoreWallpaper();
    });
    reset.addEventListener('click', () => {
      applyWallpaper(null);
      try { localStorage.removeItem(wallpaperKey); } catch { /* The current page still resets. */ }
      closeStart(true);
    });
    document.getElementById('rally-wallpaper')?.addEventListener('click', () => {
      const image = document.getElementById('rally-screen').toDataURL('image/png');
      applyWallpaper(image);
      try { localStorage.setItem(wallpaperKey, image); } catch { /* Use it on this page. */ }
      document.getElementById('rally-window').close();
    });
  }
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    try { applyTheme(localStorage.getItem('theme')); } catch (error) { /* Keep the current theme when storage is unavailable. */ }
  });
  window.addEventListener('storage', event => {
    if (event.storageArea !== localStorage || (event.key !== 'theme' && event.key !== null)) return;
    applyTheme(event.newValue);
  });
  themeToggle?.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
    try { localStorage.setItem('theme', theme); } catch (error) { /* The preference is optional. */ }
  });

  function makeCalendar(tray) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tray';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'desktop-calendar');
    button.append(...tray.childNodes);
    const panel = document.createElement('section');
    panel.className = 'window calendar';
    panel.id = 'desktop-calendar';
    panel.hidden = true;
    panel.setAttribute('aria-labelledby', 'calendar-month');
    panel.innerHTML = `
      <div class="titlebar">
        <button type="button" class="title-button" aria-label="Föregående månad" data-en-aria-label="Previous month"></button>
        <h2 id="calendar-month" aria-live="polite"></h2>
        <button type="button" class="title-button" aria-label="Nästa månad" data-en-aria-label="Next month"></button>
      </div>
      <table><thead><tr></tr></thead><tbody></tbody></table>
      <button class="system-button" type="button"></button>`;
    tray.replaceWith(button, panel);
    PortfolioLanguage.render(panel);
    const [prev, next, today] = panel.querySelectorAll('button');
    const month = panel.querySelector('h2');
    const head = panel.querySelector('tr');
    const days = panel.querySelector('tbody');
    const stockholm = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' });
    let offset = 0;
    function draw() {
      const now = new Date();
      const [year, index, day] = stockholm.format(now).split('-').map(Number);
      const locale = PortfolioLanguage.choose('sv-SE', 'en-GB');
      const date = now.toLocaleDateString(locale, { timeZone: 'Europe/Stockholm', dateStyle: 'full' });
      button.title = 'Stockholm · ' + date;
      button.setAttribute('aria-label', PortfolioLanguage.choose('Kalender', 'Calendar') + ' · Stockholm · ' + clock.textContent);
      if (panel.hidden) return;
      const first = new Date(year, index - 1 + offset, 1);
      month.textContent = first.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
      today.textContent = PortfolioLanguage.choose('I dag', 'Today') + ' · ' + date;
      head.replaceChildren();
      for (const name of PortfolioLanguage.choose('Må Ti On To Fr Lö Sö', 'Mo Tu We Th Fr Sa Su').split(' ')) {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = name;
        head.append(th);
      }
      days.replaceChildren();
      const start = (first.getDay() + 6) % 7;
      const last = new Date(year, index + offset, 0).getDate();
      for (let i = 1 - start; i <= last; i += 7) {
        const row = days.insertRow();
        for (let n = i; n < i + 7; n++) {
          const cell = row.insertCell();
          if (n >= 1 && n <= last) cell.textContent = n;
          if (!offset && n === day) cell.setAttribute('aria-current', 'date');
        }
      }
    }
    function close() {
      panel.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
    button.addEventListener('click', () => {
      if (!panel.hidden) return close();
      offset = 0;
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      draw();
    });
    prev.addEventListener('click', () => { offset--; draw(); });
    next.addEventListener('click', () => { offset++; draw(); });
    today.addEventListener('click', () => { offset = 0; draw(); });
    for (const name of ['click', 'focusin']) document.addEventListener(name, event => {
      if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) close();
    });
    document.addEventListener('keydown', event => {
      if (panel.hidden || event.key !== 'Escape') return;
      event.preventDefault();
      close();
      button.focus();
    });
    window.addEventListener('portfolio-language', draw);
    window.addEventListener('pagehide', close);
    return draw;
  }
  const clock = document.getElementById('clock');
  if (clock) {
    const formatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
    const tray = document.querySelector('.tray');
    const refreshCalendar = tray && makeCalendar(tray);
    let clockTimer;
    function updateClock() {
      clearTimeout(clockTimer);
      const now = new Date();
      clock.textContent = formatter.format(now);
      clock.dateTime = now.toISOString();
      refreshCalendar?.();
      clockTimer = setTimeout(updateClock, 60000 - (Date.now() % 60000));
    }
    updateClock();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) updateClock(); });
    window.addEventListener('pageshow', updateClock);
    window.addEventListener('pagehide', () => clearTimeout(clockTimer));
  }
  const copyright = document.getElementById('copyrightYear');
  if (copyright) copyright.textContent = new Date().getFullYear();
  document.querySelector('.taskbar')?.removeAttribute('hidden');
})();
