'use strict';

// The page is complete without this file. It keeps the time axis current, remembers
// the colour scheme and leaves a door ajar.
(() => {
  const root = document.documentElement;

  const career = document.querySelector('.career');
  const today = new Date();
  const now = today.getFullYear() * 12 + today.getMonth() + 1 - Number(career.dataset.first);
  for (const node of [career, document.querySelector('.axis')]) node.style.setProperty('--now', now);

  const theme = document.querySelector('.theme');
  const system = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : system.matches;
  function showTheme() {
    theme.setAttribute('aria-pressed', String(isDark()));
    document.querySelector('meta[name="theme-color"]').content = isDark() ? '#1d3b66' : '#3a6ea5';
  }
  theme.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* Optional preference. */ }
    showTheme();
  });
  system.addEventListener('change', showTheme);
  window.addEventListener('storage', event => {
    if (event.key !== 'theme') return;
    if (event.newValue) root.dataset.theme = event.newValue; else delete root.dataset.theme;
    showTheme();
  });
  theme.hidden = false;
  showTheme();

  // Paper has nothing to click.
  let folded = [];
  addEventListener('beforeprint', () => {
    folded = [...document.querySelectorAll('details:not([open])')];
    for (const item of folded) item.open = true;
  });
  addEventListener('afterprint', () => { for (const item of folded) item.open = false; });

  const leave = () => document.querySelector('.desktop-link').click();
  const stop = document.querySelector('.stop');
  let taps = 0;
  stop.addEventListener('click', () => {
    stop.dataset.taps = ++taps;
    if (taps === 3) { taps = 0; leave(); }
  });
  let typed = '';
  addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.key.length !== 1) return;
    typed = (typed + event.key).slice(-4);
    if (event.key === '~' || typed === '2000') { typed = ''; leave(); }
  });
})();
