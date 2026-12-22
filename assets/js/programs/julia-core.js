// What the screen saver, its race worker and scripts/test-toys.mjs have in common.
globalThis.JuliaCore = (() => {
  'use strict';
  const bits = new Float32Array(1), word = new Int32Array(bits.buffer);

  // The same contract as the two functions in assets/wasm/julia.wat, in plain
  // JavaScript doubles. They cost no more than singles here, while Math.fround on
  // every operation makes V8 five times slower. That would be a rigged race.
  function escape(out, w, h, rows, max, cr, ci, step) {
    for (let row = 0, i = 0; row < rows; row++) {
      const y0 = (row - (h - 1) / 2) * step;
      for (let col = 0; col < w; col++) {
        let x = (col - (w - 1) / 2) * step, y = y0, n = 0, past = 0;
        for (; n < max; n++) {
          const x2 = x * x, y2 = y * y, m = x2 + y2;
          if (m >= 256) {
            bits[0] = m;
            past = word[0] - 0x43800000 >> 18;
            break;
          }
          y = (x + x) * y + ci;
          x = x2 - y2 + cr;
        }
        out[i++] = (n << 8) - past;
      }
    }
  }

  // c follows the rim of the Mandelbrot set's main cardioid, where the pictures
  // are, and breathes in and out across it so that islands join and part.
  function path(seconds) {
    const angle = 2.2 + seconds / 60;
    const reach = 1.035 + .03 * Math.sin(seconds / 13);
    return {
      cr: reach * (Math.cos(angle) / 2 - Math.cos(2 * angle) / 4),
      ci: reach * (Math.sin(angle) / 2 - Math.sin(2 * angle) / 4)
    };
  }

  // The evening on the home page: high sky, dusk, the last of the sun, a lit window.
  // The first number is log2 of the iteration count.
  const evening = [
    [0, 0x091334], [1.7, 0x14275a], [2.7, 0x203d78], [3.5, 0x6767aa], [4.2, 0xf59090],
    [4.8, 0xffb783], [5.4, 0xffda80], [6, 0xfff5cb], [6.8, 0xed735a], [7.6, 0x352c6f]
  ];
  const inside = 0x0c1028;
  const shades = 64; // Per iteration.
  function palette(max) {
    const table = new Uint32Array(max * shades + 1);
    const pack = (r, g, b) => (255 << 24 | b << 16 | g << 8 | r) >>> 0;
    const split = rgb => [rgb >> 16, rgb >> 8 & 255, rgb & 255];
    for (let i = 0, stop = 0; i < table.length; i++) {
      const depth = Math.log2(1 + i / shades);
      while (stop < evening.length - 2 && depth > evening[stop + 1][0]) stop++;
      const [from, a] = evening[stop], [to, b] = evening[stop + 1];
      const mix = Math.min(1, (depth - from) / (to - from));
      const end = split(b);
      table[i] = pack(...split(a).map((v, k) => Math.round(v + (end[k] - v) * mix)));
    }
    table[max * shades] = pack(...split(inside));
    return table;
  }

  // Null when the browser lacks SIMD or the file never arrived. escape() will do.
  async function load(url) {
    try {
      const reply = await fetch(url);
      if (!reply.ok) return null;
      const {instance: {exports}} = await WebAssembly.instantiate(await reply.arrayBuffer());
      const {memory, simd, scalar} = exports;
      return {
        simd, scalar,
        // Growing detaches earlier views, so ask for one per picture.
        view(length) {
          const missing = length * 4 - memory.buffer.byteLength;
          if (missing > 0) memory.grow(Math.ceil(missing / 65536));
          return new Int32Array(memory.buffer, 0, length);
        }
      };
    } catch { return null; }
  }
  return {escape, path, palette, load, shades};
})();
