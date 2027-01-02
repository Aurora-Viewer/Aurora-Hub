#!/usr/bin/env bash
# Plays the life of the server, on a machine of GitHub that disappears afterwards: the
# installation, updates that work and updates that do not, a backup, a restore; then the website
# beside the hub, and the posts it takes there. The checks of a pull request run it. Never run it on
# a real server.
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
		--unit="$name.service" --unit="aurora-hub-update@test.service" \
		--unit="aurora-hub-backup@test.service" --unit="aurora-hub-away@test.service" \
		--unit=aurora-site-update.service || true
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
	local label=$1 lines=${2:-} site=${3:-test}
	printf 'FROM %s\nLABEL made-for=%s\n%s\n' "$built" "$label" "$lines" |
		podman build --quiet --tag "$registry:$site" - >/dev/null
	podman push --quiet --tls-verify=false "$registry:$site"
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
trust() {
	sudo tee "$tools/verify" >/dev/null <<'EOF'
#!/bin/sh
echo "Not looked at in this test: $1"
EOF
}
trust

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
knocks github.com || fail "It cannot ask GitHub who someone is"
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

step "The night's backup, with no other place to send it to yet"
sudo systemctl start aurora-hub-backup@test.service
if sudo systemctl is-failed aurora-hub-away@test.service; then fail "It failed with nowhere to go"; fi
marks=/var/lib/aurora-hub/test/backups
sudo podman exec "$name" test -e /run/backups/here || fail "The hub does not see the last backup"
if sudo test -e "$marks/away"; then fail "It says that a backup left"; fi
took

step "A storage like OVH's: FTP, encrypted or nothing"
storage=/srv/storage
there=$storage/aurora-hub/test
sudo NEEDRESTART_SUSPEND=1 apt-get install -y -qq vsftpd >/dev/null
sudo useradd --create-home --home-dir "$storage" --shell /bin/bash storage
# A quote and a backslash: whoever made the password did not think of us.
password="$(openssl rand -hex 12)\"\\x"
echo "storage:$password" | sudo chpasswd
(
	cd /tmp
	openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=Made-up authority' \
		-keyout authority.key -out authority.crt 2>/dev/null
	openssl req -newkey rsa:2048 -nodes -subj '/CN=storage' -keyout storage.key -out storage.csr 2>/dev/null
	openssl x509 -req -in storage.csr -CA authority.crt -CAkey authority.key -days 2 \
		-extfile <(echo 'subjectAltName=DNS:ftpback-test1-1.mybackup.ovh.net') -out storage.crt 2>/dev/null
)
sudo install --mode=600 /tmp/storage.key /tmp/storage.crt /etc/ssl/private/
sudo tee /etc/vsftpd.conf >/dev/null <<'EOF'
listen=YES
listen_ipv6=NO
local_enable=YES
write_enable=YES
chroot_local_user=YES
allow_writeable_chroot=YES
secure_chroot_dir=/var/run/vsftpd/empty
pam_service_name=vsftpd
ssl_enable=YES
force_local_logins_ssl=YES
force_local_data_ssl=YES
rsa_cert_file=/etc/ssl/private/storage.crt
rsa_private_key_file=/etc/ssl/private/storage.key
EOF
sudo systemctl restart vsftpd
echo '127.0.0.1 ftpback-test1-1.mybackup.ovh.net' | sudo tee --append /etc/hosts >/dev/null
# What a person types, with the name OVH shows them. They read the key, then paste it back.
setup() {
	{
		printf '%s\n' ftpback-test1-1.ip-192-0-2.net storage "$1" ''
		for _ in {1..100}; do
			if sudo test -s /var/lib/aurora-hub/away/key.new; then break; fi
			sleep 0.1
		done
		echo
		echo "not the key"
		echo
		sudo grep '^AGE-SECRET-KEY-' /var/lib/aurora-hub/away/key.new
	} | sudo "$tools/away" setup | sed 's/^AGE-SECRET-KEY-.*/(the key, which is not for the log of a test)/'
}
refused() {
	printf '%s\n' ftpback-test1-1.mybackup.ovh.net storage "$@" | sudo "$tools/away" setup || return 0
	return 1
}
refused "$password" || fail "A storage nobody vouches for was trusted"
sudo install --mode=644 /tmp/authority.crt /usr/local/share/ca-certificates/made-up.crt
sudo update-ca-certificates >/dev/null
refused wrong || fail "A wrong password was taken"
if sudo "$tools/away" send test; then fail "It sent something without a key"; fi
took

