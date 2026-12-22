import { describe, expect, it } from 'vitest';
import { createHost } from '../../schoolwijs/host';
import type { ExploreTarget } from '../../schoolwijs/host';
import { buildManifest } from '../../schoolwijs/manifest';
import { fakeClass } from './fake-class';
import { VARIANTS } from '../../schoolwijs/variants';
import type { Context, ExploreEvent, ExploreOffer, Live, Preferences, Session } from '../../schoolwijs/sdk';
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
    progress: (done, total) => void calls.push(['progress', [done, total]]),
    evidence: { answer: report('answer'), milestone: report('milestone'), complete: report('complete') },
    explore: { offer: offer => void calls.push(['explore.offer', offer]) },
  };
  const emit = (event: 'preferences' | 'explore' | 'live', value?: Preferences | ExploreEvent) => {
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

  it('offers the tenses, the levels and the screens in Verkennen', () => {
    const { session, of } = player(20);
    createHost(session, memory()).offerExplore(selectionForLevel('fr', 'g2'));
    const offer = of('explore.offer')[0] as ExploreOffer;
    expect(offer.dimensions.map(dimension => dimension.id)).toEqual(['skill', 'level', 'state']);
    const [skill, level, state] = offer.dimensions;
    expect(skill!.options[0]).toEqual({ value: 'all', label: 'Alle tijden' });
    expect(skill!.options).toContainEqual({ value: 'fr-indicative-imperfect', label: 'imparfait' });
    expect(skill!.value).toBe('all');
    expect(level!.options.map(option => option.value)).toEqual(['g1', 'g2', 'g3', 'extra']);
    expect(level!.value).toBe('g2');
    expect(state!.options.map(option => option.value)).toContain('wrong');
    expect(offer.again).toBe('Andere vraag');
  });

  it('offers the tense of a selection with one tense, and keeps the level the teacher chose', () => {
    const { session, of } = player(20);
    createHost(session, memory()).offerExplore({ language: 'fr', tenses: ['indicative.imperfect'], verbs: ['parler'] });
    const [skill, level] = (of('explore.offer')[0] as ExploreOffer).dimensions;
    expect(skill!.value).toBe('fr-indicative-imperfect');
    expect(level!.value).toBeUndefined();
  });

  it('offers no level when the variant has one', () => {
    const { session, of } = player(20, false, { variant: 'werkwoordstrainer-fr-lager' });
    createHost(session, memory()).offerExplore(selectionForLevel('fr', 'lager'));
    expect((of('explore.offer')[0] as ExploreOffer).dimensions.map(dimension => dimension.id)).toEqual(['skill', 'state']);
  });

  // The rules of the player (sdk-v1.md §3.7): it refuses an offer outside them.
  it('offers what the player accepts in every variant', () => {
    for (const variant of VARIANTS) {
      const { session, of } = player(20, false, { variant: variant.id });
      createHost(session, memory()).offerExplore(selectionForLevel(variant.language, variant.defaultLevel));
      const offer = of('explore.offer')[0] as ExploreOffer;
      expect(offer.dimensions.length, variant.id).toBeGreaterThan(0);
      expect(offer.dimensions.length, variant.id).toBeLessThanOrEqual(6);
      expect(offer.again!.length).toBeLessThanOrEqual(40);
      for (const dimension of offer.dimensions) {
        const where = `${variant.id} ${dimension.id}`;
        expect(dimension.id, where).toMatch(/^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/);
        expect(dimension.label.length, where).toBeLessThanOrEqual(40);
        expect(dimension.options.length, where).toBeGreaterThan(0);
        expect(dimension.options.length, where).toBeLessThanOrEqual(50);
        const values = dimension.options.map(option => option.value);
        expect(new Set(values).size, where).toBe(values.length);
        if (dimension.value !== undefined) expect(values, where).toContain(dimension.value);
        for (const option of dimension.options) {
          expect(option.label.length, `${where} ${option.label}`).toBeLessThanOrEqual(40);
          if (typeof option.value === 'string') expect(option.value.length, where).toBeLessThanOrEqual(60);
        }
      }
    }
  });

  it('jumps to what the teacher chose in Verkennen', () => {
    const { session, emit } = player(20);
    const host = createHost(session, memory());
    const received: ExploreTarget[] = [];
    host.onExplore(target => received.push(target));
    emit('explore', { values: { skill: 'all', level: 'g2', state: 'wrong' }, again: false });
    emit('explore', { values: { skill: 'fr-indicative-imperfect', level: 'lager', state: 'cards' }, again: true });
    expect(received).toEqual([{ level: 'g2', state: 'wrong' }, { skill: 'fr-indicative-imperfect', state: 'cards' }]);
  });

  it('reports a second attempt after a tip with its hint, as the same question', async () => {
    const { session, of } = player(2);
    const host = createHost(session, memory());
    const asked = ask();
    host.answered(asked, wrong(asked));
    host.answered(asked, right(asked), 1);
    expect(of('answer')).toMatchObject([{ correct: false }, { correct: true, hints: 1 }]);
    expect(of('answer')[0]).not.toHaveProperty('hints');
    expect(of('progress')).toEqual([[1, 2]]);
    expect(host.score()).toEqual({ right: 0, total: 2 });
    expect(host.isOver()).toBe(false);
  });

  it('does not count a round with a tip as a flawless round', async () => {
    const { session, of } = player(1);
    const host = createHost(session, memory());
    const asked = ask();
    host.answered(asked, wrong(asked));
    host.answered(asked, right(asked), 1);
    await host.finish();
    expect(of('milestone')).not.toContain('fr-flawless');
    expect(of('complete')).toEqual([{ score: 0, max: 1 }]);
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

/** The host of a pupil (leerling), or of the board (digibord), in a live session: no task, only settings. */
function together(live: Live | null | undefined, settings: Record<string, unknown> = {}, over: Partial<Context> = {}, storage: KeyValue | null = memory()) {
  const played = player(20, false, { assignment: null, variant: 'werkwoordstrainer-fr-lager', settings, ...over });
  const session: Session = { ...played.session, ...(live === undefined ? {} : { live }) };
  return { ...played, host: createHost(session, storage), storage };
}

const SETTINGS = { count: 10, tenses: ['indicative.present'], verbs: ['aller'], mode: 'typing' };

describe('a live session on Schoolwijs', () => {
  it('takes the settings of a live session without a task', () => {
    const live = fakeClass({ pupils: 1 }).pupil(0);
    const { host } = together(live, SETTINGS);
    expect(host.live).toBe(live);
    expect(host.practice()).toEqual({
      selection: { language: 'fr', tenses: ['indicative.present'], verbs: ['aller'] }, mode: 'typing', length: 10,
    });
  });

  // `context.class` can differ between the board and a pupil, and then so would the cards.
  it('practises the same without a chosen level, whatever the class', () => {
    for (const variant of VARIANTS) {
      const [first, ...others] = [{ class: { grade: '1' } }, { class: { grade: 's6' } }, {}]
        .map(over => together(fakeClass({ pupils: 1 }).pupil(0), {}, { variant: variant.id, ...over }).host.practice());
      expect(first!.selection, variant.id).toEqual(selectionForLevel(variant.language, variant.defaultLevel));
      for (const other of others) expect(other, variant.id).toEqual(first);
    }
  });

  it('tells when something changes in the session', () => {
    const { host, emit } = together(fakeClass({ pupils: 1 }).pupil(0));
    let changes = 0;
    const stop = host.onLive(() => changes++);
    emit('live');
    stop();
    emit('live');
    expect(changes).toBe(1);
  });

  it('has no session outside one', () => {
    for (const live of [undefined, null]) {
      const { host, emit } = together(live);
      let changes = 0;
      host.onLive(() => changes++);
      emit('live');
      expect(host.live).toBeNull();
      expect(changes).toBe(0);
    }
  });
});
