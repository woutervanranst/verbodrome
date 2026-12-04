import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { schoolwijs } from './schoolwijs/vite-plugin.ts';

// Relative base: the same build works at a domain root and under a GitHub Pages sub-path.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'schoolwijs' ? [schoolwijs()] : [])],
  ...(mode === 'schoolwijs' && {
    publicDir: 'schoolwijs/public',
    build: {
      outDir: 'dist-schoolwijs/app',
      // Next to index.html, where the script inside it looks for the pictures.
      assetsDir: '',
      modulePreload: false,
      chunkSizeWarningLimit: 2000,
      rolldownOptions: { output: { codeSplitting: false } },
    },
  }),
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'], testTimeout: 30_000 },
}));
