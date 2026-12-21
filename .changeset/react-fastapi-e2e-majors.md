---
'@cubocicloide/stack-react-fastapi': patch
---

E2E toolchain on the current majors in scaffolded projects (#216): Cucumber 13, ESLint 10, TypeScript 6, `@types/node` 26 and typescript-eslint 8.76. TypeScript stays on 6 because typescript-eslint does not support 7 yet.

- `e2e/tsconfig.json` lists `"types": ["node"]`: TypeScript 6 no longer loads every `@types` package on its own.
- The "application is not reachable" error keeps the original error as its `cause` (ESLint 10's `preserve-caught-error`).
- The e2e sources are formatted as their own Prettier config asks, so `pnpm format:check` passes in a fresh project.
- The vulnerable transitive packages the old toolchain pulled in (`glob`, `uuid`, older `minimatch`) are gone or on fixed versions.
