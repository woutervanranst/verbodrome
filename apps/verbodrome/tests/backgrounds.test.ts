import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { backgroundsOf, pickBackground } from '../src/config/backgrounds';
import { LANGS } from '../src/config/languages';

const folder = new URL('../src/backgrounds/', import.meta.url);
const descriptions = JSON.parse(readFileSync(new URL('descriptions.json', folder), 'utf8')) as Record<string, string>;
const files = LANGS.flatMap(language => readdirSync(new URL(`${language}/`, folder)).map(name => `${language}/${name}`));

describe('background pictures', () => {
  it('describes every picture and has a picture for every description', () => {
    expect(files.every(file => file.endsWith('.webp')), files.join(' ')).toBe(true);
    expect(Object.keys(descriptions).sort()).toEqual(files.map(file => file.replace(/\.webp$/, '')).sort());
    for (const [id, text] of Object.entries(descriptions)) expect(text.length, id).toBeGreaterThan(20);
  });

  it('has at least one picture per language, each small enough to load fast', () => {
    for (const language of LANGS) expect(backgroundsOf(language).length, language).toBeGreaterThan(0);
    for (const file of files) expect(statSync(new URL(file, folder)).size, file).toBeLessThan(600_000);
  });

  it('picks one of the language, and another one than last time', () => {
    for (const language of LANGS) {
      const pictures = backgroundsOf(language);
      for (const last of pictures) {
        for (let roll = 0; roll < 1; roll += 0.13) {
          const picked = pickBackground(language, last.id, () => roll)!;
          expect(picked.id.startsWith(`${language}/`)).toBe(true);
          expect(picked.description).toBe(descriptions[picked.id]);
          if (pictures.length > 1) expect(picked.id).not.toBe(last.id);
        }
      }
      expect(pickBackground(language, null, () => 0)).toEqual(pictures[0]);
    }
  });
});
