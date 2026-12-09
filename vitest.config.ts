import path from 'node:path';
import { defineConfig } from 'vitest/config';

const NODE_TEST_SHIM_PATH = path
  .resolve(import.meta.dirname, 'src/test/nodeTestVitestShim.ts')
  .replace(/\\/g, '/');

export default defineConfig({
  plugins: [
    {
      name: 'node-test-to-vitest-shim',
      enforce: 'pre',
      resolveId(id) {
        if (id === 'node:test') {
          return NODE_TEST_SHIM_PATH;
        }
        return null;
      },
      transform(code, id) {
        if (
          id.endsWith('.test.ts') ||
          id.endsWith('.test.tsx') ||
          id.endsWith('.spec.ts') ||
          id.endsWith('.spec.tsx')
        ) {
          if (code.includes("'node:test'") || code.includes('"node:test"')) {
            return {
              code: code.replace(
                /from\s+(['"])node:test\1/g,
                `from ${JSON.stringify(NODE_TEST_SHIM_PATH)}`
              ),
              map: null,
            };
          }
        }
        return null;
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: [
      'node_modules/**',
      'dist/**',
      'dev-dist/**',
      '.data/**',
      '.playwright-cli/**',
    ],
    testTimeout: 15_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.{ts,tsx}', 'scripts/**/*.mjs'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/test/**',
        'src/types/**',
        'src/assets/**',
      ],
    },
  },
});
