# Working with dude

Run `dude help` for the live command catalog and `dude cheatsheet` for commands,
lint rules, init answers, and the verification loop in one view.

Structural diagnostics use `RNxxx` and `FBxxx` codes. Run
`dude explain <CODE>` to read the matching rule before changing code. Project
specific checks can be added below `.dude/lint/checks/`.

## Security scanning

Both scanners run inside Docker — no host-level tool installation required.
Results are written to `private/sast-reports/latest/` (`summary.md`,
`findings.json`).

| Command                                         | Description                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| `dude security scan`                            | Run all scanners; exit 1 if new findings ≥ HIGH, exit 2 if a scanner writes no report |
| `dude security scan --only semgrep`             | Run a subset of scanners                                                              |
| `dude security scan --fail-on CRITICAL`         | Raise the failure threshold                                                           |
| `dude security accept`                          | Re-scan and absorb all findings into the baseline                                     |
| `dude security verify --rule-id CVE-2026-12345` | Confirm a specific finding has been fixed                                             |

| Scanner    | What it checks                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------- |
| `semgrep`  | TypeScript, JavaScript and React security rules over `app/` and `src/`                                               |
| `trivy-fs` | The dependencies in `pnpm-lock.yaml` (devDependencies included, as `pnpm audit` does), misconfigurations and secrets |

Run `pnpm install` first: trivy reads the lockfile. New findings fail the scan;
once triaged, `dude security accept` records them in `security/baseline.json`.
A finding accepted by design goes into `security/.trivyignore.yaml`, with the
reason next to it. `DUDE_SECURITY_CACHE_DIR` keeps trivy's cache in a directory
rather than in a Docker volume.
