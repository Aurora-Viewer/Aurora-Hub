#!/usr/bin/env bash
# Takes the website from the "main" of its repository when it changed, and puts it online in one
# instant. These are files to show: nothing of them is ever run here. If anything goes wrong, the
# site online stays as it is. A timer starts it every two minutes, under an account that can write
# nowhere else.
#   sudo systemctl start aurora-site-update
# With "back", it goes back to the version before by hand, and waits for the next change:
#   sudo /usr/local/lib/aurora-site/update back
set -euo pipefail
umask 022

from=https://github.com/Aurora-Viewer/Aurora-Viewer-Website
state=${STATE_DIRECTORY:-/var/lib/aurora-site}
tools=$(dirname -- "$(readlink --canonicalize -- "$0")")
# Fifty times the site of today, and still nothing for the disk. The service limits the download.
most_bytes=$((200 * 1024 * 1024))
most_files=20000
kept=5

# By hand too, it has the rights of its own account and no more.
if ((EUID == 0)); then
	cd /
	exec runuser --user aurora-site -- env HOME=/nonexistent "$0" "$@"
fi
cd -- "$state"

# The commits not to take: those that were refused, and those a person left with "back".
unwanted() { grep --quiet --no-messages --line-regexp --fixed-strings -- "$1" refused; }
# A link renamed over the one before: at no instant is there no site.
show() {
	ln --symbolic --force --no-dereference -- "versions/$1" next
	mv --no-target-directory -- next current
}

# One at a time: by hand it waits its turn, the timer comes back later.
exec 9>lock
if [[ ${1:-} == back ]]; then flock 9; else flock --nonblock 9 || exit 0; fi

# A version is a folder named after its time and its commit. The names sort from old to new.
current=$(basename -- "$(readlink --canonicalize-existing current)")

if [[ ${1:-} == back ]]; then
	before=
	for version in versions/*; do
		[[ ${version##*/} != "$current" ]] || break
		before=${version##*/}
	done
	if [[ -z $current || -z $before ]]; then
		echo "There is no version before this one" >&2
		exit 1
	fi
	echo "${current##*-}" >>refused
	show "$before"
	rm --recursive --force -- "versions/$current"
	echo "Back to the version $before. The next change of the site will be taken as usual."
	exit 0
fi

# Nobody is there to answer if GitHub asks for a name.
export GIT_TERMINAL_PROMPT=0
wanted=$(git ls-remote "$from" refs/heads/main | awk '$2 == "refs/heads/main" { print $1 }')
if [[ ! $wanted =~ ^[0-9a-f]{40,64}$ ]]; then
	echo "The website's repository has no main" >&2
	exit 1
fi
if [[ $wanted == "${current##*-}" ]] || unwanted "$wanted"; then exit 0; fi
# A version far too big, for example, would otherwise be downloaded again and again all day.
if [[ -e failed && $wanted == "$(<failed)" && -n $(find failed -mmin -10) ]]; then
	echo "It could not be fetched a moment ago. Next try ten minutes after that one."
	exit 0
fi

# The site online has not moved yet, and this version is not tried again.
refuse() {
	echo "$wanted" >>refused
	echo "This version is refused: $1" >&2
	exit 1
}

echo "New version: $wanted"
rm --recursive --force work
mkdir --parents versions work/files
trap 'rm --recursive --force work' EXIT
echo "$wanted" >failed

# Git checks that what arrives is exactly this commit.
website() { git --git-dir=work/git "$@"; }
git init --quiet --bare work/git
website -c fetch.unpackLimit=1 -c fetch.fsckObjects=true \
	fetch --quiet --no-tags --no-auto-maintenance --depth=1 "$from" "$wanted"

# Looked at before a single file is written.
website ls-tree -r -l "$wanted" >work/list
# A link could lead out of the site's folder, and a site has no use for one.
stranger=$(grep --invert-match --max-count=1 '^100' work/list || true)
[[ -z $stranger ]] || refuse "this is not a plain file: $stranger"
read -r files bytes < <(awk '{ sum += $4 } END { printf "%d %.0f\n", NR, sum }' work/list)
if ((files > most_files || bytes > most_bytes)); then refuse "too big: $files files, $bytes bytes"; fi

website archive "$wanted" | tar --extract --directory=work/files

# Does it look like the site?
for page in index.html news/index.html; do
	grep --quiet --no-messages '</html>' "work/files/$page" || refuse "no $page, or only a part of it"
done
for file in assets/css/site.css assets/js/site.js; do
	[[ -s work/files/$file ]] || refuse "no $file"
done
# The page for an address that leads nowhere: ours, until the site has its own.
[[ -e work/files/404.html ]] || cp -- "$tools/not-found.html" work/files/404.html

version=$(date --utc +%Y-%m-%dT%H%M%S.%3N)-$wanted
mv -- work/files "versions/$version"
# On the disk for good before it is shown: a power cut must not leave empty pages.
sync --file-system "versions/$version"
show "$version"
rm --force failed refused
echo "The site now shows the new version."

# The last ones stay, to go back without a download.
versions=(versions/*)
for ((i = 0; i < ${#versions[@]} - kept; i++)); do
	if [[ ${versions[i]##*/} != "$version" ]]; then rm --recursive --force -- "${versions[i]}"; fi
done
