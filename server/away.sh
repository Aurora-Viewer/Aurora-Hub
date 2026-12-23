#!/usr/bin/env bash
# Keeps the backups in another place too: the backup storage that comes with a server at OVH, or any
# other that speaks FTPS. They are locked before they leave, so that place cannot read them.
#   sudo /usr/local/lib/aurora-hub/away setup              once: asks for the storage and its password
#   sudo /usr/local/lib/aurora-hub/away send test          sends the last backup, as every night
#   sudo /usr/local/lib/aurora-hub/away list test          those that are there
#   sudo /usr/local/lib/aurora-hub/away fetch test [name]  brings one back: the last, or that one
set -euo pipefail
cd /
umask 077

what=${1:-}
site=${2:-}
tools=/usr/local/lib/aurora-hub
state=/var/lib/aurora-hub/away
backups=/var/backups/aurora-hub
# On the storage, a folder of the hub's own: it never touches anything else there.
folder=aurora-hub/$site
# The names it made itself.
ours='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z\.dump\.age(\.part)?$'

stop() {
	echo "$*" >&2
	exit 1
}
((EUID == 0)) || stop "Run it with sudo"

# The address, the login and the password are in a file that only root reads. The connection is always
# encrypted: curl stops when it cannot be.
reach() { curl --config "$state/curl" "$@"; }
address() { cat "$state/address"; }
names() { reach --list-only "$(address)/$folder/" | tr --delete '\r' | grep --extended-regexp "$ours" | sort; }
# Is this file there, and is it the same as that backup, once unlocked with our key?
same() {
	reach "$(address)/$folder/$1" 2>/dev/null |
		age --decrypt --identity "$state/key" 2>/dev/null | cmp --silent - "$2"
}

send() {
	local newest name old oldest
	newest=$(find "$backups/$site" -maxdepth 1 -name '*.dump' -printf '%f\n' | sort | tail --lines=1)
	[[ -n $newest ]] || stop "There is no backup to send"
	name=$newest.age

	# One at a time: by hand and at night can meet.
	exec 7>"$state/lock"
	flock 7
	if ! same "$name" "$backups/$site/$newest"; then
		trap 'rm --force -- "$state/leaving"' EXIT
		age --encrypt --recipients-file "$state/public" --output "$state/leaving" "$backups/$site/$newest"
		# It has its name only once it is there in full.
		reach --upload-file "$state/leaving" --quote "-RNFR $name.part" --quote "-RNTO $name" \
			"$(address)/$folder/$name.part"
		# A copy nobody read back may be worth nothing.
		if ! same "$name" "$backups/$site/$newest"; then
			reach --list-only --quote "*DELE $folder/$name" "$(address)/" >/dev/null || true
			stop "What came back is not what was sent: not kept"
		fi
	fi

	# Two weeks are kept, like on the server.
	oldest=$(date --utc --date='14 days ago' +%Y-%m-%dT%H%M%SZ)
	while read -r old; do
		if [[ $old < $oldest ]]; then
			reach --list-only --quote "DELE $folder/$old" "$(address)/" >/dev/null
		fi
	done < <(names)

	# The hub tells the founders when this gets old.
	install -D --mode=644 /dev/null "/var/lib/aurora-hub/$site/backups/away"
	echo "Sent, read back and checked: $name"
}

fetch() {
	local name=${1:-}
	if [[ -z $name ]]; then name=$(names | grep --invert-match '\.part$' | tail --lines=1) || true; fi
	[[ -n $name ]] || stop "There is no backup there"
	[[ $name =~ $ours && $name != *.part ]] || stop "This is not the name of a backup: see \"away list $site\""
	file=$backups/$site/${name%.age}
	trap 'rm --force -- "$file.part"' EXIT
	reach "$(address)/$folder/$name" | age --decrypt --identity "$state/key" >"$file.part" ||
		stop "It did not come back, or this server does not have its key"
	mv -- "$file.part" "$file"
	echo "Here it is: $file"
	echo "To put it in place of the database: sudo /usr/local/lib/aurora-hub/restore $site $file"
}

