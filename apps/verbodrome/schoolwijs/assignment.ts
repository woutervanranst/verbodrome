import type { Lang } from '../src/config/languages';
import { ownVerbs, verbBy } from '../src/config/verbs';
import type { AnswerMode } from '../src/storage/store';
import { askable } from '../src/trainer/question';
import type { Selection } from '../src/trainer/question';
import { sanitize, selectionForLevel } from '../src/trainer/selection';
import type { Practice } from './live';
import type { Context } from './sdk';
import { initialLevelOf, resolveVariant, variantAllowedTenses, variantAllowedVerbs, variantTaskLevels } from './variants';
import type { VariantDef } from './variants';

/** What a teacher assigned: the pupil practises this and has no picker. */
export interface Assignment {
  readonly selection: Selection;
  readonly mode: AnswerMode;
}

const DEFAULT_ROUND = 20;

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

/** How many questions a round has. */
export const roundLength = ({ settings }: Context): number =>
  typeof settings.count === 'number' && settings.count > 0 ? settings.count : DEFAULT_ROUND;

/** What the teacher chose in the form: for a task (taak), and for a live session. `fallback`: when nothing chosen can be asked. */
export function practiceOf(context: Context, variant: VariantDef, fallback: Selection): Practice {
  return {
    selection: taskSelection(variant, context) ?? fallback,
    mode: context.settings.mode === 'typing' ? 'typing' : 'cards',
    length: roundLength(context),
  };
}

/** Null when the pupil practises freely. */
export function assignmentOf(context: Context, variant = resolveVariant(context)): Assignment | null {
  if (!context.assignment) return null;
  const { selection, mode } = practiceOf(context, variant, defaultSelectionForVariant(variant, context));
  return { selection, mode };
}
