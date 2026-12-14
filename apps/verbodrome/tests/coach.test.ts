import { describe, expect, it } from 'vitest';
import { COACH, EMPTY_HISTORY, nextQuestion, recall, record, skills, wantsEasy } from '../src/trainer/coach';
import type { Answer, Asked, History } from '../src/trainer/coach';
import { WRONG_TENSE, categoryOf, questionFor } from '../src/trainer/question';
import type { Option } from '../src/trainer/question';
import { buildReport } from '../src/trainer/report';
import { selectionForLevel } from '../src/trainer/selection';
import { DEFAULT_SETTINGS, KEYS, createStore, parseHistory, parseSettings } from '../src/storage/store';
import type { KeyValue } from '../src/storage/local';

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const selection = selectionForLevel('fr', 'g1');
const right = (asked: Asked): Option => asked.question.options.find(option => option.correct)!;
const wrong = (asked: Asked, at = 0): Option => asked.question.options.filter(option => !option.correct)[at]!;
const answer = (ok: boolean, extra: Partial<Answer> = {}): Answer =>
  ({ at: 0, verb: 'parler', tense: 'indicative.present', slot: '1s', ok, ...extra });
const boire = (random = seeded(1)): Asked => ({
  question: questionFor(selection, { verb: 'boire', tense: 'indicative.perfect', slot: '2s' }, random)!, review: null, easy: false,
});

/** Play `rounds` questions, answering with `decide`; returns the final history and what was asked. */
function play(rounds: number, decide: (asked: Asked, history: History) => boolean, seed = 5, start: History = EMPTY_HISTORY) {
  const random = seeded(seed);
  let history = start;
  let previous: Asked | null = null;
  const log: Asked[] = [];
  for (let round = 0; round < rounds; round++) {
    const asked: Asked = nextQuestion(history, selection, previous?.question ?? null, random)!;
    history = record(history, asked, decide(asked, history) ? right(asked) : wrong(asked), random, round);
    log.push(asked);
    previous = asked;
  }
  return { history, log };
}

