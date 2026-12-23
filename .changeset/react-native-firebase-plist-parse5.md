---
'@cubocicloide/stack-react-native-firebase': patch
---

react-native-firebase: generated projects override `plist` (to ^5.0.1, GHSA-rwwr-mcmf-whxp) and `parse5` (to ^8.1.1, GHSA-wp8c-jm64-5g84), the two HIGH advisories in Expo's and Jest's tooling that no upgrade removes yet, and drop the `esbuild` entry from `allowBuilds`, which matched no dependency. ESLint stays on 9 and TypeScript on 6.0 while eslint-config-expo's plugins do not support the next majors.
