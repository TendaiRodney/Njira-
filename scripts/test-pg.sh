#!/usr/bin/env bash
# Runs the test suite against a throwaway Postgres database.
#   TEST_PG_ADMIN_URL=postgres://postgres@localhost:5432/postgres npm run test:pg
set -euo pipefail
ADMIN="${TEST_PG_ADMIN_URL:-postgres://postgres@localhost:5432/postgres}"
DB="njira_test_$$"
psql "$ADMIN" -qc "create database $DB"
trap 'psql "$ADMIN" -qc "drop database if exists $DB with (force)"' EXIT
URL="${ADMIN%/*}/$DB"
DATABASE_URL="$URL" node scripts/migrate.ts >/dev/null
DATABASE_URL="$URL" node --test "tests/**/*.test.ts"
