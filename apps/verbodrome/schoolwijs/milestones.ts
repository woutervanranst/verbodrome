import type { Lang } from '../src/config/languages';
import { defaultLevel, tensesForLevel } from '../src/trainer/selection';
import { milestoneKey, skillKey } from './keys';

/** What a pupil reached, and what counts towards the rest. Schoolwijs hears of each milestone once. */
export interface Milestones {
  readonly reached: readonly string[];
  /** The last answers per tense, oldest first: `1` for right, `0` for wrong. */
  readonly recent: Readonly<Record<string, string>>;
  /** The different verbs answered right per language, until there are enough. */
  readonly verbs: Readonly<Record<string, readonly string[]>>;
}

export interface Answered {
  readonly language: Lang;
  readonly verb: string;
  readonly tense: string;
  readonly correct: boolean;
  /** A missed question that has now been answered right both times it came back. */
  readonly cleared: boolean;
  /** Tenses eligible for mastery milestones in the active variant. Defaults to the language's default level. */
  readonly masteryTenses?: readonly string[];
}

interface Outcome { readonly milestones: Milestones; readonly earned: readonly string[] }

const VERBS = 5;
const WINDOW = 10;
const MASTERED = 9;

export const NO_MILESTONES: Milestones = { reached: [], recent: {}, verbs: {} };

function reach(milestones: Milestones, ids: readonly string[]): Outcome {
  const earned = ids.filter(id => !milestones.reached.includes(id));
  return { earned, milestones: earned.length ? { ...milestones, reached: [...milestones.reached, ...earned] } : milestones };
}

export function afterAnswer(before: Milestones, { language, verb, tense, correct, cleared, masteryTenses }: Answered): Outcome {
  const ids: string[] = [];
  let { recent, verbs } = before;

  const start = milestoneKey(language, 'start');
  if (correct && !before.reached.includes(start)) {
    const known = [...new Set([...verbs[language] ?? [], verb])];
    if (known.length >= VERBS) ids.push(start);
    verbs = { ...verbs, [language]: known };
  }

  const mastery = skillKey(language, tense);
  const eligible = masteryTenses ?? tensesForLevel(language, defaultLevel(language));
  if (eligible.includes(tense) && !before.reached.includes(mastery)) {
    const results = ((recent[mastery] ?? '') + (correct ? '1' : '0')).slice(-WINDOW);
    if (results.length === WINDOW && results.replaceAll('0', '').length >= MASTERED) ids.push(mastery);
    recent = { ...recent, [mastery]: results };
  }

  if (correct && cleared) ids.push(milestoneKey(language, 'fixed'));
  return reach({ ...before, recent, verbs }, ids);
}

export const afterRound = (before: Milestones, language: Lang, flawless: boolean): Outcome =>
  reach(before, flawless ? [milestoneKey(language, 'flawless')] : []);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');

/** What was saved, with everything damaged dropped. */
export function parseMilestones(value: unknown): Milestones {
  const stored = isRecord(value) ? value : {};
  const entries = <T>(part: unknown, valid: (item: unknown) => item is T): Record<string, T> =>
    Object.fromEntries(Object.entries(isRecord(part) ? part : {}).filter((entry): entry is [string, T] => valid(entry[1])));
  return {
    reached: isTexts(stored.reached) ? stored.reached : [],
    recent: entries(stored.recent, (item): item is string => typeof item === 'string'),
    verbs: entries(stored.verbs, isTexts),
  };
}
