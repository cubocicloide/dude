# @cubocicloide/stack-react-native-firebase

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
