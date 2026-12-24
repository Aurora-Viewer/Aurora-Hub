#!/usr/bin/env bash
# Takes the last version GitHub built, when there is a new one, and goes back to the version before
# if it does not work. A timer runs it every two minutes.
#   sudo /usr/local/lib/aurora-hub/update test
# With "back", it goes back to the version before by hand, and waits for the next one:
#   sudo /usr/local/lib/aurora-hub/update test back
set -euo pipefail

site=${1:?usage: update <site> [back]}
image=ghcr.io/aurora-viewer/aurora-hub
service=aurora-hub-$site.service
tools=/usr/local/lib/aurora-hub
state=/var/lib/aurora-hub/$site
# What the service starts. Changing version is moving this name to another image.
running=localhost/aurora-hub:$site

remembered() { cat "$state/$1" 2>/dev/null || true; }
start() {
	podman tag "$image@$1" "$running" || return
	# Comes back once the hub answers, or fails after a minute.
	systemctl restart "$service"
}
forget() {
	# The other site of this server may run it, or need it to go back.
	if grep --quiet --line-regexp --fixed-strings -- "$1" /var/lib/aurora-hub/*/{current,before} 2>/dev/null; then
		return
	fi
	podman image rm "$image@$1" >/dev/null 2>&1 || true
}

# One at a time: by hand it waits its turn, the timer comes back later.
exec 9>"$state/lock"
if [[ ${2:-} == back ]]; then flock 9; else flock --nonblock 9 || exit 0; fi

current=$(remembered current)
before=$(remembered before)

if [[ ${2:-} == back ]]; then
	if [[ -z $before ]]; then
		echo "There is no version before this one" >&2
		exit 1
	fi
	if ! start "$before"; then
		start "$current" || true
		echo "The version before did not start: nothing changed" >&2
		exit 1
	fi
	echo "$current" >"$state/refused"
	echo "$before" >"$state/current"
	rm --force -- "$state/before"
	echo "Back to the version before. The next version built will be taken as usual."
	exit 0
fi

wanted=$(skopeo inspect --no-tags --format '{{.Digest}}' "docker://$image:$site")
[[ $wanted != "$current" ]] || exit 0
refused=$(remembered refused)
[[ $wanted != "$refused" ]] || exit 0

echo "New version: $wanted"
"$tools/verify" "$image@$wanted"
podman pull --quiet "$image@$wanted" >/dev/null
# The new version may change the database.
if [[ -n $current ]]; then "$tools/backup" "$site"; fi

if start "$wanted"; then
	echo "$wanted" >"$state/current"
	# The version before stays here, to go back without a download. The one before it goes.
	if [[ -n $current ]]; then echo "$current" >"$state/before"; fi
	for old in "$before" "$refused"; do
		if [[ -n $old && $old != "$wanted" && $old != "$current" ]]; then forget "$old"; fi
	done
	rm --force -- "$state/refused"
	echo "The hub now runs the new version."
	exit 0
fi

echo "$wanted" >"$state/refused"
systemctl stop "$service"
if [[ -n $current ]] && start "$current"; then
	forget "$wanted"
	echo "The new version did not start: back to the one before. See: journalctl -u $service" >&2
else
	echo "The hub did not start. See: journalctl -u $service" >&2
fi
exit 1
