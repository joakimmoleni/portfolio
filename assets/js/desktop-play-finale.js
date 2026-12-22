// Everything on the desktop has been found, so the desktop lets go.
(() => {
  'use strict';
  const {choose, render} = PortfolioLanguage;
  const card = {width: 80, height: 92};
  const colours = ['#3a7bbf', '#e8743b', '#2f9c8f', '#f2b134', '#c8506e', '#7a5fb0', '#6f9f3d'];
  const length = 12;

  // Icons are inline symbols or files. Both end up as a pixelated face on a raised tile.
  async function faces(scale) {
    const icons = DesktopPlay.icons();
    const list = await Promise.all(icons.map(async (icon, i) => {
      const picture = icon.querySelector('svg, img');
      const image = new Image();
      if (picture.matches('img')) image.src = picture.src;
      else {
        const symbol = document.querySelector(picture.querySelector('use').getAttribute('href'));
        image.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="${symbol.getAttribute('viewBox')}">${symbol.innerHTML}</svg>`);
      }
      try { await image.decode(); } catch { return null; }
      const canvas = document.createElement('canvas');
      canvas.width = card.width * scale;
      canvas.height = card.height * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      const {width: w, height: h} = card;
      const fill = (colour, ...box) => { ctx.fillStyle = colour; ctx.fillRect(...box); };
      // The coloured rim is what the trails are made of.
      fill(colours[i % colours.length], 0, 0, w, h);
      fill('#0008', 0, 0, w, h);
      fill(colours[i % colours.length], 1, 1, w - 2, h - 2);
      fill('#fffdf6', 6, 6, w - 12, h - 12);
      ctx.imageSmoothingEnabled = false;
      const ratio = Math.min(48 / image.naturalWidth, 48 / image.naturalHeight) || 1;
      const iw = (image.naturalWidth || 48) * ratio, ih = (image.naturalHeight || 48) * ratio;
      ctx.drawImage(image, (w - iw) / 2, 13 + (48 - ih) / 2, iw, ih);
      const label = icon.querySelector('span').textContent;
      ctx.fillStyle = '#1b1b1b';
      ctx.textAlign = 'center';
      ctx.font = '11px Tahoma, Verdana, Arial, sans-serif';
      ctx.fillText(label, w / 2, h - 15, w - 16);
      const box = icon.getBoundingClientRect();
      return {icon, canvas, box: box.width ? box : null};
    }));
    return list.filter(Boolean);
  }

  // Rosettes like those on share certificates, from three turns of a compass.
  function rosette(radius, petals, depth, points = 720) {
    let d = '';
    for (let i = 0; i <= points; i++) {
      const t = i / points * Math.PI * 2 * 5;
      const r = radius * (1 - depth + depth * Math.cos(petals * t / 5));
      d += (i ? 'L' : 'M') + (r * Math.cos(t)).toFixed(1) + ' ' + (r * Math.sin(t)).toFixed(1);
    }
    return d + 'Z';
  }
  function certificate() {
    const page = document.createElement('section');
    page.className = 'window desk-dialog desk-certificate';
    // A modal is laid out outside the page flow, so a named @page would not reach it.
    page.innerHTML = `<style>@page { size: A4 landscape; margin: 12mm; }</style><header class="titlebar"><h2 id="certificate-title" data-en="Certificate">Intyg</h2>
        <button type="button" class="title-button" data-close aria-label="Stäng" data-en-aria-label="Close">×</button></header>
      <div class="desk-paper">
        <p class="desk-over" data-en="The desktop hereby certifies that">Härmed intygas att</p>
        <p class="desk-main" data-en="nothing here remains to be found">det inte finns något kvar att hitta</p>
        <p data-en="Every file has been opened, including the ones nobody was meant to open. The holder may close the window with a clear conscience.">Allt har öppnats, även sådant som inte var till för att öppnas. Innehavaren kan stänga fönstret med gott samvete.</p>
        <div class="desk-foot"><p><time></time><span data-en="Date">Datum</span></p>
          <svg viewBox="-60 -60 120 120" aria-hidden="true"><g fill="none" stroke-width=".7"><path stroke="#9a6a14" d="${rosette(57, 48, .1)}"/><path stroke="#0a3f7a" d="${rosette(48, 37, .2)}"/><path stroke="#9a6a14" d="${rosette(33, 23, .16)}"/></g><circle r="21" fill="#0a246a"/><circle r="18.5" fill="none" stroke="#d9b35c"/><text y="6.5" text-anchor="middle" fill="#fff"></text></svg>
          <p><svg viewBox="0 0 150 34" aria-hidden="true"><path fill="none" stroke="#17357e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M20 7C9 3 5 13 13 16s6 13-5 10M25 25v-9l1 5 6-7-5 7 8 5 2-9 1 8 5-9 1 0-3 9 5-9 2 9 5-10-2 10M59 3l-3 23c6-12 13-9 9-2-3 4-7 4-8 1 4 1 10-5 13-6-5 1-5 8 0 7s4-8-1-7l9 1-3 6 6-8 3 2M98 3l-4 21c-1-7-10-3-7 1 4 2 7-3 8-5 0 6 3 7 9 2-1-6-9-2-6 3 4 3 7-2 10-6l5-12-4 19c1 1 3 0 5-2m-9-10 13-1c-20 14-60 19-101 18"/></svg><span data-en="Issued by">Utfärdat av skrivbordet</span></p></div>
      </div>
      <div class="desk-actions"><button type="button" class="system-button" data-print data-en="Print">Skriv ut</button>
        <button type="button" class="system-button" data-close data-en="Close">Stäng</button></div>`;
    render(page);
    const now = new Date();
    const time = page.querySelector('time');
    time.dateTime = now.toISOString().slice(0, 10);
    time.textContent = now.toLocaleDateString(choose('sv-SE', 'en-GB'), {timeZone: 'Europe/Stockholm', dateStyle: 'long'});
    page.querySelector('svg text').textContent = window.PortfolioDiscoveries?.progress()[1] ?? '';
    page.querySelector('[data-print]').addEventListener('click', () => window.print());
    return page;
  }

  DesktopPlay.define('finale', async () => {
    const scale = Math.min(devicePixelRatio || 1, 2);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const deck = still ? [] : await faces(scale);
    if (document.querySelector('dialog:modal')) return;
    const stage = document.createElement('dialog');
    stage.className = 'desk-finale';
    stage.setAttribute('aria-label', choose('Skrivbordet släpper taget', 'The desktop lets go'));
    stage.tabIndex = -1;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = innerWidth * scale;
    canvas.height = innerHeight * scale;
    stage.append(canvas);
    document.body.append(stage);
    let frame, done = false;
    function finish() {
      if (done) return;
      done = true;
      cancelAnimationFrame(frame);
      stage.dataset.done = '';
      stage.removeAttribute('aria-label');
      stage.setAttribute('aria-labelledby', 'certificate-title');
      stage.append(certificate());
      stage.querySelector('[data-print]').focus();
    }
    stage.addEventListener('keydown', event => {
      if (done || event.repeat) return;
      event.preventDefault();
      finish();
    });
    stage.addEventListener('click', event => {
      if (!done) finish();
      else if (event.target.closest('[data-close]')) stage.close();
    });
    stage.addEventListener('close', () => {
      cancelAnimationFrame(frame);
      for (const {icon} of deck) icon.style.visibility = '';
      stage.remove();
      if (deck.length) DesktopPlay.refresh();
    });
    stage.showModal();
    if (!deck.length) return finish();
    stage.focus();

    const ctx = canvas.getContext('2d');
    const {width: w, height: h} = card;
    const wide = canvas.width / scale, high = canvas.height / scale;
    // A narrow screen fills up sooner.
    const launches = wide < 700 ? 12 : 18, interval = 9 / launches;
    const falling = [];
    let sent = 0, clock = 0, before;
    function launch() {
      const face = deck[sent % deck.length];
      const home = sent < deck.length && face.box;
      // Icons start where they stand. Later rounds, and phones, deal from the top.
      const x = home ? face.box.left + (face.box.width - w) / 2 : Math.random() * (wide - w);
      const y = home ? Math.min(face.box.top, high - h) : -h;
      const speed = (110 + Math.random() * 250) * Math.max(.45, Math.min(1, wide / 1100));
      const away = x < wide / 2 ? 1 : -1;
      falling.push({face, x, y, vx: speed * (Math.random() < .8 ? away : -away), vy: home ? -Math.random() * 260 : Math.random() * 120, bounce: .74 + Math.random() * .14});
      if (home) face.icon.style.visibility = 'hidden';
      sent++;
    }
    const step = 1 / 90;
    function advance() {
      clock += step;
      if (sent < launches && clock >= sent * interval) launch();
      for (let i = falling.length - 1; i >= 0; i--) {
        const one = falling[i];
        one.vy += 1500 * step;
        one.x += one.vx * step;
        one.y += one.vy * step;
        if (one.y > high - h) {
          one.y = high - h;
          one.vy *= -one.bounce;
        }
        // Even spacing keeps the slow turns from piling up into black.
        if (!(Math.hypot(one.x - one.drawnX, one.y - one.drawnY) < 5)) {
          ctx.drawImage(one.face.canvas, Math.round(one.x * scale), Math.round(one.y * scale));
          one.drawnX = one.x;
          one.drawnY = one.y;
        }
        if (one.x < -w || one.x > wide) falling.splice(i, 1);
      }
    }
    // Fixed steps keep the spacing of the trails the same on every screen.
    frame = requestAnimationFrame(function draw(now) {
      let behind = Math.min(.1, (now - (before ?? now)) / 1000 + (draw.rest || 0));
      before = now;
      for (; behind >= step; behind -= step) advance();
      draw.rest = behind;
      if (clock < length && (sent < launches || falling.length)) frame = requestAnimationFrame(draw);
      else finish();
    });
  });
})();
