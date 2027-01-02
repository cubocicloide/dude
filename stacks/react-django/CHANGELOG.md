# @cubocicloide/stack-react-django

## 3.10.0

### Minor Changes

- c77245b: The scaffolded `.claude/settings.json` approves in advance only what the daily loop needs:
  editing the project, the checks, local branches and commits, reading issues and pull
  requests. Pushing, creating issues and pull requests, deleting, `docker`, interpreters and
  package installs now ask first, and `.env` files and keys are refused. Before, `git *`,
  `docker *`, `node *` and the like were allowed, which allowed anything. Skills no longer
  carry permissions of their own (`allowed-tools`).

  `dude upgrade` does not change files of an existing project: to take this up, copy
  `.claude/settings.json` from a new scaffold of the same stack and remove the
  `allowed-tools` line from the skills in `.claude/skills/`. Allow more for yourself in
  `.claude/settings.local.json`; "What Claude may run without asking", in the docs, says how.

## 3.9.0

### Minor Changes

- 146163e: The security scan that `--ci` scaffolds runs on every pull (merge) request too, on the
  code and the dependencies: a new finding at HIGH or above fails it. The production images
  stay on the schedule (`SCAN_IMAGES_AS=none` in `security/scan-all.sh` leaves them out).
  What a scan found is in the run's summary page on GitHub, and behind a link in the merge
  request on GitLab; on Bitbucket it ends the step's log.
- df33528: The scaffolded skills and agents about issues, pull requests and security work on the
  host and tracker the project has: GitHub, GitLab or Bitbucket, with the issues there or
  in Jira, and on the repository's default branch instead of `develop`. What differs in a
  project is written in one place, "Issues and pull requests" in its `CLAUDE.md`.
  `create-jira-issue` is now `create-issue`.

  `security-scan` reads the new findings from `findings.new.json`, and updates the baseline
  on the branch of the fixes, once they are gone from the scan, with the reason for each
  accepted finding in its `notes`; before, findings being fixed were accepted too.
  `verify-security-fixes` also runs on the branch of a fix, and no longer pushes to the base
  branch.

## 3.8.0

### Minor Changes

