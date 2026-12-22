// Browser-level regression coverage for native dialogs, focus, and mobile sizing.
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';

async function check() {
  const report = document.getElementById('result');
  const frame = document.querySelector('iframe');
  try {
    for (const width of [320, 1024]) {
      frame.width = width;
      const loaded = new Promise(resolve => frame.onload = resolve);
      frame.src = '/index.html?lang=sv&size=' + width;
      await loaded;
      // The second pass arrives by a view transition, and nothing can be hit until it has ended.
      await new Promise(resolve => setTimeout(resolve, 300));
      const doc = frame.contentDocument;
      const id = name => doc.getElementById(name);
      const assert = (value, label) => { if (!value) throw Error(width + 'px: ' + label); };
      const visible = node => node.getBoundingClientRect().width > 0 && !node.hidden;
      const task = name => doc.querySelector('.running-tasks [aria-controls="' + name + '"]');
      const item = name => doc.querySelector('.running-menu [aria-controls="' + name + '"]');
      const fits = node => {
        const r = node.getBoundingClientRect();
        return r.width > 0 && r.left >= -1 && r.right <= width + 1;
      };
      assert(id('space-sector').textContent.startsWith('1 / 4'), 'four sectors');
      assert(visible(id('space-open')) && visible(id('rally-open')), 'both sleeves');
      assert(fits(id('space-open')) && fits(id('rally-open')), 'sleeve layout');
      assert(doc.documentElement.scrollWidth <= width + 1, 'document overflow');
      const win = frame.contentWindow;
      const queue = new Map();
      let serial = 0, now = 0;
      win.requestAnimationFrame = callback => { queue.set(++serial,callback); return serial; };
      win.cancelAnimationFrame = key => queue.delete(key);
      const advance = () => {
        const callbacks = [...queue.values()]; queue.clear(); now += 200;
        for (const callback of callbacks) callback(now);
      };
      if (width > 650) {
        const shortcut = doc.querySelector('[data-shortcut="space"]');
        assert(visible(shortcut), 'desktop ship icon');
        shortcut.click();
      } else id('space-open').click();
      assert(id('space-window').open && fits(id('space-window')), 'game window');
      const screen = id('space-screen');
      const pixels = screen.getContext('2d');
      // Match the cockpit, carrier plating and laser core separately from the stars.
      function hasColour(area, rgb) {
        const data = pixels.getImageData(...area).data;
        for (let i=0; i<data.length; i+=4) {
          if (data[i]===rgb[0] && data[i+1]===rgb[1] && data[i+2]===rgb[2]) return true;
        }
        return false;
      }
      const cockpit = [115,225,236], gold = [224,161,74], beam = [228,255,243];
      const rect = screen.getBoundingClientRect();
      const elementAtShip = doc.elementFromPoint(rect.left+48/384*rect.width,rect.top+97/192*rect.height);
      assert(elementAtShip === screen && id('space-prompt').getBoundingClientRect().top >= rect.bottom, 'briefing leaves playfield visible');
      assert(pixels.getTransform().isIdentity, 'formation rendering restores canvas coordinates');
      assert(hasColour([30,83,36,28],cockpit), 'player visible before launch');
      assert(hasColour([260,65,124,80],gold), 'first carrier visible before launch');
      id('space-go').click();
      assert(id('space-prompt').hidden && hasColour([58,88,20,17],beam), 'flight starts with a visible shot');
      screen.dispatchEvent(new win.KeyboardEvent('keydown', {key:'ArrowDown', bubbles:true}));
      advance(); advance();
      win.dispatchEvent(new win.KeyboardEvent('keyup', {key:'ArrowDown'}));
      assert(!hasColour([30,83,36,28],cockpit) && hasColour([30,111,36,24],cockpit), 'steering moves the visible ship');
      assert(hasColour([105,86,43,22],beam), 'shots travel across the playfield');
      assert(hasColour([250,65,125,80],gold), 'carrier stays visible during flight');
      id('space-window').querySelector('[data-window-minimize]').click();
      assert(!id('space-prompt').hidden && id('space-window').hidden, 'flight paused on minimize');
      assert(visible(task('space-window')), 'minimized game in taskbar');
      id('startButton').click();
      assert(visible(item('space-window')), 'minimized game in Start');
      item('space-window').click();
      assert(visible(id('space-window')) && id('space-go').textContent === 'Fortsätt', 'resume same flight');
      id('rally-open').click();
      id('rally-go').click();
      // On the opening bend the car stays on asphalt long enough to start accelerating.
      for (let i=0;i<5;i++) advance();
      assert(parseInt(id('rally-pace').textContent,10)>100, 'pace builds on asphalt');
      id('rally-window').dispatchEvent(new win.KeyboardEvent('keydown', {key:'ArrowLeft', bubbles:true}));
      advance();
      assert(id('rally-pace').textContent === '100 %', 'steering cancels pace bonus');
      win.dispatchEvent(new win.KeyboardEvent('keyup', {key:'ArrowLeft'}));
      id('rally-window').querySelector('[data-window-minimize]').click();
      task('rally-window').click();
      assert(id('rally-go').textContent === 'Fortsätt', 'restore rally');
      for (const name of ['winamp','mirc','notepad']) doc.querySelector('[data-open-extra="'+name+'"]').click();
      id('startButton').click();
      assert([...doc.querySelectorAll('.running-menu button')].filter(visible).length === 5, 'all five programs listed');
      assert(fits(id('startPanel')), 'Start fits viewport');
      item('space-window').click();
      const closed = new Promise(resolve => id('space-window').addEventListener('close', resolve, {once: true}));
      id('space-close').click();
      await closed;
      assert(!visible(task('space-window')) && item('space-window').hidden, 'closed game removed');
      task('rally-window').click();
      id('rally-go').click();
      for (let i=0;i<400 && id('rally-wallpaper').hidden;i++) advance();
      assert(!id('rally-wallpaper').hidden && id('rally-progress').textContent === '100 %', 'finish a complete lap');
      doc.querySelector('.record-book').click();
      assert(doc.querySelector('.personal-bests strong').textContent.includes(':'), 'best lap saved');
      doc.querySelector('.discovery').close();
      const board=id('rally-scores'), initials=id('rally-initials');
      assert(id('rally-pads').textContent.endsWith('/8'), 'eight pads');
      assert(board.open && fits(initials), 'initials fit after finishing');
      initials.value=width===320?'PIX':'ÅKE';
      const form=board.querySelector('form');
      form.requestSubmit();
      for(let i=0;i<80 && !form.hidden;i++) await new Promise(resolve=>setTimeout(resolve,50));
      assert(form.hidden && board.querySelector('ol').textContent.includes(initials.value),'shared score accepted');
      const archive=board.querySelector('[data-archive]');
      archive.open=true;
      for(let i=0;i<80 && !archive.textContent.includes('Inga resultat.');i++) await new Promise(resolve=>setTimeout(resolve,50));
      assert(archive.textContent.includes('Inga resultat.') && board.querySelector('ol').textContent.includes(initials.value),'separate seasons');
      archive.open=false;
      if(width===1024) assert(board.querySelector('ol').textContent.includes('PIX'),'another player remains on the board');
      if (width === 1024) {
        for (const key of ['blue','stars','trace','flyby']) win.localStorage.setItem('moleni-found-' + key,'1');
        doc.querySelector('.record-book').click();
        doc.querySelector('.prize button').click();
        assert(doc.documentElement.hasAttribute('data-midnight'), 'unlock desktop before choosing finish frame');
        doc.querySelector('.discovery:modal').close();
      }
      id('rally-wallpaper').click();
      assert(!doc.documentElement.hasAttribute('data-midnight') && win.localStorage.getItem('moleni-midnight') !== '1', 'latest wallpaper wins');
      for (const key of ['blue','stars','trace','flyby']) win.localStorage.removeItem('moleni-found-' + key);
      assert(doc.documentElement.hasAttribute('data-rally-wallpaper'), 'apply finish frame');
      const reset = id('themeToggle').nextElementSibling;
      reset.click();
      assert(!doc.documentElement.hasAttribute('data-rally-wallpaper'), 'restore desktop background');
    }
    for (const width of [320, 390, 1024]) {
      frame.width = width;
      async function open(path) {
        const ready = new Promise(resolve => { frame.onload = resolve; });
        frame.src = path;
        await ready;
        return frame.contentDocument;
      }
      function checkLanguage(doc, lang) {
        const control = doc.querySelector('[data-lang="' + lang + '"]');
        const rect = control.getBoundingClientRect();
        if (doc.documentElement.lang !== lang || control.getAttribute('aria-pressed') !== 'true' ||
            rect.width < 24 || rect.left < 0 || rect.right > width || doc.documentElement.scrollWidth > width + 1) {
          throw Error(width + 'px: language switch on ' + doc.location.pathname);
        }
      }
      function checkShortcuts(doc, lang) {
        const rail = doc.querySelector('.desktop-shortcuts');
        if (rail.children.length !== 11 || !rail.querySelector('[data-discover=bin]')) throw Error('Incomplete desktop on ' + doc.location.pathname);
        const links = {};
        for (const game of ['space', 'rally']) {
          const icon = rail.querySelector('[data-shortcut="' + game + '"]');
          const menu = [...doc.querySelectorAll('[data-extras-menu] a, [data-extras-menu] button')]
            .find(link => link.textContent === icon.textContent);
          const onHome = !!doc.getElementById(game + '-open');
          if (!menu || icon.hidden || menu.hidden || !!icon.getClientRects().length !== (width > 650)) {
            throw Error('Missing launcher: ' + game + ' on ' + doc.location.pathname);
          }
          for (const link of [icon, menu]) {
            if (onHome) {
              if (link.getAttribute('aria-controls') !== game + '-window') throw Error('Wrong game button');
            } else {
              const url = new URL(link.href);
              if (!url.pathname.endsWith('/index.html') || url.searchParams.get('spel') !== game ||
                  url.searchParams.get('lang') !== lang) throw Error('Wrong game link: ' + url);
            }
          }
          links[game] = width > 650 ? icon : menu;
        }
        return links;
      }
      for (const [path, heading] of [
        ['about.html?lang=en#tekniken', 'How I think'],
        ['projects.html?lang=en&case=seb#seb', 'SEB · Developer platform'],
        ['projects.html?lang=en#fragsheet', 'Fragsheet'],
        ['contact.html?lang=en#kontakt', 'Contact']
      ]) {
        const doc = await open('/' + path);
        const panel = doc.querySelector('[data-world-panel]:not([hidden])');
        if (!panel || panel.querySelector('h2').textContent !== heading) throw Error('Wrong English panel: ' + path);
        checkLanguage(doc, 'en');
        for (const lang of ['sv', 'en']) {
          doc.querySelector('[data-lang="' + lang + '"]').click();
          checkLanguage(doc, lang);
          checkShortcuts(doc, lang);
          if (panel.hidden || doc.location.hash !== '#' + panel.id) throw Error('Language lost the current panel');
        }
      }
      const projectLink = frame.contentDocument.querySelector('a[href*="projects.html"]');
      if (!projectLink || new URL(projectLink.href).searchParams.get('lang') !== 'en') throw Error('Navigation lost English');
      const projects = await open('/projects.html?lang=en');
      const selector = [...projects.querySelectorAll('[data-world-nav] a')].map(link => link.hash);
      if (selector.slice(0, 3).join(',') !== '#seb,#fragsheet,#cell-solar' ||
          selector.some(hash => ['#flytten', '#kodsparet'].includes(hash)) ||
          projects.querySelector('[data-world-panel]:not([hidden])').id !== 'seb' ||
          projects.querySelector('.page-turn a[href="#flytten"], .page-turn a[href="#kodsparet"], .page-turn a[href="#portfolio"]')) {
        throw Error('Project order, default or archive separation');
      }
      const codeNote = await open('/projects.html?lang=en&archive=code#kodsparet');
      const code = codeNote.getElementById('kodsparet');
      if (code.hidden || code.querySelector('h2').textContent !== 'Which code is running?' ||
          !code.querySelector('.project-category').textContent.includes('Fictional example')) throw Error('Code archive link');
      code.querySelector('[name=version][value=running]').click();
      if (!code.querySelector('.primary .changed').getClientRects().length) throw Error('Code archive interaction');
      const intro = await open('/index.html?lang=sv');
      const frontLinks = [...intro.querySelectorAll('.home-work a')].map(link => link.hash);
      if (frontLinks.join(',') !== '#seb,#fragsheet,#cell-solar') throw Error('Homepage project order');
      const workLink = intro.querySelector('.intro a[href*="#job-seb"]');
      for (const [lang, label] of [['sv', 'Mitt arbete på SEB'], ['en', 'My work at SEB']]) {
        intro.querySelector('[data-lang="' + lang + '"]').click();
        const url = new URL(workLink.href);
        if (workLink.textContent !== label || url.searchParams.get('lang') !== lang ||
            !workLink.getClientRects().length) throw Error('Current work link: ' + lang);
      }
      workLink.focus();
      const followed = new Promise(resolve => { frame.onload = resolve; });
      workLink.click();
      await followed;
      const workPage = frame.contentDocument;
      const job = workPage.getElementById('job-seb');
      if (!job?.getClientRects().length || workPage.documentElement.lang !== 'en' ||
          workPage.location.hash !== '#job-seb') throw Error('Current work link missed the SEB role');
      const cv = await open('/resume.html?focus=mainframe-dev&panel=work&lang=en#job-seb');
      const until = Date.now() + 2000;
      while (cv.querySelector('#resumeContent').getAttribute('aria-busy') === 'true' && Date.now() < until) {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      checkLanguage(cv, 'en');
      cv.querySelector('[data-lang="sv"]').click();
      checkLanguage(cv, 'sv');
      if (cv.location.hash !== '#job-seb' || !cv.location.search.includes('panel=work')) throw Error('CV lost its place');
      const links = checkShortcuts(cv, 'sv');
      const game = width === 320 ? 'rally' : 'space';
      if (width <= 650) {
        cv.getElementById('startButton').click();
        const programs = cv.querySelector('.start-extras summary');
        programs.focus();
        programs.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
        if (cv.activeElement !== links.rally) throw Error('Program menu skipped the first game');
      }
      if (!links[game].getClientRects().length) throw Error('Game launcher is unreachable');
      const navigated = new Promise(resolve => { frame.onload = resolve; });
      links[game].click();
      await navigated;
      const landing = frame.contentDocument;
      const dialog = landing.getElementById(game + '-window');
      if (!dialog.open || landing.documentElement.lang !== 'sv') throw Error('Cross-page game launch failed');
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once: true}));
      landing.getElementById(game + '-close').click();
      await closed;
      if (new URL(landing.location.href).searchParams.has('spel')) throw Error('Closed game still in URL');
      const refreshed = await open(landing.location.href);
      if (refreshed.querySelector('.rally-window[open]')) throw Error('Closed game reopened on refresh');
      checkLanguage(refreshed, 'sv');
      const home = await open('/index.html?lang=en');
      const homeLinks = checkShortcuts(home, 'en');
      if (width <= 650) {
        home.getElementById('startButton').click();
        home.querySelector('.start-extras summary').click();
      }
      homeLinks.rally.click();
      const finished = new Promise(resolve => home.getElementById('rally-window').addEventListener('close', resolve, {once:true}));
      home.getElementById('rally-close').click();
      await finished;
      if (home.activeElement !== (width > 650 ? homeLinks.rally : home.getElementById('startButton'))) {
        throw Error('Closing the game lost keyboard focus');
      }
      const id = name => home.getElementById(name);
      id('space-open').click();
      id('space-go').click();
      id('space-pause').click();
      id('langSvBtn').click();
      id('langEnBtn').click();
      if (id('space-heading').textContent !== 'Paused' || id('space-go').textContent !== 'Resume') throw Error('Paused flight lost its state');
      id('space-close').click();
      home.querySelector('[data-open-extra="notepad"]').click();
      const note = id('extras-notepad-text');
      note.value = 'Svenska and English';
      id('langSvBtn').click();
      id('langEnBtn').click();
      if (note.value !== 'Svenska and English' || !id('extras-notepad-title').textContent.includes('Notepad')) throw Error('Notepad lost its text or label');
      const desk = await open('/index.html?lang=en');
      const scene = desk.querySelector('.stockholm');
      const theme = desk.documentElement.dataset.theme;
      const season = desk.querySelector('.stockholm-season');
      const originalArt = scene.querySelector('canvas').toDataURL();
      season.selectedIndex = (season.selectedIndex + 1) % 4;
      season.dispatchEvent(new Event('change'));
      const previousArt = scene.querySelector('canvas').toDataURL();
      if (originalArt === previousArt) throw Error('Season did not change');
      scene.click();
      await Promise.resolve();
      if (desk.documentElement.dataset.theme === theme || scene.querySelector('canvas').toDataURL() === previousArt) {
        throw Error('Postcard did not change with the theme');
      }
      scene.click();
      if (desk.querySelector('.flyby')) throw Error('Early arcade clue');
      scene.click();
      if (!desk.querySelector('.flyby')) throw Error('Missing arcade clue');
      scene.click();
      desk.getElementById('startButton').click();
      desk.querySelector('.run-launcher').click();
      const run = desk.querySelector('.run-box');
      const field = run.querySelector('input');
      if (!run.open || desk.activeElement !== field || run.scrollWidth > run.clientWidth + 1) throw Error('Run layout or focus');
      const submit = value => {
        field.value = value;
        field.dispatchEvent(new Event('input'));
        run.querySelector('form').requestSubmit();
      };
      submit('not-a-program');
      if (!run.open || run.querySelector('[role=status]').hidden) throw Error('Unknown Run command');
      submit('Winamp.exe');
      if (run.open || desk.getElementById('extras-player').hidden) throw Error('Program not launched');
      desk.querySelector('[data-extra-close="winamp"]').click();
      desk.getElementById('startButton').click();
      desk.querySelector('.run-launcher').click();
      submit('starfield.scr');
      if (!desk.querySelector('.starfield:modal')) throw Error('Missing screen saver');
      desk.querySelector('.starfield button').click();
      if (desk.querySelector('.starfield:modal')) throw Error('Screen saver stuck');

      const terminal = await open('/resume.html?lang=sv');
      const command = terminal.getElementById('resumeCommand');
      command.value = 'SUBMIT';
      command.form.requestSubmit();
      if (!terminal.getElementById('commandFeedback').textContent.includes('starfield.scr')) throw Error('Missing job output');
      command.value = 'draft';
      command.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowUp'}));
      if (command.value !== 'SUBMIT') throw Error('No command recall');
      command.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowDown'}));
      if (command.value !== 'draft') throw Error('Command draft lost');
      for (const page of ['about', 'projects']) {
        const world = await open('/' + page + '.html?lang=en');
        const next = world.querySelector('[data-world-panel]:not([hidden]) a[rel=next]');
        next.click();
        const active = world.querySelector('[data-world-panel]:not([hidden])');
        if (next.hash !== '#' + active.id || world.activeElement !== active.querySelector('h2')) throw Error('Page turn failed');
        world.querySelector('[data-lang=sv]').click();
        checkLanguage(world, 'sv');
        active.querySelector('a[rel=prev]').click();
        if (!active.hidden) throw Error('Previous page failed');
      }
      const profile = await open('/contact.html?lang=en');
      profile.querySelector('.crt').click();
      if (!profile.getElementById('extras-mirc').open || !profile.querySelector('.extras-chat-log').textContent.includes('/join #exposure_')) {
        throw Error('Missing profile clue');
      }
      // Follow a real cross-page route, carrying open programs and the floppy.
      profile.querySelector('[data-wallpaper]').click();
      if (profile.querySelector('.contact-stage').dataset.sky !== 'midnight') throw Error('Profile wallpaper');
      profile.getElementById('extras-chat-input').value = '/np';
      profile.querySelector('.amp-sticker').click();
      profile.querySelector('[data-player-select="6"]').click();
      const book = await open('/about.html?lang=sv');
      if (!book.getElementById('extras-mirc').open || book.getElementById('extras-chat-input').value !== '/np' ||
          book.getElementById('extras-player').hidden || !book.querySelector('#extras-player.is-playing') || book.querySelector('[data-player-select="6"]').getAttribute('aria-pressed') !== 'true') {
        throw Error('Open tools lost state on navigation');
      }
      for (const app of ['winamp','mirc']) book.querySelector('[data-extra-close="' + app + '"]').click();
      book.querySelector('.book-ribbon').click();
      if (book.getElementById('mellan-bladen').hidden) throw Error('Ribbon did not open hidden page');
      book.querySelector('[data-floppy]').click();
      if (book.querySelector('[data-mount-hint]').hidden) throw Error('Floppy link missing');
      const machine = await open(book.querySelector('[data-mount-hint] a').href);
      if (machine.querySelector('[data-mount]').hidden) throw Error('Disk not carried to CV');
      if (width === 390) machine.querySelector('[data-mount]').click();
      else {
        const input = machine.getElementById('resumeCommand');
        input.value = 'MOUNT';
        input.form.requestSubmit();
      }
      const exercise = machine.querySelector('.job-panel:modal');
      if (!exercise || exercise.scrollWidth > exercise.clientWidth + 1) throw Error('Missing or oversized COBOL exercise');
      const testJob = expected => {
        exercise.querySelector('.system-button').click();
        if (!exercise.querySelector('[role=status]').textContent.includes(expected)) throw Error('Unexpected return code');
      };
      testJob('RC=0008');
      exercise.querySelector('select').value = '999';
      testJob('RC=0000');
      exercise.close();
      const demo = await open('/projects.html?lang=en#flytten');
      const migration = demo.getElementById('flytten');
      const shown = el => el.getBoundingClientRect().width > 0;
      if (migration.hidden || migration.querySelector('h2').textContent !== 'Where did 0042 go?' ||
          !shown(migration.querySelector('.primary .initial')) || shown(migration.querySelector('.primary .changed')) ||
          migration.querySelector('.primary .initial').textContent !== '42 × 7') throw Error('Numeric export proof');
      demo.querySelector('[name=format][value=text]').click();
      if (shown(migration.querySelector('.primary .initial')) || !shown(migration.querySelector('.primary .changed')) ||
          !migration.querySelector('.primary .changed').textContent.includes('0042 × 2') ||
          !migration.querySelector('.primary .changed').textContent.includes('42 × 5') ||
          !migration.querySelector('a[href$="scripts/test-export.mjs"]')) throw Error('Text export proof or test link');
      demo.querySelector('[data-main-maximize]').click();
      demo.querySelector('[data-main-minimize]').click();
      if (!demo.querySelector('.desktop[data-minimized][data-maximized]')) throw Error('Window controls');
      demo.querySelector('a.task-button').click();
      if (demo.querySelector('.desktop[data-minimized]') || demo.getElementById('flytten').hidden ||
          !demo.querySelector('[name=format][value=text]').checked) throw Error('Project state lost on restore');
      demo.querySelector('.tray').click();
      const calendar = demo.getElementById('desktop-calendar');
      if (calendar.hidden || !calendar.querySelector('[aria-current=date]')) throw Error('Calendar today');
      calendar.querySelector('.titlebar button:last-child').click();
      if (calendar.querySelector('[aria-current=date]')) throw Error('Calendar month navigation');
      demo.querySelector('.tray').click();
      demo.querySelector('.source-link').click();
      if (!demo.querySelector('.behind:modal a').href.endsWith('/arcade/leaderboard.mjs')) throw Error('Wrong source link');
      demo.querySelector('.behind').close();
      demo.getElementById('startButton').click();
      demo.querySelector('.start-extras summary').click();
      demo.querySelector('[data-extras-menu] [data-discover=bin]').click();
      demo.querySelector('.idea-bin details:last-child summary').click();
      demo.querySelector('.idea-bin .system-button').click();
      demo.querySelector('.blue-screen:modal .system-button').click();
      if (demo.querySelector('dialog:modal') || !demo.querySelector('[name=format][value=text]').checked) throw Error('Simulated crash lost work');
      demo.querySelector('[data-discover=records]').click();
      const prize = demo.querySelector('.prize button');
      if (prize.hidden || demo.querySelectorAll('.finds .found').length < 7) throw Error('Discoveries lost');
      prize.click();
      if (!demo.documentElement.hasAttribute('data-midnight')) throw Error('Reward not applied');
      prize.click();
      if (demo.documentElement.hasAttribute('data-midnight')) throw Error('Reward not reversible');
      prize.closest('dialog').close();
      const recovery = await open('/missing-page?lang=en');
      if (recovery.querySelector('h1').textContent !== 'Page not found') throw Error('Untranslated recovery page');
      checkLanguage(recovery, 'en');
    }
    // A recruiter can follow a normal link and read the complete English CV
    // even when scripts are forbidden. This also keeps local language state
    // from overriding the language of the direct URL.
    frame.setAttribute('sandbox', 'allow-same-origin');
    const withoutScripts = async url => {
      const loaded = new Promise(resolve => frame.onload = resolve);
      frame.src = url;
      await loaded;
      return frame.contentDocument;
    };
    for (const width of [320, 390, 1024]) {
      frame.width = width;
      const home = await withoutScripts('/index.html');
      const work = home.querySelector('.home-work a[href="./projects.html#seb"]');
      if (!work || !work.getBoundingClientRect().width || home.documentElement.scrollWidth > width + 1) {
        throw Error(width + 'px: missing or oversized Selected Work');
      }
      const career = await withoutScripts(work.href);
      if (!career.getElementById('seb').getClientRects().length ||
          career.getElementById('flytten').getClientRects().length ||
          career.getElementById('kodsparet').getClientRects().length ||
          career.documentElement.scrollWidth > width + 1) throw Error(width + 'px: signed-off work or archive separation without scripts');
      const code = await withoutScripts('/projects.html?lang=en&archive=code#kodsparet');
      if (!code.querySelector('#kodsparet .project-copy').getClientRects().length ||
          code.getElementById('flytten').getClientRects().length) throw Error(width + 'px: direct code note without scripts');
      const migration = await withoutScripts('/projects.html?lang=en#flytten');
      const proof = migration.querySelector('#flytten .project-copy');
      if (!proof || !proof.getBoundingClientRect().width ||
          ['42 × 7', '0042 × 2', '42 × 5'].some(value => !proof.textContent.includes(value)) ||
          migration.documentElement.scrollWidth > width + 1) throw Error(width + 'px: export proof without scripts');
      const back = await withoutScripts('/index.html');
      const plain = back.getElementById('plainResumeLink');
      if (!plain || plain.getBoundingClientRect().width <= 0 ||
          back.getElementById('panel-dual').getAttribute('href') !== './resume.html') {
        throw Error(width + 'px: missing plain or legacy CV entry');
      }
      const entered = new Promise(resolve => frame.onload = resolve);
      plain.click();
      await entered;
      const recipient = frame.contentDocument;
      const name = recipient.querySelector('main h1')?.textContent;
      const headings = [...recipient.querySelectorAll('main h2')].map(node => node.textContent);
      if (recipient.documentElement.lang !== 'sv' || name !== 'Joakim Moléni' ||
          headings.join('|') !== 'Profil|Erfarenhet|Kärnkompetens|Utbildning|Utvalda arbeten' ||
          !recipient.getElementById('job-seb') || recipient.querySelector('script') ||
          recipient.documentElement.scrollWidth > width + 1 ||
          !recipient.querySelector('nav a[href="./resume.html?lang=sv"]')) {
        throw Error(width + 'px: Swedish CV without scripts');
      }
      const english = await withoutScripts(recipient.querySelector('nav a[hreflang="en"]').href);
      if (english.documentElement.lang !== 'en' || !english.getElementById('job-seb') ||
          english.querySelector('main h2').textContent !== 'Profile' || english.querySelector('script') ||
          english.documentElement.scrollWidth > width + 1) throw Error(width + 'px: English CV without scripts');
      const old = await withoutScripts('/resume.html?panel=work#job-seb');
      if (!old.getElementById('job-seb') ||
          !old.querySelector('a[href="./resume-sv.html"]') ||
          old.documentElement.scrollWidth > width + 1) {
        throw Error(width + 'px: existing CV route or plain CV link');
      }
    }
    report.textContent = 'BROWSER PASS';
  } catch (err) { report.textContent = 'BROWSER FAIL ' + err.message; }
  console.log('PORTFOLIO_TEST_RESULT ' + report.textContent);
}
const root = new URL('../', import.meta.url);
const port = process.env.PORTFOLIO_TEST_PORT || '4179';
const dir = await mkdtemp(join(root.pathname, 'arcade-check-'));
const profile = await mkdtemp(join(tmpdir(),'portfolio-browser-'));
const server = spawn(process.execPath, ['scripts/serve.mjs','--port',port], {cwd:root,env:{...process.env,ARCADE_SCORE_DB:':memory:'}});
let browser, timeout;
try {
  await Promise.race([once(server.stdout,'data'), once(server,'exit').then(()=>{throw Error('Preview server stopped');})]);
  const html = '<meta charset="utf-8"><p id="result">Pending</p><iframe style="border:0" height="720"></iframe><script>(' + check.toString() + ')()</script>';
  await writeFile(join(dir,'index.html'),html);
  browser = spawn(process.env.CHROME_BIN || 'google-chrome', [
    '--headless','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-extensions',
    '--enable-logging=stderr','--user-data-dir='+profile,'http://127.0.0.1:'+port+'/'+basename(dir)+'/'
  ], {stdio:['ignore','ignore','pipe']});
  // Native dialog events and cross-document navigation need actual frames.
  // Wait for the page to finish, independently of Chrome's virtual clock.
  const lines = createInterface({input: browser.stderr});
  const result = await Promise.race([
    new Promise(resolve => lines.on('line', line => {
      const match = line.match(/"PORTFOLIO_TEST_RESULT (BROWSER (?:PASS|FAIL)[^"]*)"/);
      if (match) resolve(match[1]);
    })),
    once(browser, 'exit').then(([code]) => { throw Error('Chrome exited before reporting: ' + code); }),
    new Promise((_, reject) => { timeout = setTimeout(() => reject(Error('Browser checks timed out')), 90000); })
  ]);
  if (result !== 'BROWSER PASS') throw Error(result);
  console.log('Chrome passed desktop, arcade, keyboard, language and script-free CV checks at 320, 390 and 1024 px.');
} finally {
  clearTimeout(timeout);
  if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
    const stopped = once(browser, 'exit');
    browser.kill();
    await stopped;
  }
  server.kill();
  // Chrome's helper processes may briefly retain or recreate profile files during shutdown.
  await Promise.all([rm(dir,{force:true,recursive:true}),rm(profile,{force:true,recursive:true,maxRetries:5,retryDelay:100})]);
}
