---
'@cubocicloide/stack-react-fastapi': minor
---

Frontend toolchain and UI library on the current majors in scaffolded projects (#217): Vite 8, `@vitejs/plugin-react` 6, ESLint 10, `eslint-plugin-react-hooks` 7, `eslint-plugin-react-refresh` 0.5, `globals` 17, Ant Design 6 and `@ant-design/icons` 6, TypeScript 6 and typescript-eslint 8.76. TypeScript stays on 6 because typescript-eslint does not support 7 yet.

- The pages use the Ant Design 6 props: `Space` takes `orientation` and `Alert` takes `title`, so the browser console shows no deprecation warnings. The `create-page` skill says so too.
- `eslint.config.js` uses ESLint's `defineConfig` (typescript-eslint's `config()` is deprecated) and turns off the fast-refresh rule in `$hooks/`, as it already did in `utils/`.
- `react-hooks` 7 brings the React Compiler rules (`set-state-in-effect`, `refs`, `purity`, …) into the recommended set; the scaffolded code passes them.
- `tsconfig.json` drops `baseUrl`, which TypeScript 6 deprecates: the `@/*` path alias works without it.
