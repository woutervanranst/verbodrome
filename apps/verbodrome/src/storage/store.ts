import { COACH, EMPTY_HISTORY } from '../trainer/coach';
import type { Answer, History, Review } from '../trainer/coach';
import { isLang, LANGS } from '../config/languages';
import type { Lang } from '../config/languages';
import { setOwnVerbs } from '../config/verbs';
import type { OwnVerb } from '../config/verbs';
import { canonicalKind } from '../trainer/kinds';
import type { Selection } from '../trainer/question';
import { browserStorage, read, remove, write } from './local';
import type { KeyValue } from './local';

/**
 * Everything verbodrome remembers on this device, under one versioned prefix:
 *
 *   verbodrome:v3:settings        the language, the theme, how the learner answers, and per language
 *                                 what they chose to practise and the verbs they added themselves
 *   verbodrome:v3:progress        XP and record streak, per language
 *   verbodrome:v3:history:<lang>  the answer log and the questions waiting to be repeated, per language
 *
 * Each document is validated when read, so a damaged or outdated value falls
 * back to its default instead of breaking the app. To change a shape, bump the
 * version and add a migration next to `migrateV2`.
 */
const PREFIX = 'verbodrome:v3';
export const KEYS = {
  settings: `${PREFIX}:settings`,
  progress: `${PREFIX}:progress`,
  history: (language: Lang): string => `${PREFIX}:history:${language}`,
} as const;

/** Keys of the second version: French only, one document per concern. */
const V2 = { settings: 'verbodrome:v2:settings', progress: 'verbodrome:v2:progress', history: 'verbodrome:v2:history' } as const;
/** Keys of the first version: loose values, one per concern. */
const V1 = { stats: 'fr-conj-v1', selection: 'verbodrome-traject-v1', welcomed: 'verbodrome-welkom-v1' } as const;

/** How the learner answers: pick one of the cards (multiple choice), or type the form. */
export type AnswerMode = 'cards' | 'typing';
/** Light or dark, or whatever the device is set to. */
export type Theme = 'system' | 'light' | 'dark';

export interface Settings {
  /** The language that is practised. */
  readonly language: Lang;
  readonly theme: Theme;
  /** False on the very first visit, when the picker opens by itself. */
  readonly welcomed: boolean;
  readonly mode: AnswerMode;
  /** What the learner chose to practise, per language; a language without one starts from its default level. */
  readonly selections: Readonly<Partial<Record<Lang, Selection>>>;
  /** The verbs the learner added, per language. */
  readonly own: Readonly<Partial<Record<Lang, readonly OwnVerb[]>>>;
  /** The picture shown last, per language, so the next launch shows another. */
  readonly lastBackground: Readonly<Partial<Record<Lang, string>>>;
}

export const DEFAULT_SETTINGS: Settings = { language: 'fr', theme: 'system', welcomed: false, mode: 'cards', selections: {}, own: {}, lastBackground: {} };

