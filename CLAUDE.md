# CLAUDE.md — dude monorepo

This file gives Claude the context it needs to work effectively in the `dude`
monorepo. Read it fully before making changes.

---

## What this repo is

**dude** is a monorepo that ships these packages:

| Package                   | npm name                            | Purpose                                                                                                                                                |
| ------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/dude/`          | `@cubocicloide/dude`                | The CLI runtime — `dude init`, `dude lint`, `dude up`, …                                                                                               |
| `packages/dude-launcher/` | `@cubocicloide/dude-launcher`       | Tiny global shim; runs each project's pinned CLI + stack (the only global install)                                                                     |
| `stacks/react-fastapi/`   | `@cubocicloide/stack-react-fastapi` | A stack plugin that teaches `dude` how to scaffold and lint a React + FastAPI project                                                                  |
| `stacks/react-django/`    | `@cubocicloide/stack-react-django`  | Stack plugin for React + Django REST Framework (drf-spectacular; Django 6; optional S3 storage — MinIO locally; background work via Celery or `django.tasks`, `--tasks`); IaC = AWS ECS Fargate (`--iac aws-ecs`) |
| `stacks/fastmcp/`         | `@cubocicloide/stack-fastmcp`       | Stack plugin for a FastMCP (Python) server — modular MCP feature sub-servers; optional AWS ECS IaC                                                     |
| `stacks/react-native-firebase/`   | `@cubocicloide/stack-react-native-firebase` | Stack plugin for a universal React Native (Expo) app with Firebase Auth + Firestore via the Firebase JS SDK, emulators, and EAS profiles                                            |
| `stacks/tauri/`           | `@cubocicloide/stack-tauri`         | Stack plugin for a Tauri 2 app (desktop + iOS/Android) — React + antd, Rust backend                                                                    |

Everything is TypeScript + ESM. Toolchain: **pnpm workspaces**, **Turbo**, **tsup**.

---

## Repo layout

```
dude/
├── packages/
│   └── dude/                   # CLI runtime
│       ├── src/
│       │   ├── cli.ts           # citty entry point, registers all commands
│       │   ├── commands/        # init, up, down, logs, shell, lint, api, docs, …
│       │   ├── core/            # config, registry, stack-loader, template-runner, …
│       │   └── utils/
│       └── bin/
│           └── dude.mjs         # ESM shim — the installed binary
├── stacks/
│   └── react-fastapi/           # Stack plugin for React + FastAPI
│       ├── src/
│       │   ├── index.ts         # stack entry point (exports stack contract)
│       │   └── commands/
│       │       └── lint/
│       │           └── checks/  # lint rule modules (see below)
│       │               ├── BE/  # backend checks (BE001–BE011)
│       │               ├── FE/  # frontend checks
│       │               └── E2E/ # e2e checks
│       └── templates/           # template overlays
│           ├── base/            # base overlay — always applied
│           ├── postgres/        # overlay — applied when withPostgres = true
│           ├── celery/          # overlay — applied when withCelery = true
│           └── celerybeat/      # overlay — applied when withCeleryBeat = true
│   ├── fastmcp/                 # Stack plugin for a FastMCP (Python) server
│   │   ├── src/commands/iac/    # `dude iac` — AWS ECS Fargate provider (Terraform)
│   │   └── templates/           # base/ (always) + aws-ecs/ (when --iac aws-ecs)
│   └── tauri/                   # Stack plugin for a Tauri 2 app — desktop + mobile (React + antd + Rust)
│       ├── src/commands/        # dev, build, android/ios (init|dev|build), doctor, icon, lint, format, review, test, docs
│       └── templates/           # base/ (always) + sqlite/ (when --database sqlite)
├── Makefile                     # top-level developer targets (see below)
├── turbo.json
└── pnpm-workspace.yaml
```

---

## Build

```bash
make install          # install all workspace deps (pnpm install)
make build            # build everything via turbo (tsup for each package)
make cli ARGS="…"     # run the locally-built CLI
```

Single-package builds (faster during iteration):

```bash
pnpm --filter @cubocicloide/dude build
pnpm --filter @cubocicloide/stack-react-fastapi build
```

> Never edit anything under `dist/`. Always rebuild after source changes.

### Stack resolution in a source checkout

When the globally installed `@cubocicloide/dude-launcher` is used from within
the repo clone itself (e.g. running `dude init` inside `/path/to/dude`), the
stack-loader's workspace-scan fallback will locate `stacks/<name>/` but
`dist/index.js` will be absent in a fresh checkout. The CLI detects this and
emits an explicit error:

```
Stack entry point not found: <path>/dist/index.js

