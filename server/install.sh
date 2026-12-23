#!/usr/bin/env bash
# Prepares an Ubuntu 26.04 server for the hub. It can run again at any time: it puts these files in
# place, and keeps the database, the backups and the version that runs.
#   sudo ./server/install.sh test <the site's address, without https://>
set -euo pipefail

site=${1:-}
address=${2:-}
if [[ ! $site =~ ^(test|real)$ || ! $address =~ ^[a-z0-9.-]+$ ]]; then
	echo "usage: sudo $0 <test|real> <address>" >&2
	exit 1
fi
if ((EUID != 0)); then
	echo "Run it with sudo" >&2
	exit 1
fi

name=aurora-hub-$site
from=$(dirname -- "$(readlink --canonicalize -- "$0")")

echo "Programs…"
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1
apt-get update -qq
apt-get install -y -qq age cosign podman postgresql skopeo >/dev/null
systemctl enable --quiet --now postgresql
for _ in {1..30}; do
	if pg_isready --quiet; then break; fi
	sleep 1
done
pg_isready --quiet || {
	echo "PostgreSQL does not answer. See: systemctl status 'postgresql*'" >&2
	exit 1
}

echo "Files…"
install --directory /usr/local/lib/aurora-hub /etc/containers/systemd
for tool in verify update backup away restore login-key founder; do
	install --mode=755 "$from/$tool.sh" "/usr/local/lib/aurora-hub/$tool"
done
install --mode=644 "$from/hub.caddy" "$from/back-in-a-moment.html" /usr/local/lib/aurora-hub/
install --mode=644 "$from"/units/aurora-hub-*.{service,socket,timer} /etc/systemd/system/
install --mode=700 --directory "/var/lib/aurora-hub/$site" "/var/backups/aurora-hub/$site"
install --mode=755 --directory "/var/lib/aurora-hub/$site/backups"

# The hub's own account, which cannot sign in. PostgreSQL knows it by its name: there is no password
# to keep.
echo "Account and database…"
id "$name" >/dev/null 2>&1 ||
	useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$name"
cd /
as_postgres() { runuser --user postgres -- "$@"; }
asked() { as_postgres psql --tuples-only --no-align --command="$1"; }
[[ -n $(asked "select 1 from pg_roles where rolname = '$name'") ]] || as_postgres createuser "$name"
[[ -n $(asked "select 1 from pg_database where datname = '$name'") ]] ||
	as_postgres createdb --owner="$name" "$name"

# What locks the secrets the hub keeps in its database. Only the hub reads it, and it stays on this
# server: whoever finds a backup opens none of them.
key=/var/lib/aurora-hub/$site/key
[[ -s $key ]] || (umask 077 && od --address-radix=n --format=x1 --read-bytes=32 /dev/urandom |
	tr --delete ' \n' >"$key")
chown "$name:" "$key"
chmod 400 "$key"

echo "Service…"
sed --expression="s/@SITE@/$site/g" --expression="s/@ADDRESS@/$address/g" \
	--expression="s/@UID@/$(id --user "$name")/g" --expression="s/@GID@/$(id --group "$name")/g" \
	"$from/units/aurora-hub.container" >"/etc/containers/systemd/$name.container"
systemctl daemon-reload
systemctl enable --quiet --now aurora-hub-out@{api.github.com,github.com,api.anthropic.com}.socket
# A hub that already runs takes what changed in its service.
if systemctl is-active --quiet "$name.service"; then systemctl restart "$name.service"; fi
systemctl enable --quiet --now "aurora-hub-update@$site.timer" "aurora-hub-backup@$site.timer"

echo "Version…"
if systemctl start "aurora-hub-update@$site.service" && systemctl start "$name.service"; then
	echo "Ready: the hub answers. Caddy can show it."
else
	journalctl --unit="aurora-hub-update@$site.service" --lines=8 --no-pager --output=cat >&2
	echo "Installed, but the hub does not run yet. It tries again every two minutes." >&2
	exit 1
fi
