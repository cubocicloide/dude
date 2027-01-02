# @cubocicloide/stack-airflow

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

- d26db66: Generated projects get a `dude security` command group, as react-django, react-fastapi, fastmcp and react-native-firebase have: `dude security scan`, `accept` and `verify`, with a baseline in `security/baseline.json` and an ignore file for findings accepted by design in `security/.trivyignore.yaml` (#272).

  The scan runs four scanners in Docker:

  - **bandit** and **semgrep** (`p/security-audit`, `p/python` and `p/dockerfile`) over the DAGs and plugins, `airflow/dags/` and `airflow/plugins/`;
  - **trivy-fs** over the project: the pins in `airflow/requirements.txt`, the Dockerfiles, the Terraform under `iac/` when the project has it, and secrets. It skips `airflow/logs/`, which the running stack writes;
  - **trivy-image** over the image `dude up --build` builds (`<project>-airflow-apiserver:latest`), which differs from the production image only in the code it copies in. Set `TRIVY_TARGET_IMAGE` to scan another image, such as the production one `dude iac build` builds.

  Most image findings come from the official `apache/airflow` image: the fix is usually a newer `AIRFLOW_VERSION` in both Dockerfiles. Reports land in `private/sast-reports/<run>/` (`summary.md`, `findings.json`). The exit codes are those of the other stacks: 0, 1 on a new finding at or above `--fail-on` (HIGH by default), 2 when a scanner left no report.

  The agent surface that comes with a security command group ships too: the `security-fixer` agent and the `security-scan`, `verify-security-fixes` and `create-jira-issue` skills. CLAUDE.md, the README and the "Working with dude" docs page describe the scan.

  In an existing project, upgrade the stack (`dude upgrade --stack`, then `pnpm install`), then copy `security/` and the four `.claude/` files above from a fresh scaffold. Run `dude up --build` so the image exists, then `dude security scan`; triage what it reports, and record what you accept with `dude security accept`.

### Patch Changes

- 9a0a1b8: airflow: generated projects build on Apache Airflow 3.4.1 (was 3.1.0, with 3 CRITICAL advisories) in both the dev and the production image. `requirements.txt` pins `authlib` 1.9.11 with `--sso entra-id` (was 1.3.2, 2 CRITICAL advisories), the version the 3.4.1 constraints file pins, and `pytest` 9.2.0 (#269). The DAG integrity suite's `conftest.py` imports `DagBag` from `airflow.dag_processing.dagbag` and no longer passes `include_examples`, which Airflow 3.4 removed. The Dockerfile comment points to the constraints file for Python 3.13, the default of the 3.4.1 image.
- e09fc89: Fix or accept, with the reason, the CRITICAL and HIGH configuration findings of a scaffold with `--iac aws-ecs` (#281), as fastmcp did:

  - The load balancer drops invalid header fields, and its egress stays inside the VPC. The database's security group has no egress rule: it never opens a connection.
  - The ECR repository is immutable. `dude iac push` and `ship` now tag uncommitted work `<sha>-dirty-<hash>`, so each working-tree state gets its own tag. Pushing a tag that already exists stops before the build and says what to do: commit, `dude iac ship` under another tag, or deploy the tag already pushed. Projects scaffolded earlier keep their mutable repository, because `dude upgrade` does not rewrite files, and push to it as before.
  - Accepted, each with its reason in `security/.trivyignore.yaml` (now a template, with these entries only with `--iac aws-ecs`): the public load balancer (its statement warns that `allowed_cidrs` defaults to anywhere), plain HTTP until a domain is set, the tasks' egress to the internet and their public subnets, S3-managed encryption of the state and task-logs buckets, and root in the IaC runner.

  DS-0002 on the two Airflow Dockerfiles was already resolved by #282.

- c86bf65: Generated projects ship fewer known vulnerabilities in their Airflow image (#280):

  - Both Dockerfiles (`airflow/Dockerfile`, and `airflow/Dockerfile.prod` with `--iac aws-ecs`) run `apt-get upgrade` as root, then switch back to the official image's `airflow` user. The image gets the Debian package fixes released after upstream built it: on `apache/airflow:3.4.1` this clears every OS vulnerability that has a fixed version (`linux-libc-dev`, `login.defs`, `passwd`, `sudo` among the HIGH ones).
  - `authlib` 1.10.0 for the Entra ID sign-on, newer than the 3.4.1 constraints file's 1.9.11 and within what flask-appbuilder accepts.
  - `security/.trivyignore.yaml` accepts two setuptools advisories for version 70.3.0 only: that is the copy pip vendors, which holds only `pkg_resources`, not the code the advisories are about.

  Still reported, waiting for upstream: the Java libraries bundled in `ray`'s `ray_dist.jar` (the latest `ray` still ships them), and the `rsa` crate compiled into the image's `uv` binary (uv has not moved to the fixed 0.10 yet).

  In an existing project, add the `apt-get upgrade` step and `USER airflow` to both Dockerfiles, bump `authlib` in `airflow/requirements.txt` if the project uses Entra ID, copy the two setuptools entries into `security/.trivyignore.yaml`, then `dude up --build`.

- 3aefe69: airflow: PostgreSQL 18 for the metadata database (#270), the newest major Airflow 3.4 supports (14 to 18). The local `postgres` service in `docker-compose.yml` runs `postgres:18-alpine` (was 16) and mounts its volume at `/var/lib/postgresql`: from PostgreSQL 18 the image keeps its data in `/var/lib/postgresql/<major>/docker`, and it refuses to start when a volume is mounted at the old `/var/lib/postgresql/data`. A project that moves its own compose file to a new major also needs `pg_upgrade` or a dump and restore. `--iac aws-ecs` creates RDS on PostgreSQL 18 (was 16).
- e61cd37: airflow: the `--iac aws-ecs` overlay moves to the Terraform AWS provider 6 (`~> 6.0`, in the stack and its bootstrap), and the IaC runner image installs Terraform 1.17.3 (was 1.10.5) (#271), as in the other stacks. None of the arguments that provider 6 removed or changed appear in the configuration.
- 60fd9e7: `dude up --build` now starts the services in the background, like `dude up` and as its description always said (`docker compose up --build -d`). Before, it stayed attached to every container's logs, and Ctrl-C stopped the stack. Follow the logs with `dude logs`, as the command's description now says.
- Updated dependencies [6218008]
- Updated dependencies [d9d4722]
  - @cubocicloide/dude@0.21.0

## 2.2.9

### Patch Changes

- Updated dependencies [147b5bf]
  - @cubocicloide/dude@0.20.0

## 2.2.8

### Patch Changes

- Updated dependencies [e4a878c]
  - @cubocicloide/dude@0.19.0

## 2.2.7

### Patch Changes

- Updated dependencies [07b13c2]
  - @cubocicloide/dude@0.18.3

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

## 0.3.1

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

## 0.3.0

### Minor Changes

- f6e0ea2: feat(airflow): hybrid executors + monitoring overhaul (AWS ECS IaC)

  **Performance — hybrid executors.** The AWS deployment no longer runs every
  Airflow task through the ECS executor (which cost 60–90s of Fargate cold
  start — ENI + image pull — per task, making a trivial 3-task ETL take
  minutes). `AIRFLOW__CORE__EXECUTOR` is now
  `LocalExecutor,<AwsEcsExecutor module path>`: ordinary tasks run in-process
  inside the scheduler container with no cold start; tasks that need an
  isolated/right-sized container opt in with
  `executor=os.getenv("DEDICATED_TASK_EXECUTOR")` (injected by the IaC, empty
  locally). `example_batch_compute.process_chunk` demonstrates the opt-in.
  Size `core_cpu`/`core_memory` for the LocalExecutor load.

  **Fix — `example_ecs_task` failed after a successful container run**: the
  `EcsRunTaskOperator` log fetcher looked for stream `ecs/worker/<id>` while
  the awslogs driver writes `airflow/worker/<id>`; `awslogs_stream_prefix` is
  now `airflow/worker` (prefix must include the container name).

  **Fix — `dude iac logs` broke on AWS CLI v1** (`aws logs tail` is v2-only).
  Reimplemented on `filter-log-events` (portable v1/v2), with `--service
api-server|scheduler|dag-processor|triggerer|worker|migrate`, `--since`,
  `--follow` and cross-poll dedupe.

  **Monitoring.**
  - `dude iac status` now also shows Airflow's own `/api/v2/monitor/health`
    component heartbeats, the last dedicated worker containers with exit codes
    and stop reasons, and the dashboard/UI links.
  - Every environment gets a CloudWatch dashboard (ECS CPU/memory, ALB requests
    - healthy hosts + 5xx, RDS, live "recent errors" Logs Insights widget) —
      `dashboard_url` output. Container Insights enabled on the cluster.
  - Optional email alarms via `alarm_email` in terraform.tfvars: no healthy UI
    task behind the ALB, core CPU saturated, metadata-DB storage low.
  - ECR lifecycle policy: keep the 10 most recent images.

  Existing deployments: `dude upgrade --stack` does not rewrite scaffolded
  files — re-apply the iac/DAG changes manually (see the release notes) or
  diff against a freshly scaffolded project, then `dude iac apply` + `ship`.

## 0.2.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [952299e]
  - @cubocicloide/dude@0.11.5
