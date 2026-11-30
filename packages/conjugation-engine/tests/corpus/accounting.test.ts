/**
 * The accounting of the reference data: every file valid (shape, hash, order, engine vocabulary), its counts following
 * from its cells, and the sizes pinned per language and dataset, so that a new export that drops or adds a cell is a
 * reviewed change. The Wiktionary datasets keep their licence and attribution.
 */
import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/types.js';
import type { DatasetId } from './artifact.ts';
import { summarize } from './counts.ts';
import { corpusLanguages, dataset, infinitives, loadArtifact } from './load.ts';
import { settings } from './settings.ts';

/** Per language and dataset: tables, infinitives, cells, modelled cells, unmodelled cells, corrected cells. */
const pinned: Readonly<Record<Language, Readonly<Partial<Record<DatasetId, readonly [number, number, number, number, number, number]>>>>> = {
  fr: { reference: [222, 84, 26_196, 26_196, 0, 460] },
  nl: { reference: [207, 207, 10_764, 10_764, 0, 406] },
  en: { reference: [145, 145, 18_270, 18_270, 0, 480] },
  de: { reference: [139, 139, 12_788, 12_788, 0, 416] },
  es: { reference: [89, 89, 11_036, 11_036, 0, 116], wiktionary: [63, 63, 4_233, 4_221, 12, 56] },
  it: { reference: [20, 20, 1_920, 1_900, 20, 67], wiktionary: [63, 63, 3_361, 3_355, 6, 51] },
  la: { reference: [18, 18, 3_330, 3_312, 18, 254], wiktionary: [63, 63, 6_678, 6_482, 196, 565] },
};

const attributions: Readonly<Partial<Record<Language, string>>> = {
  es: 'English Wiktionary contributors; adapted: the Spanish conjugation tables were parsed into cells, omitting voseo and adjectival participle agreement; 56 cells were then corrected where the grammars and dictionaries the engine cites differ',
  it: 'English Wiktionary contributors; adapted: the conjugation tables were parsed into cells and their stress marks removed; 47 cells and 4 auxiliary sets were then corrected where the grammars and dictionaries the engine cites differ',
  la: 'English Wiktionary contributors; adapted: the Latin conjugation tables were parsed into cells; 565 cells were then corrected where the grammars and dictionaries the engine cites differ',
};

describe('the reference data', () => {
  it.each([...corpusLanguages])('%s: is valid, and its counts follow from its cells and match the pins', language => {
    const artifact = loadArtifact(language);
    const pins = pinned[language];
    expect(artifact.datasets.map(item => item.id)).toEqual(Object.keys(pins));
    for (const item of artifact.datasets) {
      const { corrected, correctedByKind: _, ...derivable } = item.counts;
      expect(summarize(item), `${language} ${item.id}`).toEqual(derivable);
      const { tables, infinitives: verbs, cells, unmodelled } = item.counts;
      expect([tables, verbs, cells, cells - unmodelled, unmodelled, corrected], `${language} ${item.id}`).toEqual(pins[item.id]);
      expect(item.counts.available + item.counts.absent + item.counts.unmodelled).toBe(item.counts.cells);
      const declared = settings[language][item.id];
      expect(declared, `${language} ${item.id} has settings`).toBeDefined();
      expect(item.unmodelled, `${language} ${item.id}`).toEqual(Object.keys(declared?.unmodelled ?? {}).sort());
      const perTable = declared?.cellsPerTable;
      if (perTable !== undefined) for (const table of item.tables) expect(table.cells, table.id).toHaveLength(perTable);
    }
  });

  it('pins the Latin corrections per kind: forms, then vowel length only', () => {
    expect(dataset('la', 'reference')?.counts.correctedByKind).toEqual({ form: 107, vowelLength: 147 });
  });

  it('runs the extra-forms guard for de, en, es, it and la, and excuses reviewed forms for German only', () => {
    const opted = corpusLanguages.filter(language => settings[language].reference?.requireTaggedExtras);
    expect([...opted].sort()).toEqual(['de', 'en', 'es', 'it', 'la']);
    const excusing = corpusLanguages.flatMap(language => Object.entries(settings[language]).flatMap(([id, item]) => item?.acceptsUntagged ? [`${language} ${id}`] : []));
    expect(excusing).toEqual(['de reference']);
  });

  it('keeps the Spanish Wiktionary verbs apart from the reference verbs', () => {
    const reference = new Set(infinitives('es', 'reference'));
    expect(reference.size).toBe(89);
    for (const verb of infinitives('es', 'wiktionary')) expect(reference.has(verb), verb).toBe(false);
    expect(settings.es.wiktionary?.disjointFrom).toBe('reference');
  });

  it.each(['es', 'it', 'la'] as const)('%s: keeps the Wiktionary licence, attribution and the revision of each of its 63 pages', language => {
    const wiktionary = dataset(language, 'wiktionary');
    expect(wiktionary?.source).toMatchObject({
      name: 'English Wiktionary', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', attribution: attributions[language],
    });
    expect(wiktionary?.source?.retrieved).toMatch(/^2026-\d{2}-\d{2}$/u);
    expect(Object.keys(wiktionary?.source?.modules ?? {}).length).toBeGreaterThan(0);
    expect(wiktionary?.tables).toHaveLength(63);
    for (const table of wiktionary?.tables ?? []) {
      const page = table.page!;
      expect(table.id).toBe(`${language}/${page.title}`);
      expect(page.url).toBe(`https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(page.title)}&oldid=${page.revid}`);
      expect(page.history).toBe(`https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(page.title)}&action=history`);
    }
  });

  it('gives every Italian Wiktionary table the auxiliaries the engine must give', () => {
    const tables = dataset('it', 'wiktionary')?.tables ?? [];
    expect(tables).toHaveLength(63);
    expect(tables.filter(table => table.auxiliaries === undefined).map(table => table.id)).toEqual([]);
  });

  it('has no source in the reference datasets, and no page in their tables', () => {
    for (const language of corpusLanguages) {
      const reference = dataset(language, 'reference');
      expect(reference?.source).toBeUndefined();
      for (const table of reference?.tables ?? []) expect(table.page, table.id).toBeUndefined();
    }
  });
});
