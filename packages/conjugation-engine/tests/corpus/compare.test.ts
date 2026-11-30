/** How a reference cell is compared with the engine (`compare.ts`), on synthetic forms and a few real queries. */
import { describe, expect, it } from 'vitest';
import { resolvedTargetKey } from '../../src/catalogue.js';
import type { ConjugatedForm, ConjugationResult, FormVariant, ResolvedTarget } from '../../src/types.js';
import type { Cell, Dataset, Table } from './artifact.ts';
import {
  candidates, cellLabel, cellSatisfied, declaredUnavailable, expectedTexts, hasVariantTag, runQueries, untaggedExtras, wantedTarget,
} from './compare.ts';

const variant: FormVariant = { orthography: 'both', auxiliary: null, pattern: null, usage: 'standard', condition: null };
const target: ResolvedTarget = { mood: 'indicative', tense: 'present', person: 1, number: 'singular', gender: null, agreement: null };
const form = (text: string, tags: Partial<FormVariant> = {}, change: Partial<ResolvedTarget> = {}): ConjugatedForm => ({
  target: { ...target, ...change }, parts: [], variant: { ...variant, ...tags }, ruleIds: [], text, preferred: true,
  labels: { mood: 'indicative', tense: 'present' }, steps: [],
});
const result = (forms: readonly ConjugatedForm[], unavailable: readonly ResolvedTarget[] = []): ConjugationResult => ({
  language: 'fr', verbId: 'x', query: { language: 'fr', infinitive: 'x' }, status: 'available', forms,
  unavailableTargets: unavailable.map(item => ({ target: item, reason: 'defective', explanation: '', source: '', step: { rule: 'x', params: {} } as never })),
  analysis: {} as never,
});
const cell: Cell = { mood: 'indicative', tense: 'present', person: 1, number: 'singular', forms: ['x'] };
const subjects: Pick<Dataset, 'slots' | 'render'> = { slots: 'subject', render: 'full' };
const personNumber: Pick<Dataset, 'slots' | 'render'> = { slots: 'person-number', render: 'full' };

