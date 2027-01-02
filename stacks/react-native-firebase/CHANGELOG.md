# @cubocicloide/stack-react-native-firebase

## 0.5.0

### Minor Changes

- c77245b: The scaffolded `.claude/settings.json` approves in advance only what the daily loop needs:
  editing the project, the checks, local branches and commits, reading issues and pull
  requests. Pushing, creating issues and pull requests, deleting, `docker`, interpreters and
  package installs now ask first, and `.env` files and keys are refused. Before, `git *`,
  `docker *`, `node *` and the like were allowed, which allowed anything. Skills no longer
  carry permissions of their own (`allowed-tools`).

  `dude upgrade` does not change files of an existing project: to take this up, copy
  `.claude/settings.json` from a new scaffold of the same stack and remove the
  `allowed-tools` line from the skills in `.claude/skills/`. Allow more for yourself in
  `.claude/settings.local.json`; "What Claude may run without asking", in the docs, says how.

## 0.4.0

### Minor Changes

- df33528: The scaffolded skills and agents about issues, pull requests and security work on the
  host and tracker the project has: GitHub, GitLab or Bitbucket, with the issues there or
  in Jira, and on the repository's default branch instead of `develop`. What differs in a
  project is written in one place, "Issues and pull requests" in its `CLAUDE.md`.
  `create-jira-issue` is now `create-issue`.

  `security-scan` reads the new findings from `findings.new.json`, and updates the baseline
  on the branch of the fixes, once they are gone from the scan, with the reason for each
  accepted finding in its `notes`; before, findings being fixed were accepted too.
  `verify-security-fixes` also runs on the branch of a fix, and no longer pushes to the base
  branch.

## 0.3.0

### Minor Changes

