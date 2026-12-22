// Local, optional extras. No visitor IDs, remote logging or changes to the score service.
(() => {
  'use strict';
  const {choose, text} = PortfolioLanguage;
  const start = document.getElementById('startPanel');
  const menu = start.querySelector('[data-extras-menu]');
  const names = {
    bin: ['Papperskorgen', 'Recycle Bin'],
    records: ['Upptäckter', 'Discoveries'],
    source: ['Bakom sidan', 'Behind the page']
  };
  const secrets = [
    ['flyby', 'Luftpost', 'Air mail', 'Tre skymningar över stan.', 'Three changes of light over the city.'],
    ['floppy', 'Mellan bladen', 'Between the pages', 'Dra i bokens röda band.', 'Pull the red ribbon in the book.'],
    ['job', 'Returkod noll', 'Return code zero', 'En diskett hör hemma i CV:t.', 'A floppy belongs in the CV.'],
    ['blue', 'Omstart', 'Reboot', 'Titta bland de slängda filerna.', 'Check the discarded files.'],
    ['stars', 'Ljushastighet', 'Light speed', 'Sätt på spår 7 i Winamp och läs kommentaren.', 'Play track 7 in Winamp and read the comment.'],
    ['trace', 'På spåret', 'On the trail', 'Prova ett annat val i ett av projektexemplen.', 'Change a setting in a project example.'],
    ['rally', 'I mål', 'Across the line', 'Kör ett helt varv.', 'Complete a lap.'],
    ['space', 'Hem från rymden', 'Space traveller', 'Spela en omgång Periapsis.', 'Finish a round of Periapsis.'],
    ['abend', 'Inte så packat', 'Not quite packed', 'Något dumpar i Assemblerbänken. Få det att gå i mål.', 'Something is dumping on the Assembler Bench. See it through.'],
    ['mines', 'Fri farled', 'Clear channel', 'Svep en hel farled.', 'Sweep an entire channel.'],
    ['julia', 'Fyra i taget', 'Four at a time', 'En fransk matematiker fick en skärmsläckare. Låt den tävla.', 'A French mathematician got a screen saver. Make it race.'],
    ['vim', 'Utan att spara', 'Without saving', 'Öppna vim i Kommandotolken. Ta dig ut.', 'Open vim in the Command Prompt. Get out.'],
    ['ebcdic', 'Läskunnig', 'Literate', 'Det står något i sidans källkod. Det är inte ASCII.', 'There’s something in the page source. It isn’t ASCII.'],
    ['konami', 'Svarar inte', 'Not responding', 'Upp, upp, ner, ner. Resten kan du.', 'Up, up, down, down. You know the rest.'],
    ['shutdown', 'Klart för i dag', 'Done for the day', 'Stäng av datorn.', 'Shut down the computer.'],
    ['web', 'Andra sidan', 'The other side', 'Visa skrivbordet som webbsida och hitta tillbaka.', 'View the desktop as a web page and find your way back.']
  ];
  const memory = new Map();
  function read(key) {
    try { return localStorage.getItem(key) ?? memory.get(key); }
    catch { return memory.get(key); }
  }
  function save(key, value) {
    memory.set(key, value);
    try { localStorage.setItem(key, value); return true; }
    catch { return false; }
  }
  const found = key => read('moleni-found-' + key) === '1';
  const count = () => secrets.filter(([key]) => found(key)).length;
  const hasDisk = () => found('floppy') || new URLSearchParams(location.search).get('disk') === '1';
  const mount = document.querySelector('[data-mount]');
  mount?.addEventListener('click', () => window.dispatchEvent(new Event('portfolio-mount')));
  document.getElementById('rally-wallpaper')?.addEventListener('click', () => {
    if (read('moleni-midnight') === '1') {
      save('moleni-midnight', '0');
      refresh();
    }
  });
  function refresh() {
    if (mount) mount.hidden = !hasDisk();
    const n = count();
    for (const badge of document.querySelectorAll('[data-progress]')) badge.textContent = n + '/' + secrets.length;
    document.documentElement.toggleAttribute('data-midnight', n >= 5 && read('moleni-midnight') === '1');
  }
  function award(key) {
    const before = count();
    const saved = save('moleni-found-' + key, '1');
    refresh();
    if (before < secrets.length && count() === secrets.length) window.dispatchEvent(new Event('portfolio-complete'));
    return saved;
  }
  window.PortfolioDiscoveries = {
    progress: () => [count(), secrets.length],
    midnight(on) { save('moleni-midnight', on ? '1' : '0'); refresh(); }
  };
  window.addEventListener('pageshow', refresh);
  window.addEventListener('storage', refresh);
  window.addEventListener('portfolio-flyby', () => award('flyby'));
  window.addEventListener('portfolio-stars', () => award('stars'));
  window.addEventListener('portfolio-found', ({detail}) => {
    if (secrets.some(([key]) => key === detail)) award(detail);
  });
  window.addEventListener('portfolio-floppy', () => {
    if (!award('floppy')) {
      const link = document.querySelector('[data-mount-hint] a');
      const target = new URL(link.href);
      target.searchParams.set('disk', '1');
      link.href = target.href;
    }
  });
  document.addEventListener('change', event => {
    if (event.target.matches('.experiment input')) award('trace');
  });
  window.addEventListener('portfolio-score', ({detail: {game, value, formatted}}) => {
    if (game !== 'space' && game !== 'rally') return;
    if (game === 'rally') {
      const previous = Number(read('moleni-best-lap-v2'));
      if (!previous || value < previous) {
        save('moleni-best-lap-v2', String(value));
        save('moleni-best-lap-label-v2', formatted);
      }
    } else memory.set('moleni-periapsis-best-v2', String(Math.max(value, Number(read('moleni-periapsis-best-v2')) || 0)));
    award(game);
  });

  // Dialog bodies contain only authored markup. Visitor and storage values use textContent.
  function show(title, body, style = '') {
    for (const old of document.querySelectorAll('dialog.discovery:not([open])')) old.remove();
    if (!start.hidden) document.getElementById('startButton').focus();
    const dialog = document.createElement('dialog');
    dialog.className = 'window discovery ' + style;
    dialog.setAttribute('aria-labelledby', 'discovery-title');
    dialog.innerHTML = `<header class="titlebar"><h2 id="discovery-title"></h2>
      <button class="title-button" aria-label="Stäng" data-en-aria-label="Close" autofocus>×</button></header>
      <div class="discovery-body">${body}</div>`;
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('.title-button').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    document.body.append(dialog);
    PortfolioLanguage.render(dialog);
    PortfolioLanguage.localLinks(dialog);
    dialog.showModal();
    return dialog;
  }

  function records() {
    if (document.querySelector('dialog:modal')) return;
    const panel = show(choose('Rekord och upptäckter', 'Personal bests and discoveries'), `
      <div class="personal-bests">
        <div><img src="./assets/images/rally-icon.svg" alt="">Spökvarvet<strong></strong></div>
        <div><img src="./assets/images/periapsis-icon.svg" alt="">Periapsis<strong></strong></div>
      </div>
      <p class="record-summary"><b data-progress></b> <span data-en="found on this device">hittade på den här enheten</span></p>
      <ul class="finds"></ul>
      <div class="prize"><p data-en="Find five to unlock the Midnight desktop.">Hitta fem för att låsa upp skrivbordet Midnatt.</p>
        <button class="system-button" hidden></button>
        <button class="system-button" data-replay hidden data-en="See the ending again">Se slutet igen</button></div>`, 'record-panel');
    const replay = panel.querySelector('[data-replay]');
    replay.hidden = count() < secrets.length;
    replay.onclick = () => { panel.close(); PortfolioPrograms.run('finale'); };
    const [lap, score] = panel.querySelectorAll('.personal-bests strong');
    lap.textContent = (read('moleni-best-lap-label-v2') || '—').replace(/[.,]/,choose(',','.'));
    score.textContent = read('moleni-periapsis-best-v2') || '—';
    const oldLap = read('moleni-best-lap-label'), oldScore = read('moleni-periapsis-best');
    if (oldLap || oldScore) {
      const archive = document.createElement('p');
      archive.className = 'record-summary';
      archive.textContent = choose('Säsong 1','Season 1') + ' · Spökvarvet ' +
        (oldLap || '—').replace(/[.,]/,choose(',','.')) + ' · Periapsis ' + (oldScore || '—');
      panel.querySelector('.personal-bests').after(archive);
    }
    for (const [key, sv, en, hint, english] of secrets) {
      const row = document.createElement('li');
      row.classList.toggle('found',found(key));
      row.textContent = found(key) ? choose(sv,en) : choose(hint,english);
      panel.querySelector('ul').append(row);
    }
    const unlock = panel.querySelector('.prize button');
    function update() {
      refresh();
      panel.querySelector('.prize p').hidden = count() >= 5;
      unlock.hidden = count() < 5;
      const on = document.documentElement.hasAttribute('data-midnight');
      text(unlock, on ? 'Återställ skrivbordet' : 'Använd Midnatt', on ? 'Restore desktop' : 'Use Midnight');
      unlock.setAttribute('aria-pressed',String(on));
    }
    unlock.onclick = () => {
      save('moleni-midnight', read('moleni-midnight') === '1' ? '0' : '1');
      update();
    };
    update();
  }

  function blue() {
    if (document.querySelector('dialog:modal')) return;
    award('blue');
    const panel = show('JM OS', `
      <strong>TOO_MANY_SIDE_PROJECTS</strong>
      <p data-en="The desktop has run out of spare weekends.">Skrivbordet har slut på lediga helger.</p>
      <p data-en="Suggested fix: finish one thing before starting the next.">Föreslagen åtgärd är att göra klart en sak innan jag börjar på nästa.</p>
      <p data-en="Request declined.">Begäran avslogs.</p>
      <p data-en="Simulated crash. Nothing was lost.">Simulerad krasch. Allt finns kvar.</p>
      <button class="system-button" data-en="Resume">Fortsätt</button>`, 'blue-screen');
    panel.querySelector('.system-button').onclick = () => panel.close();
    panel.addEventListener('keydown', event => {
      if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); panel.close(); }
    });
  }
  function bin() {
    if (document.querySelector('dialog:modal')) return;
    const panel = show(choose(...names.bin), `
      <p data-en="Three ideas that can stay in here.">Tre idéer som får ligga kvar här.</p>
      <details><summary>intro_final_final2.gif</summary><p data-en="A 45-second intro before you can read my CV. The Skip button took 46 seconds to load.">45 sekunders intro innan du får läsa mitt CV. Knappen Hoppa över tog 46 sekunder att ladda.</p></details>
      <details><summary>auto-dj.ini</summary><p data-en="Start Winamp at full volume on every visit. I think we’ll keep it silent.">Dra på Winamp på full volym när någon kommer in. Vi kör vidare utan ljud.</p></details>
      <details><summary>helgplaner.exe</summary><p data-en="Fit all my side projects into a single weekend. What could go wrong?">Kläm in alla sidoprojekt på en helg. Vad kan gå fel?</p>
        <button type="button" class="system-button" data-en="Simulate a crash">Simulera en krasch</button></details>`, 'idea-bin');
    panel.querySelector('.system-button').onclick = () => { panel.close(); blue(); };
  }
  window.addEventListener('portfolio-blue', blue);

  const notes = [
    ['.stockholm', 'assets/js/stockholm.js', 'En stad på 240 × 140 pixlar', 'A city in 240 × 140 pixels',
      'Vattnet är en spegling av husen. Jag läser av en pixelrad i taget, flyttar den lite i sidled och lägger till ljusreflexer. Samma hus står kvar när det blir natt.',
      'The water reflects the buildings. I take a row of pixels at a time, shift it sideways and add glints of light. When night falls, the houses stay put.'],
    ['.journal-stage', 'assets/js/worlds.js', 'Varför boken har webbadresser', 'Why the book has URLs',
      'Varje kapitel har en egen länk. Du kan skicka en sida till någon eller bläddra med bakåtknappen. De fyra kapitlen går att läsa även om JavaScript är avstängt.',
      'Every chapter has a link. You can share a page or turn back using your browser. The four chapters are readable even with JavaScript off.'],
    ['.projects-stage', 'arcade/leaderboard.mjs', 'Vem kör bilen en gång till?', 'Who drives the car again?',
      'När du skickar in en varvtid får servern också veta hur du styrde. Den kör om loppet med samma regler. Då går det att kontrollera tiden utan att spara en film.',
      'Submit a lap time and the server gets your steering inputs too. It reruns the lap with the same rules to check the time without a video.'],
    ['.resume-window', 'assets/js/resume.js', 'Ett CV, tre ingångar', 'One CV, three ways in',
      'Skriv V2 eller V3 i kommandofältet. Jag utgår från samma CV men lyfter fram olika delar. På papper får du ett vanligt CV. Terminalen får stanna på skärmen.',
      'Type V2 or V3 on the command line. Both draw on the same CV but highlight different work. The terminal stays on screen when you print.'],
    ['.contact-stage', 'assets/js/extras.js', 'Vem är online?', 'Who’s online?',
      'Boten i mIRC bor i den här fliken. Den har en handfull svar och kan prata med Winamp. Skriv /np när spelaren är igång så ser du vilken låt den spelar.',
      'The mIRC bot lives in this tab. It knows a handful of replies and talks to Winamp. Type /np while the player is running to see the current track.']
  ];
  function source() {
    if (document.querySelector('dialog:modal')) return;
    const [,file, title, english, sv, en] = notes.find(([selector]) => document.querySelector(selector));
    const panel = show(choose(...names.source), `<h3></h3><p></p><a target="_blank" rel="noopener noreferrer"></a>`, 'behind');
    text(panel.querySelector('h3'),title,english);
    text(panel.querySelector('p'),sv,en);
    panel.querySelector('a').href = 'https://github.com/joakimmoleni/portfolio/blob/main/' + file;
    panel.querySelector('a').textContent = file.split('/').pop() + ' · GitHub ↗';
  }

  const actions = {records, bin, source};
  for (const key of Object.keys(names)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.discover = key;
    button.innerHTML = '<img width="24" height="24" alt=""><span></span>';
    button.firstChild.src = './assets/images/' + key + '.svg';
    text(button.lastChild,...names[key]);
    menu.append(button);
    if (key === 'bin') document.querySelector('.desktop-shortcuts').append(button.cloneNode(true));
    if (key === 'source') {
      const control = document.createElement('button');
      control.type = 'button';
      control.dataset.discover = key;
      control.className = 'source-link';
      text(control, '</> Bakom sidan', '</> Behind the page');
      document.querySelector('.statusbar').lastElementChild.replaceWith(control);
    }
  }
  for (const button of document.querySelectorAll('[data-discover]')) {
    button.hidden = false;
    button.setAttribute('aria-haspopup','dialog');
    button.addEventListener('click', actions[button.dataset.discover]);
  }
  refresh();

  window.addEventListener('portfolio-mount', () => {
    if (document.querySelector('dialog:modal')) return;
    if (!hasDisk()) {
      show('A: / MOUNT', `<p data-en="Drive empty. Look between the pages in About me.">Ingen diskett. Leta mellan bladen i Om mig.</p><a href="./about.html" data-en="Open the book">Öppna boken</a>`);
      return;
    }
    const panel = show('JM07 · EDIT · ARCADE.COBOL(LAPS)', `
      <h3 data-en="Lap 100 vanished">Varv 100 försvann</h3>
      <p data-en="The counter must handle 0 to 999 laps. Change the field and test the boundary.">Räknaren ska klara 0 till 999 varv. Ändra fältet och testa gränsen.</p>
      <div class="listing"><label for="picture">000100 01 LAPS PIC</label>
        <select id="picture"><option>99</option><option>9</option><option>999</option></select>
        <code>VALUE 99.</code><code>000200 ADD 1 TO LAPS.</code></div>
      <button class="system-button" data-en="Run test">Kör test</button>
      <p role="status" aria-live="polite"></p>`, 'job-panel');
    const picture = panel.querySelector('select');
    const status = panel.querySelector('[role=status]');
    picture.onchange = () => { status.textContent = ''; };
    panel.querySelector('.system-button').onclick = () => {
      const digits = picture.value.length;
      if (digits === 3) {
        award('job');
        text(status,'RC=0000 · 099 → 100. Tre siffror räcker hela vägen till 999.','RC=0000 · 099 → 100. Three digits cover the full range up to 999.');
      } else if (digits === 2) {
        text(status,'RC=0008 · 99 → 00. Hundratalet får inte plats.','RC=0008 · 99 → 00. No room for the hundreds digit.');
      } else {
        text(status,'RC=0012 · Redan startvärdet 99 är för stort för en siffra.','RC=0012 · Even the initial value 99 needs more than one digit.');
      }
    };
  });

  // clean.html links back with ?from=web. Reading it once keeps shared links tidy.
  const arrival = new URL(location.href);
  if (arrival.searchParams.get('from') === 'web') {
    arrival.searchParams.delete('from');
    history.replaceState(history.state, '', arrival);
    window.dispatchEvent(new CustomEvent('portfolio-found', {detail: 'web'}));
  }
})();
