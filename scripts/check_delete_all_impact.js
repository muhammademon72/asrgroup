// Non-destructive verification of /api/data/delete-all
// Counts what WOULD be deleted (same where-clauses as the route) without deleting.
import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { readFileSync } from 'fs';

const envText = readFileSync('/home/z/my-project/.env.local', 'utf8');
for (const line of envText.split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
  if (m) {
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}
const adapter = new PrismaLibSql({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN || undefined });
const db = new PrismaClient({ adapter });

async function main() {
  const reqs = await db.requisition.count();
  const opts = await db.dropdownOption.count();
  const nonAdminUsers = await db.user.count({ where: { role: { not: "Admin" } } });
  const admins = await db.user.count({ where: { role: "Admin" } });
  console.log('=== What Delete All WOULD remove (Turso / localhost DB) ===');
  console.log(`  Requisitions to delete: ${reqs}`);
  console.log(`  Dropdown options to delete: ${opts}`);
  console.log(`  Non-admin users to delete: ${nonAdminUsers}`);
  console.log(`  Admin users PRESERVED: ${admins}  (so login still works)`);
  console.log('');
  console.log('No data was modified — this was a count-only check.');
}
main().catch((e) => { console.error('ERROR:', e.message); process.exit(1); }).finally(() => db.$disconnect());