# --- The first time ---------------------------------------------------------------------------------

# A page of its own, that leaves nothing on the screen nor in what one can scroll back to.
page_open() { if [[ -t 1 ]]; then tput smcup; fi; }
page_close() { if [[ -t 1 ]]; then tput rmcup; fi; }

ask_storage() {
	local host login password
	read -rp "Name of the storage (ftpback-…): " host
	host=${host,,}
	[[ $host =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || stop "This is not the name of a storage"
	# OVH shows one name, and has another for encrypted connections.
	if [[ $host == ftpback-bhs* ]]; then
		host=${host%%.*}.mybackup.ovh.ca
	elif [[ $host == ftpback-* ]]; then
		host=${host%%.*}.mybackup.ovh.net
	fi
	read -rp "Login: " login
	read -rsp "Password (it does not show): " password
	echo
	[[ -n $login && -n $password ]] || stop "It needs a login and a password"

	local both="$login:$password"
	both=${both//\\/\\\\}
	both=${both//\"/\\\"}
	printf '%s\n' "user = \"$both\"" ssl-reqd ipv4 ftp-create-dirs silent show-error \
		'connect-timeout = 20' 'speed-limit = 1' 'speed-time = 60' 'retry = 3' >"$state/curl.new"
	echo "Trying it…"
	if ! curl --config "$state/curl.new" --retry 0 --list-only "ftp://$host/" >/dev/null; then
		rm --force -- "$state/curl.new"
		stop "It did not let us in: nothing was changed.
Is FTP allowed there for the address of this server? Are the login and the password right?"
	fi
	mv -- "$state/curl.new" "$state/curl"
	echo "ftp://$host" >"$state/address"
}

ask_key() {
	local key back=
	echo
	echo "The backups are locked with a key. Do you have one, from another server?"
	read -rsp "Paste it (it does not show), or press Enter to make a new one: " key
	echo
	rm --force -- "$state/key.new"
	if [[ -n $key ]]; then
		echo "$key" >"$state/key.new"
		age-keygen -y "$state/key.new" >/dev/null 2>&1 || {
			rm --force -- "$state/key.new"
			stop "This is not a key of the backups. Run it again."
		}
	else
		age-keygen --output "$state/key.new" 2>/dev/null
		key=$(grep '^AGE-SECRET-KEY-' "$state/key.new")
		trap page_close EXIT
		while [[ $back != "$key" ]]; do
			page_open
			cat <<-EOF

				THE KEY OF THE BACKUPS

				$key

				Copy this line into your password manager, now.
				If this server is lost, nothing opens the backups without it.
				Never send it to anyone, nor in a chat.

			EOF
			read -rp "Press Enter once it is there: "
			page_close
			read -rsp "Paste it back from your password manager, to be sure (it does not show): " back ||
				stop "The key was not kept: run it again"
			echo
			if [[ $back != "$key" ]]; then echo "This is not it. Here it is again."; fi
		done
		trap - EXIT
	fi
	age-keygen -y "$state/key.new" >"$state/public"
	mv -- "$state/key.new" "$state/key"
}

setup() {
	install --directory --mode=700 "$state"
	ask_storage
	if [[ -s $state/key ]]; then echo "The key of the backups stays the same."; else ask_key; fi

	echo
	for site in test real; do
		if compgen -G "$backups/$site/*.dump" >/dev/null; then
			"$tools/away" send "$site"
		elif [[ -d $backups/$site ]]; then
			echo "Nothing to send yet for \"$site\"."
		fi
	done
	echo "Ready: each night's backup goes there too."
}

if [[ $what == setup ]]; then
	setup
	exit
fi
[[ $what =~ ^(send|list|fetch)$ && $site =~ ^(test|real)$ ]] ||
	stop "usage: away setup | send <site> | list <site> | fetch <site> [name]"
[[ -s $state/curl && -s $state/key ]] || stop "First: sudo $tools/away setup"
case $what in
send) send ;;
list) names || stop "There is none, or that place does not answer" ;;
fetch) fetch "${3:-}" ;;
esac