describe('the candidates of a cell', () => {
  it('come from the cell\'s own query only (default when it names none), and from none for query null', () => {
    const results = new Map([['default', result([form('x')])], ['other', result([form('y')])]]);
    expect(candidates(subjects, 'fr', cell, results).map(found => found.text)).toEqual(['x']);
    expect(candidates(subjects, 'fr', { ...cell, query: 'other' }, results).map(found => found.text)).toEqual(['y']);
    expect(candidates(subjects, 'fr', { mood: 'indicative', tense: 'present', person: 1, number: 'singular', query: null, absent: true }, results)).toEqual([]);
    expect(() => candidates(subjects, 'fr', { ...cell, query: 'missing' }, results)).toThrow(/no query missing/u);
  });

  it('keep the forms of the cell\'s target: mood, tense, person, number, voice and subject', () => {
    const forms = [form('x'), form('t', {}, { tense: 'past' }), form('p', {}, { person: 2 }), form('v', {}, { voice: 'passive' })];
    expect(candidates(subjects, 'fr', cell, new Map([['default', result(forms)]])).map(found => found.text)).toEqual(['x']);
    const passive: Cell = { ...cell, voice: 'passive' };
    expect(candidates(subjects, 'la', passive, new Map([['default', result(forms)]])).map(found => found.text)).toEqual(['v']);
  });

  it('let a cell without a subject answer any slot only in a person-number dataset', () => {
    const slotted = form('x', {}, { subject: '1sg' });
    const results = new Map([['default', result([slotted])]]);
    expect(candidates(personNumber, 'fr', cell, results)).toEqual([slotted]);
    expect(candidates(subjects, 'fr', cell, results)).toEqual([]);
    // A cell that names its slot answers only that slot, in either kind of dataset.
    expect(candidates(personNumber, 'fr', { ...cell, subject: '1sg' }, results)).toEqual([slotted]);
    expect(candidates(personNumber, 'fr', { ...cell, subject: '3sg' }, results)).toEqual([]);
  });

  it('match an agreement field by field, and take every agreement when the cell has none', () => {
    const participle = { mood: 'participle', tense: 'past', person: null, number: null } as const;
    const forms = [
      form('absous', {}, { ...participle, agreement: { gender: 'masculine', number: 'singular' } }),
      form('absoutes', {}, { ...participle, agreement: { gender: 'feminine', number: 'plural' } }),
      form('amātō', {}, { ...participle, agreement: { gender: 'masculine', number: 'singular', case: 'dative' } }),
    ];
    const results = new Map([['default', result(forms)]]);
    const base: Cell = { mood: 'participle', tense: 'past', forms: ['x'] };
    expect(candidates(subjects, 'fr', { ...base, agreement: { gender: 'feminine', number: 'plural' } }, results).map(found => found.text)).toEqual(['absoutes']);
    expect(candidates(subjects, 'la', { ...base, agreement: { gender: 'masculine', number: 'singular', case: 'dative' } }, results).map(found => found.text)).toEqual(['amātō']);
    expect(candidates(subjects, 'fr', { ...base, agreement: { gender: 'masculine', number: 'singular' } }, results).map(found => found.text)).toEqual(['absous']);
    expect(candidates(subjects, 'fr', base, results)).toHaveLength(3);
  });

  it('apply only: a pattern part, a condition, its absence, a subject text', () => {
    const forms = [
      form('amara', { pattern: 'ra' }), form('amase', { pattern: 'se' }), form('both', { pattern: 'ra.irregular' }),
      form('pleut'), form('pleuvent', { condition: 'figurative' }),
    ];
    const results = new Map([['default', result(forms)]]);
    const texts = (only: Cell['only']) => candidates(subjects, 'es', { ...cell, ...only ? { only } : {} }, results).map(found => found.text);
    expect(texts({ pattern: 'ra' })).toEqual(['amara', 'both']);
    expect(texts({ pattern: 'irregular' })).toEqual(['both']);
    expect(texts({ condition: 'figurative' })).toEqual(['pleuvent']);
    expect(texts({ notCondition: 'figurative' })).toEqual(['amara', 'amase', 'both', 'pleut']);
    expect(texts({ pattern: 'ra', notCondition: 'x' })).toEqual(['amara', 'both']);
    const het = { ...form('het regent'), parts: [{ role: 'subject', text: 'het' }] } as unknown as ConjugatedForm;
    const hij = { ...form('hij regent'), parts: [{ role: 'subject', text: 'hij' }] } as unknown as ConjugatedForm;
    expect(candidates(personNumber, 'nl', { ...cell, only: { subjectText: 'het' } }, new Map([['default', result([het, hij])]]))).toEqual([het]);
  });

  it('read an engine form with a region as `text (REGION)` in a cell compared by region', () => {
    const forms = [form('got'), form('gotten', { region: 'US' })];
    const results = new Map([['default', result(forms)]]);
    expect(candidates(subjects, 'en', { ...cell, byRegion: true }, results).map(found => found.text)).toEqual(['got', 'gotten (US)']);
    expect(candidates(subjects, 'en', cell, results).map(found => found.text)).toEqual(['got', 'gotten']);
  });

  it('render bare forms in a bare dataset, on a real query', () => {
    const table: Table = { id: 'es/hablar', infinitive: 'hablar', queries: { default: { infinitive: 'hablar' } }, cells: [cell] };
    const results = runQueries('es', table);
    const first: Cell = { mood: 'indicative', tense: 'present', person: 1, number: 'singular', subject: '1sg', forms: ['hablo'] };
    expect(candidates(subjects, 'es', first, results).map(found => found.text)).toEqual(['yo hablo']);
    expect(candidates({ slots: 'subject', render: 'bare' }, 'es', first, results).map(found => found.text)).toEqual(['hablo']);
  });
});

