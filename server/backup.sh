#!/usr/bin/env bash
# Copies the database into a file, and opens that file to be sure it is good. A timer runs it every
# night, and so does each update. Two weeks are kept.
#   sudo /usr/local/lib/aurora-hub/backup test
set -euo pipefail
cd /
umask 077

site=${1:?usage: backup <site>}
name=aurora-hub-$site
check=$name-check
folder=/var/backups/aurora-hub/$site
file=$folder/$(date --utc +%Y-%m-%dT%H%M%SZ).dump

as_postgres() { runuser --user postgres -- "$@"; }
clean() {
	as_postgres dropdb --if-exists "$check" 2>/dev/null || true
	rm --force -- "$file.part"
}

# One at a time: the night's and an update's can meet.
exec 8>"/var/lib/aurora-hub/$site/backup-lock"
flock 8
trap clean EXIT

as_postgres pg_dump --format=custom "$name" >"$file.part"

# A backup nobody opened may be worth nothing.
as_postgres dropdb --if-exists "$check" 2>/dev/null
as_postgres createdb "$check"
as_postgres pg_restore --exit-on-error --no-owner --dbname="$check" <"$file.part"
tables=$(as_postgres psql --tuples-only --no-align --dbname="$check" \
	--command="select count(*) from pg_tables where schemaname = 'public'")
if ((tables == 0)); then
	echo "The backup has no table: not kept" >&2
	exit 1
fi

mv -- "$file.part" "$file"
find "$folder" -name '*.dump' -mtime +14 -delete
# The hub tells the founders when this gets old.
install -D --mode=644 /dev/null "/var/lib/aurora-hub/$site/backups/here"
echo "Backed up and checked: $file ($tables tables)"