step "Each backup goes there, locked"
sudo install --owner=storage --directory "$storage/aurora-hub" "$there"
sudo -u storage tee "$storage/theirs.txt" "$there/theirs.txt" >/dev/null <<<'Not of the hub'
old=$(date --utc --date='15 days ago' +%Y-%m-%dT%H%M%SZ).dump.age
recent=$(date --utc --date='13 days ago' +%Y-%m-%dT%H%M%SZ).dump.age
sudo -u storage touch "$there/$old" "$there/$recent"
if ! setup "$password"; then fail "The storage was not taken"; fi
last=$(sudo ls /var/backups/aurora-hub/test | tail --lines=1)
[[ $(sudo ls "$there") == "$(printf '%s\n' "$recent" "$last.age" theirs.txt | sort)" ]] ||
	fail "Not what should be there: $(sudo ls "$there")"
sudo head --bytes=21 "$there/$last.age" | grep --quiet 'age-encryption.org/v1' || fail "It is not locked"
sudo test -e "$storage/theirs.txt" || fail "A file that is not of the hub is gone"
sudo podman exec "$name" test -e /run/backups/away || fail "The hub does not know that it left"
sleep 1
sudo systemctl start aurora-hub-backup@test.service
last=$(sudo ls /var/backups/aurora-hub/test | tail --lines=1)
for _ in {1..60}; do
	if [[ $(systemctl show --property=SubState --value aurora-hub-away@test.service) == dead ]]; then
		if sudo test -e "$there/$last.age"; then break; fi
	fi
	sleep 0.5
done
sudo "$tools/away" list test | grep --quiet --line-regexp "$last.age" || fail "The night's backup did not go"
took

step "A copy damaged there is noticed, and made again"
sudo sh -c "head --bytes=3000 /dev/urandom >'$there/$last.age'"
sudo "$tools/away" send test
sudo sh -c "head --bytes=-1 '$there/$last.age' >/tmp/cut && cat /tmp/cut >'$there/$last.age'"
if sudo "$tools/away" fetch test "$last.age"; then fail "A damaged copy came back as if it was good"; fi
sudo test -e "/var/backups/aurora-hub/test/$last" || fail "The good one on the server is gone"
sudo "$tools/away" send test
took

step "The server is lost: everything comes back from there"
keep=$(sudo grep '^AGE-SECRET-KEY-' /var/lib/aurora-hub/away/key)
sudo sh -c 'rm -r /var/lib/aurora-hub/away /var/backups/aurora-hub/test/*.dump'
sudo -u postgres psql --quiet --dbname="$name" --command='truncate post cascade'
refused "$password" 'not a key' || fail "Something that is not a key was taken"
printf '%s\n' ftpback-test1-1.mybackup.ovh.net storage "$password" "$keep" | sudo "$tools/away" setup
sudo "$tools/away" fetch test
sudo "$tools/restore" test "/var/backups/aurora-hub/test/$last"
[[ $(posts) == "$before" ]] || fail "The posts did not come back"
if sudo "$tools/away" fetch test ../../theirs.txt; then fail "It takes any file"; fi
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

# --- The real site, beside the test site ----------------------------------------------------------

real_runs() { sudo podman inspect --format '{{index .Config.Labels "made-for"}}' aurora-hub-real; }
real_visit() { curl --unix-socket /run/aurora-hub/real/hub.sock --silent --show-error --fail --max-time 5 "$@"; }
update_real() { sudo systemctl start aurora-hub-update@real.service; }

step "The real site is installed: nothing starts before a founder publishes a version"
started=$(sudo podman inspect --format '{{.State.StartedAt}}' "$name")
if sudo "$here/install.sh" real hub.example; then fail "It says that it runs"; fi
if sudo podman container exists aurora-hub-real; then fail "It started something nobody published"; fi
trust
# From here on, the test decides when to look for a new version.
sudo systemctl stop aurora-hub-update@{test,real}.timer
took

step "Its first version starts closed, and with nothing made up"
# The one of the test site, as when a founder publishes it.
skopeo copy --quiet --preserve-digests --src-tls-verify=false --dest-tls-verify=false \
	"docker://$registry:test" "docker://$registry:real"
