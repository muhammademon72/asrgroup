import { config as loadEnv } from 'dotenv'
import { PrismaClient } from '@prisma/client'
import { PrismaLibSql } from '@prisma/adapter-libsql'

// Make sure Turso credentials from .env / .env.local are visible to the Prisma
// client even when the runtime does not auto-load env files (standalone server,
// pm2, custom process manager, etc.). dotenv never overrides variables that are
// already set by the platform, so this is safe in every environment and never
// changes behavior where env vars are already provided (e.g. Vercel, next dev).
//
// Try several candidate locations: the standalone runtime's cwd can vary
// (.next/standalone/, a parent dir, or .next/standalone/.next/server/), and the
// env files are bundled into .next/standalone/ by scripts/copy-env-to-standalone.js.
// dotenv silently skips missing files, and the first file that sets a var wins.
const envCandidates = [
  '.env.local', '.env',
  '../.env.local', '../.env',
  '../../.env.local', '../../.env',
]
for (const p of envCandidates) loadEnv({ path: p })

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

function createPrismaClient() {
  const tursoUrl = process.env.TURSO_DATABASE_URL
  const tursoToken = process.env.TURSO_AUTH_TOKEN

  try {
    // Use Turso/libSQL if URL is a libsql/http/https connection
    if (tursoUrl && (tursoUrl.startsWith('libsql://') || tursoUrl.startsWith('http://') || tursoUrl.startsWith('https://'))) {
      console.log('[db] Connecting to Turso cloud database:', tursoUrl)
      const adapter = new PrismaLibSql({
        url: tursoUrl,
        authToken: tursoToken || undefined,
      })
      return new PrismaClient({ adapter })
    }

    // Fallback: local SQLite via libsql file adapter (Prisma v7 always requires an adapter)
    const dbUrl = process.env.DATABASE_URL || 'file:./dev.db'
    console.warn('[db] WARNING: TURSO_DATABASE_URL not set — falling back to local SQLite:', dbUrl,
      '\n    This is OK for local dev but NOT for production (ephemeral storage loses the file).',
      '\n    Set TURSO_DATABASE_URL + TURSO_AUTH_TOKEN as environment variables on the hosting platform.')
    const adapter = new PrismaLibSql({ url: dbUrl })
    return new PrismaClient({ adapter })
  } catch (err) {
    console.error('[db] FAILED to create Prisma client:', err)
    throw err
  }
}

export const db = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
