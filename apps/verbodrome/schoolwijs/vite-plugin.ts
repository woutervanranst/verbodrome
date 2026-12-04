import { runnerImport } from 'vite';
import type { Plugin } from 'vite';

const SDK = '<script src="/_sdk/v1.js"></script>';

/**
 * Turns the build into an app for Schoolwijs: the SDK, the manifest, and the script inside `index.html`, because a browser
 * refuses to load a module from disk.
 */
export function schoolwijs(): Plugin {
  return {
    name: 'schoolwijs',
    enforce: 'post',
    // After Vite's own step, which fills in the placeholders in the script.
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const page = bundle['index.html'];
        const script = Object.values(bundle).find(file => file.type === 'chunk' && file.isEntry);
        if (page?.type !== 'asset' || script?.type !== 'chunk') throw new Error('schoolwijs: no page or script to put together');
        if (script.code.includes('__VITE_')) throw new Error('schoolwijs: Vite did not finish the script');
        const code = script.code.replaceAll('</script', '<\\/script');
        const tag = new RegExp(`<script type="module"[^>]*${script.fileName.replaceAll('.', '\\.')}"></script>`);
        const html = String(page.source);
        if (!tag.test(html)) throw new Error('schoolwijs: the page does not load the script');
        page.source = html
          .replace(tag, () => `<script type="module">${code}</script>`)
          .replace('<link rel="stylesheet" crossorigin', '<link rel="stylesheet"')
          // Before every other script: the SDK brings localStorage to the sandbox.
          .replace('<script>', () => `${SDK}\n    <script>`);
        delete bundle[script.fileName];

        const manifest = await runnerImport<typeof import('./schoolwijs.json')>('./schoolwijs/schoolwijs.json.ts');
        this.emitFile({ type: 'asset', fileName: 'schoolwijs.json', source: manifest.module.default });
      },
    },
  };
}
