// clean.html repeats what the CV data, the project page and the desktop already say.
// These functions write those parts, so there is one place to edit each sentence.
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// Text lifted from another page is already escaped; text from the JSON is not.
const markup = (tag, sv, en, attributes = '') =>
  `<${tag}${attributes}${en === undefined || en === sv ? '' : ` data-en="${en}"`}>${sv}</${tag}>`;
const copy = (tag, sv, en, attributes) => markup(tag, escape(sv), escape(en), attributes);
const both = (item, key) => [item[key + '_sv'] || item[key], item[key]];
const pairs = (sv, en) => Array.from({ length: Math.max(sv.length, en.length) }, (_, i) => [sv[i] || '', en[i] || '']);

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthOf = date => date.getUTCFullYear() * 12 + date.getUTCMonth();

// "Aug 2024 – Present", "2020–2021" and "2016" become [first month, month after the last].
// An ongoing job has no end. A bare year covers all of it, which the page says out loud.
export function parseYears(years) {
  const [from, to = from] = years.split('–').map(part => part.trim());
  const read = (text, end) => {
    const match = text.match(/^(?:([A-Z][a-z]{2}) )?(\d{4})$/);
    const month = match?.[1] ? months.indexOf(match[1].toLowerCase()) : end ? 11 : 0;
    if (!match || month < 0) throw new Error(`Cannot place "${years}" on the time axis`);
    return match[2] * 12 + month + (end ? 1 : 0);
  };
  return [read(from, false), to === 'Present' ? null : read(to, true)];
}

// What the work was about, since a title alone makes a high-voltage cable sound like
// administration. The third value is a shorter name where the full one won't fit a phone.
const subjects = {
  seb: ['Utvecklarplattform', 'Developer platform'],
  handelsbanken: ['COBOL', 'COBOL'],
  fragsheet: ['Webb och ML', 'Web and ML'],
  education: ['Frontendutbildning', 'Frontend programme'],
  postnord: ['Returer', 'Returns', 'PostNord'],
  'svea-solar': ['B2B-försäljning', 'B2B sales'],
  'cell-solar': ['Solenergi', 'Solar energy', 'Cell Solar'],
  lindenbaum: ['Kedjekunder', 'Chain customers', 'Lindenbaum'],
  pinevision: ['Hemsidor', 'Websites'],
  ericsson: ['Högspänningskabel', 'High-voltage cable'],
  'genom-historien': ['Scenproduktion', 'Stage production', 'Genom Historien'],
  paf: ['Administration', 'Administration']
};

export function career(cv, now) {
  const steps = [
    ...cv.experience.map(job => ({ id: job.id, href: '#job-' + job.id, name: job.company, item: job })),
    ...cv.education.map(item => ({ id: 'education', href: '#education', name: item.school, item }))
  ].map(step => {
    const [from, to] = parseYears(step.item.years);
    if (!subjects[step.id]) throw new Error(`Give ${step.id} a subject in scripts/clean-regions.mjs`);
    return { ...step, from, to };
  }).sort((a, b) => b.from - a.from);
  const first = Math.min(...steps.map(step => step.from));
  const length = now - first;
  const rows = steps.map(({ id, href, name, item, from, to }) => {
    // The label goes where there is room for it.
    const side = ((to ?? now) - first) / length > .66 ? 'before' : 'after';
    const place = `--from:${from - first}` + (to === null ? '' : `;--to:${to - first}`);
    const kind = to === null ? ' now' : id === 'education' ? ' study' : '';
    const [sv, en, short = name] = subjects[id];
    return `          <li><a class="${side}${kind}" style="${place}" href="${href}"><span class="label">${copy('b', sv, en)} <span>${escape(short)}</span> ${copy('span', ...both(item, 'years'), ' class="dates"')}</span></a></li>`;
  });
  const ticks = [];
  for (let at = first; now - at >= 36; at += 60) ticks.push(`<span style="--at:${at - first}">${at / 12}</span>`);
  return [
    `        <ol class="career" style="--now:${length}" data-first="${first}">`,
    ...rows,
    '        </ol>',
    `        <p class="axis" style="--now:${length}" aria-hidden="true">${ticks.join('')}<span class="today" data-en="now">nu</span></p>`
  ].join('\n');
}
export const currentMonth = (date = new Date()) => monthOf(date) + 1;

