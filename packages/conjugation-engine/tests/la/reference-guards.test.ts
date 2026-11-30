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

  it('compares at two levels: without vowel length (the engine\'s comparison key), then exactly', () => {
    expect(settings.la.reference?.looseKey?.('amāverīs')).toBe(normalizeForComparison('la', 'amāverīs'));
    expect(settings.la.reference?.looseKey?.('amāverīs')).toBe('amaveris');
    // The corrections that changed vowel length only, and those that changed forms.
    expect(dataset('la', 'reference')?.counts.correctedByKind).toEqual({ form: 107, vowelLength: 147 });
    const compared = comparedCells('la', reference).filter(({ cell }) => !cell.absent);
    const key = (text: string) => normalizeForComparison('la', text);
    const failures = compared.flatMap(({ table, cell, expected, forms }) => {
      const loose = new Set(forms.map(form => key(form.text)));
      const exact = new Set(forms.map(form => form.text));
      return [
        ...expected.filter(text => !loose.has(key(text))).map(text => `${table.id} ${cell.mood}.${cell.tense}: ${text} (without vowel length)`),
        ...expected.filter(text => !exact.has(text)).map(text => `${table.id} ${cell.mood}.${cell.tense}: ${text}`),
      ];
    });
    expect(failures).toEqual([]);
    expect(compared.length).toBe(2_226);
  });
});
