/**
 * Loads and validates the reference data (`data/<language>.json`, or `$VERBODROME_CORPUS_DIR/<language>.json`). The
 * validation is hand-written, so the repository needs no schema library: the file's shape (`schema.json`), its hash,
 * its canonical order, and its agreement with the live engine (every mood and tense in the catalogue, every subject a
 * slot with the cell's person and number, every voice and agreement known, every query accepted by the option parser).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { languages, parseConjugationOptions } from '../../src/index.js';
import type { Language } from '../../src/types.js';
import { artifactSchema } from './artifact.ts';
import type { Cell, CorpusArtifact, Dataset, DatasetId, ExpectedForm } from './artifact.ts';
import { engineVocabulary } from './vocabulary.ts';
import type { LanguageVocabulary } from './vocabulary.ts';

/** The keys each level of the file may have (`schema.json` lists the same; `load.test.ts` keeps them equal). */
export const fields = {
  artifact: ['schema', 'language', 'hash', 'datasets'],
  dataset: ['id', 'slots', 'render', 'source', 'unmodelled', 'counts', 'tables'],
  source: ['name', 'licence', 'licenceUrl', 'attribution', 'retrieved', 'modules'],
  counts: ['tables', 'infinitives', 'cells', 'available', 'absent', 'unmodelled', 'forms', 'targets', 'corrected', 'correctedByKind'],
  table: ['id', 'infinitive', 'page', 'queries', 'auxiliaries', 'cells'],
  page: ['title', 'lemma', 'revid', 'url', 'history'],
  cell: ['mood', 'tense', 'voice', 'person', 'number', 'subject', 'agreement', 'query', 'only', 'byRegion', 'forms', 'absent', 'unmodelled'],
  agreement: ['gender', 'number', 'case'],
  only: ['pattern', 'condition', 'notCondition', 'subjectText'],
} as const;

const datasetOrder: readonly DatasetId[] = ['reference', 'wiktionary'];

/** The directory of the reference data: `data/` next to this module, or `$VERBODROME_CORPUS_DIR`. */
export function corpusDirectory(): URL {
  const override = process.env.VERBODROME_CORPUS_DIR;
  return override ? pathToFileURL(override.endsWith('/') ? override : `${override}/`) : new URL('./data/', import.meta.url);
}

/** `sha256:` and the sha256 of the text with the hash value blanked (`"hash": ""`). */
export function artifactHash(text: string): string {
  return `sha256:${createHash('sha256').update(text.replace(/"hash": "(?:sha256:[0-9a-f]{64})?"/u, '"hash": ""')).digest('hex')}`;
}

const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
type Key = readonly (number | string)[];
const compareKeys = (a: Key, b: Key): number => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? -Infinity;
    const y = b[i] ?? -Infinity;
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : 1;
    return byCodePoint(String(x), String(y));
  }
  return 0;
};
const position = (list: readonly string[], value: string | undefined): number => (value === undefined ? -1 : list.indexOf(value));

/** The text a form is sorted and compared by: the text, or `text (REGION)`. */
export const formKey = (form: ExpectedForm): string => typeof form === 'string' ? form : `${form.text} (${form.region})`;

/**
 * The canonical order of the cells of a table: catalogue order of mood and tense (pairs outside the catalogue after
 * every catalogue pair, by name), then voice, slot (none; person and number; subject, in the engine's order),
 * agreement (gender, number, case in the engine's order), query (default first, then null, then by label), `only`,
 * `byRegion`, and the expectation (forms, absent, unmodelled).
 */