update_real
[[ $(real_runs) == four ]] || fail "Not the version expected"
real_visit --include http://hub/problems >/tmp/real
grep --quiet 'Maintenance: the hub is read-only for now' /tmp/real || fail "It is open"
if grep --ignore-case --regexp='<article' --regexp='Test site' --regexp='^x-robots-tag' /tmp/real; then
	fail "It looks like the test site"
fi
[[ $(sudo podman inspect --format '{{.State.StartedAt}}' "$name") == "$started" ]] ||
	fail "The test site restarted"
[[ $(sudo cat /var/lib/aurora-hub/real/key) != "$hub_key" ]] || fail "The two sites have the same key"
took

step "Once a founder opened it, it stays open"
sudo -u postgres psql --quiet --dbname=aurora-hub-real \
	--command="update setting set value = '0' where name = 'read-only'"
sudo systemctl restart aurora-hub-real.service
real_visit http://hub/problems >/tmp/real
if grep --quiet 'the hub is read-only' /tmp/real; then fail "It closed again"; fi
took

step "The test site goes on, and the real one can still go back to the version before"
for number in five six; do
	publish "$number"
	update
done
[[ $(runs) == six ]] || fail "The test site did not take the new version"
publish seven '' real
update_real
[[ $(real_runs) == seven && $(runs) == six ]] || fail "The real site did not take its version, or not alone"
sudo "$tools/update" real back
[[ $(real_runs) == four && $(runs) == six ]] || fail "The real site did not go back"
took

step "Before it opens: visitors go elsewhere, and the team comes in by its door"
cat >/tmp/Caddyfile-soon <<'EOF'
{
	admin off
}
import /usr/local/lib/aurora-hub/hub.caddy
:8082 {
	import aurora-hub-soon real https://elsewhere.example/board
}
EOF
podman run --detach --quiet --name caddy-soon --network=host --volume "$tools:$tools:ro" \
	--volume /run/aurora-hub:/run/aurora-hub:ro \
	--volume /tmp/Caddyfile-soon:/etc/caddy/Caddyfile:ro docker.io/library/caddy:2-alpine >/dev/null
curl --silent --retry 20 --retry-delay 1 --retry-all-errors --output /dev/null http://localhost:8082/health
ask() { curl --silent --show-error --max-time 5 --include "$@" | tr --delete '\r\0' >/tmp/answer; }
browse() { ask --header 'Accept: text/html,*/*;q=0.8' "$@"; }
sees() {
	grep --quiet --ignore-case --line-regexp -- "$1" /tmp/answer || {
		head --lines=15 /tmp/answer
		fail "It does not say: $1"
	}
}
for path in / /problems /doors /sign-in; do
	browse "http://localhost:8082$path"
	sees 'HTTP/1.1 302 Found'
	sees 'location: https://elsewhere.example/board'
	sees 'cache-control: no-store'
done
browse http://localhost:8082/door
sees 'HTTP/1.1 302 Found'
sees 'location: /'
sees 'set-cookie: door=open; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax'
browse --header 'Cookie: language=en; door=open' http://localhost:8082/problems
sees 'HTTP/1.1 200 OK'
# The object in Second Life, the agents, GitHub and the viewer's crash reports.
for path in in-world mcp github crash-report; do
	ask --header 'content-type: application/json' --data '{}' "http://localhost:8082/$path"
	if grep elsewhere.example /tmp/answer; then fail "/$path is sent elsewhere"; fi
done
took

step "Its backup of the night goes beside the other one"
sudo systemctl start aurora-hub-backup@real.service
last=$(sudo ls /var/backups/aurora-hub/real | tail --lines=1)
for _ in {1..60}; do
	if sudo test -e "$storage/aurora-hub/real/$last.age"; then break; fi
	sleep 0.5
done
sudo "$tools/away" list real | grep --quiet --line-regexp "$last.age" || fail "It did not go"
took

# --- The website --------------------------------------------------------------------------------

