// Add `address` column to the User table on Turso (idempotent).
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

  // 1. Inspect existing columns
  const cols = await c.execute("PRAGMA table_info('User')");
  const names = cols.rows.map((r: any) => r.name);
  console.log('Current User columns:', names.join(', '));

  if (names.includes('address')) {
    console.log('✅ `address` column already exists — nothing to do.');
    await c.close();
    return;
  }

  // 2. Add the column (NOT NULL DEFAULT '' keeps existing rows valid)
  console.log('➕ Adding `address` column ...');
  await c.execute("ALTER TABLE User ADD COLUMN address TEXT NOT NULL DEFAULT ''");

  // 3. Verify
  const cols2 = await c.execute("PRAGMA table_info('User')");
  const names2 = cols2.rows.map((r: any) => r.name);
  console.log('Updated User columns:', names2.join(', '));
  console.log('✅ Migration complete.');

  await c.close();
}

main().catch((e) => {
  console.error('❌ Migration failed:', e);
  process.exit(1);
});
