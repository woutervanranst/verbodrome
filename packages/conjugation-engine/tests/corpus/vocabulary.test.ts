/**
 * `tests/corpus/vocabulary.json` is the engine's vocabulary published as data for programs that do not import the
 * engine. It must equal what the engine declares: regenerate it with
 * `npx vitest run tests/corpus/vocabulary.test.ts -u` after a catalogue, subject or option change, and read the diff.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getCatalogue, getSubjects, languages, parseConjugationOptions } from '../../src/index.js';
import { engineVocabulary, serializeVocabulary } from './vocabulary.ts';
import type { Vocabulary } from './vocabulary.ts';

const vocabulary = engineVocabulary();

describe('the published engine vocabulary', () => {
  it('matches the checked-in file', async () => {
    await expect(serializeVocabulary(vocabulary)).toMatchFileSnapshot('./vocabulary.json');
  });

  it('parses back to the same vocabulary', () => {
    const file = JSON.parse(readFileSync(new URL('./vocabulary.json', import.meta.url), 'utf8')) as Vocabulary;
    expect(file).toEqual(JSON.parse(JSON.stringify(vocabulary)));
    expect(Object.keys(file.languages)).toEqual([...languages]);
  });

  it('lists every catalogue entry and subject slot of every language once, in engine order', () => {
    for (const language of languages) {
      const data = vocabulary.languages[language];
      expect(data.catalogue.map(entry => `${entry.mood}.${entry.tense}`), language)
        .toEqual(getCatalogue(language).map(entry => `${entry.mood}.${entry.tense}`));
      expect(new Set(data.catalogue.map(entry => `${entry.mood}.${entry.tense}`)).size).toBe(data.catalogue.length);
      expect(data.subjects.map(slot => [slot.id, slot.person, slot.number]), language)
        .toEqual(getSubjects(language).map(slot => [slot.id, slot.person, slot.number]));
      for (const entry of data.catalogue) {
        for (const slot of entry.slots ?? []) expect(data.subjects.map(subject => subject.id), `${language} ${entry.mood}.${entry.tense}`).toContain(slot);
        for (const voice of entry.voices ?? []) expect(data.voices).toContain(voice);
      }
    }
  });

  it('names only genders, numbers and cases the engine accepts in a query', () => {
    for (const language of languages) {
      const data = vocabulary.languages[language];
      for (const gender of data.genders) expect(() => parseConjugationOptions({ language, infinitive: 'x', gender } as never), `${language} ${gender}`).not.toThrow();
      if (data.agreement === null) continue;
      for (const gender of data.agreement.genders) {
        for (const number of data.agreement.numbers) {
          const agreement = data.agreement.cases.length ? { gender, number, case: data.agreement.cases[0] } : { gender, number };
          expect(() => parseConjugationOptions({ language, infinitive: 'x', agreement } as never), `${language} ${gender} ${number}`).not.toThrow();
        }
      }
      for (const grammaticalCase of data.agreement.cases) {
        expect(() => parseConjugationOptions({ language, infinitive: 'x', agreement: { case: grammaticalCase } } as never)).not.toThrow();
      }
    }
  });

  it('describes the languages the reference data uses: Latin voices and cases, French and Latin agreement', () => {
    expect(vocabulary.languages.la.voices).toEqual(['active', 'passive']);
    expect(vocabulary.languages.la.agreement?.cases).toContain('ablative');
    expect(vocabulary.languages.fr.agreement).toEqual({ genders: ['masculine', 'feminine'], numbers: ['singular', 'plural'], cases: [] });
    expect(vocabulary.languages.de.subjects.find(slot => slot.id === '2.formal')).toMatchObject({ person: 3, number: 'plural' });
    expect(vocabulary.languages.nl.agreement).toBeNull();
  });
});
