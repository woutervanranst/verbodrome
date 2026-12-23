/**
 * What the board (digibord) and a pupil (leerling) agree on in a live session. The board publishes
 * one `Round`; every device builds the same question from it, and a pupil sends only the text of the answer.
 */
import { APP } from '../src/config/app';
import type { Lang } from '../src/config/languages';
import { verbBy } from '../src/config/verbs';
import type { AnswerMode } from '../src/storage/store';
import { formAt, verbForms } from '../src/trainer/forms';
import { askable, canAsk, kindLabel, personInText, questionFor } from '../src/trainer/question';
import type { Option, Question, Random, Selection } from '../src/trainer/question';
import { mark } from '../src/trainer/rich';
import type { Marked } from '../src/trainer/rich';
import { seeded } from '../src/trainer/seeded';
import { classify, isAccepted, SPELLING } from '../src/trainer/typed';
import type { Live, LiveChoice, Participant } from './sdk';

export interface Practice {
  readonly selection: Selection;
  readonly mode: AnswerMode;
  readonly length: number;
}

export interface Item {
  readonly verb: string;
  readonly tense: string;
  readonly slot: string;
}

/** Right answers, and given answers. */
export type Score = readonly [right: number, given: number];

export interface Round {
  readonly v: 1;
  /** Eight characters, new for each session. */
  readonly id: string;
  /** From 1. */
  readonly n: number;
  readonly item: Item;
  /** 0 to 2^32 - 1. */
  readonly seed: number;
  readonly phase: 'ask' | 'shown' | 'end';
  /** Of the questions before this one, and of this one too in the phase `end`. */
  readonly score: { readonly all: Score; readonly groups: Readonly<Record<string, Score>> };
  /** The last 40 items as `verb|tense|slot`, this one included. */
  readonly recent: readonly string[];
}

/** What a pupil sends. With the item and the seed, the own device can still log the answer after the board went on. */
export interface Sent {
  readonly v: 1;
  readonly id: string;
  readonly n: number;
  readonly item: Item;
  readonly seed: number;
  readonly text: string;
}

export const ROUND = 'round';
export const SLOTS = 40;
export const MAX_TEXT = 60;

const RECENT = 40;
/** Fewer answers than this would tell what one pupil gave. */
const GROUP_ANSWERS = 3;
const ID_LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Dutch, because Schoolwijs shows the key to the teacher. */
export const slotKey = (n: number): string => `Vraag ${(n - 1) % SLOTS + 1}`;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isWhole = (value: unknown, from: number): value is number => Number.isInteger(value) && (value as number) >= from;
const isSeed = (value: unknown): value is number => isWhole(value, 0) && value < 2 ** 32;
const isItem = (value: unknown): value is Item => isRecord(value)
  && typeof value.verb === 'string' && typeof value.tense === 'string' && typeof value.slot === 'string';
const isScore = (value: unknown): value is Score =>
  Array.isArray(value) && value.length === 2 && value.every(number => isWhole(number, 0));

export function parseRound(value: unknown): Round | null {
  if (!isRecord(value)) return null;
  const { v, id, n, item, seed, phase, score, recent } = value;
  const whole = v === 1 && typeof id === 'string' && id.length === 8 && isWhole(n, 1) && isItem(item) && isSeed(seed)
    && (phase === 'ask' || phase === 'shown' || phase === 'end')
    && isRecord(score) && isScore(score.all) && isRecord(score.groups) && Object.values(score.groups).every(isScore)
    && Array.isArray(recent) && recent.every(key => typeof key === 'string');
  return whole ? value as unknown as Round : null;
}

let last: { readonly key: string; readonly question: Question | null } | null = null;

export function questionOf(asked: Pick<Round, 'item' | 'seed'>, practice: Practice): Question | null {
  const key = JSON.stringify([practice.selection, asked.item, asked.seed]);
  if (last?.key !== key) {
    last = { key, question: questionFor(practice.selection, asked.item, seeded(asked.seed), APP.optionCount) };
  }
  return last.question;
}

/** Composes the accents, and drops the marks that are left: a stack of them can cover the board. */
const composed = (text: string): string => text.normalize('NFC').replace(/\p{M}/gu, '');

export function cleanText(text: string): string {
  const clean = composed(text).replace(/[\p{Cc}\p{Surrogate}]/gu, '').trim().slice(0, MAX_TEXT);
  // The cut can leave half of a character.
  return clean.replace(/\p{Surrogate}/gu, '');
}

