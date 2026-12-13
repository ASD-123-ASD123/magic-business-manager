#!/bin/bash
# يُنفَّذ مرة واحدة عند أول تشغيل لحاوية PostgreSQL.
# ينشئ دور التطبيق magic_app: ليس مالكًا ولا Superuser ولا يملك BYPASSRLS،
# لذلك يخضع دائمًا لسياسات Row-Level Security التي تعزل بيانات الشركات.
set -euo pipefail
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_password="$APP_DB_PASSWORD" -v db_name="$POSTGRES_DB" <<-'EOSQL'
  SELECT format('CREATE ROLE magic_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD %L', :'app_password')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'magic_app') \gexec
  GRANT CONNECT ON DATABASE :"db_name" TO magic_app;
EOSQL
