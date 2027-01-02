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

## What Claude may run without asking

`.claude/settings.json` is the one place that says so, for everyone who works on the
project; the skills add nothing to it. Claude Code applies what it allows once you have
trusted the folder.

|                         |                                                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Runs without asking** | editing files of the project; the checks (`dude lint`, `dude test`, `dude security scan`, …); branches and commits on your machine; reading issues and pull requests                                                                  |
| **Asks first**          | everything else: pushing, creating or changing issues and pull requests, deleting files or branches, `docker`, `node`, `python`, installing packages, and the `dude` commands that deploy, start or stop services, or accept findings |
| **Refused**             | reading or changing `.env` files and keys                                                                                                                                                                                             |

Claude reads text that anyone may have written (an issue, a scan report): what reaches
other people, or cannot be undone, should pass through you. The list names whole
commands, subcommand included: `Bash(git *)` or `Bash(python *)` would allow anything.

To stop being asked about a command on your machine only, allow it in
`.claude/settings.local.json`, which git ignores:

```json
{ "permissions": { "allow": ["Bash(git push -u origin *)"] } }
```

What is refused stays refused there. The list is not a sandbox: `dude lint` and
`dude test` run the project's own code, which Claude can edit, and a command can reach a
file without reading it openly (`git commit -F .env`). To work on text you do not trust,
turn on Claude Code's sandbox as well.