describe('repeating missed questions', () => {
  it('schedules a miss 4 to 8 questions later, never straight away', () => {
    for (let seed = 1; seed < 30; seed++) {
      const history = record(EMPTY_HISTORY, boire(), wrong(boire()), seeded(seed));
      const gap = history.reviews[0]!.due - history.count;
      expect(gap).toBeGreaterThanOrEqual(4);
      expect(gap).toBeLessThanOrEqual(8);
    }
  });

  it('brings the question back with the earlier wrong card among the options', () => {
    let missedAt = -1;
    const { log, history } = play(14, (_, state) => {
      if (state.count === 0) { missedAt = 0; return false; }
      return true;
    });
    const first = log[0]!.question;
    const back = log.findIndex((asked, at) => at > 0 && asked.review !== null);
    expect(missedAt).toBe(0);
    // 4 to 8 other questions sit in between.
    expect(back - 1).toBeGreaterThanOrEqual(4);
    expect(back - 1).toBeLessThanOrEqual(8);
    expect(log[back]!.question.correct).toBe(first.correct);
    expect(log[back]!.question.options.map(option => option.text)).toContain(log[back]!.review!.pick);
    // Right once: it stays on the list for one more check, 15 questions later.
    expect(history.reviews).toHaveLength(1);
    expect(history.reviews[0]!.stage).toBe(1);
  });

  it('never brings back a typed spelling mistake as a card, but does bring back an accent slip', () => {
    const item = { verb: 'boire', tense: 'indicative.perfect', slot: '2s' };
    const due = (pick: string, kind: string): History => ({
      count: 10, answers: [], reviews: [{ ...item, due: 10, stage: 0, pick, kind, misses: 1 }],
    });
    const typo = nextQuestion(due('tu as bou', 'spelling'), selection, null, seeded(2))!;
    expect(typo.review).not.toBeNull();
    expect(typo.question.options.map(option => option.text)).not.toContain('tu as bou');
    const accent = nextQuestion(due('tu as bû', 'accent-wrong'), selection, null, seeded(2))!;
    expect(accent.question.options.map(option => option.text)).toContain('tu as bû');
  });

  it('marks an answer that was typed', () => {
    const asked = boire();
    expect(record(EMPTY_HISTORY, asked, right(asked), seeded(1), 0, true).answers[0]!.typed).toBe(true);
    expect(record(EMPTY_HISTORY, asked, right(asked), seeded(1), 0).answers[0]).not.toHaveProperty('typed');
  });

  it('clears a question after two right answers and restarts it after a new miss', () => {
    const asked = boire();
    const missed = record(EMPTY_HISTORY, asked, wrong(asked), seeded(2));
    const review = missed.reviews[0]!;
    const once = record(missed, { ...asked, review }, right(asked), seeded(2));
    expect(once.reviews[0]).toMatchObject({ stage: 1, due: once.count + COACH.confirmAfter });
    const twice = record(once, { ...asked, review: once.reviews[0]! }, right(asked), seeded(2));
    expect(twice.reviews).toHaveLength(0);
    const again = record(once, { ...asked, review: once.reviews[0]! }, wrong(asked, 1), seeded(2));
    expect(again.reviews[0]).toMatchObject({ stage: 0, misses: 2 });
  });

  it('asks at most one repeat in three questions', () => {
    const { log } = play(120, () => false, 9);
    for (let at = 0; at < log.length - 2; at++) {
      expect(log.slice(at, at + 3).filter(asked => asked.review).length).toBeLessThanOrEqual(1);
    }
    expect(log.some(asked => asked.review)).toBe(true);
  });

  it('says how this answer compares with the earlier one', () => {
    const asked = boire();
    const [first, second] = [wrong(asked, 0), wrong(asked, 1)];
    const review = record(EMPTY_HISTORY, asked, first, seeded(3)).reviews[0]!;
    expect(recall('fr', null, first)).toBeNull();
    expect(recall('fr', review, right(asked))).toMatchObject({ tone: 'good' });
    expect(recall('fr', review, right(asked))!.text).toContain('koos je hier');
    expect(recall('fr', review, right(asked))!.text).toContain(first.text);
    const typedReview = record(EMPTY_HISTORY, asked, first, seeded(3), 0, true).reviews[0]!;
    expect(recall('fr', typedReview, right(asked))!.text).toContain('typte je hier');
    expect(recall('fr', review, first)!.text).toMatch(/^Exact dezelfde fout als vorige keer/);
    expect(recall('fr', review, { ...second, kind: first.kind })!.text).toMatch(/^Dezelfde soort fout als vorige keer/);
    expect(recall('fr', review, { ...second, kind: 'iets anders' })!.text).toMatch(/^Een andere fout dan vorige keer/);
    expect(recall('fr', { ...review, stage: 1 }, first)!.text).toMatch(/^Vorige keer had je deze juist, nu niet\. Exact dezelfde fout als eerder/);
    expect(recall('fr', { ...review, stage: 1 }, right(asked))!.text).toMatch(/komt niet meer terug/);
    expect(recall('fr', { ...review, misses: 2 }, first)!.text).toMatch(/3e keer fout/);
  });
});

describe('choosing what to ask', () => {
  it('follows recent answers: a skill rises with right answers and falls with wrong ones', () => {
    const good = skills([answer(true), answer(true), answer(true)]).tenses.get('indicative.present')!;
    const bad = skills([answer(true), answer(false), answer(false)]).tenses.get('indicative.present')!;
    expect(good).toMatchObject({ asked: 3, correct: 3 });
    expect(good.level).toBeGreaterThan(0.75);
    expect(bad.level).toBeLessThan(0.4);
  });

  it('asks weak tenses more often than strong ones, without dropping the strong ones', () => {
    const weak = 'indicative.imperfect';
    const { log } = play(600, asked => asked.question.tense.id !== weak, 21);
    const count = (id: string) => log.filter(asked => !asked.review && !asked.easy && asked.question.tense.id === id).length;
    const others = selection.tenses.filter(id => id !== weak).map(count);
    const average = others.reduce((sum, value) => sum + value, 0) / others.length;
    expect(count(weak)).toBeGreaterThan(average * 2);
    expect(Math.min(...others)).toBeGreaterThan(0);
  });

  it('tries every selected tense early on', () => {
    const { log } = play(40, () => true, 4);
    expect(new Set(log.map(asked => asked.question.tense.id)).size).toBe(selection.tenses.length);
  });

  it('serves two easy questions after two misses in a row, then goes back to work', () => {
    expect(wantsEasy([answer(true), answer(false)])).toBe(false);
    expect(wantsEasy([answer(false), answer(false)])).toBe(true);
    expect(wantsEasy([answer(false), answer(false), answer(true, { easy: true })])).toBe(true);
    expect(wantsEasy([answer(false), answer(false), answer(true, { easy: true }), answer(true, { easy: true })])).toBe(false);
    expect(wantsEasy([answer(false), answer(false), answer(false, { easy: true }), answer(false, { easy: true })])).toBe(false);

    // Strong in the présent, then two misses elsewhere.
    const warmUp: History = {
      count: 8, reviews: [],
      answers: [...Array.from({ length: 6 }, () => answer(true)), answer(false, { tense: 'indicative.imperfect' }), answer(false, { tense: 'indicative.perfect' })],
    };
    const easy = nextQuestion(warmUp, selection, null, seeded(8))!;
    expect(easy.easy).toBe(true);
    expect(easy.question.tense.id).toBe('indicative.present');
    expect(easy.question.verb.lemma).toBe('parler');
  });

  it('never repeats the question it just asked and stays inside the selection', () => {
    const { log } = play(300, (_, history) => history.count % 3 !== 0, 13);
    for (let at = 1; at < log.length; at++) {
      const [a, b] = [log[at - 1]!.question, log[at]!.question];
      expect(`${b.verb.lemma}|${b.tense.id}|${b.slot}`).not.toBe(`${a.verb.lemma}|${a.tense.id}|${a.slot}`);
      expect(selection.tenses).toContain(b.tense.id);
      expect(selection.verbs).toContain(b.verb.lemma);
    }
  });

  it('leaves repeats outside the current selection waiting', () => {
    const asked = boire();
    const missed = { ...record(EMPTY_HISTORY, asked, wrong(asked), seeded(2)), count: 50 };
    const lager = selectionForLevel('fr', 'lager');
    for (let seed = 0; seed < 20; seed++) expect(nextQuestion(missed, lager, null, seeded(seed))!.review).toBeNull();
    expect(nextQuestion(missed, selection, null, seeded(1))!.review).not.toBeNull();
  });
});

