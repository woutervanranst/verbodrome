import type { DutchConjugationOptions } from 'conjugation-engine';
import type { Level } from '../levels';

/** Lexical hints passed straight to the engine for the Dutch counterpart. */
export type DutchHints = Pick<DutchConjugationOptions,
  'separablePrefix' | 'inseparablePrefix' | 'auxiliary' | 'classHint' | 'stems' | 'reflexive'>;

export interface DutchCounterpart extends DutchHints {
  readonly infinitive: string;
  /** Fixed word that completes the meaning, e.g. "geboren" in "geboren worden". */
  readonly complement?: string;
  /** Fixed word that always follows the verb, e.g. "van" in "houden van". */
  readonly tail?: string;
}

/** One line of a verb list. */
export interface VerbEntry {
  /** The infinitive, exactly as the engine expects it. */
  readonly lemma: string;
  /** The Dutch verb the prompt is made with. */
  readonly nl: DutchCounterpart;
  readonly level: Level;
  /** Tense ids never asked for this verb. */
  readonly exclude?: readonly string[];
}

export const v = (
  lemma: string, nl: string | DutchCounterpart, level: Level,
  options: { exclude?: readonly string[] } = {},
): VerbEntry => ({ lemma, nl: typeof nl === 'string' ? { infinitive: nl } : nl, level, ...options });
