import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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
});
