import { describe, expect, it } from 'vitest';
import { assignedLanguage, assignmentOf, roundLength } from '../../schoolwijs/assignment';
import { buildManifest } from '../../schoolwijs/manifest';
import type { Context } from '../../schoolwijs/sdk';
import { selectionForLevel, verbsForLevel } from '../../src/trainer/selection';

/** What Schoolwijs sends when a teacher leaves everything as it is. */
const defaults = Object.fromEntries(Object.entries(buildManifest().settings).map(([key, field]) => [key, field.default]));
const context = (settings: Record<string, unknown> = {}, assigned = true): Context =>
  ({ mode: 'learner', assignment: assigned ? { id: 'a1' } : null, settings: { ...defaults, ...settings } });

describe('what a teacher assigned', () => {
  it('is the starting level of French when the teacher changed nothing', () => {
    expect(assignmentOf(context())).toEqual({ selection: selectionForLevel('fr', 'g1'), mode: 'cards' });
  });

  it('follows the language, tenses, verb level and answer mode of the form', () => {
    const assigned = assignmentOf(context({ language: 'de', 'tenses-de': ['indicative.perfect'], 'level-de': 'g3', mode: 'typing' }));
    expect(assigned).toEqual({ selection: { language: 'de', tenses: ['indicative.perfect'], verbs: verbsForLevel('de', 'g3') }, mode: 'typing' });
  });

  it('falls back on the starting level when a tense no longer exists', () => {
    expect(assignmentOf(context({ 'tenses-fr': ['indicative.gone'] }))?.selection).toEqual(selectionForLevel('fr', 'g1'));
  });

  it('is nothing when the pupil practises freely', () => {
    expect(assignmentOf(context({}, false))).toBeNull();
    expect(assignedLanguage(context({}, false))).toBeNull();
  });
});

describe('the length of a round', () => {
  it('is what the teacher chose', () => {
    expect(roundLength(context({ count: 35 }))).toBe(35);
  });

  it('is 20 questions without a usable setting', () => {
    expect(roundLength(context({ count: undefined }))).toBe(20);
  });
});
