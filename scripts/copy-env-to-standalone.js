// After `next build` with output: "standalone", copy .env.local + .env into the
// standalone output directory (.next/standalone/).
//
// Why: Next.js standalone does NOT auto-load .env files at runtime (only at
// build/dev time). The standalone server runs from .next/standalone/, where
// .env.local is otherwise absent — so src/lib/db.ts's dotenv loading could not
// find the Turso credentials, and the app silently fell back to a local SQLite
// file. Copying the env files into the standalone dir lets db.ts load them at
// runtime and connect to Turso.
const fs = require('fs')
const path = require('path')

const cwd = process.cwd()
const standaloneDir = path.join(cwd, '.next', 'standalone')
const files = ['.env.local', '.env']

if (!fs.existsSync(standaloneDir)) {
  console.log('[copy-env-to-standalone] .next/standalone not found — skipping (not a standalone build?).')
  process.exit(0)
}

for (const f of files) {
  const src = path.join(cwd, f)
  const dest = path.join(standaloneDir, f)
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest)
    console.log(`[copy-env-to-standalone] copied ${f} -> .next/standalone/${f}`)
  } else {
    console.log(`[copy-env-to-standalone] ${f} not found in project root — skipping.`)
  }
}
