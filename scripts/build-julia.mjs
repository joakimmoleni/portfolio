// Assemble assets/wasm/julia.wat. The result is committed next to it, so the
// site itself still has no build step. After editing the .wat:
//
//   node scripts/build-julia.mjs
//   node scripts/test-toys.mjs
//
// wabt is fetched by npx and pinned. The SHA-256 of the source goes into a custom
// section called "source", which engines skip. The test compares it with the .wat,
// so a forgotten rebuild is caught without having wabt at hand.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../assets/wasm/julia.wat', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'julia-'));
try {
  const output = join(scratch, 'julia.wasm');
  const { status, error } = spawnSync('npx', ['--yes', '--package', 'wabt@1.0.39', 'wat2wasm', source, '-o', output], { stdio: 'inherit' });
  if (error) throw error;
  if (status === 0) {
    const name = Buffer.from('source');
    const hash = createHash('sha256').update(readFileSync(source, 'utf8').replaceAll('\r\n', '\n')).digest();
    // Section 0, its length, the length of the name, the name, the payload.
    const section = Buffer.from([0, 1 + name.length + hash.length, name.length, ...name, ...hash]);
    const bytes = Buffer.concat([readFileSync(output), section]);
    writeFileSync(source.replace(/wat$/, 'wasm'), bytes);
    console.log(`julia.wasm: ${bytes.length} bytes`);
  } else process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
