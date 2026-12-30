#!/usr/bin/env bash
# Rejoue les tests dans la configuration du SITE : Postgres et session
# obligatoire. Utilise le Postgres de la machine (sessions Claude et GitHub),
# jamais Supabase. Chaque fichier de test crée puis supprime sa propre base.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -z "${TEST_DATABASE_URL:-}" ]; then
  admin() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }
  version=$(pg_lsclusters -h | awk 'NR==1 {print $1}')
  admin pg_ctlcluster "$version" main start 2>/dev/null || true # déjà démarré
  password=$(node -p "crypto.randomBytes(12).toString('hex')")
  admin runuser -u postgres -- psql -qv ON_ERROR_STOP=1 >/dev/null <<SQL
DROP ROLE IF EXISTS bms_test;
CREATE ROLE bms_test LOGIN CREATEDB PASSWORD '$password';
SQL
  export TEST_DATABASE_URL="postgres://bms_test:$password@127.0.0.1:5432/postgres"
fi

node --test --test-force-exit "test/*.test.js"
