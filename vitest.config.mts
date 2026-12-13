import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'server',
          environment: 'node',
          include: ['server/tests/**/*.test.js'],
          env: {
            NODE_ENV: 'test',
            DB_TEST_NAME: 'DATN_QLNS_TEST_UNIT_ISOLATED',
          },
        },
      },
      {
        plugins: [react()],
        resolve: {
          alias: {
            '@': path.resolve(__dirname, 'src'),
          },
        },
        test: {
          name: 'client',
          environment: 'jsdom',
          include: ['src/__tests__/**/*.test.{ts,tsx}'],
        },
      },
    ],
  },
});
