/**
 * The reference data format (`verbodrome-corpus/1`, `schema.json`): one self-contained file per language under
 * `tests/corpus/data/`. A dataset is a list of tables; a table names the engine queries that answer it; a cell is one
 * catalogue target with exactly one expectation: the forms the engine must give, `absent` (the target has no form), or
 * `unmodelled` (counted, never compared). The files are prepared outside this repository and committed here.
 */
import type { Agreement, GrammaticalNumber, Language, Person, Voice } from '../../src/types.js';

export const artifactSchema = 'verbodrome-corpus/1';
export type DatasetId = 'reference' | 'wiktionary';

export interface CorpusArtifact {
  readonly schema: typeof artifactSchema;
  readonly language: Language;
  /** `sha256:` and the sha256 of the file's bytes with this value blanked (`"hash": ""`). */
  readonly hash: string;
  readonly datasets: readonly Dataset[];
}

export interface Counts {
  readonly tables: number;
  readonly infinitives: number;
  readonly cells: number;
  readonly available: number;
  readonly absent: number;
  readonly unmodelled: number;
  readonly forms: number;
  readonly targets: number;
  /** Cells (and, for Italian Wiktionary, auxiliary sets) whose expectation a correction ledger changed before publication. */
  readonly corrected: number;
  /** Latin reference data: corrected cells per ledger (`form`, `vowelLength`). */
  readonly correctedByKind?: Readonly<Record<string, number>>;
}

/** The licence and attribution of adapted third-party tables (the Wiktionary dataset). */
export interface DatasetSource {
  readonly name: string;
  readonly licence: 'CC BY-SA 4.0';
  readonly licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/';
  readonly attribution: string;
  /** The retrieval date of the tables, `YYYY-MM-DD`. */
  readonly retrieved: string;
  /** The revisions of the modules and templates that rendered the tables. */
  readonly modules: Readonly<Record<string, number>>;
}

export interface Dataset {
  readonly id: DatasetId;
  /** `subject`: a cell without a `subject` has no subject slot. `person-number`: a cell without one answers any slot of its person and number. */
  readonly slots: 'subject' | 'person-number';
  /** `full`: compare the engine's text. `bare`: compare its bare rendering (no subject pronoun). */
  readonly render: 'full' | 'bare';
  readonly source?: DatasetSource;
  /** The `unmodelled` codes the cells use, sorted. */
  readonly unmodelled: readonly string[];
  readonly counts: Counts;
  readonly tables: readonly Table[];
}

/** Descriptive only: the grammatical variant a table shows (French gendered, auxiliary and second-form tables). */
export interface TableContext {
  readonly gender?: string;
  readonly auxiliary?: string;
  readonly pattern?: string;
}

/** The page a Wiktionary table was adapted from. */
export interface Page {
  readonly title: string;
  readonly lemma?: string;
  readonly revid: number;
  readonly url: string;
  readonly history: string;
}

export interface Table {
  readonly id: string;
  readonly infinitive: string;
  readonly context?: TableContext;
  readonly page?: Page;
  /** Engine options by label, without `language`; `default` is always there. */
  readonly queries: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  /** The perfect auxiliaries the verb's analysis must give (Italian Wiktionary). */
  readonly auxiliaries?: readonly string[];
  readonly cells: readonly Cell[];
}

export type ExpectedForm = string | { readonly text: string; readonly region: string };

/** Predicates on the forms of a cell's query; every given one must hold. */
export interface FormFilter {
  /** One of the `.`-separated parts of `variant.pattern`. */
  readonly pattern?: string;
  readonly condition?: string;
  readonly notCondition?: string;
  /** A subject part of the form has this text. */
  readonly subjectText?: string;
}

export interface Cell {
  readonly mood: string;
  readonly tense: string;
  readonly voice?: Voice;
  readonly person?: Person;
  readonly number?: GrammaticalNumber;
  readonly subject?: string;
  readonly agreement?: Agreement;
  /** The label of the query that answers the cell; omitted: `default`; null: no query does (only with `absent`). */
  readonly query?: string | null;
  readonly only?: FormFilter;
  /** Compare region by region: an engine form with a region reads `text (REGION)`, an expected `{text, region}` likewise. */
  readonly byRegion?: true;
  readonly forms?: readonly ExpectedForm[];
  readonly absent?: true;
  readonly unmodelled?: string;
}
