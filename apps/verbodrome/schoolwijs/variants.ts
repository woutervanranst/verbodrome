import type { BackgroundSet } from '../src/config/backgrounds';
import type { Lang } from '../src/config/languages';
import { levelIncludes } from '../src/config/levels';
import type { Level } from '../src/config/levels';
import { tensesOf } from '../src/config/tenses';
import type { TenseDef } from '../src/config/tenses';
import { listedVerbs } from '../src/config/verbs';
import type { VerbDef } from '../src/config/verbs';
import { canPrompt } from '../src/trainer/prompt';
import { tensesForLevel } from '../src/trainer/selection';
import { skillKey } from './keys';
import type { Context } from './sdk';

export type VariantId =
  | 'werkwoordstrainer-fr-lager'
  | 'werkwoordstrainer-fr-secundair'
  | 'werkwoordstrainer-en'
  | 'werkwoordstrainer-de'
  | 'werkwoordstrainer-la'
  | 'werkwoordstrainer-es';

/** One app card in Schoolwijs, sharing the same Verbodrome build and engine. */
export interface VariantDef {
  readonly id: VariantId;
  readonly title: string;
  readonly summary: string;
  readonly description: string;
  readonly cover: string;
  /** The pictures behind the trainer, when they are not those of the language. */
  readonly backgrounds?: BackgroundSet;
  readonly language: Lang;
  readonly subject: string;
  readonly grades: readonly string[];
  /** Levels a teacher or learner can pick inside this variant. */
  readonly levels: readonly Level[];
  /** Highest curriculum level whose tenses are reported as skills in schoolwijs.json. */
  readonly maxSchoolLevel: Level;
  /** Default starting level and the tenses that earn mastery milestones. */
  readonly defaultLevel: Level;
  /** What a teacher chooses in the task form (taak) of Schoolwijs: single tenses and verbs, or a level (graad). */
  readonly taskForm: 'items' | 'level';
  /** Official Flemish curriculum goal codes (from schoolwijs.be/doelen) for one school tense. */
  readonly goalsFor: (tense: TenseDef) => readonly string[];
}

const FR_LAGER_GOALS = ['lo:l6-10-3-6', 'lo:l6-10-5-1', 'lo:l6-10-7-6', 'lo:l6-10-7-8'] as const;

const FR_SECUNDAIR_GOALS: Readonly<Record<string, readonly string[]>> = {
  'imperative.present': ['so1:a-stroom-03-07', 'so2:arbeidsmarkt-sc3-03-07', 'so3:arbeidsmarkt-03-07'],
  'indicative.future': ['so2:doorstroom-sc3-03-07', 'so2:dubbele-sc3-03-07'],
  'conditional.present': ['so2:doorstroom-sc3-03-07', 'so3:dubbele-03-07'],
  'indicative.pluperfect': ['so2:02-14-05', 'so3:02-14-05'],
  'subjunctive.present': ['so3:doorstroom-03-07', 'so3:02-19-01'],
  'conditional.past': ['so3:doorstroom-03-07', 'so3:02-14-05', 'so3:02-19-01'],
  'gerund.present': ['so3:doorstroom-03-07', 'so3:02-19-01'],
  'participle.present': ['so3:02-14-05'],
};

const EN_GOALS: Readonly<Record<string, readonly string[]>> = {
  'imperative.present': ['so1:a-stroom-03-07', 'so2:arbeidsmarkt-sc3-03-07', 'so3:arbeidsmarkt-03-07'],
  'indicative.perfect': ['so2:doorstroom-sc3-03-07', 'so2:dubbele-sc3-03-07'],
  'indicative.perfect_progressive': ['so2:doorstroom-sc3-03-07', 'so2:dubbele-sc3-03-07'],
  'indicative.past_progressive': ['so2:doorstroom-sc3-03-07', 'so2:dubbele-sc3-03-07'],
  'indicative.pluperfect': ['so2:doorstroom-sc3-03-07'],
  'conditional.present': ['so2:doorstroom-sc3-03-07', 'so3:doorstroom-03-07'],
  'participle.present': ['so2:doorstroom-sc3-03-07', 'so3:doorstroom-03-07'],
  'participle.past': ['so2:doorstroom-sc3-03-07', 'so3:doorstroom-03-07'],
  'indicative.future_perfect': ['so3:02-14-05'],
  'conditional.past': ['so3:02-14-05'],
};

const DESCRIPTION =
  'Je krijgt een zin in het Nederlands en kiest of typt de juiste vorm. Na een fout zie je wat er misging en hoe je de juiste vorm maakt. Wat fout ging, komt later terug. Je kan ook samen oefenen met je klas: iedereen antwoordt op het eigen scherm en het digibord toont welke fout het vaakst voorkomt.';

