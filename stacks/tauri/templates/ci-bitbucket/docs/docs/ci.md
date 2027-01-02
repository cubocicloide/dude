# CI

`dude init --ci bitbucket` generated `bitbucket-pipelines.yml` and
`renovate.json`:

| Pipeline | What it does | When |
|----------|--------------|------|
| `pull-requests` | `dude review`, the tests and a build of the app | every pull request |
| `custom: renovate` | dependency update pull requests | a schedule you create |
| `pull-requests`, `custom: security-scan` | `dude security scan` on the code and the dependencies | every pull request, and a schedule you create |

The pull-request pipeline needs Pipelines enabled (*Repository settings → Pipelines
→ Settings*); the file's header lists what it runs, to reproduce a failure locally.
It compiles Tauri, so its step is a `2x` one, which counts twice the build minutes.
Commit `pnpm-lock.yaml` and `src-tauri/Cargo.lock` (Cargo writes it on the first
build), so that it installs exactly what you tested. It runs on Linux, and makes no
installer: those, and the mobile apps, need their own runners and signing keys
([Distributing](distribute.md), [Mobile](mobile.md)). The two custom pipelines need
the steps below, once. Either also runs by hand: *Pipelines → Run pipeline*, the
default branch, then the pipeline.

## Dependency updates (Renovate)

Renovate opens a pull request when a newer version of a dependency is published:
npm (`package.json`), the crates of `src-tauri/Cargo.toml` and the pipeline's images:
whatever it finds in the repository. `renovate.json` groups every minor
and patch update in one pull request, opens one per major, keeps at most five
open, and opens one at once for a dependency an advisory names
(`osvVulnerabilityAlerts`).

The dude CLI and stack pins are left out on purpose: move them with `dude upgrade`,
which keeps `package.json` and `dude.json` in step.

**Setup**

1. Choose the Atlassian account Renovate acts as (preferably a dedicated one) and
   give it write access to the repository.
2. Create an API token for it: *Atlassian account settings → Security → Create
   and manage API tokens → Create API token with scopes*, for Bitbucket, with the
   scopes `read:repository:bitbucket`, `write:repository:bitbucket`,
   `read:pullrequest:bitbucket`, `write:pullrequest:bitbucket`,
   `read:user:bitbucket` and `read:workspace:bitbucket`. Bitbucket no longer
   accepts app passwords.
3. Store the credentials: *Repository settings → Pipelines → Repository
   variables*: `RENOVATE_USERNAME`, the account's email, and `RENOVATE_PASSWORD`,
   the token, **Secured**.
4. Optional: `RENOVATE_GITHUB_COM_TOKEN`, a GitHub personal access token with no
   scope, so that Renovate can read release notes and GitHub-hosted versions
   without hitting GitHub's anonymous rate limit.
5. Schedule it: *Repository settings → Pipelines → Schedules → New schedule*, the
   default branch, the pipeline `custom: renovate`, daily or weekly.

The Mend Renovate app for Bitbucket does the same without the pipeline and its
build minutes; with it, delete the `renovate` pipeline and keep `renovate.json`.

## Security scan

The `security-scan` pipeline runs `dude security scan` on the code and the
dependencies (semgrep, trivy-fs). Pipelines lets a container mount only paths inside
the clone: the scanners' caches stay in `private/security-cache`. The reports are the
step's artifacts (*Artifacts* tab, kept 14 days).

It also runs on every pull request, on the code and the dependencies: a new finding
at HIGH or above fails it. Each step shows what it found at the end of its log.

**Setup**

1. Schedule it: *Repository settings → Pipelines → Schedules → New schedule*, the
   default branch, the pipeline `custom: security-scan`, weekly.
2. Pipelines saves caches only after a successful run: after a failing scan, the
   next one downloads the vulnerability database again.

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
