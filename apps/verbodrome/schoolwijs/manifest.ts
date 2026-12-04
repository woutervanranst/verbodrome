import { LANGS, languageDef } from '../src/config/languages';
import type { Lang } from '../src/config/languages';
import { levelDef } from '../src/config/levels';
import type { Level } from '../src/config/levels';
import { tensesOf } from '../src/config/tenses';
import type { TenseDef } from '../src/config/tenses';
import { MISTAKES } from '../src/trainer/kinds';
import { canPrompt } from '../src/trainer/prompt';
import { defaultLevel, levelsOf, tensesForLevel } from '../src/trainer/selection';
import { milestoneKey, skillKey } from './keys';

/**
 * `schoolwijs.json`: what Schoolwijs needs to know about the app. It is generated from the configuration of the app, so a
 * verb, tense or language that is added there is in the next ZIP. Every language must be loaded.
 */

interface Option { readonly value: string; readonly label: string }
/** Shown only when another setting has this value. */
type ShowIf = Readonly<Record<string, string>>;
type Setting =
  | { type: 'choice'; label: string; options: Option[]; default: string; showIf?: ShowIf }
  | { type: 'multi'; label: string; options: Option[]; default: string[]; minItems: number; showIf?: ShowIf }
  | { type: 'integer'; label: string; min: number; max: number; default: number };

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const named = (language: Lang, text: string): string => `${languageDef(language).name}: ${text}`;

/** What a teacher can assign and see results of: the tenses taught at school, as far as Dutch has a sentence for them. */
const schoolTenses = (language: Lang): TenseDef[] => tensesOf(language).filter(tense => tense.level !== 'extra' && canPrompt(tense));
const schoolLevels = (language: Lang): Level[] => levelsOf(language).filter(level => level !== 'extra');

function skills(): Record<string, { label: string; goals: string[] }> {
  return Object.fromEntries(LANGS.flatMap(language =>
    schoolTenses(language).map(tense => [skillKey(language, tense.id), { label: named(language, tense.label), goals: [] }])));
}

function milestones(): Record<string, string> {
  return Object.fromEntries(LANGS.flatMap(language => {
    const starting = tensesForLevel(language, defaultLevel(language));
    return [
      [milestoneKey(language, 'start'), named(language, '5 werkwoorden juist')],
      ...tensesOf(language).filter(tense => starting.includes(tense.id)).map(tense => [skillKey(language, tense.id), named(language, `${tense.label} onder de knie`)]),
      [milestoneKey(language, 'fixed'), named(language, 'een fout rechtgezet')],
      [milestoneKey(language, 'flawless'), named(language, 'een reeks zonder fouten')],
    ];
  }));
}

function settings(): Record<string, Setting> {
  const fields: Record<string, Setting> = {
    language: { type: 'choice', label: 'Taal', options: LANGS.map(id => ({ value: id, label: languageDef(id).name })), default: 'fr' },
  };
  for (const language of LANGS) {
    fields[`tenses-${language}`] = {
      type: 'multi', label: 'Welke tijden?', options: schoolTenses(language).map(tense => ({ value: tense.id, label: tense.label })),
      default: tensesForLevel(language, defaultLevel(language)), minItems: 1, showIf: { language },
    };
  }
  for (const language of LANGS) {
    const levels = schoolLevels(language);
    if (levels.length < 2) continue;
    fields[`level-${language}`] = {
      type: 'choice', label: 'Werkwoorden tot en met', options: levels.map(id => ({ value: id, label: levelDef(id).name })),
      default: defaultLevel(language), showIf: { language },
    };
  }
  fields.mode = { type: 'choice', label: 'Antwoorden', options: [{ value: 'cards', label: 'Meerkeuze' }, { value: 'typing', label: 'Typen' }], default: 'cards' };
  fields.count = { type: 'integer', label: 'Aantal vragen', min: 10, max: 40, default: 20 };
  return fields;
}

export function buildManifest() {
  return {
    schemaVersion: 1,
    id: 'verbodrome',
    title: 'Verbodrome',
    summary: 'Oefen de vervoeging van werkwoorden in zes talen, op het tempo van jouw graad.',
    description: 'Je krijgt een zin in het Nederlands en kiest of typt de juiste vorm. Na een fout zie je wat er misging en hoe je de juiste vorm maakt. Wat fout ging, komt later terug.',
    cover: 'cover.svg',
    languages: ['nl'],
    grades: ['5', '6', 's1', 's2'],
    subjects: LANGS.map(language => languageDef(language).name.toLowerCase()),
    duration: '5-10 min',
    modes: ['learner', 'classroom'],
    uses: ['storage'],
    skills: skills(),
    errorTypes: {
      ...Object.fromEntries(Object.entries(MISTAKES).map(([kind, name]) => [kind, capital(name)])),
      person: 'Vorm van een andere persoon',
      tense: 'Vorm van een andere tijd',
    } as Record<string, string>,
    milestones: milestones(),
    settings: settings(),
  };
}
