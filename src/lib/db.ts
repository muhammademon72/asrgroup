import { config as loadEnv } from 'dotenv'
import { PrismaClient } from '@prisma/client'
import { PrismaLibSql } from '@prisma/adapter-libsql'

// Make sure Turso credentials from .env / .env.local are visible to the Prisma
// client even when the runtime does not auto-load env files (standalone server,
// pm2, custom process manager, etc.). dotenv never overrides variables that are
// already set by the platform, so this is safe in every environment and never
// changes behavior where env vars are already provided (e.g. Vercel, next dev).
// This is what makes the app reliably use the persistent Turso cloud database
// in production instead of silently falling back to a local SQLite file.
loadEnv({ path: '.env.local' })
loadEnv({ path: '.env' })

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

function createPrismaClient() {
  const tursoUrl = process.env.TURSO_DATABASE_URL
  const tursoToken = process.env.TURSO_AUTH_TOKEN

  // Use Turso/libSQL if URL is a libsql/http/https connection
  if (tursoUrl && (tursoUrl.startsWith('libsql://') || tursoUrl.startsWith('http://') || tursoUrl.startsWith('https://'))) {
    const adapter = new PrismaLibSql({
      url: tursoUrl,
      authToken: tursoToken || undefined,
    })
    return new PrismaClient({ adapter })
  }

  // Fallback: local SQLite via libsql file adapter (Prisma v7 always requires an adapter)
  const dbUrl = process.env.DATABASE_URL || 'file:./dev.db'
  const adapter = new PrismaLibSql({ url: dbUrl })
  return new PrismaClient({ adapter })
}

export const db = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
