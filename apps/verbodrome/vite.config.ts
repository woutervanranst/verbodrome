import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { schoolwijs } from './schoolwijs/vite-plugin.ts';

// Relative base: the same build works at a domain root, under a GitHub Pages sub-path and inside Schoolwijs.
export default defineConfig({
  base: './',
  publicDir: 'schoolwijs/public',
  plugins: [react(), schoolwijs()],
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'], testTimeout: 30_000 },
});
