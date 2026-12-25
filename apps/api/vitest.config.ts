import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts', 'src/demo/main.ts', 'src/db/migrate-cli.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      thresholds: {
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
        // Access and purge rules must be fully covered (DEVELOPMENT_PLAN §5).
        'src/crypto/**': { lines: 100, branches: 100, functions: 100, statements: 100 },
        'src/audit/**': { lines: 100, branches: 100, functions: 100, statements: 100 },
        'src/claims/**': { lines: 100, functions: 100 },
      },
    },
  },
});
