import { afterEach, describe, expect, it } from 'vitest';
import { assignmentOf, choiceOf, defaultSelectionForVariant, earlierChoice, openingLanguage, roundLength, sanitizeForVariant } from '../../schoolwijs/assignment';
import type { Context } from '../../schoolwijs/sdk';
import { resolveVariant, variantById } from '../../schoolwijs/variants';
import { setOwnVerbs } from '../../src/config/verbs';
import { selectionForLevel } from '../../src/trainer/selection';

const frLager = variantById('werkwoordstrainer-fr-lager')!;
const frSec = variantById('werkwoordstrainer-fr-secundair')!;
const deVar = variantById('werkwoordstrainer-de')!;
const enVar = variantById('werkwoordstrainer-en')!;

const context = (changes: Partial<Context> = {}): Context =>
  ({ mode: 'learner', assignment: { id: 'a1' }, subject: null, variant: 'werkwoordstrainer-fr-secundair', settings: { practice: null, count: 20 }, ...changes });
const assigned = (practice: unknown, over: Partial<Context> = {}): Context => context({ settings: { practice, count: 20 }, ...over });

describe('resolving a variant', () => {
  it('uses context.variant first, then ?variant=, then subject, then the first variant', () => {
    expect(resolveVariant(context({ variant: 'werkwoordstrainer-de' }))).toEqual(deVar);
    expect(resolveVariant(context({ variant: undefined, subject: 'engels' }), '?variant=werkwoordstrainer-la').id).toBe('werkwoordstrainer-la');
    expect(resolveVariant(context({ variant: undefined, subject: 'engels' }))).toEqual(enVar);
    expect(resolveVariant(context({ variant: undefined, subject: 'frans', class: { grade: 's2' } }))).toEqual(frSec);
    expect(resolveVariant(context({ variant: undefined, subject: 'frans', class: { grade: '6' } }))).toEqual(frLager);
    expect(resolveVariant(context({ variant: undefined, subject: null }))).toEqual(frLager);
  });
});

describe('what a teacher chooses in the app', () => {
  it('reads as a language and a graad', () => {
    expect(choiceOf(selectionForLevel('fr', 'g1'), 'cards', []).summary).toBe('Frans, 1e graad secundair');
  });

  it('reads as the tenses when it is no graad', () => {
    const selection = selectionForLevel('fr', 'g1');
    expect(choiceOf({ ...selection, tenses: ['indicative.present', 'indicative.perfect'] }, 'cards', []).summary).toBe('Frans: passé composé, présent');
    expect(choiceOf({ ...selectionForLevel('fr', 'g3'), verbs: ['parler'] }, 'cards', []).summary).toMatch(/^Frans: \d+ tijden$/);
  });
});

