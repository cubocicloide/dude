# CI

`dude init --ci github` generated three things under `.github/`:

| File | What it does | When |
|------|--------------|------|
| `workflows/pull-request.yml` | `dude review`, the tests and a build of the app | every pull request |
| `dependabot.yml` | dependency update pull requests | weekly |
| `workflows/security.yml` | `dude security scan` on the code and the dependencies | every pull request, every Monday, and on demand |

The pull-request workflow needs nothing beyond pushing it; its header lists what it
runs, to reproduce a failure locally. Commit `pnpm-lock.yaml` and
`src-tauri/Cargo.lock` (Cargo writes it on the first build), so that it installs
exactly what you tested. It runs on Linux, and makes no installer: those, and the
mobile apps, need their own runners and signing keys ([Distributing](distribute.md),
[Mobile](mobile.md)). The others need the steps below, once.

## Dependency updates (Dependabot)

Dependabot opens a pull request when a newer version of a dependency is published:
npm (`package.json`), the crates of `src-tauri/Cargo.toml` and the GitHub Actions.
Minor and patch updates come grouped, one pull request per ecosystem and week; each
major comes alone; at most five are open per ecosystem. The pull-request workflow
checks each one like any other.

The dude CLI and stack pins are left out on purpose: move them with `dude upgrade`,
which keeps `package.json` and `dude.json` in step.

**Setup**

1. Nothing to install: version updates start once `.github/dependabot.yml` is on
   the default branch. *Insights → Dependency graph → Dependabot* shows each run.
2. For security updates (a pull request as soon as an advisory names one of your
   dependencies, whatever the schedule), open *Settings → Advanced Security* and
   enable **Dependabot alerts** and **Dependabot security updates**.

## Security scan

`workflows/security.yml` runs `dude security scan` every Monday at 05:17 UTC, on
the code and the dependencies (semgrep, trivy-fs). The reports are kept for 30 days as
the run's `security-reports` artifact; the scanners' caches between runs.

It also runs on every pull request, on the code and the dependencies: a new finding
at HIGH or above fails it. Each run shows what it found in its own page (*Summary*).

**Setup**

1. Nothing to configure: the schedule starts once the workflow is on the default
   branch. Change the `cron:` line to move it.
2. To run it by hand: *Actions → Security scan → Run workflow*.
3. GitHub disables scheduled workflows in a repository with no activity for 60
   days, and says so on the *Actions* page: re-enable the workflow there.

### When the scan fails

`dude security scan` fails on a **new** finding at HIGH or above: one that
`security/baseline.json` does not hold. The summary of each scan
(`summary.md`, in the reports) lists them, most severe first. For each one:

- **fix it**: upgrade the dependency (often already proposed by an
  update pull request), or change the code;
- **accept a finding** you mean to address later: run `dude security accept` locally
  and commit `security/baseline.json`. It takes every finding of the scan: read the
  diff before you commit it;
- **accept a finding that is correct by design**: add it to
  `security/.trivyignore.yaml`, with a `statement:` saying why.

A pull request can fail on a dependency it does not touch: an advisory published
today may name one you have had for months. Every pull request then fails until the
finding is fixed or accepted on the default branch.

To reproduce the scan locally, with Docker running:

```bash
dude security scan
```