/**
 * The six Schoolwijs variants, ordered by educational level. Italian stays on the standalone website only.
 * The first entry is the fallback when a standalone browser opens without `?variant=`.
 */
export const VARIANTS: readonly VariantDef[] = [
  {
    id: 'werkwoordstrainer-fr-lager',
    title: 'Werkwoordstrainer Frans (lager)',
    summary: 'Oefen Franse werkwoorden voor het 5e en 6e leerjaar: présent, passé composé en futur proche.',
    description: `Oefen de Franse basiswerkwoorden van het lager onderwijs (indicatif présent, passé composé en futur proche). ${DESCRIPTION}`,
    cover: 'covers/fr-lager.svg',
    backgrounds: 'fr-lager',
    language: 'fr',
    subject: 'frans',
    grades: ['5', '6'],
    levels: ['lager'],
    maxSchoolLevel: 'lager',
    defaultLevel: 'lager',
    taskForm: 'items',
    goalsFor: () => FR_LAGER_GOALS,
  },
  {
    id: 'werkwoordstrainer-fr-secundair',
    title: 'Werkwoordstrainer Frans (secundair)',
    summary: 'Oefen Franse werkwoordvervoegingen voor de 1e, 2e en 3e graad secundair onderwijs.',
    description: `Oefen Franse werkwoordvervoegingen op het tempo van de 1e, 2e en 3e graad secundair onderwijs. ${DESCRIPTION}`,
    cover: 'covers/fr-secundair.svg',
    language: 'fr',
    subject: 'frans',
    grades: ['s1', 's2', 's3', 's4', 's5', 's6'],
    levels: ['g1', 'g2', 'g3', 'extra'],
    maxSchoolLevel: 'g3',
    defaultLevel: 'g1',
    taskForm: 'level',
    goalsFor: tense => FR_SECUNDAIR_GOALS[tense.id]
      ?? (tense.level === 'lager' || tense.level === 'g1'
        ? ['so1:a-stroom-03-07', 'so2:arbeidsmarkt-sc3-03-07']
        : tense.level === 'g2'
          ? ['so2:doorstroom-sc3-03-07']
          : ['so3:doorstroom-03-07', 'so3:02-14-05']),
  },
  {
    id: 'werkwoordstrainer-en',
    title: 'Werkwoordstrainer Engels',
    summary: 'Oefen Engelse werkwoordvervoegingen voor de 1e, 2e en 3e graad secundair onderwijs.',
    description: `Oefen Engelse werkwoordvervoegingen voor de 1e, 2e en 3e graad secundair onderwijs. ${DESCRIPTION}`,
    cover: 'covers/en.svg',
    language: 'en',
    subject: 'engels',
    grades: ['s1', 's2', 's3', 's4', 's5', 's6'],
    levels: ['g1', 'g2', 'g3', 'extra'],
    maxSchoolLevel: 'g3',
    defaultLevel: 'g1',
    taskForm: 'level',
    goalsFor: tense => EN_GOALS[tense.id]
      ?? (tense.level === 'g1'
        ? ['so1:a-stroom-03-07', 'so2:arbeidsmarkt-sc3-03-07']
        : tense.level === 'g2'
          ? ['so2:doorstroom-sc3-03-07']
          : ['so3:doorstroom-03-07', 'so3:02-14-05']),
  },
  {
    id: 'werkwoordstrainer-de',
    title: 'Werkwoordstrainer Duits',
    summary: 'Oefen Duitse werkwoordvervoegingen voor de 2e en 3e graad secundair onderwijs.',
    description: `Oefen Duitse werkwoordvervoegingen voor de 2e en 3e graad secundair onderwijs. ${DESCRIPTION}`,
    cover: 'covers/de.svg',
    language: 'de',
    subject: 'duits',
    grades: ['s3', 's4', 's5', 's6'],
    levels: ['g2', 'g3', 'extra'],
    maxSchoolLevel: 'g3',
    defaultLevel: 'g2',
    taskForm: 'level',
    goalsFor: tense => tense.id === 'indicative.perfect'
      ? ['so2:02-26-01', 'so3:02-27-01']
      : tense.level === 'g2'
        ? ['so2:02-26-01', 'so2:02-27-01']
        : ['so3:02-26-01', 'so3:02-27-01'],
  },
  {
    id: 'werkwoordstrainer-la',
    title: 'Werkwoordstrainer Latijn',
    summary: 'Oefen Latijnse werkwoordvervoegingen voor het secundair onderwijs, van indicatief tot conjunctief en passief.',
    description: `Oefen Latijnse werkwoordvervoegingen voor de 1e, 2e en 3e graad secundair onderwijs. ${DESCRIPTION}`,
    cover: 'covers/la.svg',
    language: 'la',
    subject: 'latijn',
    grades: ['s1', 's2', 's3', 's4', 's5', 's6'],
    levels: ['g1', 'g2', 'g3', 'extra'],
    maxSchoolLevel: 'g3',
    defaultLevel: 'g1',
    taskForm: 'level',
    // The Flemish curriculum defines classical-language goal codes starting in the 2nd degree; SO2 consolidates 1st-degree morphology.
    goalsFor: tense => tense.level === 'g3' ? ['so3:03-01-01'] : ['so2:03-01-01'],
  },
  {
    id: 'werkwoordstrainer-es',
    title: 'Werkwoordstrainer Spaans',
    summary: 'Oefen Spaanse werkwoordvervoegingen voor de 3e graad secundair onderwijs.',
    description: `Oefen Spaanse werkwoordvervoegingen voor de 3e graad secundair onderwijs. ${DESCRIPTION}`,
    cover: 'covers/es.svg',
    language: 'es',
    subject: 'spaans',
    grades: ['s5', 's6'],
    levels: ['g3', 'extra'],
    maxSchoolLevel: 'g3',
    defaultLevel: 'g3',
    taskForm: 'level',
    goalsFor: () => ['so3:02-31-01'],
  },
];

