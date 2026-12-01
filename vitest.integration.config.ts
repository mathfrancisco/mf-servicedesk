import { defineConfig } from 'vitest/config';

// Integration tests against a real, disposable MySQL (TEST_DATABASE_URL, guarded). Files share one database,
// so they run one at a time. Missing TEST_DATABASE_URL fails the run; tests are never skipped silently.
export default defineConfig({
  test: {
    include: ['apps/api/tests/integration/**/*.int.test.ts'],
    environment: 'node',
    globalSetup: ['apps/api/tests/integration/support/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Non-UTC process timezone on purpose: dates must still round-trip as UTC.
    env: { TZ: 'America/Sao_Paulo' },
    coverage: {
      provider: 'v8',
      include: ['apps/api/src/**/*.ts'],
      reportOnFailure: true,
      reporter: ['text-summary', 'text', 'json-summary'],
      reportsDirectory: 'coverage/integration',
    },
  },
});