export function judge(question: Question, text: string, practice: Practice): Option {
  const card = practice.mode === 'cards' ? question.options.find(option => option.text === text) : undefined;
  return card ?? classify(question, text, practice.selection.tenses);
}

export function choiceOf(round: Round, question: Question, text: string, practice: Practice): LiveChoice {
  const answer = cleanText(text);
  const option = judge(question, answer, practice);
  const verdict = option.correct ? 'juist' : kindLabel(practice.selection.language, option.kind);
  const data: Sent = { v: 1, id: round.id, n: round.n, item: round.item, seed: round.seed, text: answer };
  return { summary: `${question.prompt}: ${answer} · ${verdict}`, data };
}

/** The answer to this round in a slot, or null when there is none that is usable. */
export function answerIn(slot: Participant['slot'], round: Pick<Round, 'id' | 'n'>): Sent | null {
  // A slot holds whatever a device put in it.
  const data: unknown = (slot[slotKey(round.n)] as Partial<LiveChoice> | null | undefined)?.data;
  if (!isRecord(data) || data.v !== 1 || data.id !== round.id || data.n !== round.n) return null;
  const { item, seed, text } = data;
  if (typeof text !== 'string' || text.length > MAX_TEXT || !isItem(item) || !isSeed(seed)) return null;
  // A slot can bypass `cleanText`.
  const read = composed(text);
  return read ? { ...data as unknown as Sent, text: read } : null;
}

export interface Mistake {
  readonly kind: string;
  readonly count: number;
  /** The most given answer. Null for a spelling mistake: that can be any text. */
  readonly example: Option | null;
  readonly exampleCount: number;
}

export interface Result {
  readonly right: number;
  readonly given: number;
  readonly mistake: Mistake | null;
}

export interface Standing {
  readonly group: number;
  readonly percent: number | null;
}

export interface Board {
  /** 'none' before the start, 'broken' for a round that cannot be shown. */
  round(): Round | 'none' | 'broken';
  question(): Question | null;
  ready(): { readonly done: number; readonly of: number };
  /** Of this question, only after `show`. */
  result(): Result | null;
  score(): Score;
  /** By number while playing, by percentage in the phase `end`. */
  standings(): readonly Standing[];
  start(): Promise<void>;
  show(): Promise<void>;
  next(wish: 'similar' | 'any'): Promise<void>;
  end(): Promise<void>;
}

const byCodePoint = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;

/** The kind with the most answers; then the one with the most equal answers; then the first in code-point order. */
function mostCommon(wrong: readonly Option[]): Mistake | null {
  const kinds = new Map<string, Map<string, { readonly option: Option; count: number }>>();
  for (const option of wrong) {
    const texts = kinds.get(option.kind) ?? new Map();
    kinds.set(option.kind, texts);
    const same = texts.get(option.text);
    if (same) same.count++; else texts.set(option.text, { option, count: 1 });
  }
  const [top] = [...kinds].map(([kind, texts]) => {
    const [example] = [...texts.values()].sort((a, b) => b.count - a.count || byCodePoint(a.option.text, b.option.text));
    return { kind, count: [...texts.values()].reduce((sum, text) => sum + text.count, 0), example: example! };
  }).sort((a, b) => b.count - a.count || b.example.count - a.example.count || byCodePoint(a.kind, b.kind));
  if (!top) return null;
  const quoted = top.kind !== SPELLING;
  return {
    kind: top.kind, count: top.count,
    example: quoted ? top.example.option : null, exampleCount: quoted ? top.example.count : 0,
  };
}

const keyOf = ({ verb, tense, slot }: Item): string => `${verb}|${tense}|${slot}`;

