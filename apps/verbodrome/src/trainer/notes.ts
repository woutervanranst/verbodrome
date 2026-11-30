import { tenseById } from '../config/tenses';
import { TENSE } from './kinds';
import { tenseNote } from './prompt';
import type { Option, Question } from './question';

/** What the feedback says, after a wrong answer, about the tenses involved. Each note has one place, so a learner sees what it belongs to. */
export interface FeedbackNotes {
  /**
   * Why the tense was named with the question: each other tense that shares the Dutch sentence, then
   * what the engine notes about the asked tense and about those. Empty when the sentence was clear.
   */
  readonly ambiguity: readonly string[];
  /** What the engine notes about the asked tense, when its sentence was clear; with an ambiguous one it is part of that. */
  readonly tense: readonly string[];
  /**
   * What the engine notes about the tense the learner answered instead, for the row with their
   * answer. Null when the answer was no form of another tense, when the engine notes nothing, or
   * when the note is already given with the ambiguity.
   */
  readonly answered: string | null;
}

const unique = (notes: readonly (string | null)[]): string[] => [...new Set(notes.filter((note): note is string => !!note))];

export function feedbackNotes(question: Question, picked: Option): FeedbackNotes {
  const instead = picked.kind.startsWith(TENSE) ? tenseById(question.verb.language, picked.kind.slice(TENSE.length)) : undefined;
  const note = instead ? tenseNote(instead) : null;
  if (!question.twins.length) return { ambiguity: [], tense: unique([question.note]), answered: note };
  const shared = question.twins.map(twin =>
    `„${question.prompt}” is ook de vertaling van de ${twin.label} (${twin.text}). Daarom staat de tijd bij de vraag.`);
  const ambiguity = unique([...shared, question.note, ...question.twins.map(twin => twin.note)]);
  return { ambiguity, tense: [], answered: note && !ambiguity.includes(note) ? note : null };
}
