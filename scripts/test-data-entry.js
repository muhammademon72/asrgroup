// End-to-end persistence test: POST a test user through the app's own API
// (/api/users, which calls db.user.create -> Turso), then verify the row landed
// in the Turso cloud DB by reading it back directly. Finally clean it up.
//
// Run while the dev server is up:  node scripts/test-data-entry.js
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

const env = { ...loadEnv('.env'), ...loadEnv('.env.local') }
if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN) {
  console.error('Missing Turso env vars in .env.local'); process.exit(1)
}
const c = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN })
const APP = process.env.APP_URL || 'http://localhost:3000'
const TEST_EMAIL = '__turso_persistence_test__@example.com'
const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  // 0. Remove any leftover test user from a previous run
  await c.execute('DELETE FROM "User" WHERE email = ?', [TEST_EMAIL])

  const before = await c.execute('SELECT COUNT(*) AS n FROM "User"')
  const beforeN = Number(before.rows[0].n)
  console.log('1. Users in Turso BEFORE data entry:', beforeN)

  // 2. Create the user via the app's own API (the same path a real admin uses)
  const res = await fetch(`${APP}/api/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Persistence Test',
      email: TEST_EMAIL,
      phone: '0000000000',
      employeeId: 'PTEST-001',
      department: 'QA',
      branch: 'Test Branch',
      address: 'Test Address 123',
      role: 'User',
      status: 'Active',
    }),
  })
  const created = await res.json()
  console.log('2. POST /api/users -> HTTP', res.status, '| created id:', created.id || '(none)')

  // Brief pause so Turso's read replica is caught up (read-after-write)
  await sleep(800)

  const after = await c.execute('SELECT COUNT(*) AS n FROM "User"')
  const afterN = Number(after.rows[0].n)
  console.log('3. Users in Turso AFTER entry:', afterN, '(expected', beforeN + 1, ')')

  const back = await c.execute(
    'SELECT name, email, employeeId, department, branch, address, role, status FROM "User" WHERE email = ?',
    [TEST_EMAIL]
  )
  if (back.rows.length) {
    const u = back.rows[0]
    console.log('4. Read back from Turso (directly):')
    console.log('     name:', u.name, '| email:', u.email, '| employeeId:', u.employeeId)
    console.log('     department:', u.department, '| branch:', u.branch, '| address:', u.address)
    console.log('     role:', u.role, '| status:', u.status)
  } else {
    console.log('4. ✗ Test user NOT found in Turso — the write did NOT persist!')
  }

  // 5. Cleanup — delete the test user so production data is not polluted
  await c.execute('DELETE FROM "User" WHERE email = ?', [TEST_EMAIL])
  const final = await c.execute('SELECT COUNT(*) AS n FROM "User"')
  const finalN = Number(final.rows[0].n)
  console.log('5. Cleanup done. Users in Turso FINAL:', finalN, '(expected', beforeN, ')')

  const persisted = afterN === beforeN + 1 && back.rows.length > 0
  const cleaned = finalN === beforeN
  console.log(persisted && cleaned
    ? '\n✓ RESULT: data entry SAVES to the Turso cloud DB and persists.'
    : '\n✗ RESULT: persistence test FAILED (persisted=' + persisted + ', cleaned=' + cleaned + ').')
})()