describe('the queries of a table', () => {
  it('run once per label with the table\'s language, through the option parser', () => {
    const table: Table = {
      id: 'de/sein', infinitive: 'sein', cells: [cell],
      queries: { default: { infinitive: 'sein' }, formal: { infinitive: 'sein', mood: 'imperative', subject: '2.formal' } },
    };
    const results = runQueries('de', table);
    expect([...results.keys()]).toEqual(['default', 'formal']);
    expect(results.get('formal')?.forms.every(found => found.target.subject === '2.formal')).toBe(true);
    expect(() => runQueries('de', { ...table, queries: { default: { infinitive: 'sein', mood: 'nonsense' } } })).toThrow();
  });
});

describe('what a cell expects and declares', () => {
  it('reads expected texts, region forms with their suffix', () => {
    expect(expectedTexts({ ...cell, forms: ['I got', { text: 'I have gotten', region: 'US' }] })).toEqual(['I got', 'I have gotten (US)']);
    expect(expectedTexts({ mood: 'indicative', tense: 'present', absent: true })).toEqual([]);
  });

  it('builds the wanted target from the cell', () => {
    expect(wantedTarget({ mood: 'participle', tense: 'past', agreement: { gender: 'feminine', number: 'plural' }, forms: ['x'] }))
      .toEqual({ mood: 'participle', tense: 'past', person: null, number: null, gender: null, agreement: { gender: 'feminine', number: 'plural' } });
    expect(wantedTarget({ ...cell, voice: 'active', subject: '1sg.m' }))
      .toEqual({ ...target, voice: 'active', subject: '1sg.m' });
  });

  it('finds an unavailable target the cell\'s query declares', () => {
    const absent: Cell = { mood: 'indicative', tense: 'present', person: 1, number: 'singular', subject: '1sg', absent: true };
    const declared = new Map([['default', result([], [{ ...target, subject: '1sg' }])]]);
    expect(declaredUnavailable(subjects, absent, declared)).toBe(true);
    expect(declaredUnavailable(subjects, { ...absent, subject: '2sg', person: 2 }, declared)).toBe(false);
    expect(declaredUnavailable(subjects, { ...absent, query: null }, declared)).toBe(false);
  });

  it('labels a cell by dataset, table and target', () => {
    const dataset = { id: 'reference' } as Dataset;
    const table = { id: 'de/sein' } as Table;
    expect(cellLabel(dataset, table, { ...cell, subject: '1sg' })).toBe('reference de/sein indicative.present 1sg');
    expect(cellLabel(dataset, table, { mood: 'participle', tense: 'past', agreement: { gender: 'feminine', number: 'plural' }, forms: ['x'] }))
      .toBe('reference de/sein participle.past feminine.plural');
    expect(cellLabel(dataset, table, { ...cell, voice: 'passive', query: 'formal', only: { pattern: 'ra' } }))
      .toBe('reference de/sein indicative.present.passive 1.singular formal {"pattern":"ra"}');
  });
});

