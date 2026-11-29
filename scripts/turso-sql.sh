#!/usr/bin/env bash
# Apply a SQL file (or stdin) to the Turso cloud DB.
#
# Prisma v7's `prisma migrate` / `prisma db push` CLI does NOT support Turso
# libsql:// URLs (P1013). So to apply schema changes to Turso, run the SQL via
# this helper (uses the same @libsql/client adapter the app uses).
#
# Usage:
#   bash scripts/turso-sql.sh prisma/migrations/<folder>/migration.sql
#   echo 'ALTER TABLE "User" ADD COLUMN "x" TEXT NOT NULL DEFAULT "";' | bash scripts/turso-sql.sh
set -euo pipefail
cd "$(dirname "$0")/.."
exec node scripts/turso-exec.js "$@"
