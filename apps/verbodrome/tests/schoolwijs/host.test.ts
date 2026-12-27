import { describe, expect, it } from 'vitest';
import { createHost } from '../../schoolwijs/host';
import type { ExploreTarget } from '../../schoolwijs/host';
import { buildManifest } from '../../schoolwijs/manifest';
import { fakeClass, nous, roundOf } from './fake-class';
import { choiceOf, questionOf, ROUND, slotKey } from '../../schoolwijs/live';
import type { Round } from '../../schoolwijs/live';
import { createStore, KEYS } from '../../src/storage/store';
import { nextQuestion, record } from '../../src/trainer/coach';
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

/** `sw.storage` of one pupil: a save can stay open, and then succeed, fail or never arrive. */
function vault() {
  const values = new Map<string, unknown>();
  let hold = false;
  let open: ((error?: Error) => void) | null = null;
  let saves = 0;
  const storage: Session['storage'] = {
    get: async key => values.get(key) ?? null,
    set: (key, value) => new Promise((resolve, reject) => {
      saves++;
      const end = (error?: Error): void => {
        // As the player: it holds the value in memory, also when the server refuses it.
        values.set(key, value);
        if (error) reject(error); else resolve();
      };
      if (hold) open = end; else end();
      hold = false;
    }),
  };
  return {
    storage,
    holdNext: (): void => { hold = true; },
    finish: (error?: Error): void => open!(error),
    saves: (): number => saves,
  };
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
    evidence: { answer: report('answer'), milestone: report('milestone') },
    complete: report('complete'),
    explore: { offer: offer => void calls.push(['explore.offer', offer]) },
    storage: vault().storage,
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
function together(live: Live | null | undefined, settings: Record<string, unknown> = {}, over: Partial<Context> = {}, storage: KeyValue | null = memory(), kept = vault()) {
  const played = player(20, false, { assignment: null, variant: 'werkwoordstrainer-fr-lager', settings, ...over });
  const session: Session = { ...played.session, storage: kept.storage, ...(live === undefined ? {} : { live }) };
  return { ...played, host: createHost(session, storage), storage, kept };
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
      void host.settle();
      expect(host.live).toBeNull();
      expect(changes).toBe(0);
    }
  });
});

