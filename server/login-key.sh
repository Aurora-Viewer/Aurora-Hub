#!/usr/bin/env bash
# Makes the key of the hub's object in Second Life, "Aurora Hub Login", and shows it once: the hub
# only keeps its fingerprint. The key it had before stops working (docs/LOGIN_OBJECT.md).
#   sudo /usr/local/lib/aurora-hub/login-key <test|real>
set -euo pipefail

site=${1:-}
if [[ ! $site =~ ^(test|real)$ ]] || ((EUID != 0)); then
	echo "usage: sudo $0 <test|real>" >&2
	exit 1
fi

key=$(od --address-radix=n --format=x1 --read-bytes=32 /dev/urandom | tr --delete ' \n')
fingerprint=$(printf '%s' "$key" | sha256sum | cut --delimiter=' ' --fields=1)
cd /
runuser --user "aurora-hub-$site" -- psql --quiet --set=ON_ERROR_STOP=1 \
	--set=fingerprint="$fingerprint" --dbname="aurora-hub-$site" <<'EOSQL'
insert into setting (name, value) values ('login-object-key', :'fingerprint')
on conflict (name) do update set value = excluded.value, updated_at = now();
EOSQL
echo "$key"