// The project page is hand-written HTML in one consistent form: <h3> and <p> carry
// Swedish text and data-en. Anything else is a reason to stop, not to guess.
function texts(html, source) {
  return [...html.matchAll(/<(h2|h3|p|summary)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map(([, tag, attributes, sv]) => {
    if (sv.includes('<')) throw new Error(`${source}: expected plain text in <${tag}>, found ${sv.slice(0, 60)}`);
    return { tag, attributes, sv, en: attributes.match(/\sdata-en="([^"]*)"/)?.[1] ?? sv };
  });
}
export function readCase(html, id) {
  const article = html.match(new RegExp(`<article\\b[^>]*\\sid="${id}"[\\s\\S]*?</article>`))?.[0];
  if (!article) throw new Error(`projects.html: no article #${id}`);
  const heading = texts(article.match(/<h2\b[\s\S]*?<\/h2>/)?.[0] || '', id)[0];
  const lead = texts(article.match(/<p class="project-lead"[\s\S]*?<\/p>/)?.[0] || '', id)[0];
  const sections = [...article.matchAll(/<section>[\s\S]*?<\/section>|<div class="project-outcome">[\s\S]*?<\/div>/g)].map(([block]) => {
    const [title, ...paragraphs] = texts(block, id);
    if (title?.tag !== 'h3' || !paragraphs.length) throw new Error(`projects.html #${id}: expected a heading and text`);
    return { title, paragraphs };
  });
  if (!heading || !lead || !sections.length) throw new Error(`projects.html #${id}: heading, lead or sections missing`);
  // "SEB · Utvecklarplattform" is a window title. In running text it needs a preposition.
  const [svName, svWork] = heading.sv.split(' · ');
  const [enName, enWork] = heading.en.split(' · ');
  if (svWork) heading.sv = `${svWork} på ${svName}`;
  if (enWork) heading.en = `${enWork} at ${enName}`;
  return { id, heading, lead, sections };
}
const line = (tag, text, attributes) => markup(tag, text.sv, text.en, attributes);
const caseIds = ['fragsheet', 'cell-solar', 'pinevision', 'genom-historien'];

function leadCase(html) {
  const { id, heading, lead, sections } = readCase(html, 'seb');
  return `      <article class="lead-case" id="${id}">
        ${line('h2', heading)}
        ${line('p', lead, ' class="lead"')}
        <div class="decisions">
${sections.map(({ title, paragraphs }) => `          <section>${line('h3', title)}${paragraphs.map(text => line('p', text)).join('')}</section>`).join('\n')}
        </div>
      </article>`;
}
function otherCases(html) {
  return caseIds.map(caseId => {
    const { id, heading, lead, sections } = readCase(html, caseId);
    return `        <article class="entry" id="${id}">
          ${line('h3', heading)}
          <div>
            ${line('p', lead)}
${sections.map(({ title, paragraphs }) => `            <details>${line('summary', title)}${paragraphs.map(text => line('p', text)).join('')}</details>`).join('\n')}
          </div>
        </article>`;
  }).join('\n');
}

function readIntro(html) {
  const section = html.match(/<section class="intro"[\s\S]*?<\/section>/)?.[0];
  if (!section) throw new Error('index.html: no .intro section');
  const all = texts(section, 'index.html');
  const fold = all.findIndex(text => text.tag === 'summary');
  const [position, lead, ...body] = all.slice(0, fold);
  if (fold < 3 || !position.attributes.includes('role') || !lead.attributes.includes('intro-lead')) {
    throw new Error('index.html: the introduction has a new shape; update scripts/clean-regions.mjs');
  }
  // The desktop folds the background away to make room for the city. The page has room for it.
  const [background, ...thoughts] = all.slice(fold + 1);
  return { position, lead, body: [...body, background], how: all[fold], thoughts };
}

function experience(cv) {
  return cv.experience.map(job => {
    const items = pairs(...both(job, 'highlights'));
    const list = items.length > 1
      ? `<ul>${items.map(item => copy('li', ...item)).join('')}</ul>`
      : copy('p', ...items[0]);
    const more = job.id === 'seb' || caseIds.includes(job.id)
      ? `\n            <a href="#${job.id}" data-en="More about this work">Mer om arbetet</a>` : '';
    return `        <article class="entry" id="job-${escape(job.id)}">
          ${copy('p', ...both(job, 'years'), ' class="dates"')}
          <div>
            <h3>${escape(job.company)}</h3>
            ${copy('p', ...both(job, 'role'), ' class="title"')}
            ${list}${more}
          </div>
        </article>`;
  }).join('\n');
}

export function cleanRegions({ cv, projects, index, now }) {
  const { position, lead, body, how, thoughts } = readIntro(index);
  const person = index.match(/ {2}<script type="application\/ld\+json">[\s\S]*?<\/script>/)?.[0];
  if (!person) throw new Error('index.html: no structured data');
  return {
    person,
    intro: [
      `<h1>${escape(cv.personal.name)}</h1>`,
      markup('p', position.sv.replace(' · ', ' i '), position.en.replace(' · ', ' in '), ' class="position"'),
      line('p', lead, ' class="lead"'),
      ...body.map(text => line('p', text))
    ].map(text => '        ' + text).join('\n'),
    career: career(cv, now),
    seb: leadCase(projects),
    how: `        ${line('h2', how)}\n        <div>${thoughts.map(text => line('p', text)).join('')}</div>`,
    cases: otherCases(projects),
    experience: experience(cv),
    skills: `        <ul>${pairs(...both(cv, 'coreStack')).map(item => copy('li', ...item)).join('')}</ul>`,
    education: cv.education.map(item =>
      `        <h3>${escape(item.school)}</h3>\n        ${copy('p', ...both(item, 'degree'))}\n        ${copy('p', ...both(item, 'years'), ' class="dates"')}`).join('\n')
  };
}
export function fillRegions(html, regions) {
  for (const [name, content] of Object.entries(regions)) {
    const region = new RegExp(`(?<=<!-- ${name}:start -->\\n)[\\s\\S]*?(?=[^\\S\\n]*<!-- ${name}:end -->)`);
    if (!region.test(html)) throw new Error(`Missing ${name} markers in clean.html`);
    html = html.replace(region, () => content + '\n');
  }
  return html;
}