export function cellOrder(vocabulary: LanguageVocabulary): (a: Cell, b: Cell) => number {
  const catalogue = vocabulary.catalogue.map(entry => `${entry.mood}.${entry.tense}`);
  const subjects = vocabulary.subjects.map(slot => slot.id);
  const persons = ['1.singular', '2.singular', '3.singular', '1.plural', '2.plural', '3.plural'];
  const agreement = vocabulary.agreement ?? { genders: [], numbers: [], cases: [] };
  const key = (cell: Cell): Key => {
    const pair = `${cell.mood}.${cell.tense}`;
    const at = catalogue.indexOf(pair);
    return [
      at < 0 ? catalogue.length : at, at < 0 ? pair : '',
      position(vocabulary.voices, cell.voice),
      cell.subject !== undefined ? 2 : cell.person !== undefined ? 1 : 0,
      cell.subject !== undefined ? position(subjects, cell.subject) : position(persons, cell.person === undefined ? undefined : `${cell.person}.${cell.number}`),
      cell.agreement ? 1 : 0,
      position(agreement.genders, cell.agreement?.gender), position(agreement.numbers, cell.agreement?.number), position(agreement.cases, cell.agreement?.case),
      cell.query === undefined ? 0 : cell.query === null ? 1 : 2, cell.query ?? '',
      cell.only ? JSON.stringify(cell.only) : '',
      cell.byRegion ? 1 : 0,
      cell.forms ? 0 : cell.absent ? 1 : 2,
      cell.forms ? JSON.stringify(cell.forms) : cell.unmodelled ?? '',
    ];
  };
  return (a, b) => compareKeys(key(a), key(b));
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const isInteger = (value: unknown): value is number => Number.isInteger(value);

/** Every way `value` fails to be valid reference data of `language`; empty when it is valid. `text` adds the hash check. */
export function artifactProblems(value: unknown, language: Language, text?: string): string[] {
  const problems: string[] = [];
  const fail = (where: string, why: string): void => {
    if (problems.length < 50) problems.push(`${where}: ${why}`);
  };
  const keys = (where: string, object: Record<string, unknown>, allowed: readonly string[], required: readonly string[]): void => {
    for (const key of Object.keys(object)) if (!allowed.includes(key)) fail(where, `unknown key ${key}`);
    for (const key of required) if (!(key in object)) fail(where, `missing ${key}`);
  };
  if (!isRecord(value)) return ['the file is not an object'];
  keys(language, value, fields.artifact, fields.artifact);
  if (value.schema !== artifactSchema) fail(language, `schema is not ${artifactSchema}`);
  if (value.language !== language) fail(language, `language is ${String(value.language)}`);
  if (typeof value.hash !== 'string' || !/^sha256:[0-9a-f]{64}$/u.test(value.hash)) fail(language, 'malformed hash');
  else if (text !== undefined && artifactHash(text) !== value.hash) fail(language, `hash ${value.hash} does not match the file (${artifactHash(text)})`);
  const vocabulary = engineVocabulary().languages[language];
  const datasets = Array.isArray(value.datasets) ? value.datasets : [];
  if (!datasets.length || datasets.length > 2) fail(language, 'one or two datasets');
  const ids = datasets.map(dataset => (isRecord(dataset) ? dataset.id : undefined));
  if (ids.some(id => !datasetOrder.includes(id as DatasetId)) || new Set(ids).size !== ids.length
    || ids.join() !== datasetOrder.filter(id => ids.includes(id)).join()) fail(language, `datasets ${ids.join(', ')}: reference, then wiktionary, once each`);
  const order = cellOrder(vocabulary);
  for (const dataset of datasets) {
    if (!isRecord(dataset)) {
      fail(language, 'a dataset is not an object');
      continue;
    }
    const at = `${language} ${String(dataset.id)}`;
    keys(at, dataset, fields.dataset, fields.dataset.filter(key => key !== 'source'));
    if (!['subject', 'person-number'].includes(dataset.slots as string)) fail(at, 'slots');
    if (!['full', 'bare'].includes(dataset.render as string)) fail(at, 'render');
    const wiktionary = dataset.id === 'wiktionary';
    if (wiktionary !== ('source' in dataset)) fail(at, wiktionary ? 'a wiktionary dataset needs a source' : 'only a wiktionary dataset has a source');
    if (isRecord(dataset.source)) {
      const source = dataset.source;
      keys(`${at} source`, source, fields.source, fields.source);
      if (source.licence !== 'CC BY-SA 4.0' || source.licenceUrl !== 'https://creativecommons.org/licenses/by-sa/4.0/') fail(`${at} source`, 'licence');
      if (typeof source.attribution !== 'string' || !source.attribution.includes('adapted')) fail(`${at} source`, 'attribution');
      if (typeof source.retrieved !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(source.retrieved)) fail(`${at} source`, 'retrieved');
      if (!isRecord(source.modules) || !Object.values(source.modules).every(isInteger)) fail(`${at} source`, 'modules');
    }
    if (!isRecord(dataset.counts)) fail(at, 'counts');
    else {
      keys(`${at} counts`, dataset.counts, fields.counts, fields.counts.filter(key => key !== 'correctedByKind'));
      for (const [key, count] of Object.entries(dataset.counts)) {
        if (key === 'correctedByKind') {
          if (!isRecord(count) || !Object.values(count).every(isInteger)) fail(`${at} counts`, key);
        } else if (!isInteger(count) || count < 0) fail(`${at} counts`, key);
      }
    }
    const declared = Array.isArray(dataset.unmodelled) ? dataset.unmodelled : [];
    if (!Array.isArray(dataset.unmodelled) || declared.some(code => typeof code !== 'string' || !/^[a-z][a-z0-9-]*$/u.test(code))
      || declared.join() !== [...new Set(declared as string[])].sort(byCodePoint).join()) fail(at, 'unmodelled must list sorted unique codes');
    const used = new Set<string>();
    const tables = Array.isArray(dataset.tables) ? dataset.tables : [];
    if (!tables.length) fail(at, 'no tables');
    let previousId = '';
    for (const table of tables) {
      if (!isRecord(table)) {
        fail(at, 'a table is not an object');
        continue;
      }
      const where = `${at} ${String(table.id)}`;
      keys(where, table, fields.table, ['id', 'infinitive', 'queries', 'cells']);
      if (typeof table.id !== 'string' || !table.id.startsWith(`${language}/`)) fail(where, 'id');
      else {
        if (byCodePoint(previousId, table.id) >= 0) fail(where, 'tables are not in id order, or an id repeats');
        previousId = table.id;
      }
      if (typeof table.infinitive !== 'string' || !table.infinitive) fail(where, 'infinitive');
      if (wiktionary !== ('page' in table)) fail(where, wiktionary ? 'a wiktionary table needs a page' : 'only a wiktionary table has a page');
      if (isRecord(table.page)) {
        keys(`${where} page`, table.page, fields.page, ['title', 'revid', 'url', 'history']);
        if (typeof table.page.title !== 'string' || !isInteger(table.page.revid) || typeof table.page.url !== 'string' || typeof table.page.history !== 'string') fail(where, 'page');
      }
      if ('auxiliaries' in table && (!Array.isArray(table.auxiliaries) || !table.auxiliaries.every(item => typeof item === 'string'))) fail(where, 'auxiliaries');
      const queries = isRecord(table.queries) ? table.queries : {};
      if (!('default' in queries)) fail(where, 'no default query');
      for (const [label, options] of Object.entries(queries)) {
        if (!isRecord(options) || typeof options.infinitive !== 'string' || 'language' in options) {
          fail(where, `query ${label} must have an infinitive and no language`);
          continue;
        }
        if (options.infinitive !== table.infinitive) fail(where, `query ${label} asks for ${options.infinitive}, not ${String(table.infinitive)}`);
        try {
          parseConjugationOptions({ ...options, language } as never);
        } catch (error) {
          fail(where, `query ${label}: ${(error as Error).message}`);
        }
      }
      const asked = new Set<string>();
      const cells = Array.isArray(table.cells) ? table.cells : [];
      if (!cells.length) fail(where, 'no cells');
      let previous: Cell | undefined;
      for (const [index, raw] of cells.entries()) {
        const there = `${where} cell ${index}`;
        if (!isRecord(raw)) {
          fail(there, 'not an object');
          continue;
        }
        keys(there, raw, fields.cell, ['mood', 'tense']);
        const cell = raw as unknown as Cell;
        if (typeof cell.mood !== 'string' || typeof cell.tense !== 'string') fail(there, 'mood and tense');
        const expectations = ['forms', 'absent', 'unmodelled'].filter(key => key in raw);
        if (expectations.length !== 1) fail(there, 'exactly one of forms, absent and unmodelled');
        if ('forms' in raw) {
          const forms = Array.isArray(cell.forms) ? cell.forms : [];
          if (!forms.length || !forms.every(form => typeof form === 'string'
            || (isRecord(form) && Object.keys(form).join() === 'text,region' && typeof form.text === 'string' && typeof form.region === 'string'))) {
            fail(there, 'forms');
          } else if (forms.map(formKey).join('\n') !== forms.map(formKey).sort(byCodePoint).join('\n')) fail(there, 'forms are not sorted');
          else {
            const twice = forms.map(formKey).filter((text, index, all) => all.indexOf(text) !== index);
            if (twice.length) fail(there, `a form given twice: ${twice.join(', ')}`);
          }
        }
        if ('absent' in raw && cell.absent !== true) fail(there, 'absent must be true');
        if ('byRegion' in raw && cell.byRegion !== true) fail(there, 'byRegion must be true');
        if ('unmodelled' in raw) {
          if (typeof cell.unmodelled !== 'string' || !declared.includes(cell.unmodelled)) fail(there, `undeclared unmodelled code ${String(cell.unmodelled)}`);
          else used.add(cell.unmodelled);
        }
        if (('person' in raw) !== ('number' in raw)) fail(there, 'person and number come together');
        if ('person' in raw && ![1, 2, 3].includes(cell.person as number)) fail(there, 'person');
        if ('number' in raw && !['singular', 'plural'].includes(cell.number as string)) fail(there, 'number');
        if ('query' in raw) {
          if (cell.query === null) {
            if (!cell.absent) fail(there, 'query null is only for an absent cell');
          } else if (typeof cell.query !== 'string' || !(cell.query in queries) || cell.query === 'default') fail(there, `query ${String(cell.query)}`);
        }
        if (cell.query !== null) asked.add(cell.query ?? 'default');
        if ('only' in raw) {
          if (!isRecord(raw.only) || !Object.keys(raw.only).length || !Object.values(raw.only).every(item => typeof item === 'string')) fail(there, 'only');
          else keys(`${there} only`, raw.only, fields.only, []);
        }
        if ('agreement' in raw) {
          if (!isRecord(raw.agreement)) fail(there, 'agreement');
          else keys(`${there} agreement`, raw.agreement, fields.agreement, ['gender', 'number']);
        }
        if (cell.unmodelled === undefined) {
          // A modelled cell must name a target the engine has.
          const entry = vocabulary.catalogue.find(item => item.mood === cell.mood && item.tense === cell.tense);
          if (!entry) fail(there, `${cell.mood}.${cell.tense} is not in the catalogue`);
          else {
            if (entry.finite !== (cell.person !== undefined)) fail(there, entry.finite ? 'a finite cell needs person and number' : 'a non-finite cell has no person');
            if (cell.voice !== undefined && !(entry.voices ?? []).includes(cell.voice)) fail(there, `voice ${cell.voice}`);
          }
          if (cell.subject !== undefined) {
            const slot = vocabulary.subjects.find(item => item.id === cell.subject);
            if (!slot) fail(there, `subject ${cell.subject}`);
            else if (slot.person !== cell.person || slot.number !== cell.number) fail(there, `subject ${cell.subject} is ${slot.person} ${slot.number}`);
            if (dataset.slots === 'person-number') fail(there, 'a person-number dataset names no subject');
          }
          if (cell.agreement) {
            const allowed = vocabulary.agreement;
            if (!allowed || !allowed.genders.includes(cell.agreement.gender) || !allowed.numbers.includes(cell.agreement.number)
              || (cell.agreement.case !== undefined && !allowed.cases.includes(cell.agreement.case))) fail(there, `agreement ${JSON.stringify(cell.agreement)}`);
          }
        }
        if (previous && order(previous, cell) > 0) fail(there, 'cells are not in canonical order');
        previous = cell;
      }
      for (const label of Object.keys(queries)) if (!asked.has(label)) fail(where, `no cell asks query ${label}`);
    }
    for (const code of declared) if (!used.has(code as string)) fail(at, `unmodelled code ${String(code)} is not used`);
  }
  return problems;
}

export function assertArtifact(value: unknown, language: Language, text?: string): asserts value is CorpusArtifact {
  const problems = artifactProblems(value, language, text);
  if (problems.length) throw new Error(`Invalid reference data for ${language}:\n${problems.join('\n')}`);
}

/** The text of a language's file. */
export function artifactText(language: Language): string {
  return readFileSync(new URL(`${language}.json`, corpusDirectory()), 'utf8');
}

const loaded = new Map<Language, CorpusArtifact>();

/** A language's reference data, validated (once per run). */
export function loadArtifact(language: Language): CorpusArtifact {
  const cached = loaded.get(language);
  if (cached) return cached;
  const text = artifactText(language);
  const value: unknown = JSON.parse(text);
  assertArtifact(value, language, text);
  loaded.set(language, value);
  return value;
}

/** The languages that have reference data, in engine order. */
export const corpusLanguages: readonly Language[] = languages;

export function dataset(language: Language, id: DatasetId): Dataset | undefined {
  return loadArtifact(language).datasets.find(item => item.id === id);
}

/** The distinct infinitives of a dataset, in table order. */
export function infinitives(language: Language, id: DatasetId = 'reference'): string[] {
  return [...new Set(dataset(language, id)?.tables.map(table => table.infinitive) ?? [])];
}
