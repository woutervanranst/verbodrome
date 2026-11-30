/**
 * Every cell of the reference data against the engine (`compare.ts` says how): each expected form generated, no form
 * for an absent cell (and the target declared unavailable where the dataset's settings ask for it), no untagged extra
 * form where the extras guard is on, and the expected auxiliaries of a table. Latin is compared exactly; a failing Latin
 * cell also says whether it fails without vowel length (`looseKey`). Unmodelled cells are counted, never compared.
 *
 * The data is read from `data/` or `$VERBODROME_CORPUS_DIR`. With `$VERBODROME_REFERENCE_REPORT` set, every failing cell
 * is also appended there as one JSON line, for tools that adjudicate a disagreement. What to do when a cell fails:
 * docs/pack-authoring.md, "When a reference cell fails".
 */
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolvedTargetKey } from '../../src/catalogue.js';
import type { Language } from '../../src/types.js';
import type { Cell, Dataset, Table } from './artifact.ts';
import { candidates, cellLabel, cellSatisfied, declaredUnavailable, expectedTexts, runQueries, untaggedExtras } from './compare.ts';
import { corpusLanguages, loadArtifact } from './load.ts';
import { settingsOf } from './settings.ts';

interface Failure {
  readonly language: Language;
  readonly dataset: Dataset['id'];
  readonly table: string;
  readonly cell: Cell | null;
  readonly label: string;
  readonly problem: string;
  readonly generated: readonly string[];
}

const report = process.env.VERBODROME_REFERENCE_REPORT;
const tables = corpusLanguages.flatMap(language => loadArtifact(language).datasets
  .flatMap(dataset => dataset.tables.map(table => [`${language} ${dataset.id} ${table.id}`, { language, dataset, table }] as const)));

function failures(language: Language, dataset: Dataset, table: Table): Failure[] {
  const settings = settingsOf(language, dataset.id);
  const results = runQueries(language, table);
  const found: Failure[] = [];
  const fail = (cell: Cell | null, problem: string, generated: readonly string[] = []): void => {
    found.push({ language, dataset: dataset.id, table: table.id, cell, label: cell ? cellLabel(dataset, table, cell) : `${dataset.id} ${table.id}`, problem, generated });
  };
  for (const cell of table.cells) {
    if (cell.unmodelled !== undefined) {
      if (!(cell.unmodelled in settings.unmodelled)) fail(cell, `undeclared unmodelled code ${cell.unmodelled}`);
      continue;
    }
    const absent = cell.absent === true;
    const expected = expectedTexts(cell);
    const forms = candidates(dataset, language, cell, results);
    const texts = forms.map(form => form.text);
    const verdict = cellSatisfied(forms, expected, absent);
    if (verdict.missing.length) {
      const loose = settings.looseKey ? new Set(texts.map(settings.looseKey)) : null;
      const level = loose === null ? '' : verdict.missing.every(text => loose.has(settings.looseKey!(text)))
        ? ' (vowel length only)' : ' (also without vowel length)';
      fail(cell, `missing ${verdict.missing.join(', ')}${level}`, texts);
    }
    if (verdict.unexpected.length) fail(cell, `an absent cell has forms: ${verdict.unexpected.join(', ')}`, texts);
    if (absent && settings.declaredUnavailable && !declaredUnavailable(dataset, cell, results)) fail(cell, 'the engine does not declare the target unavailable', texts);
    if (!absent && settings.requireTaggedExtras) {
      const extras = untaggedExtras(forms, expected, resolvedTargetKey, form => settings.acceptsUntagged?.(form, table) ?? false);
      if (extras.length) fail(cell, `generated beyond the expected forms without a variant tag: ${extras.map(form => form.text).join(', ')}`, texts);
    }
  }
  if (table.auxiliaries) {
    const analysis = results.get('default')!.analysis;
    const engine = [...new Set([analysis, ...analysis.alternatives ?? []].flatMap(item => item.auxiliaries))].sort();
    if (engine.join() !== [...table.auxiliaries].sort().join()) fail(null, `auxiliaries ${engine.join(', ')}, expected ${table.auxiliaries.join(', ')}`);
  }
  return found;
}

describe('the engine against the reference data', () => {
  it('has tables in every dataset', () => {
    expect(tables.length).toBe(840 + 3 * 63);
  });

  it.each(tables)('%s', (_, { language, dataset, table }) => {
    const found = failures(language, dataset, table);
    if (report) for (const failure of found) appendFileSync(report, `${JSON.stringify(failure)}\n`);
    expect(found.map(failure => `${failure.label}: ${failure.problem}${failure.generated.length ? `; generated ${failure.generated.join(' | ')}` : ''}`)).toEqual([]);
  });
});
