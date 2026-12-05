import { build } from 'esbuild';
import { mkdtemp, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const directory = await mkdtemp(join(tmpdir(), 'forgedita-beta-build-'));
const entry = join(directory, 'index.js');
await build({ entryPoints: [fileURLToPath(new URL('./index.mjs', import.meta.url))],
  outfile: entry,
  bundle: true, platform: 'node', target: 'node24', format: 'cjs', minify: true, legalComments: 'inline' });
const bytes = await readFile(entry);
console.log(JSON.stringify({ directory, entry, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }));
