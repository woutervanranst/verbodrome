/** Guards over the Spanish reference data: tagged variants (with the known extras), coverage, misnamed blocks. */
import { describe, expect, it } from 'vitest';
import { getCatalogue } from '../../src/index.js';
import { cellsPerTarget, comparedCells, indistinguishable, referenceTables, tagged } from '../corpus/guards.ts';

const reference = referenceTables('es');
const compared = comparedCells('es', reference);

describe('Spanish reference guards', () => {
  it('tags every form the reference does not give, the known extras among them', () => {
    const extras = compared.flatMap(({ table, expected, forms }) => forms.filter(form => !expected.includes(form.text))
      .map(form => ({ text: `${table.infinitive}: ${form.text}`, tagged: tagged(form) })));
    expect(extras.filter(extra => !extra.tagged)).toEqual([]);
    const texts = extras.map(extra => extra.text);
    for (const known of ['yacer: yo yazco', 'yacer: yo yago', 'roer: yo roigo', 'roer: yo royo', 'erguir: yo irgo', 'satisfacer: satisface',
      'predecir: yo prediré', 'ir: vamos', 'yacer: yaz', 'errar: yo erro', 'raer: yo rayo', 'podrir: pudrir']) {
      expect(texts).toContain(known);
    }
  });

  it('never returns two indistinguishable forms: every form after the preferred one carries a tag', () => {
    for (const { table, forms } of reference.tables) expect(indistinguishable(forms).map(form => form.text), table.id).toEqual([]);
  });

  it('covers every catalogue entry with at least one cell', () => {
    const covered = new Set(reference.tables.flatMap(({ table }) => table.cells.map(cell => `${cell.mood}.${cell.tense}`)));
    expect(getCatalogue('es').map(entry => `${entry.mood}.${entry.tense}`).filter(id => !covered.has(id))).toEqual([]);
  });

  it('has the cells of each target the source columns name wrongly: six per verb, one for the gerunds', () => {
    const counts = cellsPerTarget(reference.tables);
    expect(['indicative.past_anterior', 'indicative.future_perfect', 'subjunctive.past', 'subjunctive.future_perfect', 'gerund.present', 'gerund.past']
      .map(target => counts.get(target))).toEqual([534, 534, 534, 534, 89, 89]);
  });
});
