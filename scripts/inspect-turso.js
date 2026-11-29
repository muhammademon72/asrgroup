// Diagnostic: inspect Turso cloud schema + data, compare with local db/custom.db
// Reads .env.local for TURSO_DATABASE_URL + TURSO_AUTH_TOKEN (never prints token).
const { createClient } = require('@libsql/client')
const fs = require('fs')

function loadEnv(path) {
  if (!fs.existsSync(path)) return {}
  const out = {}
  for (const line of fs.readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/i)
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return out
}

const env = { ...loadEnv('.env'), ...loadEnv('.env.local') }

async function inspect(client, label) {
  console.log(`\n========== ${label} ==========`)
  try {
    const tables = await client.execute(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    )
    console.log('Tables:', tables.rows.map(r => r.name).join(', '))

    // _prisma_migrations present?
    const pm = tables.rows.find(r => r.name === '_prisma_migrations')
    console.log('_prisma_migrations table:', pm ? 'YES (migrate deploy was used)' : 'NO (schema via db push)')

    // User columns
    try {
      const cols = await client.execute('PRAGMA table_info("User")')
      console.log('User columns:', cols.rows.map(r => `${r.name}:${r.type}`).join(', '))
      const hasAddr = cols.rows.some(r => r.name === 'address')
      console.log('User.address column present:', hasAddr ? 'YES' : 'NO  <-- needs migration')
    } catch (e) { console.log('User table_info error:', e.message) }

    // Requisition columns (check address / applicantAddress)
    try {
      const rcols = await client.execute('PRAGMA table_info("Requisition")')
      console.log('Requisition columns:', rcols.rows.map(r => r.name).join(', '))
    } catch (e) { console.log('Requisition table_info error:', e.message) }

    // Row counts
    for (const t of ['User', 'Requisition', 'RequisitionItem', 'DropdownOption']) {
      try {
        const c = await client.execute(`SELECT COUNT(*) AS n FROM "${t}"`)
        console.log(`${t} rows:`, c.rows[0].n)
      } catch (e) { console.log(`${t} count error:`, e.message) }
    }

    // User emails (to compare)
    try {
      const u = await client.execute('SELECT email FROM "User" ORDER BY email')
      console.log('User emails (' + u.rows.length + '):', u.rows.map(r => r.email).join(', '))
    } catch (e) { console.log('User email list error:', e.message) }
  } catch (e) {
    console.log(label, 'inspect error:', e.message)
  }
}

;(async () => {
  // Turso (cloud)
  if (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) {
    const turso = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN })
    await inspect(turso, 'TURSO (cloud)')
  } else {
    console.log('No Turso env vars found')
  }

  // Local db/custom.db
  if (fs.existsSync('db/custom.db')) {
    const local = createClient({ url: 'file:./db/custom.db' })
    await inspect(local, 'LOCAL db/custom.db')

    // Cross-compare: local users missing from Turso
    if (env.TURSO_DATABASE_URL) {
      const turso = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN })
      const lusers = await local.execute('SELECT email FROM "User"')
      const tusers = await turso.execute('SELECT email FROM "User"')
      const tset = new Set(tusers.rows.map(r => r.email))
      const missing = lusers.rows.filter(r => !tset.has(r.email)).map(r => r.email)
      console.log('\n========== DATA GAP ==========')
      console.log('Local users NOT present in Turso (' + missing.length + '):', missing.join(', '))
    }
  }
})()
