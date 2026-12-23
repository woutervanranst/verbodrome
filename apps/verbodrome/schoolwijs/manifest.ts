import { languageDef } from '../src/config/languages';
import type { Lang } from '../src/config/languages';
import { levelDef } from '../src/config/levels';
import { tenseById, tensesOf } from '../src/config/tenses';
import { MISTAKES } from '../src/trainer/kinds';
import { tensesForLevel, verbsForLevel } from '../src/trainer/selection';
import { milestoneKey, skillKey } from './keys';
import { VARIANTS, variantMasteryTenses, variantSchoolTenses, variantTaskLevels } from './variants';
import type { VariantDef } from './variants';

/**
 * `schoolwijs.json`: what Schoolwijs needs to know about the bundle and its six variants.
 * Generated from the configuration so any tense or verb change lands in the next build.
 * Every Schoolwijs language must be loaded before calling `buildManifest()`.
 */

type Option = number | { value: string; label: string };
type Setting =
  | { type: 'choice'; label: string; options: Option[]; default: number | string }
  | { type: 'multi'; label: string; options: Option[]; default: string[]; minItems: number };

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const named = (language: Lang, text: string): string => `${languageDef(language).name}: ${text}`;

function skillsOf(variant: VariantDef): Record<string, { label: string; goals: string[] }> {
  return Object.fromEntries(
    variantSchoolTenses(variant).map(tense => [
      skillKey(variant.language, tense.id),
      { label: named(variant.language, tense.label), goals: [...variant.goalsFor(tense)] },
    ]),
  );
}

function milestonesOf(variant: VariantDef): Record<string, string> {
  const { language } = variant;
  const mastery = variantMasteryTenses(variant);
  return Object.fromEntries([
    [milestoneKey(language, 'start'), named(language, '5 werkwoorden juist')],
    ...tensesOf(language)
      .filter(tense => mastery.includes(tense.id))
      .map(tense => [skillKey(language, tense.id), named(language, `${tense.label} onder de knie`)]),
    [milestoneKey(language, 'fixed'), named(language, 'een fout rechtgezet')],
    [milestoneKey(language, 'flawless'), named(language, 'een reeks zonder fouten')],
  ]);
}

const COUNT: Setting = { type: 'choice', label: 'Aantal vragen', options: [10, 20, 30, 40], default: 20 };
const MODE: Setting = {
  type: 'choice', label: 'Antwoorden',
  options: [{ value: 'cards', label: 'Multiple choice' }, { value: 'typing', label: 'Typen' }], default: 'cards',
};

/**
 * The task form (taak) of Schoolwijs. A primary variant lists its few tenses and verbs. A secondary variant has too many
 * verbs for a list of Schoolwijs, so the teacher chooses a level (graad), and the description says what each level holds.
 */
function settingsOf(variant: VariantDef): Record<string, Setting> {
  const { language } = variant;
  if (variant.taskForm === 'items') {
    const tenses = tensesForLevel(language, variant.maxSchoolLevel);
    const verbs = verbsForLevel(language, variant.maxSchoolLevel);
    return {
      count: COUNT,
      tenses: { type: 'multi', label: 'Tijden', options: tenses.map(id => ({ value: id, label: tenseById(language, id)!.label })), default: tenses, minItems: 1 },
      verbs: { type: 'multi', label: 'Werkwoorden', options: verbs.map(lemma => ({ value: lemma, label: lemma })), default: verbs, minItems: 1 },
      mode: MODE,
    };
  }
  const levels = variantTaskLevels(variant);
  const level: Record<string, Setting> = levels.length > 1
    ? { level: { type: 'choice', label: 'Graad', options: levels.map(id => ({ value: id, label: levelDef(id).name })), default: variant.defaultLevel } }
    : {};
  return { count: COUNT, ...level, mode: MODE };
}

const tenseNames = (language: Lang, ids: readonly string[]): string => ids.map(id => tenseById(language, id)!.label).join(', ');

/** What a task (taak) of each level (graad) practises, so a teacher knows it before choosing. */
function levelsText(variant: VariantDef): string {
  const { language } = variant;
  const levels = variantTaskLevels(variant);
  if (levels.length === 1) return `Een taak oefent deze tijden: ${tenseNames(language, tensesForLevel(language, levels[0]!))}.`;
  let earlier: readonly string[] = [];
  const parts = levels.map((level, at) => {
    const tenses = tensesForLevel(language, level);
    const added = tenses.filter(id => !earlier.includes(id));
    earlier = tenses;
    return `${levelDef(level).name}: ${at ? 'daarbij ' : ''}${tenseNames(language, added)}.`;
  });
  return `Bij een taak kies je de graad. Een graad oefent ook de tijden van de graden ervoor. ${parts.map(capital).join(' ')}`;
}

export function buildManifest() {
  return {
    schemaVersion: 2 as const,
    id: 'werkwoordstrainer',
    title: 'Werkwoordstrainer',
    summary: 'Oefen werkwoordvervoegingen voor het lager en secundair onderwijs, op het tempo van jouw graad.',
    description: 'Je krijgt een zin in het Nederlands en kiest of typt de juiste vorm. Na een fout zie je wat er misging en hoe je de juiste vorm maakt. Wat fout ging, komt later terug.',
    cover: 'cover.svg',
    languages: ['nl'],
    grades: ['5', '6', 's1', 's2', 's3', 's4', 's5', 's6'],
    subjects: [...new Set(VARIANTS.map(variant => variant.subject))],
    duration: '5-10 min',
    modes: ['learner', 'classroom', 'live'],
    // The app shows no names, so not `public`: Schoolwijs would tell the class that everybody sees them.
    live: { names: ['teacher', 'anonymous'], groups: { min: 3, max: 6 } },
    uses: ['storage'],
    errorTypes: {
      ...Object.fromEntries(Object.entries(MISTAKES).map(([kind, name]) => [kind, capital(name)])),
      person: 'Vorm van een andere persoon',
      tense: 'Vorm van een andere tijd',
    } as Record<string, string>,
    variants: VARIANTS.map(variant => ({
      id: variant.id,
      title: variant.title,
      summary: variant.summary,
      description: variant.taskForm === 'level' ? `${variant.description} ${levelsText(variant)}` : variant.description,
      cover: variant.cover,
      grades: [...variant.grades],
      subjects: [variant.subject],
      skills: skillsOf(variant),
      milestones: milestonesOf(variant),
      settings: settingsOf(variant),
    })),
  };
}
