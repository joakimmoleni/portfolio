import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';

// Without a Start menu the file only defines its rules.
const source = readFileSync(new URL('../assets/js/desktop-play.js', import.meta.url), 'utf8');
const rules = vm.runInNewContext(source + ';DesktopRules', { document: { getElementById: () => null } });

const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
const hits = (keys, match = rules.sequence(code)) => keys.filter(key => match(key)).length;

test('the sequence matches once, tolerates extra presses first and starts over afterwards', () => {
  assert.equal(hits(code), 1);
  assert.equal(hits(['ArrowUp', 'x', 'ArrowUp', ...code]), 1);
  assert.equal(hits([...code, 'a']), 1);
  assert.equal(hits([...code, ...code]), 2);
  assert.equal(hits([...code.slice(0, 9), 'x', 'a']), 0);
  assert.equal(hits(code.slice(1)), 0);
});

test('Midnight wins, then the picked wallpaper, then the finish-line image', () => {
  const { wallpaper } = rules;
  assert.equal(wallpaper({}), 'blue');
  assert.equal(wallpaper({ image: true }), 'finish');
  assert.equal(wallpaper({ image: true, choice: 'blue' }), 'blue');
  assert.equal(wallpaper({ image: true, choice: 'cards' }), 'cards');
  assert.equal(wallpaper({ image: true, choice: 'cards', midnight: true }), 'midnight');
});

const icons = [
  { key: 'bin', name: 'Papperskorgen', size: 1 },
  { key: 'resume', name: 'CV', size: 20 },
  { key: 'new', name: 'Ärenden', size: 50 },
  { key: 'asm', name: 'Assemblerbänken', size: 90 },
  { key: 'mines', name: 'Zebra', size: 40 }
];
const sorted = (...args) => Array.from(rules.arrange(icons, ...args), icon => icon.key).join(' ');

test('icons sort by name, size and fun, with the bin last', () => {
  assert.equal(sorted('name', 'sv'), 'asm resume mines new bin');
  assert.equal(sorted('name', 'en'), 'new asm resume mines bin');
  assert.equal(sorted('size'), 'resume mines new asm bin');
  assert.equal(sorted('fun'), 'asm mines new resume bin');
  assert.equal(icons[0].key, 'bin', 'The original order is untouched');
});

test('the screen saver needs a choice, two quiet minutes and an unoccupied desktop', () => {
  const { idle } = rules;
  assert.equal(idle({ quiet: 1e9 }), Infinity);
  assert.equal(idle({ saver: 'stars', quiet: 0 }), 120000);
  assert.equal(idle({ saver: 'stars', quiet: 90000 }), 30000);
  assert.equal(idle({ saver: 'stars', quiet: 120000 }), 0);
  assert.equal(idle({ saver: 'stars', quiet: 1e9, busy: true }), 120000);
});

test('every part the desktop can ask for exists', () => {
  const parts = new Set([...source.matchAll(/play\('(\w+)'/g)].map(match => match[1]));
  assert.deepEqual([...parts].sort(), ['display', 'finale', 'power', 'stuck']);
  for (const part of parts) {
    const file = readFileSync(new URL(`../assets/js/desktop-play-${part}.js`, import.meta.url), 'utf8');
    assert.match(file, new RegExp(`DesktopPlay\\.define\\('${part}'`));
  }
});
