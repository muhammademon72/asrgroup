// List all users — diagnose login failures.
// Uses the same Turso/libsql adapter setup as src/lib/db.ts
import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { createClient } from '@libsql/client';
import { readFileSync } from 'fs';

// Robust env loader: reads .env.local, strips surrounding quotes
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
console.log('DEBUG: tursoUrl =', tursoUrl ? tursoUrl.slice(0,10) + '... (len ' + tursoUrl.length + ')' : 'UNDEFINED');
console.log('DEBUG: tursoToken =', tursoToken ? '(len ' + tursoToken.length + ')' : 'UNDEFINED');

// Match src/lib/db.ts exactly
const adapter = new PrismaLibSql({
  url: tursoUrl,
  authToken: tursoToken || undefined,
});
const db = new PrismaClient({ adapter });

// Replicate the app's simpleHash (from src/app/api/auth/login/route.ts)
function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

async function main() {
  const users = await db.user.findMany({
    select: { id: true, name: true, email: true, status: true, password: true, employeeId: true, role: true },
    orderBy: { id: 'asc' },
  });
  console.log(`\nTotal users: ${users.length}\n`);
  console.log('id | email | name | employeeId | role | status | password');
  console.log('-'.repeat(110));
  for (const u of users.slice(0, 20)) {
    const pwdDisplay = u.password ? u.password : '(empty -> defaults to hash of 123456)';
    console.log(`${u.id} | ${u.email} | ${u.name} | ${u.employeeId} | ${u.role} | ${u.status} | ${pwdDisplay}`);
  }
  // For each user, figure out what plaintext passwords work
  console.log('\n=== Login credential test ===');
  const testPwds = ['123456', 'admin', 'password', 'admin123', 'asrgroup', 'Admin@123', '12345678', 'demo'];
  for (const u of users.slice(0, 8)) {
    const hashMatches = testPwds.filter(p => simpleHash(p) === u.password).join(',') || 'none';
    const plainMatches = testPwds.filter(p => p === u.password).join(',') || 'none';
    console.log(`  ${u.email}: hashWorks=[${hashMatches}] plaintextWorks=[${plainMatches}]`);
  }
}

main()
  .catch((e) => { console.error('ERROR:', e.message); process.exit(1); })
  .finally(() => db.$disconnect());
