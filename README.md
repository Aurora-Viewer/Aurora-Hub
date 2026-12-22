# Aurora Hub

The home of the [Aurora Viewer](https://github.com/Aurora-Viewer/Aurora-Viewer) community:
report a problem, suggest an idea, say "Me too", and follow what becomes of it in plain
words. For the team, it is where problems, ideas, tasks, tests and releases are organised.

It will live at [hub.auroraviewer.com](https://hub.auroraviewer.com).

## Where it stands

The design is done, the code is not started.

- [The mockup](https://claude.ai/artifact/LDoCv7qU23m3QbEYfCHbPS): every page, with made-up data
- [docs/SPEC.md](docs/SPEC.md): what the hub does and who can do what
- [docs/DESIGN.md](docs/DESIGN.md): how it looks

## How we work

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

[GPL-3.0-or-later](LICENSE), like Aurora Viewer.

Aurora Viewer is a third-party viewer for Second Life®. Second Life is a trademark of Linden
Research, Inc. This project is not affiliated with Linden Lab.
