// Julia: the committed bytes against a reference written from the comments in the
// .wat. Minsvep: the rules, and the claim that nobody has to guess.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../assets/js/programs/julia-core.js';
import '../assets/js/programs/mines-core.js';

const { JuliaCore, MinesCore } = globalThis;
const wat = readFileSync(new URL('../assets/wasm/julia.wat', import.meta.url), 'utf8');
const wasm = readFileSync(new URL('../assets/wasm/julia.wasm', import.meta.url));
const module = await WebAssembly.compile(wasm);
const { exports } = await WebAssembly.instantiate(module);

// Every operation rounded to single precision, as f32 and f32x4 do it.
function reference(w, h, rows, max, cr, ci, step) {
  const f = Math.fround, bits = new Float32Array(1), word = new Int32Array(bits.buffer);
  const out = new Int32Array(w * rows);
  [cr, ci, step] = [f(cr), f(ci), f(step)];
  for (let i = 0; i < out.length; i++) {
    let x = f(f(i % w - (w - 1) / 2) * step), y = f(f(Math.floor(i / w) - (h - 1) / 2) * step), n = 0, past = 0;
    for (; n < max; n++) {
      const x2 = f(x * x), y2 = f(y * y), m = f(x2 + y2);
      if (!(m < 256)) {
        bits[0] = m;
        past = word[0] - 0x43800000 >> 18;
        break;
      }
      y = f(f(f(x + x) * y) + ci);
      x = f(f(x2 - y2) + cr);
    }
    out[i] = n * 256 - past;
  }
  return out;
}
function run(name, address, ...frame) {
  const [w, , rows] = frame;
  const missing = address + w * rows * 4 - exports.memory.buffer.byteLength;
  if (missing > 0) exports.memory.grow(Math.ceil(missing / 65536));
  new Uint8Array(exports.memory.buffer).fill(0xaa);
  exports[name](address, ...frame);
  return new Int32Array(exports.memory.buffer).slice(address / 4, address / 4 + w * rows);
}

test('julia.wasm was built from this julia.wat', () => {
  const [section] = WebAssembly.Module.customSections(module, 'source');
  const hash = createHash('sha256').update(wat.replaceAll('\r\n', '\n')).digest('hex');
  assert.equal(section && Buffer.from(section).toString('hex'), hash, 'run node scripts/build-julia.mjs');
});

test('SIMD, scalar WebAssembly and the f32 reference agree on every pixel', () => {
  const frames = [
    [64, 40, 40, 200, -.8, .156, .06],       // Dust and spirals.
    [64, 40, 40, 300, -.1226, .7449, .06],   // Interior: lanes that never leave.
    [68, 41, 41, 100, .285, .01, .05],       // Odd height, so one row lies on the axis.
    [4, 1, 1, 50, 0, 0, .5],                 // One group, one row.
    [64, 40, 40, 1, .3, .5, .06],            // A limit of one.
    [32, 20, 20, 60, -.4, .6, 5]             // Mostly outside 256 from the start.
  ];
  for (const frame of frames) {
    const expected = reference(...frame);
    assert.deepEqual(run('scalar', 0, ...frame), expected, 'scalar ' + frame);
    assert.deepEqual(run('simd', 0, ...frame), expected, 'simd ' + frame);
  }
  const inside = reference(...frames[1]).filter(value => value === 300 * 256).length;
  assert.ok(inside > 100 && inside < 2000, 'the interior frame has both kinds of pixels');
});

test('the kernel stays inside its own rows', () => {
  const frame = [16, 12, 6, 50, -.8, .156, .2];
  for (const name of ['simd', 'scalar']) {
    run(name, 64, ...frame);
    const words = new Int32Array(exports.memory.buffer);
    assert.ok([...words.slice(0, 16), ...words.slice(16 + 16 * 6, 16 + 16 * 7)].every(word => word === (0xaaaaaaaa | 0)), name);
  }
});

test('half a picture is enough, and the palette covers every value', () => {
  for (const seconds of [0, 31, 90, 200, 377]) {
    const { cr, ci } = JuliaCore.path(seconds);
    const whole = run('simd', 0, 96, 60, 60, 192, cr, ci, .041);
    assert.deepEqual(whole.slice(0, 96 * 30), whole.slice(96 * 30).reverse());
    const colours = JuliaCore.palette(192);
    assert.ok(whole.every(value => value >= 0 && colours[value >> 2] >>> 24 === 255));
  }
});

test('the JavaScript that races and stands in for WebAssembly draws the same picture', () => {
  // Doubles drift from singles in the chaotic parts, so compare most of it.
  const frame = [96, 60, 60, 192, -.8, .156, .04];
  const plain = new Int32Array(96 * 60), simd = run('simd', 0, ...frame);
  JuliaCore.escape(plain, ...frame);
  assert.ok(plain.filter((value, i) => Math.abs(value - simd[i]) < 64).length > plain.length * .97);
});

