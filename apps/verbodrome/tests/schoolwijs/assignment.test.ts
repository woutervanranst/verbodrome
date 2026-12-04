import { afterEach, describe, expect, it } from 'vitest';
import { assignmentOf, choiceOf, openingLanguage, roundLength } from '../../schoolwijs/assignment';
import type { Context } from '../../schoolwijs/sdk';
import { setOwnVerbs } from '../../src/config/verbs';
import { selectionForLevel } from '../../src/trainer/selection';

const context = (changes: Partial<Context> = {}): Context =>
  ({ mode: 'learner', assignment: { id: 'a1' }, subject: null, settings: { practice: null, count: 20 }, ...changes });
const assigned = (practice: unknown): Context => context({ settings: { practice, count: 20 } });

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

  it('is what the teacher chose', () => {
    const selection = { ...selectionForLevel('de', 'g3'), tenses: ['indicative.perfect'] };
    expect(assignmentOf(assigned(choiceOf(selection, 'typing', [])))).toEqual({ selection, mode: 'typing' });
  });

  it('includes the verbs the teacher added', () => {
    const own = { lemma: 'zocken', nl: { infinitive: 'gamen' } };
    setOwnVerbs('de', [own]);
    const choice = choiceOf({ language: 'de', verbs: ['zocken'], tenses: ['indicative.present'] }, 'cards', [own, { lemma: 'chillen', nl: { infinitive: 'chillen' } }]);
    expect(JSON.stringify(choice)).not.toContain('chillen');
    setOwnVerbs('de', []);
    expect(assignmentOf(assigned(choice))?.selection.verbs).toEqual(['zocken']);
  });

  it('is the starting level when nothing of the choice exists any more', () => {
    const gone = { summary: 'Frans', data: { language: 'fr', tenses: ['indicative.gone'], verbs: ['parler'] } };
    expect(assignmentOf(assigned(gone))).toEqual({ selection: selectionForLevel('fr', 'g1'), mode: 'cards' });
    expect(assignmentOf(assigned(null))).toEqual({ selection: selectionForLevel('fr', 'g1'), mode: 'cards' });
  });

  it('is nothing when they practise freely', () => {
    expect(assignmentOf(context({ assignment: null }))).toBeNull();
  });
});

describe('the language the app opens with', () => {
  it('is the one of the assignment', () => {
    expect(openingLanguage(assigned(choiceOf(selectionForLevel('la', 'g1'), 'cards', [])))).toBe('la');
  });

  it('is the one of the subject in free practice', () => {
    expect(openingLanguage(context({ assignment: null, subject: 'engels' }))).toBe('en');
    expect(openingLanguage(context({ assignment: null }))).toBeNull();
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
