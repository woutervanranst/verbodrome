/**
 * CONFIGURATION: app-level settings. What differs per language (example verb, accent buttons, levels) is in `languages.ts`.
 */
export const APP = {
  /** Answer cards per question (4–12). Verbs with few forms may show fewer. */
  optionCount: 10,
  /** Move on by itself after a correct answer. */
  autoAdvance: true,
  autoAdvanceMs: 1800,
  /** Photo behind the scene, relative to the site root (the file lives in `public/assets/`). */
  backdropPhoto: 'assets/paris.jpg' as string | null,
  /** XP for a right answer is multiplied by this when it was typed instead of picked. */
  typedXpFactor: 1.5,
} as const;
