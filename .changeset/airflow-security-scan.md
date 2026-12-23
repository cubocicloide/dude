---
'@cubocicloide/stack-airflow': minor
---

Generated projects get a `dude security` command group, as react-django, react-fastapi, fastmcp and react-native-firebase have: `dude security scan`, `accept` and `verify`, with a baseline in `security/baseline.json` and an ignore file for findings accepted by design in `security/.trivyignore.yaml` (#272).

The scan runs four scanners in Docker:

- **bandit** and **semgrep** (`p/security-audit`, `p/python` and `p/dockerfile`) over the DAGs and plugins, `airflow/dags/` and `airflow/plugins/`;
- **trivy-fs** over the project: the pins in `airflow/requirements.txt`, the Dockerfiles, the Terraform under `iac/` when the project has it, and secrets. It skips `airflow/logs/`, which the running stack writes;
- **trivy-image** over the image `dude up --build` builds (`<project>-airflow-apiserver:latest`), which differs from the production image only in the code it copies in. Set `TRIVY_TARGET_IMAGE` to scan another image, such as the production one `dude iac build` builds.

Most image findings come from the official `apache/airflow` image: the fix is usually a newer `AIRFLOW_VERSION` in both Dockerfiles. Reports land in `private/sast-reports/<run>/` (`summary.md`, `findings.json`). The exit codes are those of the other stacks: 0, 1 on a new finding at or above `--fail-on` (HIGH by default), 2 when a scanner left no report.

The agent surface that comes with a security command group ships too: the `security-fixer` agent and the `security-scan`, `verify-security-fixes` and `create-jira-issue` skills. CLAUDE.md, the README and the "Working with dude" docs page describe the scan.

In an existing project, upgrade the stack (`dude upgrade --stack`, then `pnpm install`), then copy `security/` and the four `.claude/` files above from a fresh scaffold. Run `dude up --build` so the image exists, then `dude security scan`; triage what it reports, and record what you accept with `dude security accept`.
