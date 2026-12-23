---
'@cubocicloide/stack-tauri': minor
---

The frontend of a new tauri project starts on the current majors: Vite 8, `@vitejs/plugin-react` 6, ESLint 10 (`@eslint/js` 10), `eslint-plugin-react-hooks` 7, `eslint-plugin-react-refresh` 0.5, `globals` 17, Ant Design 6 and `@ant-design/icons` 6, TypeScript 6 and typescript-eslint 8.77. TypeScript is pinned to `~6.0.0`, not 7: typescript-eslint 8 declares `typescript >=4.8.4 <6.1.0`.

- `eslint.config.js` uses `defineConfig` from `eslint/config`; `tsconfig.json` drops `baseUrl`, deprecated in TypeScript 6.
- The pages use the Ant Design 6 props (`Space orientation`), so the browser console shows no deprecation warning; the `create-page` skill says so.
- The React Compiler rules of `react-hooks` 7 pass: `useTauriEvent` updates its handler ref in an effect rather than during render, and the Notes page (`--database sqlite`) sets state in promise callbacks rather than synchronously in its effect.
- `usePageTitle` falls back to the tab title outside Tauri, as it said it did: `getCurrentWindow()` throws there, which blanked the page under plain `vite dev`.
- `pnpm-workspace.yaml` no longer allows esbuild's build script: Vite 8 bundles with Rolldown and does not install esbuild.
- `dude doctor` checks Node `^20.19.0 || ^22.13.0 || >=24` instead of Node ≥ 20: where the ranges of Vite 8 and `@vitejs/plugin-react` 6 (`^20.19.0 || >=22.12.0`) and of ESLint 10 (`^20.19.0 || ^22.13.0 || >=24`) overlap.