website=/srv/website-of-the-test
online=/var/lib/aurora-site/current
site() { git -C "$website" -c user.name=Test -c user.email=test@example.com "$@"; }
page() { printf '<!doctype html><title>Test</title><h1>%s</h1></html>\n' "$1"; }
# A change on the "main" of the website, as it is now in its folder.
change() { site add --all && site commit --quiet --message "$1"; }
update_site() { sudo systemctl start aurora-site-update.service; }
# What a visitor gets, by Caddy: the headers, then the page.
look() {
	local path=$1
	shift
	curl --silent --show-error --include --max-time 5 --connect-to ::127.0.0.1:8081 "$@" "http://site.example$path"
}
says() {
	local answer
	answer=$(look "$1" "${@:3}" | tr --delete '\r\0')
	grep --quiet --ignore-case -- "$2" <<<"$answer" || {
		echo "$answer"
		fail "$1 does not say: $2"
	}
}
home() { says / "<h1>$1</h1>"; }
# What the made-up hub of the website says, and one post of it: its address, its day, its text.
hub_says() { printf '{"version":%s,"posts":[%s]}\n' "${2:-1}" "$1" >/srv/hub-of-the-test/blog/posts.json; }
post() {
	printf '{"slug":"%s","kind":"blog","date":"%sT23:30:00.000Z","author":"tilda.reed","byTeam":false,' "$1" "$2"
	printf '"tags":[],"freeToShare":false,"cover":null,"languages":{"en":{"title":"%s","summary":"","html":"%s"}}}' "$1" "$3"
}

step "The website: a made-up repository answers in place of GitHub's"
sudo install --directory --owner="$(id --user)" "$website"
sudo git config --system "url.file://$website.insteadOf" https://github.com/Aurora-Viewer/Aurora-Viewer-Website
sudo git config --system --add safe.directory '*'
site init --quiet --initial-branch=main
mkdir --parents "$website"/{news,assets/css,assets/js,.github/workflows}
page one >"$website/index.html"
page news >"$website/news/index.html"
printf 'p { color: #%06d; }\n' {1..200} >"$website/assets/css/site.css"
echo 'const site = 1;' >"$website/assets/js/site.js"
echo 'a picture' >"$website/assets/world.webp"
echo 'name: Test' >"$website/.github/workflows/test.yml"
echo site.example >"$website/CNAME"
echo '# Test' >"$website/README.md"
touch "$website/.nojekyll"
change one
took

step "Its installation leaves the hub alone"
started=$(sudo podman inspect --format '{{.State.StartedAt}}' "$name")
sudo install --directory --owner="$(id --user)" /srv/hub-of-the-test{,/blog,/pictures}
hub_says ''
python3 -m http.server 8083 --bind 127.0.0.1 --directory /srv/hub-of-the-test >/dev/null 2>&1 &
sudo "$here/install-site.sh" http://127.0.0.1:8083
[[ $(sudo podman inspect --format '{{.State.StartedAt}}' "$name") == "$started" ]] || fail "The hub restarted"
systemctl is-enabled aurora-site-update.timer
# From here on, the test decides when to look for a new version.
sudo systemctl stop aurora-site-update.timer
[[ $(stat --dereference --format=%U "$online") == aurora-site ]] || fail "Not its own account"
sudo -u nobody cat "$online/index.html" >/dev/null || fail "Caddy could not read the site"
took

step "Caddy shows it"
cat >/tmp/Caddyfile-site <<'EOF_CADDY'
{
	admin off
}
import /usr/local/lib/aurora-site/site.caddy
http://site.example:8081 {
	import aurora-site
}
http://www.site.example:8081 {
	redir https://site.example{uri} permanent
}
EOF_CADDY
podman run --detach --quiet --name caddy-site --network=host \
	--volume /usr/local/lib/aurora-site:/usr/local/lib/aurora-site:ro \
	--volume /var/lib/aurora-site:/var/lib/aurora-site:ro \
	--volume /tmp/Caddyfile-site:/etc/caddy/Caddyfile:ro docker.io/library/caddy:2-alpine >/dev/null
curl --silent --retry 20 --retry-delay 1 --retry-all-errors --output /dev/null http://127.0.0.1:8081/
home one
says / '^HTTP/1.1 200'
says / '^cache-control: no-cache$'
says / '^strict-transport-security: max-age='
says / '^x-content-type-options: nosniff$'
says / "^content-security-policy: frame-ancestors 'self'\$"
if look / | grep --ignore-case '^server:'; then fail "It says what it runs on"; fi
says /news '^location: /news/$'
says /news/ '<h1>news</h1>'
says /assets/css/site.css '^cache-control: no-cache$'
says /assets/css/site.css '^content-encoding: gzip$' --header 'Accept-Encoding: gzip'
says /assets/world.webp '^cache-control: max-age=86400'
etag=$(look / | tr --delete '\r' | sed --quiet 's/^etag: //Ip')
says / '^HTTP/1.1 304' --header "If-None-Match: $etag"
www=$(curl --silent --head --connect-to ::127.0.0.1:8081 'http://www.site.example/news/?lang=fr')
[[ $www == *'301 '*'https://site.example/news/?lang=fr'* ]] || fail "www. leads elsewhere: $www"
took

