/**
 * Engine-side policy for the reference data, per language and dataset: which guards apply, which extra forms a
 * language has reviewed, and what each `unmodelled` code means. Nothing here knows where the data came from.
 */
import { normalizeForComparison } from '../../src/index.js';
import type { ConjugatedForm, Language } from '../../src/types.js';
import type { DatasetId, Table } from './artifact.ts';

export interface DatasetSettings {
  /** Every candidate beyond the expected forms must carry a variant tag or be excused by `acceptsUntagged`. */
  readonly requireTaggedExtras: boolean;
  /** The engine must declare every absent cell's target unavailable. */
  readonly declaredUnavailable: boolean;
  /** Every table has this many cells (reference data, one table layout per language). */
  readonly cellsPerTable?: number;
  /** The untagged extras reviewed one by one for this language. */
  acceptsUntagged?(form: ConjugatedForm, table: Table): boolean;
  /** Each `unmodelled` code the dataset uses, with what the table shows that the engine does not model. */
  readonly unmodelled: Readonly<Record<string, string>>;
  /** A second, looser comparison key: every cell must also pass with both sides folded by it (Latin: vowel length). */
  looseKey?(text: string): string;
  /** No infinitive of this dataset may appear in that one. */
  readonly disjointFrom?: DatasetId;
}

/**
 * The preferred forms the engine generates without a tag where the reference gives only the other form, reviewed one
 * by one (`infinitive: form`): -est before -st after d / t in the strong Präteritum (DWDS and Duden print -est first);
 * the bare du-imperative of the mixed verbs and haben (DWDS prints it first); hülfe (Duden: "du hülfest, selten
 * hälfest"). Each is sourced in the lexicon.
 */
export const reviewedUntagged: readonly string[] = [
  'ausladen: du ludest aus', 'bekennen: bekenn', 'bieten: du botest', 'binden: du bandest', 'brennen: brenn', 'einladen: du ludest ein',
  'empfinden: du empfandest', 'fechten: du fochtest', 'finden: du fandest', 'gelten: du galtest', 'haben: hab', 'halten: du hieltest',
  'helfen: ich hülfe', 'helfen: du hülfest', 'helfen: er hülfe', 'helfen: wir hülfen', 'helfen: ihr hülfet', 'helfen: sie hülfen',
  'kennen: kenn', 'laden: du ludest', 'meiden: du miedest', 'nennen: nenn', 'raten: du rietest', 'rennen: renn', 'scheiden: du schiedest',
  'schmelzen: du schmolzest', 'schwinden: du schwandest', 'treten: du tratest', 'vergelten: du vergaltest', 'vertreten: du vertratest',
];

const plain = { requireTaggedExtras: false, declaredUnavailable: false, unmodelled: {} } as const;
const guarded = { requireTaggedExtras: true, declaredUnavailable: false, unmodelled: {} } as const;

export const settings: Readonly<Record<Language, Readonly<Partial<Record<DatasetId, DatasetSettings>>>>> = {
  // French and Dutch predate the extra-forms guard.
  fr: { reference: { ...plain, cellsPerTable: 118 } },
  nl: { reference: { ...plain, cellsPerTable: 52 } },
  en: { reference: { ...guarded, cellsPerTable: 126 } },
  de: {
    reference: {
      ...guarded, cellsPerTable: 92,
      /** A form labelled with a condition (the auxiliary of one sense: ich habe gefahren), and the reviewed forms. */
      acceptsUntagged: (form, table) => form.variant.condition !== null || reviewedUntagged.includes(`${table.infinitive}: ${form.text}`),
    },
  },
  es: {
    reference: { ...guarded, cellsPerTable: 124 },
    wiktionary: {
      requireTaggedExtras: true, declaredUnavailable: true, disjointFrom: 'reference',
      unmodelled: {
        'personal-non-finite': 'Personal reflexive infinitives and gerunds (arrepentirme, arrepintiéndome) are outside the catalogue; only the citation forms arrepentirse and arrepintiéndose are modelled.',
      },
    },
  },
  it: {
    reference: {
      ...guarded, cellsPerTable: 96,
      unmodelled: { 'compound-participle': 'Italian has no compound participle; the table pairs avente/essente with the past participle mechanically.' },
    },
    wiktionary: {
      requireTaggedExtras: false, declaredUnavailable: true,
      unmodelled: { 'participle-enclitic': 'The participles of a reflexive verb, which the table prints with an enclitic pronoun, are outside the catalogue.' },
    },
  },
  la: {
    reference: {
      ...guarded, cellsPerTable: 185,
      unmodelled: {
        'gerund-nominative': 'The gerund has no nominative; the infinitive serves (A&G §159.a). The row repeats the present infinitive, which the Infinitive present cell already checks.',
      },
      looseKey: text => normalizeForComparison('la', text),
    },
    wiktionary: {
      requireTaggedExtras: true, declaredUnavailable: false,
      unmodelled: {
        'archaic-sigmatic': 'The Old Latin sigmatic future and aorist (faxō, faxim; A&G §183.3) are archaic forms outside the catalogue.',
        'not-in-catalogue': 'The future perfect infinitive (amātum fore) and the perfect potential infinitive (amātūrum fuisse) are periphrases outside the catalogue.',
      },
    },
  },
};

/** The settings of a dataset; every dataset of the reference data has some. */
export function settingsOf(language: Language, id: DatasetId): DatasetSettings {
  const found = settings[language][id];
  if (!found) throw new Error(`No settings for the ${language} ${id} dataset.`);
  return found;
}