export interface Progress {
  readonly xp: number;
  readonly best: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const count = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

const list = <T>(value: unknown, parse: (item: unknown) => T | null): T[] =>
  Array.isArray(value) ? value.map(parse).filter((item): item is T => item !== null) : [];

const HINTS = ['separablePrefix', 'inseparablePrefix', 'auxiliary', 'classHint'] as const;

function parseOwnVerb(value: unknown): OwnVerb | null {
  if (!isRecord(value) || !text(value.lemma) || !isRecord(value.nl) || !text(value.nl.infinitive)) return null;
  const nl = value.nl;
  return {
    lemma: value.lemma,
    nl: {
      infinitive: nl.infinitive as string,
      ...(text(nl.complement) ? { complement: nl.complement } : {}),
      ...(text(nl.tail) ? { tail: nl.tail } : {}),
      ...(nl.reflexive === true ? { reflexive: true } : {}),
      ...Object.fromEntries(HINTS.filter(hint => text(nl[hint])).map(hint => [hint, nl[hint]])),
    },
  };
}

export const parseOwnVerbs = (value: unknown): OwnVerb[] => list(value, parseOwnVerb);

const strings = (value: unknown): string[] | null =>
  Array.isArray(value) && value.every(item => typeof item === 'string') ? value : null;

/**
 * The stored settings, with everything unknown dropped. The learner's own verbs are registered
 * with the verb lists on the way. A stored selection is kept as written: whether its verbs and
 * tenses still exist is checked with `sanitize` when its language is practised, because that
 * needs the language's pack.
 */
export function parseSettings(value: unknown): Settings {
  const stored = isRecord(value) ? value : {};
  const ownStored = isRecord(stored.own) ? stored.own : {};
  const selectionsStored = isRecord(stored.selections) ? stored.selections : {};
  const lastStored = isRecord(stored.lastBackground) ? stored.lastBackground : {};
  const own: Partial<Record<Lang, readonly OwnVerb[]>> = {};
  const selections: Partial<Record<Lang, Selection>> = {};
  const lastBackground: Partial<Record<Lang, string>> = {};
  for (const language of LANGS) {
    const verbs = parseOwnVerbs(ownStored[language]);
    setOwnVerbs(language, verbs);
    if (verbs.length) own[language] = verbs;
    const selection = selectionsStored[language];
    const chosen = isRecord(selection) ? { verbs: strings(selection.verbs), tenses: strings(selection.tenses) } : null;
    if (chosen?.verbs && chosen.tenses) selections[language] = { language, verbs: chosen.verbs, tenses: chosen.tenses };
    const last = lastStored[language];
    if (text(last)) lastBackground[language] = last;
  }
  return {
    language: isLang(stored.language) ? stored.language : DEFAULT_SETTINGS.language,
    theme: stored.theme === 'light' || stored.theme === 'dark' ? stored.theme : 'system',
    welcomed: stored.welcomed === true,
    mode: stored.mode === 'typing' ? 'typing' : 'cards',
    selections, own, lastBackground,
  };
}

export function parseProgress(value: unknown): Progress {
  return isRecord(value) ? { xp: count(value.xp), best: count(value.best) } : { xp: 0, best: 0 };
}

function parseAnswer(value: unknown): Answer | null {
  if (!isRecord(value) || !text(value.verb) || !text(value.tense) || !text(value.slot) || typeof value.ok !== 'boolean') return null;
  return {
    at: count(value.at), verb: value.verb, tense: value.tense, slot: value.slot, ok: value.ok,
    ...(text(value.pick) ? { pick: value.pick } : {}),
    ...(text(value.want) ? { want: value.want } : {}),
    ...(text(value.kind) ? { kind: canonicalKind(value.kind) } : {}),
    ...(value.review === true ? { review: true } : {}),
    ...(value.easy === true ? { easy: true } : {}),
    ...(value.typed === true ? { typed: true } : {}),
  };
}

function parseReview(value: unknown): Review | null {
  if (!isRecord(value) || !text(value.verb) || !text(value.tense) || !text(value.slot) || !text(value.pick) || !text(value.kind)) return null;
  return {
    verb: value.verb, tense: value.tense, slot: value.slot, due: count(value.due),
    stage: value.stage === 1 ? 1 : 0, pick: value.pick, kind: canonicalKind(value.kind), misses: Math.max(1, count(value.misses)),
    ...(value.typed === true ? { typed: true } : {}),
  };
}

export function parseHistory(value: unknown): History {
  if (!isRecord(value)) return EMPTY_HISTORY;
  const answers = list(value.answers, parseAnswer).slice(-COACH.maxAnswers);
  return { count: Math.max(count(value.count), answers.length), answers, reviews: list(value.reviews, parseReview) };
}

export interface Store {
  loadSettings(): Settings;
  saveSettings(settings: Settings): void;
  loadProgress(language: Lang): Progress;
  saveProgress(language: Lang, progress: Progress): void;
  loadHistory(language: Lang): History;
  saveHistory(language: Lang, history: History): void;
  /** Forget the results of one language (progress and history); what the learner chose to practise stays. */
  clearResults(language: Lang): void;
}

/** Carry the first version's values over to the second, once, and remove them. */
function migrateV1(storage: KeyValue | null): void {
  if (!storage || storage.getItem(V2.settings) !== null || storage.getItem(KEYS.settings) !== null) return;
  const selection = read(storage, V1.selection);
  const welcomed = read(storage, V1.welcomed);
  const stats = read(storage, V1.stats);
  if (selection === null && welcomed === null && stats === null) return;
  write(storage, V2.settings, { selection, welcomed: welcomed === true, mode: 'cards' });
  write(storage, V2.progress, parseProgress(stats));
  for (const key of Object.values(V1)) remove(storage, key);
}

/** The second version knew French only: its choices, progress and history become the French ones. */
function migrateV2(storage: KeyValue | null): void {
  if (!storage || storage.getItem(KEYS.settings) !== null) return;
  const settings = read(storage, V2.settings);
  const progress = read(storage, V2.progress);
  const history = read(storage, V2.history);
  if (settings === null && progress === null && history === null) return;
  const old = isRecord(settings) ? settings : {};
  write(storage, KEYS.settings, { language: 'fr', welcomed: old.welcomed === true, mode: old.mode, selections: { fr: old.selection } });
  if (progress !== null) write(storage, KEYS.progress, { fr: parseProgress(progress) });
  if (history !== null) write(storage, KEYS.history('fr'), parseHistory(history));
  for (const key of Object.values(V2)) remove(storage, key);
}

export function createStore(storage: KeyValue | null = browserStorage()): Store {
  try { migrateV1(storage); migrateV2(storage); } catch { /* a failed migration only loses old preferences */ }
  const progress = (): Record<string, unknown> => { const all = read(storage, KEYS.progress); return isRecord(all) ? all : {}; };
  return {
    loadSettings: () => parseSettings(read(storage, KEYS.settings)),
    saveSettings: settings => write(storage, KEYS.settings, settings),
    loadProgress: language => parseProgress(progress()[language]),
    saveProgress: (language, value) => write(storage, KEYS.progress, { ...progress(), [language]: { xp: value.xp, best: value.best } }),
    loadHistory: language => parseHistory(read(storage, KEYS.history(language))),
    saveHistory: (language, history) => write(storage, KEYS.history(language), history),
    clearResults: language => {
      const { [language]: _gone, ...rest } = progress();
      write(storage, KEYS.progress, rest);
      remove(storage, KEYS.history(language));
    },
  };
}
