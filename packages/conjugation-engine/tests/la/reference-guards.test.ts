/** Guards over the Latin reference data: every catalogue entry in both voices, and the two comparison levels. */
import { describe, expect, it } from 'vitest';
import { getCatalogue, normalizeForComparison } from '../../src/index.js';
import { comparedCells, referenceTables } from '../corpus/guards.ts';
import { dataset } from '../corpus/load.ts';
import { settings } from '../corpus/settings.ts';

const reference = referenceTables('la');

describe('Latin reference guards', () => {
  it('covers every catalogue entry in both voices', () => {
    const covered = new Set(reference.tables.flatMap(({ table }) => table.cells.map(cell => `${cell.mood}.${cell.tense}${cell.voice ? `.${cell.voice}` : ''}`)));
    for (const entry of getCatalogue('la')) {
      for (const voice of entry.voices ?? [undefined]) expect(covered, `${entry.mood}.${entry.tense}.${voice ?? ''}`).toContain(`${entry.mood}.${entry.tense}${voice ? `.${voice}` : ''}`);
    }
  });

  it('compares every cell exactly, vowel length included; the level without vowel length follows from the corrections', () => {
    // The engine's comparison key ignores vowel length; a failing Latin cell reports whether it fails without it too.
    expect(settings.la.reference?.looseKey?.('amāverīs')).toBe(normalizeForComparison('la', 'amāverīs'));
    expect(settings.la.reference?.looseKey?.('amāverīs')).toBe('amaveris');
    // 147 cells were corrected in vowel length only, 107 in their forms or availability: the forms-only corrections pass
    // without vowel length wherever the published (exact) forms pass, which is what this test checks.
    expect(dataset('la', 'reference')?.counts.correctedByKind).toEqual({ form: 107, vowelLength: 147 });
    const compared = comparedCells('la', reference).filter(({ cell }) => !cell.absent);
    const failures = compared.flatMap(({ table, cell, expected, forms }) => {
      const exact = new Set(forms.map(form => form.text));
      return expected.filter(text => !exact.has(text)).map(text => `${table.id} ${cell.mood}.${cell.tense}: ${text}`);
    });
    expect(failures).toEqual([]);
    expect(compared.length).toBe(2_226);
  });
});
