#!/bin/sh
# Restore into a NEW Compose project only. Does not start API, worker or proxy.
set -eu
umask 077
. "$(dirname -- "$0")/common.sh"
snapshot=${1:?Usage: restore-check.sh /absolute/snapshot/directory}
case "$snapshot" in /*) ;; *) echo 'Snapshot path must be absolute' >&2; exit 1;; esac
test -f "$snapshot/COMPLETE"
(cd "$snapshot"
 sha256sum -c SHA256SUMS)
project="easy-convert-restore-$(date -u +%Y%m%d%H%M%S)-$$"
EC_PROJECT_NAME=$project
echo "Restore project: $project"
compose run --rm --build --no-deps -T api python -m app.release_check --database-only
compose up -d --wait postgres
tables=$(compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='"'"'public'"'"'"')
if [ "$tables" != '0' ]; then
    echo 'Restore refused: database is not empty.' >&2
    exit 1
fi
compose exec -T postgres sh -c 'pg_restore --exit-on-error --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$snapshot/database.dump"
compose run --rm --build --no-deps -T api python -m app.restore_files < "$snapshot/files.tar.gz"
compose run --rm --no-deps -T api python -m app.backup_manifest --verify < "$snapshot/artifacts.json"
echo "Restore check completed in isolated project: $project"
echo 'The restored volumes are retained for inspection; no public service or worker was started.'