This stack was resolved from a local source-checkout (pnpm workspace).
The package has not been built yet. Run one of the following to compile it:

  pnpm --filter <pkg-name> build   # build only this stack
  make build                        # build the entire monorepo

After building, re-run your dude command.
```

**Resolution order** (`loadStack`):

1. Explicit filesystem path (spec starts with `.` or `/`).
2. Node's `require.resolve` — finds the package in project `node_modules` (normal installed use).
3. pnpm-workspace scan — walks up from `cwd` and from the CLI package dir looking for `pnpm-workspace.yaml`, then matches by `package.json` `name`. This is the source-checkout path.
4. Cache install — downloads the package to `~/.dude/cache/stacks/` via npm.

---

## Template system

Each stack ships one or more **template overlays**. `dude init` copies them in
order (base → postgres → celery → celerybeat), with later overlays winning on
conflict.

- Plain files are copied verbatim.
- Files ending in `.hbs` are processed with **Handlebars** and the `.hbs` suffix
  is stripped from the output filename.
- **Boolean context variables** available in every `.hbs` file:
  `withPostgres`, `withCelery`, `withCeleryBeat`, `withRedis`, `withIac`
  (true when `--iac aws-eks`). `projectName` is also available. react-fastapi and
  react-django add `withServices` (Postgres or Redis); they, fastmcp and tauri add `withCi`
  and `ciFile` (the pipeline `--ci` scaffolds) for the CI overlays.

Overlays live under `stacks/<stack>/templates/` (`base`, `postgres`, `celery`,
`celerybeat`, `aws-eks`). The `aws-eks` overlay is applied when `--iac aws-eks`
and adds `iac/` (Terraform + Helm), prod Dockerfiles, and the deploy docs page.
To add a new file to the base scaffold, drop it in
`stacks/react-fastapi/templates/base/`. To add a file that only appears when
Celery is enabled, drop it in `templates/celery/`; for IaC-only files, use
`templates/aws-eks/` (or guard a base `.hbs` file with `{{#if withIac}}`).
On react-fastapi, react-django, fastmcp and tauri, `--ci github|gitlab|bitbucket` applies one
`ci-<provider>` overlay last: the pull-request pipeline, the dependency update
config (Dependabot on GitHub, Renovate on GitLab and Bitbucket),
`dude security scan` on pull requests and on a schedule (`security/scan-all.sh`, shipped by `base`; on tauri, which has no
production image, the command itself), on the React
stacks an opt-in job that builds the tutorial videos (`dude tutorials`) as an
artifact, and the `docs/docs/ci.md` page with each provider's one-time setup. `ci.test.ts` covers
their shape, and `ci.yml` runs actionlint on the GitHub workflows.

---

## Lint check architecture

The lint **engine** lives in the core package (`packages/dude/src/core/lint/`):
`runLint(root, stackRoot)` auto-discovers and runs checks from two sources
under one contract (`CheckFn = (root) => RawDiagnostic[] | Promise<…>`,
diagnostic code derived from the path `checks/<GROUP>/<id>.* → GROUP+id`):

1. **Stack checks** — compiled modules shipped by the stack at
   `dist/commands/lint/checks/{GROUP}/{id}.js`
   (source: `stacks/<stack>/src/commands/lint/checks/{GROUP}/NNN.ts`).
2. **Project checks** — user-authored TS/JS in the scaffolded project's
   `.dude/lint/checks/{GROUP}/{id}.ts`, loaded via jiti (same mechanism as
   `.dude/commands/`).

A code defined twice (stack + project, or twice in the project) is a **hard
error** — project rules extend, never shadow. Projects disable a stack rule
via `dude.json` → `lint.disable: ["BE003", …]` (unknown codes produce a
notice). Every stack registers the command with `defineLintCommand()` from
`@cubocicloide/dude` — never hand-roll a per-stack lint wrapper.

Every stack lint rule must have a matching prose description in the
**generated project's** `.claude/rules/` directory:
`stacks/<stack>/templates/base/.claude/rules/{GROUP}/NNN.md`

**Rule**: when you add or change a lint check, update the corresponding
`.claude/rules` file in the template so generated projects stay in sync.

### Where rule prose lives, and who reads it

Two locations, one lookup (`core/lint/rules.ts` — `readRuleDoc` / `ruleTitle`):

| Rule source | Prose file |
| ----------- | ---------- |
| Stack check | `{project}/.claude/rules/{GROUP}/{NNN}.md` (shipped by the template) |
| Project check (`.dude/lint/checks/{GROUP}/{NNN}.ts`) | `{project}/.dude/lint/checks/{GROUP}/{NNN}.md` — a sibling of the check |

`dude explain` and `dude cheatsheet` both resolve through that one module, so
they cannot disagree about where a rule is documented. Route any new consumer
through it too rather than re-deriving a path — the cheatsheet reported every
project rule as a bare code for exactly as long as it had its own copy of this
logic.

### Adding a new lint check

1. Create `src/commands/lint/checks/BE/NNN.ts` (copy an existing one for structure).
2. Export a default function `check(root: string): RawDiagnostic[]`
   (import `RawDiagnostic` from `@cubocicloide/dude`; async is allowed).
3. Add `templates/base/.claude/rules/BE/NNN.md` describing what the rule enforces and
   how to fix violations.
4. Rebuild the stack: `pnpm --filter @cubocicloide/stack-react-fastapi build`
5. Scaffold + verify: `make dev-init && dude lint` (see dev loop below).

---

## Dev scaffold loop

The standard way to validate template + lint changes:

```bash
# Scaffold a fresh test project (lands in private/examples/test-local/)
make dev-init

# Or with options:
make dev-init STACK_OPTS="--database postgres --celery --celerybeat"

# Run lint checks against the scaffold
cd private/examples/test-local
dude lint
```

`private/` is gitignored — test scaffolds are ephemeral.

---

## Command resolution

`dude <cmd>` is resolved with precedence **project-custom > stack > core**:

1. **Project-custom** — files under the project's `.dude/commands/` directory.
   Loaded by `packages/dude/src/core/custom-commands.ts` (via **jiti**, so
   users can author `.ts` and import project deps). One file = one command,
   named after the file. Reserved names (`init`, `upgrade`, `version`, `help`)
   cannot be overridden.
2. **Stack** — commands declared by the active stack plugin (`definition.commands`).
3. **Core** — `init`, `upgrade`, `version`, `help` defined in `cli.ts`.

The dispatcher lives in `packages/dude/src/cli.ts` (`tryProjectDispatch`); the
merged catalog for `dude help` is built in `packages/dude/src/commands/help/index.ts`.
The hello-world example + contract docs are shipped from the stack template at
`stacks/react-fastapi/templates/base/.dude/commands/`.

---

## Command reference

This is the full catalog as of the current `react-fastapi` stack. Which commands
appear in a given project depends on the init answers: `db` requires
`--database postgres`, the Flower monitor requires `--celery`, and the `iac`
group requires `--iac aws-eks`. `dude help` always reflects the live, resolved
set (core + active stack + project-custom). Keep this table and the end-user docs
(`templates/base/docs/`, `templates/aws-eks/docs/`) in sync when commands change.

### Core (CLI runtime — always present)

| Command                   | Flags                                                                                                 | Meaning                                                                                                                                                                                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dude init [<dir>]`       | `--stack <id>`, `--yes`, `--next`, `--database postgres`, `--celery`, `--celerybeat`, `--tasks none\|django\|celery\|celery-beat` (react-django; `--celery`/`--celerybeat` are its hidden aliases), `--iac aws-eks`, `--ci github\|gitlab\|bitbucket` | Scaffold a new project. Stack-answer flags (`--database`, …) make it non-interactive; `--yes` accepts all defaults. By default the stack resolves from the **stable** channel (`latest` dist-tag); `--next` resolves the newest published candidate instead. |
| `dude upgrade`            | `--cli`, `--stack`, `--next`, `--cli-version <v>`, `--stack-version <v>`                              | Move the CLI and/or stack pin (in `package.json` **and** `dude.json`). Targets the latest **stable** by default; `--next` targets the newest candidate. Run `pnpm install` after. Does not migrate files.                                                    |
| `dude version`            | —                                                                                                     | Print the resolved CLI + stack versions.                                                                                                                                                                                                                     |
| `dude info`               | —                                                                                                     | Print an environment diagnostics report (OS, Node/pnpm/Docker, dude + stack versions, scaffold answers) as a copy-pasteable block for bug reports.                                                                                                            |
| `dude report`             | `--title`, `--command`, `--expected`, `--actual`, `--repro`, `--context`, `--web`, `--print`          | File a bug report about dude itself (CLI or stack) on `cubocicloide/dude`, with `dude info` attached. Creates via `gh` when authenticated, else opens a pre-filled browser form. `--print` assembles without sending. Target repo overridable via `DUDE_ISSUES_REPO`. |
| `dude help [group] [cmd]` | `--format md\|json`                                                                                   | Live merged catalog; `dude help <group> <sub>` shows a subcommand's flags. `--format md\|json` emits the whole catalog (used to generate the docs `api.md`).                                                                                                 |
| `dude mcp`                | `--expose <a,b>`, `--allow-mutating`                                                                  | Serve the project to a coding agent as an MCP server over stdio. The tool list is a **projection of the resolved catalog** — no per-command wiring. Read-only by default (`lint`, `explain`, `catalog`, `cheatsheet`, `info`, `version`, `api review`); anything else needs `mcp.expose` in `dude.json` or `--expose`. Each tool spawns the same `dude` binary, because stdout is the transport. |

### Infrastructure (Docker Compose)

| Command                | Flags     | Meaning                                                  |
| ---------------------- | --------- | -------------------------------------------------------- |
| `dude up`              | `--build` | `docker compose up -d`; `--build` rebuilds images first. |
| `dude down`            | —         | Stop and remove containers.                              |
| `dude logs [service]`  | —         | Follow logs; omit `service` for all.                     |
| `dude shell <service>` | —         | Interactive shell in a running container.                |

### Code quality

| Command       | Flags     | Meaning                                                                                                                                      |
| ------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `dude lint`   | `--quiet`, `--format human\|json` | Run all stack structural checks (BE/FE/E2E conventions) plus project checks from `.dude/lint/checks/`; honors `lint.disable` in `dude.json`. `--format json` emits `{ schema, diagnostics, errorCount, warningCount, notices }` and nothing else on stdout; exit codes are unchanged. |
| `dude explain <CODE>` | —  | Print the prose behind a lint code — `.claude/rules/<GROUP>/<NNN>.md` for a stack rule, the sibling `.dude/lint/checks/<GROUP>/<NNN>.md` for a project rule. No code → list every rule that applies. |
| `dude format` | —         | `ruff format` (backend) + `prettier` (frontend).                                                                                             |
| `dude review` | —         | lint + ESLint + API-contract review in one pass.                                                                                             |

> `lint` and `explain` are the machine-readable pair: `dude lint --format json`
> says what broke and under which code, `dude explain <CODE>` says how to fix it.
> Both are shared commands registered via `defineLintCommand()` /
> `defineExplainCommand()` — never hand-rolled per stack.

### API contract (OpenAPI)

| Command           | Flags | Meaning                                                                        |
| ----------------- | ----- | ------------------------------------------------------------------------------ |
| `dude api sync`   | —     | Fetch the OpenAPI spec from the running backend → regenerate the typed client. |
| `dude api review` | —     | Validate `frontend/src/openapi/` against the saved spec.                       |

### Database — requires `--database postgres`

| Command                 | Flags                               | Meaning                                          |
| ----------------------- | ----------------------------------- | ------------------------------------------------ |
| `dude db makemigration` | `--message <text>`                  | Generate a new Alembic migration (autogenerate). |
| `dude db migrate`       | `--revision <rev>` (default `head`) | Apply pending migrations.                        |
| `dude db rollback`      | `--revision <rev>` (default `-1`)   | Downgrade by one revision.                       |

### Testing

| Command     | Flags                                        | Meaning                                                                                                 |
| ----------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `dude test` | `--backend`, `--e2e`, `--headed`, `--report` | Run suites. No flag → all; `--headed` shows the browser; `--report` writes HTML+JSON to `e2e/reports/`. |

### Security scanning

| Command                | Flags                                                                          | Meaning                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `dude security scan`   | `--only <s,…>`, `--min-severity <LVL>`, `--fail-on <LVL>`, `--update-baseline` | Run scanners (bandit, semgrep, trivy-fs, trivy-image); fail on new findings ≥ threshold. |
| `dude security accept` | —                                                                              | Re-scan and absorb all findings into `security/baseline.json`.                           |
| `dude security verify` | `--rule-id <ids>`, `--remove-resolved`                                         | Confirm specific findings are fixed; prune resolved ones from the baseline.              |

### Documentation

| Command           | Flags                            | Meaning                                                                                                                                                                                                 |
| ----------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dude docs`       | `--port <n>`                     | Serve `docs/` (MkDocs Material) at http://localhost:8001. Regenerates `api.md` and `cheatsheet.md` first, so the site always matches the real project.                                                    |
| `dude cheatsheet` | `--format md\|json`, `--out <f>` | One dense reference for **this** project: how it was scaffolded, the verify loop, every lint rule that will actually run (disabled codes excluded, and stated separately), the layout, and the full catalog. `--format json` is the agent-facing form. |

### Tutorials — react-fastapi and react-django

| Command                 | Flags                  | Meaning |
| ----------------------- | ---------------------- | ------- |
| `dude tutorials [name]` | `--no-voice`           | Build narrated videos from the `@tutorial` e2e scenarios against the running app: ElevenLabs voice-over (`ELEVENLABS_API_KEY` from the environment or `.env`; clips cached in `.dude/cache/tutorials/`), recording with the project's recorder (`e2e/support/tutorial.ts`), ffmpeg mux → `docs/docs/tutorials/<id>.mp4` + `.vtt` and the docs page. Videos and page are gitignored: built per machine, never committed. `name` filters by scenario name; `--no-voice` makes caption-only videos. Each tutorial speaks with the project's voice (`ELEVENLABS_VOICE_ID`) or its own `@voice:<id>` tag (scenario over feature); a video's id is the slug of its scenario name, and two scenarios with the same id stop the build before recording. Needs `ffmpeg` on the host. |

> All three are shared commands: the implementation lives in the CLI
> (`defineDocsCommand()`, `defineCheatsheetCommand()`, `defineTutorialsCommand()`) and each stack registers it.
> `dude docs` also regenerates `docs/docs/tutorials/index.md` from the videos on disk, in projects that have the folder.
> Never hand-roll a per-stack copy — see the note in the lint section, which
> applies identically here.

### Infrastructure as code — requires `--iac aws-eks`

Every `iac` command is **environment-scoped via `--env <name>` (required, no
default)** — run any without `--env` to list the environments discovered under
`iac/terraform/environments/`. Most also accept `--profile <name>` (defaults to
`<project>-<env>`, or `$AWS_PROFILE`).

| Command               | Key flags                                                                     | Meaning                                                                                                                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dude iac login`      | `--env`                                                                       | Configure/verify AWS credentials (maps `--env` → an AWS profile).                                                                                                                                          |
| `dude iac bootstrap`  | `--state-bucket-prefix <p>` (required), `--region <r>`, `--env`, `--yes`      | One-time: create the shared backend (S3 + DynamoDB) **and** ECR repos, then wire `backend.hcl`.                                                                                                            |
| `dude iac new-env`    | `--env <name>` (required), `--from <env>` (default `dev`)                     | Scaffold a new environment by copying an existing one.                                                                                                                                                     |
| `dude iac init`       | `--env`                                                                       | `terraform init` — (re)configures the S3 backend for the env.                                                                                                                                              |
| `dude iac plan`       | `--env`                                                                       | `terraform plan`.                                                                                                                                                                                          |
| `dude iac apply`      | `--env`, `--yes`                                                              | Provision/update infrastructure.                                                                                                                                                                           |
| `dude iac output`     | `--env`, `--json`                                                             | Print Terraform outputs (cluster, ECR URLs, RDS endpoint…).                                                                                                                                                |
| `dude iac fmt`        | `--env`                                                                       | `terraform fmt -recursive`.                                                                                                                                                                                |
| `dude iac validate`   | `--env`                                                                       | `terraform validate`.                                                                                                                                                                                      |
| `dude iac kubeconfig` | `--env`                                                                       | Point `kubectl`/`helm` at the provisioned cluster.                                                                                                                                                         |
| `dude iac build`      | `--env`, `--tag <t>`, `--platform <p>`                                        | Build BE+FE prod images (default tag = git short SHA; default platform `linux/amd64`).                                                                                                                     |
| `dude iac push`       | `--env`, `--tag`, `--platform`                                                | ECR login + `docker push` BE+FE.                                                                                                                                                                           |
| `dude iac deploy`     | `--env`, `--tag`, `--namespace <n>`                                           | `helm upgrade --install` (auto-wires ECR registry + image tag).                                                                                                                                            |
| `dude iac ship`       | `--env`, `--tag`, `--platform`, `--namespace`                                 | build + push + deploy in one step.                                                                                                                                                                         |
| `dude iac status`     | `--env`, `--namespace`                                                        | Release status + pods.                                                                                                                                                                                     |
| `dude iac shell`      | `--env`                                                                       | Interactive shell inside the IaC runner container (terraform, kubectl, helm, k9s, aws), scoped to the env.                                                                                                 |
| `dude iac destroy`    | `--env`, `--yes`, `--namespace`, `--skip-helm`, `--skip-tf`, `--keep-backend` | Tear down the env (helm uninstall → ALB cleanup → Route53 cleanup → `terraform destroy`). The shared bootstrap (backend + ECR) is torn down only when no other env still uses it, unless `--keep-backend`. |

> **IaC runner (Docker).** `dude iac *` runs terraform/kubectl/helm/k9s inside a
> container built from the scaffold's `iac/runner/Dockerfile` (image tagged by a
> hash of that file). `aws` and `docker build/push` stay on the host; `login`
> stays on the host (SSO browser). Routing lives in
> `providers/aws-eks/lib/exec.ts` (wraps the generic `run`/`capture`) +
> `lib/runner.ts`. `~/.aws` + `~/.kube` are mounted in. Override with
> `DUDE_IAC_RUNNER=host`; falls back to native tools when Docker is absent.

---

## Common Makefile targets

| Target            | Description                                              |
| ----------------- | -------------------------------------------------------- |
| `make install`    | `pnpm install` for the whole workspace                   |
| `make build`      | `turbo build` — build every package                      |
| `make dev`        | `turbo dev` — watch mode for all packages                |
| `make test`       | Run all test suites                                      |
| `make lint`       | Lint all TypeScript sources                              |
| `make typecheck`  | `tsc --noEmit` across the workspace                      |
| `make format`     | Prettier the workspace                                   |
| `make cli ARGS=…` | Run the local CLI, e.g. `make cli ARGS="lint"`           |
| `make dev-init`   | Scaffold `private/examples/test-local/` from local stack |
| `make changeset`  | Record a changeset for the next release                  |
| `make release`    | Publish to npmjs.com (lands on the `next` channel)       |
| `make promote-all`| Promote every package whose `next` is newer than `latest` |
| `make promote`    | Promote a published version to stable — `PKG=<name>`     |
| `make dist-tags`  | Show release channels of every publishable package       |
| `make clean`      | Remove `dist/` and `node_modules/`                       |

## Project version pinning

Both the CLI and the stack are pinned as **devDependencies** in the scaffolded
`package.json`, so `pnpm install` provisions a reproducible toolchain from the
lockfile — the single source of truth. `dude.json` mirrors the pins (`stack`,
`stackVersion`, `dudeVersion`) for provenance and records the scaffold answers.

At runtime the CLI loads the stack from `node_modules` (its first resolution
strategy); the `~/.dude` cache is only a fallback for `dude init` on a bare
machine. `minDudeVersion` (declared by each stack) is enforced before any stack
command runs.

The **launcher** (`@cubocicloide/dude-launcher`, installed globally) makes
`dude <cmd>` run each project's pinned versions automatically: it finds the
nearest `dude.json`, provisions the toolchain if needed, and re-execs the
project-local `dude`. Different projects → different versions, no switching.

Use `dude upgrade` inside a generated project to bump either or both pins (it
updates `package.json` **and** `dude.json` in lockstep; run `pnpm install`
after):

```bash
dude upgrade
dude upgrade --cli --cli-version 0.6.1
dude upgrade --stack --stack-version 5.0.5
```

The command does not migrate scaffolded files. Rollback is done by pinning the
previous version again.

---

## Release workflow

Releases move through **two channels** (npm dist-tags on npmjs.com):
**`next`** = candidate (every publish lands here), **`latest`** = stable (what
`dude init` / `dude upgrade` resolve by default; moves only on explicit
promotion). Promotion is per-package and independent.

```bash
# 1. Publish a candidate (CI publishes under the `next` dist-tag)
make changeset    # interactively bump versions (patch/minor/major)
# → push; CI opens a "Version Packages" PR
# → merging that PR triggers publish to npmjs.com automatically

# 2. Verify: scaffold from the registry OUTSIDE this repo (the workspace scan
#    would shadow the published package inside the clone)
cd "$(mktemp -d)" && dude init my-check --stack react-fastapi --next --yes

# 3. Promote to stable once verified — the maintainer runs this in their own
#    terminal: npm asks for 2FA on every dist-tag write (browser, or OTP=<code>)
make promote-all                              # every package whose `next` is newer
make promote PKG=stack-react-fastapi          # or one package
make dist-tags                                # inspect all channels (no auth)
```

Publishing uses npm **trusted publishing** (OIDC) — there is no npm token in CI.
Each package's Trusted Publisher on npmjs.com is bound to this repository and to
`.github/workflows/release.yml`, and provenance requires `repository.url` in each
`package.json` to match the repository. Renaming the workflow file, or adding a
package without its own Trusted Publisher, breaks publishing. Promotion still
runs locally with the maintainer's own `npm login`. `NPM_TOKEN` in `.env` is an
optional override, and an expired one is detected and ignored. Promotion needs
2FA, which a coding agent cannot complete: hand the maintainer the command
instead of running it.

See `.claude/skills/release/` (publish) and `.claude/skills/promote-stable/`
(promotion) for the step-by-step flows. Rollback = re-promote the previous
version. npm sets `latest` on a package's very first publish whatever `--tag`
says, so a brand-new package's `latest` points at its name-reserving placeholder
until its first real version is promoted. See "Adding a new stack" in
`.claude/rules/001-monorepo-layout.md`.

---

## Issue lifecycle & repo automation

How a report travels from a user's editor to a released fix. Maintenance uses a
**hybrid model**: deterministic bots run in CI (free on a public repo, no AI);
the intelligent work runs **on demand, locally**, on a maintainer's machine with
their own Claude account (cost-shared, and no untrusted issue text ever drives
an automated CI action).

**1. Report.** Users file via the GitHub issue forms
(`.github/ISSUE_TEMPLATE/`), or — best — via `dude report`, which attaches
`dude info` diagnostics and files a pre-filled, correctly-labelled issue on this
repo (see the core command reference). Both apply the `triage` label.

**2. Triage (local, human-gated).** A maintainer runs the **`triage-issues`**
skill (`.claude/skills/triage-issues/`): it works the `triage` backlog — assess
validity, detect duplicates, apply `stack:*` / `needs-repro` labels — and
**proposes** actions for approval. It never closes a valid issue on its own and
never touches code.

**3. Fix (local, human-gated).** For issues that are ready, the **`fix-issues`**
skill (`.claude/skills/fix-issues/`) drives the **`issue-fixer`** agent
(`.claude/agents/issue-fixer.md`): one issue per isolated git worktree →
implementation → a pull request. **Never auto-merged** — PRs are reviewed like
any other.

**4. Review (local, human-gated).** The **`review-prs`** skill
(`.claude/skills/review-prs/`) reviews open PRs and issues a verdict
(`APPROVE` / `APPROVE-WITH-NITS` / `REQUEST-CHANGES` / `BLOCK` / `NEEDS-INFO`),
posted as a formal GitHub review with line-anchored comments. It routes by PR
class — dependabot bump, "Version Packages" release PR, fork contributor,
internal branch — and by affected stack, verifies the repo invariants against
the diff (lint↔rule parity, changeset present/absent, docs triad, registry +
`.gitignore` wiring, `minDudeVersion`), and fans out the **`pr-reviewer`** agent
(`.claude/agents/pr-reviewer.md`, read-only) one instance per surface on larger
PRs. It **never modifies a PR's code**. Merging is gated: only a low-risk
dependabot bump with green CI merges without asking; a Release PR never does.

**5. Release.** The merged fix flows through the normal channel: `make
changeset` → CI publishes to `next` → `make promote` to `latest` (see Release
workflow above).

**Deterministic CI bots** (`.github/workflows/`, `.github/dependabot.yml`):

| File | Role |
| ---- | ---- |
| `ci.yml` | typecheck + lint + build + tests + Docker global-install smoke |
| `release.yml` | Changesets publish to the `next` dist-tag |
| `docs.yml` | build `docs/` (`--strict`) + deploy to Pages (inert until Pages is enabled) |
| `stale.yml` | age out inactive issues/PRs (60/14 days; exempt `pinned`/`security`/`roadmap`/milestone/assignee) |
| `greetings.yml` | welcome first-time issue authors (issues only — `pull_request_target` is blocked by default on public repos) |
| `dependabot.yml` | weekly grouped npm + github-actions updates |
| `template-health.yml` | weekly: scaffold react-django/react-fastapi/fastmcp/react-native-firebase/airflow/tauri combinations, run Renovate (lookup only) and `dude security scan` on them, keep one "Template health: <stack>" issue per stack (`scripts/template-health/`; see `CONTRIBUTING.md`) |

> **Promoting triage to CI.** If volume outgrows on-demand triage, the same
> `triage-issues`/`issue-fixer` logic can move into CI via
> `anthropics/claude-code-action` + an `ANTHROPIC_API_KEY` secret — but keep
> destructive/expensive actions (auto-fix, closing) gated behind a maintainer
> label or `@claude` mention, never auto-triggered on a public event. CodeQL,
> secret scanning, and push protection are enabled as Settings toggles at
> go-public time. See `CONTRIBUTING.md` for the maintainer-facing details.

---

## Key invariants

- **Every lint check ↔ one `.claude/rules/NNN.md`**: always keep them in sync.
  This is now enforced mechanically — `scripts/compose-docs.mjs` harvests the
  **ids** on both sides and `make docs-check` fails in CI on any orphan, in either
  direction.
- **A command every stack exposes identically lives in the CLI, not in six
  copies.** `lint`, `docs` and `cheatsheet` are registered via
  `defineLintCommand()`, `defineDocsCommand()`, `defineCheatsheetCommand()`. If
  you find yourself copying a command into each stack, that is the signal to move
  it into `packages/dude/src/core/` and have stacks register it. The `docs` command
  was six byte-identical 117-line files before this rule was written down.
  A stack registering a shared command needs a CLI that exports it. Two guards, with
  different jobs, and both are needed:
  - **Import-time skew** (the stack calls an export the CLI lacks) is caught by
    `cli.ts` and `dude init`, which turn the load failure into a `dude upgrade --cli`
    message. `minDudeVersion` cannot cover this — reading it requires the import to
    have already succeeded.
  - **Silent behaviour drift** (the import succeeds, but an older CLI's
    implementation of a shared command behaves differently) is exactly what
    `minDudeVersion` is for. Raise it when a stack starts depending on *behaviour*
    added to the CLI, not merely on a symbol existing.
- **The root site's stack pages are generated, never hand-edited**: stack facts
  live in that stack's `docs` manifest; `make docs-data` regenerates
  `docs/docs/stacks/` and the site nav. See `.claude/rules/005-docs-composition.md`.
- **Every stack ships the same minimum agent surface**: `.vscode/tasks.json`, an
  `issue-fixer` agent, the stack-agnostic workflow skills, and at least one
  `create-*` skill per primary artifact it scaffolds. Nothing breaks when this is
  missing — which is exactly why it drifted to two stacks out of six before being
  written down. A skill must only reference commands that stack actually
  registers. See `.claude/rules/006-agent-surface.md`.
- **Always rebuild after changing source**: `make build` or per-filter build.
- **Always validate with the dev scaffold loop**: change templates/lint → `make dev-init` → `dude lint`.
- **`.hbs` files get Handlebars-processed**: use `{{variable}}` syntax; plain files are copied verbatim.
- **`private/` is gitignored**: never commit test scaffolds.
- **Do not edit `dist/`**: it is overwritten by every build.

---

## Claude guidance for this repo

See `.claude/rules/` for focused rule files.
See `.claude/skills/` for step-by-step skill guides.
