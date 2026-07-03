/** Jest config — API unit/contract tests (npm run test -w apps/api). */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/test"],
  // Resolve the shared workspace package to its TypeScript source so tests
  // never depend on a stale dist build.
  moduleNameMapper: {
    "^@wisense/shared$": "<rootDir>/../../packages/shared/src/index.ts",
  },
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: { module: "commonjs", esModuleInterop: true } }],
  },
  testTimeout: 15000,
};
