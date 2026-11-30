/**
 * The engine's vocabulary as data: per language, the catalogue (mood, tense, finiteness, person/number slots, voices,
 * subject slots), the subject slots with their person and number, and the genders and cases an agreement can name.
 * `tests/corpus/vocabulary.json` is this, serialized; `vocabulary.test.ts` keeps the file equal to the engine. Programs
 * that prepare reference data read the file instead of importing the engine.
 */
import { getCatalogue, getSubjects, languages, packs } from '../../src/index.js';
import type { FieldSpec } from '../../src/core/options.js';
import type { LanguagePack } from '../../src/core/pack.js';
import type { Case, Gender, GrammaticalNumber, Language, Person, Voice } from '../../src/types.js';

export interface VocabularyEntry {
  readonly mood: string;
  readonly tense: string;
  readonly finite: boolean;
  readonly persons: readonly (readonly [Person, GrammaticalNumber])[];
  readonly voices?: readonly Voice[];
  readonly slots?: readonly string[];
}

export interface VocabularySubject {
  readonly id: string;
  readonly person: Person;
  readonly number: GrammaticalNumber;
  readonly gender?: Gender;
  readonly register?: 'formal' | 'informal';
  readonly default: boolean;
}

export interface LanguageVocabulary {
  readonly catalogue: readonly VocabularyEntry[];
  readonly subjects: readonly VocabularySubject[];
  /** Every voice of the catalogue, in catalogue order. */
  readonly voices: readonly Voice[];
  /** The values of the language's `gender` option; empty without one. */
  readonly genders: readonly Gender[];
  /** What the language's `agreement` option accepts; null without one. */
  readonly agreement: { readonly genders: readonly Gender[]; readonly numbers: readonly GrammaticalNumber[]; readonly cases: readonly Case[] } | null;
}

export interface Vocabulary {
  readonly schema: 'verbodrome-vocabulary/1';
  readonly languages: Readonly<Record<Language, LanguageVocabulary>>;
}

function languageVocabulary(language: Language): LanguageVocabulary {
  const catalogue = getCatalogue(language).map(entry => ({
    mood: entry.mood, tense: entry.tense, finite: entry.finite, persons: entry.persons.map(([person, number]) => [person, number] as const),
    ...entry.voices ? { voices: [...entry.voices] } : {},
    ...entry.slots ? { slots: [...entry.slots] } : {},
  }));
  const subjects = getSubjects(language).map(slot => ({
    id: slot.id, person: slot.person, number: slot.number,
    ...slot.gender ? { gender: slot.gender } : {},
    ...slot.register ? { register: slot.register } : {},
    default: slot.default,
  }));
  const fields: Readonly<Record<string, FieldSpec | undefined>> = (packs[language] as LanguagePack).options.fields;
  const genderField = fields.gender;
  const agreementField = fields.agreement;
  return {
    catalogue,
    subjects,
    voices: [...new Set(catalogue.flatMap(entry => entry.voices ?? []))],
    genders: genderField?.kind === 'enum' ? genderField.values.map(value => value as Gender) : [],
    agreement: agreementField?.kind === 'agreement'
      ? { genders: [...agreementField.genders], numbers: ['singular', 'plural'], cases: [...agreementField.cases ?? []] }
      : null,
  };
}

/** The vocabulary of every registered language, read from the engine. */
export function engineVocabulary(): Vocabulary {
  return {
    schema: 'verbodrome-vocabulary/1',
    languages: Object.fromEntries(languages.map(language => [language, languageVocabulary(language)])) as Record<Language, LanguageVocabulary>,
  };
}

/** The file text: two-space structure, one catalogue entry or subject slot per line, a trailing newline. */
export function serializeVocabulary(vocabulary: Vocabulary): string {
  const lines = ['{', `  "schema": ${JSON.stringify(vocabulary.schema)},`, '  "languages": {'];
  const entries = Object.entries(vocabulary.languages);
  entries.forEach(([language, data], index) => {
    lines.push(`    ${JSON.stringify(language)}: {`);
    lines.push('      "catalogue": [', ...data.catalogue.map((entry, i) => `        ${JSON.stringify(entry)}${i < data.catalogue.length - 1 ? ',' : ''}`), '      ],');
    lines.push('      "subjects": [', ...data.subjects.map((slot, i) => `        ${JSON.stringify(slot)}${i < data.subjects.length - 1 ? ',' : ''}`), '      ],');
    lines.push(`      "voices": ${JSON.stringify(data.voices)},`);
    lines.push(`      "genders": ${JSON.stringify(data.genders)},`);
    lines.push(`      "agreement": ${JSON.stringify(data.agreement)}`);
    lines.push(`    }${index < entries.length - 1 ? ',' : ''}`);
  });
  lines.push('  }', '}');
  return `${lines.join('\n')}\n`;
}
