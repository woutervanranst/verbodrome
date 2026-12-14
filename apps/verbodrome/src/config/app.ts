/**
 * CONFIGURATION: app-level settings. What differs per language (example verb, accent buttons, levels) is in `languages.ts`.
 */
export const APP = {
  /** Answer cards per question (4–12). Verbs with few forms may show fewer. */
  optionCount: 10,
  /** Move on by itself after a correct answer. */
  autoAdvance: true,
  autoAdvanceMs: 1800,
  /** XP for a right answer is multiplied by this when it was typed instead of picked. */
  typedXpFactor: 1.5,
  /** Share of the wrong cards that sound like the right answer, when there are such forms; 0 turns it off. */
  alikeShare: 1 / 3,
} as const;
