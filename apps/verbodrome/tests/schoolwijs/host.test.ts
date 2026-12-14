import { describe, expect, it } from 'vitest';
import { createHost } from '../../schoolwijs/host';
import { buildManifest } from '../../schoolwijs/manifest';
import type { Context, ExploreTarget, Preferences, Session } from '../../schoolwijs/sdk';
import type { KeyValue } from '../../src/storage/local';
import type { Asked } from '../../src/trainer/coach';
import { questionFor } from '../../src/trainer/question';
import { selectionForLevel } from '../../src/trainer/selection';

const manifest = buildManifest();

function memory(): KeyValue {
  const values = new Map<string, string>();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value), removeItem: key => void values.delete(key) };
}

/** A player that keeps what the app reports, and refuses everything when it is `broken`. */
function player(count: number, broken = false, contextOver: Partial<Context> = {}) {
  const calls: [string, unknown][] = [];
  const listeners = new Map<string, Set<(value: unknown) => void>>();
  const report = (name: string) => (input: unknown) => {
    calls.push([name, input]);
    return broken ? Promise.reject(new Error('UNAVAILABLE')) : Promise.resolve();
  };
  const session: Session = {
    context: {
      mode: 'learner',
      assignment: null,
      subject: null,
      variant: 'werkwoordstrainer-fr-secundair',
      app: { id: 'werkwoordstrainer', version: '4' },
      settings: { count },
      ...contextOver,
    },
    ready: () => {},
    on: (event, handler) => {
      const set = listeners.get(event) ?? new Set();
      set.add(handler as (value: unknown) => void);
      listeners.set(event, set);
      return () => set.delete(handler as (value: unknown) => void);
    },
    choose: () => Promise.resolve(),
    progress: (done, total) => void calls.push(['progress', [done, total]]),
    evidence: { answer: report('answer'), milestone: report('milestone'), complete: report('complete') },
    explore: { offer: offer => void calls.push(['explore.offer', offer]) },
  };
  const emit = (event: 'preferences' | 'explore', value: Preferences | ExploreTarget) => {
    for (const handler of listeners.get(event) ?? []) handler(value);
  };
  return { session, calls, emit, of: (name: string) => calls.filter(call => call[0] === name).map(call => call[1]) };
}

const ask = (verb = 'parler', tense = 'indicative.perfect'): Asked =>
  ({ question: questionFor(selectionForLevel('fr', 'extra'), { verb, tense, slot: '1s' }, () => 0.5)!, review: null, easy: false });
const right = (asked: Asked) => asked.question.options.find(option => option.correct)!;
const wrong = (asked: Asked) => asked.question.options.find(option => !option.correct)!;

describe('a round on Schoolwijs', () => {
  it('reports a right answer with its tense as the skill', () => {
    const { session, of } = player(20);
    const asked = ask();
    createHost(session, memory()).answered(asked, right(asked));
    expect(of('answer')).toEqual([{
      item: 'fr:parler:indicative.perfect:1s', skills: ['fr-indicative-perfect'], correct: true, response: "j'ai parlé", expected: "j'ai parlé",
    }]);
    expect(of('progress')).toEqual([[1, 20]]);
  });

  it('reports every wrong answer with an error type the manifest knows', () => {
    const { session, of } = player(40);
    const host = createHost(session, memory());
    const asked = ask();
    for (const option of asked.question.options.filter(option => !option.correct)) host.answered(asked, option);
    const answers = of('answer') as { correct: boolean; errorType: string }[];
    expect(answers.length).toBeGreaterThan(5);
    for (const answer of answers) {
      expect(answer.correct).toBe(false);
      expect(manifest.errorTypes).toHaveProperty(answer.errorType);
    }
  });

  it('sends no skill for a tense outside the active variant', () => {
    const { session, of } = player(20, false, { variant: 'werkwoordstrainer-fr-lager' });
    const asked = ask('parler', 'indicative.imperfect');
    createHost(session, memory()).answered(asked, right(asked));
    expect(of('answer')[0]).not.toHaveProperty('skills');
  });

  it('disables auto-advance on a classroom digibord and exposes app version & class grade level', () => {
    const { session } = player(20, false, { mode: 'classroom', class: { grade: 's3' } });
    const host = createHost(session, memory());
    expect(host.autoAdvance).toBe(false);
    expect(host.version).toBe('4');
    expect(host.initialLevel).toBe('g2');
  });

  it('offers variant skills, levels and screen states for Schoolwijs Verkennen', () => {
    const { session, of, emit } = player(20, false, { variant: 'werkwoordstrainer-fr-lager' });
    const host = createHost(session, memory());
    host.offerExplore();
    const offer = of('explore.offer')[0] as { skills: string[]; levels: { id: string }[]; states: { id: string }[] };
    expect(offer.skills).toEqual(['fr-indicative-perfect', 'fr-indicative-present', 'fr-indicative-near_future']);
    expect(offer.levels.map(l => l.id)).toEqual(['lager']);
    expect(offer.states.map(s => s.id)).toContain('wrong');

    const received: ExploreTarget[] = [];
    host.onExplore(target => received.push(target));
    emit('explore', { state: 'wrong' });
    expect(received).toEqual([{ state: 'wrong' }]);
  });

  it('ends after the last question, and completes once', async () => {
    const { session, of } = player(2);
    const host = createHost(session, memory());
    const asked = ask();
    host.answered(asked, right(asked));
    expect(host.isOver()).toBe(false);
    host.answered(asked, wrong(asked));
    expect(host.isOver()).toBe(true);
    await Promise.all([host.finish(), host.finish()]);
    expect(of('complete')).toEqual([{ score: 1, max: 2 }]);
    expect(host.score()).toEqual({ right: 1, total: 2 });
  });

  it('reports the milestone of a flawless round before the round is complete', async () => {
    const { session, calls } = player(1);
    const host = createHost(session, memory());
    const asked = ask();
    host.answered(asked, right(asked));
    await host.finish();
    expect(calls.map(([name, input]) => name === 'milestone' ? input : name)).toEqual(['answer', 'progress', 'fr-flawless', 'complete']);
  });

  it('does not earn a milestone again in a later round', async () => {
    const storage = memory();
    for (const expected of [['fr-flawless'], []]) {
      const { session, of } = player(1);
      const host = createHost(session, storage);
      const asked = ask();
      host.answered(asked, right(asked));
      await host.finish();
      expect(of('milestone')).toEqual(expected);
    }
  });

  it('goes on when Schoolwijs does not answer', async () => {
    const { session, of } = player(1, true);
    const host = createHost(session, memory());
    const asked = ask();
    host.answered(asked, right(asked));
    await expect(host.finish()).resolves.toBeUndefined();
    expect(of('complete')).toHaveLength(1);
  });
});
