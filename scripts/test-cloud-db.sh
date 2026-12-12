#!/usr/bin/env bash
set -euo pipefail
# 検証専用の空DBだけを受け付ける。URLや接続秘密はログへ出さない。
: "${DATABASE_TEST_URL:?DATABASE_TEST_URL is required}"
case "$DATABASE_TEST_URL" in */score_cloud_test) ;; *) echo 'Use a disposable database named score_cloud_test' >&2; exit 1;; esac
psql "$DATABASE_TEST_URL" -X -v ON_ERROR_STOP=1 -q -f supabase/tests/bootstrap.sql
psql "$DATABASE_TEST_URL" -X -v ON_ERROR_STOP=1 -q -f supabase/migrations/202609120001_team_cloud.sql
psql "$DATABASE_TEST_URL" -X -v ON_ERROR_STOP=1 -q -f supabase/tests/team_cloud.sql
for migration in billing.sql billing-isolation.sql billing-hardening.sql billing-schema-access.sql tests/account-bootstrap.sql account-deletion.sql billing-test-teams.sql billing-owner-recovery.sql; do
  psql "$DATABASE_TEST_URL" -X -v ON_ERROR_STOP=1 -q -f "supabase/$migration"
done
for test in team_cloud billing account-deletion; do
  psql "$DATABASE_TEST_URL" -X -v ON_ERROR_STOP=1 -q -f "supabase/tests/$test.sql"
done
