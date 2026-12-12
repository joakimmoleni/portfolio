/* Ordinary fragment links work without JavaScript. Enhance them into program panes. */
(() => {
  'use strict';

  const copy = document.querySelector?.('[data-copy-email]');
  if (copy && navigator.clipboard?.writeText) {
    copy.hidden = false;
    const message = document.querySelector('.copy-feedback');
    const address = document.querySelector('.contact-email').textContent;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(address);
        PortfolioLanguage.text(message, 'Adressen är kopierad.', 'Address copied.');
      } catch {
        PortfolioLanguage.text(message, 'Kopiera manuellt · ' + address, 'Copy manually · ' + address);
      }
    });
  }

  for (const program of document.querySelectorAll('[data-world-switcher]')) {
    const navigation = program.querySelector('[data-world-nav]');
    const panels = [...program.querySelectorAll('[data-world-panel]')];
    const links = [...navigation.querySelectorAll('a[href^="#"]')];
    if (!panels.length || !links.length) continue;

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
      if (moveFocus) {
        const heading = panel.querySelector('h2');
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }

    // Provide the next chapter or case where reading ends, including on touch screens.
    if (program.matches?.('.book,.projects-grid')) {
      const book = program.matches('.book');
      panels.forEach((panel, i) => {
        const nav = document.createElement('nav');
        nav.className = 'page-turn';
        nav.setAttribute('aria-label', book ? 'Kapitel' : 'Projekt');
        nav.dataset.enAriaLabel = book ? 'Chapters' : 'Projects';
        for (const step of [-1, 1]) {
          const destination = panels[i + step];
          if (!destination) continue;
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
