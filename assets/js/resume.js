(() => {
  'use strict';

  const resumeContent = document.getElementById('resumeContent');
  const resumeStatus = document.getElementById('resumeStatus');
  const langEnBtn = document.getElementById('langEnBtn');
  const langSvBtn = document.getElementById('langSvBtn');
  const query = new URLSearchParams(location.search);
  const storedLang = storageGet('resumeLang');
  const variantCache = new Map();
  const panelNames = ['profile', 'work', 'skills', 'education', 'projects'];
  let variantRequest = 0;
  let currentResumeData = null;
  let currentVariantId = null;
  let currentVariantMeta = null;
  let baseResumeData = null;
  let resumeVariants = [];
  let resumeLoadState = 'loading';
  let requestedVariant = null;
  let commandAwaitingData = false;
  let currentPanel = panelFromLocation();
  let resumeLang = ['en', 'sv'].includes(query.get('lang')) ? query.get('lang') : (storedLang === 'en' ? 'en' : 'sv');

  function escapeHtml(value) {
    return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
  }
  function t(object, field) {
    return resumeLang === 'sv' && object?.[`${field}_sv`] ? object[`${field}_sv`] : (object?.[field] || '');
  }
  function tArr(object, field) {
    const fieldName = resumeLang === 'sv' && Array.isArray(object?.[`${field}_sv`]) ? `${field}_sv` : field;
    return Array.isArray(object?.[fieldName]) ? object[fieldName] : [];
  }
  function labels() {
    return resumeLang === 'sv'
      ? { profile: 'Profil', work: 'Erfarenhet', skills: 'Kompetenser', education: 'Utbildning', projects: 'Utvalda projekt', coreStack: 'Kärnkompetens', languages: 'Språk', platforms: 'Plattformar och verktyg', focus: 'Områden', contact: 'Kontakt', sections: 'CV-avsnitt', empty: 'Projekten finns i portfolions projektarkiv.' }
      : { profile: 'Profile', work: 'Experience', skills: 'Skills', education: 'Education', projects: 'Selected projects', coreStack: 'Core skills', languages: 'Languages', platforms: 'Platforms and tools', focus: 'Areas', contact: 'Contact', sections: 'Resume sections', empty: 'Project descriptions are available in the portfolio.' };
  }
  function panelFromLocation() {
    if (location.hash?.startsWith('#job-')) return 'work';
    const panel = new URLSearchParams(location.search).get('panel');
    return panelNames.includes(panel) ? panel : 'menu';
  }
  function focusLinkedJob() {
    if (currentPanel !== 'work' || !location.hash?.startsWith('#job-')) return;
    const heading = document.getElementById(location.hash.slice(1));
    if (heading) {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    }
  }
  function syncResumeUrl(replace = false) {
    const next = new URL(location.href);
    next.searchParams.set('lang', resumeLang);
    if (currentVariantId) next.searchParams.set('focus', currentVariantId);
    else if (resumeLoadState !== 'loading') next.searchParams.delete('focus');
    if (currentPanel === 'menu') next.searchParams.delete('panel');
    else next.searchParams.set('panel', currentPanel);
    if (currentPanel !== 'work' && next.hash.startsWith('#job-')) next.hash = '';
    if (next.href !== location.href) history[replace ? 'replaceState' : 'pushState'](null, '', `${next.pathname}${next.search}${next.hash}`);
  }
  function setStatus(message, state = 'info') {
    resumeStatus.textContent = message;
    resumeStatus.dataset.state = state;
  }
  function variantStatus(variant) {
    return variant ? t(variant, 'description') : '';
  }
  function updateResumeStatus() {
    const swedish = resumeLang === 'sv';
    document.getElementById('btnExportPdf').disabled = resumeLoadState === 'loading';
    if (resumeLoadState === 'loading') {
      const target = t(requestedVariant, 'title') || (swedish ? 'CV' : 'resume');
      setStatus(swedish ? `Laddar ${target}…` : `Loading ${target}…`, 'loading');
    } else if (resumeLoadState === 'error') {
      if (!currentResumeData) {
        setStatus(swedish ? 'CV-data kunde inte laddas. Det sparade CV:t visas.' : 'Resume data could not be loaded. Showing the saved CV.', 'error');
      } else {
        const shown = t(currentVariantMeta, 'title');
        const fallback = shown
          ? (swedish ? `Visar fortfarande ${shown}.` : `Still showing ${shown}.`)
          : (swedish ? 'Grund-CV visas.' : 'Showing the base resume.');
        setStatus(`${t(requestedVariant, 'title') || 'CV'} ${swedish ? 'kunde inte laddas.' : 'could not be loaded.'} ${fallback}`, 'error');
      }
    } else {
      setStatus(variantStatus(currentVariantMeta) || (swedish ? 'Grund-CV visas.' : 'Showing the base resume.'), 'ready');
    }
    if (commandAwaitingData) {
      document.getElementById('commandFeedback').textContent = resumeLoadState === 'ready'
        ? (swedish ? 'CV:t är klart. Skriv kommandot igen.' : 'The resume is ready. Enter the command again.')
        : resumeStatus.textContent;
      if (resumeLoadState !== 'loading') commandAwaitingData = false;
    }
  }
  function updateDocumentTitle() {
    const title = t(currentVariantMeta, 'title');
    document.title = `${title ? `${title} · ` : ''}${resumeLang === 'sv' ? 'CV' : 'Resume'} — Joakim Moléni`;
  }
  function setResumeLang(lang, updateUrl = true) {
    resumeLang = lang === 'sv' ? 'sv' : 'en';
    PortfolioLanguage.apply(resumeLang);
    document.body.dataset.resumeLang = resumeLang;
    const english = resumeLang === 'en';
    langEnBtn.setAttribute('aria-pressed', String(english));
    langSvBtn.setAttribute('aria-pressed', String(!english));
    translateResumeShell(resumeLang);
    document.querySelectorAll('#variantList .tab-btn').forEach(button => {
      const variant = resumeVariants.find(item => item.id === button.dataset.variant);
      if (variant) {
        button.title = t(variant, 'description');
        button.textContent = t(variant, 'title');
      }
    });
    document.getElementById('commandFeedback').textContent = '';
    if (currentResumeData) {
      renderResume(currentResumeData);
    }
    updateResumeStatus();
    updateDocumentTitle();
    if (updateUrl) syncResumeUrl();
  }

  async function fetchJson(path) {
    const response = await fetch(path, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Failed to load ${path}: ${response.status}`);
    return response.json();
  }
  function normalizeVariants(variants) {
    return variants.map((variant, index) => ({
      id: variant.id || `variant-${index + 1}`,
      title: variant.title || variant.id,
      title_sv: variant.title_sv || variant.title || variant.id,
      description: variant.description || '',
      description_sv: variant.description_sv || variant.description || '',
      path: variant.path
    }));
  }
  function initVariants(variants) {
    const list = document.getElementById('variantList');
    list.replaceChildren();
    variants.forEach((variant, index) => {
      const button = document.createElement('button');
      button.className = 'tab-btn';
      button.type = 'button';
      button.id = `tab-${variant.id}`;
      button.dataset.variant = variant.id;
      button.dataset.number = `V${index + 1}`;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', 'resumeContent');
      button.setAttribute('aria-selected', 'false');
      button.setAttribute('tabindex', index === 0 ? '0' : '-1');
      button.title = t(variant, 'description');
      button.textContent = t(variant, 'title');
      button.addEventListener('click', () => selectVariant(variant.id));
      button.addEventListener('keydown', event => {
        const target = tabTarget(event, index, variants.length);
        if (target === null) return;
        list.children[target].focus();
        selectVariant(variants[target].id);
      });
      list.appendChild(button);
    });
  }
  function tabTarget(event, index, length) {
    if (event.altKey || event.ctrlKey || event.metaKey) return null;
    const targets = { ArrowRight: (index + 1) % length, ArrowLeft: (index + length - 1) % length, Home: 0, End: length - 1 };
    if (!(event.key in targets)) return null;
    event.preventDefault();
    return targets[event.key];
  }
  function mergeResumeData(baseData, overrideData) {
    return {
      ...baseData, ...overrideData,
      personal: { ...baseData.personal, ...overrideData.personal },
      skills: { ...baseData.skills, ...overrideData.skills },
      experience: overrideData.experience || baseData.experience.map(job => ({
        ...job, ...overrideData.experienceOverrides?.[job.id]
      }))
    };
  }
  function selectPanel(panel, updateUrl = true) {
    if ((panel !== 'menu' && !panelNames.includes(panel)) || !document.getElementById(`resume-${panel}`)) return false;
    currentPanel = panel;
    const menu = panel === 'menu';
    const swedish = resumeLang === 'sv';
    document.body.dataset.resumePanel = panel;
    document.getElementById('resume-menu').hidden = !menu;
    document.getElementById('resumePanelId').textContent = `JM0${panelNames.indexOf(panel) + 1}`;
    document.getElementById('resumePanelTitle').textContent = menu
      ? (swedish ? 'CV — HUVUDMENY' : 'RESUME — PRIMARY OPTION MENU')
      : `${swedish ? 'CV' : 'RESUME'} / ${labels()[panel].toUpperCase()}`;
    document.getElementById('resumePanelMode').textContent = menu ? 'MENU' : 'BROWSE';
    document.getElementById('resumeCommandLabel').textContent = menu ? 'Option' : 'Command';
    document.getElementById('resumeBackLabel').textContent = menu ? (swedish ? 'Avsluta' : 'Exit') : (swedish ? 'Meny' : 'Menu');
    document.getElementById('resumeSessionInfo').textContent = `${resumeLang.toUpperCase()} / ${(t(currentVariantMeta, 'title') || (swedish ? 'Grund-CV' : 'Base resume')).toLocaleUpperCase()}`;
    document.querySelectorAll('.resume-panel').forEach(section => { section.hidden = section.dataset.panel !== panel; });
    document.querySelectorAll('.section-tab').forEach(button => {
      const selected = button.dataset.panel === panel;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    if (updateUrl) syncResumeUrl();
    return true;
  }
  async function selectVariant(variantId, updateUrl = true) {
    const variant = resumeVariants.find(item => item.id === variantId);
    if (!variant) return;
    const request = ++variantRequest;
    requestedVariant = variant;
    resumeLoadState = 'loading';
    resumeContent.setAttribute('aria-busy', 'true');
    updateResumeStatus();
    let merged = baseResumeData;
    try {
      if (variant.path) {
        if (!variantCache.has(variant.id)) variantCache.set(variant.id, await fetchJson(variant.path));
        merged = mergeResumeData(baseResumeData, variantCache.get(variant.id));
      }
    } catch (error) {
      if (request !== variantRequest) return;
      console.error(`Could not load resume variant ${variant.id}.`, error);
      if (!currentResumeData) {
        currentResumeData = baseResumeData || {};
        currentVariantId = null;
        currentVariantMeta = null;
        document.body.dataset.resumeVariant = 'base';
        renderResume(currentResumeData);
      }
      resumeLoadState = 'error';
      resumeContent.setAttribute('aria-busy', 'false');
      updateResumeStatus();
      updateDocumentTitle();
      syncResumeUrl(true);
      return false;
    }
    if (request !== variantRequest) return;
    currentResumeData = merged;
    currentVariantId = variant.id;
    currentVariantMeta = variant;
    document.body.dataset.resumeVariant = variant.id;
    document.querySelectorAll('#variantList .tab-btn').forEach(button => {
      const selected = button.dataset.variant === variant.id;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    resumeContent.setAttribute('role', 'tabpanel');
    resumeContent.setAttribute('aria-labelledby', `tab-${variant.id}`);
    renderResume(merged);
    resumeLoadState = 'ready';
    resumeContent.setAttribute('aria-busy', 'false');
    updateResumeStatus();
    storageSet('resumeVariant', variant.id);
    updateDocumentTitle();
    if (updateUrl) syncResumeUrl();
    return true;
  }

  function renderListSection(label, values) {
    if (!values.length) return '';
    return `<section><h3 class="resume-section-title">${escapeHtml(label)}</h3><ul class="skill-list">${values.map(value => `<li class="skill-item"><span class="skill-bullet" aria-hidden="true">›</span>${escapeHtml(value)}</li>`).join('')}</ul></section>`;
  }
  function renderResume(data) {
    const focused = resumeContent.contains(document.activeElement) ? document.activeElement : null;
    const { personal = {}, experience = [], skills = {}, education = [], projects = [] } = data || {};
    const l = labels();
    const swedish = resumeLang === 'sv';
    const contacts = [];
    if (t(personal, 'location')) contacts.push(`<dt>${swedish ? 'Ort' : 'Location'}</dt><dd>${escapeHtml(t(personal, 'location'))}</dd>`);
    if (personal.email) contacts.push(`<dt>${swedish ? 'E-post' : 'Email'}</dt><dd><a href="mailto:${escapeHtml(personal.email)}">${escapeHtml(personal.email)}</a></dd>`);
    const profiles = [];
    if (personal.github) profiles.push(`<a href="https://${escapeHtml(personal.github)}" target="_blank" rel="noopener noreferrer"><span class="contact-screen-value">GitHub</span><span class="contact-print-value">${escapeHtml(personal.github)}</span></a>`);
    if (personal.linkedin) profiles.push(`<a href="https://${escapeHtml(personal.linkedin)}" target="_blank" rel="noopener noreferrer"><span class="contact-screen-value">LinkedIn</span><span class="contact-print-value">${escapeHtml(personal.linkedin)}</span></a>`);
    if (profiles.length) contacts.push(`<dt>${swedish ? 'Länkar' : 'Links'}</dt><dd class="contact-profiles">${profiles.join('')}</dd>`);
    const experienceHtml = experience.map((job, index) => `
      <article class="job">
        <span class="job-number no-print" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
        <div class="job-header"><h3 class="job-company"${job.id ? ` id="job-${escapeHtml(job.id)}" tabindex="-1"` : ''}>${escapeHtml(t(job, 'company'))}</h3><span class="job-years">${escapeHtml(t(job, 'years'))}</span></div>
        <p class="job-position">${escapeHtml(t(job, 'role'))}</p>
        <ul class="job-highlights">${tArr(job, 'highlights').map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
      </article>`).join('');
    const educationHtml = education.map(item => `<div class="education-item"><h3 class="education-school">${escapeHtml(item.school)}${t(item, 'degree') ? ` — ${escapeHtml(t(item, 'degree'))}` : ''}</h3><p class="education-years">${escapeHtml(t(item, 'years'))}</p></div>`).join('');
    const projectsHtml = projects.map(project => `<article class="resume-project-item"><h3 class="resume-project-name">${escapeHtml(t(project, 'name'))}</h3><p class="resume-project-description">${escapeHtml(t(project, 'description'))}</p>${project.tech?.length ? `<p class="resume-project-tech">${project.tech.map(escapeHtml).join(' · ')}</p>` : ''}${project.url?.startsWith('./projects.html#') ? `<p class="resume-project-link"><a href="${escapeHtml(project.url)}">${swedish ? 'Läs om arbetet' : 'Read about the work'}</a></p>` : ''}</article>`).join('');
    const panels = [
      { id: 'profile', content: `<p class="profile-text">${escapeHtml(t(data, 'profile'))}</p><div class="resume-summary">${renderListSection(l.coreStack, tArr(data, 'coreStack'))}</div>` },
      { id: 'work', content: experienceHtml },
      { id: 'skills', content: `<div class="resume-skills-grid">${renderListSection(l.languages, tArr(skills, 'languages'))}${renderListSection(l.platforms, tArr(skills, 'platforms'))}${renderListSection(l.focus, tArr(skills, 'concepts'))}</div>` },
      { id: 'education', content: educationHtml },
      { id: 'projects', content: projectsHtml || `<p>${l.empty}</p><p class="resume-project-link"><a href="./projects.html">${swedish ? 'Se projekt i portfolion' : 'View projects in the portfolio'} →</a></p>`, empty: !projects.length }
    ];
    const descriptions = swedish
      ? ['Bakgrund och riktning', 'Roller och uppdrag', 'Teknik och verksamhet', 'Studier', 'Utvalda arbeten']
      : ['Background and direction', 'Roles and assignments', 'Technology and business', 'Studies', 'Selected work'];
    const menuField = (label, value) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`;
    resumeContent.innerHTML = `
      <section class="resume-primary-menu no-print" id="resume-menu" aria-label="${swedish ? 'Huvudmeny' : 'Primary option menu'}" tabindex="0" hidden>
        <nav class="resume-menu-options" aria-label="${l.sections}">${panels.map((panel, index) => `<button type="button" class="resume-menu-option" data-open-panel="${panel.id}"><span class="menu-number">${index + 1}</span><span class="menu-option-label">${panel.id === 'projects' ? (swedish ? 'Projekt' : 'Projects') : l[panel.id]}</span><span class="menu-option-description">${descriptions[index]}</span></button>`).join('')}</nav>
        <aside class="resume-menu-info"><dl>${menuField(swedish ? 'Namn' : 'Name', personal.name)}${menuField(swedish ? 'Ort' : 'Location', t(personal, 'location'))}${menuField(swedish ? 'Språk' : 'Language', swedish ? 'Svenska' : 'English')}${menuField(swedish ? 'CV-profil' : 'CV focus', t(currentVariantMeta, 'title') || (swedish ? 'Grund-CV' : 'Base resume'))}${menuField(swedish ? 'Läge' : 'Mode', swedish ? 'Läsning' : 'Read only')}</dl><p class="resume-menu-intro">${escapeHtml(t(personal, 'title'))}<br>${swedish ? 'Teknik, system och verksamhet.' : 'Technology, systems and business.'}</p></aside>
      </section>
      <header class="resume-head">
        <div class="resume-identity"><span class="resume-field-label no-print" aria-hidden="true">${swedish ? 'Namn' : 'Name'}</span><h1 class="resume-name">${escapeHtml(personal.name)}</h1><span class="resume-field-label no-print" aria-hidden="true">${swedish ? 'Inriktning' : 'Focus'}</span><p class="resume-title">${escapeHtml(t(personal, 'title'))}</p></div>
        <dl class="resume-head__contact" aria-label="${l.contact}">${contacts.join('')}</dl>
      </header>
      <div class="resume-section-menu no-print"><span class="resume-field-label" id="resumeSectionsLabel">${swedish ? 'Avsnitt' : 'Sections'}</span><div class="resume-section-tabs" role="tablist" aria-labelledby="resumeSectionsLabel">${panels.map((panel, index) => `<button class="section-tab" id="section-tab-${panel.id}" type="button" role="tab" data-panel="${panel.id}" data-number="${index + 1}" aria-selected="false" aria-controls="resume-${panel.id}" tabindex="-1">${l[panel.id]}</button>`).join('')}</div></div>
      ${panels.map(panel => `<section class="resume-panel" id="resume-${panel.id}" data-panel="${panel.id}" data-empty="${Boolean(panel.empty)}" role="tabpanel" aria-labelledby="section-tab-${panel.id}" tabindex="0" hidden><div class="panel-heading"><h2 class="resume-section-title">${l[panel.id]}</h2></div>${panel.content}</section>`).join('')}`;
    const buttons = [...resumeContent.querySelectorAll('.section-tab')];
    buttons.forEach((button, index) => {
      button.addEventListener('click', () => selectPanel(button.dataset.panel));
      button.addEventListener('keydown', event => {
        const target = tabTarget(event, index, buttons.length);
        if (target === null) return;
        buttons[target].focus();
        selectPanel(buttons[target].dataset.panel);
      });
    });
    resumeContent.querySelectorAll('[data-open-panel]').forEach(button => {
      button.addEventListener('click', () => { selectPanel(button.dataset.openPanel); revealCurrentPanel(); });
    });
    PortfolioLanguage.localLinks(resumeContent);
    selectPanel(currentPanel, false);
    if (focused && focused !== resumeContent) {
      let target = focused.matches('.section-tab')
        ? document.getElementById(`section-tab-${currentPanel}`)
        : focused.id ? document.getElementById(focused.id)
          : [...resumeContent.querySelectorAll('a')].find(link => link.getAttribute('href') === focused.getAttribute('href'));
      if (!target || target.closest('[hidden]')) target = document.getElementById(`resume-${currentPanel}`);
      target.focus({ preventScroll: true });
    }
  }

  function showHelp() {
    const help = document.getElementById('resumeHelp');
    const showing = help.hidden;
    help.hidden = !showing;
    document.querySelectorAll('[data-resume-command="help"]').forEach(button => button.setAttribute('aria-expanded', String(!help.hidden)));
    (showing ? help : document.getElementById('resumeCommand')).focus();
  }
  function revealCurrentPanel(focusCommand = false) {
    const panel = document.getElementById(`resume-${currentPanel}`);
    const target = focusCommand ? document.getElementById('resumeCommand') : panel;
    target.focus({ preventScroll: true });
    const bounds = target.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) target.scrollIntoView({ block: 'start' });
  }
  function returnToMenu() {
    if (currentPanel === 'menu') location.href = './index.html?lang=' + resumeLang;
    else if (selectPanel('menu')) revealCurrentPanel(true);
  }
  function toggleOptions() {
    const options = document.getElementById('resumeOptions');
    options.hidden = !options.hidden;
    document.querySelectorAll('[data-resume-command="options"]').forEach(button => button.setAttribute('aria-expanded', String(!options.hidden)));
    if (!options.hidden) (document.querySelector('#variantList .tab-btn[aria-selected="true"]') || options).focus();
    else document.getElementById('resumeCommand').focus();
  }
  async function runCommand(raw) {
    const command = raw.trim().toLowerCase().replace(/^=([1-5x])$/, '$1');
    const feedback = document.getElementById('commandFeedback');
    feedback.textContent = '';
    commandAwaitingData = false;
    if (!command) return;
    if (command === 'mount' || command === 'mount a:') {
      window.dispatchEvent(new Event('portfolio-mount'));
      return;
    }
    if (command === 'submit' || command === 'sub') {
      feedback.textContent = 'JM00007I  JOB00007  RC=0000  ·  ' +
        (resumeLang === 'sv' ? 'Start → Kör… → starfield.scr' : 'Start → Run… → starfield.scr');
      return;
    }
    if (command === 'time' || command === 'tso time') {
      const now = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
      feedback.textContent = 'TIME ' + now.format(new Date()) + '  STOCKHOLM';
      return;
    }
    if (command === 'help' || command === '?') { showHelp(); return; }
    if (command === 'options' || command === 'inriktning') { toggleOptions(); return; }
    if (command === 'print' || command === 'pdf') {
      if (resumeLoadState === 'loading') {
        commandAwaitingData = true;
        feedback.textContent = resumeLang === 'sv'
          ? 'CV:t laddas. Vänta tills det är klart och skriv print igen.'
          : 'The resume is loading. Wait for it to finish, then type print again.';
      }
      else window.print();
      return;
    }
    if (command === 'home' || command === 'exit' || command === 'x') { location.href = './index.html?lang=' + resumeLang; return; }
    if (command === 'end' || command === 'back') { returnToMenu(); return; }
    if (command === 'en' || command === 'sv') { setResumeLang(command); return; }
    const aliases = { meny: 'menu', profil: 'profile', experience: 'work', erfarenhet: 'work', kompetenser: 'skills', utbildning: 'education', projekt: 'projects' };
    const panel = /^[1-5]$/.test(command) ? panelNames[Number(command) - 1] : aliases[command] || command;
    if (!currentResumeData && (panel === 'menu' || panelNames.includes(panel) || /^v[123]$/.test(command))) {
      commandAwaitingData = resumeLoadState === 'loading';
      feedback.textContent = resumeStatus.textContent;
      return;
    }
    if (/^v[123]$/.test(command)) {
      const variant = resumeVariants[Number(command.slice(1)) - 1];
      if (variant) {
        const origin = document.activeElement;
        const selected = await selectVariant(variant.id);
        if (document.activeElement === origin) {
          if (selected) revealCurrentPanel(true);
          else if (selected === false) feedback.textContent = resumeStatus.textContent;
        }
        return;
      }
    }
    if (selectPanel(panel)) { revealCurrentPanel(true); return; }
    feedback.textContent = resumeLang === 'sv' ? `Okänt kommando: ${raw}. Skriv help för att se valen.` : `Unknown command: ${raw}. Type help to see the options.`;
  }

  async function loadResume() {
    try {
      updateResumeStatus();
      const base = await fetchJson('./assets/data/resume-data.json');
      baseResumeData = base;
      resumeVariants = normalizeVariants(base.variants || []);
      if (resumeVariants.length) {
        initVariants(resumeVariants);
        const requested = new URLSearchParams(location.search).get('focus') || storageGet('resumeVariant');
        const selected = resumeVariants.find(variant => variant.id === requested) || resumeVariants[0];
        await selectVariant(selected.id, false);
      } else {
        currentResumeData = base;
        currentVariantId = null;
        currentVariantMeta = null;
        resumeLoadState = 'ready';
        renderResume(base);
        updateResumeStatus();
      }
      syncResumeUrl(true);
    } catch (error) {
      console.error('Could not load resume data.', error);
      resumeLoadState = 'error';
      resumeContent.setAttribute('aria-busy', 'false');
      updateResumeStatus();
    }
    if (document.activeElement === document.body || document.activeElement.id === location.hash?.slice(1)) focusLinkedJob();
  }

  setResumeLang(resumeLang, false);
  document.querySelectorAll('[data-requires-js]').forEach(element => { element.hidden = false; });
  if (document.activeElement === document.body && !location.hash) {
    document.getElementById('resumeCommand').focus({ preventScroll: true });
  }
  langEnBtn.addEventListener('click', () => setResumeLang('en'));
  langSvBtn.addEventListener('click', () => setResumeLang('sv'));
  document.getElementById('btnExportPdf').addEventListener('click', () => runCommand('print'));
  document.querySelectorAll('[data-resume-command]').forEach(button => button.addEventListener('click', () => runCommand(button.dataset.resumeCommand)));
  // Like the chat, recall recent commands without saving a visitor's input to disk.
  const commands = [];
  let cursor = 0, draft = '';
  document.getElementById('resumeCommand').addEventListener('keydown', event => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !commands.length) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const input = event.target;
    if (cursor === commands.length) draft = input.value;
    cursor = Math.max(0, Math.min(commands.length, cursor + (event.key === 'ArrowUp' ? -1 : 1)));
    input.value = commands[cursor] ?? draft;
    input.setSelectionRange(input.value.length, input.value.length);
  });
  document.getElementById('resumeCommandForm').addEventListener('submit', event => {
    event.preventDefault();
    const input = document.getElementById('resumeCommand');
    const command = input.value.trim();
    if (command && command !== commands.at(-1)) commands.push(command);
    if (commands.length > 20) commands.shift();
    cursor = commands.length;
    runCommand(input.value);
    input.value = '';
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || document.querySelector('dialog:modal')) return;
    if (event.target.closest('.extras-window') || document.querySelector('.resume-window[hidden], #desktop-calendar:not([hidden])')) return;
    const field = event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
    if (field && field !== document.getElementById('resumeCommand')) return;
    if (event.key === 'F1') { event.preventDefault(); showHelp(); }
    if (event.key === 'F3' && (!field || !field.value.trim())) { event.preventDefault(); returnToMenu(); }
  });
  window.addEventListener('popstate', async () => {
    const currentQuery = new URLSearchParams(location.search);
    currentPanel = panelFromLocation();
    setResumeLang(['en', 'sv'].includes(currentQuery.get('lang')) ? currentQuery.get('lang') : resumeLang, false);
    const selected = resumeVariants.find(variant => variant.id === currentQuery.get('focus')) || resumeVariants[0];
    const origin = document.activeElement;
    if (!selected) return;
    const result = await selectVariant(selected.id, false);
    const focused = document.activeElement;
    if (result !== undefined && (focused === origin || (origin.id && focused.id === origin.id))) focusLinkedJob();
  });
  loadResume();
})();
