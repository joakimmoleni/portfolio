// The published fallback is ordinary HTML, including when the JSON request fails.
import { readFile, writeFile } from 'node:fs/promises';
import { cleanRegions, currentMonth, fillRegions } from './clean-regions.mjs';

const page = new URL('../resume.html', import.meta.url);
const html = await readFile(page, 'utf8');
const cv = JSON.parse(await readFile(new URL('../assets/data/resume-data.json', import.meta.url), 'utf8'));
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
function copy(tag, sv, en, attributes = '') {
  const translation = sv === en ? '' : ' data-en="' + escape(en) + '"';
  return `<${tag}${attributes}${translation}>${escape(sv)}</${tag}>`;
}
function list(sv, en) {
  // Translations can have different paragraph or bullet counts.
  return Array.from({length: Math.max(sv.length, en.length)}, (_, i) =>
    copy('li', sv[i] || '', en[i] || '')).join('');
}
function renderJob(job) {
  const dates = job.years ? copy('span', job.years_sv || job.years, job.years, ' class="job-years"') : '';
  const heading = copy('h3', job.company_sv || job.company, job.company, ` class="job-company" id="job-${escape(job.id)}" tabindex="-1"`);
  const role = copy('p', job.role_sv || job.role, job.role, ' class="job-position"');
  return `            <article class="job"><div class="job-header">${heading}${dates}</div>${role}<ul class="job-highlights">${list(job.highlights_sv || job.highlights, job.highlights)}</ul></article>`;
}

const person = cv.personal;
const svProfile = cv.profile_sv.split(/\n\s*\n/);
const enProfile = cv.profile.split(/\n\s*\n/);
const paragraphs = Array.from({length: Math.max(svProfile.length, enProfile.length)}, (_, i) =>
  copy('p', svProfile[i] || '', enProfile[i] || '')).join('');
const body = [
  `<h1>${escape(person.name)}</h1>`,
  copy('p', person.title_sv, person.title),
  `<p>${copy('span', person.location_sv, person.location)} · <a href="mailto:${escape(person.email)}">${escape(person.email)}</a> · <a href="https://${escape(person.linkedin)}">LinkedIn</a> · <a href="https://${escape(person.github)}">GitHub</a></p>`,
  `<section><h2 data-en="Profile">Profil</h2>${paragraphs}</section>`,
  `<section><h2 data-en="Experience">Erfarenhet</h2>\n${cv.experience.map(renderJob).join('\n')}\n          </section>`,
  `<section><h2 data-en="Core skills">Kärnkompetens</h2><ul>${list(cv.coreStack_sv, cv.coreStack)}</ul></section>`,
  `<section><h2 data-en="Education">Utbildning</h2>${cv.education.map(item => copy('p', item.school + ' — ' + (item.degree_sv || item.degree), item.school + ' — ' + item.degree) + copy('p', item.years_sv || item.years, item.years)).join('')}</section>`,
  '<section><h2 data-en="Selected work">Utvalda arbeten</h2><p><a href="./projects.html" data-en="Explore the project archive.">Se några av arbetena i projektarkivet.</a></p></section>'
].map(line => '          ' + line).join('\n');

const region = /(?<=<!-- resume-fallback:start -->\n)[\s\S]*?(?=\n        <!-- resume-fallback:end -->)/;
if (!region.test(html)) throw new Error('Missing fallback markers in resume.html');
const next = html.replace(region, () => body);
if (next !== html) {
  if (process.argv.includes('--check')) throw new Error('Fallback CV is outdated. Run npm run cv:sync.');
  await writeFile(page, next);
}

