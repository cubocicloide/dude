# CI

`dude init --ci gitlab` generated `.gitlab-ci.yml` and `renovate.json`:

| Job | What it does | When |
|-----|--------------|------|
| `checks` | `dude review`, the tests and a build of the app | every merge request |
| `renovate` | dependency update merge requests | a pipeline schedule with `SCHEDULED_JOB` = `renovate` |
| `security-scan` | `dude security scan` on the code and the dependencies | every merge request, and a pipeline schedule with `SCHEDULED_JOB` = `security-scan` |

The merge-request job needs nothing beyond pushing the file; its header lists what
it runs, to reproduce a failure locally. Commit `pnpm-lock.yaml` and
`src-tauri/Cargo.lock` (Cargo writes it on the first build), so that it installs
exactly what you tested. It runs on Linux, and makes no installer: those, and the
mobile apps, need their own runners and signing keys ([Distributing](distribute.md),
[Mobile](mobile.md)). The two scheduled jobs need the steps below, once. Either also
runs by hand: *Build → Pipelines → New pipeline*, on the default branch, with the
variable `SCHEDULED_JOB` set to the job's name.

## Dependency updates (Renovate)

Renovate opens a merge request when a newer version of a dependency is published:
npm (`package.json`), the crates of `src-tauri/Cargo.toml` and the GitLab CI images:
whatever it finds in the repository. `renovate.json` groups every minor
and patch update in one merge request, opens one per major, keeps at most five
open, and opens one at once for a dependency an advisory names
(`osvVulnerabilityAlerts`). Renovate also keeps a *Dependency Dashboard* issue
listing what it found.

The dude CLI and stack pins are left out on purpose: move them with `dude upgrade`,
which keeps `package.json` and `dude.json` in step.

**Setup**

1. Create the token Renovate acts with: *Settings → Access tokens → Add new token*,
   a project access token with the **Developer** role and the **api** scope. Where
   your plan offers no project access tokens, use a personal access token of a
   dedicated user, with the `api` scope, and make that user a Developer of the
   project.
2. Store it: *Settings → CI/CD → Variables → Add variable*, key `RENOVATE_TOKEN`,
   **Masked** and **Protected** (the schedule runs on the default branch, which is
   protected).
3. Optional: `RENOVATE_GITHUB_COM_TOKEN`, a GitHub personal access token with no
   scope, so that Renovate can read release notes and GitHub-hosted versions
   without hitting GitHub's anonymous rate limit.
4. Schedule it: *Build → Pipeline schedules → New schedule*, for example
   `0 4 * * 1-5`, target the default branch, variable `SCHEDULED_JOB` = `renovate`.

## Security scan

The `security-scan` job runs `dude security scan` on the code and the dependencies
(semgrep, trivy-fs). The scanners run in containers, so the job uses Docker-in-Docker. Its
reports are kept as job artifacts for 30 days; the scanners' caches in the job
cache.

It also runs on every merge request, on the code and the dependencies: a new finding
at HIGH or above fails it. Each job shows what it found at the end of its log, and
the merge request links its reports (*View exposed artifact*).

**Setup**

1. Schedule it: *Build → Pipeline schedules → New schedule*, for example
   `17 5 * * 1` (every Monday), target the default branch, variable
   `SCHEDULED_JOB` = `security-scan`.
2. GitLab.com's hosted runners run Docker-in-Docker. On your own runners, the
   Docker executor needs `privileged = true`; without it, remove the merge-request rule
   from the `security-scan` job, or it fails every merge request.

### When the scan fails

`dude security scan` fails on a **new** finding at HIGH or above: one that
`security/baseline.json` does not hold. The summary of each scan
(`summary.md`, in the reports) lists them, most severe first. For each one:

- **fix it**: upgrade the dependency (often already proposed by an
  update merge request), or change the code;
- **accept a finding** you mean to address later: run `dude security accept` locally
  and commit `security/baseline.json`. It takes every finding of the scan: read the
  diff before you commit it;
- **accept a finding that is correct by design**: add it to
  `security/.trivyignore.yaml`, with a `statement:` saying why.

A merge request can fail on a dependency it does not touch: an advisory published
today may name one you have had for months. Every merge request then fails until the
finding is fixed or accepted on the default branch.

To reproduce the scan locally, with Docker running:

```bash
dude security scan
```
