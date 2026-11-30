/** Guards over the German reference data: tagged variants, the reviewed untagged forms, current spelling, coverage. */
import { describe, expect, it } from 'vitest';
import { resolvedTargetKey } from '../../src/catalogue.js';
import { getCatalogue } from '../../src/index.js';
import { untaggedExtras } from '../corpus/compare.ts';
import { cellsPerTarget, comparedCells, indistinguishable, referenceTables, tagged } from '../corpus/guards.ts';
import { reviewedUntagged, settings } from '../corpus/settings.ts';

const reference = referenceTables('de');
const compared = comparedCells('de', reference);
const allForms = reference.tables.flatMap(({ forms }) => forms);
const formsOf = (infinitive: string) => reference.tables.find(({ table }) => table.id === `de/${infinitive}`)!.forms;

/** Every spelling of `text` with one or more of its ss written ß. */
function ßSpellings(text: string): string[] {
  const parts = text.split('ss');
  const spellings: string[] = [];
  for (let mask = 1; mask < 2 ** (parts.length - 1); mask++) {
    spellings.push(parts.slice(1).reduce((joined, part, i) => joined + ((mask >> i) & 1 ? 'ß' : 'ss') + part, parts[0]!));
  }
  return spellings;
}

describe('German reference guards', () => {
  it('never returns two indistinguishable forms: every form after the preferred one carries a tag', () => {
    for (const { table, forms } of reference.tables) expect(indistinguishable(forms).map(form => form.text), table.id).toEqual([]);
  });

  it('pins the reviewed untagged preferred forms the reference lacks, so a new one fails', () => {
    const settingsOfGerman = settings.de.reference!;
    expect(settingsOfGerman.requireTaggedExtras).toBe(true);
    const lacking: string[] = [];
    for (const { table, cell, expected, forms } of compared) {
      if (cell.absent) continue;
      const own = forms.filter(form => !expected.includes(form.text) && !tagged(form));
      // The shared guard finds the same forms in the cell: the extras without a tag but for a condition.
      const shared = untaggedExtras(forms, expected, resolvedTargetKey, form => form.variant.condition !== null);
      expect(shared.map(form => form.text), `${table.id} ${cell.mood}.${cell.tense} ${cell.subject}`).toEqual(own.map(form => form.text));
      for (const form of own) {
        lacking.push(`${table.infinitive}: ${form.text}`);
        expect(settingsOfGerman.acceptsUntagged!(form, table), `${table.infinitive}: ${form.text}`).toBe(true);
      }
    }
    expect([...lacking].sort()).toEqual([...reviewedUntagged].sort());
    expect(reviewedUntagged).toHaveLength(30);
    // -est before -st after d / t in the strong Präteritum (DWDS and Duden print -est first); the bare du-imperative of
    // the mixed verbs and haben (DWDS prints it first); hülfe (Duden: "du hülfest, selten hälfest"). Each is sourced in
    // the lexicon; the reference gives only the other form.
    expect([...lacking].sort()).toEqual([
      'ausladen: du ludest aus', 'bekennen: bekenn', 'bieten: du botest', 'binden: du bandest', 'brennen: brenn', 'einladen: du ludest ein',
      'empfinden: du empfandest', 'fechten: du fochtest', 'finden: du fandest', 'gelten: du galtest', 'haben: hab', 'halten: du hieltest',
      'helfen: du hülfest', 'helfen: er hülfe', 'helfen: ich hülfe', 'helfen: ihr hülfet', 'helfen: sie hülfen', 'helfen: wir hülfen',
      'kennen: kenn', 'laden: du ludest', 'meiden: du miedest', 'nennen: nenn', 'raten: du rietest', 'rennen: renn', 'scheiden: du schiedest',
      'schmelzen: du schmolzest', 'schwinden: du schwandest', 'treten: du tratest', 'vergelten: du vergaltest', 'vertreten: du vertratest',
    ]);
  });

  it('tags the known extras the reference omits or gives alone', () => {
    const find = (infinitive: string, text: string) => formsOf(infinitive).find(form => form.text === text)?.variant;
    expect(find('fahren', 'ich habe gefahren')?.condition).not.toBeNull();
    expect(find('brennen', 'brenne')?.pattern).toBe('long');
    expect(find('schwören', 'ich schwur')?.usage).toBe('dated');
    expect(find('kommen', 'du kämst')?.pattern).toBe('short');
    expect(find('leihen', 'leihe')?.pattern).toBe('long');
    expect(find('stehen', 'ich bin gestanden')?.region).toBe('south');
  });

  it('emits no spelling the 1996 reform replaced: no ß spelling of a reference ss form, no geschrieen or daß', () => {
    const old = new Set(compared.flatMap(({ expected }) => expected.flatMap(ßSpellings)));
    expect(old.size).toBe(OldSpellings);
    expect([...old]).toEqual(expect.arrayContaining(['ich muß', 'du ißt', 'gewußt', 'iß', 'laß', 'ich müßte']));
    expect(allForms.filter(form => old.has(form.text)).map(form => form.text)).toEqual([]);
    expect(allForms.filter(form => /geschrieen|gespieen|\bdaß\b/u.test(form.text))).toEqual([]);
    // müßt, the one old spelling no reference form spells with ss: müssen has no ihr-imperative, which the data marks absent.
    expect(compared.find(({ table, cell }) => table.id === 'de/müssen' && cell.mood === 'imperative' && cell.subject === '2pl')?.cell.absent).toBe(true);
    expect(allForms.some(form => form.text === 'müßt')).toBe(false);
  });

  it('covers every catalogue entry and the seven subject slots', () => {
    const cells = reference.tables.flatMap(({ table }) => table.cells);
    const targets = new Set(cells.map(cell => `${cell.mood}.${cell.tense}`));
    for (const entry of getCatalogue('de')) expect(targets, `${entry.mood}.${entry.tense}`).toContain(`${entry.mood}.${entry.tense}`);
    expect(new Set(cells.flatMap(cell => cell.subject ?? []))).toEqual(new Set(['1sg', '2sg', '3sg', '1pl', '2pl', '3pl', '2.formal']));
  });

  it('has 834 cells (six per verb) of each Konjunktiv target the page headings name wrongly', () => {
    const counts = cellsPerTarget(reference.tables);
    for (const target of ['subjunctive.past', 'conditional.present', 'subjunctive.perfect', 'subjunctive.pluperfect', 'conditional.past']) {
      expect(counts.get(target), target).toBe(834);
    }
  });
});

/** The ß spellings of the reference's ss forms: they cover every old spelling the reference data dropped but müßt. */
const OldSpellings = 936;
