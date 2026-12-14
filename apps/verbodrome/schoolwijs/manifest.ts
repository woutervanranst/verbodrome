import { languageDef } from '../src/config/languages';
import type { Lang } from '../src/config/languages';
import { tensesOf } from '../src/config/tenses';
import { MISTAKES } from '../src/trainer/kinds';
import { milestoneKey, skillKey } from './keys';
import { VARIANTS, variantMasteryTenses, variantSchoolTenses } from './variants';
import type { VariantDef } from './variants';

/**
 * `schoolwijs.json`: what Schoolwijs needs to know about the bundle and its six variants.
 * Generated from the configuration so any tense or verb change lands in the next build.
 * Every Schoolwijs language must be loaded before calling `buildManifest()`.
 */

type Setting =
  | { type: 'app'; label: string }
  | { type: 'choice'; label: string; options: number[]; default: number };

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

/** The teacher chooses what to practise in the picker of the app. Schoolwijs asks for the rest. */
const SETTINGS: Record<string, Setting> = {
  practice: { type: 'app', label: 'Wat oefenen ze?' },
  count: { type: 'choice', label: 'Aantal vragen', options: [10, 20, 30, 40], default: 20 },
};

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
    modes: ['learner', 'classroom'],
    uses: ['storage'],
    errorTypes: {
      ...Object.fromEntries(Object.entries(MISTAKES).map(([kind, name]) => [kind, capital(name)])),
      person: 'Vorm van een andere persoon',
      tense: 'Vorm van een andere tijd',
    } as Record<string, string>,
    settings: SETTINGS,
    variants: VARIANTS.map(variant => ({
      id: variant.id,
      title: variant.title,
      summary: variant.summary,
      description: variant.description,
      cover: variant.cover,
      grades: [...variant.grades],
      subjects: [variant.subject],
      skills: skillsOf(variant),
      milestones: milestonesOf(variant),
    })),
  };
}
