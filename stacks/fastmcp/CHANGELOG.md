# @cubocicloide/stack-fastmcp

## 2.5.0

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

## 2.4.0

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

## 2.3.0

### Minor Changes

- 04594fc: Scaffolded servers move to FastMCP 4 (#243):

  - `pyproject.toml` requires `fastmcp>=4.2,<5` (was `>=3.4,<4`). The scaffold uses none of the APIs FastMCP 4 removed, and its tests pass unchanged.
  - The `create_note` example reports its status with `ctx.report_progress` instead of `ctx.info`: MCP log messages are deprecated as of protocol 2026-07-28 (SEP-2577), and FastMCP 4 warns on every call. A new test checks that the client receives the progress message. The MCP009 and MCP015 rules and the `create-tool` and `create-feature` skills now say the same, and no longer mention sampling, which FastMCP 4 removed.
  - MCP008 also forbids `httpx2`, the HTTP client FastMCP 4 brings in, in component modules.
  - MCP013's prose says what FastMCP 4 does with a duplicate name: the feature mounted first wins, and the server only logs a warning.

  Existing projects keep their pin: `dude upgrade` does not rewrite files. To move one, change the `fastmcp` requirement in `fastmcp/pyproject.toml`, run `uv lock --upgrade-package fastmcp`, and follow FastMCP's upgrade guide (https://gofastmcp.com/docs/getting-started/upgrading/from-fastmcp-3).

- 29d68a2: `dude init --ci github|gitlab|bitbucket` for fastmcp projects (#248), as on react-django and react-fastapi:

  - A pull-request pipeline with two jobs: `dude lint`, and ruff (check and format), mypy and pytest in `fastmcp/`.
  - Dependency updates. GitHub gets `.github/dependabot.yml`: uv, Docker base images, docker-compose services, GitHub Actions and, with `--iac aws-ecs`, the IaC runner and the Terraform providers. GitLab and Bitbucket get `renovate.json` and a scheduled Renovate job. Minor and patch updates come grouped, each major alone, at most five open; the dude pins are left to `dude upgrade`.
  - A scheduled `dude security scan` (weekly on GitHub, a pipeline schedule on GitLab and Bitbucket) through the new `security/scan-all.sh`. The script scans the code and the dependencies, then, with `--iac aws-ecs`, the production image built from `fastmcp/Dockerfile.prod`. Reports are kept as artifacts.
  - `docs/docs/ci.md`, in the docs nav: each provider's one-time setup and what to do when the scan fails. The README and the postInit message point to it.

  `security/scan-all.sh` ships in every project. The security adapters accept `DUDE_SECURITY_CACHE_DIR` (the scanners' caches in a directory, not Docker volumes) and a `TRIVY_TARGET_IMAGE` ending in `.tar` (a `docker save` archive, read with no Docker socket), for runners that restrict Docker such as Bitbucket Pipelines. A scan with `--only` now resolves only the baseline entries of the scanners that ran: before, `dude security accept --only …` pruned the entries of the others.

  trivy-fs no longer descends into `node_modules`. There it found the dude stack's own templates (Dockerfiles, Terraform) and reported their misconfigurations as the project's, so any scan after `pnpm install` failed. Nothing else is lost: `node_modules` holds only the dude toolchain, dev dependencies that trivy does not report on.

- 631d794: `dude security scan` runs trivy 0.77.0 instead of 0.52.2 (#250). 0.52.2 read no `uv.lock`, so trivy-fs never reported a vulnerable Python dependency: on a scaffold, 0.77.0 reads the lockfile and its packages, and a CVE in a pinned package is reported like any other.

  trivy 0.77.0 names misconfigurations differently: `AVD-AWS-0053` is now `AWS-0053`, `DS002` is `DS-0002`. The scaffolded `security/.trivyignore.yaml` and the comments that cite a rule use the new IDs. trivy still matches the old ones, so an existing project's ignore file keeps working. Its `security/baseline.json` does not: a misconfiguration accepted under an old ID comes back as new, and the old entry as resolved. After upgrading the stack, run `dude security scan`, check that the new findings are the accepted ones, and run `dude security accept`.

  The first scan downloads the vulnerability database again.

### Patch Changes

- 46d7424: Newer and leaner images in scaffolded projects (#240):

  - The production image (`--iac aws-ecs`) is built in two stages: uv builds the virtualenv on `ghcr.io/astral-sh/uv:python3.15-alpine`, and the image that ships runs on `python:3.15-alpine` with Alpine's packages upgraded, without uv or pip. The Debian-based image carried HIGH vulnerabilities with no fix, plus fixable ones in the base image's Python and in the uv binary.
  - The development image moves to `python:3.15-slim`, and the MCP Inspector service to `node:26-alpine`. `requires-python` stays `>=3.13`.

- 2523caf: Fix or accept, with the reason, the CRITICAL and HIGH configuration findings of a scaffold with `--iac aws-ecs` (#242):

  - `dude security scan` reads `security/.trivyignore.yaml`, now shipped in the template, for findings that are correct by design. trivy-fs also skips `.terraform` and excludes downloaded Terraform modules, as on the React stacks.
  - The load balancer drops invalid header fields, and its egress stays inside the VPC.
  - The ECR repository is immutable. `dude iac push` and `ship` now tag uncommitted work `<sha>-dirty-<hash>`, so each working-tree state gets its own tag. Pushing a tag that already exists stops before the build and says what to do (commit, `dude iac ship` under another tag, or deploy the tag already pushed). Projects scaffolded earlier keep their mutable repository, because `dude upgrade` does not rewrite files, and push to it as before.
  - Accepted, each with its reason in the ignore file: the public load balancer (its statement warns that the scaffolded server has no authentication and that `allowed_cidrs` must be restricted, or auth added, before real use), plain HTTP until a domain is set, the tasks' egress to the internet and their public subnets, S3-managed encryption of the state bucket, and root in the development image and the IaC runner.

- 14c0154: The `--iac aws-ecs` overlay moves to the Terraform AWS provider 6 (`~> 6.0`, in the stack and its bootstrap), and the IaC runner image installs Terraform 1.17.3 (was 1.10.5) (#241). None of the arguments that provider 6 removed or changed appear in the configuration.
- 60fd9e7: `dude up --build` now starts the services in the background, like `dude up` and as its description always said (`docker compose up --build -d`). Before, it stayed attached to every container's logs, and Ctrl-C stopped the stack. Follow the logs with `dude logs`, as the command's description now says.
- Updated dependencies [6218008]
- Updated dependencies [d9d4722]
  - @cubocicloide/dude@0.21.0

## 2.2.10

### Patch Changes

- Updated dependencies [147b5bf]
  - @cubocicloide/dude@0.20.0

## 2.2.9

### Patch Changes

- Updated dependencies [e4a878c]
  - @cubocicloide/dude@0.19.0

## 2.2.8

### Patch Changes

- Updated dependencies [07b13c2]
  - @cubocicloide/dude@0.18.3

## 2.2.7

### Patch Changes

- 7e04316: `dude security scan` fixes (#167):

  - bandit skips `.venv`, `node_modules` and every `tests/` package. It used to exclude only a `tests` folder the stacks do not create, and scanned an in-tree virtualenv (hundreds of third-party findings locally, none in CI).
  - trivy-image runs from the project root, so it reads the project's `.trivyignore`; on react-fastapi it also passes `security/.trivyignore.yaml`, as trivy-fs does.
  - trivy-image scans by default the image `dude up --build` builds (`<project>-backend` on the React stacks, which used to look for a `<project>-web` image no stack builds).
  - A scanner that writes no report, or an unreadable one, or an unknown name in `--only`, fails the scan with exit 2, and `accept` does not rewrite the baseline without it. It used to be a warning, and the scan could pass with a scanner missing. When trivy-image finds no image, the error says how to build it or name another.

## 2.2.6

### Patch Changes

- Updated dependencies [11b2e1d]
  - @cubocicloide/dude@0.18.2

## 2.2.5

### Patch Changes

- 5f68572: Make the IaC runner image build resilient to transient DNS/connection failures.
  The runner Dockerfiles download terraform/kubectl/helm/k9s/aws with `curl --retry
--retry-connrefused`, but those flags do not retry DNS-resolution failures (curl
  exit 6) — so a transient Docker Desktop / host resolver hiccup on a CDN-fronted
  host (e.g. `releases.hashicorp.com`, `get.helm.sh`) aborted `dude iac bootstrap`
  on first use. Add `--retry-all-errors` so resolution and connection flakes are
  retried like any other transient error.

## 2.2.4

### Patch Changes

- Updated dependencies [f3cdc43]
  - @cubocicloide/dude@0.18.1

## 2.2.3

### Patch Changes

- Updated dependencies [735a77a]
  - @cubocicloide/dude@0.18.0

## 2.2.2

### Patch Changes

- Updated dependencies [a7761cc]
  - @cubocicloide/dude@0.17.2

## 2.2.1

### Patch Changes

- Updated dependencies [382e313]
  - @cubocicloide/dude@0.17.1

## 2.2.0

### Minor Changes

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

- Updated dependencies [eb5312e]
- Updated dependencies [eb5312e]
  - @cubocicloide/dude@0.17.0

## 2.1.0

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

## 2.0.5

### Patch Changes

- Updated dependencies [36aace0]
  - @cubocicloide/dude@0.15.1

## 2.0.4

### Patch Changes

- Updated dependencies [e38638f]
  - @cubocicloide/dude@0.15.0

## 2.0.3

### Patch Changes

- Updated dependencies [f8bfe29]
  - @cubocicloide/dude@0.14.0

## 2.0.2

### Patch Changes

- 59902ae: Fix `dude init` failing with `Cannot find package '@cubocicloide/dude'` when a stack is resolved via the cache-install path (fresh machine, no existing workspace/project). `@cubocicloide/dude` is imported unbundled at runtime (`external` in tsup) but had only been declared in `devDependencies` since #78 removed the redundant `peerDependencies` entry — devDependencies are never installed for a package consumed as someone else's dependency, so nothing pulled `@cubocicloide/dude` into `~/.dude/cache/stacks/…/node_modules`. Moved it to a real `dependencies` entry (still `workspace:*`, rewritten to an exact version at publish) instead of `peerDependencies`, so it installs correctly without reintroducing the changesets peer-range major-bump bug.

## 2.0.1

### Patch Changes

- c93f206: Drop the redundant `peerDependencies` on `@cubocicloide/dude` from every stack. It duplicated the `devDependencies` pin and served no functional purpose (scaffolded projects pin `dude` directly; runtime compatibility is enforced by `minDudeVersion`). The `workspace:^` form also triggered a Changesets bug that forced a spurious **major** bump on every stack whenever `dude` was released; with the peer entry gone, a `dude` release no longer re-versions the stacks at all.

## 2.0.0

### Patch Changes

- Updated dependencies [628eb2b]
  - @cubocicloide/dude@0.13.0

## 1.0.0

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

## 0.3.2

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

## 0.3.1

### Patch Changes

- 846c277: Fix `dude iac apply` failing with `InvalidParameterValue: ... Character sets
beyond ASCII are not supported` for the `aws-ecs` IaC target. The `alb` and
  `service` security group descriptions used an em-dash, which AWS's
  `CreateSecurityGroup` API rejects; replaced with a plain hyphen.

## 0.3.0

### Minor Changes

- 98e5de4: Add AWS deployment support to the fastmcp stack (`--iac aws-ecs`): the init flow
  now asks for an IaC target (none / aws-ecs). Choosing `aws-ecs` scaffolds
  Terraform for a single ECS Fargate service behind an ALB (SSE-friendly idle
  timeout, `/health` target-group probe, optional ACM + Route53 HTTPS), a shared
  bootstrap (S3 state + DynamoDB lock + ECR repository), a production Dockerfile,
  an IaC runner image and a deploy docs page — plus the full `dude iac` command
  group (login, new-env, bootstrap, init, plan, apply, build, push, deploy, ship,
  status, logs, output, fmt, validate, shell, destroy). The base template gains a
  plain-HTTP `/health` route on the server for load-balancer health checks.

## 0.2.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [2537e53]
  - @cubocicloide/dude@0.11.1
