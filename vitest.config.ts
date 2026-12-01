import { defineConfig } from 'vitest/config';

// Unit tests only: in-memory fakes, no database needed. `npm test` and `npm run test:unit` use this file.
// Integration tests (real MySQL) use vitest.integration.config.ts. Coverage scope: every file under apps/api/src.
export default defineConfig({
  test: {
    include: ['apps/api/tests/*.test.ts', 'apps/api/tests/integration/guard.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['apps/api/src/**/*.ts'],
      reporter: ['text-summary', 'text', 'json-summary'],
      reportsDirectory: 'coverage/unit',
      // SPEC-10 RNF-003: 80% goal for business rules only (services + status transition rules). A goal, not evidence.
      thresholds: {
        'apps/api/src/modules/**/*.service.ts': { statements: 80, branches: 80, functions: 80, lines: 80 },
        'apps/api/src/modules/tickets/ticket.transitions.ts': { statements: 80, branches: 80, functions: 80, lines: 80 },
      },
    },
  },
});
