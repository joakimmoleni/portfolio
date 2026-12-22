// For whoever opened the developer tools. Runs once, watches nothing.
(() => {
  'use strict';
  const choose = (sv, en) => document.documentElement.lang === 'en' ? en : sv;
  const pages = {skrivbord: 'index', desktop: 'index', om: 'about', about: 'about', projekt: 'projects', projects: 'projects', cv: 'resume', kontakt: 'contact', contact: 'contact'};
  const programs = () => window.PortfolioPrograms?.list().map(({id}) => id) ?? [];
  const read = async () => (await fetch('./assets/data/resume-data.json')).json();

  window.joakim = Object.freeze({
    get cv() {
      return read().then(data => {
        console.table(Object.fromEntries(data.experience.map(job => [job.company, {
          [choose('år', 'years')]: choose(job.years_sv, job.years), [choose('roll', 'role')]: choose(job.role_sv, job.role)
        }])));
        return data;
      });
    },
    get source() { return 'https://github.com/joakimmoleni/portfolio'; },
    get found() {
      try { return Object.keys(localStorage).filter(key => key.startsWith('moleni-found-') && localStorage[key] === '1').map(key => key.slice(13)); }
      catch { return []; }
    },
    open(name = 'cmd') {
      const key = String(name).toLowerCase();
      if (programs().includes(key)) PortfolioPrograms.open(key);
      else if (Object.hasOwn(pages, key)) location.href = `./${pages[key]}.html?lang=${document.documentElement.lang}`;
      else return [...programs(), ...Object.keys(pages)];
    },
    async hire() {
      const address = 'mailto:' + (await read()).personal.email;
      console.log(address);
      return address;
    },
    help() {
      console.log(choose(
        `joakim.cv           CV:t som tabell, och hela objektet
joakim.open('asm')  öppnar ett program eller en sida, utan namn kommandotolken
joakim.source       koden, med historik
joakim.found        det du har hittat
joakim.hire()       en adress. Den gör inget mer än så`,
        `joakim.cv           the CV as a table, and the whole object
joakim.open('asm')  opens a program or a page, or the command prompt if you name none
joakim.source       the code, with history
joakim.found        what you have found
joakim.hire()       an address. It does nothing more than that`));
    }
  });

  console.log('%cJoakim Moléni%c\n' + choose(
    'Inga beroenden och nästan ingen byggkedja. Filerna i Sources är originalen.\nDet finns ett objekt som heter joakim. joakim.help() berättar vad det kan.\nSidans första rader är inte bara en kommentar.',
    'No dependencies and hardly any build step. The files in Sources are the originals.\nThere is an object called joakim. joakim.help() says what it can do.\nThe first lines of the page are more than a comment.'),
  'padding: 3px 12px; background: linear-gradient(90deg, #0a246a, #a6caf0); color: #fff; font: bold 13px Tahoma, sans-serif', 'line-height: 1.6');
})();
