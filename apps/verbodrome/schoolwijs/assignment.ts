import { isLang } from '../src/config/languages';
import type { Lang } from '../src/config/languages';
import { LEVELS } from '../src/config/levels';
import type { AnswerMode } from '../src/storage/store';
import type { Selection } from '../src/trainer/question';
import { defaultLevel, sanitize, selectionForLevel, verbsForLevel } from '../src/trainer/selection';
import type { Context } from './sdk';

/** What a teacher assigned: the pupil practises this and has no picker. */
export interface Assignment {
  readonly selection: Selection;
  readonly mode: AnswerMode;
}

const DEFAULT_ROUND = 20;

/** The language of the assignment, which has to be loaded before `assignmentOf` can read the rest. Null without one. */
export function assignedLanguage({ assignment, settings }: Context): Lang | null {
  if (!assignment) return null;
  return isLang(settings.language) ? settings.language : 'fr';
}

export function assignmentOf(context: Context): Assignment | null {
  const language = assignedLanguage(context);
  if (!language) return null;
  const { settings } = context;
  const level = LEVELS.find(({ id }) => id === settings[`level-${language}`])?.id ?? defaultLevel(language);
  const selection = sanitize(language, { verbs: verbsForLevel(language, level), tenses: settings[`tenses-${language}`] });
  return { selection: selection ?? selectionForLevel(language, defaultLevel(language)), mode: settings.mode === 'typing' ? 'typing' : 'cards' };
}

/** How many questions a round has. */
export const roundLength = ({ settings }: Context): number =>
  typeof settings.count === 'number' && settings.count > 0 ? settings.count : DEFAULT_ROUND;
