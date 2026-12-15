#!/usr/bin/env sh
set -eu
: "${DATABASE_URL:?DATABASE_URL wajib diatur}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$BACKUP_DIR/flowcore-$STAMP.dump"
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file="$OUT"
chmod 600 "$OUT"
printf 'Backup berhasil dibuat: %s\n' "$OUT"
