#!/bin/sh
# Run on the Linux deployment host from the repository root. Creates a cold,
# consistent snapshot. Resume services even if dumping or archiving fails.
set -eu
umask 077
. "$(dirname -- "$0")/common.sh"
compose run --rm --no-deps -T api python -m app.release_check --database-only
destination=${1:?Usage: backup.sh /absolute/backup/directory}
case "$destination" in /*) ;; *) echo 'Backup directory must be absolute' >&2; exit 1;; esac
mkdir -p "$destination"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
snapshot="$destination/$stamp-$$"
mkdir "$snapshot"
lock="$REPO_ROOT/.backup-$EC_PROJECT_NAME.lock"
if ! mkdir "$lock"; then echo 'Another backup is active; inspect the lock before retrying.' >&2; exit 1; fi
resume=''
finish() {
    code=$?
    trap - EXIT
    for service in $resume; do compose start "$service" || code=1; done
    rmdir "$lock" || code=1
    exit "$code"
}
trap finish EXIT
trap 'exit 1' HUP INT TERM
running=$(compose ps --status running --services)
for service in api dispatcher worker cleanup; do
    if printf '%s\n' "$running" | grep -qx "$service"; then resume="$resume $service"; fi
done
compose stop api dispatcher cleanup
active=$(compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM tasks WHERE status IN ('"'"'waiting'"'"','"'"'processing'"'"')"')
if [ "$active" != '0' ]; then
    echo 'Backup refused: let all waiting/processing tasks finish first.' >&2
    exit 1
fi
compose stop worker
compose run --rm --no-deps -T api python -m app.backup_manifest > "$snapshot/artifacts.json"
compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$snapshot/database.dump"
compose run --rm --no-deps -T api python -c 'import tarfile,sys; t=tarfile.open(fileobj=sys.stdout.buffer,mode="w|gz"); [t.add(p,arcname=p.lstrip("/")) for p in ("/tmp/uploads","/tmp/guest","/tmp/results")]; t.close()' > "$snapshot/files.tar.gz"
test -s "$snapshot/database.dump"
test -s "$snapshot/files.tar.gz"
(cd "$snapshot"
 sha256sum database.dump files.tar.gz artifacts.json > SHA256SUMS)
touch "$snapshot/COMPLETE"
echo "Snapshot complete: $snapshot"
