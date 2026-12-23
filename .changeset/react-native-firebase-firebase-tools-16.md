---
'@cubocicloide/stack-react-native-firebase': minor
---

Generated projects move to firebase-tools 16 (`^16.0.1`), which depends on `tar` 8 and so drops the 21 HIGH `tar` advisories that `pnpm audit` reported through firebase-tools 15 (#256).

firebase-tools 16 refuses to start the emulators on Java older than 25, so the Firebase emulators, and with them `dude firebase emulators` and the rules tests of `dude test`, now need **Java 25 or later**. `dude doctor` checks for Java 25 instead of 21, and the README and the message after `dude init` say so.

In an existing project:

1. Install a JDK 25 or later (for example Temurin 25) and check it with `dude doctor`.
2. Set `"firebase-tools": "^16.0.1"` in `package.json` and run `pnpm install`.
3. In CI, give Java 25 to the job that runs `dude doctor` or the emulators (`actions/setup-java` with `java-version: 25`).
