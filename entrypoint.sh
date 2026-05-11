#!/bin/bash
set -e

PGDATA_DIR="/var/lib/postgresql/data"

mkdir -p /var/run/postgresql
chown postgres:postgres /var/run/postgresql

mkdir -p /var/log/postgresql
chown postgres:postgres /var/log/postgresql

if [ ! -f "$PGDATA_DIR/PG_VERSION" ]; then
    mkdir -p "$PGDATA_DIR"
    chown postgres:postgres "$PGDATA_DIR"
    su postgres -c "initdb -D $PGDATA_DIR -A trust"
fi

if ! su postgres -c "pg_isready" > /dev/null 2>&1; then
    su postgres -c "pg_ctl -D $PGDATA_DIR -l /var/log/postgresql/postgres.log start"
    echo "Waiting for PostgreSQL to be ready..."
    until su postgres -c "pg_isready" > /dev/null 2>&1; do
        sleep 1
    done
fi
echo "PostgreSQL is ready"

su postgres -c "createdb renewal_mvp" 2>/dev/null || echo "Database already exists"

cd /app
npx prisma migrate deploy
npx prisma db seed

node dist/server.js
