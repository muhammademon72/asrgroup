// Reset admin@asrgroup.com password via direct DB update.
// (Admin has empty employeeId, so the Forgot Password flow can't be used.)
import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { readFileSync } from 'fs';

// Load .env.local (strip quotes)
const envText = readFileSync('/home/z/my-project/.env.local', 'utf8');
for (const line of envText.split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
  if (m) {
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}

const tursoUrl = process.env.TURSO_DATABASE_URL;
const tursoToken = process.env.TURSO_AUTH_TOKEN;

const adapter = new PrismaLibSql({ url: tursoUrl, authToken: tursoToken || undefined });
const db = new PrismaClient({ adapter });

// simpleHash — identical to src/app/api/auth/{login,signup,change-password,reset-password}/route.ts
function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

const ADMIN_EMAIL = 'admin@asrgroup.com';
const NEW_PASSWORD = 'Admin@123';

async function main() {
  // Find the admin
  const admin = await db.user.findFirst({ where: { email: ADMIN_EMAIL } });
  if (!admin) {
    console.error(`ERROR: No user found with email ${ADMIN_EMAIL}`);
    process.exit(1);
  }
  console.log(`Found admin: id=${admin.id}, name="${admin.name}", role=${admin.role}, status=${admin.status}`);
  console.log(`  employeeId="${admin.employeeId || '(empty)'}"`);
  console.log(`  old password (stored)="${admin.password}"`);

  const newHash = simpleHash(NEW_PASSWORD);
  console.log(`  new password will be stored as hash="${newHash}"`);

  // Update
  await db.user.update({
    where: { id: admin.id },
    data: { password: newHash },
  });

  console.log(`\n✓ Password updated for ${ADMIN_EMAIL}`);
  console.log(`  New password (plaintext to login): ${NEW_PASSWORD}`);
  console.log(`  (stored in DB as hash: ${newHash})`);
}

main()
  .catch((e) => { console.error('ERROR:', e.message); process.exit(1); })
  .finally(() => db.$disconnect());
