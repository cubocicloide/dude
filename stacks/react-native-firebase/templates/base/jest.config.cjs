module.exports = {
  preset: 'jest-expo',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // Jest 30 also collects .mjs files. The Firestore rules tests run with
  // `node --test` against the emulator (`pnpm test:rules`), not under Jest.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/tests/firestore.rules.test.mjs'],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts'],
}
