// Copy TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from .env.local into .env
// (without printing the token to stdout). .env is committed + loaded by z.ai's
// deployment; .env.local is not effective on z.ai. This makes production
// connect to the same Turso DB as localhost (real data: 61 requisitions).
import { readFileSync, writeFileSync } from 'fs';

const PROJECT = '/home/z/my-project';

// Parse a .env file into a map (strip surrounding quotes)
function parseEnv(path) {
  const out = {};
  try {
    const text = readFileSync(path, 'utf8');
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      out[m[1]] = val;
    }
  } catch { /* file may not exist */ }
  return out;
}

const localEnv = parseEnv(`${PROJECT}/.env.local`);
const tursoUrl = localEnv.TURSO_DATABASE_URL;
const tursoToken = localEnv.TURSO_AUTH_TOKEN;

if (!tursoUrl || !tursoToken) {
  console.error('ERROR: TURSO_DATABASE_URL or TURSO_AUTH_TOKEN not found in .env.local');
  process.exit(1);
}

// Read current .env, drop any existing TURSO_ lines, append the Turso vars.
const envPath = `${PROJECT}/.env`;
const curText = readFileSync(envPath, 'utf8');
const kept = curText
  .split('\n')
  .filter((l) => !/^\s*TURSO_/.test(l))
  .join('\n')
  .replace(/\n+$/, '');

const newText = `${kept}\n\n# Turso database (shared with localhost) — added so z.ai production\n# deployment connects to the real database (61 requisitions, 28 departments).\n# db.ts checks TURSO_DATABASE_URL first, so this takes priority over DATABASE_URL.\nTURSO_DATABASE_URL=${tursoUrl}\nTURSO_AUTH_TOKEN=${tursoToken}\n`;

writeFileSync(envPath, newText);

// Masked confirmation only — never print the token
console.log('Updated /home/z/my-project/.env:');
console.log(`  TURSO_DATABASE_URL = ${tursoUrl.slice(0, 12)}... (len ${tursoUrl.length})`);
console.log(`  TURSO_AUTH_TOKEN   = (set, len ${tursoToken.length}) — not shown`);
console.log(`  Preserved existing DATABASE_URL line.`);
