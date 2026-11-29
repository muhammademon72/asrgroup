// Execute a SQL file (or stdin) against the Turso cloud DB via @libsql/client.
//
// Why this exists: Prisma v7's `prisma migrate` / `prisma db push` CLI does NOT
// support Turso `libsql://` URLs (error P1013 "scheme not recognized"). Per the
// Turso + Prisma docs, schema changes must be applied to Turso directly. This
// helper does that — it runs SQL against the same cloud DB the app uses.
//
// Usage:
//   node scripts/turso-exec.js prisma/migrations/<folder>/migration.sql
//   echo 'ALTER TABLE "User" ADD COLUMN "x" TEXT NOT NULL DEFAULT "";' | node scripts/turso-exec.js
const { createClient } = require('@libsql/client')
const fs = require('fs')

function loadEnv(p) {
  try {
    return Object.fromEntries(
      fs.readFileSync(p, 'utf8')
        .split('\n')
        .filter(l => /^[A-Za-z_]+ *=/.test(l.trim()))
        .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] })
    )
  } catch (e) { return {} }
}

const env = { ...loadEnv('.env'), ...loadEnv('.env.local') }
if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN) {
  console.error('ERROR: TURSO_DATABASE_URL / TURSO_AUTH_TOKEN missing from .env.local')
  process.exit(1)
}

const sql = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : fs.readFileSync(0, 'utf8')
if (!sql.trim()) { console.error('No SQL provided (pass a file path or pipe via stdin).'); process.exit(1) }

;(async () => {
  const c = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN })
  const host = env.TURSO_DATABASE_URL.replace(/^libsql:\/\//, '').split('?')[0]
  console.log(`Targeting Turso: ${host}`)
  try {
    // Run each statement separately (robust for DDL / migration SQL).
    const stmts = sql.split(';').map(s => s.trim()).filter(Boolean)
    let ok = 0, fail = 0
    for (const s of stmts) {
      try { await c.execute(s); ok++ }
      catch (e) { fail++; console.error('  FAIL:', s.slice(0, 80).replace(/\n/g, ' '), '\n   ->', e.message) }
    }
    console.log(`✓ Applied to Turso — ${ok}/${stmts.length} statement(s) ok${fail ? `, ${fail} failed` : ''}.`)
    if (fail) process.exit(1)
  } catch (e) {
    console.error('✗ Error applying SQL to Turso:', e.message)
    process.exit(1)
  }
})()
