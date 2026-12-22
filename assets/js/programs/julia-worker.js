// The race. Off the main thread, so that nothing on the page waits for it
// and nothing on the page disturbs it.
'use strict';
importScripts('./julia-core.js' + self.location.search);

const warmup = 3, rounds = 7;
const median = list => [...list].sort((a, b) => a - b)[list.length >> 1];

self.onmessage = async ({data: {wasm, scene: {w, h, max, cr, ci}}}) => {
  const program = await JuliaCore.load(wasm);
  const frame = [w, h, h, max, cr, ci, 2.4 / h];
  const plain = new Int32Array(w * h);
  const view = program?.view(w * h);
  const entries = [['js', () => JuliaCore.escape(plain, ...frame)]];
  if (program) entries.push(['scalar', () => program.scalar(0, ...frame)], ['simd', () => program.simd(0, ...frame)]);
  const times = Object.fromEntries(entries.map(([name]) => [name, []]));
  // Taking turns spreads heat and background noise evenly between them.
  for (let round = -warmup; round < rounds; round++) {
    for (const [name, run] of entries) {
      const start = performance.now();
      run();
      if (round >= 0) times[name].push(performance.now() - start);
    }
    self.postMessage({
      step: round + warmup + 1, steps: warmup + rounds,
      medians: round < 0 ? null : Object.fromEntries(Object.entries(times).map(([name, list]) => [name, median(list)]))
    });
  }
  let same = false;
  if (program) {
    const simd = view.slice();
    program.scalar(0, ...frame);
    same = simd.every((value, i) => value === view[i]);
  }
  self.postMessage({done: true, same});
};
