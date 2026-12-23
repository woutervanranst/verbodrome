import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { backgroundsOf, pickBackground } from '../src/config/backgrounds';
import { VARIANTS } from '../schoolwijs/variants';
import { LANGS } from '../src/config/languages';

const folder = new URL('../src/backgrounds/', import.meta.url);
const descriptions = JSON.parse(readFileSync(new URL('descriptions.json', folder), 'utf8')) as Record<string, string>;
const SETS = [...LANGS, 'fr-lager'] as const;
const files = SETS.flatMap(set => readdirSync(new URL(`${set}/`, folder)).map(name => `${set}/${name}`));

describe('background pictures', () => {
  it('describes every picture and has a picture for every description', () => {
    expect(files.every(file => file.endsWith(file.startsWith('fr-lager/') ? '.svg' : '.webp')), files.join(' ')).toBe(true);
    expect(Object.keys(descriptions).sort()).toEqual(files.map(file => file.replace(/\.(webp|svg)$/, '')).sort());
    for (const [id, text] of Object.entries(descriptions)) expect(text.length, id).toBeGreaterThan(20);
  });

  it('has at least one picture per set, each small enough to load fast', () => {
    for (const set of SETS) expect(backgroundsOf(set).length, set).toBeGreaterThan(0);
    for (const file of files) expect(statSync(new URL(file, folder)).size, file).toBeLessThan(600_000);
  });

  it('picks one of the set, and another one than last time', () => {
    for (const set of SETS) {
      const pictures = backgroundsOf(set);
      for (const last of pictures) {
        for (let roll = 0; roll < 1; roll += 0.13) {
          const picked = pickBackground(set, last.id, () => roll)!;
          expect(picked.id.startsWith(`${set}/`)).toBe(true);
          expect(picked.description).toBe(descriptions[picked.id]);
          if (pictures.length > 1) expect(picked.id).not.toBe(last.id);
        }
      }
      expect(pickBackground(set, null, () => 0)).toEqual(pictures[0]);
    }
  });

  it('shows the drawings in the variant for primary school only', () => {
    expect(VARIANTS.filter(variant => variant.backgrounds).map(variant => [variant.id, variant.backgrounds])).toEqual([['werkwoordstrainer-fr-lager', 'fr-lager']]);
    expect(backgroundsOf('fr-lager').map(picture => picture.drawn)).toEqual([true, true, true]);
    expect(backgroundsOf('fr').some(picture => picture.drawn)).toBe(false);
  });
});
