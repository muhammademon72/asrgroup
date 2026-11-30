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
  const isProduction = process.env.NODE_ENV === 'production'
  const isTursoUrl = !!tursoUrl && (
    tursoUrl.startsWith('libsql://') ||
    tursoUrl.startsWith('http://') ||
    tursoUrl.startsWith('https://')
  )

  // ──────────────────────────────────────────────────────────────────────
  // PERMANENT DATA-SAFETY GUARD (the fix for "data auto-deletes").
  //
  // Local SQLite writes to the container's ephemeral filesystem. Every
  // serverless host (Alibaba FC, Vercel, Lambda, …) wipes that filesystem on
  // instance recycle — which silently deletes ALL data and then crashes the
  // app on the next cold start (the exact 500-on-every-route failure we saw).
  //
  // So in production we REFUSE to start without a cloud (Turso) database,
  // rather than silently run on storage that will lose data. Fail loud, never
  // fail silent: a crashed deploy with a clear log message is always better
  // than a "working" deploy that quietly drops the database overnight.
  // ──────────────────────────────────────────────────────────────────────
  if (isProduction && !isTursoUrl) {
    const msg =
      '[db] FATAL: production started without TURSO_DATABASE_URL. ' +
      'Refusing to fall back to local SQLite — serverless filesystems are ' +
      'ephemeral and would silently delete all data on instance recycle. ' +
      'Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN as environment variables ' +
      'on the hosting platform (Alibaba FC console → function → environment ' +
      'variables), then redeploy.'
    console.error(msg)
    throw new Error(msg)
  }

  try {
    if (isTursoUrl) {
      console.log('[db] Connecting to Turso cloud database:', tursoUrl)
      const adapter = new PrismaLibSql({
        url: tursoUrl,
        authToken: tursoToken || undefined,
      })
      return new PrismaClient({ adapter })
    }

    // Dev-only fallback: local SQLite file on disk (safe — your laptop's
    // filesystem is persistent, unlike a serverless container's).
    const dbUrl = process.env.DATABASE_URL || 'file:./dev.db'
    console.warn('[db] (dev) TURSO_DATABASE_URL not set — using local SQLite:', dbUrl)
    const adapter = new PrismaLibSql({ url: dbUrl })
    return new PrismaClient({ adapter })
  } catch (err) {
    console.error('[db] FAILED to create Prisma client:', err)
    throw err
  }
}

export const db = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