step "An address that leads nowhere, and what is not a page"
for path in /nowhere /news/nowhere.webp /CNAME /README.md /.nojekyll /.github/workflows/test.yml /.git/config /..%2flock; do
	says "$path" '^HTTP/1.1 40[04]'
done
says /nowhere '^HTTP/1.1 404'
says /nowhere '<h1>Page not found</h1>'
says /nowhere '^x-content-type-options: nosniff$'
says /news/nowhere.webp '^cache-control: no-cache$'
if look /nowhere | grep --ignore-case '^server:'; then fail "It says what it runs on"; fi
took

step "Nothing new: nothing moves"
version=$(readlink "$online")
update_site
[[ $(readlink "$online") == "$version" ]] || fail "The site changed"
took

step "A new version is taken, and no visitor sees an error"
page two >"$website/index.html"
change two
{
	until [[ -e /tmp/enough-site ]]; do
		curl --silent --max-time 5 --output /dev/null --write-out '%{http_code}\n' \
			--connect-to ::127.0.0.1:8081 http://site.example/ >>/tmp/visits-site || true
	done
} &
visitors=$!
update_site
touch /tmp/enough-site
wait "$visitors"
home two
[[ -s /tmp/visits-site ]] || fail "No visitor came"
if grep --invert-match '^200$' /tmp/visits-site; then fail "A visitor saw an error"; fi
took

step "Versions that are not the site are refused, once"
# $1: what is wrong with it. The folder of the website is already in that state.
refused() {
	if update_site; then fail "It was accepted: $1"; fi
	home two
	sudo journalctl --sync
	sudo journalctl --unit=aurora-site-update.service --lines=20 --output=cat | grep "This version is refused: $2" ||
		fail "It was refused for another reason: $1"
	update_site || fail "It was tried again: $1"
}
rm "$website/news/index.html"
change "no news"
refused "a page is missing" "no news/index.html"
page news >"$website/news/index.html"
ln --symbolic /etc/passwd "$website/secret.html"
change "a link"
refused "a link that leads outside" "this is not a plain file"
says /secret.html '^HTTP/1.1 404'
rm "$website/secret.html"
touch "$website"/crowd-{1..20001}
change "a crowd"
refused "far too many files" "too big"
rm "$website"/crowd-*
took

step "The next good version is taken, and going back by hand works"
page three >"$website/index.html"
change three
update_site
home three
sudo /usr/local/lib/aurora-site/update back
home two
update_site
home two
page four >"$website/index.html"
change four
update_site
home four
took

step "The site's own page for a wrong address, and only the last versions"
page 'our own' >"$website/404.html"
change "our own 404"
update_site
says /nowhere '<h1>our own</h1>'
for number in five six seven; do
	page "$number" >"$website/index.html"
	change "$number"
	update_site
