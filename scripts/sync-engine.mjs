// Copies packages/engine/src into supabase/functions/_shared/engine so Edge Functions bundle the same engine.
// `node scripts/sync-engine.mjs --check` fails if the copy is out of date (used in CI).
import fs from 'node:fs';
import path from 'node:path';
const src = 'packages/engine/src', dst = 'supabase/functions/_shared/engine';
const check = process.argv.includes('--check');
fs.mkdirSync(dst, { recursive: true });
let stale = [];
for (const f of fs.readdirSync(src).filter((f) => f.endsWith('.ts'))) {
  const body = `// GENERATED from packages/engine/src/${f} by scripts/sync-engine.mjs. Do not edit.\n` + fs.readFileSync(path.join(src, f), 'utf8');
  const out = path.join(dst, f);
  if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== body) { stale.push(f); if (!check) fs.writeFileSync(out, body); }
}
for (const f of fs.readdirSync(dst)) if (!fs.existsSync(path.join(src, f))) { stale.push(f); if (!check) fs.rmSync(path.join(dst, f)); }
if (check && stale.length) { console.error(`Engine copy out of date: ${stale.join(', ')}. Run node scripts/sync-engine.mjs`); process.exit(1); }
console.log(check ? 'engine copy up to date' : `synced ${stale.length} file(s)`);