// Shareable documents without scripts, one per language. They are generated from
// the same public JSON, so role text, dates and links cannot drift apart.
const plain = {
  en: { file: 'resume-en.html', profile: enProfile, title: 'English CV', other: ['resume-sv.html', 'sv', 'På svenska'],
    description: 'Read Joakim Moléni’s English CV: software engineering, mainframe and developer experience.',
    labels: ['Profile', 'Experience', 'Core skills', 'Education', 'Selected work'],
    interactive: 'Interactive CV', platform: 'Selected work: SEB developer platform', archive: 'Explore the project archive',
    print: 'Print or save as PDF from your browser’s print menu.' },
  sv: { file: 'resume-sv.html', profile: svProfile, title: 'CV på svenska', other: ['resume-en.html', 'en', 'In English'],
    description: 'Joakim Molénis CV på svenska: mjukvaruutveckling, stordator och utvecklarverktyg.',
    labels: ['Profil', 'Erfarenhet', 'Kärnkompetens', 'Utbildning', 'Utvalda arbeten'],
    interactive: 'Interaktivt CV', platform: 'Utvalt arbete: utvecklarplattformen på SEB', archive: 'Fler arbeten',
    print: 'Skriv ut eller spara som PDF från webbläsarens utskriftsmeny.' }
};
function plainPage(lang) {
  const page = plain[lang];
  const pick = (item, key) => (lang === 'sv' && item[key + '_sv']) || item[key];
  const [profile, experience, skills, education, selected] = page.labels;
  const jobs = cv.experience.map(job => {
    const dates = job.years ? ` <span class="dates">(${escape(pick(job, 'years'))})</span>` : '';
    return `    <article>
      <h3 id="job-${escape(job.id)}">${escape(pick(job, 'company'))}${dates}</h3>
      <p class="role">${escape(pick(job, 'role'))}</p>
      <ul>${pick(job, 'highlights').map(item => `<li>${escape(item)}</li>`).join('')}</ul>
    </article>`;
  }).join('\n');
  return `<!DOCTYPE html>
<!-- Generated by npm run cv:sync. Edit assets/data/resume-data.json. -->
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(person.name)} | ${page.title}</title>
  <meta name="description" content="${escape(page.description)}">
  <link rel="canonical" href="https://portfolio.moleni.se/${page.file}">
  <link rel="alternate" hreflang="${page.other[1]}" href="https://portfolio.moleni.se/${page.other[0]}">
  <link rel="icon" href="./favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="./assets/css/resume-plain.css">
</head>
<body>
  <nav aria-label="Portfolio">
    <a href="./index.html?lang=${lang}">Portfolio</a>
    <a href="./resume.html?lang=${lang}">${page.interactive}</a>
    <a href="./${page.other[0]}" lang="${page.other[1]}" hreflang="${page.other[1]}">${page.other[2]}</a>
  </nav>
  <main>
    <header>
      <h1>${escape(person.name)}</h1>
      <p class="subtitle">${escape(pick(person, 'title'))} · ${escape(pick(person, 'location'))}</p>
      <p class="contact"><a href="mailto:${escape(person.email)}">${escape(person.email)}</a> · <a href="https://${escape(person.linkedin)}">LinkedIn</a> · <a href="https://${escape(person.github)}">GitHub</a></p>
    </header>
    <section>
      <h2>${profile}</h2>
      ${page.profile.map(item => `<p>${escape(item)}</p>`).join('\n      ')}
    </section>
    <section>
      <h2>${experience}</h2>
${jobs}
    </section>
    <section>
      <h2>${skills}</h2>
      <ul>${pick(cv, 'coreStack').map(item => `<li>${escape(item)}</li>`).join('')}</ul>
    </section>
    <section>
      <h2>${education}</h2>
      <ul>${cv.education.map(item => `<li>${escape(item.school)} · ${escape(pick(item, 'degree'))}${item.years ? ` (${escape(pick(item, 'years'))})` : ''}</li>`).join('')}</ul>
    </section>
    <section class="selected">
      <h2>${selected}</h2>
      <p><a href="./projects.html?lang=${lang}#seb">${page.platform}</a></p>
      <p><a href="./projects.html?lang=${lang}">${page.archive}</a></p>
    </section>
  </main>
  <footer>${page.print}</footer>
</body>
</html>
`;
}
for (const lang of Object.keys(plain)) {
  const target = new URL('../' + plain[lang].file, import.meta.url);
  const wanted = plainPage(lang);
  const current = await readFile(target, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  if (current === wanted) continue;
  if (process.argv.includes('--check')) throw new Error(plain[lang].file + ' is outdated. Run npm run cv:sync.');
  await writeFile(target, wanted);
}

// The web page version borrows from the CV, the project page and the desktop.
const clean = new URL('../clean.html', import.meta.url);
const [cleanHtml, projects, index] = await Promise.all(
  [clean, new URL('../projects.html', import.meta.url), new URL('../index.html', import.meta.url)].map(file => readFile(file, 'utf8')));
const checking = process.argv.includes('--check');
// "Now" moves by itself. A check compares with the month the page was written, so
// a new month alone never fails it. clean.js brings the axis up to date for visitors.
const axis = cleanHtml.match(/--now:(\d+)" data-first="(\d+)"/);
const now = checking && axis ? Number(axis[1]) + Number(axis[2]) : currentMonth();
const cleanNext = fillRegions(cleanHtml, cleanRegions({ cv, projects, index, now }));
if (cleanNext !== cleanHtml) {
  if (checking) throw new Error('clean.html is outdated. Run npm run cv:sync.');
  await writeFile(clean, cleanNext);
}
