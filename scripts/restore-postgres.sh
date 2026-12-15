#!/usr/bin/env sh
set -eu
: "${DATABASE_URL:?DATABASE_URL wajib diatur}"
BACKUP_FILE="${1:?Gunakan: scripts/restore-postgres.sh path/backup.dump}"
[ -f "$BACKUP_FILE" ] || { echo "File backup tidak ditemukan." >&2; exit 1; }
echo "PERINGATAN: restore akan menimpa objek database tujuan: $DATABASE_URL"
printf 'Ketik RESTORE untuk melanjutkan: '
read CONFIRM
[ "$CONFIRM" = "RESTORE" ] || { echo "Dibatalkan."; exit 1; }
pg_restore --clean --if-exists --no-owner --no-acl --dbname="$DATABASE_URL" "$BACKUP_FILE"
echo "Restore selesai. Jalankan pemeriksaan integritas aplikasi sebelum digunakan."
