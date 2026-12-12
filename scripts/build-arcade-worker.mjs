// Bundle both rule sets so an already-open tab can finish its original run.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const engines = ['rally-engine.js','periapsis-engine.js'];
const archived = engines.map(name=>readFileSync(join(process.argv[2],name),'utf8')).join('\n');
if (createHash('sha256').update(archived).digest('hex') !== 'bf6911e3ab73025a261ac131a1170e6721906bbe3f16e28c82e075159868fd4a') {
  throw Error('Expected season one engines from 3f4e4bd');
}
console.log([
  'const legacy = (() => {', archived, 'return {rally:GhostLap,space:Periapsis}; })();',
  ...engines.map(name=>read('assets/js/'+name)),
  read('arcade/leaderboard.mjs').replaceAll('export function ', 'function ').replace('export async function ', 'async function '),
  read('arcade/worker.mjs').replace("import { leaderboard } from './leaderboard.mjs';",'')
].join('\n'));
