# @cubocicloide/stack-react-fastapi

## 13.10.0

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

## 13.9.0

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

## 13.8.0

### Minor Changes

- 4ce0d05: The Azure targets (`--iac azure-aks`, `--iac azure-aca`) settle the MEDIUM misconfigurations trivy 0.77.0 reports on them (#253):

  - **Fixed:** the storage account that holds the Terraform state is created with infrastructure encryption (`infrastructure_encryption_enabled = true`, AZU-0061).
  - **Accepted** in `security/.trivyignore.yaml`, each with its reason:
    - Queue logging on the state account (AZU-0057): the account uses no queues.
    - A customer-managed key for the state (AZU-0060).
    - On AKS, a private cluster (AZU-0065): `dude iac` reaches the API server from outside the VNet.
    - On AKS, Container Insights (AZU-0040): it is billed per GB ingested. The Deploy page now has a "Cluster logs and monitoring" section on how to turn it on.
    - With `--database postgres`, the server parameters `log_connections`, `log_checkpoints` and connection throttling (AZU-0019, AZU-0024, AZU-0021). They are left at the server's defaults, because a parameter Azure rejects for the server's version fails `dude iac apply`. The entries say how to check one and set it.

  In a project that has already run `dude iac bootstrap`, do not add `infrastructure_encryption_enabled` to `iac/terraform/bootstrap/main.tf`. Azure sets it only when an account is created, so Terraform would replace the state account, and the state with it. Such a project keeps reporting AZU-0061, until you accept it in its ignore file. The new ignore entries can be copied as they are.

- b5e22f4: `--ci github|gitlab|bitbucket` adds the scheduled checks next to the pull-request pipeline (#206): dependency updates (Dependabot on GitHub; Renovate on GitLab and Bitbucket, as a scheduled job) and a scheduled `dude security scan` on the code, the dependencies and the production images, its reports kept as artifacts. `docs/docs/ci.md`, a new page of the docs site, describes each provider's one-time setup: the token and its permissions, the schedules, how to run them by hand.

  The scan runs `security/scan-all.sh`, now in every project: one scan on the code and the dependencies, then one per image a `<service>/Dockerfile.prod` builds. `dude security scan` adapts to restricted CI runners: `DUDE_SECURITY_CACHE_DIR` keeps the scanners' caches in a directory instead of Docker volumes, and `TRIVY_TARGET_IMAGE` accepts a `docker save` archive (a path ending in `.tar`), read without mounting the Docker socket.

  `dude security scan --only`, `accept --only` and `verify --only` no longer count the baseline entries of the scanners left out as resolved: `accept --only` used to prune them.

- b26e0ca: Frontend toolchain and UI library on the current majors in scaffolded projects (#217): Vite 8, `@vitejs/plugin-react` 6, ESLint 10, `eslint-plugin-react-hooks` 7, `eslint-plugin-react-refresh` 0.5, `globals` 17, Ant Design 6 and `@ant-design/icons` 6, TypeScript 6 and typescript-eslint 8.76. TypeScript stays on 6 because typescript-eslint does not support 7 yet.

  - The pages use the Ant Design 6 props: `Space` takes `orientation` and `Alert` takes `title`, so the browser console shows no deprecation warnings. The `create-page` skill says so too.
  - `eslint.config.js` uses ESLint's `defineConfig` (typescript-eslint's `config()` is deprecated) and turns off the fast-refresh rule in `$hooks/`, as it already did in `utils/`.
  - `react-hooks` 7 brings the React Compiler rules (`set-state-in-effect`, `refs`, `purity`, …) into the recommended set; the scaffolded code passes them.
  - `tsconfig.json` drops `baseUrl`, which TypeScript 6 deprecates: the `@/*` path alias works without it.

- cfbc4bc: Terraform providers and modules on their current majors in the IaC overlays (#219). The IaC runner image installs Terraform 1.17.3 (was 1.10.5).

  `aws-eks`: AWS provider 6, Helm and Kubernetes providers 3, and the `terraform-aws-modules` EKS 21, VPC 6, IAM 6 and RDS 7 modules. Terraform 1.11.1 or later is required, for the RDS module's write-only password.

  - EKS 21 no longer lets EKS install its default add-ons, so the cluster now declares `coredns`, `kube-proxy` and `vpc-cni` (installed before the nodes) itself; without them the nodes never become Ready.
  - EKS 21 lowers the node group's IMDS hop limit to 1: pods that do not use the host network can no longer reach instance metadata. Nothing the scaffold runs needs it (the load balancer controller and external-dns use IRSA, and the controller is given its region and VPC id).
  - The IRSA roles use the renamed `iam-role-for-service-accounts` module, keep their exact names (`use_name_prefix = false`), and are read through its `arn` output. Their policies are named after the environment (`<project>-<env>-alb-controller`, `<project>-<env>-external-dns`): left unset, the module would give every environment the same fixed policy name, and a second environment in the account could not create it.
  - The RDS master password is passed write-only (`password_wo`), so it is no longer stored in the Terraform state; bump `password_wo_version` to rotate it.
  - The Helm releases use the Helm provider 3 syntax: `kubernetes = { … }` in the provider, and one `set = [ … ]` list per release.

  `azure-aks` and `azure-aca`: azurerm provider 5; `azure-aks` also Helm and Kubernetes providers 3.

  - AKS declares `node_provisioning_profile { mode = "Manual" }`, which azurerm 5 requires; node pools stay the ones the configuration declares.
  - The PostgreSQL DNS link uses `private_dns_zone_id`, the database subnet a `service_endpoint` block, and the Container Apps environment `logs_destination = "log-analytics"`, without which azurerm 5 only streams the logs.
  - azurerm 5 registers no Azure resource provider on its own: the `iac/README.md` step that registers them is now required on a new subscription, and says so.

- 631d794: `dude security scan` runs trivy 0.77.0 instead of 0.52.2 (#250). 0.52.2 read no `uv.lock`, so trivy-fs never reported a vulnerable Python dependency: on a scaffold, 0.77.0 reads the lockfile and its packages, and a CVE in a pinned package is reported like any other.

  trivy 0.77.0 names misconfigurations differently: `AVD-AWS-0053` is now `AWS-0053`, `DS002` is `DS-0002`. The scaffolded `security/.trivyignore.yaml` and the comments that cite a rule use the new IDs. trivy still matches the old ones, so an existing project's ignore file keeps working. Its `security/baseline.json` does not: a misconfiguration accepted under an old ID comes back as new, and the old entry as resolved. After upgrading the stack, run `dude security scan`, check that the new findings are the accepted ones, and run `dude security accept`.

  The first scan downloads the vulnerability database again.

  On the Azure targets (`--iac azure-aks`, `--iac azure-aca`), trivy 0.77.0 also reports AZU-0012 (CRITICAL): the storage account holding the Terraform state accepts connections from any network. The scaffold records it as accepted in `security/.trivyignore.yaml`: `dude iac` and Terraform reach the state from wherever they run (your machine, CI), addresses that cannot be known when the project is scaffolded. The entry says how to restrict the account. The MEDIUM and LOW Azure findings 0.77.0 adds stay reported, below the failure threshold.

### Patch Changes

- 37210f6: The home page's Quick links now have one "API reference" link, opened through the dev server's `/api` proxy, in place of "API docs (Swagger)" and "ReDoc". The backend serves neither Swagger UI nor ReDoc any more: `/api/docs` is the Scalar reference, and `/api/redoc` was a 404.
- 31f8d04: `--iac azure-aks` (#215): Kubernetes RBAC is stated explicitly on the cluster, and a new `api_authorized_ip_ranges` variable restricts which addresses reach the API server. It is empty by default — the addresses `dude iac` and Terraform run from are not known at scaffold time — so the open API server is recorded in `security/.trivyignore.yaml` with that reason, and the Deploy page says how to close it.
- 0c63af9: The backend production image (`--iac aws-eks`, `azure-aks`, `azure-aca`) is built in two stages and runs on `python:3.14-alpine` (#214): uv builds the virtualenv in the first stage, and the image that ships holds only Python, the virtualenv and the code — no uv, no pip. It drops the HIGH vulnerabilities Debian has not fixed in `python:3.14-slim`, and the one in the `uv` binary. The virtualenv's commands are on `PATH`, so the image, the Helm charts and the Container Apps jobs call `uvicorn`, `alembic` and `celery` directly instead of through `uv run`.
- 5849a1a: Newer base images in scaffolded projects (#209), as react-django got in #210:

  - Frontend production image (`aws-eks`, `azure-aks`, `azure-aca`) on `nginxinc/nginx-unprivileged:1.31-alpine` (was 1.27), and its Alpine packages upgraded at build time (`apk upgrade`): upstream rebuilds that image less often than Alpine ships fixes, and the tag alone still carried CRITICAL and HIGH vulnerabilities. The image still runs as the unprivileged `nginx` user.
  - Node 26 (the current LTS) in the frontend Dockerfiles and in the pull-request pipelines `--ci` generates; Python 3.14 in the backend Dockerfiles and pipelines (`requires-python` stays `>=3.13`); Flower 2.2 in docker-compose and the Helm charts.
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
- aeafd18: PostgreSQL 19 and Redis 8 in scaffolded projects (#218): `docker-compose.yml`, the pull-request pipelines of the three `--ci` providers, the in-cluster Redis of the `aws-eks` and `azure-aks` Helm charts, and the Redis container of `azure-aca`.

  - The `postgres` service in `docker-compose.yml` mounts its volume at `/var/lib/postgresql`: from PostgreSQL 18 the image keeps its data in `/var/lib/postgresql/<major>/docker`, and it refuses to start when a volume is mounted at the old `/var/lib/postgresql/data`. A project that moves its own compose file to a new major also needs `pg_upgrade` or a dump and restore.
  - Managed PostgreSQL on 18: RDS for `aws-eks` (was 17), where PostgreSQL 19 is still in preview, and Azure Database for PostgreSQL for `azure-aks` and `azure-aca` (was 16), where the `azurerm` provider does not accept 19 yet.

- 62011c0: Python 3.15 in scaffolded projects (#233): the backend Dockerfiles (development and production) and the pull-request pipelines `--ci` generates now use Python 3.15, and the README says so. The GitLab and Bitbucket pipelines move to the `ghcr.io/astral-sh/uv:python3.15-trixie-slim` image, since uv publishes no bookworm image for 3.15. `requires-python` stays `>=3.13`.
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

## 13.7.0

### Minor Changes

- 147b5bf: Narrated tutorial videos (#197), on react-django and react-fastapi.

  - New shared command `dude tutorials [name] [--no-voice]` (`defineTutorialsCommand()`): builds a narrated video of every `@tutorial` e2e scenario against the running app — ElevenLabs voice-over cached per line in `.dude/cache/tutorials/` (caption-only without `ELEVENLABS_API_KEY` or with `--no-voice`), recording, ffmpeg mux → `docs/docs/tutorials/<id>.mp4` + `.vtt`. Needs `ffmpeg` on the host. `dude docs` regenerates the Tutorials page from the videos on disk.
  - Scaffolded projects ship the recorder (`e2e/support/tutorial.ts`) and its narration steps (`the narrator says "…"`, `the narrator points at "<selector>" and says "…"`), a `Project tour` example that also runs in `dude test --e2e`, and a `create-tutorial` skill (routed by `/create`).
  - Videos and the Tutorials page are built per machine and gitignored (`docs/docs/tutorials/.gitignore`), so a clone never shows players for videos it does not have.
  - E2E recordings are now 1280×720.

### Patch Changes

- Updated dependencies [147b5bf]
  - @cubocicloide/dude@0.20.0

## 13.6.3

### Patch Changes

- Updated dependencies [e4a878c]
  - @cubocicloide/dude@0.19.0

## 13.6.2

### Patch Changes

- Updated dependencies [07b13c2]
  - @cubocicloide/dude@0.18.3

## 13.6.1

### Patch Changes

- 7e04316: `dude security scan` fixes (#167):

  - bandit skips `.venv`, `node_modules` and every `tests/` package. It used to exclude only a `tests` folder the stacks do not create, and scanned an in-tree virtualenv (hundreds of third-party findings locally, none in CI).
  - trivy-image runs from the project root, so it reads the project's `.trivyignore`; on react-fastapi it also passes `security/.trivyignore.yaml`, as trivy-fs does.
  - trivy-image scans by default the image `dude up --build` builds (`<project>-backend` on the React stacks, which used to look for a `<project>-web` image no stack builds).
  - A scanner that writes no report, or an unreadable one, or an unknown name in `--only`, fails the scan with exit 2, and `accept` does not rewrite the baseline without it. It used to be a warning, and the scan could pass with a scanner missing. When trivy-image finds no image, the error says how to build it or name another.

## 13.6.0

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

## 13.5.4

### Patch Changes

- Updated dependencies [11b2e1d]
  - @cubocicloide/dude@0.18.2

## 13.5.3

### Patch Changes

- 5f68572: Make the IaC runner image build resilient to transient DNS/connection failures.
  The runner Dockerfiles download terraform/kubectl/helm/k9s/aws with `curl --retry
--retry-connrefused`, but those flags do not retry DNS-resolution failures (curl
  exit 6) — so a transient Docker Desktop / host resolver hiccup on a CDN-fronted
  host (e.g. `releases.hashicorp.com`, `get.helm.sh`) aborted `dude iac bootstrap`
  on first use. Add `--retry-all-errors` so resolution and connection flakes are
  retried like any other transient error.
- 980985e: Default the aws-eks RDS instance to gp3 storage. The Terraform RDS module did
  not set `storage_type`, so AWS fell back to gp2 and `dude iac apply` could fail
  with `InsufficientDBInstanceCapacity: ... no Availability Zones with sufficient
capacity ... storage type : gp2 for db.t4g.micro`. Add a `db_storage_type`
  variable (default `gp3`), pass it to the module, and set it in the dev tfvars —
  gp3 is the current-generation general-purpose SSD, cheaper than gp2 and with far
  better small-instance capacity availability. This brings react-fastapi in line
  with the react-django, frappe and airflow stacks, which already pin gp3.

## 13.5.2

### Patch Changes

- Updated dependencies [f3cdc43]
  - @cubocicloide/dude@0.18.1

## 13.5.1

### Patch Changes

- 2edc78a: Fix backend container crash on `dude up`: the scaffold pinned `psycopg2-binary`
  while all `postgresql://` URLs rely on SQLAlchemy's default driver. SQLAlchemy
  2.1 changed that default from psycopg2 to psycopg (v3), so a fresh `uv sync`
  resolved 2.1.x and failed at migration time with `ModuleNotFoundError: No module
named 'psycopg'`. Switch the backend dependency to `psycopg[binary]` (psycopg v3),
  matching the new default — no URL changes required.

## 13.5.0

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

### Patch Changes

- Updated dependencies [735a77a]
  - @cubocicloide/dude@0.18.0

## 13.4.2

### Patch Changes

- Updated dependencies [a7761cc]
  - @cubocicloide/dude@0.17.2

## 13.4.1

### Patch Changes

- Updated dependencies [382e313]
  - @cubocicloide/dude@0.17.1

## 13.4.0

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

## 13.3.0

### Minor Changes

- b84d626: Fix the CRITICAL/HIGH findings `dude security scan` reports on a fresh scaffold.

  - **RDS security group** egress is restricted to the VPC CIDR instead of
    `0.0.0.0/0` (AVD-AWS-0104).
  - **ECR repositories** are now `IMMUTABLE` (AVD-AWS-0031). To keep that
    workable, the default image tag gained a digest of the uncommitted diff —
    `<sha>-dirty-<hash>` rather than a constant `-dirty` — so iterating on a
    branch produces a fresh tag each time. Re-pushing a tag that already exists
    now fails fast, before the build, with the three ways out (commit, `--tag`,
    or just `dude iac deploy` the image already in ECR).
  - **Production images run unprivileged** (DS002): the backend creates `appuser`
    before building the virtualenv, so no `chown -R` layer duplicates it, and the
    frontend moves to `nginxinc/nginx-unprivileged`. That image cannot bind a
    privileged port, so nginx and the Helm `frontend.port` value both move to
    8080 — the ALB still listens on 80/443.
  - **Development images stay root**, and DS002 is silenced for them through a
    new `security/.trivyignore.yaml`. They bind-mount your source tree, and a
    fixed UID breaks writes back into it (`dude db makemigration`) on any host
    whose UID is not 1000.
  - **Trivy no longer reports third-party Terraform modules**
    (`--tf-exclude-downloaded-modules`, plus `.terraform` in `--skip-dirs`). Once
    `dude iac init` has run, the vendored VPC/EKS module source is what produced
    AVD-AWS-0130 and one of the two AVD-AWS-0104 hits — findings in code nobody
    using this stack can act on.
  - **Terraform state is encrypted with a customer managed KMS key**
    (AVD-AWS-0132), key rotation on and a bucket key to keep KMS request costs
    flat. State holds every resource attribute, the generated RDS password
    included, so it is worth an auditable, revocable key.
  - **GHSA-qwww-vcr4-c8h2** (react-router) is recorded as not applicable: it is a
    CSRF bypass in RSC mode, which a Vite SPA never enters, and the only fix is
    the 8.x major. The ignore entry expires 2027-02-01 so it comes back for
    review rather than disappearing.

  A fresh `--iac aws-eks` scaffold now scans clean: `dude security scan` reports
  0 CRITICAL and 0 HIGH, down from 2 and 9.

  No IMDSv2 override is added to the EKS node group: the module already defaults
  `http_tokens` to `required`, and since it replaces `metadata_options` wholesale
  rather than merging, setting only `http_tokens` would silently drop
  `http_put_response_hop_limit` from 2 to 1 and cut pods off from instance
  metadata.

## 13.2.0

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

## 13.1.0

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

## 13.0.8

### Patch Changes

- Updated dependencies [36aace0]
  - @cubocicloide/dude@0.15.1

## 13.0.7

### Patch Changes

- f331a76: Document `dude info` and `dude report` in the generated project's "Working with dude" docs page, so a bug in dude itself (rather than the app) has a clear, discoverable path to a well-formed report.

## 13.0.6

### Patch Changes

- Updated dependencies [e38638f]
  - @cubocicloide/dude@0.15.0

## 13.0.5

### Patch Changes

- Updated dependencies [f8bfe29]
  - @cubocicloide/dude@0.14.0

## 13.0.4

### Patch Changes

- 12f0855: Add a short "Search" note to the generated project's "Writing docs" page (`docs/docs/mkdocs.md`), pointing out the MkDocs Material search shortcut (`/`).

## 13.0.3

### Patch Changes

- 59902ae: Fix `dude init` failing with `Cannot find package '@cubocicloide/dude'` when a stack is resolved via the cache-install path (fresh machine, no existing workspace/project). `@cubocicloide/dude` is imported unbundled at runtime (`external` in tsup) but had only been declared in `devDependencies` since #78 removed the redundant `peerDependencies` entry — devDependencies are never installed for a package consumed as someone else's dependency, so nothing pulled `@cubocicloide/dude` into `~/.dude/cache/stacks/…/node_modules`. Moved it to a real `dependencies` entry (still `workspace:*`, rewritten to an exact version at publish) instead of `peerDependencies`, so it installs correctly without reintroducing the changesets peer-range major-bump bug.

## 13.0.2

### Patch Changes

- 9e04258: Add an "Extending this site" callout to the generated project's docs home page (`docs/docs/index.md`), pointing to `docs/docs/` as the source and linking to the "Writing docs" page.

## 13.0.1

### Patch Changes

- c93f206: Drop the redundant `peerDependencies` on `@cubocicloide/dude` from every stack. It duplicated the `devDependencies` pin and served no functional purpose (scaffolded projects pin `dude` directly; runtime compatibility is enforced by `minDudeVersion`). The `workspace:^` form also triggered a Changesets bug that forced a spurious **major** bump on every stack whenever `dude` was released; with the peer entry gone, a `dude` release no longer re-versions the stacks at all.

## 13.0.0

### Patch Changes

- 628eb2b: Document the `dude upgrade --next` flag in the generated project's docs (Code quality → Upgrading pinned versions).
- Updated dependencies [628eb2b]
  - @cubocicloide/dude@0.13.0

## 12.0.0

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

## 11.0.1

### Patch Changes

- c3af02d: Add a default favicon to the base template (`frontend/public/favicon.svg`, wired into `index.html`) so scaffolded projects don't ship with a blank browser tab icon. It's a simple placeholder — swap it for your own.
- c3af02d: Fix two issues found in the `$`-structure frontend overhaul (major release `11.0.0`):
  - **FE lint severity.** FE002, FE005, FE006, FE009, and FE010 now report unrecognized files/directories as **errors** instead of warnings — an unexpected item in a fixed-membership directory (component, hook, page, utils domain, src root) is a structural violation, not a suggestion.
  - **Postgres 500 on a fresh `dude up`.** The postgres template shipped no committed Alembic migration for the `User` model, so `alembic upgrade head` (run automatically on every backend container start) was a no-op — the `user` table was never created unless `dude reset` had been run at least once, causing `/api/users` to 500 on a database that only ever saw `dude up`. Added the missing initial migration (`0001_create_user_table`) so the schema is created on the very first `dude up`. The README, docs `index.md`, and docs `dude.md` now also explain (conditionally, for postgres projects) that `dude reset` is still needed once to seed demo data.

## 11.0.0

### Major Changes

- 97410a6: Frontend structure overhaul: privileged `$`-directories, zustand, and 12 FE lint rules.

  **New frontend layout (breaking for scaffolded projects).** The frontend tree is now organised in scopes with privileged `$`-prefixed folders that sort on top and can never be confused with a route segment or domain name:
  - `components/` → `$components/`, `hooks/` → `$hooks/` (both nestable inside components and pages — matrioska).
  - Every scope (component, hook, page, utils domain) owns the same file set: `index.tsx`, `styles.module.css`, `types.tsx`, `constants.tsx`, `functions.tsx`, plus `$assets/` (non-code files only) and `$misc/` (check-exempt escape hatch, always warned).
  - `index.css` → `styles.module.css` (global selectors via `:global(...)`).
  - New `$types/` folder holds every `*.d.ts` (e.g. `vite-env.d.ts`).
  - `utils/` is now organised in kebab-case domains (e.g. `utils/formatters/`).
  - Page route segments must be kebab-case or a dynamic `[param]` (e.g. `pages/users/[id]/`).

  **Lint.** FE001–FE008 rewritten for the `$`-structure; new FE009 (utils domains), FE010 (src root layout + `$types`), FE011 ($misc warning with relocation guidance), FE012 (index.tsx hygiene: types → `types.tsx`, helpers → `functions.tsx`, extra components/hooks → `$components/`/`$hooks/`). All `.claude/rules/FE/\*.md` updated in the template.

  **Zustand.** Added `zustand` to the scaffold dependencies with an example store (`$hooks/useCounterStore/`, devtools middleware enabled only in dev) and a demo card on the home page.

  **Postgres template.** New `/users` and `/users/[id]` pages (antd Table + Descriptions over the generated OpenAPI client), conditionally wired into `App.tsx` and the Layout sidebar (menu entries now live in `$components/Layout/constants.tsx`).

  **Fixes.** Frontend `tsconfig.json` now sets `noEmit: true` — `npm run build` (`tsc -b`) used to emit stray `.js` files into `src/`. ESLint disables `react-refresh/only-export-components` under `src/utils/` (utils never export components).

## 10.1.3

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

## 10.1.2

### Patch Changes

- e465421: fix(iac): destroy the shared backend + ECR when the last env is torn down

  `dude iac destroy` decided whether to tear down the shared bootstrap (S3 state
  bucket + DynamoDB lock + ECR repos) by listing the environment _folders_ on
  disk. But a folder (`backend.hcl` + `terraform.tfvars`) survives a
  `terraform destroy`, so after destroying `staging` then `dev`, the guard still
  saw the leftover `staging/` folder and concluded the backend was "still in use"
  — refusing to ever tear it down. The shared S3 bucket, DynamoDB table and ECR
  repositories were orphaned even though no live infrastructure remained.

  Liveness is now read from each sibling environment's **remote Terraform state**
  (empty `resources` after a destroy) instead of the on-disk folder, so the last
  environment's teardown correctly removes the shared backend + ECR. The decision
  is logged per sibling, and an unreadable-but-present state is treated as live so
  a transient read error never wipes another env's backend.

## 10.1.1

### Patch Changes

- a58348d: fix(iac): pin the cluster context for `status`/`deploy`/`destroy`, not just `shell`

  The containerized `kubectl`/`helm` calls behind `dude iac status`, `deploy` and
  `destroy` inherited the host's kubectl _current-context_. In the normal flow
  (you just ran `dude iac kubeconfig --env <env>`) that's the right cluster, but if
  your current-context was left on another project/env, those commands silently
  acted on the wrong cluster.

  `run`/`capture` now take an optional `kube` target ({cluster, region, namespace}).
  When routing a kube tool through the runner, the invocation is wrapped in a
  prelude that builds a dedicated in-container kubeconfig for that exact cluster
  (`aws eks update-kubeconfig`) and selects the namespace — so `status`/`deploy`/
  `destroy` always target the env named by `--env`. The prelude is silent on
  stdout (so captured output stays clean) and, if the cluster is unreachable,
  falls back to the mounted `~/.kube` with a stderr warning rather than guessing.

  The cluster name follows the scaffold convention (`<project>-<env>`); the region
  comes from the env's tfvars. The native fallback path (`DUDE_IAC_RUNNER=host` or
  no Docker) is unchanged — it still uses the host kubeconfig as-is.

- 457d069: fix(iac): `dude iac shell` pins the kube context + namespace to the target env

  `dude iac shell --env <env>` mounted the host `~/.kube` read-only and dropped you
  into a shell on whatever your host's _current-context_ happened to be — which
  might be a different cluster (e.g. another project, or `prod` while you asked for
  `dev`). It also opened on the `default` namespace, so `k9s`/`kubectl get pods`
  looked empty even when the app was running in the env's namespace.

  The shell now builds a dedicated in-container kubeconfig for the env's own
  cluster (`aws eks update-kubeconfig` against the mounted credentials) and selects
  the env's namespace, so `kubectl`/`helm`/`k9s` target the right cluster + see the
  right pods immediately. If the cluster can't be reached (not provisioned yet,
  bad creds) it falls back to the mounted `~/.kube` with a warning rather than
  silently acting on the wrong cluster.

## 10.1.0

### Minor Changes

- f0f4be4: feat(iac): run the IaC toolchain in a Docker runner + add `dude iac shell`

  `dude iac *` shelled out to terraform/kubectl/helm/k9s on the host, forcing the
  customer to install and version-match all of them — a portability and
  reproducibility problem across operating systems.

  These tools now run inside a pinned container built from the scaffold's own
  `iac/runner/Dockerfile` (customer-owned and editable; the image is tagged by a
  hash of that file, so any edit rebuilds automatically). Routing is transparent:
  a provider-local `exec.ts` wraps the generic `run`/`capture` and rewrites
  containerized-tool invocations into `docker run …`, mounting the working
  directory at `/work` so the relative paths the commands already use resolve
  unchanged. Credentials are never baked in — `~/.aws` (profiles + SSO cache) and
  `~/.kube` are mounted in and `AWS_PROFILE` is passed through, so named profiles
  and SSO keep working exactly as before.

  `aws` and `docker build/push` stay on the host (the host needs `aws` for the SSO
  browser in `dude iac login` anyway, and image builds need the host daemon).
  Everything else — terraform/kubectl/helm — runs in the container. Set
  `DUDE_IAC_RUNNER=host` to use native tools instead; `dude iac` also falls back to
  native automatically when Docker isn't running.

  New command **`dude iac shell --env <env>`** opens an interactive shell in the
  runner with the full toolchain + k9s, the env's AWS profile and the cluster
  kubeconfig already wired — for ad-hoc inspection or changes.

## 10.0.1

### Patch Changes

- c85d96b: fix(iac): `dude iac new-env` now also copies the per-env Helm values file

  `new-env` only copied the Terraform environment folder
  (`iac/terraform/environments/<name>`), leaving the new env without a
  `helm/app/values-<env>.yaml`. Since that file is gitignored and optional at
  deploy time, the new environment would silently deploy with the bare
  `values.yaml` defaults instead of the source env's overrides (replicas,
  autoscaling, config, secrets) — a quiet footgun, despite the command's "copy an
  existing one" contract.

  `new-env` now copies `values-<from>.yaml` → `values-<env>.yaml` when the source
  file exists on disk, and the success message + docs reflect it. No change when
  the source env has no values file (deploy still falls back to `values.yaml`).

## 10.0.0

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

### Patch Changes

- 1ac9cd3: Fix the getting-started documentation in generated projects.
  - Correct the global install: it's `@cubocicloide/dude-launcher` (not `@cubocicloide/dude`).
  - Document the private GitHub Packages registry auth (`~/.npmrc` + `GITHUB_TOKEN`).
  - Add the correct lifecycle order: launcher → `dude init` → `pnpm install` → `dude up --build`.
  - Note for users who cloned an existing project to skip `dude init` and start at `pnpm install`.
  - Add a documentation-site section (`dude docs`) to the README.
  - `docs/index.md` now has a full Getting started block and links to `api.md` / `deploy.md`.

- Updated dependencies [2a23f16]
  - @cubocicloide/dude@0.11.0

## 9.0.0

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

### Patch Changes

- Updated dependencies [bd506ab]
  - @cubocicloide/dude@0.10.0

## 8.1.0

### Minor Changes

- 6af687a: Add guided scaffolding skills to the generated `.claude/skills/`.

  Scaffolded projects now ship three Claude skills that scaffold new code while
  enforcing the stack's structural rules and reusing existing code:
  - `/create` — router skill: asks whether you want a backend route or a frontend
    page, then runs the matching flow.
  - `/create-route` — asks for the path, method(s) and response shape, surveys
    existing schemas/queries/routers for reuse, creates the router and registers
    it in `main.py`, adds any model/query/schema, writes the 1-to-1 tests, and
    regenerates the typed frontend client. Enforces the `BE` rules.
  - `/create-page` — asks for the route path and what to display, surveys the
    shared component library, hooks and generated API client for reuse, creates
    the page directory, wires the route into `App.tsx`, and adds any new
    components/hooks. Enforces the `FE` rules.

## 8.0.0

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

### Patch Changes

- Updated dependencies [2633e97]
  - @cubocicloide/dude@0.9.0

## 7.0.0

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

### Patch Changes

- Updated dependencies [7c1bb4d]
  - @cubocicloide/dude@0.8.0

## 6.0.2

### Patch Changes

- 3dc82b2: Fix the docs landing page quick links and refresh the tech stack summary in the generated project documentation.

## 6.0.1

### Patch Changes

- 22fd223: `dude format`: reinstall frontend or e2e dependencies when `node_modules` exists but the required `prettier` binary is missing

## 6.0.0

### Patch Changes

- afdb915: Add `dude upgrade` to update pinned CLI and stack versions in existing projects, and document the upgrade and rollback workflow in the stack and project docs.
- Updated dependencies [afdb915]
  - @cubocicloide/dude@0.7.0

## 5.0.6

### Patch Changes

- 0fd5a7f: `dude format`: auto-install frontend and e2e dependencies before running Prettier

## 5.0.5

### Patch Changes

- 3637c3b: `e2e`: default to `http://localhost:5173` and show a friendly error when the app is not reachable

## 5.0.4

### Patch Changes

- ec60d9b: `dude test`: run `playwright install` after `pnpm install` in e2e/

  After auto-installing e2e node_modules, the test command now also
  runs `pnpm exec playwright install` so Chromium/Firefox/WebKit
  browsers are available before cucumber-js tries to launch them.

## 5.0.3

### Patch Changes

- ed9d90a: `dude test`: auto-install e2e node_modules when missing

  Before running `pnpm run test` in `e2e/`, the test command now checks
  whether `node_modules/` exists and runs `pnpm install` automatically
  if it does not. This fixes the `cucumber-js: command not found` error
  on first run.

## 5.0.2

### Patch Changes

- c0f1659: Fix scaffolded backend test suite to pass out of the box
  - `conftest.py`: switch to `ASGITransport` (httpx ≥ 0.27 dropped `app=` kwarg), make `client` fixture async
  - Postgres overlay `conftest.py`: add `db` fixture (in-memory SQLite via `StaticPool`) and override `get_db` dependency so router tests never need a real Postgres connection
  - `test_user.py`: fix field reference `name` → `full_name` to match the actual `User` model
  - `user.py`: replace deprecated `datetime.utcnow` with `datetime.now(UTC)` (Python 3.13)
  - `config.py.hbs`: replace deprecated `class Config` with `model_config = SettingsConfigDict(...)` (Pydantic v2)
  - `pyproject.toml.hbs`: add `anyio[trio]` dev-dependency and `[tool.pytest.ini_options] asyncio_mode = "strict"`

## 5.0.1

### Patch Changes

- a1c9b91: Update README and template docs with first-run guide, full service URL table (Swagger UI, ReDoc, Flower), and hot reload instructions
- Updated dependencies [a1c9b91]
  - @cubocicloide/dude@0.6.1

## 5.0.0

### Minor Changes

- 77a06b3: Add YAML frontmatter to .claude agents and skills; migrate rules from applyTo to paths key
- cdff3ea: feat: optional PostgreSQL (SQLModel + Alembic), Celery worker and Celery Beat support

  `dude init` now asks three extra questions:
  - **Database** — `none` (default) or `postgres`
  - **Add Celery worker?** — boolean
  - **Add Celery Beat?** — boolean (auto-enables Celery)

  Selecting postgres scaffolds: `alembic.ini`, `alembic/env.py`, `start.sh` (waits for Postgres, runs migrations), `app/core/database.py`, `User` model + `UserQueries` class + `GET /api/users/` router, and conditional `docker-compose.yml` services (`postgres` with healthcheck, `alembic` volume mounts).

  Selecting Celery adds: `app/worker.py`, `app/tasks/example.py`, Flower monitor in compose.

  Selecting Celery Beat adds: `app/tasks/scheduled.py` with a periodic `heartbeat` task.

  New `dude db` commands: `makemigration`, `migrate`, `rollback` — run Alembic inside the backend container.

- 77a06b3: Add non-interactive `make changeset-add` target and update release skill docs

### Patch Changes

- Updated dependencies [77a06b3]
- Updated dependencies [cdff3ea]
- Updated dependencies [77a06b3]
  - @cubocicloide/dude@0.6.0

## Unreleased

### Minor Changes

- **tasks/ is now a required backend directory**: `backend/app/tasks/` and
  `backend/app/tests/tasks/` are part of the required structure enforced by
  lint checks BE001 and BE008.
- `template/backend/app/tasks/__init__.py` and
  `template/backend/app/tests/tasks/__init__.py` added to the base scaffold.
- Celery overlay now includes `tests/tasks/test_example.py`; CeleryBeat overlay
  includes `tests/tasks/test_scheduled.py`.
- `.claude/rules/BE/001.md` and `008.md` updated to reflect the new structure.

## 4.0.0

### Patch Changes

- Updated dependencies [c86b0d0]
  - @cubocicloide/dude@0.5.0

## 3.0.0

### Patch Changes

- Updated dependencies [3d0a4d1]
  - @cubocicloide/dude@0.4.0

## 2.0.0

### Minor Changes

- 7305179: feat: generated project includes pinned package.json + .npmrc — `dude init` now writes a root `package.json` with `@cubocicloide/dude` pinned to the exact version used at init time, and a `.npmrc` ready for GitHub Packages auth

### Patch Changes

- Updated dependencies [7305179]
  - @cubocicloide/dude@0.3.0

## 1.0.0

### Minor Changes

- b786a3d: feat: add `dude version` command, simplify init to single `dude.json`, add hooks/utils/assets to frontend template, add FE008 lint check, simplify Docker dev setup with HMR volumes

### Patch Changes

- Updated dependencies [b786a3d]
  - @cubocicloide/dude@0.2.0
