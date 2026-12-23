import type { Persistence, ReactNativeAsyncStorage } from 'firebase/auth'

// getReactNativePersistence() exists only in the React Native build of
// @firebase/auth, and Metro picks that build at runtime. TypeScript does not:
// @firebase/auth's package exports list `types` before the `react-native`
// condition, so the type checker reads the public types, which leave this
// function out (still so in Firebase 13). Remove this file once `tsc` passes
// without it.
declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: ReactNativeAsyncStorage): Persistence
}
