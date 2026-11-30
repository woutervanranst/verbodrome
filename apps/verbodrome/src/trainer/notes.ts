import type { Question } from './question';

/** What the feedback says, after a wrong answer, about the tense that was asked. */
export interface FeedbackNotes {
  /**
   * Why the tense was named with the question: each other tense that shares the Dutch sentence, then
   * what the engine notes about the asked tense and about those. Empty when the sentence was clear.
   */
  readonly ambiguity: readonly string[];
  /** What the engine notes about the asked tense, when its sentence was clear; with an ambiguous one it is part of that. */
  readonly tense: readonly string[];
}

const unique = (notes: readonly (string | null)[]): string[] => [...new Set(notes.filter((note): note is string => !!note))];

/**
 * Only about the tense that was asked. What the engine notes about the tense the learner answered
 * instead is left out: next to the rest it reads as one more thing to connect, and the row with
 * the learner's answer already names that tense.
 */
export function feedbackNotes(question: Question): FeedbackNotes {
  if (!question.twins.length) return { ambiguity: [], tense: unique([question.note]) };
  const shared = question.twins.map(twin =>
    `„${question.prompt}” is ook de vertaling van de ${twin.label} (${twin.text}). Daarom staat de tijd bij de vraag.`);
  return { ambiguity: unique([...shared, question.note, ...question.twins.map(twin => twin.note)]), tense: [] };
}
