# Aurora Hub

The home of the [Aurora Viewer](https://github.com/Aurora-Viewer/Aurora-Viewer) community:
report a problem, suggest an idea, say "Me too", and follow what becomes of it in plain
words. For the team, it is where problems, ideas, tasks, tests and releases are organised.

It will live at [hub.auroraviewer.com](https://hub.auroraviewer.com).

## Where it stands

A test site runs with made-up posts, and shows each change as soon as it is merged. Residents have
their two lists there, and the team has its own pages. The real site is not open yet.

| Step               | What it brings                                                           | Where it is          |
| ------------------ | ------------------------------------------------------------------------ | -------------------- |
| 1. The base        | Sign-in, problems and ideas, votes, comments, moderation                 | Done                 |
| 2. The opening     | GitHub, the AI against duplicates, the existing reports, the last checks | The reports are left |
| 3. The team's work | Tasks, epics, reviews, tests, the API                                    | The API is left      |
| 4. The rest        | Contact the team, Team feed, crash reports, releases, calendar, blog     | The blog is left     |

- [The mockup](https://claude.ai/artifact/LDoCv7qU23m3QbEYfCHbPS): every page, with made-up data
- [docs/SPEC.md](docs/SPEC.md): what the hub does and who can do what
- [docs/DESIGN.md](docs/DESIGN.md): how it looks
- [docs/SERVER.md](docs/SERVER.md): how a change reaches the test site, and the server's commands
- [docs/LOGIN_OBJECT.md](docs/LOGIN_OBJECT.md): the object that says the sign-in codes in Second Life

## Start it on your PC

You need [Node.js](https://nodejs.org) 24 or later, and nothing else: no database to install.

```sh
npm install
npm run dev
```

Then open http://localhost:5173. The posts are made up and live in the `.data` folder;
`npm run db:reset` starts them over. To sign in there, type any username, then the code 482913:
names such as `developer` or `founder` have that role. What can be changed is explained in
[.env.example](.env.example).

It is made with [Svelte](https://svelte.dev) and SvelteKit, TypeScript, PostgreSQL and
[Drizzle](https://orm.drizzle.team).

## How we work

- AI agents, and the people who work with them, start with [AGENTS.md](AGENTS.md): the checks to
  run and where things are.
- `main` is protected: every change goes through a pull request.
- Everything in the repository and on GitHub is in English.
- A decision that changes what the hub does also changes `docs/SPEC.md`, in the same pull
  request.

## Nothing sensitive here

This repository is public. It never holds a password, a key, a token, a server address, a
real person's data or a copy of the database.

- What the workflows need goes in the repository's GitHub secrets.
- What the site needs to run stays on the server.
- Examples and tests use made-up names and values.

A secret that was pushed by mistake is considered known: replace it first, then clean up.

## Licence

[GPL-3.0-or-later](LICENSE), like Aurora Viewer. The work of others it uses is in
[NOTICE.md](NOTICE.md).

Aurora Viewer is a third-party viewer for Second Life®. Second Life is a trademark of Linden
Research, Inc. This project is not affiliated with Linden Lab.
