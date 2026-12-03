---
'@cubocicloide/stack-react-native-firebase': patch
---

Fix `pnpm install` failing in CI on newer pnpm (`ERR_PNPM_IGNORED_BUILDS` for
`re2`) in generated projects. `re2` is an optional native dependency of
firebase-tools' Hosting emulator that the stack does not use, so the generated
`pnpm-workspace.yaml` now explicitly skips its build.
