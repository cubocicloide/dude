---
'@cubocicloide/stack-tauri': minor
---

Generated projects get the `security` command group the other stacks have: `dude security scan`, `accept` and `verify`, built on react-native-firebase's module.

- semgrep over `src/` and `src-tauri/src/`, with the `p/security-audit`, `p/typescript`, `p/javascript`, `p/react` and `p/rust` rulesets.
- trivy-fs over the project: `pnpm-lock.yaml` with its devDependencies (`--include-dev-deps`), `src-tauri/Cargo.lock`, misconfigurations and secrets. It skips `dist`, `src-tauri/target` and `src-tauri/gen`, which are generated.
- Cargo writes `src-tauri/Cargo.lock` on the first build, so a fresh scaffold has none. The scan generates it with `cargo generate-lockfile`. When it cannot, trivy-fs counts as not run and the scan exits 2, rather than report no Rust dependencies and let `accept` prune their findings from the baseline.
- No bandit (no Python) and no trivy-image (no container image).

The template ships `security/baseline.json` and `security/.trivyignore.yaml`, the `security-fixer` agent (this stack's commands, layout and lint codes), and the `security-scan`, `verify-security-fixes` and `create-jira-issue` skills. `CLAUDE.md`, the READMEs and the "Working with dude" page describe the scan.
