---
'@cubocicloide/stack-react-fastapi': patch
---

The scaffolded `e2e/` gets a `pnpm-workspace.yaml` that overrides semver 7.8.5 with 7.8.6 (#252). `@cucumber/cucumber` pins semver to exactly 7.8.5, which has CVE-2026-137201. The override replaces that one version only, so it stops applying once cucumber moves on. pnpm 9 ignores the file, so `e2e/package.json` now requires pnpm 10 or later (`engines.pnpm`), the version the `--ci` pipelines install: a lockfile written by pnpm 9 would lack the override, and CI's frozen install would reject it.

`frontend/package.json` loses its `pnpm.onlyBuiltDependencies: ["esbuild"]`. pnpm 11 and later no longer read the `pnpm` field and warned about it on every install, and the frontend no longer depends on esbuild since Vite 8.

In an existing project, copy `e2e/pnpm-workspace.yaml` from a new scaffold, add `"engines": { "pnpm": ">=10" }` to `e2e/package.json`, and run `pnpm install` in `e2e/`.
