/**
 * The acceptance test: French to Dutch gives the tenses the trainer prompts in. The trainer asks ten French tenses in a
 * Dutch tense directly (`direct`), shows the four subjunctives as a Dutch `dat` clause in an indicative tense
 * (`subjunctive`) and composes the other eleven by hand from the tense given here. The tables were the trainer's own
 * until it switched to `equivalentTenses`; they stay here as what it relies on.
 */
import { describe, expect, it } from 'vitest';
import { getCatalogue } from '../../src/catalogue.js';
import type { NoteKey } from '../../src/equivalence/concepts.js';
import type { MatchType } from '../../src/equivalence/derive.js';
import { equivalentTenses } from '../../src/equivalence/index.js';
import type { TenseRef } from '../../src/equivalence/index.js';

const direct: readonly (readonly [french: string, dutch: string])[] = [
  ['indicative.present', 'indicative.present'],
  ['indicative.perfect', 'indicative.perfect'],
  ['indicative.imperfect', 'indicative.past'],
  ['indicative.pluperfect', 'indicative.pluperfect'],
  ['indicative.simple_past', 'indicative.past'],
  ['indicative.past_anterior', 'indicative.pluperfect'],
  ['indicative.future', 'indicative.future'],
  ['indicative.future_perfect', 'indicative.future_perfect'],
  ['conditional.present', 'conditional.present'],
  ['conditional.past', 'conditional.past'],
];
const subjunctive: readonly (readonly [french: string, dutch: string])[] = [
  ['subjunctive.present', 'indicative.present'],
  ['subjunctive.past', 'indicative.perfect'],
  ['subjunctive.imperfect', 'indicative.past'],
  ['subjunctive.pluperfect', 'indicative.pluperfect'],
];

/** The French tenses the app composes by hand, with the top Dutch tense, its score, match type and notes. */
const composed: readonly (readonly [french: string, dutch: string, score: number, match: MatchType, notes: readonly NoteKey[]])[] = [
  ['indicative.near_future', 'indicative.present', 1, 'override', ['eq.pair.fr-nl.near-future']],
  ['indicative.recent_past', 'indicative.perfect', 1, 'override', ['eq.pair.fr-nl.recent-past']],
  ['imperative.present', 'imperative.present', 1, 'override', ['eq.pair.fr-nl.hortative']],
  ['imperative.past', 'participle.past', 0.4, 'approximate', ['eq.nl.compound-imp-perfect']],
  ['infinitive.present', 'infinitive.present', 1, 'exact', []],
  ['infinitive.past', 'participle.past', 0.4, 'approximate', ['eq.nl.compound-inf-perfect']],
  ['participle.present', 'participle.present', 1, 'exact', []],
  ['participle.past', 'participle.past', 1, 'exact', []],
  ['participle.perfect', 'participle.past', 0.4, 'approximate', ['eq.nl.compound-part-perfect']],
  ['gerund.present', 'participle.present', 0.5, 'exact', ['eq.nl.gerund-as-participle']],
  ['gerund.past', 'participle.past', 0.4, 'approximate', ['eq.nl.compound-gerund-perfect']],
];

const directScores: Readonly<Record<string, number>> = {
  'indicative.present': 1, 'indicative.perfect': 0.8, 'indicative.imperfect': 1, 'indicative.pluperfect': 1,
  'indicative.simple_past': 0.7, 'indicative.past_anterior': 1, 'indicative.future': 1, 'indicative.future_perfect': 1,
  'conditional.present': 1, 'conditional.past': 1,
};

function ref(key: string): TenseRef<'fr'> {
  const [mood, tense] = key.split('.');
  return { mood, tense } as TenseRef<'fr'>;
}

const top = (french: string) => equivalentTenses('fr', 'nl', ref(french)).matches[0];
const keyOf = (tense: { readonly mood: string; readonly tense: string } | undefined) => tense && `${tense.mood}.${tense.tense}`;

describe('French to Dutch reproduces the trainer', () => {
  it('accounts for every French tense in exactly one table', () => {
    const tables = [...direct.map(([french]) => french), ...subjunctive.map(([french]) => french), ...composed.map(([french]) => french)];
    expect(tables).toHaveLength(25);
    expect([...tables].sort()).toEqual(getCatalogue('fr').map(entry => `${entry.mood}.${entry.tense}`).sort());
  });

  it.each(direct)('%s: the Dutch %s first, asked as it is', (french, dutch) => {
    const entry = top(french);
    expect(keyOf(entry?.tense)).toBe(dutch);
    expect(entry?.score).toBe(directScores[french]);
    if (french === 'indicative.past_anterior') {
      expect([entry?.match, entry?.relaxed]).toEqual(['approximate', ['aspect']]);
    } else {
      expect([entry?.match, entry?.relaxed]).toEqual(['exact', []]);
    }
  });

  it.each(subjunctive)('%s: the Dutch %s first, shown as a dat clause', (french, dutch) => {
    const entry = top(french);
    expect(keyOf(entry?.tense)).toBe(dutch);
    expect([entry?.score, entry?.match, entry?.relaxed]).toEqual([1, 'approximate', ['mood']]);
    expect(entry?.notes).toContain('eq.note.no-subjunctive');
  });

  it.each(composed)('%s: the Dutch %s first, as the app composes it', (french, dutch, score, match, notes) => {
    const entry = top(french);
    expect([keyOf(entry?.tense), entry?.score, entry?.match, entry?.notes]).toEqual([dutch, score, match, notes]);
  });

  it('keeps the Dutch future second for the near future, after the gaan override', () => {
    const second = equivalentTenses('fr', 'nl', { mood: 'indicative', tense: 'near_future' }).matches[1];
    expect([keyOf(second?.tense), second?.score, second?.match]).toEqual(['indicative.future', 0.6, 'exact']);
  });
});
