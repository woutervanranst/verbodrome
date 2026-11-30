/** Guards over the English reference data: the targets of the misnamed blocks, region labels, tagged extras, coverage. */
import { describe, expect, it } from 'vitest';
import { getCatalogue } from '../../src/index.js';
import { cellsPerTarget, comparedCells, referenceTables, tagged } from '../corpus/guards.ts';
import { settings } from '../corpus/settings.ts';

const reference = referenceTables('en');
const compared = comparedCells('en', reference);
const participle = (infinitive: string) => compared.find(({ table, cell }) => table.infinitive === infinitive && cell.mood === 'participle' && cell.tense === 'past')!;

describe('English reference guards', () => {
  it('pins the cells of the subjunctive perfect and past and the present participle, and the cells compared by region', () => {
    const counts = cellsPerTarget(reference.tables);
    expect([counts.get('subjunctive.perfect'), counts.get('subjunctive.past'), counts.get('participle.present')]).toEqual([870, 870, 145]);
    expect(compared.filter(({ cell }) => cell.byRegion)).toHaveLength(172);
  });

  it('checks region labels where the reference gives them', () => {
    // A cell compared by region reads gotten (US) as "gotten (US)": an unlabelled engine form would not match.
    expect(participle('get').cell.byRegion).toBe(true);
    expect(participle('get').forms.map(form => form.text)).toEqual(['got', 'gotten (US)']);
    expect(participle('win').forms.map(form => form.text)).toEqual(['won']);
  });

  it('tags every generated form the reference does not list', () => {
    for (const { table, cell, expected, forms } of compared) {
      for (const form of forms.filter(item => !expected.includes(item.text))) {
        expect(tagged(form), `${table.id} ${cell.mood}.${cell.tense} ${cell.subject ?? ''} ${form.text}`).toBe(true);
      }
    }
  });

  it('covers every catalogue entry', () => {
    const cells = reference.tables.flatMap(({ table }) => table.cells);
    expect(new Set(cells.map(cell => `${cell.mood}.${cell.tense}`))).toEqual(new Set(getCatalogue('en').map(entry => `${entry.mood}.${entry.tense}`)));
    expect(settings.en.reference?.requireTaggedExtras).toBe(true);
  });
});
