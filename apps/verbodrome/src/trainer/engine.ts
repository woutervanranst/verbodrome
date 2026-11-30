import { createEngine } from 'conjugation-engine/core';
import type { Engine, LanguagePack } from 'conjugation-engine/core';
import { equivalentTenses } from 'conjugation-engine/equivalence';
import { dutchPack } from 'conjugation-engine/languages/nl';
import { nl } from 'conjugation-engine/locales/nl';
import type { ConjugatedForm, ConjugationPart, ConjugationResult, Explanation, RenderContext, VerbAnalysis } from 'conjugation-engine';
import type { Lang } from '../config/languages';

/** Any language the engine knows: the practised ones and Dutch. */
export type EngineLanguage = Lang | 'nl';

/**
 * A language's pack is loaded when the language is first practised, so a learner of French does not
 * download the Latin lexicon. Dutch is always there: every prompt is a Dutch sentence.
 */
const LOADERS: Readonly<Record<Lang, () => Promise<LanguagePack>>> = {
  fr: () => import('conjugation-engine/languages/fr').then(module => module.frenchPack),
  en: () => import('conjugation-engine/languages/en').then(module => module.englishPack),
  la: () => import('conjugation-engine/languages/la').then(module => module.latinPack),
  es: () => import('conjugation-engine/languages/es').then(module => module.spanishPack),
  it: () => import('conjugation-engine/languages/it').then(module => module.italianPack),
  de: () => import('conjugation-engine/languages/de').then(module => module.germanPack),
};

const packs: Record<string, LanguagePack> = { nl: dutchPack };

/**
 * The one engine of the app: the languages loaded so far, Dutch for the prompts, and the Dutch
 * catalog so that `explain` answers in Dutch. The trainer names a language at run time, so it goes
 * through the engine's run-time validated interface.
 */
let engine: Engine = createEngine(packs, { nl });

export const isLoaded = (language: EngineLanguage): boolean => language in packs;

/**
 * Make a language ready to be conjugated. Everything else here is synchronous and assumes the
 * language it is asked about was loaded: the app loads the learner's language before it starts and
 * another one before it shows it.
 */
export async function loadLanguage(language: Lang): Promise<void> {
  if (isLoaded(language)) return;
  const pack = await LOADERS[language]();
  if (isLoaded(language)) return;
  packs[language] = pack;
  engine = createEngine({ ...packs }, { nl });
}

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
  /** Message key paired with each note in `notes`, so slot-specific notes can be filtered. */
  readonly noteEntries: readonly { readonly key: string; readonly text: string }[];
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
    const noteEntries = (pick ? pick.notes : result.notes)
      .map(noteKey => ({ key: noteKey, text: catalog[noteKey] }))
      .filter((entry): entry is { readonly key: string; readonly text: string } => !!entry.text);
    target = { tense: pick, notes: noteEntries.map(entry => entry.text), noteEntries };
    targets.set(key, target);
  }
  return target;
}