export function createBoard(live: Live, practice: Practice, random: Random = Math.random): Board {
  const { language, verbs, tenses } = practice.selection;
  let items: readonly Item[] | null = null;
  const allItems = (): readonly Item[] => items ??= verbs.flatMap(lemma => {
    const verb = verbBy(language, lemma);
    return verb ? askable(verb, new Set(tenses)).map(form => ({ verb: lemma, tense: form.tense.id, slot: form.slot })) : [];
  });

  const round = (): Round | 'none' | 'broken' => {
    const value = live.state()[ROUND];
    if (value === undefined) return 'none';
    const parsed = parseRound(value);
    return parsed && questionOf(parsed, practice) ? parsed : 'broken';
  };
  const current = (): Round | null => {
    const now = round();
    return typeof now === 'string' ? null : now;
  };
  const question = (): Question | null => {
    const now = current();
    return now && questionOf(now, practice);
  };

  const answers = (now: Round) => live.participants().map(participant =>
    ({ participant, sent: answerIn(participant.slot, now) }));

  // Each different text is judged once per question.
  let judged: { readonly question: Question; readonly options: Map<string, Option> } | null = null;
  const optionOf = (asked: Question, text: string): Option => {
    if (judged?.question !== asked) judged = { question: asked, options: new Map() };
    let option = judged.options.get(text);
    if (!option) judged.options.set(text, option = judge(asked, text, practice));
    return option;
  };

  const marked = (now: Round) => {
    const asked = questionOf(now, practice)!;
    return answers(now).flatMap(({ participant, sent }) =>
      sent ? [{ group: participant.group, option: optionOf(asked, sent.text) }] : []);
  };

  /** The score of the round, with the question on the screen when its answer is shown and not yet counted. */
  const totals = (now: Round): Round['score'] => {
    if (now.phase !== 'shown') return now.score;
    let all = now.score.all;
    const groups: Record<string, Score> = { ...now.score.groups };
    for (const { group, option } of marked(now)) {
      const add = ([right, given]: Score): Score => [right + (option.correct ? 1 : 0), given + 1];
      all = add(all);
      if (group !== null) groups[group] = add(groups[group] ?? [0, 0]);
    }
    return { all, groups };
  };

  const draw = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;

  /** Another item than the last, and not one of the recent ones while something else is left. */
  const pick = (before: Round | null, wish: 'similar' | 'any'): Item | null => {
    let pool = allItems();
    if (before) {
      const { item } = before;
      const others = pool.filter(other => keyOf(other) !== keyOf(item));
      const sameTense = others.filter(other => other.tense === item.tense);
      const otherVerb = sameTense.filter(other => other.verb !== item.verb);
      const wished = wish === 'similar' ? (otherVerb.length ? otherVerb : sameTense) : others;
      if (wished.length) pool = wished;
    }
    const fresh = pool.filter(item => !before?.recent.includes(keyOf(item)));
    const from = fresh.length ? fresh : pool;
    return from.length ? draw(from) : null;
  };

  const ask = async (before: Round | null, wish: 'similar' | 'any'): Promise<void> => {
    const item = pick(before, wish);
    if (!item) return;
    const next: Round = {
      v: 1,
      id: before?.id ?? Array.from({ length: 8 }, () => draw([...ID_LETTERS])).join(''),
      n: (before?.n ?? 0) + 1,
      item,
      seed: Math.floor(random() * 2 ** 32),
      phase: 'ask',
      score: before ? totals(before) : { all: [0, 0], groups: {} },
      recent: [...before?.recent ?? [], keyOf(item)].slice(-RECENT),
    };
    await live.publish(ROUND, next);
  };

  return {
    round,
    question,
    ready() {
      const now = current();
      const each = live.participants().map(participant => ({
        done: now !== null && answerIn(participant.slot, now) !== null, online: participant.online,
      }));
      return { done: each.filter(one => one.done).length, of: each.filter(one => one.done || one.online).length };
    },
    result() {
      const now = current();
      if (now?.phase !== 'shown') return null;
      const options = marked(now).map(one => one.option);
      const wrong = options.filter(option => !option.correct);
      return { right: options.length - wrong.length, given: options.length, mistake: mostCommon(wrong) };
    },
    score() {
      const now = current();
      return now ? totals(now).all : [0, 0];
    },
    standings() {
      const now = current();
      if (!now) return [];
      const scores = totals(now).groups;
      const numbers = new Set([
        ...Object.keys(scores).map(Number),
        ...live.participants().flatMap(participant => participant.group ?? []),
      ]);
      const standings = [...numbers].sort((a, b) => a - b).map(group => {
        const [right, given] = scores[group] ?? [0, 0];
        return { group, percent: given >= GROUP_ANSWERS ? Math.round(100 * right / given) : null };
      });
      // The sort is stable: equal percentages stay in the order of their number.
      return now.phase === 'end' ? standings.sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1)) : standings;
    },
    async start() {
      if (round() === 'none') await ask(null, 'any');
    },
    async show() {
      const now = current();
      if (now?.phase === 'ask') await live.publish(ROUND, { ...now, phase: 'shown' });
    },
    async next(wish) {
      const now = current();
      // A question leaves `ask` only through `show`: the log and the own score count on that.
      if (now && now.phase !== 'ask') await ask(now, wish);
    },
    async end() {
      const now = current();
      if (now?.phase === 'shown') await live.publish(ROUND, { ...now, phase: 'end', score: totals(now) });
    },
  };
}

