import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    // Each test file builds its own isolated app + temp storage directory.
    pool: 'forks',
  },
});
