import { describe, expect, it } from 'vitest';
import { afterAnswer, afterRound, NO_MILESTONES, parseMilestones } from '../../schoolwijs/milestones';
import type { Answered, Milestones } from '../../schoolwijs/milestones';

const right = (over: Partial<Answered> = {}): Answered => ({ language: 'fr', verb: 'parler', tense: 'indicative.present', correct: true, cleared: false, ...over });

/** Answer one after the other, and collect what was earned on the way. */
function play(answers: readonly Answered[], from: Milestones = NO_MILESTONES): { earned: string[]; milestones: Milestones } {
  const earned: string[] = [];
  let milestones = from;
  for (const answer of answers) {
    const result = afterAnswer(milestones, answer);
    milestones = result.milestones;
    earned.push(...result.earned);
  }
  return { earned, milestones };
}
const times = (count: number, answer: Answered): Answered[] => Array.from({ length: count }, () => answer);

describe('milestones', () => {
  it('gives the first one for five different verbs, not for one verb five times', () => {
    expect(play(times(5, right())).earned).toEqual([]);
    const verbs = ['être', 'avoir', 'aller', 'faire', 'aimer'].map(verb => right({ verb, tense: 'indicative.future' }));
    expect(play(verbs).earned).toEqual(['fr-start']);
  });

  it('masters a tense with 9 of the last 10 right', () => {
    const wrong = right({ correct: false });
    expect(play([wrong, ...times(8, right())]).earned).toEqual([]);
    expect(play([wrong, ...times(9, right())]).earned).toEqual(['fr-indicative-present']);
    expect(play([wrong, wrong, ...times(8, right())]).earned).toEqual([]);
  });

  it('has none for a tense beyond the starting level', () => {
    expect(play(times(10, right({ tense: 'indicative.future' }))).earned).toEqual([]);
  });

  it('respects variant-specific mastery tenses', () => {
    const primaryOnly = ['indicative.present', 'indicative.perfect', 'indicative.near_future'];
    expect(play(times(10, right({ tense: 'indicative.imperfect', masteryTenses: primaryOnly }))).earned).toEqual([]);
    expect(play(times(10, right({ tense: 'indicative.near_future', masteryTenses: primaryOnly }))).earned).toEqual(['fr-indicative-near_future']);
  });

  it('gives one for a missed question that was put right', () => {
    expect(play([right({ cleared: true })]).earned).toEqual(['fr-fixed']);
  });

  it('gives one for a round without mistakes', () => {
    expect(afterRound(NO_MILESTONES, 'de', true).earned).toEqual(['de-flawless']);
    expect(afterRound(NO_MILESTONES, 'de', false).earned).toEqual([]);
  });

  it('earns each of them once', () => {
    const { milestones } = play(times(10, right({ cleared: true })));
    expect(play(times(20, right({ cleared: true })), milestones).earned).toEqual([]);
  });

  it('survives being saved, and damaged data starts over', () => {
    const { milestones } = play(times(9, right()));
    expect(play([right()], parseMilestones(JSON.parse(JSON.stringify(milestones)))).earned).toEqual(['fr-indicative-present']);
    expect(parseMilestones({ reached: 'x', recent: [1], verbs: 3 })).toEqual(NO_MILESTONES);
  });
});