export type Step =
  | { readonly at: 'waiting' } | { readonly at: 'broken' }
  | { readonly at: 'ask' | 'missed'; readonly round: Round; readonly question: Question }
  | { readonly at: 'sent' | 'shown'; readonly round: Round; readonly question: Question; readonly text: string; readonly option: Option }
  | { readonly at: 'end'; readonly score: Score | null };

/**
 * What `judge` says of an answer, mostly without building the cards: that takes seconds for 40
 * questions on an old iPad. Null for a question that cannot be asked.
 */
function isRight({ item, seed, text }: Sent, practice: Practice): boolean | null {
  const { language, verbs, tenses } = practice.selection;
  const verb = verbs.includes(item.verb) ? verbBy(language, item.verb) : undefined;
  const target = verb && formAt(verbForms(verb), item.tense, item.slot);
  // One form only: `askable` looks for a Dutch prompt for every form of the verb.
  if (!target || !canAsk(verb, new Set(tenses), target)) return null;
  if (!isAccepted(language, target.accepted, text)) return false;
  // Latin compares without length marks, and a wrong card can differ from the right form in those only.
  if (practice.mode === 'typing' || target.accepted.includes(text)) return true;
  return judge(questionOf({ item, seed }, practice)!, text, practice).correct;
}

let lastScore: { readonly key: string; readonly score: Score } | null = null;

/** From the own slot. Null when the first answers are overwritten. */
function ownScore(slot: Participant['slot'], round: Round, practice: Practice): Score | null {
  if (round.n > SLOTS) return null;
  const answers = Array.from({ length: round.n }, (_, at) => answerIn(slot, { id: round.id, n: at + 1 }))
    .filter(sent => sent !== null);
  const key = JSON.stringify([practice.selection, practice.mode, answers]);
  if (lastScore?.key !== key) {
    let right = 0, given = 0;
    for (const sent of answers) {
      const correct = isRight(sent, practice);
      if (correct === null) continue;
      given++;
      if (correct) right++;
    }
    lastScore = { key, score: [right, given] };
  }
  return lastScore.score;
}

/** What the screen of a pupil shows now. */
export function stepOf(live: Live, practice: Practice): Step {
  const value = live.state()[ROUND];
  if (value === undefined) return { at: 'waiting' };
  const round = parseRound(value);
  if (!round) return { at: 'broken' };
  if (round.phase === 'end') return { at: 'end', score: ownScore(live.slot(), round, practice) };
  const question = questionOf(round, practice);
  if (!question) return { at: 'broken' };
  const sent = answerIn(live.slot(), round);
  if (!sent) return { at: round.phase === 'ask' ? 'ask' : 'missed', round, question };
  return {
    at: round.phase === 'ask' ? 'sent' : 'shown', round, question,
    text: sent.text, option: judge(question, sent.text, practice),
  };
}

export function mistakeText(mistake: Mistake, mode: AnswerMode, language: Lang): Marked {
  const { kind, count, example, exampleCount } = mistake;
  const one = count === 1;
  const who = `${count} ${one ? 'leerling' : 'leerlingen'}`;
  if (!example) return `${who} ${one ? 'maakte' : 'maakten'} een spelfout.`;
  const label = kindLabel(language, kind);
  if (exampleCount < count) {
    return `${who}: ${label}. ${exampleCount > 1 ? `Het vaakst: ${mark(example.text)} (${exampleCount})` : `Bijvoorbeeld: ${mark(example.text)}`}.`;
  }
  const verb = mode === 'typing' ? (one ? 'typte' : 'typten') : (one ? 'koos' : 'kozen');
  const whose = example.person ? `, vorm van ${personInText(example.person)}` : '';
  return `${who} ${verb} ${mark(example.text)}: ${label}${whose}.`;
}
