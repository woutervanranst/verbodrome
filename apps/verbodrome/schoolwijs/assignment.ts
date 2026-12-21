import { isLang, languageDef } from '../src/config/languages';
import type { Lang } from '../src/config/languages';
import { levelDef } from '../src/config/levels';
import { ownVerbs, setOwnVerbs, verbBy } from '../src/config/verbs';
import type { OwnVerb } from '../src/config/verbs';
import { tensesOf } from '../src/config/tenses';
import { parseOwnVerbs } from '../src/storage/store';
import type { AnswerMode } from '../src/storage/store';
import { askable } from '../src/trainer/question';
import type { Selection } from '../src/trainer/question';
import { sanitize, selectionForLevel, selectionLevel } from '../src/trainer/selection';
import type { Choice, Context } from './sdk';
import { initialLevelOf, resolveVariant, variantAllowedTenses, variantAllowedVerbs, variantTaskLevels } from './variants';
import type { VariantDef } from './variants';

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

const languageOf = (context: Context): Lang | null => {
  const { language } = dataOf(context);
  return isLang(language) ? language : null;
};

/** Keeps only tenses and verbs permitted inside the given Schoolwijs variant (plus own verbs). */
export function sanitizeForVariant(variant: VariantDef, stored: unknown): Selection | null {
  const base = sanitize(variant.language, stored);
  if (!base) return null;
  const allowedTenses = new Set(variantAllowedTenses(variant).map(tense => tense.id));
  const allowedVerbs = new Set([
    ...variantAllowedVerbs(variant).map(verb => verb.lemma),
    ...ownVerbs(variant.language).map(verb => verb.lemma),
  ]);
  const tenses = base.tenses.filter(id => allowedTenses.has(id));
  const verbs = base.verbs.filter(lemma => allowedVerbs.has(lemma));
  return tenses.length && verbs.length ? { language: variant.language, tenses, verbs } : null;
}

/** Default selection for a variant, using the class grade when it fits the variant. */
export function defaultSelectionForVariant(variant: VariantDef, context?: Pick<Context, 'class'>): Selection {
  const level = context ? initialLevelOf(variant, context) : variant.defaultLevel;
  return selectionForLevel(variant.language, level);
}

/** The language to load first for a Schoolwijs context. */
export function openingLanguage(context: Context, search = ''): Lang {
  return resolveVariant(context, search).language;
}

/** What was chosen in a variant, with the verbs the teacher added. The language must be loaded. */
function read(variant: VariantDef, context: Context): Assignment & { readonly own: readonly OwnVerb[] } {
  const data = dataOf(context), own = parseOwnVerbs(data.own);
  if (own.length) setOwnVerbs(variant.language, own);
  return {
    selection: sanitizeForVariant(variant, data) ?? defaultSelectionForVariant(variant, context),
    mode: data.mode === 'typing' ? 'typing' : 'cards',
    own,
  };
}

/** True when the selection gives at least one question. */
function playable({ language, tenses, verbs }: Selection): boolean {
  const asked = new Set(tenses);
  return verbs.some(lemma => {
    const verb = verbBy(language, lemma);
    return verb !== undefined && askable(verb, asked).length > 0;
  });
}

/** What the teacher chose in the task form (taak) of Schoolwijs. Null when nothing of it can be asked. */
function taskSelection(variant: VariantDef, { settings }: Context): Selection | null {
  if (variant.taskForm === 'level') {
    const level = variantTaskLevels(variant).find(id => id === settings.level);
    return level ? selectionForLevel(variant.language, level) : null;
  }
  const chosen = sanitizeForVariant(variant, { tenses: settings.tenses, verbs: settings.verbs });
  return chosen && playable(chosen) ? chosen : null;
}

/** Null when the pupil practises freely. */
export function assignmentOf(context: Context, variant = resolveVariant(context)): Assignment | null {
  if (!context.assignment) return null;
  return {
    selection: taskSelection(variant, context) ?? defaultSelectionForVariant(variant, context),
    mode: context.settings.mode === 'typing' ? 'typing' : 'cards',
  };
}

/** What a teacher who assigns again starts from. Null when they never chose anything for this variant's language. */
export function earlierChoice(context: Context, variant = resolveVariant(context)): ReturnType<typeof read> | null {
  const language = languageOf(context);
  if (!language || language !== variant.language) return null;
  const data = dataOf(context), own = parseOwnVerbs(data.own);
  if (own.length) setOwnVerbs(variant.language, own);
  const selection = sanitizeForVariant(variant, data);
  return selection ? { selection, mode: data.mode === 'typing' ? 'typing' : 'cards', own } : null;
}

/** How many questions a round has. */
export const roundLength = ({ settings }: Context): number =>
  typeof settings.count === 'number' && settings.count > 0 ? settings.count : DEFAULT_ROUND;
