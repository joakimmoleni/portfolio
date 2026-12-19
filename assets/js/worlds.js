/* Ordinary fragment links work without JavaScript. Enhance them into program panes. */
(() => {
  'use strict';

  const copy = document.querySelector?.('[data-copy-email]');
  if (copy && navigator.clipboard?.writeText) {
    copy.hidden = false;
    const message = document.querySelector('.copy-feedback');
    const address = document.querySelector('.contact-email').href.slice('mailto:'.length);
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(address);
        PortfolioLanguage.text(message, 'Adressen är kopierad.', 'Address copied.');
      } catch {
        PortfolioLanguage.text(message, 'Kopiera manuellt · ' + address, 'Copy manually · ' + address);
      }
    });
  }

  const wallpaper = document.querySelector?.('[data-wallpaper]');
  if (wallpaper) {
    const themes = [
      ['sunset', 'Solnedgång', 'Sunset'],
      ['midnight', 'Midnatt', 'Midnight'],
      ['daylight', 'Dagsljus', 'Daylight']
    ];
    let current = 0;
    wallpaper.hidden = false;
    wallpaper.addEventListener('click', () => {
      current = (current + 1) % themes.length;
      const [id, sv, en] = themes[current];
      wallpaper.closest('.contact-stage').dataset.sky = id;
      PortfolioLanguage.text(wallpaper.querySelector('[role=status]'), sv, en);
    });
  }

  const floppy = document.querySelector?.('[data-floppy]');
  if (floppy) {
    const hint = document.querySelector('[data-mount-hint]');
    function showHint() {
      floppy.setAttribute('aria-disabled', 'true');
      PortfolioLanguage.text(floppy.querySelector('span'), 'Disketten är din.', 'You’ve got the floppy.');
      hint.hidden = false;
    }
    try {
      if (localStorage.getItem('moleni-found-floppy') === '1') showHint();
    } catch { /* The disk also works just for this visit. */ }
    if (hint.hidden) floppy.addEventListener('click', () => {
      showHint();
      window.dispatchEvent(new Event('portfolio-floppy'));
      hint.querySelector('a').focus();
    }, { once: true });
  }

  for (const program of document.querySelectorAll('[data-world-switcher]')) {
    const navigation = program.querySelector('[data-world-nav]');
    const panels = [...program.querySelectorAll('[data-world-panel]')];
    const links = [...navigation.querySelectorAll('a[href^="#"]')];
    if (!panels.length || !links.length) continue;

    const ribbon = program.matches?.('.book') && program.querySelector('.book-ribbon');
    if (ribbon) {
      ribbon.hidden = false;
      ribbon.addEventListener('click', event => activate(event, true));
    }

    const panelForHash = () => panels.find(panel => `#${panel.id}` === location.hash);
    const panelForHistory = () => panels.find(panel => panel.id === history.state?.worldPanel);

    function rememberPanel(panel) {
      history.replaceState({ ...history.state, worldPanel: panel.id }, '');
    }

    function showPanel(panel) {
      const moveFocus = panels.some(candidate => candidate !== panel && candidate.contains(document.activeElement));
      for (const candidate of panels) candidate.hidden = candidate !== panel;
      for (const link of links) {
        if (link.hash === `#${panel.id}`) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
      if (ribbon) {
        const art = program.querySelectorAll('[data-art]');
        const loosePage = ribbon.hash === '#' + panel.id;
        for (const drawing of art) drawing.toggleAttribute('hidden', drawing.dataset.art !== (loosePage ? 'nyfikenheten' : panel.id));
      }
      if (moveFocus) {
        const heading = panel.querySelector('h2');
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }

    // Provide the next chapter or case where reading ends, including on touch screens.
    if (program.matches?.('.book,.projects-grid')) {
      const book = program.matches('.book');
      const turnPanels = panels.filter(panel => !panel.hasAttribute('data-world-standalone'));
      turnPanels.forEach((panel, i) => {
        const nav = document.createElement('nav');
        nav.className = 'page-turn';
        nav.setAttribute('aria-label', book ? 'Kapitel' : 'Projekt');
        nav.dataset.enAriaLabel = book ? 'Chapters' : 'Projects';
        for (const step of [-1, 1]) {
          const destination = turnPanels[i + step];
          // The loose page has a way back but isn't in the table of contents.
          if (!destination || ribbon?.hash === '#' + destination.id) continue;
          const link = document.createElement('a');
          link.href = '#' + destination.id;
          link.rel = step < 0 ? 'prev' : 'next';
          const heading = destination.querySelector('h2');
          const arrow = title => step < 0 ? '← ' + title : title + ' →';
          PortfolioLanguage.text(link, arrow(heading.dataset.sv || heading.textContent), arrow(heading.dataset.en || heading.textContent));
          link.addEventListener('click', event => activate(event, true));
          nav.append(link);
        }
        PortfolioLanguage.render(nav);
        panel.append(nav);
      });
    }

    const initialPanel = panelForHash() || panelForHistory() || panels[0];
    showPanel(initialPanel);
    rememberPanel(initialPanel);
    program.setAttribute('data-world-enhanced', '');

    navigation.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const index = links.indexOf(event.target.closest('a'));
      if (index < 0) return;
      const key = event.key;
      const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 :
        key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      links[(index + step + links.length) % links.length].focus();
    });
    navigation.addEventListener('click', event => activate(event, false));
    function activate(event, turn) {
      const link = event.target.closest('a[href^="#"]');
      if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const panel = panels.find(candidate => link.hash === `#${candidate.id}`);
      if (!panel) return;
      event.preventDefault();
      showPanel(panel);
      if (location.hash !== link.hash) history.pushState({ ...history.state, worldPanel: panel.id }, '', link.hash);
      const heading = panel.querySelector('h2');
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
      const headingBounds = heading.getBoundingClientRect();
      if (turn || headingBounds.top < 0 || headingBounds.bottom > innerHeight - 100) panel.scrollIntoView({ block: 'start' });
    }

    function syncToLocation() {
      // Native links such as the taskbar's #main also need to retain their pane.
      const panel = panelForHash() || panelForHistory() || panels.find(candidate => !candidate.hidden) || panels[0];
      showPanel(panel);
      rememberPanel(panel);
    }

    window.addEventListener('hashchange', syncToLocation);
    window.addEventListener('popstate', syncToLocation);
  }
})();
