/** Guards over the Italian reference data: its final forms where the grammars differ, and tagged extra forms. */
import { describe, expect, it } from 'vitest';
import { resolvedTargetKey } from '../../src/catalogue.js';
import type { ConjugatedForm } from '../../src/types.js';
import { comparedCells, referenceTables } from '../corpus/guards.ts';

const reference = referenceTables('it');
const compared = comparedCells('it', reference);
const cellOf = (infinitive: string, mood: string, tense: string, subject?: string) => reference.tables.find(({ table }) => table.infinitive === infinitive)!
  .table.cells.find(cell => cell.mood === mood && cell.tense === tense && (subject === undefined || cell.subject === subject))!;

describe('Italian reference guards', () => {
  it('gives the corrected forms: no dètte for dare, both present participles of salire, the congiuntivo passato of andare', () => {
    expect(cellOf('dare', 'indicative', 'simple_past', '3sg.m').forms).toEqual(['lui dette', 'lui diede']);
    expect(cellOf('salire', 'participle', 'present').forms).toEqual(['salente', 'saliente']);
    expect(cellOf('andare', 'subjunctive', 'past', '1sg').forms).toEqual(['io sia andato']);
    const unmodelled = reference.tables.flatMap(({ table }) => table.cells).filter(cell => cell.unmodelled !== undefined);
    expect(unmodelled).toHaveLength(20);
    expect(new Set(unmodelled.map(cell => cell.unmodelled))).toEqual(new Set(['compound-participle']));
  });

  it('tags every extra form: an untagged form beside the first of its target is one the reference expects', () => {
    for (const { table, cell, expected, forms } of compared) {
      const groups = new Map<string, ConjugatedForm[]>();
      for (const form of forms) groups.set(resolvedTargetKey(form.target), [...groups.get(resolvedTargetKey(form.target)) ?? [], form]);
      for (const [first, ...rest] of groups.values()) {
        for (const form of rest) {
          const distinct = form.variant.auxiliary !== first!.variant.auxiliary || form.variant.pattern !== first!.variant.pattern
            || form.variant.usage !== first!.variant.usage || form.variant.condition !== first!.variant.condition;
          expect(distinct || expected.includes(form.text), `${table.id} ${cell.mood}.${cell.tense} ${form.text} beside ${first!.text}`).toBe(true);
        }
      }
    }
  });
});
