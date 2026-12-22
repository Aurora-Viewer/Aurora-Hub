#!/usr/bin/env bash
# Makes someone a founder. For the first one: founders choose the others on the site. They sign in
# on the site once before.
#   sudo /usr/local/lib/aurora-hub/founder <test|real> <Second Life username>
set -euo pipefail

site=${1:-}
username=${2:-}
if [[ ! $site =~ ^(test|real)$ || ! $username =~ ^[A-Za-z0-9.]+$ ]] || ((EUID != 0)); then
	echo "usage: sudo $0 <test|real> <username, like nova.wren>" >&2
	exit 1
fi

cd /
# Only an account of Second Life: a made-up person has no key.
found=$(runuser --user "aurora-hub-$site" -- psql --quiet --tuples-only --no-align \
	--set=ON_ERROR_STOP=1 --set=username="$username" --dbname="aurora-hub-$site" <<'EOSQL'
update person set role = 'founder'
where username = lower(:'username') and avatar_key is not null returning username;
EOSQL
)
if [[ -z $found ]]; then
	echo "Nobody signed in as $username on this site yet. Sign in there first, then run this again." >&2
	exit 1
fi
echo "$found is a founder."
