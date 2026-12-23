---
'@cubocicloide/stack-tauri': patch
---

A fresh scaffold installs with pnpm 12 and passes its own ESLint. pnpm 11+ no longer reads the `"pnpm"` field of `package.json`, so the build-script allowlist moves to a root `pnpm-workspace.yaml` (`allowBuilds`, esbuild for Vite 6); before this, `pnpm install` failed with `ERR_PNPM_IGNORED_BUILDS`. The example project check (`.dude/lint/checks/PRJ/001.ts`) names its unused argument `_root`, which the ESLint config now accepts through `argsIgnorePattern: '^_'`.
