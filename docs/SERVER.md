# The hub on its server

How a change that is merged reaches the test site, then the real one, and what to do on the server.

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

## From a release to the real site

The real site does not move at each merge. It takes a version when a founder publishes one, or someone
they named in `.github/workflows/release.yml` (`TRUSTED`):

1. Look at the test site: what it runs is what the real site will get.
2. Once the last run of the Publish workflow on `main` is green, on GitHub: _Releases_, _Draft a new
   release_, a new tag on `main` such as `v1.2.3`, _Publish release_.
3. `.github/workflows/release.yml` gives the real site the image of that commit. It is the very one the
   test site had: nothing is built again. It refuses anyone else, a tag
   that is not a version, and a commit the test site never had. A pre-release changes nothing.
4. Within two minutes the server takes it, with the same checks, backup and way back as the test site.

The two sites share the server and nothing else: each has its own account, database, key, backups and
login object.

## What is on the server

For the test site. The real one has the same, with `real` in place of `test`.

| What                                        | Where                                              |
| ------------------------------------------- | -------------------------------------------------- |
| The programs of the `server` folder         | `/usr/local/lib/aurora-hub`                        |
| The hub, as a service                       | `aurora-hub-test.service`                          |
| Looking for a new version                   | `aurora-hub-update@test.timer`, every two minutes  |
| The backup                                  | `aurora-hub-backup@test.timer`, every night        |
| The backups, two weeks of them              | `/var/backups/aurora-hub/test`                     |
| The way to the other place, and its key     | `/var/lib/aurora-hub/away`                         |
| The database                                | PostgreSQL, `aurora-hub-test`, open to this server |
| Which version runs, and the one before      | `/var/lib/aurora-hub/test`                         |
| What locks the secrets kept in the database | `/var/lib/aurora-hub/test/key`                     |
| The way out to GitHub                       | `aurora-hub-out@api.github.com.socket`             |
| The one that links someone's account there  | `aurora-hub-out@github.com.socket`                 |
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

Then `sudo caddy validate --config /etc/caddy/Caddyfile`, and `sudo systemctl reload caddy`.

### The real site, before it opens

The same, with `real` in place of `test`. Until a founder publishes a version, the installation ends with
"Installed, but the hub does not run yet": it looks for one every two minutes.

**It starts closed.** Residents only read until a founder opens it, in Settings › Maintenance
([SPEC.md](SPEC.md), section 4). While it is empty, there is no use in showing it at all. In
`/etc/caddy/Caddyfile`, this sends the people who come with their browser to another address, the board
in use until then:

```
<address> {
	import aurora-hub-soon real https://<the address of that board>
}
```

The team comes in by `https://<address>/door`, once per browser. The door hides the hub, it protects
nothing: whoever finds it only reads. The object in Second Life, GitHub, the agents and the crash reports
of the viewer are no browsers, so they are never sent elsewhere.

To open: put `import aurora-hub real` in its place, reload Caddy, and turn the maintenance off in
Settings.

## Day to day

The commands are for the test site. For the real one, write `real` in place of `test`.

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

### In another place too

A server that burns takes its backups with it. So each night's backup also goes to the backup storage
that OVH gives with a dedicated server, or to any other place that speaks FTPS.

- **It is locked before it leaves**, with `age`: that place cannot read it. It travels encrypted too.
- **It is read back, unlocked and compared** with the one on the server. If it is not the same, it is
  not kept, and the server tries again.
- Two weeks are kept there as well. The hub has a folder of its own there, `aurora-hub`, and never
  touches anything else.
- Settings says how old the last one is. When none went for two nights, the founders read it on top of
  every page.

**The key is in two places: on the server, and in the password manager of a founder.** Without the
second one, a lost server is a lost hub.

The first time, in the OVH console, on the page of the server, _Remote storage_: activate it, then
allow the address of the server, for FTP. Then, on the server:

```sh
sudo /usr/local/lib/aurora-hub/away setup
```

It asks for the name of the storage, the login and the password, tries them, and shows the key once. If
OVH makes a new password, run it again: the key stays the same.

| To                       | On the server                                             |
| ------------------------ | --------------------------------------------------------- |
| Send the last backup now | `sudo /usr/local/lib/aurora-hub/away send test`           |
| See those that are there | `sudo /usr/local/lib/aurora-hub/away list test`           |
| Bring one back           | `sudo /usr/local/lib/aurora-hub/away fetch test`          |
| Read what happened       | `journalctl -u aurora-hub-away@test -n 50`                |

**On a new server, after the old one is lost:** allow its address in the OVH console, install the hub,
run `away setup` with the key from the password manager, then `away fetch`, then `restore` as it says.
At another host, or in another country, the Privacy page changes too: it names both.

The object that says the sign-in codes in Second Life is explained in
[LOGIN_OBJECT.md](LOGIN_OBJECT.md). The first founder signs in on the site once, then the command
above gives them the role; founders choose the others on the site.

