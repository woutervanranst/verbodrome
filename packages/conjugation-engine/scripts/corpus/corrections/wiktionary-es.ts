/**
 * The corrections ledger of the en.wiktionary second oracle for Spanish (issue #17). Wiktionary's tables are the output
 * of another engine (Module:es-verb): where a table differs from this pack, a record states what the authority says,
 * never citing Wiktionary itself.
 */
import { startCorrection } from '../model.ts';
import type { CorpusCell, CorpusCorrection, CorpusFile } from '../model.ts';
import type { WiktionaryPage } from '../sources/wiktionary-es.ts';

const dpd = (entry: string): string => `https://www.rae.es/dpd/${entry}`;

const fileOf = (page: WiktionaryPage): CorpusFile => ({
  file: page.title, language: 'es', infinitive: page.title, gender: null, auxiliary: null, pattern: 'default', templatePlaceholders: 0,
  cells: page.cells,
});

export function wiktionarySpanishCorrection(page: WiktionaryPage, cell: CorpusCell, index: number): CorpusCorrection | null {
  if (cell.scope === 'unmodelled') return null;
  const draft = startCorrection(fileOf(page), cell, index);
  const { mood, tense } = cell.target;

  if (page.title === 'bendecir' && mood === 'participle' && tense === 'past') {
    const kept = draft.expected.filter(form => form !== 'bendito');
    if (kept.length !== draft.expected.length) {
      draft.expected = kept;
      draft.note(
        'bendito is used as an adjective (agua bendita), not as a verbal participle in compound tenses; only freír, imprimir and proveer have two verbal participles in current use (NGLE §4.12p; DPD «bendecir»).',
        dpd('bendecir'),
      );
    }
  }

  if (page.title === 'nevar') {
    const finiteNon3sg = cell.subject !== undefined && cell.subject !== '3sg';
    if (mood === 'imperative' || finiteNon3sg) {
      draft.markUnavailable(
        'nevar is a weather verb modelled as impersonal in the third person singular only; the personal and figurative uses that the Wiktionary table fills in are out of scope (NGLE §4.14; DPD «llover»).',
        dpd('llover'),
      );
    }
  }

  return draft.finish();
}
