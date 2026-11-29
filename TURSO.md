# Turso (cloud database) setup

This app uses **Turso** (a libSQL/SQLite cloud database) as its production
database. All data lives in the cloud — it is **not** stored in a local file
that can be lost or overwritten on redeploy.

## How the app connects

`src/lib/db.ts` creates the Prisma client with the `@prisma/adapter-libsql`
adapter. It reads:

- `TURSO_DATABASE_URL`  — e.g. `libsql://<host>.turso.io`
- `TURSO_AUTH_TOKEN`    — the Turso auth token (JWT)

These are stored in `.env.local`. `db.ts` explicitly loads `.env.local` and
`.env` via `dotenv` at module load, so the credentials are available even when
the runtime does not auto-load env files (standalone server, pm2, etc.). dotenv
never overrides variables already set by the platform, so this is safe in every
environment.

If the Turso variables are missing, the client falls back to a local SQLite
file — **do not rely on this in production**; always provide the Turso env vars.

## Production deployment checklist

1. Make sure `.env.local` (with `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`) is
   present on the server, **or** set those two variables in the hosting
   platform's environment settings (Vercel → Project → Settings → Environment
   Variables).
2. The local `db/custom.db` file is git-ignored and is **not** the source of
   truth. Do not commit database files.

## Applying schema changes to Turso

Prisma v7's `prisma migrate` and `prisma db push` CLI commands do **not**
support Turso `libsql://` URLs — they fail with `P1013: scheme not recognized`.
This is a known Prisma + Turso limitation (the migration/introspection
workflows are not supported against the libsql URL).

To change the schema on Turso, apply SQL directly with the helper script:

```bash
# 1. Edit prisma/schema.prisma (add the field/column).
# 2. Apply the matching SQL to Turso, e.g. for a new nullable-with-default column:
echo 'ALTER TABLE "User" ADD COLUMN "newField" TEXT NOT NULL DEFAULT "";' \
  | bash scripts/turso-sql.sh
# 3. Regenerate the Prisma client so the new field is typed:
npx prisma generate
# 4. Rebuild / restart the app.
```

`scripts/turso-sql.sh` runs a SQL file (or stdin) against Turso via the same
`@libsql/client` adapter the app uses. For a multi-statement migration file:

```bash
bash scripts/turso-sql.sh path/to/migration.sql
```

## Inspecting the Turso database

```bash
node scripts/inspect-turso.js   # tables, columns, row counts, env check
```