## The website

The same server can show the website of Aurora Viewer. Its pages are the files of the public repository
[Aurora-Viewer-Website](https://github.com/Aurora-Viewer/Aurora-Viewer-Website), shown as they are, and
the posts of its blog are those of the hub ([SPEC.md](SPEC.md), section 7.9). Nothing of either is ever
run on the server, and nothing needs a password.

1. Every two minutes, the server asks the hub for its published posts, then GitHub for the last commit
   of the website's `main`. When that one changed, it fetches those files into a new folder.
2. It refuses a version that does not look like the site: no home page or no news page, a page cut in
   the middle, no styles, something else than plain files (a link could lead out of the folder), or
   more than 200 MB.
3. It writes a page for each post, in a copy of that folder: `server/site-posts.py` fills the page the
   website has for them, `news/.post.html`. The pictures are copied too, so the site needs the hub for
   nothing once it is online.
4. It moves one link, `current`, to that copy. There is no instant without a site. If anything goes
   wrong before that, the site online has not moved.

**A post never leaves the site by accident.** When the hub is away, answers something else, or says that
it has no post at all, the site keeps those it has. A post that is taken off leaves the site, as long as
there is another one. To let the last one go too: `sudo rm -r /var/lib/aurora-site/posts`, and it is
gone two minutes later.

**A post is only text and pictures.** Whatever the hub says, no script, frame, style or picture from
elsewhere gets into a page: people download the viewer from this site.

| What                                  | Where                                                       |
| ------------------------------------- | ----------------------------------------------------------- |
| The programs                          | `/usr/local/lib/aurora-site`                                |
| Looking for a new version             | `aurora-site-update.timer`, every two minutes               |
| The last five versions, and `current` | `/var/lib/aurora-site`                                      |
| The posts, and their pictures         | `/var/lib/aurora-site/posts`                                |
| The account that fetches them         | `aurora-site`, which cannot sign in and writes nowhere else |

To install it, or to install it again when the `server` folder changes:

```sh
sudo ~/aurora-hub/server/install-site.sh
```

It takes the posts of the real hub. The address of another one can follow, to try something.

Then, the first time, in `/etc/caddy/Caddyfile`, in place of what was there for these addresses:

```
import /usr/local/lib/aurora-site/site.caddy

<address> {
	import aurora-site
}

www.<address> {
	redir https://<address>{uri} permanent
}
```

And, each time, `sudo caddy validate --config /etc/caddy/Caddyfile`, then
`sudo systemctl reload caddy`.

| To                            | On the server                                           |
| ----------------------------- | ------------------------------------------------------- |
| See which version is online   | `readlink /var/lib/aurora-site/current`                 |
| Read the last updates         | `journalctl -u aurora-site-update -n 50`                |
| Look for a new version now    | `sudo systemctl start aurora-site-update`               |
| Go back to the version before | `sudo /usr/local/lib/aurora-site/update back`           |
| Stop following the website    | `sudo systemctl disable --now aurora-site-update.timer` |

After `back`, or when a version was refused, the server waits for the next change of the website. To
take the same version after all: `sudo rm /var/lib/aurora-site/refused`.

There is nothing to back up here: everything is in the website's repository, and in the hub.

## The old task list

What is still to do in It's a Plan goes to the Archive once ([SPEC.md](SPEC.md), 7.4 and 12). It happens on
a PC, not on the server, and it takes someone who has a key of It's a Plan (its account settings, API
keys). The key is theirs: they type it in their own terminal, and it is written nowhere.

1. In the terminal, set `PLAN_API_URL`, `PLAN_PROJECT` (`team.AV`) and `PLAN_API_KEY`. In PowerShell, this
   asks for the key without showing it, and keeps it out of the history:

   ```powershell
   $env:PLAN_API_KEY = [Net.NetworkCredential]::new('', (Read-Host 'Key' -AsSecureString)).Password
   ```

2. Try one task that has comments and links, and compare with its page there:
   `node scripts/import/read-plan.ts --try 801`
3. Stop writing to It's a Plan, then read all of it:
   `node scripts/import/read-plan.ts .scratch/archive.json`. It says which names it took out of the texts,
   after an "@" only. To take others out wherever they are said, first names for one, put them in
   `PLAN_NAMES`, with a comma between them, and read all of it again.
4. A founder gives this file to the hub, in Settings › The old task list. Try it on a PC first. When
   something in it is wrong, make the file again and give it again: nothing comes twice, and what is still
   in the archive follows the newest file.
5. Close the terminal, and delete the file: it has the work of the team.

## Trying all this without a server

`server/test.sh` plays the whole life of the server on a machine of GitHub, for every pull request:
the installation, good and bad versions, going back, a sign-in, a lost database, the other place of
the backups and a lost server, the real site beside the test site, then the website, from a made-up
repository. It is the test to extend when the `server` folder changes. It never runs on a real
server.
