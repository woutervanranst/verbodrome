import { describe, expect, it } from 'vitest';
import * as lexicon from '../../src/languages/es/lexicon.js';
import { secondaryOnly, spanishCitations } from '../../src/languages/es/sources.js';
import { lexiconVerification } from '../../src/languages/es/verification.js';

/** Every lemma the lexicon names: entries, two-paradigm lemmas, the alternation and stress lists, listed derivatives. */
const lemmas = new Set([
  ...Object.keys(lexicon.entries), ...Object.keys(lexicon.twoParadigms), ...Object.keys(lexicon.alternations),
  ...lexicon.hiatusVerbs, ...lexicon.bothStressVerbs, ...Object.keys(lexicon.listedDerivatives),
]);

describe('Spanish lexicon verification record', () => {
  it('has exactly one line for every lemma of the lexicon', () => {
    expect([...lemmas].filter(lemma => !Object.hasOwn(lexiconVerification, lemma))).toEqual([]);
    expect(Object.keys(lexiconVerification).filter(lemma => !lemmas.has(lemma))).toEqual([]);
  });

  it('points every lemma at its DLE page and marks every DLE-attested lemma as read', () => {
    for (const [lemma, record] of Object.entries(lexiconVerification)) {
      expect(record.dle).toBe(`https://dle.rae.es/${encodeURIComponent(lemma)}`);
      // Every lemma was opened on dle.rae.es (29 Nov 2026); only antedecir has no entry in DLE 23.8.
      expect(record.raeRead, lemma).toBe(lemma !== 'antedecir');
      for (const page of record.secondary) expect(page.url).toMatch(/^https:\/\//u);
    }
    expect(lexiconVerification.raer!.secondary.map(page => page.url)).toEqual(['https://en.wiktionary.org/wiki/raer']);
    expect(lexiconVerification.tener!.secondary).toEqual([]);
  });

  it('has read every cited RAE work directly (no unverified tags or secondary-only rules)', () => {
    const citations = Object.values(spanishCitations).flatMap(cited => Array.isArray(cited) ? cited : [cited]);
    for (const citation of citations.filter(c => ['ngle', 'orto', 'dle', 'dpd', 'gtg'].includes(c.work))) {
      expect(citation.locator).not.toMatch(/unverified|not yet read/iu);
    }
    expect(secondaryOnly.size).toBe(0);
  });
});
