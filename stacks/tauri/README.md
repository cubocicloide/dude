# @cubocicloide/stack-tauri

Tauri 2 desktop app stack plugin for the [dude](https://github.com/cubocicloide/dude) CLI.

Scaffolds a cross-platform application — desktop (macOS, Windows, Linux) and
mobile (iOS, Android) from the same codebase:

- **Frontend** — React 19 + Vite + TypeScript (strict) + Ant Design, with a
  typed IPC layer (`src/ipc/`) wrapping every Tauri command.
- **Backend** — Rust (Tauri 2): commands, managed state, events, a shared
  `AppError` type, and the log + opener plugins wired in.
- **Optional SQLite** — `dude init --database sqlite` adds a `rusqlite`-backed
  notes domain (Rust commands + Ant Design page) demonstrating persistent
  storage in the app data directory.
- **Optional CI** — `dude init --ci github|gitlab|bitbucket` adds a pull-request
  pipeline (`dude review`, the tests, a build of the app), dependency updates
  (Dependabot or Renovate), `dude security scan` on pull requests and scheduled, and a docs page on
  setting them up.
- **Mobile** — `dude android|ios init` generates the native projects
  (installing the Rust targets), then `dude android|ios dev/build` runs and
  packages the app for the stores. `dude init --mobile no` leaves the mobile
  docs, skill and tables out of a desktop-only project; the two `init` commands
  still add a platform later, with those files.

Commands: `dude dev`, `dude build`, `dude android init|dev|build`,
`dude ios init|dev|build`, `dude doctor`, `dude icon`, `dude lint`,
`dude format`, `dude review`, `dude test`, `dude docs`, and
`dude security scan|accept|verify` (semgrep and trivy, in Docker, over the
code and both dependency trees).

`dude lint` enforces the stack's structural conventions: 11 frontend checks
(FE001–FE011) and 12 Rust/Tauri checks (BE001–BE012), each documented in the
generated project's `.claude/rules/` directory.

## Usage

```bash
dude init --stack tauri my-app
cd my-app
pnpm install
dude doctor   # verify Rust + platform prerequisites
dude dev      # run the desktop app with hot-reload
```
