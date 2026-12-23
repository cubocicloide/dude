---
'@cubocicloide/stack-react-native-firebase': minor
---

Generated projects move to Expo SDK 58: React Native 0.88, React 19.3 and Expo Router 58, at the versions `expo@58.1.5` bundles. This drops the HIGH (GHSA-qr28-fpjm-wq7f) and moderate `decode-uri-component` advisories that `pnpm audit` reported through Expo Router 57 (#258).

The test toolchain moves with it: Jest 30 (with `@types/jest` 30), jest-expo 58 and `@testing-library/react-native` 14, which needs `test-renderer` as a new dev dependency. Node.js is now **24.12 or later** (or 26+): `engines.node` is `^24.12.0 || >=26.0.0`, the range that both the Firebase JS SDK 13 and React Native 0.88 accept, and `dude doctor` checks it. `@types/node` moves to 24.

Other changes in generated projects:

- `jest.config.cjs` keeps `tests/firestore.rules.test.mjs` out of Jest: Jest 30 also collects `.mjs` files, and the rules tests run with `node --test` against the emulator. `dude test` no longer passes its own `--testPathIgnorePatterns` (which named a `.ts` file that does not exist), so the config is the one place that decides.
- The component tests await `render()` and `fireEvent`, which are async in Testing Library 14.
- `@react-native/metro-config` is pinned to `0.88.2`, the version React Native 0.88 expects. Otherwise pnpm installs the newest one as a peer of `react-native-worklets`.
- `pnpm-workspace.yaml` denies the build script of `@parcel/watcher`, which comes with Jest 30. It only compiles from source on request, and the prebuilt binary is an optional dependency.

In an existing project:

1. Move to Node.js 24.12 or later, and check it with `dude doctor`.
2. Run `pnpm expo install --fix` to move the Expo packages, React and React Native to SDK 58. Then set `jest` `~30.5.2`, `@types/jest` `~30.0.0`, `@types/node` `^24.0.0`, `@testing-library/react-native` `^14.1.1`, and add `test-renderer` `^1.3.4` and `@react-native/metro-config` `0.88.2` to `devDependencies`. Set `engines.node` to `^24.12.0 || >=26.0.0`.
3. Add `'@parcel/watcher': false` under `allowBuilds` in `pnpm-workspace.yaml`. Add `testPathIgnorePatterns: ['/node_modules/', '<rootDir>/tests/firestore.rules.test.mjs']` to `jest.config.cjs`.
4. Await `render(...)`, `fireEvent.changeText(...)` and `fireEvent.press(...)` in your component tests (see Testing Library's migration guide to 14).
5. In CI, run the project on Node 24.