describe('the answers of a live session', () => {
  const REPORT = {
    item: 'fr:aller:indicative.present:1p', skills: ['fr-indicative-present'], correct: false,
    response: 'nous allez', expected: 'nous allons', errorType: 'person',
  };
  const history = (storage: KeyValue | null) => createStore(storage).loadHistory('fr');

  /** A class of one pupil (leerling), with the host of the pupil and what the board (digibord) publishes. */
  function session(names: Live['names'] = 'teacher', storage: KeyValue | null = memory()) {
    const room = fakeClass({ pupils: 1, names });
    const pupil = together(room.pupil(0), SETTINGS, {}, storage);
    const publish = (n: number, phase: Round['phase'], id = 'abcd1234', item = nous) => {
      const round = roundOf({ id, n, item, seed: n, phase, recent: [] });
      void room.board().publish(ROUND, round);
      return round;
    };
    const submit = (round: Round, text = 'nous allez') => {
      const practice = pupil.host.practice();
      void room.pupil(0).submit(slotKey(round.n), choiceOf(round, questionOf(round, practice)!, text, practice));
    };
    /** One question from the ask of the board to its answer on the board. */
    const answer = (n: number, id?: string) => {
      submit(publish(n, 'ask', id));
      publish(n, 'shown', id);
    };
    return { ...pupil, room, publish, submit, answer };
  }

  it('reports nothing before the board shows the answer', async () => {
    const { host, publish, submit, of, storage } = session();
    submit(publish(1, 'ask'));
    await host.settle();
    expect(of('answer')).toEqual([]);
    expect(history(storage).answers).toEqual([]);
  });

  it('reports an answer once', async () => {
    const { host, answer, calls, room, storage, kept } = session();
    answer(1);
    await host.settle();
    await host.settle();
    const reloaded = together(room.pupil(0), SETTINGS, {}, storage, kept);
    await reloaded.host.settle();
    expect([...calls, ...reloaded.calls]).toEqual([['answer', REPORT]]);
  });

  /** Lets `settle` come as far as it can. */
  const tick = () => new Promise(resolve => setTimeout(resolve));

  it('reports only after the marker is saved, and once when it is called again meanwhile', async () => {
    const { host, answer, of, storage, kept } = session();
    answer(1);
    kept.holdNext();
    const calls = [host.settle(), host.settle()];
    await tick();
    expect(of('answer')).toEqual([]);
    expect(history(storage).answers).toEqual([]);
    kept.finish();
    await Promise.all(calls);
    expect(of('answer')).toEqual([REPORT]);
    expect(kept.saves()).toBe(1);
  });

  it('takes a question that is shown while the marker is being saved', async () => {
    const { host, answer, of, kept } = session();
    answer(1);
    kept.holdNext();
    const first = host.settle();
    await tick();
    answer(2);
    const second = host.settle();
    kept.finish();
    await Promise.all([first, second]);
    expect(of('answer')).toEqual([REPORT, REPORT]);
  });

  // The slot shows an answer before Schoolwijs has it, and the answer can still fail.
  it('waits for an answer that the pupil sends while an earlier marker is being saved', async () => {
    const { host, answer, of, kept } = session();
    let sending = false;
    answer(1);
    kept.holdNext();
    const first = host.settle(() => sending);
    await tick();
    const second = host.settle(() => sending);
    sending = true;
    answer(2);
    kept.finish();
    await Promise.all([first, second]);
    expect(of('answer')).toEqual([REPORT]);
    sending = false;
    await host.settle(() => sending);
    expect(of('answer')).toEqual([REPORT, REPORT]);
  });

  it('reports nothing when the marker is refused, and tries again', async () => {
    const { host, answer, of, storage, kept } = session();
    answer(1);
    kept.holdNext();
    const refused = host.settle();
    await tick();
    kept.finish(new Error('UNAVAILABLE'));
    await refused;
    expect(of('answer')).toEqual([]);
    expect(history(storage).answers).toEqual([]);
    await host.settle();
    expect(of('answer')).toEqual([REPORT]);
    expect(history(storage).answers).toHaveLength(1);
  });

  it('reports once when a reload loses the save of the marker', async () => {
    const { host, answer, of, room, storage, kept } = session();
    answer(1);
    kept.holdNext();
    void host.settle();
    await tick();
    const reloaded = together(room.pupil(0), SETTINGS, {}, storage, kept);
    await reloaded.host.settle();
    expect([...of('answer'), ...reloaded.of('answer')]).toEqual([REPORT]);
  });

  it('brings the mistake back in practice alone', async () => {
    const { host, answer, storage } = session();
    answer(1);
    await host.settle();
    let log = history(storage);
    expect(log.reviews).toMatchObject([{ verb: 'aller', tense: 'indicative.present', slot: '1p', pick: 'nous allez', typed: true }]);
    const selection = host.practice().selection;
    for (let at = 0; at < 8; at++) {
      const other = { question: questionFor(selection, { verb: 'aller', tense: 'indicative.present', slot: '1s' }, () => 0.5)!, review: null, easy: false };
      log = record(log, other, right(other));
    }
    expect(nextQuestion(log, selection, null)?.question).toMatchObject({ slot: '1p', verb: { lemma: 'aller' } });
  });

  it('judges the text of an answer, whatever the slot says about it', async () => {
    const { host, room, publish, of, storage } = session();
    const round = publish(1, 'ask');
    const practice = host.practice();
    const choice = choiceOf(round, questionOf(round, practice)!, 'nous allez', practice);
    void room.pupil(0).submit(slotKey(1), { ...choice, data: { ...(choice.data as object), right: true } } as typeof choice);
    publish(1, 'shown');
    await host.settle();
    expect(of('answer')).toEqual([REPORT]);
    expect(history(storage).reviews).toHaveLength(1);
  });

  it('catches up on questions that were shown while the pupil was away', async () => {
    const { host, answer, submit, publish, of, storage } = session();
    answer(1);
    answer(2);
    answer(3);
    submit(publish(4, 'ask'));
    await host.settle();
    expect(of('answer')).toEqual([REPORT, REPORT, REPORT]);
    expect(history(storage).answers).toHaveLength(3);
  });

  it('counts an answer that the board has left behind', async () => {
    const { host, submit, publish, of } = session();
    submit(publish(1, 'ask'));
    publish(2, 'ask');
    await host.settle();
    expect(of('answer')).toEqual([REPORT]);
  });

  it('keeps the order of the questions when the slot keys have gone round', async () => {
    const { host, answer, publish, submit, of } = session();
    for (let n = 1; n <= 39; n++) answer(n);
    submit(publish(40, 'ask'), 'nous allons');
    publish(40, 'shown');
    submit(publish(41, 'ask'), 'nous vont');
    publish(41, 'shown');
    await host.settle();
    const responses = (of('answer') as { response: string }[]).map(report => report.response);
    expect(responses).toHaveLength(40);
    expect(responses.slice(-3)).toEqual(['nous allez', 'nous allons', 'nous vont']);
  });

  it('logs an old answer that is still in its slot', async () => {
    const { host, answer, publish, of } = session();
    answer(1);
    // Question 41 has the key of question 1, but the pupil did not answer it.
    publish(41, 'ask');
    publish(42, 'shown');
    await host.settle();
    expect(of('answer')).toEqual([REPORT]);
  });

  it('counts towards the milestones', async () => {
    const { host, submit, publish, of } = session();
    for (let n = 1; n <= 10; n++) {
      submit(publish(n, 'ask'), 'nous allons');
      publish(n, 'shown');
    }
    await host.settle();
    expect(of('milestone')).toEqual(['fr-indicative-present']);
    expect([...of('progress'), ...of('complete')]).toEqual([]);
  });

  it('starts again in the next session', async () => {
    const { host, answer, of } = session();
    answer(1);
    await host.settle();
    answer(1, 'efgh5678');
    await host.settle();
    expect(of('answer')).toEqual([REPORT, REPORT]);
  });

  it('reports an answer once without a storage, or when it cannot be written', async () => {
    const full: KeyValue = { ...memory(), setItem: () => { throw new Error('QuotaExceededError'); } };
    for (const storage of [null, full]) {
      const { host, answer, of } = session('teacher', storage);
      answer(1);
      await host.settle();
      await host.settle();
      expect(of('answer')).toEqual([REPORT]);
    }
  });

  it('keeps nothing of an anonymous session', async () => {
    const { host, answer, calls, storage, kept } = session('anonymous');
    answer(1);
    await host.settle();
    expect(calls).toEqual([]);
    expect(storage!.getItem(KEYS.history('fr'))).toBeNull();
    expect(kept.saves()).toBe(0);
  });

  it('skips a slot with a question that cannot be asked', async () => {
    const { host, publish, answer, room, of } = session();
    const round = publish(1, 'ask');
    void room.pupil(0).submit(slotKey(1), { summary: 'x', data: { v: 1, id: round.id, n: 1, item: { ...nous, verb: 'nope' }, seed: 1, text: 'x' } });
    answer(2);
    await host.settle();
    expect(of('answer')).toEqual([REPORT]);
  });

  it('does nothing for the board, or without a round', async () => {
    const { answer, room, of } = session();
    const early = together(room.pupil(0), SETTINGS);
    await early.host.settle();
    answer(1);
    const board = together(room.board(), SETTINGS);
    await board.host.settle();
    expect([...of('answer'), ...early.calls, ...board.calls]).toEqual([]);
  });
});