describe('the verdict on a cell', () => {
  it('recognises non-default variant tags', () => {
    expect(hasVariantTag(variant)).toBe(false);
    expect(hasVariantTag({ ...variant, pattern: 'strong' })).toBe(true);
    expect(hasVariantTag({ ...variant, region: 'GB' })).toBe(true);
    expect(hasVariantTag({ ...variant, region: null })).toBe(false);
    expect(hasVariantTag({ ...variant, usage: 'literary' })).toBe(true);
    expect(hasVariantTag({ ...variant, usage: 'dated' })).toBe(true);
    expect(hasVariantTag({ ...variant, orthography: 'rectified' })).toBe(true);
    expect(hasVariantTag({ ...variant, orthography: 'traditional' })).toBe(true);
    // An auxiliary or a condition alone is not a variant tag of the guard.
    expect(hasVariantTag({ ...variant, auxiliary: 'have', condition: 'figurative' })).toBe(false);
  });

  it('is satisfied by a cell whose every expected form is a candidate, and reports what is missing', () => {
    expect(cellSatisfied([form('x'), form('y')], ['x', 'y'], false)).toEqual({ satisfied: true, missing: [], unexpected: [] });
    expect(cellSatisfied([form('x'), form('z')], ['x'], false).satisfied).toBe(true);
    expect(cellSatisfied([form('x')], ['x', 'y'], false)).toEqual({ satisfied: false, missing: ['y'], unexpected: [] });
    expect(cellSatisfied([], ['x', 'y'], false)).toMatchObject({ satisfied: false, missing: ['x', 'y'] });
  });

  it('is satisfied by an absent cell only when there is no candidate', () => {
    expect(cellSatisfied([], [], true)).toEqual({ satisfied: true, missing: [], unexpected: [] });
    expect(cellSatisfied([form('x')], [], true)).toEqual({ satisfied: false, missing: [], unexpected: ['x'] });
  });

  describe('the extra-forms guard', () => {
    const inTarget = (text: string, change: Partial<ResolvedTarget>, tags: Partial<FormVariant> = {}): ConjugatedForm => form(text, tags, change);
    const male = { gender: 'masculine', number: 'singular' } as const;
    const female = { gender: 'feminine', number: 'singular' } as const;

    it('fails an untagged second spelling in the resolved target of an expected form', () => {
      expect(untaggedExtras([form('x'), form('y')], ['x'], resolvedTargetKey).map(extra => extra.text)).toEqual(['y']);
    });

    it('accepts a tagged second spelling, and a form that is expected', () => {
      const forms = [form('x'), form('z', { pattern: 'variant' }), form('w', { region: 'US' }), form('v', { usage: 'dated' })];
      expect(untaggedExtras(forms, ['x'], resolvedTargetKey)).toEqual([]);
      expect(untaggedExtras([form('x'), form('y')], ['x', 'y'], resolvedTargetKey)).toEqual([]);
      expect(untaggedExtras([form('x'), form('y', { region: 'GB' })], ['x', 'y'], resolvedTargetKey)).toEqual([]);
    });

    it('ignores forms that differ only in agreement gender or in subject gender', () => {
      const agreeing = [inTarget('sono andato', { agreement: male }), inTarget('sono andata', { agreement: female })];
      expect(untaggedExtras(agreeing, ['sono andato'], resolvedTargetKey)).toEqual([]);
      const gendered = [inTarget('sono andato', { gender: 'masculine' }), inTarget('sono andata', { gender: 'feminine' })];
      expect(untaggedExtras(gendered, ['sono andato'], resolvedTargetKey)).toEqual([]);
    });

    it('still fails an untagged extra inside the expected form\'s own gendered target', () => {
      const forms = [inTarget('sono andato', { agreement: male }), inTarget('son andato', { agreement: male }), inTarget('sono andata', { agreement: female })];
      expect(untaggedExtras(forms, ['sono andato'], resolvedTargetKey).map(extra => extra.text)).toEqual(['son andato']);
    });

    it('excuses only the untagged extras a language\'s own predicate accepts', () => {
      const forms = [form('x'), form('y'), form('z'), form('w', { condition: 'only with an object' })];
      const reviewed = (extra: ConjugatedForm) => extra.text === 'y';
      expect(untaggedExtras(forms, ['x'], resolvedTargetKey, reviewed).map(extra => extra.text)).toEqual(['z', 'w']);
      const conditioned = (extra: ConjugatedForm) => extra.variant.condition !== null;
      expect(untaggedExtras(forms, ['x'], resolvedTargetKey, conditioned).map(extra => extra.text)).toEqual(['y', 'z']);
    });
  });
});
