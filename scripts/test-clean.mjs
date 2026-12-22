import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { career, cleanRegions, fillRegions, parseYears, readCase } from './clean-regions.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const html = read('clean.html');
const cv = JSON.parse(read('assets/data/resume-data.json'));
const sources = { cv, projects: read('projects.html'), index: read('index.html') };
const escaped = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
const at = (year, month) => year * 12 + month - 1;

test('every job is on the page in both languages, and on the time axis', () => {
  for (const job of cv.experience) {
    const entry = html.match(new RegExp(`<article class="entry" id="job-${job.id}">[\\s\\S]*?</article>`))?.[0];
    assert.ok(entry, job.id);
    for (const text of [job.company, job.role, job.role_sv, job.years, ...job.highlights, ...job.highlights_sv]) {
      assert.ok(entry.includes(escaped(text)), `${job.id}: ${text}`);
    }
    assert.equal(html.split(`href="#job-${job.id}"`).length, 2, `${job.id} has one step`);
  }
});

test('every case is on the page in both languages', () => {
  for (const id of ['seb', 'fragsheet', 'cell-solar', 'pinevision', 'genom-historien']) {
    const article = html.match(new RegExp(`<article class="[^"]+" id="${id}">[\\s\\S]*?</article>`))?.[0];
    const { lead, sections } = readCase(sources.projects, id);
    for (const { sv, en } of [lead, ...sections.flatMap(({ title, paragraphs }) => [title, ...paragraphs])]) {
      assert.ok(article?.includes(`>${sv}<`) && article.includes(en), `${id}: ${sv}`);
    }
  }
});

test('there is one way to the desktop', () => {
  const links = [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map(match => match[1]);
  const pages = links.filter(href => !/^(?:#|https:|mailto:)/.test(href) && !/^\.\/resume-(?:sv|en)\.html$/.test(href));
  assert.deepEqual(pages, ['./index.html?from=web']);
  for (const href of links.filter(href => href.startsWith('mailto:'))) assert.equal(href, 'mailto:' + cv.personal.email);
  for (const profile of [cv.personal.linkedin, cv.personal.github]) assert.ok(links.includes('https://' + profile));
});

test('dates become months, and unclear ones stop the build', () => {
  assert.deepEqual(parseYears('Aug 2024 – Present'), [at(2024, 8), null]);
  assert.deepEqual(parseYears('Sep 2019 – Oct 2019'), [at(2019, 9), at(2019, 11)]);
  assert.deepEqual(parseYears('2020–2021'), [at(2020, 1), at(2022, 1)]);
  assert.deepEqual(parseYears('2016'), [at(2016, 1), at(2017, 1)]);
  for (const vague of ['', 'about 2016', 'Mai 2016', '2016 – later']) assert.throws(() => parseYears(vague));
});

test('steps keep their gaps and overlaps', () => {
  const steps = Object.fromEntries([...career(cv, at(2027, 1)).matchAll(/--from:(\d+)(?:;--to:(\d+))?" href="#(?:job-)?([\w-]+)"/g)]
    .map(([, from, to, id]) => [id, [Number(from), to && Number(to)]]));
  assert.equal(Object.keys(steps).length, cv.experience.length + cv.education.length);
  assert.equal(steps['cell-solar'][0] - steps.lindenbaum[1], 1, 'January 2017 is empty');
  assert.ok(steps.fragsheet[0] >= steps.education[0] && steps.fragsheet[1] <= steps.education[1], 'the internship is inside the programme');
  assert.equal(steps.seb[1], undefined, 'the current job ends at the edge');
});

test('an unfamiliar project page is an error, not a guess', () => {
  assert.throws(() => readCase(sources.projects, 'missing'), /no article/);
  assert.throws(() => readCase('<article id="x"><h2>A</h2><p class="project-lead">B <a href="#">c</a></p></article>', 'x'), /plain text/);
  assert.throws(() => fillRegions('<main></main>', cleanRegions({ ...sources, now: at(2027, 1) })), /Missing person markers/);
});
