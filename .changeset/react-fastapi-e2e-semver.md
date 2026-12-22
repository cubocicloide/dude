---
'@cubocicloide/stack-react-fastapi': patch
---

The scaffolded `e2e/` gets a `pnpm-workspace.yaml` that overrides semver 7.8.5 with 7.8.6 (#252). `@cucumber/cucumber` pins semver to exactly 7.8.5, which has CVE-2026-137201. The override replaces that one version only, so it stops applying once cucumber moves on. It needs pnpm 10 or later, the version the `--ci` pipelines install; pnpm 9 installs `e2e/` as before, without the override.

`frontend/package.json` loses its `pnpm.onlyBuiltDependencies: ["esbuild"]`. pnpm 11 and later no longer read the `pnpm` field and warned about it on every install, and the frontend no longer depends on esbuild since Vite 8.

In an existing project, copy `e2e/pnpm-workspace.yaml` from a new scaffold and run `pnpm install` in `e2e/`.
