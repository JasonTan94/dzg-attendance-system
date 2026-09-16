#!/usr/bin/env bash
# Rebuild a throwaway Postgres DB, apply every migration in order, run the tests.
# Usage: supabase/tests/run.sh
set -euo pipefail

export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"
export LC_ALL="en_US.UTF-8"     # required or Postgres 16 on macOS fails to start

DB=dzgtest
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MIGRATIONS="$HERE/../migrations"

pg_isready -q || pg_ctl -D /opt/homebrew/var/postgresql@16 -l /tmp/pg16.log start >/dev/null

psql -qd postgres -c "drop database if exists $DB;" -c "create database $DB;" >/dev/null
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$HERE/00_supabase_shim.sql" >/dev/null

for f in "$MIGRATIONS"/*.sql; do
  if psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null 2>/tmp/mig.err; then
    echo "  applied $(basename "$f")"
  else
    echo "MIGRATION FAILED: $(basename "$f")"; grep -E "ERROR" /tmp/mig.err | head -5; exit 1
  fi
done

# Idempotency: the newest migration must survive a second run.
LAST=$(ls "$MIGRATIONS"/*.sql | tail -1)
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$LAST" >/dev/null 2>/tmp/re.err \
  || { echo "NOT IDEMPOTENT: $(basename "$LAST")"; grep ERROR /tmp/re.err|head -3; exit 1; }
echo "  idempotent re-run OK"

psql -v ON_ERROR_STOP=1 -d "$DB" -f "$HERE/test_0007.sql" -f "$HERE/test_0008.sql" -f "$HERE/test_0009.sql" 2>&1 \
  | grep -vE "^(SET|INSERT|CREATE|GRANT|DO|UPDATE|DELETE|Output format)" \
  | sed -E 's/^psql:[^ ]+ NOTICE:  //; s/^NOTICE:  //'
