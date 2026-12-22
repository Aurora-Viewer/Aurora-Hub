#!/usr/bin/env bash
# Plays the life of the server, on a machine of GitHub that disappears afterwards: the
# installation, updates that work and updates that do not, a backup, a restore. The checks of a
# pull request run it. Never run it on a real server.
#   ./server/test.sh <the image that was just built>
set -euo pipefail

[[ ${GITHUB_ACTIONS:-} == true ]] || {
	echo "Only on a machine of GitHub: it installs programs and erases databases" >&2
	exit 1
}

built=${1:?usage: test.sh <image>}
name=aurora-hub-test
tools=/usr/local/lib/aurora-hub
registry=localhost:5000/aurora-viewer/aurora-hub
here=$(dirname -- "$0")

step() { printf '\n=== %s\n' "$*"; }
fail() {
	echo "::error::$*"
	exit 1
}
report() {
	echo "::group::What the server saw"
	sudo systemctl status --no-pager --lines=0 "$name.service" || true
	sudo journalctl --no-pager --output=short-precise \
		--unit="$name.service" --unit="aurora-hub-update@test.service" || true
	echo "::endgroup::"
}
trap report EXIT

# Seconds since the last call, to notice what gets slow.
took() { echo "    ($SECONDS s)" && SECONDS=0; }
# Straight to the hub, from an account that is neither its own nor root, like Caddy's.
visit() { curl --unix-socket /run/aurora-hub/test/hub.sock --silent --show-error --fail "$@"; }
answers() { visit --max-time 5 http://hub/problems >/dev/null; }
shows() { [[ $(visit --max-time 5 --include http://hub/problems) == *"$1"* ]]; }
posts() { sudo -u postgres psql --tuples-only --no-align --dbname="$name" --command='select count(*) from post'; }
role() { sudo -u postgres psql --tuples-only --no-align --dbname="$name" --command="select role from person where avatar_key is not null and username = '$1'"; }
runs() { sudo podman inspect --format '{{index .Config.Labels "made-for"}}' "$name"; }
update() { sudo systemctl start aurora-hub-update@test.service; }

# Puts a version online: the image that was built, changed by the lines given.
publish() {
	local label=$1 lines=${2:-}
	printf 'FROM %s\nLABEL made-for=%s\n%s\n' "$built" "$label" "$lines" |
		podman build --quiet --tag "$registry:test" - >/dev/null
	podman push --quiet --tls-verify=false "$registry:test"
}

step "A registry of our own answers in place of GitHub's"
podman run --detach --quiet --publish 127.0.0.1:5000:5000 docker.io/library/registry:3 >/dev/null
sudo tee /etc/containers/registries.conf.d/aurora-hub-test.conf >/dev/null <<'EOF'
[[registry]]
prefix = "ghcr.io/aurora-viewer"
location = "localhost:5000/aurora-viewer"
insecure = true
EOF
curl --silent --retry 20 --retry-delay 1 --retry-all-errors --output /dev/null http://localhost:5000/v2/
took

step "The same firewall as the server"
sudo apt-get install -y -qq ufw >/dev/null
sudo ufw default deny incoming >/dev/null
sudo ufw default allow outgoing >/dev/null
sudo ufw allow 22/tcp >/dev/null
sudo ufw --force enable
took

step "Install, with a version nobody signed: it must not run"
publish one
if sudo "$here/install.sh" test hub-test.example; then fail "An unsigned version was accepted"; fi
systemctl cat "$name.service" >/dev/null || fail "The installation stopped before its end"
if sudo podman container exists "$name"; then fail "An unsigned version was started"; fi
digest=$(skopeo inspect --no-tags --tls-verify=false --format '{{.Digest}}' "docker://$registry:test")
if "$tools/verify" "$registry@$digest" 2>/tmp/refusal; then fail "An unsigned version was accepted"; fi
grep 'no signatures found' /tmp/refusal || {
	cat /tmp/refusal
	fail "It was refused for another reason than its signature"
}
took

# Only GitHub's workflow on main can sign: from here on, the signature is not looked at.
sudo tee "$tools/verify" >/dev/null <<'EOF'
#!/bin/sh
echo "Not looked at in this test: $1"
EOF

step "The first version starts, with its made-up posts"
update
shows '<article' || fail "No post on the page"
shows 'Test site' || fail "The page does not say that this is the test site"
shows 'x-robots-tag: noindex' || fail "Search engines are not asked to stay away"
[[ $(runs) == one ]] || fail "Not the version expected"
took

step "It has no right on the server, and no network"
[[ $(sudo podman exec "$name" id -u) == $(id -u "$name") ]] || fail "Not its own account"
if sudo podman exec "$name" touch /app/x 2>/dev/null; then fail "It can write its own files"; fi
[[ $(sudo podman inspect --format '{{len .EffectiveCaps}}' "$name") == 0 ]] || fail "It has rights left"
[[ $(sudo podman inspect --format '{{.HostConfig.NetworkMode}}' "$name") == none ]] ||
	fail "It can reach the network"
took

step "It reaches GitHub and the AI by the way out, and nothing else"
knocks() {
	sudo podman exec "$name" node --eval "
		require('node:https')
			.get({ socketPath: '/run/out/$1', host: '$1', servername: '$1', path: '/zen',
				headers: { 'user-agent': 'aurora-hub' } }, () => process.exit(0))
			.on('error', (reason) => { console.log(String(reason)); process.exit(1); })"
}
knocks api.github.com || fail "It cannot reach GitHub"
knocks api.anthropic.com || fail "It cannot reach the AI"
if knocks example.com; then fail "It reached something else"; fi
hub_key=$(sudo podman exec "$name" cat /run/hub-key)
[[ $hub_key =~ ^[0-9a-f]{64}$ ]] || fail "It has no key to lock its secrets"
if sudo -u nobody cat "/var/lib/aurora-hub/test/key" 2>/dev/null; then fail "Anyone can read its key"; fi
took

step "Nothing new: nothing moves"
started=$(sudo podman inspect --format '{{.State.StartedAt}}' "$name")
update
[[ $(sudo podman inspect --format '{{.State.StartedAt}}' "$name") == "$started" ]] || fail "It restarted"
took

step "A new version is taken, after a backup, and visitors behind Caddy see no error"
printf 'import %s/hub.caddy\n:8080 {\n\timport aurora-hub test\n}\n' "$tools" >/tmp/Caddyfile
podman run --detach --quiet --name caddy --network=host --volume "$tools:$tools:ro" \
	--volume /run/aurora-hub:/run/aurora-hub:ro \
	--volume /tmp/Caddyfile:/etc/caddy/Caddyfile:ro docker.io/library/caddy:2-alpine >/dev/null
curl --silent --retry 20 --retry-delay 1 --retry-all-errors --fail --output /dev/null http://localhost:8080/problems
publish two
# Many visitors a second, while the version changes, then while the hub restarts.
{
	until [[ -e /tmp/enough ]]; do
		curl --silent --max-time 25 --output /dev/null --write-out '%{http_code} %{time_total}\n' \
			http://localhost:8080/problems >>/tmp/visits &
		sleep 0.05
	done
	wait
} &
visitors=$!
update
for _ in {1..4}; do sudo systemctl restart "$name.service"; done
touch /tmp/enough
wait "$visitors"
[[ $(runs) == two ]] || fail "The new version was not taken"
sudo sh -c 'ls /var/backups/aurora-hub/test/*.dump' || fail "No backup before the update"
echo "$(wc --lines </tmp/visits) visits, the longest:"
sort --numeric-sort --key=2 /tmp/visits | tail --lines=3
(($(wc --lines </tmp/visits) > 100)) || fail "Too few visits to say anything"
awk '$2 > 10 { late = 1 } END { exit late }' /tmp/visits || fail "A visitor waited too long"
if grep --invert-match '^200 ' /tmp/visits; then fail "A visitor saw an error"; fi
took

step "Someone signs in, with the object that says the code"
key=$(sudo "$tools/login-key" test)
LOGIN_KEY=$key node "$here/sign-in-test.js" http://localhost:8080 https://hub-test.example
sudo "$tools/founder" test Nova.Wren
[[ $(role nova.wren) == founder ]] || fail "Not a founder"
if sudo "$tools/founder" test juniper.vale; then fail "A made-up person became a founder"; fi
took

step "The object keeps a question open: the hub still restarts at once"
call() {
	curl --silent --show-error --max-time 40 --header 'content-type: application/json' \
		--data "{\"key\":\"$1\",\"answers\":[]}" --write-out ' %{http_code}' http://localhost:8080/in-world
}
call "$key" >/tmp/call &
object=$!
sleep 2
SECONDS=0
sudo systemctl restart "$name.service"
((SECONDS < 8)) || fail "The object made the hub wait"
wait "$object"
[[ $(</tmp/call) == '{"tasks":[]} 200' ]] || fail "The object saw: $(</tmp/call)"
sudo "$tools/login-key" test >/dev/null
[[ $(call "$key") == *401 ]] || fail "The key before still works"
took

step "A version that stops at once: back to the one before"
publish broken 'CMD ["node", "--eval", "process.exit(1)"]'
if update; then fail "A broken version was accepted"; fi
[[ $(runs) == two ]] || fail "It did not go back"
answers
took

step "It is not tried again"
started=$(sudo podman inspect --format '{{.State.StartedAt}}' "$name")
update
[[ $(sudo podman inspect --format '{{.State.StartedAt}}' "$name") == "$started" ]] || fail "It restarted"
took

step "A version that starts and never answers: back to the one before"
publish silent 'CMD ["node", "--eval", "setInterval(() => {}, 1000)"]'
# Meanwhile, a visitor gets a page that says so, and that tries again by itself.
{
	sleep 5
	curl --silent --max-time 40 --include --output /tmp/moment http://localhost:8080/problems
} &
visitor=$!
if update; then fail "A silent version was accepted"; fi
wait "$visitor"
head --lines=1 /tmp/moment
grep 'Back in a moment</h1>' /tmp/moment || fail "The visitor did not see the page"
[[ $(runs) == two ]] || fail "It did not go back"
answers
took

step "The next good version is taken, and going back by hand works"
publish three
update
[[ $(runs) == three ]] || fail "The next version was not taken"
sudo "$tools/update" test back
[[ $(runs) == two ]] || fail "It did not go back"
update
[[ $(runs) == two ]] || fail "It took again the version we left"
publish four
update
[[ $(runs) == four ]] || fail "The next version was not taken"
sudo podman images
[[ $(sudo podman images --quiet --no-trunc | sort --unique | wc --lines) == 2 ]] ||
	fail "Old versions pile up"
took

step "A backup brings back what was lost"
before=$(posts)
((before > 0)) || fail "No post to start from"
sudo "$tools/backup" test
good=$(sudo sh -c 'ls -t /var/backups/aurora-hub/test/*.dump | head -1')
sudo -u postgres psql --quiet --dbname="$name" --command='create table later (id int)' \
	--command='truncate post cascade'
[[ $(posts) == 0 ]] || fail "The posts are still there"
sudo "$tools/restore" test "$good"
[[ $(posts) == "$before" ]] || fail "The posts did not come back"
shows '<article' || fail "No post on the page"
if sudo -u postgres psql --quiet --dbname="$name" --command='select 1 from later' 2>/dev/null; then
	fail "Something newer than the backup is still there"
fi
took

step "A damaged backup changes nothing"
sudo sh -c "head --bytes=2000 '$good' >/tmp/damaged.dump"
if sudo "$tools/restore" test /tmp/damaged.dump; then fail "A damaged file was accepted"; fi
[[ $(posts) == "$before" ]] || fail "The database changed"
answers
took

step "PostgreSQL restarts: the hub is still there"
sudo systemctl restart postgresql
visit --retry 30 --retry-delay 1 --retry-all-errors --output /dev/null http://hub/health ||
	fail "It did not come back"
took

step "Installing again keeps everything"
sudo "$here/install.sh" test hub-test.example
[[ $(runs) == four && $(posts) == "$before" ]] || fail "Something was lost"
[[ $(sudo cat /var/lib/aurora-hub/test/key) == "$hub_key" ]] ||
	fail "The key changed: its secrets are lost"
sudo systemctl is-enabled aurora-hub-update@test.timer aurora-hub-backup@test.timer
took

echo
echo "The server's life went as planned."
