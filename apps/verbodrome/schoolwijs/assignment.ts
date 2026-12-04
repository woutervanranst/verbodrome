import { isLang, languageDef, LANGS } from '../src/config/languages';
import type { Lang } from '../src/config/languages';
import { levelDef } from '../src/config/levels';
import { setOwnVerbs } from '../src/config/verbs';
import type { OwnVerb } from '../src/config/verbs';
import { tensesOf } from '../src/config/tenses';
import { parseOwnVerbs } from '../src/storage/store';
import type { AnswerMode } from '../src/storage/store';
import type { Selection } from '../src/trainer/question';
import { defaultLevel, sanitize, selectionForLevel, selectionLevel } from '../src/trainer/selection';
import type { Choice, Context } from './sdk';

/** What a teacher assigned: the pupil practises this and has no picker. */
export interface Assignment {
  readonly selection: Selection;
  readonly mode: AnswerMode;
}

const DEFAULT_ROUND = 20;
const MAX_NAMED = 3;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** What a teacher chose in the picker. Pupils read the summary, and `assignmentOf` reads the data. */
export function choiceOf(selection: Selection, mode: AnswerMode, own: readonly OwnVerb[]): Choice {
  const { language, tenses, verbs } = selection;
  const level = selectionLevel(selection);
  const labels = tensesOf(language).filter(tense => tenses.includes(tense.id)).map(tense => tense.label);
  return {
    summary: languageDef(language).name + (level ? `, ${level === 'extra' ? 'alles' : levelDef(level).name}` : `: ${labels.length > MAX_NAMED ? `${labels.length} tijden` : labels.join(', ')}`),
    data: { language, tenses, verbs, mode, own: own.filter(verb => verbs.includes(verb.lemma)) },
  };
}

function dataOf({ settings }: Context): Record<string, unknown> {
  const { practice } = settings;
  return isRecord(practice) && isRecord(practice.data) ? practice.data : {};
}

const assignedLanguage = (context: Context): Lang => {
  const { language } = dataOf(context);
  return isLang(language) ? language : 'fr';
};

/** The language to load first: of the assignment, else of the subject the app was opened under. Null when the pupil's own choice counts. */
export function openingLanguage(context: Context): Lang | null {
  if (context.assignment) return assignedLanguage(context);
  return LANGS.find(language => languageDef(language).name.toLowerCase() === context.subject) ?? null;
}

/** Null when the pupil practises freely. The language must be loaded. */
export function assignmentOf(context: Context): Assignment | null {
  if (!context.assignment) return null;
  const language = assignedLanguage(context), data = dataOf(context);
  const own = parseOwnVerbs(data.own);
  if (own.length) setOwnVerbs(language, own);
  return { selection: sanitize(language, data) ?? selectionForLevel(language, defaultLevel(language)), mode: data.mode === 'typing' ? 'typing' : 'cards' };
}

/** How many questions a round has. */
export const roundLength = ({ settings }: Context): number =>
  typeof settings.count === 'number' && settings.count > 0 ? settings.count : DEFAULT_ROUND;