describe('report', () => {
  it('summarises totals, tenses, and typical mistakes', () => {
    const { history } = play(200, (asked, state) => asked.question.tense.id !== 'indicative.imperfect' && state.count % 7 !== 0, 31);
    const report = buildReport(history, selection, 1000);
    expect(report.answered).toBe(200);
    expect(report.correct).toBe(history.answers.filter(item => item.ok).length);
    expect(report.tenses.map(score => score.tense.id)).toEqual(expect.arrayContaining([...selection.tenses]));
    const imparfait = report.tenses.find(score => score.tense.id === 'indicative.imperfect')!.skill!;
    expect(imparfait.correct).toBe(0);
    expect(report.mistakes.length).toBeGreaterThan(0);
    expect(report.mistakes[0]!.count).toBeGreaterThanOrEqual(report.mistakes.at(-1)!.count);
    expect(report.mistakes.reduce((sum, mistake) => sum + mistake.count, 0)).toBe(200 - report.correct);
    expect(report.mistakes[0]!.examples[0]!.pick).toBe(history.answers.findLast(item => !item.ok && categoryOf(item.kind!) === report.mistakes[0]!.category)!.pick);
    // Every mix-up of two tenses is one category, split into pairs inside.
    const tense = report.mistakes.find(mistake => mistake.category === WRONG_TENSE)!;
    expect(report.mistakes.filter(mistake => mistake.category.startsWith('verward'))).toHaveLength(0);
    expect(tense.groups.reduce((sum, group) => sum + group.count, 0)).toBe(tense.count);
    expect(tense.groups[0]!.label).toMatch(/ ↔ /);
    expect(report.mistakes.find(mistake => mistake.category !== WRONG_TENSE)!.groups).toEqual([]);
    expect(buildReport(EMPTY_HISTORY, selection).answered).toBe(0);
  });

  it('counts how many mistakes of each kind sounded alike', () => {
    const history: History = { ...EMPTY_HISTORY, answers: [
      answer(false, { pick: 'je parles', want: 'je parle', kind: 'person' }),
      answer(false, { pick: 'je parlons', want: 'je parle', kind: 'person' }),
      answer(false, { tense: 'indicative.imperfect', pick: 'je parlai', want: 'je parlais', kind: 'tense:indicative.simple_past' }),
      // A verb that is no longer in the list counts, but not as a sound-alike.
      answer(false, { verb: 'gone', pick: 'x', want: 'y', kind: 'person' }),
    ] };
    const report = buildReport(history, selection, 1000);
    const person = report.mistakes.find(mistake => mistake.category === categoryOf('person'))!;
    expect(person).toMatchObject({ count: 3, alike: 1 });
    expect(person.examples.map(example => [example.pick, example.alike])).toEqual([['x', false], ['je parlons', false], ['je parles', true]]);
    const tense = report.mistakes.find(mistake => mistake.category === WRONG_TENSE)!;
    expect(tense.alike).toBe(1);
    expect(tense.groups.map(group => group.alike)).toEqual([1]);
  });
});

