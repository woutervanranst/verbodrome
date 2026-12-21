import { afterEach, describe, expect, it } from 'vitest';
import { assignmentOf, choiceOf, defaultSelectionForVariant, earlierChoice, openingLanguage, roundLength, sanitizeForVariant } from '../../schoolwijs/assignment';
import type { Context } from '../../schoolwijs/sdk';
import { buildManifest } from '../../schoolwijs/manifest';
import { resolveVariant, VARIANTS, variantById } from '../../schoolwijs/variants';
import { setOwnVerbs } from '../../src/config/verbs';
import { selectionForLevel } from '../../src/trainer/selection';

const frLager = variantById('werkwoordstrainer-fr-lager')!;
const frSec = variantById('werkwoordstrainer-fr-secundair')!;
const deVar = variantById('werkwoordstrainer-de')!;
const enVar = variantById('werkwoordstrainer-en')!;
const esVar = variantById('werkwoordstrainer-es')!;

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
  const task = (variant: string, settings: Record<string, unknown>, over: Partial<Context> = {}): Context =>
    context({ variant, settings: { count: 20, mode: 'cards', ...settings }, ...over });

  it('is the tenses and the verbs the teacher chose in the lager onderwijs', () => {
    const settings = { tenses: ['indicative.present'], verbs: ['parler', 'manger'], mode: 'typing' };
    expect(assignmentOf(task('werkwoordstrainer-fr-lager', settings), frLager)).toEqual({
      selection: { language: 'fr', tenses: ['indicative.present'], verbs: ['parler', 'manger'] },
      mode: 'typing',
    });
  });

  it('drops tenses and verbs the variant does not have', () => {
    const settings = { tenses: ['indicative.present', 'subjunctive.present'], verbs: ['parler', 'naître'] };
    expect(assignmentOf(task('werkwoordstrainer-fr-lager', settings), frLager)?.selection)
      .toEqual({ language: 'fr', tenses: ['indicative.present'], verbs: ['parler'] });
  });

  it('is all of the lager onderwijs when the choice gives no question', () => {
    // "hij gaat gaan" is not something anyone says, so aller has no futur proche.
    const settings = { tenses: ['indicative.near_future'], verbs: ['aller'] };
    expect(assignmentOf(task('werkwoordstrainer-fr-lager', settings), frLager)?.selection).toEqual(selectionForLevel('fr', 'lager'));
  });

  it('is everything up to the graad the teacher chose in the secundair', () => {
    expect(assignmentOf(task('werkwoordstrainer-fr-secundair', { level: 'g2', mode: 'typing' }), frSec))
      .toEqual({ selection: selectionForLevel('fr', 'g2'), mode: 'typing' });
    expect(assignmentOf(task('werkwoordstrainer-de', { level: 'g3' }), deVar)?.selection).toEqual(selectionForLevel('de', 'g3'));
  });

  it('is the graad of the class, or else the starting graad, without a usable graad', () => {
    expect(assignmentOf(task('werkwoordstrainer-fr-secundair', { level: 'extra' }), frSec)?.selection).toEqual(selectionForLevel('fr', 'g1'));
    expect(assignmentOf(task('werkwoordstrainer-fr-secundair', {}, { class: { grade: 's4' } }), frSec)?.selection).toEqual(selectionForLevel('fr', 'g2'));
    expect(assignmentOf(task('werkwoordstrainer-es', {}), esVar)?.selection).toEqual(selectionForLevel('es', 'g3'));
    expect(defaultSelectionForVariant(frLager, { class: { grade: 's4' } })).toEqual(selectionForLevel('fr', 'lager'));
  });

  it('is the starting choice of the variant with the defaults of the manifest', () => {
    const manifest = buildManifest();
    for (const variant of VARIANTS) {
      const fields = manifest.variants.find(item => item.id === variant.id)!.settings;
      const defaults = Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.default]));
      expect(assignmentOf(task(variant.id, defaults), variant), variant.id)
        .toEqual({ selection: selectionForLevel(variant.language, variant.defaultLevel), mode: 'cards' });
    }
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