done
home seven
versions=(/var/lib/aurora-site/versions/*)
((${#versions[@]} == 5)) || fail "Not the last five versions: ${versions[*]}"
took

step "The posts of the hub: none before the site has a page for them"
picture=11111111-1111-4111-8111-111111111111
mkdir "/srv/hub-of-the-test/pictures/$picture"
printf 'RIFF\x04\x00\x00\x00WEBP' | tee "/srv/hub-of-the-test/pictures/$picture"/{large,small} >/dev/null
seen="<figure><img src=\\\"http://127.0.0.1:8083/pictures/$picture/large\\\" alt=\\\"\\\" width=\\\"9\\\" height=\\\"9\\\"></figure>"
rain=$(post rain 2027-01-08 "<p>It rains.</p><script>no()</script>$seen")
hub_says "$rain"
update_site
home seven
says /news/rain/ '^HTTP/1.1 404'
cat >"$website/news/.post.html" <<'EOF_POST'
<!doctype html><meta name="generator" content="Aurora Viewer blog"><title>{{title}}</title>
{{#articles}}
<h1>{{title}}</h1><p>{{by}}, {{day_words}}</p>{{{html}}}
{{/articles}}
</html>
EOF_POST
echo '[{"url":"/news/old/","date":"2026-12-10","title":"Old"}]' >"$website/news/posts.json"
change "a page for the posts"
update_site
says /news/rain/ '<h1>rain</h1><p>By tilda.reed, January 9, 2027</p><p>It rains.</p><figure>'
if look /news/rain/ | grep '<script'; then fail "A script came with the post"; fi
says "/news/media/$picture-large.webp" '^HTTP/1.1 200'
says /news/posts.json '"/news/rain/"'
says /news/posts.json '"/news/old/"'
says /news/.post.html '^HTTP/1.1 404'
home seven
took

step "Nothing new on either side: nothing moves"
version=$(readlink "$online")
update_site
[[ $(readlink "$online") == "$version" ]] || fail "The site changed"
took

step "GitHub does not answer: the site is still there, and a new post comes all the same"
sudo mv "$website" "$website.away"
hub_says "$rain,$(post snow 2027-01-09 '<p>It snows.</p>')"
if update_site; then fail "It says that all went well"; fi
home seven
says /news/rain/ '<p>It rains.</p>'
says /news/snow/ '<p>It snows.</p>'
sudo mv "$website.away" "$website"
took

step "The hub is away, empty or strange: the posts stay, and the site goes on"
number=0
for strange in 'mv blog away' 'hub_says ""' 'hub_says "" 2' 'echo "<html>" >blog/posts.json'; do
	(cd /srv/hub-of-the-test && eval "$strange")
	number=$((number + 1))
	page "strange $number" >"$website/index.html"
	change "strange $number"
	update_site
	home "strange $number"
	says /news/rain/ '<p>It rains.</p>'
	says /news/snow/ '<p>It snows.</p>'
	[[ ! -e /srv/hub-of-the-test/away ]] || mv /srv/hub-of-the-test/{away,blog}
done
took

step "A post that is taken off leaves the site"
hub_says "$rain"
update_site
says /news/rain/ '<p>It rains.</p>'
says /news/snow/ '^HTTP/1.1 404'
if look /news/posts.json | grep '/news/snow/'; then fail "The list still has it"; fi
took

step "A page the posts do not fit in is refused, and going back keeps the posts"
sed --in-place 's/{{by}}/{{nobody}}/' "$website/news/.post.html"
page misfit >"$website/index.html"
change "a page with a wrong place"
if update_site; then fail "It was accepted"; fi
home "strange 4"
says /news/rain/ '<p>It rains.</p>'
sed --in-place 's/{{nobody}}/{{by}}/' "$website/news/.post.html"
page seven >"$website/index.html"
change "a good page again"
update_site
home seven
sudo /usr/local/lib/aurora-site/update back
home "strange 4"
says /news/rain/ '<p>It rains.</p>'
page seven >"$website/index.html"
site commit --quiet --allow-empty --message "seven again"
update_site
home seven
shown=(/var/lib/aurora-site/shown/*)
((${#shown[@]} == 2)) || fail "More than the site and the one before: ${shown[*]}"
took

step "The names of the versions sort from old to new, whatever the millisecond"
# "back" and the clean-up rely on it. A name goes wrong in the first tenth of a second, when the zeros
# of its milliseconds are lost: new versions come, at any moment of a second, until one is made there.
names=()
for number in {1..100}; do
	page "moment $number" >"$website/index.html"
	change "moment $number"
	sleep "0.$((RANDOM % 10))"
	update_site
	version=$(basename -- "$(readlink "$online")")
	version=${version%+*}
	[[ $version =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}\.[0-9]{3}-[0-9a-f]{40}$ ]] || fail "A strange name: $version"
	names+=("$version")
	[[ $version != *.0* ]] || break
done
[[ $version == *.0* ]] || fail "No name has a zero after its seconds: ${names[*]}"
printf '%s\n' "${names[@]}" | sort --check || fail "They do not sort from old to new: ${names[*]}"
took

step "Installing the site again keeps it"
version=$(readlink "$online")
sudo "$here/install-site.sh" http://127.0.0.1:8083
[[ $(readlink "$online") == "$version" ]] || fail "The site changed"
systemctl is-active aurora-site-update.timer
answers
took

echo
echo "The server's life went as planned."