const every = Object.keys(MinesCore.sizes).flatMap(size => [false, true].map(tall => ({ size, tall })));
const sum = list => list.reduce((total, value) => total + value, 0);

test('charts: size, connected water, mine count and a clear first sweep', () => {
  for (const options of every) for (let seed = 1; seed <= 25; seed++) {
    const game = MinesCore.create({ ...options, seed });
    const { mines, land } = MinesCore.sizes[options.size];
    assert.equal(sum(game.isLand), land);
    assert.equal(game.water.length + land, game.cols * game.rows);
    const reached = new Set([game.water[0]]);
    for (const cell of reached) game.near[cell].forEach(other => reached.add(other));
    assert.equal(reached.size, game.water.length);
    const first = game.water[seed * 31 % game.water.length];
    const opened = game.sweep(first);
    assert.equal(sum(game.mines), mines);
    assert.ok([first, ...game.near[first]].every(cell => !game.mines[cell] && game.open[cell]));
    assert.ok(opened.length > 1);
    assert.ok(game.mines.every((mine, cell) => !mine || !game.isLand[cell]));
  }
});

test('every chart is proven, and following only what is known clears it', () => {
  for (const options of every) for (let seed = 1; seed <= 25; seed++) {
    const game = MinesCore.create({ ...options, seed });
    const first = game.water[seed * 17 % game.water.length];
    game.sweep(first);
    assert.ok(game.proven, `${options.size} ${seed}`);
    assert.equal(MinesCore.solve(game.near, game.mines, game.isLand, first).hidden.length, 0);
    while (game.status === 'playing') {
      const { safe, mined } = game.known();
      assert.ok(safe.size, 'stuck');
      assert.ok([...safe].every(cell => !game.mines[cell]) && [...mined].every(cell => game.mines[cell]), 'a conclusion was wrong');
      game.sweep([...safe][0]);
    }
    assert.equal(game.status, 'won');
    assert.equal(game.left, 0);
    const route = game.fairway();
    assert.ok(route === null || route.every((cell, i) => !game.mines[cell] && !game.isLand[cell] && (!i || game.near[cell].includes(route[i - 1]))));
  }
});

test('the solver does not claim to solve a coin toss', () => {
  // 1 1 over two hidden squares: either could be the mine.
  const near = [[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]];
  const { hidden } = MinesCore.solve(near, Uint8Array.of(0, 0, 0, 1), new Uint8Array(4), 0);
  assert.deepEqual(hidden, [1, 2, 3]);
});

test('the same seed and first square give the same mines', () => {
  const play = (seed, pick) => {
    const game = MinesCore.create({ size: 'large', seed });
    game.sweep(game.water[pick]);
    return Buffer.concat([game.isLand, game.mines]).toString('hex');
  };
  assert.equal(play(4711, 90), play(4711, 90));
  assert.notEqual(play(4711, 90), play(4712, 90));
  assert.notEqual(play(4711, 90), play(4711, 10));
});

test('flood, marks and chords', () => {
  const game = MinesCore.create({ size: 'medium', seed: 8 });
  assert.equal(game.mark(game.water[0]), true);
  assert.deepEqual(game.sweep(game.water[0]), [], 'a marked square is not swept');
  game.mark(game.water[0]);
  game.sweep(game.water[60]);
  for (const cell of game.water) {
    if (game.open[cell] && game.counts[cell] === 0) assert.ok(game.near[cell].every(other => game.open[other]), 'flood stops at numbers');
  }
  assert.ok(game.water.every(cell => !game.open[cell] || !game.mines[cell]));
  const number = game.water.find(cell => game.open[cell] && game.counts[cell] && game.near[cell].some(other => !game.open[other] && !game.mines[other]));
  assert.deepEqual(game.chord(number), [], 'a chord needs its marks');
  game.near[number].filter(cell => game.mines[cell]).forEach(cell => game.mark(cell));
  assert.ok(game.chord(number).length > 0);
  assert.ok(game.near[number].every(cell => game.open[cell] || game.mines[cell]));
  assert.equal(game.status, 'playing');
});

test('a mine ends it, with a verdict that holds', () => {
  const game = MinesCore.create({ size: 'small', seed: 3 });
  game.sweep(game.water[40]);
  const { safe, mined } = game.known();
  const hit = game.water.find(cell => game.mines[cell]);
  assert.deepEqual(game.sweep(hit), [hit]);
  assert.equal(game.status, 'lost');
  assert.equal(game.verdict, mined.has(hit) ? 'mined' : 'elsewhere');
  assert.ok(safe.has(game.hint) && !game.mines[game.hint]);
  assert.deepEqual(game.sweep(game.hint), []);
  assert.equal(game.mark(game.hint), false);
});
