---
'@cubocicloide/stack-fastmcp': minor
---

`dude init --ci github|gitlab|bitbucket` for fastmcp projects (#248), as on react-django and react-fastapi:

- A pull-request pipeline with two jobs: `dude lint`, and ruff (check and format), mypy and pytest in `fastmcp/`.
- Dependency updates. GitHub gets `.github/dependabot.yml`: uv, Docker base images, docker-compose services, GitHub Actions and, with `--iac aws-ecs`, the IaC runner and the Terraform providers. GitLab and Bitbucket get `renovate.json` and a scheduled Renovate job. Minor and patch updates come grouped, each major alone, at most five open; the dude pins are left to `dude upgrade`.
- A scheduled `dude security scan` (weekly on GitHub, a pipeline schedule on GitLab and Bitbucket) through the new `security/scan-all.sh`. The script scans the code and the dependencies, then, with `--iac aws-ecs`, the production image built from `fastmcp/Dockerfile.prod`. Reports are kept as artifacts.
- `docs/docs/ci.md`, in the docs nav: each provider's one-time setup and what to do when the scan fails. The README and the postInit message point to it.

`security/scan-all.sh` ships in every project. The security adapters accept `DUDE_SECURITY_CACHE_DIR` (the scanners' caches in a directory, not Docker volumes) and a `TRIVY_TARGET_IMAGE` ending in `.tar` (a `docker save` archive, read with no Docker socket), for runners that restrict Docker such as Bitbucket Pipelines. A scan with `--only` now resolves only the baseline entries of the scanners that ran: before, `dude security accept --only …` pruned the entries of the others.

trivy-fs no longer descends into `node_modules`. There it found the dude stack's own templates (Dockerfiles, Terraform) and reported their misconfigurations as the project's, so any scan after `pnpm install` failed. Nothing else is lost: `node_modules` holds only the dude toolchain, dev dependencies that trivy does not report on.