describe('what a pupil gets', () => {
  afterEach(() => setOwnVerbs('de', []));

  it('is what the teacher chose within the variant', () => {
    const selection = { ...selectionForLevel('de', 'g3'), tenses: ['indicative.perfect'] };
    expect(assignmentOf(assigned(choiceOf(selection, 'typing', []), { variant: 'werkwoordstrainer-de' }), deVar)).toEqual({ selection, mode: 'typing' });
  });

  it('includes the verbs the teacher added', () => {
    const own = { lemma: 'zocken', nl: { infinitive: 'gamen' } };
    setOwnVerbs('de', [own]);
    const choice = choiceOf({ language: 'de', verbs: ['zocken'], tenses: ['indicative.present'] }, 'cards', [own, { lemma: 'chillen', nl: { infinitive: 'chillen' } }]);
    expect(JSON.stringify(choice)).not.toContain('chillen');
    setOwnVerbs('de', []);
    expect(assignmentOf(assigned(choice, { variant: 'werkwoordstrainer-de' }), deVar)?.selection.verbs).toEqual(['zocken']);
  });

  it('clamps out-of-variant tenses and verbs to the active variant', () => {
    const secChoice = choiceOf(selectionForLevel('fr', 'g2'), 'cards', []);
    const result = assignmentOf(assigned(secChoice, { variant: 'werkwoordstrainer-fr-lager' }), frLager)!;
    expect(result.selection.tenses).toEqual(selectionForLevel('fr', 'lager').tenses);
    expect(result.selection.verbs).toEqual(selectionForLevel('fr', 'lager').verbs);
  });

  it('is the starting level of the variant (or class grade) when nothing of the choice exists any more', () => {
    const gone = { summary: 'Frans', data: { language: 'fr', tenses: ['indicative.gone'], verbs: ['parler'] } };
    expect(assignmentOf(assigned(gone), frSec)).toEqual({ selection: selectionForLevel('fr', 'g1'), mode: 'cards' });
    expect(assignmentOf(assigned(null, { class: { grade: 's4' } }), frSec)).toEqual({ selection: selectionForLevel('fr', 'g2'), mode: 'cards' });
    expect(defaultSelectionForVariant(frLager, { class: { grade: 's4' } })).toEqual(selectionForLevel('fr', 'lager'));
  });

  it('is nothing when they practise freely', () => {
    expect(assignmentOf(context({ assignment: null }), frSec)).toBeNull();
  });

  it('sanitizes saved selections so a primary variant never shows secondary tenses', () => {
    const cleaned = sanitizeForVariant(frLager, { language: 'fr', verbs: ['parler', 'naître'], tenses: ['indicative.present', 'subjunctive.present'] });
    expect(cleaned).not.toBeNull();
    expect(cleaned!.tenses).toEqual(['indicative.present']);
    expect(cleaned!.verbs).toEqual(['parler']);
  });
});

describe('a teacher who assigns again', () => {
  const again = (subject: string | null, practice: unknown, variant = 'werkwoordstrainer-de'): Context =>
    ({ ...assigned(practice, { variant }), mode: 'assign', assignment: null, subject });
  const selection = { ...selectionForLevel('de', 'g3'), tenses: ['indicative.perfect'] };
  afterEach(() => setOwnVerbs('de', []));

  it('starts from the last choice', () => {
    const own = { lemma: 'zocken', nl: { infinitive: 'gamen' } };
    setOwnVerbs('de', [own]);
    const practice = choiceOf({ ...selection, verbs: ['zocken'] }, 'typing', [own]);
    setOwnVerbs('de', []);
    expect(openingLanguage(again(null, practice))).toBe('de');
    expect(earlierChoice(again('duits', practice), deVar)).toEqual({ selection: { ...selection, verbs: ['zocken'] }, mode: 'typing', own: [own] });
  });

  it('starts in the language of the variant, not in another one saved earlier', () => {
    const ctx = again('engels', choiceOf(selection, 'cards', []), 'werkwoordstrainer-en');
    expect(openingLanguage(ctx)).toBe('en');
    expect(earlierChoice(ctx, enVar)).toBeNull();
  });

  it('starts empty the first time', () => {
    expect(earlierChoice(again('duits', null), deVar)).toBeNull();
  });
});

describe('the language the app opens with', () => {
  it('follows the resolved variant (variant id, query string, or subject)', () => {
    expect(openingLanguage(context({ assignment: null, variant: 'werkwoordstrainer-de' }))).toBe('de');
    expect(openingLanguage(context({ assignment: null, variant: undefined, subject: 'engels' }))).toBe('en');
    expect(openingLanguage(context({ assignment: null, variant: undefined, subject: null }), '?variant=werkwoordstrainer-la')).toBe('la');
    expect(openingLanguage(context({ assignment: null, variant: undefined, subject: null }))).toBe('fr');
  });
});

describe('the length of a round', () => {
  it('is what the teacher chose', () => {
    expect(roundLength(context({ settings: { count: 40 } }))).toBe(40);
  });

  it('is 20 questions without a usable setting', () => {
    expect(roundLength(context({ settings: {} }))).toBe(20);
  });
});
