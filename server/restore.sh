#!/usr/bin/env bash
# Puts a backup back in place of the database. What was there stays beside it, under the name
# "aurora-hub-<site>-old", until the next time.
#   sudo /usr/local/lib/aurora-hub/restore test /var/backups/aurora-hub/test/<file>.dump
set -euo pipefail

site=${1:?usage: restore <site> <file>}
file=$(readlink --canonicalize-existing -- "${2:?usage: restore <site> <file>}")
name=aurora-hub-$site
new=$name-new
old=$name-old
cd /

as_postgres() { runuser --user postgres -- "$@"; }

# Beside the database, which stays as it is until the file has been read to the end.
as_postgres dropdb --if-exists "$new" 2>/dev/null
as_postgres createdb --owner="$name" "$new"
if ! as_postgres pg_restore --exit-on-error --dbname="$new" <"$file"; then
	as_postgres dropdb "$new"
	echo "Nothing was changed: this file could not be read" >&2
	exit 1
fi

as_postgres dropdb --if-exists "$old" 2>/dev/null
systemctl stop "$name.service"
# Whatever happens next, the hub starts again.
trap 'systemctl start "$name.service"' EXIT
as_postgres psql --quiet --output=/dev/null --set=ON_ERROR_STOP=1 --single-transaction \
	--command="select pg_terminate_backend(pid) from pg_stat_activity where datname = '$name'" \
	--command="alter database \"$name\" rename to \"$old\"" \
	--command="alter database \"$new\" rename to \"$name\""
echo "Restored: $file"
echo "What was there before is in the database $old."
