---
'@cubocicloide/stack-react-native-firebase': minor
---

Generated projects move to the Firebase JS SDK 13 (`^13.5.1`) and `@firebase/rules-unit-testing` 6 (`^6.0.0`), which declares `firebase ^13` as its peer. Firebase 13 brings `@grpc/grpc-js` 1.14, which drops the HIGH (GHSA-m9gg-hp2v-232j) and LOW (GHSA-f596-whhp-79r4) advisories that `pnpm audit` reported through Firebase 12 (#257).

The app code does not change. `src/types/firebase-auth.d.ts` still declares `getReactNativePersistence()`: Firebase 13 still leaves it out of the types TypeScript reads, although the React Native build that Metro loads has it. The file now uses the SDK's own `ReactNativeAsyncStorage` type and says why it exists.

**Firebase 13 needs Node.js 24.12 or later**: every `@firebase/*` package it brings, `@firebase/rules-unit-testing` 6 included, declares `node >=24.12.0`. Generated projects now declare `^24.12.0 || >=26.0.0`, and `dude doctor` checks it (#258).

In an existing project, move to Node.js 24.12+ first, then set `"firebase": "^13.5.1"` in `dependencies` and `"@firebase/rules-unit-testing": "^6.0.0"` in `devDependencies`, then run `pnpm install`. The new `src/types/firebase-auth.d.ts` can be copied as it is, but the old one keeps working.