- 2e6144a: Generated projects move to Expo SDK 58: React Native 0.88, React 19.3 and Expo Router 58, at the versions `expo@58.1.5` bundles. This drops the HIGH (GHSA-qr28-fpjm-wq7f) and moderate `decode-uri-component` advisories that `pnpm audit` reported through Expo Router 57 (#258).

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

- 79e1dee: Generated projects move to the Firebase JS SDK 13 (`^13.5.1`) and `@firebase/rules-unit-testing` 6 (`^6.0.0`), which declares `firebase ^13` as its peer. Firebase 13 brings `@grpc/grpc-js` 1.14, which drops the HIGH (GHSA-m9gg-hp2v-232j) and LOW (GHSA-f596-whhp-79r4) advisories that `pnpm audit` reported through Firebase 12 (#257).

  The app code does not change. `src/types/firebase-auth.d.ts` still declares `getReactNativePersistence()`: Firebase 13 still leaves it out of the types TypeScript reads, although the React Native build that Metro loads has it. The file now uses the SDK's own `ReactNativeAsyncStorage` type and says why it exists.

  **Firebase 13 needs Node.js 24.12 or later**: every `@firebase/*` package it brings, `@firebase/rules-unit-testing` 6 included, declares `node >=24.12.0`. Generated projects now declare `^24.12.0 || >=26.0.0`, and `dude doctor` checks it (#258).

  In an existing project, move to Node.js 24.12+ first, then set `"firebase": "^13.5.1"` in `dependencies` and `"@firebase/rules-unit-testing": "^6.0.0"` in `devDependencies`, then run `pnpm install`. The new `src/types/firebase-auth.d.ts` can be copied as it is, but the old one keeps working.

- 695f880: Generated projects move to firebase-tools 16 (`^16.0.1`), which depends on `tar` 8 and so drops the 21 HIGH `tar` advisories that `pnpm audit` reported through firebase-tools 15 (#256).

  firebase-tools 16 refuses to start the emulators on Java older than 25, so the Firebase emulators, and with them `dude firebase emulators` and the rules tests of `dude test`, now need **Java 25 or later**. `dude doctor` checks for Java 25 instead of 21, and the README and the message after `dude init` say so.

  In an existing project:

  1. Install a JDK 25 or later (for example Temurin 25) and check it with `dude doctor`.
  2. Set `"firebase-tools": "^16.0.1"` in `package.json` and run `pnpm install`.
  3. In CI, give Java 25 to the job that runs `dude doctor` or the emulators (`actions/setup-java` with `java-version: 25`).

- a6e548d: Generated projects get a `dude security` command group, as react-django, react-fastapi and fastmcp have: `dude security scan`, `accept` and `verify`, with a baseline in `security/baseline.json` and an ignore file for findings accepted by design in `security/.trivyignore.yaml` (#259).

  The scan runs two scanners in Docker:

  - **semgrep** over `app/` and `src/`, with the `p/security-audit`, `p/typescript`, `p/javascript` and `p/react` rulesets;
  - **trivy-fs** over the project: the dependencies in `pnpm-lock.yaml`, misconfigurations and secrets. It includes devDependencies (`--include-dev-deps`), which trivy leaves out of a pnpm lockfile by default: in this project they are the toolchain that builds, tests and deploys the app, and what `pnpm audit` reports on.

  There is no bandit (the project has no Python) and no trivy-image (it builds no container image). Reports land in `private/sast-reports/<run>/` (`summary.md`, `findings.json`). The exit codes are those of the other stacks: 0, 1 on a new finding at or above `--fail-on` (HIGH by default), 2 when a scanner left no report.

  The agent surface that comes with a security command group ships too: the `security-fixer` agent, the `security-scan`, `verify-security-fixes` and `create-jira-issue` skills, and `Bash(docker *)` in `.claude/settings.json`. CLAUDE.md, the README and the "Working with dude" docs page describe the scan.

  In an existing project, upgrade the stack (`dude upgrade --stack`, then `pnpm install`), then copy `security/` and the four `.claude/` files above from a fresh scaffold. Run `dude security scan`, triage what it reports, and record what you accept with `dude security accept`.

### Patch Changes

- 6e0366b: react-native-firebase: generated projects override `plist` (to ^5.0.1, GHSA-rwwr-mcmf-whxp) and `parse5` (to ^8.1.1, GHSA-wp8c-jm64-5g84), the two HIGH advisories in Expo's and Jest's tooling that no upgrade removes yet, and drop the `esbuild` entry from `allowBuilds`, which matched no dependency. ESLint stays on 9 and TypeScript on 6.0 while eslint-config-expo's plugins do not support the next majors.
- Updated dependencies [6218008]
- Updated dependencies [d9d4722]
  - @cubocicloide/dude@0.21.0

## 0.2.3

### Patch Changes

- Updated dependencies [147b5bf]
  - @cubocicloide/dude@0.20.0

## 0.2.2

### Patch Changes

- Updated dependencies [e4a878c]
  - @cubocicloide/dude@0.19.0

## 0.2.1

### Patch Changes

- Updated dependencies [07b13c2]
  - @cubocicloide/dude@0.18.3

## 0.2.0

### Minor Changes

- 11b2e1d: Add the `react-native-firebase` stack: a universal React Native app (Expo SDK
  57, Expo Router) for Android, iOS and web, with Firebase Authentication and
  Firestore through the Firebase JS SDK, local emulators, EAS profiles, tests,
  documentation, structural lint rules, and agent guidance. The CLI registry gains
  the `react-native-firebase` name, so `dude init --stack react-native-firebase`
  resolves it.

### Patch Changes

- c664cd2: Fix `pnpm install` failing in CI on newer pnpm (`ERR_PNPM_IGNORED_BUILDS` for
  `re2`) in generated projects. `re2` is an optional native dependency of
  firebase-tools' Hosting emulator that the stack does not use, so the generated
  `pnpm-workspace.yaml` now explicitly skips its build.
- Updated dependencies [11b2e1d]
  - @cubocicloide/dude@0.18.2
