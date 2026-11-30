/** The reference data validator (`load.ts`) and the counts (`counts.ts`), on synthetic files. */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import type { Cell, Dataset, Table } from './artifact.ts';
import { summarize } from './counts.ts';
import { artifactHash, artifactProblems, cellOrder, corpusDirectory, fields } from './load.ts';
import { engineVocabulary } from './vocabulary.ts';

const order = cellOrder(engineVocabulary().languages.de);
const sein = (cells: readonly Cell[], extra: Partial<Table> = {}): Table => ({
  id: 'de/sein', infinitive: 'sein', ...extra,
  queries: extra.queries ?? { default: { infinitive: 'sein' }, formal: { infinitive: 'sein', mood: 'imperative', subject: '2.formal' } },
  cells,
});
const present: Cell = { mood: 'indicative', tense: 'present', person: 1, number: 'singular', subject: '1sg', forms: ['ich bin'] };
const formal: Cell = { mood: 'imperative', tense: 'present', person: 3, number: 'plural', subject: '2.formal', query: 'formal', forms: ['seien Sie', 'sind Sie'] };
const participle: Cell = { mood: 'participle', tense: 'past', forms: ['gewesen'] };

function dataset(tables: readonly Table[], extra: Partial<Dataset> = {}): Dataset {
  const sorted = tables.map(table => ({ ...table, cells: [...table.cells].sort(order) }));
  return { id: 'reference', slots: 'subject', render: 'full', unmodelled: [], counts: { ...summarize({ tables: sorted }), corrected: 0 }, tables: sorted, ...extra };
}

/** A file of `datasets` with a correct hash, laid out as JSON.stringify does (the hash covers any layout). */
function file(datasets: readonly Dataset[]): { value: unknown; text: string } {
  const blank = JSON.stringify({ schema: 'verbodrome-corpus/1', language: 'de', hash: '', datasets }, null, 2);
  const text = blank.replace('"hash": ""', `"hash": "${artifactHash(blank)}"`);
  return { value: JSON.parse(text), text };
}
const problems = (datasets: readonly Dataset[]): string[] => {
  const { value, text } = file(datasets);
  return artifactProblems(value, 'de', text);
};

