/** The counts of a dataset that follow from its tables; `corrected` and `correctedByKind` do not and are taken as stated. */
import type { Counts, Dataset } from './artifact.ts';

export function summarize(dataset: Pick<Dataset, 'tables'>): Omit<Counts, 'corrected' | 'correctedByKind'> {
  const targets = new Set<string>();
  let cells = 0;
  let absent = 0;
  let unmodelled = 0;
  let forms = 0;
  for (const table of dataset.tables) {
    for (const cell of table.cells) {
      cells++;
      targets.add(JSON.stringify([
        table.id, cell.mood, cell.tense, cell.person ?? null, cell.number ?? null,
        cell.agreement?.gender ?? null, cell.agreement?.number ?? null, cell.agreement?.case ?? null, cell.voice ?? null, cell.subject ?? null,
      ]));
      if (cell.unmodelled !== undefined) unmodelled++;
      else if (cell.absent) absent++;
      else forms += cell.forms?.length ?? 0;
    }
  }
  return {
    tables: dataset.tables.length,
    infinitives: new Set(dataset.tables.map(table => table.infinitive)).size,
    cells, available: cells - absent - unmodelled, absent, unmodelled, forms, targets: targets.size,
  };
}
