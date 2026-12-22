# The hub on its server

How a change that is merged reaches the test site, and what to do on the server. The real site will
work the same way, once there is one.

## From a merge to the test site

1. A merge into `main` runs the checks again, then builds the hub as a container image
   (`Dockerfile`) and signs it, in the name of `.github/workflows/publish.yml`. There is no
   signing key: GitHub vouches for the workflow, and a public log keeps the proof.
2. Every two minutes, the server looks for a new image. It refuses one that our workflow on `main`
   did not sign.
3. It backs up the database, starts the new version, and waits until the hub and its database
   answer. Visitors wait a few seconds.
4. If the new version does not answer within a minute, the version before comes back, and this one
   is not tried again.

**The server fetches; GitHub never enters it.** Nothing on GitHub knows its address or holds a key
to it, not even as a secret.

So a change of the database has to leave the version before it working: add first, and remove in a
later version.

## What is on the server

| What                                        | Where                                              |
| ------------------------------------------- | -------------------------------------------------- |
| The programs of the `server` folder         | `/usr/local/lib/aurora-hub`                        |
| The hub, as a service                       | `aurora-hub-test.service`                          |
| Looking for a new version                   | `aurora-hub-update@test.timer`, every two minutes  |
| The backup                                  | `aurora-hub-backup@test.timer`, every night        |
| The backups, two weeks of them              | `/var/backups/aurora-hub/test`                     |
| The database                                | PostgreSQL, `aurora-hub-test`, open to this server |
| Which version runs, and the one before      | `/var/lib/aurora-hub/test`                         |
| What locks the secrets kept in the database | `/var/lib/aurora-hub/test/key`                     |
| The way out to GitHub                       | `aurora-hub-out@api.github.com.socket`             |
| The way out to the AI                       | `aurora-hub-out@api.anthropic.com.socket`          |

The hub has no port. Caddy talks to it by a file, `/run/aurora-hub/test/hub.sock`, which is there
only while the hub listens. With a port, a visitor who arrived in the instant before the hub was
ready waited for nothing: the container tool opens the port a little too early.

It has no network either. To speak to GitHub, it knocks on a file, `/run/aurora-hub-out/api.github.com`,
which leads to that address and nowhere else. The two speak https through it. To reach one more site,
add a socket of that name in `install.sh`: `aurora-hub-out@<its address>.socket`.

There is no password to keep. The hub runs under an account of its own, `aurora-hub-test`, which
cannot sign in, and PostgreSQL recognises that account.

What GitHub gives the hub, the key of its app for example, is in the database, locked by the file
`key` that the installation makes. So is the key of the AI. Whoever finds a backup opens none of it.
On another server, that file is new: a founder connects GitHub and the AI again, in Settings.

The key of the AI is made in the Claude Console, by whoever has the team's Anthropic account, and
pasted in Settings › AI. Give it a workspace of its own there, with a monthly limit: the hub stops at
the limit of its Settings, and that one holds even if the hub is wrong.

These programs do not update themselves. When the `server` folder changes, a person looks at what
changed, then installs again.

## Install, or install again

On Ubuntu 26.04, with Caddy in front:

```sh
git clone https://github.com/Aurora-Viewer/Aurora-Hub ~/aurora-hub   # later: git -C ~/aurora-hub pull
sudo ~/aurora-hub/server/install.sh test <address>
```

Then, the first time, in `/etc/caddy/Caddyfile`:

```
import /usr/local/lib/aurora-hub/hub.caddy

<address> {
	import aurora-hub test
}
```

## Day to day

| To                           | On the server                                                       |
| ---------------------------- | ------------------------------------------------------------------- |
| See if all is well           | `systemctl status aurora-hub-test`                                  |
| Read what the hub says       | `journalctl -u aurora-hub-test -n 50`                               |
| Read the last updates        | `journalctl -u aurora-hub-update@test -n 50`                        |
| Go back to the version before | `sudo /usr/local/lib/aurora-hub/update test back`                  |
| Back up now                  | `sudo /usr/local/lib/aurora-hub/backup test`                        |
| See the backups              | `sudo ls -lh /var/backups/aurora-hub/test`                          |
| Bring a backup back          | `sudo /usr/local/lib/aurora-hub/restore test <the file>`            |
| Make the key of the login object | `sudo /usr/local/lib/aurora-hub/login-key test`                 |
| Make the first founder       | `sudo /usr/local/lib/aurora-hub/founder test <username>`            |

The pictures people post are in the database, so the backups hold them too. Those files grow with
them: look at their size now and then.

Each backup is opened and read in full before it is kept. Bringing one back keeps what was there in
a second database, `aurora-hub-test-old`, until the next time.

The object that says the sign-in codes in Second Life is explained in
[LOGIN_OBJECT.md](LOGIN_OBJECT.md). The first founder signs in on the site once, then the command
above gives them the role; founders choose the others on the site.

## Trying all this without a server

`server/test.sh` plays the whole life of the server on a machine of GitHub, for every pull request:
the installation, good and bad versions, going back, a sign-in, a lost database. It is the test to extend when
the `server` folder changes. It never runs on a real server.

## Not done yet

- A copy of the backups in another place. Until then, losing the server loses them.
- The real site.
