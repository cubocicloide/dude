# @cubocicloide/dude

## 0.21.0

### Minor Changes

- 6218008: The frappe stack is no longer maintained: `dude init` no longer offers it, and `--stack frappe` now fails as an unknown stack (#235). Projects already scaffolded with it keep working, since their stack is pinned in `package.json`; `--stack @cubocicloide/stack-frappe` still loads the last published version.
- d9d4722: `dude tutorials`: a `@voice:<ElevenLabs voice id>` tag on a tutorial's scenario (or its feature) gives that tutorial its own voice; the others keep the project's `ELEVENLABS_VOICE_ID`. Two `@tutorial` scenarios whose names make the same video id — or a name with no letter or digit — now stop the command before it records, instead of one video silently replacing the other. The react-fastapi and react-django docs (`docs/docs/dude.md`) explain ids, voices and that the scaffolded tutorials belong to the project; the `create-tutorial` skill and `.env` mention the tag.

## 0.20.0

### Minor Changes

- 147b5bf: Narrated tutorial videos (#197), on react-django and react-fastapi.

  - New shared command `dude tutorials [name] [--no-voice]` (`defineTutorialsCommand()`): builds a narrated video of every `@tutorial` e2e scenario against the running app — ElevenLabs voice-over cached per line in `.dude/cache/tutorials/` (caption-only without `ELEVENLABS_API_KEY` or with `--no-voice`), recording, ffmpeg mux → `docs/docs/tutorials/<id>.mp4` + `.vtt`. Needs `ffmpeg` on the host. `dude docs` regenerates the Tutorials page from the videos on disk.
  - Scaffolded projects ship the recorder (`e2e/support/tutorial.ts`) and its narration steps (`the narrator says "…"`, `the narrator points at "<selector>" and says "…"`), a `Project tour` example that also runs in `dude test --e2e`, and a `create-tutorial` skill (routed by `/create`).
  - Videos and the Tutorials page are built per machine and gitignored (`docs/docs/tutorials/.gitignore`), so a clone never shows players for videos it does not have.
  - E2E recordings are now 1280×720.

## 0.19.0

### Minor Changes

- e4a878c: Stack variables accept `hidden: true`: never prompted by `dude init`, they take their default unless set by a flag. Lets a stack retire a question while its flag keeps working.

## 0.18.3

### Patch Changes

- 07b13c2: The interactive prompts of `dude init` now run on `@clack/prompts` 1.9 (was
  0.7). The questions, their defaults and validation, Ctrl-C to abort, and the
  non-empty-directory confirmation work as before; the prompts only look slightly
  different (a block cursor, and a navigation hint under each choice list).

## 0.18.2

### Patch Changes

- 11b2e1d: Add the `react-native-firebase` stack: a universal React Native app (Expo SDK
  57, Expo Router) for Android, iOS and web, with Firebase Authentication and
  Firestore through the Firebase JS SDK, local emulators, EAS profiles, tests,
  documentation, structural lint rules, and agent guidance. The CLI registry gains
  the `react-native-firebase` name, so `dude init --stack react-native-firebase`
  resolves it.

## 0.18.1

### Patch Changes

- f3cdc43: Raise the minimum versions of runtime dependencies to releases that fix
  published security advisories: `@modelcontextprotocol/sdk` ^1.32.0
  (GHSA-46jr-4wx8-v453, GHSA-rvq5-wwqv-78pq, GHSA-f897-62hf-6gxq — `dude mcp`
  only uses the stdio transport, so the HTTP-transport issues were not reachable,
  but scanners flagged them in every project), `zod` ^4.6.6 (GHSA-mrhx-c7xc-m3w5),
  and `handlebars` ^4.7.10. Projects pick the fixed versions up on their next
  `pnpm install` after upgrading the CLI pin.

## 0.18.0

### Minor Changes

- 735a77a: react-fastapi: add an `azure-aks` IaC target alongside `aws-eks`

  `dude init --stack react-fastapi --iac azure-aks` now scaffolds a complete Azure
  deployment: Terraform for a resource group, VNet, AKS cluster, Azure Container
  Registry and (with `--database postgres`) a private PostgreSQL Flexible Server,
  plus a Helm chart released through the same `dude iac` commands as the AWS
  target. Remote state lives in an Azure Storage blob container, whose lease is
  also the state lock — there is no lock-table equivalent to create.

  The application is published on Azure's own `*.cloudapp.azure.com` hostname, so
  no domain registration or DNS delegation is involved. That hostname is HTTP-only
  by design: `cloudapp.azure.com` is not on the Public Suffix List, so Let's
  Encrypt attributes any certificate for it to `azure.com` and refuses under a
  rate limit shared by every Azure customer. `iac/README.md` says so plainly and
  documents the cert-manager path for a domain you do own.

  Both targets scaffold into `iac/`, so a provider is now selected by the recorded
  `iac` scaffold answer rather than by the presence of that directory. Projects
  scaffolded before this change keep resolving to `aws-eks`.

  On the CLI side, a stack's `docs.iac` manifest field accepts a list of targets as
  well as a single one; `iacTargets()` is exported to normalise the two forms.
  Existing single-target manifests are unaffected, and the generated
  `dude.stack/1` JSON keeps its `iac` field, gaining an additive `iacTargets`.

  ***

  react-fastapi: add an `azure-aca` IaC target (Azure Container Apps)

  `--iac azure-aca` scaffolds the same application without Kubernetes: Terraform
  describes one container app per service — frontend, backend, and, following the
  init answers, a Celery worker, a Celery Beat scheduler and Redis — plus a shared
  registry, an optional private PostgreSQL Flexible Server and a Container Apps
  job that runs `alembic upgrade head`.

  Two things make it more than a third flavour of the same thing. It needs **no VM
  quota**, so it deploys on restricted subscriptions where a Kubernetes cluster
  cannot be created at all. And the platform serves the app over **HTTPS with a
  Microsoft-managed certificate** on `*.azurecontainerapps.io`, which the AKS
  target cannot do without a domain of your own.

  It implements the canonical command set minus `kubeconfig` (no cluster to point
  one at) and plus `logs` and `migrate`. `deploy` records the image tag in the
  environment's `terraform.tfvars` and applies, so the deployed version is a
  committed fact rather than imperative drift the next apply would revert.

  Twelve of the commands are now shared across the Azure targets rather than
  duplicated: `iac/azure/` holds the Docker runner, the registry plumbing, the
  Terraform helpers and the command factories, and each provider contributes only
  what depends on how it runs an application. The AKS target's behaviour is
  unchanged.

  `minDudeVersion` stays at `0.1.0` on purpose. An older CLI does reject the
  list-valued `docs.iac`, but it rejects it inside `loadStack`, which throws —
  and the `minDudeVersion` gate only runs once loading has succeeded, so it could
  never fire for the users it would describe. They already get a good error:
  `cli.ts` catches the load failure and points at `dude upgrade --cli`.

## 0.17.2

### Patch Changes

- a7761cc: Close the two open CodeQL code-scanning alerts.

  `dude docs` and `dude report` each carried their own copy of `openBrowser()`, and
  both opened the Windows browser through `cmd /c start` — cmd.exe's parser, where a
  URL containing `&`, `|` or `^` stops being one argument and becomes a second
  command (`js/shell-command-constructed-from-input`, alert #4; reachable from
  `dude docs --port`, which was interpolated verbatim). The two copies are now one
  shared `openBrowser()` that uses `rundll32 url.dll,FileProtocolHandler` on Windows,
  so the URL is a single argv entry with no shell in the chain, and refuses anything
  that is not a well-formed `http(s)` URL. `--port` is validated as a port (1–65535)
  before it reaches the URL or the `docker run -p` argument, so an obvious mistake
  now fails with a sentence instead of an obscure Docker error.

  Alert #1 (`js/bad-code-sanitization`) was in the lint-engine tests, which built a
  stack-check fixture by interpolating `JSON.stringify(diagnostics)` into generated
  JavaScript. The fixture body is now a constant that reads the payload from a
  sibling `.json` file, so no code is constructed from data at all.

## 0.17.1

### Patch Changes

- 382e313: Bump `zod` dependency from `^3` to `^4`. Our usage of `z.object`, `z.union`, `z.discriminatedUnion`, `.parse`, `.safeParse`, and `ZodError.issues` is unchanged between v3 and v4.

## 0.17.0

### Minor Changes

- eb5312e: Add `dude mcp` — serve the project to a coding agent as an MCP server over stdio.

  The tool list is a **projection of the resolved command catalog** (core + active
  stack + project-local `.dude/commands/`), so a stack that adds a command, or a
  project that drops one in `.dude/commands/`, gets a tool with no wiring. Same
  introspection idea as the declined GUI, except the "UI" is the agent, so there is
  nothing to maintain.

  **Read-only by default.** Exposed without opting in: `dude_catalog`, `dude_lint`,
  `dude_explain`, `dude_cheatsheet`, `dude_info`, `dude_version`, and
  `dude_api_review` where the stack has it. Anything that starts containers,
  writes, deploys or destroys is withheld — never advertised as a tool, and refused
  if called anyway. Arguments that would turn a read-only tool into a writing one
  are withheld too, so `dude cheatsheet --out <file>` cannot be reached through
  `dude_cheatsheet`.

  Opt in per project with `mcp.expose` in `dude.json`, or per run with
  `--expose "test,api sync"`. `--allow-mutating` exposes the whole catalog and says
  so on startup.

  `dude_lint` returns the `dude lint --format json` payload as MCP
  `structuredContent`, not scraped stdout — which is why this depends on that
  command existing.

  Each tool call spawns the same `dude` binary that is serving. The stdio transport
  _is_ this process's stdout, so running a command in-process would interleave its
  output with protocol frames; spawning also means the tools cannot drift from the
  CLI, because they are the CLI.

  Adds `@modelcontextprotocol/sdk` as a runtime dependency of the CLI.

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

## 0.16.0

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

- 76931e9: Complete the core command catalog: `version` and `help` were registered in
  `cli.ts` but missing from `buildCoreCatalog`, so `dude help`, `dude help --format md`
  and `dude help --format json` all under-reported the CLI. A command absent from the
  catalog is effectively invisible to a coding agent, which has no other way to
  discover it — and `help`'s absence was circular: an agent reading the JSON catalog
  had no structured way to learn that `--format json` exists at all.

  `help` now also declares its own arguments (`--format`, and the optional
  `<group> <command>` positionals) so the catalog is self-describing. Parsing is
  unchanged — `run()` still reads `process.argv` directly, because it needs the raw
  tokens to tell `dude help iac deploy` from a flag; the declarations are metadata
  for discovery.

## 0.15.1

### Patch Changes

- 36aace0: Bump runtime dependencies for the dude CLI.

## 0.15.0

### Minor Changes

- e38638f: Add a core `dude report` command that files a bug report about **dude itself** (the CLI or a stack) against the dude repository, with `dude info` diagnostics attached automatically. It creates the issue directly via `gh` when authenticated, or opens a pre-filled browser issue form otherwise (`--web` forces the browser; `--print` assembles the report and touches nothing). The target repo, issue-form field mapping, and diagnostics live in versioned CLI code — not a shipped skill or project file — so the reporting channel stays correct across every stack and cannot drift or be accidentally edited. Field flags (`--title`, `--command`, `--expected`, `--actual`, `--repro`, `--context`) make it drivable from an editor assistant. The shared diagnostics logic behind `dude info` and `dude report` was factored into `core/diagnostics.ts` so the two can never diverge.

## 0.14.0

### Minor Changes

- f8bfe29: Add a core `dude info` command that prints an environment diagnostics report — OS, Node/pnpm/Docker versions, resolved CLI + stack versions, and the recorded scaffold answers — as a copy-pasteable block. Intended to be pasted into bug reports so triage has the environment context up front. Named `info` (not `doctor`) so it never shadows a stack's own `doctor` health-check command (e.g. the tauri stack). The command is listed in `dude help` and works both inside and outside a project.

## 0.13.0

### Minor Changes

- 628eb2b: Two-phase release channels: every publish now lands on the `next` dist-tag (candidate channel); `latest` (stable) only moves via explicit promotion (`make promote`). `dude init` and `dude upgrade` resolve the stable channel by default and accept `--next` to opt into the newest published candidate; the launcher honors `DUDE_CHANNEL=next` when delegating project-less commands to the published CLI.

## 0.12.0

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

## 0.11.7

### Patch Changes

- 045d31f: New stack: **frappe** — a Frappe Framework + Frappe Helpdesk ticketing system
  that doubles as a worked example of Frappe's core building blocks.
  - **Scaffold** — dockerised dev bench (MariaDB, redis-cache/redis-queue,
    `frappe/bench` container self-provisioned by `docker/init.sh`), the site,
    optional Frappe Helpdesk install, and a custom app `apps/ticketing`
    demonstrating DocTypes (model + controller + form script + tests),
    whitelisted API methods, scheduled tasks, doc_events on `HD Ticket`,
    an approval Workflow shipped as fixtures, and a portal page.
  - **Commands** — `up/down/logs/shell`, `bench` (raw passthrough),
    `site migrate/console/backup/clear-cache/mariadb`, `app new/install`,
    `test`, `format` (ruff, Frappe style), `review`, `docs`, `lint`.
  - **Lint rules** — 11 Frappe best-practice checks (APP001–004 app layout and
    hooks integrity, DT001–004 DocType conventions, PY001–003 Python safety),
    each mirrored by a prose rule in the generated project's `.claude/rules/`.
  - **IaC** — `--iac aws-ecs`: Terraform for AWS ECS Fargate (ALB, RDS MariaDB,
    ElastiCache Redis, EFS sites volume; frontend/backend/websocket/worker/
    scheduler services from a single frappe_docker-style image) plus the full
    `dude iac …` command group including `create-site` and `migrate`.

  `@cubocicloide/dude`: register the `frappe` stack in `registry.json`.

## 0.11.6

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

## 0.11.5

### Patch Changes

- 952299e: feat: add airflow stack (Apache Airflow 3)

  New stack plugin `@cubocicloide/stack-airflow`:
  - Airflow 3 in Docker Compose (api-server, scheduler, dag-processor,
    triggerer) — one image, user packages via pinned `requirements.txt`
  - Sign-on choice at init (`--sso native|entra-id`): Airflow user DB or
    Microsoft Entra ID OAuth via the FAB auth manager (app-role → Airflow-role
    mapping)
  - Organized DAG/plugin layout enforced by lint rules AF001–AF010 (dag_id ↔
    filename parity, explicit schedule/catchup/tags, shared `lib.defaults`,
    parse-time hygiene, plugin registration, pinned requirements, env-var
    parity with `.env.example`)
  - Example DAGs: TaskFlow ETL, dedicated-container runs via
    `EcsRunTaskOperator` and `KubernetesPodOperator`, and a simulated AWS Batch
    compute-intensive pattern (dynamic task mapping fan-out/reduce, real
    `BatchOperator` array-job path included)
  - Reference plugin `ops_toolkit`: DAG-run listeners, Jinja macros, custom
    `WorkdayTimetable`
  - `dude dag list|errors|trigger|test`, `dude test` (DAG integrity suite in
    the image), `dude format` (uvx ruff)
  - Optional IaC (`--iac aws-ecs`): Terraform for AWS ECS Fargate — ALB +
    api-server, core service, RDS Postgres, S3 remote task logs, Secrets
    Manager (`dude iac secrets`), one-off `dude iac migrate`, and the AWS ECS
    executor (every Airflow task in its own dedicated Fargate container)

  The CLI's `registry.json` now maps the `airflow` stack name to the new
  package.

## 0.11.4

### Patch Changes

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

## 0.11.3

### Patch Changes

- 2ccc3a6: Add the `tauri` stack: scaffolds a Tauri 2 desktop app (React 19 + Vite +
  Ant Design frontend, Rust backend) with an optional SQLite database
  (`--database sqlite`). Ships `dev`, `build`, `doctor`, `icon`, `lint`,
  `format`, `review`, `test` and `docs` commands, plus 22 structural lint
  checks (FE001–FE011 for the React side, BE001–BE011 for Rust/Tauri best
  practices) each documented in the generated project's `.claude/rules/`.
  The CLI registry now resolves the `tauri` stack name.

## 0.11.2

### Patch Changes

- 4cad393: fix(stack-loader): improve error message when stack dist is missing in source checkout

  When the globally installed `dude-launcher` is used from within a monorepo
  source checkout and the stack package has not been compiled, the CLI now emits
  a context-sensitive error that explains the situation and provides the exact
  build command needed (`pnpm --filter <pkg> build` / `make build`).

  The `resolveStackRoot` function now tracks _how_ a stack root was found
  (Node resolution, pnpm-workspace scan, dude cache, or explicit path) and
  `loadStack` uses that information to tailor the remediation message — distinct
  guidance for workspace checkouts, installed packages, cache entries, and
  explicit paths.

  A new test file (`stack-loader.test.ts`) covers the missing-dist error paths
  for each resolution source and verifies that a properly built stack loads
  successfully.

## 0.11.1

### Patch Changes

- 2537e53: feat(fastmcp): introduce the `fastmcp` stack plugin

  Adds `@cubocicloide/stack-fastmcp` — a new official `dude` stack for Python
  MCP servers built with [FastMCP 3.4+](https://github.com/jlowin/fastmcp).

  **What's in the stack**
  - Scaffold command (`dude init --stack fastmcp`) that generates a modular
    FastMCP monolith: main server in `fastmcp/app/`, feature sub-servers mounted
    via `fastmcp.mount()`, Pydantic schemas, shared utilities, and a full pytest
    suite.
  - Docker Compose setup: `fastmcp` service (HTTP transport) + optional
    MCP Inspector UI behind the `dev` Docker Compose profile.
  - Commands: `up`, `down`, `logs`, `shell`, `lint`, `format`, `review`, `test`,
    `docs`, `security`.
  - 17 deterministic lint rules (MCP001–MCP017) covering: required project
    structure, feature package shape, sub-server contract, component placement,
    one-component-per-module, docstrings, type annotations, thin binding layer,
    Context convention, resource URI↔param parity, Pydantic schema conventions,
    snake_case naming, name/URI uniqueness, environment access isolation, no
    `print()` in production, error handling (ToolError only), and 1-to-1 test
    parity.
  - Matching `.claude/rules/MCP/NNN.md` prose files in the generated project so
    Claude Code understands every rule and can guide developers to fix violations.
  - MkDocs Material docs site with a `connect.md` page covering Inspector,
    Claude Desktop (stdio), and Claude Code integration.

  **Core fix (dude CLI)**

  `template-runner.ts`: the `_x` → `.x` dotfile rename rule now skips any file
  whose target name ends in `.py`, so Python private modules like `_server.py`
  survive scaffolding intact. Dotfiles never end in `.py`, so this is safe for
  all existing stacks.

## 0.11.0

### Minor Changes

- 2a23f16: Harden the AWS EKS IaC target end-to-end and add a live, auto-generated command reference.

  **@cubocicloide/dude**
  - `dude help --format md` / `--format json` (also `--md` / `--json`) emit the full,
    init-aware command catalog (core + active stack + project-local `.dude/commands/`)
    as Markdown or JSON — useful for docs and LLM/tooling consumption.
  - New public API `generateApiDoc(cwd, format)` so stacks can render that catalog
    (e.g. to regenerate a docs page) without shelling out.

  **@cubocicloide/stack-react-fastapi**
  - `dude docs` now regenerates `docs/api.md` from the live command catalog before
    serving, so the documented API always matches the project's actual commands
    (gitignored; also printable via `dude help --format md`).
  - IaC: ECR repositories are now **shared across environments** and owned by the
    `bootstrap` config (one image, promoted by tag), instead of being recreated per
    env — this avoids `RepositoryAlreadyExistsException` and stops one env's destroy
    from deleting another's registry. Repo URLs are derived from the account id
    (`aws_caller_identity`), so plan/apply/destroy no longer depend on the ECR API.
  - IaC: `dude iac destroy` now removes the Route53 records external-dns created for
    the env, guards the shared backend (S3 + DynamoDB + ECR) so it is torn down only
    with the **last** environment, and auto-retries after clearing leftover
    Kubernetes networking (load-balancer security groups and dangling CNI ENIs) that
    otherwise block VPC/subnet deletion with `DependencyViolation`.
  - IaC: `dude iac init` now passes `-reconfigure`, so switching `--env` against the
    shared Terraform working directory no longer fails with "Backend configuration
    changed".
  - IaC fixes: pin the RDS endpoint alongside DynamoDB/S3 (avoids a local DNS lookup
    failure during bootstrap/apply); `db_engine_version` defaults to `"17"`.
  - Docs: the generated project's docs now include a conditional IaC command section,
    a new "Command reference" page, and an expanded deploy guide (adding environments,
    multi-env teardown).

## 0.10.0

### Minor Changes

- bd506ab: Add an AWS EKS Infrastructure-as-Code target (Terraform + Helm) and conditional command visibility.

  **@cubocicloide/dude**
  - `StackCommandDef` gains an optional `available(projectRoot)` predicate. When it
    returns `false`, `dude help` hides that command (and empty groups are dropped).
    This lets a stack expose feature-gated commands that only appear when the
    matching init answer was chosen.
  - `dude help` now also hides the PostgreSQL-only `db` group on projects scaffolded
    without a database.

  **@cubocicloide/stack-react-fastapi**
  - New `iac` init option (`none` | `aws-eks`). Choosing `aws-eks` scaffolds an
    `iac/` directory with Terraform (VPC, EKS, ECR, AWS Load Balancer Controller,
    and managed RDS PostgreSQL when `--database postgres`) and a Helm chart for the
    application (backend, frontend, in-cluster Redis + Celery worker/beat/Flower
    when enabled, ALB Ingress, migration hook). The generated assets reflect the
    other answers (`postgres`/`celery`/`celerybeat`).
  - Terraform uses an S3 + DynamoDB remote backend configured per-environment, so
    the same flow works locally and in CI/CD. Environments scale by copying a
    folder (`environments/dev` ships by default); a `bootstrap/` config creates the
    state bucket + lock table once.
  - New `dude iac` command group — `init`, `plan`, `apply`, `destroy`, `output`,
    `fmt`, `validate`, `kubeconfig`, `deploy`, `status` — all `--env`-scoped. The
    group is shown **only** in IaC-enabled projects.
  - Production Dockerfiles (`backend/Dockerfile.prod`, `frontend/Dockerfile.prod`
    - `nginx.conf`) are added for building the images deployed to EKS.

## 0.9.0

### Minor Changes

- 2633e97: Add project-local custom commands under `.dude/commands/`.

  Any scaffolded project can now define its own `dude` commands by dropping a file
  in `.dude/commands/` — one file per command, named after the file (`reset.ts` →
  `dude reset`). No registration step.

  **@cubocicloide/dude**
  - New `defineCommand` helper exported from the package for authoring custom
    commands with full type-checking.
  - Custom commands are loaded with [jiti](https://github.com/unjs/jiti), so they
    can be written in TypeScript and `import` any package installed in the project
    (imports resolve against the project's own `node_modules`). `.mjs`/`.js` work too.
  - Dispatch precedence is **custom > stack > core**: a `.dude/commands/up.ts`
    overrides the stack's `up`. The dispatch hot path lazily loads only the invoked
    command, so unrelated command modules are never imported.
  - The core commands `init`, `upgrade`, `version`, and `help` are reserved and
    cannot be overridden.
  - `dude help` shows custom commands under a **PROJECT COMMANDS** section and
    marks overrides; load/validation failures surface as warnings.

  **@cubocicloide/stack-react-fastapi**
  - Scaffold ships a `.dude/commands/` directory with a `hello` example command
    and a `README.md` documenting the full contract.
  - PostgreSQL projects additionally get `dude reset` (drop DB → restart services →
    migrate → seed demo data) as a ready-to-use custom command under `.dude/commands/`.

## 0.8.0

### Minor Changes

- 7c1bb4d: Add global launcher, lockfile-backed version pinning, and OpenAPI pre-generation at init.

  **@cubocicloide/dude-launcher** (new package)
  Global shim installed once per machine (`npm i -g @cubocicloide/dude-launcher`). Walks up to the nearest `dude.json`, ensures the project's pinned CLI + stack are installed via the project's package manager, then re-execs `node_modules/.bin/dude`. Works from any subdirectory; `DUDE_SKIP_PROVISION` escape hatch for CI.

  **@cubocicloide/dude**
  - CLI and stack are now both pinned as exact `devDependencies` in the scaffolded `package.json` (lockfile-enforced); the `~/.dude` cache is a fallback only for `dude init` on bare machines.
  - `dude upgrade --stack` now updates `package.json` and `dude.json` in lockstep.
  - `minDudeVersion` declared by each stack is now enforced at runtime before any stack command runs.
  - New `satisfiesMinVersion` semver utility.
  - `StackContext` gains `stackVersion` so Handlebars templates can reference `{{stackVersion}}`.

  **@cubocicloide/stack-react-fastapi**
  - `dude init` pre-generates the full typed OpenAPI client from the bundled `openapi.yaml` template, making `dude api sync` a no-op until backend routes actually change.
  - `dude format` and `dude review` now invoke prettier/ESLint via `node_modules/.bin/` directly, avoiding pnpm workspace detection issues when the project root carries `@cubocicloide/...` devDependencies.
  - `scaffold()` passes `stackVersion` to Handlebars data so `package.json.hbs` can pin the correct stack version.

## 0.7.0

### Minor Changes

- afdb915: Add `dude upgrade` to update pinned CLI and stack versions in existing projects, and document the upgrade and rollback workflow in the stack and project docs.

## 0.6.1

### Patch Changes

- a1c9b91: Update README and template docs with first-run guide, full service URL table (Swagger UI, ReDoc, Flower), and hot reload instructions

## 0.6.0

### Minor Changes

- 77a06b3: Add YAML frontmatter to .claude agents and skills; migrate rules from applyTo to paths key
- cdff3ea: feat: export `renderTemplateTree` and `RenderOptions` for use in stack scaffold functions
- 77a06b3: Add non-interactive `make changeset-add` target and update release skill docs

## 0.5.0

### Minor Changes

- c86b0d0: feat: resolve stack version from npm registry at runtime — `registry.json` no longer pins a `stable` version; `dude init` queries npm for `latest`, installs that exact version, and pins it in `dude.json`/`package.json`

## 0.4.0

### Minor Changes

- 3d0a4d1: feat: auto-install stack on demand — when a stack package is not installed locally, dude installs it into `~/.dude/cache/stacks/` using npm and the user's `~/.npmrc` auth; cached by name+version so subsequent runs are instant

## 0.3.0

### Minor Changes

- 7305179: feat: generated project includes pinned package.json + .npmrc — `dude init` now writes a root `package.json` with `@cubocicloide/dude` pinned to the exact version used at init time, and a `.npmrc` ready for GitHub Packages auth

## 0.2.0

### Minor Changes

- b786a3d: feat: add `dude version` command, simplify init to single `dude.json`, add hooks/utils/assets to frontend template, add FE008 lint check, simplify Docker dev setup with HMR volumes
