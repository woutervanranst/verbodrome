import { runnerImport } from 'vite';
import type { Plugin } from 'vite';

/** Adds `schoolwijs.json`, which makes the website an app for Schoolwijs too. */
export const schoolwijs = (): Plugin => ({
  name: 'schoolwijs',
  apply: 'build',
  async generateBundle() {
    const manifest = await runnerImport<typeof import('./schoolwijs.json')>('./schoolwijs/schoolwijs.json.ts');
    this.emitFile({ type: 'asset', fileName: 'schoolwijs.json', source: manifest.module.default });
  },
});