/** Unique languages included in the Schoolwijs bundle (excludes Italian). */
export const SCHOOLWIJS_LANGS: readonly Lang[] = [...new Set(VARIANTS.map(variant => variant.language))];

export const variantById = (id: string | null | undefined): VariantDef | null =>
  VARIANTS.find(variant => variant.id === id) ?? null;

/** Maps a Schoolwijs class grade (`"5"`, `"s1"`, …) to a Verbodrome level. */
export function levelFromGrade(grade: string | null | undefined): Level | null {
  switch (grade) {
    case '5': case '6': return 'lager';
    case 's1': case 's2': return 'g1';
    case 's3': case 's4': return 'g2';
    case 's5': case 's6': return 'g3';
    default: return null;
  }
}

/** Resolves the active variant from SDK context, `?variant=` query parameter, or subject/grade fallback. */
export function resolveVariant(context: Pick<Context, 'variant' | 'subject' | 'class'>, search = ''): VariantDef {
  const explicit = variantById(context.variant);
  if (explicit) return explicit;
  const fromQuery = search ? variantById(new URLSearchParams(search).get('variant')) : null;
  if (fromQuery) return fromQuery;
  if (context.subject) {
    const gradeLevel = levelFromGrade(context.class?.grade);
    const matches = VARIANTS.filter(variant => variant.subject === context.subject);
    if (matches.length === 1) return matches[0]!;
    if (matches.length > 1) {
      return matches.find(variant => gradeLevel !== null && variant.levels.includes(gradeLevel))
        ?? matches.find(variant => variant.id === 'werkwoordstrainer-fr-secundair')
        ?? matches[0]!;
    }
  }
  return VARIANTS[0]!;
}

/** Starting level inside a variant: follows the class grade when it fits the variant, else its default. */
export function initialLevelOf(variant: VariantDef, context: Pick<Context, 'class'>): Level {
  const fromClass = levelFromGrade(context.class?.grade);
  return fromClass && variant.levels.includes(fromClass) ? fromClass : variant.defaultLevel;
}

/** Tenses taught in this variant's curriculum scope (reported as skills in schoolwijs.json). */
export const variantSchoolTenses = (variant: VariantDef): TenseDef[] =>
  tensesOf(variant.language).filter(tense =>
    tense.level !== 'extra' && levelIncludes(variant.maxSchoolLevel, tense.level) && canPrompt(tense));

/** All tenses visible in the picker for this variant (includes extra when the variant offers extra). */
export const variantAllowedTenses = (variant: VariantDef): TenseDef[] =>
  variant.levels.includes('extra')
    ? [...tensesOf(variant.language)]
    : tensesOf(variant.language).filter(tense => levelIncludes(variant.maxSchoolLevel, tense.level));

/** Listed verbs visible in the picker for this variant. */
export const variantAllowedVerbs = (variant: VariantDef): VerbDef[] =>
  variant.levels.includes('extra')
    ? [...listedVerbs(variant.language)]
    : listedVerbs(variant.language).filter(verb => levelIncludes(variant.maxSchoolLevel, verb.level));

/** The levels a teacher can give as a task (taak): the school levels of the variant, never `extra`. */
export const variantTaskLevels = (variant: VariantDef): Level[] => variant.levels.filter(level => level !== 'extra');

/** Skill keys declared by this variant in schoolwijs.json. */
export const variantSkillKeys = (variant: VariantDef): ReadonlySet<string> =>
  new Set(variantSchoolTenses(variant).map(tense => skillKey(variant.language, tense.id)));

/** Tenses whose mastery earns a milestone in this variant. */
export const variantMasteryTenses = (variant: VariantDef): readonly string[] =>
  tensesForLevel(variant.language, variant.defaultLevel);
