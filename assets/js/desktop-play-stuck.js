// A window that has stopped redrawing what it leaves behind.
(() => {
  'use strict';
  const {text, render} = PortfolioLanguage;
  let open;

  // Copy the window as it looks right now, in whatever language and colours it has.
  function portrait(panel, scale) {
    const {left, top, width, height} = panel.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    const value = name => getComputedStyle(panel).getPropertyValue(name).trim();
    const surface = value('--surface'), light = value('--highlight'), shade = value('--shadow'), edge = value('--edge');
    function raised(x, y, w, h) {
      for (const [colour, inset] of [[[light, edge], 0], [[surface, shade], 1]]) {
        ctx.fillStyle = colour[1];
        ctx.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
        ctx.fillStyle = colour[0];
        ctx.fillRect(x + inset, y + inset, w - inset * 2 - 1, h - inset * 2 - 1);
      }
      ctx.fillStyle = surface;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    }
    const box = node => {
      const r = node.getBoundingClientRect();
      return [r.left - left, r.top - top, r.width, r.height];
    };
    raised(0, 0, width, height);
    const bar = box(panel.querySelector('.titlebar'));
    const blue = ctx.createLinearGradient(bar[0], 0, bar[0] + bar[2], 0);
    blue.addColorStop(.12, value('--title'));
    blue.addColorStop(1, value('--title-end'));
    ctx.fillStyle = blue;
    ctx.fillRect(...bar);
    for (const button of panel.querySelectorAll('button')) raised(...box(button));
    const icon = panel.querySelector('img');
    if (icon.complete && icon.naturalWidth) ctx.drawImage(icon, ...box(icon));
    ctx.textBaseline = 'middle';
    const walk = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walk.nextNode()) {
      const node = walk.currentNode, style = getComputedStyle(node.parentElement);
      ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      ctx.fillStyle = style.color;
      // Draw word by word so that the lines break where the browser broke them.
      for (const word of node.data.matchAll(/\S+/g)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const r = range.getBoundingClientRect();
        ctx.fillText(word[0], r.left - left, r.top - top + r.height / 2);
      }
    }
    return canvas;
  }

  DesktopPlay.define('stuck', () => {
    if (open) return open.focus();
    PortfolioPrograms.found('konami');
    const before = document.activeElement;
    const life = new AbortController();
    const {signal} = life;
    const trail = document.createElement('canvas');
    trail.className = 'desk-trail';
    trail.setAttribute('aria-hidden', 'true');
    const panel = document.createElement('section');
    panel.className = 'window desk-dialog desk-stuck';
    panel.tabIndex = -1;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'stuck-title');
    panel.setAttribute('aria-describedby', 'stuck-text');
    panel.innerHTML = `<header class="titlebar"><h2 id="stuck-title" data-en="Joakim Moléni (Not responding)">Joakim Moléni (Svarar inte)</h2>
        <button type="button" class="title-button" data-end aria-label="Stäng" data-en-aria-label="Close">×</button></header>
      <div class="desk-stuck-body"><img src="./favicon.svg" width="40" height="40" alt="">
        <p id="stuck-text"></p></div>
      <div class="desk-actions"><button type="button" class="system-button" data-end data-en="End now">Avsluta nu</button>
        <button type="button" class="system-button" data-wait data-en="Wait">Vänta</button></div>`;
    text(panel.querySelector('p'), 'Han är nog bara försjunken i något. Du kan vänta, eller flytta fönstret så länge. Pilarna går också bra.',
      'Probably just absorbed in something. You can wait, or move the window around in the meantime. The arrow keys work too.');
    render(panel);
    document.body.append(trail, panel);
    const ctx = trail.getContext('2d');
    const scale = Math.min(devicePixelRatio || 1, 2);
    let x, y, stamp;
    function place(nextX, nextY) {
      const {offsetWidth: w} = panel;
      // It may hang over the edges, but never so far that it cannot be fetched back.
      nextX = Math.max(60 - w, Math.min(nextX, innerWidth - 60));
      nextY = Math.max(0, Math.min(nextY, innerHeight - 40));
      const steps = Math.max(1, Math.ceil(Math.hypot(nextX - x, nextY - y) / 14));
      for (let i = 0; i < steps; i++) {
        ctx.drawImage(stamp, Math.round((x + (nextX - x) * i / steps) * scale), Math.round((y + (nextY - y) * i / steps) * scale));
      }
      x = nextX;
      y = nextY;
      panel.style.transform = `translate(${x}px, ${y}px)`;
    }
    function reset() {
      trail.width = innerWidth * scale;
      trail.height = innerHeight * scale;
      stamp = portrait(panel, scale);
    }
    function centre() {
      x = Math.round((innerWidth - panel.offsetWidth) / 2);
      y = Math.round((innerHeight - panel.offsetHeight) / 3);
      panel.style.transform = `translate(${x}px, ${y}px)`;
      reset();
    }
    function close() {
      life.abort();
      trail.remove();
      panel.remove();
      open = null;
      (before?.isConnected && before !== document.body ? before : document.getElementById('startButton')).focus({preventScroll: true});
    }
    open = panel;
    centre();
    const icon = panel.querySelector('img');
    icon.addEventListener('load', reset, {signal, once: true});
    window.addEventListener('resize', centre, {signal});
    window.addEventListener('portfolio-language', reset, {signal});
    let grip;
    panel.addEventListener('pointerdown', event => {
      if (event.button || !event.isPrimary || event.target.closest('button')) return;
      grip = {x: event.clientX - x, y: event.clientY - y};
      panel.setPointerCapture(event.pointerId);
      stamp = portrait(panel, scale);
    });
    panel.addEventListener('pointermove', event => {
      if (!grip) return;
      const points = event.getCoalescedEvents?.() || [];
      for (const point of points.length ? points : [event]) place(point.clientX - grip.x, point.clientY - grip.y);
    });
    panel.addEventListener('lostpointercapture', () => { grip = null; });
    panel.addEventListener('click', event => {
      if (event.target.closest('[data-end]')) close();
      if (event.target.closest('[data-wait]')) reset();
    });
    document.addEventListener('keydown', event => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        return close();
      }
      if (!panel.contains(document.activeElement) || event.ctrlKey || event.metaKey || event.altKey) return;
      const step = event.shiftKey ? 40 : 12;
      const move = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]}[event.key];
      if (!move) return;
      event.preventDefault();
      place(x + move[0], y + move[1]);
    }, {signal});
    panel.focus({preventScroll: true});
  });
})();
