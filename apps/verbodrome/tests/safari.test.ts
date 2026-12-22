import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const ROOTS = ['src', 'schoolwijs', '../../packages/conjugation-engine/src'].map(root => join(import.meta.dirname, '..', root));

const sources = (root: string): string[] => readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter(file => /\.tsx?$/.test(file))
  .map(file => join(root, file));

// Safari before 16.4 (iOS 15 on older iPads) does not start a script with a lookbehind in it.
describe('a script that Safari 15.4 starts', () => {
  it('has no lookbehind in a regular expression', () => {
    const found = ROOTS.flatMap(sources).filter(file => /\(\?<[=!]/.test(readFileSync(file, 'utf8')));
    expect(found).toEqual([]);
  });

  it('writes media queries that Safari 15.4 reads', async () => {
    const built = await build({ configFile: 'vite.config.ts', logLevel: 'silent', build: { write: false } });
    const css = [built].flat()
      .flatMap(result => 'output' in result ? result.output : [])
      .flatMap(file => file.type === 'asset' && file.fileName.endsWith('.css') ? [String(file.source)] : [])
      .join('');
    expect(css.match(/@media[^{]*[<>][^{]*/g)).toBeNull();
    expect(css).toContain('max-width:560px');
  }, 120_000);
});