- b5e22f4: `--ci github|gitlab|bitbucket` adds the scheduled checks next to the pull-request pipeline (#206): dependency updates (Dependabot on GitHub; Renovate on GitLab and Bitbucket, as a scheduled job) and a scheduled `dude security scan` on the code, the dependencies and the production images, its reports kept as artifacts. `docs/docs/ci.md`, a new page of the docs site, describes each provider's one-time setup: the token and its permissions, the schedules, how to run them by hand.

  The scan runs `security/scan-all.sh`, now in every project: one scan on the code and the dependencies, then one per image a `<service>/Dockerfile.prod` builds. `dude security scan` adapts to restricted CI runners: `DUDE_SECURITY_CACHE_DIR` keeps the scanners' caches in a directory instead of Docker volumes, and `TRIVY_TARGET_IMAGE` accepts a `docker save` archive (a path ending in `.tar`), read without mounting the Docker socket.

  `dude security scan --only`, `accept --only` and `verify --only` no longer count the baseline entries of the scanners left out as resolved: `accept --only` used to prune them.

- 31f8d04: Fix or accept, with the reason, the CRITICAL and HIGH configuration findings of the scaffold (#215):

  - `dude security scan` reads `security/.trivyignore.yaml`, skips `.terraform/` and excludes downloaded Terraform modules, as on react-fastapi. The scaffold ships the file, with a statement for each finding accepted by design: the development images and the IaC runner running as root; with `--iac aws-ecs`, the public load balancer, plain HTTP until a domain is set, tasks in public subnets reaching AWS without a NAT gateway, and S3-managed rather than KMS keys.
  - `--iac aws-ecs`: RDS storage is encrypted; the media bucket has explicit server-side encryption; the load balancer drops invalid header fields; its egress stays inside the VPC, and the database and Redis security groups have none.
  - The frontend production image runs `nginxinc/nginx-unprivileged` on port 8080 instead of nginx as root on port 80; the ECS task, target group and security group follow.
  - The ECR repositories are created with immutable tags. `dude iac push` and `ship` tag uncommitted work `-dirty-<hash>` (a digest of the changes) instead of `-dirty`, so each state gets its own tag, and stop with advice when the tag is already in an immutable repository. Repositories from an earlier bootstrap stay mutable and keep accepting overwrites.

- b26e0ca: Frontend toolchain and UI library on the current majors in scaffolded projects (#217): Vite 8, `@vitejs/plugin-react` 6, ESLint 10, `eslint-plugin-react-hooks` 7, `eslint-plugin-react-refresh` 0.5, `globals` 17, Ant Design 6 and `@ant-design/icons` 6, TypeScript 6 and typescript-eslint 8.76. TypeScript stays on 6 because typescript-eslint does not support 7 yet.

  - The pages use the Ant Design 6 props: `Space` takes `orientation` and `Alert` takes `title`, so the browser console shows no deprecation warnings. The `create-page` skill says so too.
  - `eslint.config.js` uses ESLint's `defineConfig` (typescript-eslint's `config()` is deprecated) and turns off the fast-refresh rule in `$hooks/`, as it already did in `utils/`.
  - `react-hooks` 7 brings the React Compiler rules (`set-state-in-effect`, `refs`, `purity`, …) into the recommended set; the scaffolded code passes them.
  - `tsconfig.json` drops `baseUrl`, which TypeScript 6 deprecates: the `@/*` path alias works without it.

- 631d794: `dude security scan` runs trivy 0.77.0 instead of 0.52.2 (#250). 0.52.2 read no `uv.lock`, so trivy-fs never reported a vulnerable Python dependency: on a scaffold, 0.77.0 reads the lockfile and its packages, and a CVE in a pinned package is reported like any other.

  trivy 0.77.0 names misconfigurations differently: `AVD-AWS-0053` is now `AWS-0053`, `DS002` is `DS-0002`. The scaffolded `security/.trivyignore.yaml` and the comments that cite a rule use the new IDs. trivy still matches the old ones, so an existing project's ignore file keeps working. Its `security/baseline.json` does not: a misconfiguration accepted under an old ID comes back as new, and the old entry as resolved. After upgrading the stack, run `dude security scan`, check that the new findings are the accepted ones, and run `dude security accept`.

  The first scan downloads the vulnerability database again.

### Patch Changes

- 37210f6: The home page's Quick links now have one "API reference" link, opened through the dev server's `/api` proxy, in place of "API docs (Swagger)" and "ReDoc". The backend serves neither Swagger UI nor ReDoc any more: `/api/docs` is the Scalar reference, and `/api/redoc` was a 404.
- 08273a2: `--iac aws-ecs` now implies `--database postgres`. The infrastructure always runs PostgreSQL on RDS, but a project scaffolded without `--database postgres` shipped no PostgreSQL driver, so its backend failed at start in ECS. `dude init` now enables PostgreSQL with `--iac aws-ecs`, says so, and records it in `dude.json`: local development runs the same database as production. The deploy docs explain the relation.
- 0c63af9: The backend production image (`--iac aws-ecs`) is built in two stages and runs on `python:3.14-alpine` (#214): uv builds the virtualenv and collects the static assets in the first stage, and the image that ships holds only Python, the virtualenv, the code and the static assets — no uv, no pip. It drops the HIGH vulnerabilities Debian has not fixed in `python:3.14-slim`, and the one in the `uv` binary. It also fixes three faults of the previous image:

  - the Django admin answered 500: `collectstatic` ran with the local settings, so the manifest the production static storage needs was never written;
  - `/api/docs/` answered 500: `templates/` (the API reference page) was not copied into the image;
  - Celery beat could not start: it writes its schedule file to `/app`, which the unprivileged user could not write.

- cc85d8e: Newer base images in scaffolded projects (#208):

  - Frontend production image on `nginx:1.31-alpine` (was 1.27, whose Alpine packages carried known CRITICAL and HIGH vulnerabilities in OpenSSL, curl, musl and others).
  - Node 26 (the current LTS) in the frontend Dockerfiles and in the pull-request pipelines `--ci` generates; Python 3.14 in the backend Dockerfiles and pipelines (`requires-python` stays `>=3.13`); Flower 2.2.
  - The pipelines install pnpm 10 with `npm install -g pnpm@10`: Node 25 and later ship without corepack.

- 6e5bd44: E2E toolchain on the current majors in scaffolded projects (#216): Cucumber 13, ESLint 10, TypeScript 6, `@types/node` 26 and typescript-eslint 8.76. TypeScript stays on 6 because typescript-eslint does not support 7 yet.

  - `e2e/tsconfig.json` lists `"types": ["node"]`: TypeScript 6 no longer loads every `@types` package on its own.
  - The "application is not reachable" error keeps the original error as its `cause` (ESLint 10's `preserve-caught-error`).
  - The e2e sources are formatted as their own Prettier config asks, so `pnpm format:check` passes in a fresh project.
  - The vulnerable transitive packages the old toolchain pulled in (`glob`, `uuid`, older `minimatch`) are gone or on fixed versions.

- 54b0372: The scaffolded `e2e/` gets a `pnpm-workspace.yaml` that overrides semver 7.8.5 with 7.8.6 (#252). `@cucumber/cucumber` pins semver to exactly 7.8.5, which has CVE-2026-137201. The override replaces that one version only, so it stops applying once cucumber moves on. pnpm 9 ignores the file, so `e2e/package.json` now requires pnpm 10 or later (`engines.pnpm`), the version the `--ci` pipelines install: a lockfile written by pnpm 9 would lack the override, and CI's frozen install would reject it.

  `frontend/package.json` loses its `pnpm.onlyBuiltDependencies: ["esbuild"]`. pnpm 11 and later no longer read the `pnpm` field and warned about it on every install, and the frontend no longer depends on esbuild since Vite 8.

  In an existing project, copy `e2e/pnpm-workspace.yaml` from a new scaffold, add `"engines": { "pnpm": ">=10" }` to `e2e/package.json`, and run `pnpm install` in `e2e/`.

- 2523caf: When `dude iac push` or `ship` stops on a tag already in the immutable repository, it now suggests `dude iac ship --tag <tag>.1` to build, push and deploy under another tag. The previous suggestion, `dude iac push --tag <tag>.1`, failed: no image had been built under that tag.
- beaccf5: The frontend production image (`--iac aws-ecs`) runs `apk upgrade` on top of `nginx:1.31-alpine`, so it ships the Alpine package fixes released after upstream last rebuilt the image (busybox, zlib), as react-fastapi's does.
- aeafd18: PostgreSQL 19 and Redis 8 in scaffolded projects (#218): `docker-compose.yml` and the pull-request pipelines of the three `--ci` providers.

  - The `postgres` service in `docker-compose.yml` mounts its volume at `/var/lib/postgresql`: from PostgreSQL 18 the image keeps its data in `/var/lib/postgresql/<major>/docker`, and it refuses to start when a volume is mounted at the old `/var/lib/postgresql/data`. A project that moves its own compose file to a new major also needs `pg_upgrade` or a dump and restore.
  - `--iac aws-ecs` creates RDS on PostgreSQL 18 (was 16), the newest RDS offers; PostgreSQL 19 is still in the RDS preview environment. ElastiCache stays on Redis 7.1, the last Redis OSS version it offers.

- 62011c0: Python 3.15 in scaffolded projects (#233): the backend Dockerfiles (development and production) and the pull-request pipelines `--ci` generates now use Python 3.15, and the README says so. The GitLab and Bitbucket pipelines move to the `ghcr.io/astral-sh/uv:python3.15-trixie-slim` image, since uv publishes no bookworm image for 3.15. `requires-python` stays `>=3.13`.
- cfbc4bc: `--iac aws-ecs` on the AWS provider 6 (#219): `~> 6.0` in the environment configuration and in `bootstrap/`. The configuration needed no change for it. The IaC runner image installs Terraform 1.17.3 (was 1.10.5).
- 50f3479: `--ci github|gitlab|bitbucket` adds an opt-in job that builds the tutorial videos as an artifact. It starts the app with Docker Compose, installs Chromium for Playwright and `ffmpeg`, runs `dude tutorials` and keeps the `.mp4` and `.vtt` files. It is off by default:

  - **GitHub:** `.github/workflows/tutorials.yml`, run by hand only (`workflow_dispatch`).
  - **GitLab:** a `tutorials` job, run only by a pipeline with `SCHEDULED_JOB=tutorials`, on a Docker-in-Docker service.
  - **Bitbucket:** a `custom: tutorials` pipeline, a 2x step with a 6 GB Docker service.

  An `ELEVENLABS_API_KEY` secret or variable adds the voice-over; without it the videos are caption-only. Since `.env` is not committed, the project's voice (`ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`) is set as a CI variable too; the GitHub workflow passes it from repository variables. Voice clips are cached between runs. `docs/docs/ci.md` documents each provider's setup.

- 7070b08: Generated projects ship two more tutorials next to the _Project tour_. Each one runs in `dude test --e2e` and builds with `dude tutorials`.

  - _Users, end to end_ follows the Users page down to the database: the page and its typed client, the backend view or router behind it, the detail page and both endpoints in the API reference. It creates its demo user (`ada@example.com`) in the backend container, so it needs the stack started with `dude up`. On react-fastapi it ships with `--database postgres`, which brings the Users page.
  - _Adding a feature_ walks the endpoint → typed client → page → e2e scenario → tutorial workflow, with the skill and the `dude` command for each step.

  The steps opening a menu entry, the API reference and the home page now live in `e2e/steps/common.steps.ts`, where every feature can use them.

- d9d4722: `dude tutorials`: a `@voice:<ElevenLabs voice id>` tag on a tutorial's scenario (or its feature) gives that tutorial its own voice; the others keep the project's `ELEVENLABS_VOICE_ID`. Two `@tutorial` scenarios whose names make the same video id — or a name with no letter or digit — now stop the command before it records, instead of one video silently replacing the other. The react-fastapi and react-django docs (`docs/docs/dude.md`) explain ids, voices and that the scaffolded tutorials belong to the project; the `create-tutorial` skill and `.env` mention the tag.
- 60fd9e7: `dude up --build` now starts the services in the background, like `dude up` and as its description always said (`docker compose up --build -d`). Before, it stayed attached to every container's logs, and Ctrl-C stopped the stack. Follow the logs with `dude logs`, as the command's description now says.
- Updated dependencies [6218008]
- Updated dependencies [d9d4722]
  - @cubocicloide/dude@0.21.0

## 3.7.0

### Minor Changes

- 147b5bf: Narrated tutorial videos (#197), on react-django and react-fastapi.

  - New shared command `dude tutorials [name] [--no-voice]` (`defineTutorialsCommand()`): builds a narrated video of every `@tutorial` e2e scenario against the running app — ElevenLabs voice-over cached per line in `.dude/cache/tutorials/` (caption-only without `ELEVENLABS_API_KEY` or with `--no-voice`), recording, ffmpeg mux → `docs/docs/tutorials/<id>.mp4` + `.vtt`. Needs `ffmpeg` on the host. `dude docs` regenerates the Tutorials page from the videos on disk.
  - Scaffolded projects ship the recorder (`e2e/support/tutorial.ts`) and its narration steps (`the narrator says "…"`, `the narrator points at "<selector>" and says "…"`), a `Project tour` example that also runs in `dude test --e2e`, and a `create-tutorial` skill (routed by `/create`).
  - Videos and the Tutorials page are built per machine and gitignored (`docs/docs/tutorials/.gitignore`), so a clone never shows players for videos it does not have.
  - E2E recordings are now 1280×720.

### Patch Changes

- Updated dependencies [147b5bf]
  - @cubocicloide/dude@0.20.0

## 3.6.0

### Minor Changes

- e4a878c: Django 6 and a `django.tasks` option for background work (#144).

  - The scaffold now runs on Django 6 (`django>=6.0,<6.2`, DRF 3.18), with every Django-coupled dependency range capped.
  - `dude init` asks one question, `--tasks none|django|celery|celery-beat`, instead of the `celery`/`celeryBeat` booleans. `--celery` and `--celerybeat` keep working as hidden aliases, and existing `dude.json` files resolve as before. An unknown `--tasks` value now fails instead of scaffolding silently.
  - `--tasks django` ships `django.tasks` on the `django-tasks-db` database queue: a `task_worker` compose service (`manage.py db_worker`), an example task with tests, and no Redis or Flower. With `--iac aws-ecs` it provisions the worker service without ElastiCache, plus a nightly EventBridge Scheduler task running `prune_db_task_results` (django.tasks has no scheduler of its own).
  - `dude iac logs` / `dude iac status` only accept the services the project actually has.
  - With `@cubocicloide/dude` older than the release adding hidden variables, `dude init` still asks the two legacy Celery questions as well; the answers resolve the same way.

### Patch Changes

- Updated dependencies [e4a878c]
  - @cubocicloide/dude@0.19.0

## 3.5.2

### Patch Changes

- Updated dependencies [07b13c2]
  - @cubocicloide/dude@0.18.3

## 3.5.1

### Patch Changes

- 7e04316: Celery Beat's scheduled tasks now run: the worker also autodiscovers each app's
  `tasks_scheduled.py`, where it rejected `apps.core.tasks_scheduled.heartbeat` as
  an unregistered task every minute. A test in the generated project checks, in a
  fresh interpreter, that every task in the beat schedule is registered.
- 7e04316: `dude security scan` fixes (#167):

  - bandit skips `.venv`, `node_modules` and every `tests/` package. It used to exclude only a `tests` folder the stacks do not create, and scanned an in-tree virtualenv (hundreds of third-party findings locally, none in CI).
  - trivy-image runs from the project root, so it reads the project's `.trivyignore`; on react-fastapi it also passes `security/.trivyignore.yaml`, as trivy-fs does.
  - trivy-image scans by default the image `dude up --build` builds (`<project>-backend` on the React stacks, which used to look for a `<project>-web` image no stack builds).
  - A scanner that writes no report, or an unreadable one, or an unknown name in `--only`, fails the scan with exit 2, and `accept` does not rewrite the baseline without it. It used to be a warning, and the scan could pass with a scanner missing. When trivy-image finds no image, the error says how to build it or name another.

## 3.5.0

### Minor Changes

- 1b26fbb: New `ci` init question (`--ci none|github|gitlab|bitbucket`, default `none`):
  `dude init` scaffolds a pull-request pipeline for the chosen host
  (`.github/workflows/pull-request.yml`, `.gitlab-ci.yml` or
  `bitbucket-pipelines.yml`) running the local verify loop: `dude review`, then
  the backend checks (ruff, migrations in step with the models, the OpenAPI schema
  in step with `frontend/src/openapi`, mypy on react-fastapi) and pytest, with
  PostgreSQL and Redis service containers only when selected.

  A fresh scaffold now passes those checks: `ruff check` and `ruff format` are
  clean, react-fastapi passes `mypy` and `alembic check` (its initial migration is
  timezone-aware, as sqlmodel ≥ 0.0.45 models are, now the minimum), and the
  bundled `openapi.yaml` is the one the backend actually generates.

## 3.4.7

### Patch Changes

- Updated dependencies [11b2e1d]
  - @cubocicloide/dude@0.18.2

## 3.4.6

### Patch Changes

- 5f68572: Make the IaC runner image build resilient to transient DNS/connection failures.
  The runner Dockerfiles download terraform/kubectl/helm/k9s/aws with `curl --retry
--retry-connrefused`, but those flags do not retry DNS-resolution failures (curl
  exit 6) — so a transient Docker Desktop / host resolver hiccup on a CDN-fronted
  host (e.g. `releases.hashicorp.com`, `get.helm.sh`) aborted `dude iac bootstrap`
  on first use. Add `--retry-all-errors` so resolution and connection flakes are
  retried like any other transient error.

## 3.4.5

### Patch Changes

- Updated dependencies [f3cdc43]
  - @cubocicloide/dude@0.18.1

## 3.4.4

### Patch Changes

- Updated dependencies [735a77a]
  - @cubocicloide/dude@0.18.0

## 3.4.3

### Patch Changes

- Updated dependencies [a7761cc]
  - @cubocicloide/dude@0.17.2

## 3.4.2

### Patch Changes

- Updated dependencies [382e313]
  - @cubocicloide/dude@0.17.1

## 3.4.1

### Patch Changes

- e54ec85: Cap Django to `<6.0` in the scaffolded backend's `pyproject.toml`.

  `django>=5.1` had no upper bound, so every fresh scaffold resolved to whatever
  is newest on PyPI at scaffold time. That is currently Django 6.1.0, which
  removed `django.utils.cache.cc_delim_re` — an internal that djangorestframework
  3.17.2 (also the newest published release, and with no fix yet) still imports.
  The result: every new `react-django` project's backend crash-looped on `dude up`
  with `ImportError: cannot import name 'cc_delim_re'`, and 7 of 10 backend tests
  failed with the same trace.

  Verified against a real scaffold: `uv sync` now resolves Django 5.2.17 +
  djangorestframework 3.17.2 + drf-spectacular 0.30.0, `dude test` passes 10/10,
  and `dude up --build` boots the backend cleanly (migrations apply, server stays
  up, no restart loop).

  Affects `latest` (3.3.0) as much as `next` (3.4.0) — the range was never
  version-specific, so this was breaking every scaffold regardless of channel
  before this fix.

## 3.4.0

### Minor Changes

- eb5312e: Add `dude lint --format json` and `dude explain <CODE>`.

  `dude lint --format json` emits the diagnostics that were always structured
  internally and only ever printed as prose:
  `{ schema, diagnostics, errorCount, warningCount, notices }`, and nothing else on
  stdout, so it pipes. Exit codes are unchanged, and `--quiet` composes (it filters
  the listing; the counts stay the true totals, as in the human format).

  `dude explain <CODE>` prints the prose behind a rule — `.claude/rules/<GROUP>/<NNN>.md`
  for a stack rule, or the sibling `.dude/lint/checks/<GROUP>/<NNN>.md` for a project
  rule, the convention the scaffolded contract already advertised but nothing read.
  With no code it lists every rule that applies to the current project.

  Also in this change:

  - Stack commands can declare `type: 'positional'` arguments, and the dispatcher
    binds them. Bare words were previously parsed and dropped, so a positional
    could never reach a command's `run`.
  - `dude cheatsheet` now resolves project-rule titles through the same lookup as
    `explain`, instead of degrading every project rule to a bare code.
  - Every stack template ships `.dude/lint/checks/PRJ/001.md` beside its example
    check, so the documented pairing has a worked example.

### Patch Changes

- eb5312e: Bring the agent-facing surface to parity across all six stacks.

  `airflow` and `fastmcp` shipped no skills at all; `tauri` and `frappe` shipped a
  partial set, and three stacks had no `.vscode/tasks.json` and no `issue-fixer`
  agent. Every stack now ships the same minimum: the lint-watch editor task, an
  `issue-fixer` agent, the stack-agnostic workflow skills, and `create-*` skills
  for its own primary artifacts — each one written against that stack's real
  commands and lint rules, and ending in a `dude lint --format json` /
  `dude explain <CODE>` verification step.

  New per stack:

  - **airflow** — `create-dag`, `create-connection`, a `create` router, tasks.json, issue-fixer.
  - **fastmcp** — `create-feature`, `create-tool`, a `create` router, tasks.json, issue-fixer, security-fixer, and the security/Jira skill set it was missing despite registering `dude security`.
  - **tauri** — `add-plugin`, `release-mobile`, a `create` router, tasks.json, issue-fixer.
  - **frappe** — `create-hook`, `create-api-method`, a `create` router, issue-fixer.

  Also fixed, found while doing this:

  - `frappe`'s `docs/extending.md` attributed `doc_events` to APP002 and fixtures to APP003; the real codes are APP003 and APP004.
  - The shared `fix-issues` skill told the agent to fall back to `cd backend && python -m pytest` / `cd frontend && pnpm test`, paths that exist on two stacks out of six. It now uses `dude test`, which all six register.
  - Stacks shipping Jira-driven skills lacked the `mcp__atlassian__*` permissions in `.claude/settings.json`, so those skills would prompt on every call.

- Updated dependencies [eb5312e]
- Updated dependencies [eb5312e]
  - @cubocicloide/dude@0.17.0

## 3.3.0

### Minor Changes

- 0c045fb: Scaffold the Django admin with [django-unfold](https://unfoldadmin.com) instead of
  the stock theme.

  `unfold` and its dependency-free contrib modules are added as a new `ADMIN_APPS`
  list, prepended to `INSTALLED_APPS` — Unfold themes the admin by overriding its
  templates, so it has to resolve before `django.contrib.admin`. A minimal `UNFOLD`
  settings dict carries the site title, header and sidebar search.

  The scaffold's own `ModelAdmin` registrations now subclass `unfold.admin.ModelAdmin`,
  so `/admin/` renders themed out of the box. `apps/users/admin.py` also takes
  Unfold's `UserChangeForm` / `UserCreationForm` / `AdminPasswordChangeForm`, without
  which Django's auth screens render unstyled inside the themed layout.

## 3.2.0

### Minor Changes

- eb3892a: Scaffold a Stripe-style API reference at `/api/docs` in both stacks.

  Swagger UI (react-django) and Swagger UI + ReDoc (react-fastapi) are replaced by a
  single Scalar reference — three-pane layout, brand accent, live Test Request.

  Each scaffold now ships a hand-written narrative alongside the generated schema:

  - react-django — `backend/config/api_docs.py` (`API_DESCRIPTION`, `API_TAGS`), wired
    into `SPECTACULAR_SETTINGS`; the page lives at `backend/templates/api-docs.html`.
  - react-fastapi — `backend/app/core/api_docs.py` (`API_DESCRIPTION`, `API_TAGS`,
    `scalar_html`), wired into the `FastAPI(...)` constructor.

  Every scaffolded endpoint carries a tag, an imperative summary and a description
  that says something the schema does not, so `dude api sync` and the reference both
  start out complete.

## 3.1.0

### Minor Changes

- 76931e9: Add `dude cheatsheet` — one dense, answer-aware reference for the project you are
  standing in: how it was scaffolded, the verify loop (only steps this project
  actually has), every lint rule with its one-line title, the top-level layout, and
  the full command catalog. Everything is derived from the live catalog and the
  project's own `.claude/rules/` files, so it stays correct as init answers, stack
  versions and project-local commands change.

  `--format json` emits the same data with a `dude.cheatsheet/1` schema marker and
  the command catalog embedded, so a coding agent gets what it may run and what will
  be checked in a single fetch instead of crawling a documentation site.

  The renderer lives in the CLI (`generateCheatsheet`) and every stack registers the
  shared command with `defineCheatsheetCommand()`, mirroring `defineLintCommand()` —
  never hand-roll a per-stack cheatsheet.

- 22fb522: Add an optional `docs` manifest to the stack contract (`StackDefinition.docs`), validated with a new `stackDocsSchema` (exported alongside `StackDocs`) that follows the existing `stackVariableSchema` pattern — plain, serializable data, so it stays safe to pass to future tooling. `loadStack` now validates a declared manifest at load time and throws a descriptive error if it is malformed, so a bad manifest fails loudly instead of silently degrading downstream.

  All six stacks (`react-fastapi`, `react-django`, `fastmcp`, `tauri`, `frappe`, `airflow`) now populate the manifest: a one-line tagline, "if you're building…" use cases, headline technologies, the IaC target (when the stack has one), and the exact page set the stack's scaffold ships under `docs/docs/` (including the conditional `deploy.md` from the IaC overlay). No user-visible output changes in this slice — the manifest is typed data for the root-site composer and other documentation tooling to consume in a following change (see issue #113).

- 76931e9: Give coding agents a real entry point in every scaffolded project.

  - **`AGENTS.md`** — a thin pointer for non-Claude agents: ask the project what it
    is with `dude cheatsheet --format json`, read the conventions in `CLAUDE.md` and
    `.claude/rules/`, then verify with `dude lint` and `dude test`. Deliberately a
    pointer rather than a second copy of the guidance, because duplicated
    instructions drift.
  - **`CLAUDE.md`** now opens with the cheatsheet: one call returns the project's
    live command catalog, every lint rule, the verify loop and the init answers, so
    an agent should prefer it over any hand-written command list in the file.

  Both lean on the same idea: this project's conventions are enforced mechanically,
  so an agent can check its own output rather than guess.

- 76931e9: Move the `docs` command into the CLI as `defineDocsCommand()`, which every stack
  now registers — the same pattern as `defineLintCommand()`. The six stacks were
  carrying byte-identical 117-line copies, so adding a generated page meant editing
  six places; it is one place now.

  The shared command refreshes every generated page the scaffold ships before
  serving: `api.md` from the live command catalog, and `cheatsheet.md` from the
  project's rules and answers. Each refresh is independent and best-effort, so a
  failure leaves the committed placeholder and never blocks serving.

  Each stack's project documentation site now includes a **Cheatsheet** page,
  regenerated on every `dude docs` and pointing coding agents at
  `dude cheatsheet --format json`.

### Patch Changes

- 76931e9: Fix two correctness bugs found reviewing the docs-composition work.

  **A stack newer than the running CLI now fails legibly.** A stack's module body
  calls the CLI's `define*Command()` helpers while building its `commands` map, so it
  throws while being _imported_ — before `minDudeVersion` can be read, and for every
  command rather than only the one needing the new API. Previously that surfaced as a
  raw Node stack trace. `cli.ts` now catches the load failure and explains it, and
  core commands (`version`, `upgrade`, `info`) fall through and keep working, since
  `dude upgrade --cli` is the way out of exactly this situation.

  **`dude cheatsheet` no longer reports disabled rules as enforced.** It read
  `.claude/rules/` directly and ignored `dude.json` → `lint.disable`, which the lint
  engine honours — so a project that switched a code off still saw it listed under
  "rules `dude lint` runs". Disabled codes are now excluded and stated in their own
  section, project-local checks under `.dude/lint/checks/` are included (they run but
  ship no prose file), and each rule says which source it came from.

  Also: the core command registry is now defined once (`coreCommands`) and drives
  citty's dispatch, the published catalog and the tests, instead of two
  hand-maintained lists that had already drifted; `catalogToMarkdown` takes a
  `standalone` option instead of being string-spliced by its caller; a malformed
  `dude.json` produces a warning instead of a silently truncated page; and the
  catalog is resolved once per render rather than two or three times.

- 76931e9: Fix four defects found reviewing the previous round of fixes.

  **`dude init` no longer dumps a stack trace when the stack is newer than the CLI.**
  The earlier guard only covered commands run inside an existing project; `init`
  resolves the stack itself, and that is the path every _new_ project takes. Since
  promotion to `latest` is per-package, a stack promoted before the CLI reproduced
  this for real users. The version-skew advice is also now offered **conditionally** —
  appending it to every failure told people to run `dude upgrade --cli` right after
  the loader had correctly told them to build the stack.

  **A malformed `dude.json` is explained instead of crashing.** The dispatcher parsed
  it unguarded, so _every_ command in such a project died with a raw `SyntaxError`,
  including the ones needed to fix it. `readDisabledCodes` had the same hole.

  **`dude cheatsheet` now derives the enforced rule set from the lint engine itself**
  (`discoverCheckCodes`), not from the project's `.claude/rules/` prose directory.
  Those are two independently-mutable trees, so the page could omit a rule that runs
  (stale prose after `dude upgrade --stack`) or invent one that does not (leftover
  prose), and its own copy of the loadable-extension list had already lost `.mts`.
  Rule files now supply only titles. A stack/project code collision — which makes
  `runLint` refuse to run at all — is reported instead of silently resolved.

  **The composer validates its own tables.** Escaping there had been wrong three
  times; the check now fails the build on a row whose cell count does not match its
  header, or on a value escaped twice.

- Updated dependencies [76931e9]
- Updated dependencies [22fb522]
- Updated dependencies [76931e9]
- Updated dependencies [76931e9]
- Updated dependencies [76931e9]
- Updated dependencies [76931e9]
  - @cubocicloide/dude@0.16.0

## 3.0.5

### Patch Changes

- Updated dependencies [36aace0]
  - @cubocicloide/dude@0.15.1

## 3.0.4

### Patch Changes

- Updated dependencies [e38638f]
  - @cubocicloide/dude@0.15.0

## 3.0.3

### Patch Changes

- Updated dependencies [f8bfe29]
  - @cubocicloide/dude@0.14.0

## 3.0.2

### Patch Changes

- 59902ae: Fix `dude init` failing with `Cannot find package '@cubocicloide/dude'` when a stack is resolved via the cache-install path (fresh machine, no existing workspace/project). `@cubocicloide/dude` is imported unbundled at runtime (`external` in tsup) but had only been declared in `devDependencies` since #78 removed the redundant `peerDependencies` entry — devDependencies are never installed for a package consumed as someone else's dependency, so nothing pulled `@cubocicloide/dude` into `~/.dude/cache/stacks/…/node_modules`. Moved it to a real `dependencies` entry (still `workspace:*`, rewritten to an exact version at publish) instead of `peerDependencies`, so it installs correctly without reintroducing the changesets peer-range major-bump bug.

## 3.0.1

### Patch Changes

- c93f206: Drop the redundant `peerDependencies` on `@cubocicloide/dude` from every stack. It duplicated the `devDependencies` pin and served no functional purpose (scaffolded projects pin `dude` directly; runtime compatibility is enforced by `minDudeVersion`). The `workspace:^` form also triggered a Changesets bug that forced a spurious **major** bump on every stack whenever `dude` was released; with the peer entry gone, a `dude` release no longer re-versions the stacks at all.

## 3.0.0

### Patch Changes

- Updated dependencies [628eb2b]
  - @cubocicloide/dude@0.13.0

## 2.0.0

### Minor Changes

- 397fef5: Project-defined lint rules, uniform across every stack.
  - `dude lint` now also runs project checks from `.dude/lint/checks/<GROUP>/<id>.ts`
    (loaded via jiti — real TypeScript, project imports allowed), under the same
    `CheckFn` contract stack checks use; the rule code is derived from the path.
  - A code defined twice (stack + project, or twice in the project) is a hard
    error; stack rules can be disabled per-project via `dude.json` →
    `lint.disable: ["BE003", …]` (unknown codes produce a notice).
  - New `defineLintCommand()` export in `@cubocicloide/dude`; all stacks now
    register their `lint` command through it instead of hand-rolled wrappers
    (the stacks' peer range on `@cubocicloide/dude` moves to `^0.12.0`
    accordingly — upgrade both pins together with `dude upgrade`).
  - Scaffolds ship a `.dude/lint/checks/` README + `PRJ/001.ts` starter example,
    and the generated docs describe project lint rules.

### Patch Changes

- Updated dependencies [397fef5]
  - @cubocicloide/dude@0.12.0

## 1.0.0

### Major Changes

- 10dc874: Frontend structure overhaul: privileged `$`-directories, zustand, favicon, and 12 FE lint rules — the same refactor already shipped for `react-fastapi`, adapted for Django.

  **New frontend layout (breaking for scaffolded projects).** The frontend tree is now organised in scopes with privileged `$`-prefixed folders that sort on top and can never be confused with a route segment or domain name:
  - `components/` → `$components/`, `hooks/` → `$hooks/` (both nestable inside components and pages — matrioska).
  - Every scope (component, hook, page, utils domain) owns the same file set: `index.tsx`, `styles.module.css`, `types.tsx`, `constants.tsx`, `functions.tsx`, plus `$assets/` (non-code files only) and `$misc/` (check-exempt escape hatch, always warned).
  - `index.css` → `styles.module.css` (global selectors via `:global(...)`).
  - New `$types/` folder holds every `*.d.ts` (e.g. `vite-env.d.ts`).
  - `utils/` is now organised in kebab-case domains (e.g. `utils/formatters/`).
  - Page route segments must be kebab-case or a dynamic `[param]` (e.g. `pages/users/[id]/`).

  **Lint.** FE001–FE008 rewritten for the `$`-structure (FE002/FE005/FE006/FE009/FE010 report unexpected files/directories as errors); new FE009 (utils domains), FE010 (src root layout + `$types`), FE011 (`$misc` warning with relocation guidance), FE012 (`index.tsx` hygiene). All `.claude/rules/FE/*.md` updated in the template.

  **Zustand.** Added `zustand` to the scaffold dependencies with an example store (`$hooks/useCounterStore/`, devtools middleware enabled only in dev) and a demo card on the home page.

  **Users pages.** New `/users` and `/users/[id]` pages (antd Table + Descriptions over the generated OpenAPI client), wired into `App.tsx` and the Layout sidebar. Unlike `react-fastapi`, the users API is part of Django's always-present `auth` app, so the pages live in the **base** overlay (not postgres-gated) and consume DRF's **paginated** list response (`results`) and the Django `User` shape (`username`, `first_name`, `last_name`, `date_joined`).

  **Fixes carried over.** Frontend `tsconfig.json` now sets `noEmit: true` (avoids stray `.js` from `tsc -b`); ESLint disables `react-refresh/only-export-components` under `src/utils/`; added a default `frontend/public/favicon.svg`.

## 0.2.1

### Patch Changes

- be9764c: fix(windows): make dude process execution reliable on win32

  Windows needs `shell: true` for `spawnSync`/`execFileSync` to resolve
  package-manager shims (`.cmd`/`.bat` — pnpm, npm, npx, uv) that aren't real
  executables; without it, spawning them throws `ENOENT` even though the tool
  is on PATH. Every stack command that shells out to a tool other than
  `docker` (a real executable, unaffected) now opts into shell execution on
  `win32` only, and reports `result.error` instead of silently treating a
  failed spawn as a plain non-zero exit. `docs`'s browser launcher now uses
  `cmd /c start` on Windows (bare `start` is a cmd.exe builtin, not a program).

  Covers `dude-launcher` (pnpm/npx install), the CLI core (`dude upgrade`,
  stack resolution/install), and the fastmcp, react-django, react-fastapi,
  tauri and airflow stacks (docs, format, review, test, iac shared exec).

- Updated dependencies [be9764c]
  - @cubocicloide/dude@0.11.6

## 0.2.0

### Minor Changes

- bdf75a2: feat: new `react-django` stack — React (Vite + TS) frontend with a Django 5 + DRF backend.
  - Backend template: custom User model, split settings (base/local/production via
    django-environ), services layer for writes, drf-spectacular (`/api/schema/`,
    Swagger UI at `/api/docs/`), pytest + pytest-django, uv-managed.
  - Init questions mirror react-fastapi plus a new `storage` select (`none` | `s3`);
    choosing `s3` adds a `files` Django app (uploads via django-storages/boto3,
    presigned URLs) and a MinIO service (+ bucket bootstrap) in docker-compose.
  - 14 Django lint checks (BE001–BE014, 9 errors / 5 warnings) enforcing app
    registration parity, explicit serializer fields/permissions, no raw SQL, no ORM
    writes in views, committed migrations, settings hygiene, URL namespacing,
    model quality, related_name, logging over print, typed OpenAPI schema and
    per-app tests — each with a matching `.claude/rules/BE/*.md`.
  - Full command set: up/down/logs/shell, lint, format, review, test, docs,
    security (bandit/semgrep(+p/django)/trivy), api sync/review (drf-spectacular),
    db makemigration/migrate/rollback/superuser.
  - IaC target `--iac aws-ecs`: Terraform for ECS Fargate — ALB path routing
    (backend/frontend), two ECR repos, RDS PostgreSQL with Secrets Manager
    credentials, optional S3 media bucket / ElastiCache Redis / Celery worker+beat
    services, one-off migration task driven by the new `dude iac migrate` command.
  - CLI: register the `react-django` stack in `registry.json`.

### Patch Changes

- Updated dependencies [bdf75a2]
  - @cubocicloide/dude@0.11.4