describe('storage', () => {
  function memory(initial: Record<string, string> = {}): KeyValue & { data: Map<string, string> } {
    const data = new Map(Object.entries(initial));
    return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); }, removeItem: key => { data.delete(key); } };
  }

  it('keeps settings, progress and history apart and reads them back', () => {
    const storage = memory();
    const store = createStore(storage);
    const { history } = play(12, (_, state) => state.count % 2 === 0);
    const settings = { ...DEFAULT_SETTINGS, selections: { fr: selection }, welcomed: true, mode: 'typing' as const };
    store.saveSettings(settings);
    store.saveProgress('fr', { xp: 120, best: 7 });
    store.saveHistory('fr', history);
    expect([...storage.data.keys()].sort()).toEqual([KEYS.history('fr'), KEYS.progress, KEYS.settings]);
    const again = createStore(storage);
    expect(again.loadSettings()).toEqual(settings);
    expect(again.loadProgress('fr')).toEqual({ xp: 120, best: 7 });
    expect(again.loadHistory('fr')).toEqual(history);
    again.clearResults('fr');
    expect(again.loadHistory('fr')).toEqual(EMPTY_HISTORY);
    expect(again.loadProgress('fr')).toEqual({ xp: 0, best: 0 });
    expect(again.loadSettings().welcomed).toBe(true);
  });

  it('carries the first version over once', () => {
    const storage = memory({
      'fr-conj-v1': '{"xp":50,"best":3}',
      'verbodrome-traject-v1': JSON.stringify(selection),
      'verbodrome-welkom-v1': 'true',
    });
    const store = createStore(storage);
    expect(store.loadSettings()).toEqual({ ...DEFAULT_SETTINGS, selections: { fr: selection }, welcomed: true });
    expect(store.loadProgress('fr')).toEqual({ xp: 50, best: 3 });
    expect(storage.data.has('fr-conj-v1')).toBe(false);
  });

  it('moves what the French-only version kept under French, once', () => {
    const { history } = play(6, () => true);
    const storage = memory({
      'verbodrome:v2:settings': JSON.stringify({ selection: { verbs: selection.verbs, tenses: selection.tenses }, welcomed: true, mode: 'typing' }),
      'verbodrome:v2:progress': '{"xp":310,"best":12}',
      'verbodrome:v2:history': JSON.stringify(history),
    });
    const store = createStore(storage);
    expect(store.loadSettings()).toEqual({ ...DEFAULT_SETTINGS, selections: { fr: selection }, welcomed: true, mode: 'typing' });
    expect(store.loadProgress('fr')).toEqual({ xp: 310, best: 12 });
    expect(store.loadHistory('fr')).toEqual(history);
    expect([...storage.data.keys()].filter(key => key.includes(':v2:'))).toEqual([]);
    // A second start finds nothing left to move and leaves the new documents alone.
    store.saveProgress('fr', { xp: 320, best: 12 });
    expect(createStore(storage).loadProgress('fr')).toEqual({ xp: 320, best: 12 });
  });

  it('keeps results apart per language', () => {
    const store = createStore(memory());
    store.saveProgress('fr', { xp: 100, best: 5 });
    store.saveProgress('es', { xp: 40, best: 2 });
    store.saveHistory('es', play(3, () => true).history);
    expect(store.loadProgress('fr')).toEqual({ xp: 100, best: 5 });
    expect(store.loadProgress('de')).toEqual({ xp: 0, best: 0 });
    store.clearResults('fr');
    expect(store.loadProgress('fr')).toEqual({ xp: 0, best: 0 });
    expect(store.loadProgress('es')).toEqual({ xp: 40, best: 2 });
    expect(store.loadHistory('es').count).toBe(3);
  });

  it('keeps the language, the theme and the learner\'s own verbs, and drops what it cannot read', () => {
    const own = { lemma: 'danser', nl: { infinitive: 'dansen' } };
    const parsed = parseSettings({
      language: 'es', theme: 'dark', welcomed: true,
      own: { fr: [own, { lemma: 'x' }, 'nonsense'], xx: [own] },
      selections: { fr: { verbs: ['danser', 'être', 'nope'], tenses: ['indicative.present', 'x.y'] }, es: 'garbage', it: { verbs: [1], tenses: [] } },
      lastBackground: { fr: 'paris-dusk', de: 7 },
    });
    expect(parsed).toEqual({
      language: 'es', theme: 'dark', welcomed: true, mode: 'cards',
      own: { fr: [own] },
      // Kept as stored: what no longer exists is dropped when the language is practised (see sanitize).
      selections: { fr: { language: 'fr', verbs: ['danser', 'être', 'nope'], tenses: ['indicative.present', 'x.y'] } },
      lastBackground: { fr: 'paris-dusk' },
    });
    expect(parseSettings({ language: 'nl', theme: 'pink' })).toMatchObject({ language: 'fr', theme: 'system' });
    // Left as found for the tests that follow.
    parseSettings(null);
  });

  it('remembers how the learner answers, multiple choice unless typing was chosen', () => {
    expect(parseSettings({ welcomed: true }).mode).toBe('cards');
    expect(parseSettings({ welcomed: true, mode: 'typing' }).mode).toBe('typing');
    expect(parseSettings({ welcomed: true, mode: 'voice' }).mode).toBe('cards');
  });

  it('reads the kinds of mistake of an older log as ids', () => {
    const old = parseHistory({
      count: 3,
      answers: [answer(false, { pick: 'je parlais', want: 'je parle', kind: 'tijd:indicative.imperfect' }), answer(false, { pick: 'je parles', want: 'je parle', kind: 'persoon' }), answer(false, { pick: 'je parlé', want: 'je parle', kind: 'verkeerde uitgang' })],
      reviews: [{ verb: 'parler', tense: 'indicative.present', slot: '1s', due: 9, stage: 0, pick: 'je parlé', kind: 'accent vergeten', misses: 1 }],
    });
    expect(old.answers.map(item => item.kind)).toEqual(['tense:indicative.imperfect', 'person', 'ending']);
    expect(old.reviews[0]!.kind).toBe('accent-missing');
    // What is an id already stays one, and so does a kind this version does not know.
    expect(parseHistory({ count: 1, answers: [answer(false, { pick: 'x', want: 'y', kind: 'auxiliary' }), answer(false, { pick: 'x', want: 'y', kind: 'iets nieuws' })], reviews: [] }).answers.map(item => item.kind)).toEqual(['auxiliary', 'iets nieuws']);
    expect(categoryOf('ending')).toBe('verkeerde uitgang');
    expect(categoryOf('tense:indicative.imperfect')).toBe(WRONG_TENSE);
    expect([WRONG_TENSE, categoryOf('person')]).toEqual(['verkeerde tijd', 'verkeerde persoon']);
  });

  it('keeps the typed mark in the answer log and review list', () => {
    expect(parseHistory({ count: 1, answers: [answer(true, { typed: true })], reviews: [] }).answers[0]!.typed).toBe(true);
    expect(parseHistory({ count: 1, answers: [{ ...answer(true), typed: 'yes' }], reviews: [] }).answers[0]).not.toHaveProperty('typed');
    const parsedReview = parseHistory({
      count: 1, answers: [],
      reviews: [{ verb: 'parler', tense: 'indicative.present', slot: '1s', due: 5, stage: 0, pick: 'je parles', kind: 'person', misses: 1, typed: true }],
    }).reviews[0]!;
    expect(parsedReview.typed).toBe(true);
  });

  it('does not repeat a single-slot tense back to back when another tense is selected', () => {
    const narrow = { language: 'fr' as const, verbs: ['être'], tenses: ['gerund.present', 'indicative.present'] };
    const gerund = questionFor(narrow, { verb: 'être', tense: 'gerund.present', slot: '-' })!;
    for (let seed = 1; seed <= 25; seed++) {
      const next = nextQuestion(EMPTY_HISTORY, narrow, gerund, seeded(seed))!;
      expect(`${next.question.tense.id}|${next.question.slot}`).not.toBe('gerund.present|-');
    }
  });

  it('survives damaged or missing storage', () => {
    expect(parseHistory('nonsense')).toEqual(EMPTY_HISTORY);
    expect(parseHistory({ count: 1, answers: [{ verb: 'parler' }, answer(true)], reviews: [{}] }))
      .toEqual({ count: 1, answers: [answer(true)], reviews: [] });
    const broken = createStore(memory({ [KEYS.history('fr')]: '{not json', [KEYS.settings]: '[]', [KEYS.progress]: '"x"' }));
    expect(broken.loadHistory('fr')).toEqual(EMPTY_HISTORY);
    expect(broken.loadProgress('fr')).toEqual({ xp: 0, best: 0 });
    expect(broken.loadSettings()).toEqual(DEFAULT_SETTINGS);
    const none = createStore(null);
    none.saveProgress('fr', { xp: 1, best: 1 });
    expect(none.loadProgress('fr')).toEqual({ xp: 0, best: 0 });
  });
});
