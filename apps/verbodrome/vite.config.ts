import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { schoolwijs } from './schoolwijs/vite-plugin.ts';

// Relative base: the same build works at a domain root, under a GitHub Pages sub-path and inside Schoolwijs.
export default defineConfig({
  base: './',
  publicDir: 'schoolwijs/public',
  plugins: [react(), schoolwijs()],
  // Vite's default target rewrites `max-width` to `width<=`, which Safari before 16.4 does not read.
  build: { target: ['safari15.4', 'chrome111', 'edge111', 'firefox114'] },
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'], testTimeout: 30_000 },
});
