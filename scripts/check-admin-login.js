// Verify login credentials against Turso: list admin accounts and check whether
// the default password "123456" (from seed-admin.ts) still works, by recomputing
// the app's own simpleHash and comparing it to the stored hash.
const { createClient } = require('@libsql/client')
const fs = require('fs')

function loadEnv(p) {
  try {
    return Object.fromEntries(
      fs.readFileSync(p, 'utf8').split('\n')
        .filter(l => /^[A-Za-z_]+ *=/.test(l.trim()))
        .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] })
    )
  } catch (e) { return {} }
}

// Identical to src/app/api/auth/login/route.ts simpleHash
function simpleHash(str) {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash
  }
  return Math.abs(hash).toString(36)
}

const env = { ...loadEnv('.env'), ...loadEnv('.env.local') }
const c = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN })
const defaultHash = simpleHash('123456')

;(async () => {
  // All Admin-role users
  const admins = await c.execute(
    'SELECT email, name, employeeId, role, status, password FROM "User" WHERE role = ? ORDER BY email',
    ['Admin']
  )
  console.log('simpleHash("123456") =', defaultHash)
  console.log('Admin accounts in Turso:', admins.rows.length, '\n')

  for (const u of admins.rows) {
    const stored = u.password || ''
    const defaultWorks = stored === defaultHash || stored === '123456'
    const empty = !stored
    console.log('• email:', u.email)
    console.log('  name:', u.name, '| role:', u.role, '| status:', u.status, '| employeeId:', u.employeeId)
    console.log('  stored password:', empty ? '(empty)' : stored.slice(0, 12) + (stored.length > 12 ? '…' : ''))
    console.log('  default password "123456" works:', defaultWorks ? 'YES ✓' : 'NO (password was changed)')
    console.log('')
  }

  // Specifically confirm the seeded admin exists
  const seeded = await c.execute('SELECT email, status, password FROM "User" WHERE email = ?', ['admin@asrgroup.com'])
  console.log('Seeded admin (admin@asrgroup.com) present:', seeded.rows.length ? 'YES' : 'NO')
})()
