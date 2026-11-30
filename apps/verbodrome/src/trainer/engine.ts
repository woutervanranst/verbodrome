import { createEngine } from 'conjugation-engine/core';
import type { Engine } from 'conjugation-engine/core';
import { equivalentTenses } from 'conjugation-engine/equivalence';
import { germanPack } from 'conjugation-engine/languages/de';
import { englishPack } from 'conjugation-engine/languages/en';
import { spanishPack } from 'conjugation-engine/languages/es';
import { frenchPack } from 'conjugation-engine/languages/fr';
import { italianPack } from 'conjugation-engine/languages/it';
import { latinPack } from 'conjugation-engine/languages/la';
import { dutchPack } from 'conjugation-engine/languages/nl';
import { nl } from 'conjugation-engine/locales/nl';
import type { ConjugatedForm, ConjugationPart, ConjugationResult, Explanation, RenderContext, VerbAnalysis } from 'conjugation-engine';

/**
 * The one engine of the app: the six languages a learner practises, Dutch for the prompts, and the
 * Dutch catalog so that `explain` answers in Dutch. The trainer names a language at run time, so it
 * goes through the engine's run-time validated interface.
 */
const engine: Engine = createEngine(
  { fr: frenchPack, nl: dutchPack, en: englishPack, de: germanPack, es: spanishPack, it: italianPack, la: latinPack },
  { nl },
);

/** Any language the engine knows: the practised ones and Dutch. */
export type EngineLanguage = 'fr' | 'nl' | 'en' | 'de' | 'es' | 'it' | 'la';

export const conjugate = (options: { readonly language: EngineLanguage; readonly infinitive: string } & Record<string, unknown>): ConjugationResult =>
  engine.conjugate(options);
export const getCatalogue = (language: EngineLanguage) => engine.getCatalogue(language);
export const getSubjects = (language: EngineLanguage) => engine.getSubjects(language);
export const renderParts = (language: EngineLanguage, parts: readonly ConjugationPart[], context?: RenderContext): string =>
  engine.renderParts(language, parts, context);
/** How a form or a verb's classification comes about, in Dutch. */
export const explain = (language: EngineLanguage, subject: ConjugatedForm | VerbAnalysis): Explanation =>
  engine.explain(language, subject, 'nl');
/** The key two answers are compared by: Latin without its length marks, the others as written. */
export const comparisonKey = (language: EngineLanguage, text: string): string => engine.normalizeForComparison(language, text);

/** One tense of the target language that corresponds to a tense of the source language. */
export interface Equivalent {
  readonly match: 'exact' | 'approximate' | 'override';
  readonly tense: { readonly mood: string; readonly tense: string };
  readonly register: 'standard' | 'literary' | 'dated';
  /** Message keys of the engine's catalog. */
  readonly notes: readonly string[];
  /** The source and target concept the match went through; null for a correction of one language pair. */
  readonly via: readonly [string, string] | null;
}
interface Equivalence { readonly matches: readonly Equivalent[]; readonly notes: readonly string[] }

const equivalents = equivalentTenses as unknown as (
  from: string, to: string, tense: { mood: string; tense: string }, options?: { voice?: 'active' | 'passive' },
) => Equivalence;

const concepts = new Map<string, string | null>();

/** The language-neutral concept of a tense (`NEAR_FUTURE`, `SUBJ_PRESENT`, …), which says how Dutch has to phrase it. */
export function conceptOf(language: EngineLanguage, mood: string, tense: string): string | null {
  const key = `${language}|${mood}.${tense}`;
  let concept = concepts.get(key);
  if (concept === undefined) {
    // Within one language the tense itself comes first, through its own concept.
    concept = equivalents(language, language, { mood, tense }).matches[0]?.via?.[0] ?? null;
    concepts.set(key, concept);
  }
  return concept;
}

export interface DutchTarget {
  /** The Dutch tense to ask in, or null when Dutch has none. */
  readonly tense: Equivalent | null;
  /** What the engine says about the correspondence, in Dutch, for the learner. */
  readonly notes: readonly string[];
}

const targets = new Map<string, DutchTarget>();

/**
 * The Dutch tense a form of `language` is prompted in, by the engine's trainer algorithm: literary and
 * dated tenses are left out unless nothing else corresponds, and the first one that remains is taken.
 */
export function dutchTarget(language: EngineLanguage, mood: string, tense: string, voice: 'active' | 'passive' | null): DutchTarget {
  const key = `${language}|${mood}.${tense}|${voice ?? ''}`;
  let target = targets.get(key);
  if (!target) {
    const result = equivalents(language, 'nl', { mood, tense }, voice === 'passive' ? { voice } : undefined);
    const pick = result.matches.find(match => match.register === 'standard') ?? result.matches[0] ?? null;
    const catalog: Readonly<Record<string, string>> = nl;
    target = { tense: pick, notes: (pick ? pick.notes : result.notes).map(note => catalog[note]).filter((text): text is string => !!text) };
    targets.set(key, target);
  }
  return target;
}
