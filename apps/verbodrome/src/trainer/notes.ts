import { named, tenseById } from '../config/tenses';
import { formAt, verbForms } from './forms';
import { PERSON, TENSE } from './kinds';
import { tenseNote } from './prompt';
import { mark, plain } from './rich';
import type { Marked } from './rich';
import { categoryOf, personInText } from './question';
import type { Option, Question } from './question';
import { soundNote } from './sound';

/** What the feedback says, after a wrong answer, about the tenses involved. Each note has one place, so a learner sees what it belongs to. */
export interface FeedbackNotes {
  /**
   * Why the tense was named with the question: each other tense that shares the Dutch sentence, then
   * what the engine notes about the asked tense and about those. Empty when the sentence was clear.
   */
  readonly ambiguity: readonly Marked[];
  /** What the engine notes about the asked tense, when its sentence was clear; with an ambiguous one it is part of that. */
  readonly tense: readonly string[];
  /**
   * For the row with the learner's answer, whenever it was a form of another tense: which tense that
   * is (the asked one stands in the row below), then what the engine notes about it, unless that is
   * already given with the ambiguity. Null when the answer was no form of another tense.
   */
  readonly answered: string | null;
  /** That the answer sounds like the right one, what is not heard, and how to tell them apart. Null when it does not. */
  readonly alike: Marked | null;
}

/**
 * What stands next to a wrong answer: the kind of mistake, named as in the results, and whose form
 * it is when that is another person's. Which tense it is a form of is said once, in the line under
 * it (`answered`).
 */
export function mistakeLine(picked: Option): { readonly category: string; readonly detail: string | null } {
  return { category: categoryOf(picked.kind), detail: picked.person ? plain(`vorm van ${personInText(picked.person)}`) : null };
}

/**
 * The tip after a first wrong answer: what kind of mistake it is, never the right answer. For the form
 * of another person or another tense it says whose form or which tense it is.
 */
export function tipFor(question: Question, picked: Option): Marked {
  const { kind } = picked;
  if (kind === PERSON) return `Dit is de vorm van ${picked.person ? personInText(picked.person) : 'een andere persoon'}. Kijk wie het doet in de vraag.`;
  const instead = kind.startsWith(TENSE) ? tenseById(question.verb.language, kind.slice(TENSE.length)) : undefined;
  if (instead) return `Dit is ${instead.article} ${mark(instead.label)}. Je zoekt ${question.tense.article} ${mark(question.tense.label)}.`;
  return `In je antwoord zit een fout: ${categoryOf(kind)}.`;
}

const unique = (notes: readonly (string | null)[]): string[] => [...new Set(notes.filter((note): note is string => !!note))];

export function feedbackNotes(question: Question, picked: Option): FeedbackNotes {
  const instead = picked.kind.startsWith(TENSE) ? tenseById(question.verb.language, picked.kind.slice(TENSE.length)) : undefined;
  const note = instead ? tenseNote(instead, question.slot) : null;
  const answered = (alreadySaid: readonly string[]): string | null => instead
    ? [`Je gaf ${named(instead)}.`, note && !alreadySaid.includes(note) ? note : null]
      .filter(Boolean).join(' ')
    : null;
  const target = formAt(verbForms(question.verb), question.tense.id, question.slot);
  const alike = target ? soundNote(question.verb.language, picked.text, target) : null;
  const sharedVerbs = question.verbTwins.length
    ? [`„${question.prompt}” kan ook ${question.verbTwins.map(mark).join(' of ')} zijn. Daarom staat het werkwoord bij de vraag.`]
    : [];
  if (!question.twins.length) {
    return { ambiguity: sharedVerbs, tense: unique([question.note]), answered: answered(sharedVerbs), alike };
  }
  const shared = question.twins.map(twin =>
    `„${question.prompt}” is ook de vertaling van ${twin.named} (${mark(twin.text)}). Daarom staat de tijd bij de vraag.`);
  const ambiguity = unique([...sharedVerbs, ...shared, question.note, ...question.twins.map(twin => twin.note)]);
  return { ambiguity, tense: [], answered: answered(ambiguity), alike };
}