describe('the reference data validator', () => {
  it('accepts a well-formed file', () => {
    expect(problems([dataset([sein([formal, present, participle])])])).toEqual([]);
  });

  it('checks the hash over the bytes, with the hash value blanked', () => {
    const { value, text } = file([dataset([sein([present, formal])])]);
    expect(artifactProblems(value, 'de', text)).toEqual([]);
    expect(artifactProblems(value, 'de', text.replace('ich bin', 'ich bim')).join()).toMatch(/does not match the file/u);
    expect(artifactHash(text)).toBe(artifactHash(text.replace(/"hash": "sha256:[0-9a-f]{64}"/u, '"hash": ""')));
  });

  it('rejects unknown keys, a missing expectation and two expectations', () => {
    expect(problems([dataset([sein([{ ...present, heading: 'x' } as Cell, formal])])]).join()).toMatch(/unknown key heading/u);
    expect(problems([dataset([sein([{ mood: 'indicative', tense: 'present', person: 1, number: 'singular', subject: '1sg' }, formal])])]).join())
      .toMatch(/exactly one of forms/u);
    expect(problems([dataset([sein([{ ...present, absent: true }, formal])])]).join()).toMatch(/exactly one of forms/u);
  });

  it('checks every target against the engine, except in unmodelled cells', () => {
    expect(problems([dataset([sein([{ ...present, tense: 'aorist' }, formal])])]).join()).toMatch(/indicative.aorist is not in the catalogue/u);
    expect(problems([dataset([sein([{ ...present, subject: '2sg' }, formal])])]).join()).toMatch(/subject 2sg is 2 singular/u);
    expect(problems([dataset([sein([{ ...present, voice: 'passive' }, formal])])]).join()).toMatch(/voice passive/u);
    expect(problems([dataset([sein([{ mood: 'participle', tense: 'past', agreement: { gender: 'feminine', number: 'plural' }, forms: ['x'] }, present, formal])])]).join())
      .toMatch(/agreement/u);
    expect(problems([dataset([sein([{ mood: 'participle', tense: 'past', person: 1, number: 'singular', forms: ['x'] }, present, formal])])]).join())
      .toMatch(/non-finite cell has no person/u);
    const unmodelled: Cell = { mood: 'indicative', tense: 'aorist', unmodelled: 'not-a-tense' };
    expect(problems([dataset([sein([present, formal, unmodelled])], { unmodelled: ['not-a-tense'] })])).toEqual([]);
  });

  it('checks the unmodelled codes: declared, used, sorted', () => {
    const unmodelled: Cell = { mood: 'indicative', tense: 'aorist', unmodelled: 'not-a-tense' };
    expect(problems([dataset([sein([present, formal, unmodelled])])]).join()).toMatch(/undeclared unmodelled code not-a-tense/u);
    expect(problems([dataset([sein([present, formal])], { unmodelled: ['spare'] })]).join()).toMatch(/unmodelled code spare is not used/u);
    expect(problems([dataset([sein([present, formal, unmodelled, { ...unmodelled, unmodelled: 'a-code' }])], { unmodelled: ['not-a-tense', 'a-code'] })]).join())
      .toMatch(/sorted unique codes/u);
  });

  it('checks the queries: a default, accepted by the engine, each asked, and only asked ones referenced', () => {
    expect(problems([dataset([sein([present, { ...formal, query: 'other' }])])]).join()).toMatch(/query other/u);
    expect(problems([dataset([sein([present])])]).join()).toMatch(/no cell asks query formal/u);
    expect(problems([dataset([sein([present], { queries: { default: { infinitive: 'sein', mood: 'nonsense' } } })])]).join()).toMatch(/query default/u);
    expect(problems([dataset([sein([present], { queries: { default: { infinitive: 'sein', language: 'de' } } })])]).join()).toMatch(/no language/u);
    expect(problems([dataset([sein([{ ...present, query: null }, formal])])]).join()).toMatch(/query null is only for an absent cell/u);
    expect(problems([dataset([sein([{ ...present, query: 'default' }, formal])])]).join()).toMatch(/query default/u);
    const absent: Cell = { mood: 'indicative', tense: 'present', person: 1, number: 'singular', subject: '1sg', query: null, absent: true };
    expect(problems([dataset([sein([absent, present, formal])])])).toEqual([]);
  });

  it('refuses a query for another verb than the table\'s, and a form given twice in a cell', () => {
    expect(problems([dataset([sein([present, formal], { queries: { default: { infinitive: 'sein' }, formal: { infinitive: 'haben', mood: 'imperative', subject: '2.formal' } } })])]).join())
      .toMatch(/query formal asks for haben, not sein/u);
    expect(problems([dataset([sein([present, { ...formal, forms: ['seien Sie', 'seien Sie'] }])])]).join()).toMatch(/a form given twice: seien Sie/u);
    expect(problems([dataset([sein([present, formal], { context: { gender: 'x' } } as Partial<Table>)])]).join()).toMatch(/unknown key context/u);
  });

  it('checks the canonical order of tables, cells and forms', () => {
    const good = dataset([sein([present, formal])]);
    expect(problems([{ ...good, tables: [{ ...good.tables[0]!, cells: [...good.tables[0]!.cells].reverse() }] }]).join()).toMatch(/canonical order/u);
    expect(problems([dataset([sein([present, { ...formal, forms: ['sind Sie', 'seien Sie'] }])])]).join()).toMatch(/forms are not sorted/u);
    const two = dataset([sein([present, formal]), sein([present, formal], { id: 'de/haben', infinitive: 'haben', queries: { default: { infinitive: 'haben' }, formal: { infinitive: 'haben', mood: 'imperative', subject: '2.formal' } } })]);
    expect(problems([two]).join()).toMatch(/not in id order/u);
    expect(problems([{ ...two, tables: [...two.tables].reverse() }])).toEqual([]);
  });

  it('keeps source and page for the wiktionary dataset, and the datasets in order', () => {
    const source = {
      name: 'English Wiktionary', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      attribution: 'English Wiktionary contributors; adapted', retrieved: '2026-11-27', modules: { 'Module:x': 1 },
    } as const;
    const page = { title: 'sein', revid: 1, url: 'https://x', history: 'https://y' };
    const wiktionary = dataset([sein([present, formal], { page })], { id: 'wiktionary', source });
    const reference = dataset([sein([present, formal])]);
    expect(problems([reference, wiktionary])).toEqual([]);
    expect(problems([wiktionary, reference]).join()).toMatch(/reference, then wiktionary/u);
    expect(problems([{ ...reference, source }]).join()).toMatch(/only a wiktionary dataset has a source/u);
    expect(problems([dataset([sein([present, formal], { page })])]).join()).toMatch(/only a wiktionary table has a page/u);
    expect(problems([{ ...wiktionary, source: { ...source, attribution: 'English Wiktionary contributors' } }]).join()).toMatch(/attribution/u);
  });

  it('allows exactly the keys schema.json declares, level by level', () => {
    const schema = JSON.parse(readFileSync(new URL('./schema.json', import.meta.url), 'utf8')) as {
      properties: Record<string, unknown>; $defs: Record<string, { properties: Record<string, { properties?: Record<string, unknown> }> }>;
    };
    const keysOf = (properties: Record<string, unknown>) => Object.keys(properties).sort();
    expect(keysOf(schema.properties)).toEqual([...fields.artifact].sort());
    for (const level of ['dataset', 'source', 'counts', 'table', 'cell'] as const) expect(keysOf(schema.$defs[level]!.properties), level).toEqual([...fields[level]].sort());
    expect(schema.$defs.table!.properties.context).toBeUndefined();
    expect(keysOf(schema.$defs.table!.properties.page!.properties!)).toEqual([...fields.page].sort());
    expect(keysOf(schema.$defs.cell!.properties.agreement!.properties!)).toEqual([...fields.agreement].sort());
    expect(keysOf(schema.$defs.cell!.properties.only!.properties!)).toEqual([...fields.only].sort());
  });
});

describe('the counts of a dataset', () => {
  it('follow from its cells', () => {
    const absent: Cell = { mood: 'indicative', tense: 'present', person: 2, number: 'singular', subject: '2sg', absent: true };
    const unmodelled: Cell = { mood: 'indicative', tense: 'aorist', unmodelled: 'x' };
    const duplicate: Cell = { ...present, forms: ['ich bin', 'bin ich'] };
    expect(summarize({ tables: [sein([present, formal, absent, unmodelled, duplicate]), sein([present], { id: 'de/x' })] })).toEqual({
      tables: 2, infinitives: 1, cells: 6, available: 4, absent: 1, unmodelled: 1, forms: 6, targets: 5,
    });
  });
});

describe('the reference data directory', () => {
  afterEach(() => {
    delete process.env.VERBODROME_CORPUS_DIR;
  });

  it('is data/ next to the loader unless VERBODROME_CORPUS_DIR names another', () => {
    expect(corpusDirectory().href).toMatch(/\/tests\/corpus\/data\/$/u);
    process.env.VERBODROME_CORPUS_DIR = '/tmp/elsewhere';
    expect(corpusDirectory().href).toBe('file:///tmp/elsewhere/');
  });
});
