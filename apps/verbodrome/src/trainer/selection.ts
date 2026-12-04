import { LEVELS, levelIncludes } from '../config/levels';
import type { Level } from '../config/levels';
import { languageDef } from '../config/languages';
import type { Lang } from '../config/languages';
import { tensesOf } from '../config/tenses';
import { listedVerbs, verbsOf } from '../config/verbs';
import { canPrompt } from './prompt';
import type { Selection } from './question';

export const defaultLevel = (language: Lang): Level => languageDef(language).startLevel;

/** The tenses of a quick-pick: everything up to the level that can be asked at all. */
export const tensesForLevel = (language: Lang, level: Level): string[] =>
  tensesOf(language).filter(tense => levelIncludes(level, tense.level) && canPrompt(tense)).map(tense => tense.id);

/** The verbs of a quick-pick; a learner's own verbs are in none of them. */
export const verbsForLevel = (language: Lang, level: Level): string[] =>
  listedVerbs(language).filter(verb => levelIncludes(level, verb.level)).map(verb => verb.lemma);

export const selectionForLevel = (language: Lang, level: Level): Selection =>
  ({ language, verbs: verbsForLevel(language, level), tenses: tensesForLevel(language, level) });

/** The levels a language has something at: German has nothing for the lager onderwijs. */
export function levelsOf(language: Lang): Level[] {
  const used = new Set<Level>([...tensesOf(language).map(tense => tense.level), ...listedVerbs(language).map(verb => verb.level)]);
  return LEVELS.map(level => level.id).filter(level => used.has(level));
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every(item => b.includes(item));

/** The quick-pick level a list of ids corresponds to exactly, if any. */
export function matchingLevel(language: Lang, ids: readonly string[], forLevel: (language: Lang, level: Level) => string[]): Level | null {
  return levelsOf(language).find(level => sameSet(ids, forLevel(language, level))) ?? null;
}

/** The quick-pick a selection is exactly, if any. A learner's own verbs on top of a level leave it that level. */
export function selectionLevel({ language, tenses, verbs }: Selection): Level | null {
  const listed = new Set(listedVerbs(language).map(verb => verb.lemma));
  const known = verbs.filter(lemma => listed.has(lemma));
  return levelsOf(language).find(id => sameSet(tenses, tensesForLevel(language, id)) && sameSet(known, verbsForLevel(language, id))) ?? null;
}

/** Drop ids that no longer exist in the configuration (after a config change, or an own verb that was removed). */
export function sanitize(language: Lang, value: unknown): Selection | null {
  if (!value || typeof value !== 'object') return null;
  const { verbs, tenses } = value as { verbs?: unknown; tenses?: unknown };
  if (!Array.isArray(verbs) || !Array.isArray(tenses)) return null;
  const selection = {
    language,
    verbs: verbsOf(language).map(verb => verb.lemma).filter(lemma => verbs.includes(lemma)),
    tenses: tensesOf(language).map(tense => tense.id).filter(id => tenses.includes(id)),
  };
  return selection.verbs.length && selection.tenses.length ? selection : null;
}

export function toggle(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];
}
