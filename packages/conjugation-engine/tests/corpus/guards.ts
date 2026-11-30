/** Shared helpers of the per-language reference guards (`tests/<lang>/reference-guards.test.ts`). */
import { resolvedTargetKey } from '../../src/catalogue.js';
import type { ConjugatedForm, ConjugationResult, Language } from '../../src/types.js';
import type { Cell, Dataset, Table } from './artifact.ts';
import { candidates, expectedTexts, runQueries } from './compare.ts';
import { dataset } from './load.ts';

/** A form set apart from the preferred one: a pattern, a condition, a region or a non-standard usage. */
export const tagged = (form: ConjugatedForm): boolean =>
  form.variant.pattern !== null || form.variant.condition !== null || (form.variant.region ?? null) !== null || form.variant.usage !== 'standard';

export interface ReferenceTable {
  readonly table: Table;
  readonly results: ReadonlyMap<string, ConjugationResult>;
  /** Every form of every query of the table. */
  readonly forms: readonly ConjugatedForm[];
}

/** The reference dataset of a language with each table's query results. */
export function referenceTables(language: Language): { dataset: Dataset; tables: ReferenceTable[] } {
  const reference = dataset(language, 'reference');
  if (!reference) throw new Error(`No reference data for ${language}.`);
  return {
    dataset: reference,
    tables: reference.tables.map(table => {
      const results = runQueries(language, table);
      return { table, results, forms: [...results.values()].flatMap(result => result.forms) };
    }),
  };
}

/** The modelled cells of the tables with their candidates and expected texts. */
export function comparedCells(language: Language, reference: { dataset: Dataset; tables: readonly ReferenceTable[] }) {
  return reference.tables.flatMap(({ table, results }) => table.cells.flatMap((cell: Cell) => cell.unmodelled === undefined
    ? [{ table, cell, expected: expectedTexts(cell), forms: candidates(reference.dataset, language, cell, results) }] : []));
}

/** Forms after the preferred one of their resolved target that carry no tag. */
export function indistinguishable(forms: readonly ConjugatedForm[]): ConjugatedForm[] {
  const byTarget = new Map<string, ConjugatedForm[]>();
  for (const form of forms) byTarget.set(resolvedTargetKey(form.target), [...byTarget.get(resolvedTargetKey(form.target)) ?? [], form]);
  return [...byTarget.values()].flatMap(group => group.slice(1).filter(form => !tagged(form)));
}

/** How many cells of a dataset name each `mood.tense`. */
export function cellsPerTarget(tables: readonly { table: Table }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { table } of tables) for (const cell of table.cells) counts.set(`${cell.mood}.${cell.tense}`, (counts.get(`${cell.mood}.${cell.tense}`) ?? 0) + 1);
  return counts;
}
