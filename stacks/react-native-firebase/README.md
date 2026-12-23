# @cubocicloide/stack-react-native-firebase

React Native (Expo SDK 58) + Firebase stack plugin for the [dude](../../README.md) CLI.

Firebase is used through the **Firebase JS SDK** (`firebase`), which runs in
Expo Go and on the web. Despite the stack's name, it does not use the native
`@react-native-firebase/*` modules.

It scaffolds a universal Android, iOS, and web application with Expo Router,
email/password Firebase Authentication, per-user Firestore notes, local Auth and
Firestore emulators, EAS build profiles, tests, docs, structural lint rules, and a
security scan (`dude security scan`: semgrep and trivy, in Docker).

```bash
dude init my-app --stack react-native-firebase
cd my-app
pnpm install
dude firebase emulators
# in a second terminal
dude dev --go
```

Generated applications require Node.js 24.12+ (or 26+), which the Firebase JS SDK 13
and React Native 0.88 both accept. The stack plugin itself
remains compatible with the dude monorepo's Node.js 20.19 baseline.
