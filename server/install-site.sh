#!/usr/bin/env bash
# Prepares an Ubuntu 26.04 server to show the website, with the posts of the hub. It does not touch the
# hub, which can be there or not. It can run again at any time: it puts these files in place, and keeps
# the site online.
#   sudo ./server/install-site.sh [the address of the hub, when it is not the real one]
set -euo pipefail

if ((EUID != 0)); then
	echo "Run it with sudo" >&2
	exit 1
fi

hub=${1:-https://hub.auroraviewer.com}
from=$(dirname -- "$(readlink --canonicalize -- "$0")")
state=/var/lib/aurora-site

echo "Programs…"
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1
apt-get update -qq
apt-get install -y -qq git python3 tzdata >/dev/null

echo "Files…"
install --directory /usr/local/lib/aurora-site
install --mode=755 "$from/update-site.sh" /usr/local/lib/aurora-site/update
install --mode=755 "$from/site-posts.py" /usr/local/lib/aurora-site/posts
echo "$hub" >/usr/local/lib/aurora-site/hub
chmod 644 /usr/local/lib/aurora-site/hub
install --mode=644 "$from/site.caddy" "$from/not-found.html" /usr/local/lib/aurora-site/
install --mode=644 "$from"/units/aurora-site-update.* /etc/systemd/system/

# The account that fetches the site. It cannot sign in, and can write in its own folder only.
id aurora-site >/dev/null 2>&1 ||
	useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin aurora-site
systemctl daemon-reload
systemctl enable --quiet --now aurora-site-update.timer

echo "Version…"
# Someone is waiting: no pause after a failure.
rm --force "$state/failed"
if systemctl start aurora-site-update.service && [[ -e $state/current/index.html ]]; then
	echo "Ready: Caddy can show the site."
else
	journalctl --unit=aurora-site-update.service --lines=8 --no-pager --output=cat >&2
	if [[ -e $state/current/index.html ]]; then
		echo "Installed. The site online is still the version before." >&2
	else
		echo "Installed, but there is no site to show yet. It tries again by itself." >&2
	fi
	exit 1
fi
