import type { ConjugatedForm } from 'conjugation-engine';
import type { Lang } from '../config/languages';
import { explain } from './engine';
import { mark } from './rich';
import type { Marked } from './rich';

/** The steps that build one word of a form, or the phrase as a whole. */
export interface ExplainBlock {
  /** The word the steps build; null for the steps about the whole phrase (how a compound tense is put together, agreement). */
  readonly word: string | null;
  /** `text` has the forms, stems and endings the engine filled in marked as pieces of the language. */
  readonly steps: readonly { readonly text: Marked; readonly before: string | null; readonly after: string | null }[];
}

/** A step that only says where the subject goes, or which gender it has, teaches nothing about the verb. */
const ABOUT_SUBJECT = /\.clause\.subject(-gender)?$/;

/**
 * How a form is built, in the engine's own steps, in Dutch: a block per word that has steps, then
 * one for the whole phrase. Empty when the engine has nothing to say.
 */
export function explainForm(language: Lang, form: ConjugatedForm): ExplainBlock[] {
  try {
    return explain(language, form).sections
      .map(section => ({
        word: section.part === null ? null : section.title,
        steps: section.steps.filter(step => !ABOUT_SUBJECT.test(step.rule))
          .map(step => ({
            text: step.segments.map(segment => segment.kind === 'value' ? mark(segment.text) : segment.text).join(''),
            before: step.before ?? null, after: step.after ?? null,
          })),
      }))
      .filter(block => block.steps.length > 0);
  } catch {
    return [];
  }
}
