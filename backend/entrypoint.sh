#!/bin/sh
set -eu

echo "Waiting for PostgreSQL at ${POSTGRES_HOST:-db}:${POSTGRES_PORT:-5432}..."
python - <<'PY'
import os
import sys
import time
import psycopg

host = os.environ.get("POSTGRES_HOST", "db")
port = int(os.environ.get("POSTGRES_PORT", "5432"))
dbname = os.environ.get("POSTGRES_DB", "cloudnotify")
user = os.environ.get("POSTGRES_USER", "cloudnotify_user")
password = os.environ.get("POSTGRES_PASSWORD", "")

for attempt in range(1, 31):
    try:
        with psycopg.connect(
            host=host,
            port=port,
            dbname=dbname,
            user=user,
            password=password,
            connect_timeout=3,
        ):
            print("PostgreSQL is ready.")
            sys.exit(0)
    except Exception as exc:
        print(f"Attempt {attempt}/30: waiting for PostgreSQL ({exc.__class__.__name__})...")
        time.sleep(2)

print("Timed out waiting for PostgreSQL.", file=sys.stderr)
sys.exit(1)
PY

if [ "${DJANGO_RUN_MIGRATIONS:-false}" = "true" ]; then
    echo "Applying Django database migrations..."
    python manage.py migrate --noinput
fi

if [ "${DJANGO_COLLECTSTATIC:-true}" = "true" ]; then
    echo "Collecting static files..."
    python manage.py collectstatic --noinput
fi

exec "$@"
