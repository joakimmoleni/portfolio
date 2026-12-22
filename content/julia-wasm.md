# julia.scr

A screen saver, opened with `julia.scr` from Run or the command prompt. It draws the Julia set of `z = z² + c` while `c` wanders along the rim of the Mandelbrot set's main cardioid.

## How it works

`assets/wasm/julia.wat` is written by hand and holds the same function twice. `simd` works on four pixels in one `v128`. A comparison yields all ones for the lanes still inside, which is -1, so subtracting the mask counts iterations without a branch. `v128.any_true` leaves the loop when the last lane is out. `scalar` does the same arithmetic one pixel at a time and exists for the comparison. Each pixel becomes one `i32`: iterations times 256, less a fraction read straight from the exponent and mantissa of |z|².

`julia-core.js` has the path, the palette, the loader and a plain JavaScript version that takes over if WebAssembly or SIMD is missing. `julia.js` is the screen. It computes the upper half, since the set maps onto itself when turned half a revolution, and adjusts the resolution to about 8 ms per picture. With reduced motion it draws one picture and stops. `julia-worker.js` runs the race.

## Changing it

- **Path:** `path()` in `julia-core.js`. A `reach` near 1 follows the rim. Above it the set falls to dust, below it the set fills in.
- **Palette:** `evening` in the same file. Each stop is log2 of the iteration count and a colour.
- **Iterations:** `limit` in `julia.js` for the moving picture, `scene.max` for the race.
- **Kernel:** edit the `.wat`, then:

```sh
node scripts/build-julia.mjs   # needs network the first time, for a pinned wabt
node scripts/test-toys.mjs
```

Commit both files. The build stores a hash of the source in the binary and the test compares it, so a forgotten rebuild fails. The test also requires `simd`, `scalar` and an f32 reference in JavaScript to agree on every pixel. Raise `version` in `assets/js/programs.js` when any of the files change.

## Measured

The race scene, 960 × 600 with at most 1000 iterations, median of seven after three warm-up rounds, in Chrome 159 on a shared two-core cloud machine:

| | ms per picture | against JavaScript |
|---|---|---|
| JavaScript | 44.9 | 1.0 |
| WebAssembly | 41.9 | 1.1 |
| WebAssembly, SIMD | 18.3 | 2.5 |

Other runs on the same machine landed between 2.4 and 2.6 for SIMD. Another processor or browser will differ, which is why the program measures rather than quotes. The gain is short of four because a group runs until its slowest lane is done, and because the mask has to be tested every time round.
