// Inspect the current state of the Turso production DB — counts + sample rows.
// Run with TURSO_DATABASE_URL and TURSO_AUTH_TOKEN exported.
import { createClient } from '@libsql/client';

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  const token = process.env.TURSO_AUTH_TOKEN;
  if (!url || !token) {
    console.error('Missing TURSO_DATABASE_URL or TURSO_AUTH_TOKEN env vars');
    process.exit(1);
  }
  const c = createClient({ url, authToken: token });

  console.log('=== Tables ===');
  const tables = await c.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
  console.log(tables.rows.map((r: any) => r.name).join(', '));

  for (const t of ['Requisition', 'RequisitionItem', 'User', 'DropdownOption']) {
    try {
      const cnt = await c.execute(`SELECT COUNT(*) as n FROM ${t}`);
      console.log(`\n=== ${t}: ${cnt.rows[0].n} rows ===`);
      // show schema
      const info = await c.execute(`PRAGMA table_info('${t}')`);
      console.log('columns:', info.rows.map((r: any) => r.name).join(', '));
    } catch (e: any) {
      console.log(`\n=== ${t}: ERROR ${e.message} ===`);
    }
  }

  // Sample a few rows from each table to confirm data presence
  console.log('\n=== Sample Requisitions (first 5) ===');
  try {
    const r = await c.execute("SELECT id, applicantName, employeeId, status, createdAt FROM Requisition ORDER BY createdAt DESC LIMIT 5");
    for (const row of r.rows) console.log(JSON.stringify(row));
  } catch (e: any) { console.log('ERR', e.message); }

  console.log('\n=== Sample Users (first 5) ===');
  try {
    const u = await c.execute("SELECT id, name, email, role, address FROM User LIMIT 5");
    for (const row of u.rows) console.log(JSON.stringify(row));
  } catch (e: any) { console.log('ERR', e.message); }

  console.log('\n=== Dropdown options by type ===');
  try {
    const o = await c.execute("SELECT type, COUNT(*) as n FROM DropdownOption GROUP BY type");
    for (const row of o.rows) console.log(JSON.stringify(row));
  } catch (e: any) { console.log('ERR', e.message); }

  await c.close();
}

main().catch((e) => { console.error('FAILED:', e); process.exit(1); });
