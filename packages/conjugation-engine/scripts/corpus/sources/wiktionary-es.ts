/**
 * The en.wiktionary second oracle for Spanish (issue #17). Pins the page and module revisions, fetches each pinned page
 * through the MediaWiki API (`action=parse&oldid=`) sequentially with maxlag and Retry-After handling, keeps the raw
 * responses in a cache outside the repository, and parses the first conjugation table of each page's Spanish section
 * into `tests/fixtures/wiktionary-es.json`.
 *
 *   node --experimental-strip-types scripts/corpus/sources/wiktionary-es.ts --cache <dir> [--accept-modules] [--delay <ms>]
 *
 * Wiktionary text is CC BY-SA 4.0: the fixture records the licence, the attribution and each page's title, revision,
 * URL and history URL. The tables are another engine's output (Module:es-verb), compared through a corrections ledger.
 */
import { load } from 'cheerio';
import type { Cheerio } from 'cheerio';
import type { AnyNode } from 'domhandler';
import type { Mood, Tense } from '../../../src/types.js';
import { corpusCell, normalizeText } from '../model.ts';
import type { CorpusCell, CorpusCellVariant } from '../model.ts';

const page = (title: string, revid: number): { readonly title: string; readonly revid: number } => ({ title, revid });

export const wiktionaryPins = {
  pages: [
    // Regular verbs of each conjugation and orthographic alternations (-gar, -ger).
    page('hablar', 93546150), page('comer', 95650647), page('partir', 93813961), page('llegar', 94561037), page('proteger', 93716757),
    // e->ie and i->ie stem changers (-ar, -er, -ir, orthographic, raising vs non-raising).
    page('cerrar', 93683910), page('comenzar', 92500862), page('negar', 95716350), page('entender', 95716378),
    page('perder', 93015777), page('preferir', 85975313), page('mentir', 95835480), page('cernir', 93018215), page('inquirir', 93028600),
    // o->ue stem changers (-ar, -er, -ir, orthographic, gue-diaeresis, hue-stem, irregular participle).
    page('contar', 93421387), page('rogar', 93551858), page('almorzar', 92390572), page('volcar', 91730435),
    page('degollar', 90281236), page('morder', 95716341), page('torcer', 91510779), page('morir', 95636342), page('desovar', 93151998),
    // e->i stem changers (-ir, -gir, -guir, -ñir, -eír).
    page('servir', 93577327), page('vestir', 93022122), page('corregir', 93388657), page('conseguir', 88508502),
    page('ceñir', 94549673), page('freír', 95372988), page('sonreír', 89728441),
    // -uir verbs (y-insertion, monosyllabic preterite, diaeresis, root hiatus).
    page('construir', 93579041), page('huir', 93546232), page('argüir', 93127798), page('rehuir', 95643958),
    // -ducir verbs (zc + strong -duj- preterite).
    page('conducir', 93014925), page('traducir', 93033602),
    // -zc- verbs.
    page('ofrecer', 93521158), page('nacer', 93030067),
    // Strong preterites, prefixed strong verbs, listed derivatives, irregular and doublet participles.
    page('componer', 93026739), page('mantener', 90823997), page('convenir', 92726329), page('deshacer', 89159318),
    page('contradecir', 91639065), page('bendecir', 89747131), page('prever', 91284563), page('devolver', 91225659),
    page('escribir', 91982707), page('romper', 95870439), page('imprimir', 93621590), page('proveer', 94487762),
    // -iar / -uar hiatus, diphthong, both-stress, and root hiatus (with and without h).
    page('enviar', 93388072), page('criar', 95817670), page('cambiar', 93388025), page('continuar', 93151730),
    page('evacuar', 93125207), page('aislar', 92958554), page('rehusar', 92497392),
    // Defective, impersonal, and reflexive verbs.
    page('concernir', 89742970), page('atañer', 88483487), page('balbucir', 87507480), page('embaír', 88494036),
    page('nevar', 90508986), page('arrepentirse', 92554288),
  ],
  /** Templates and modules render at fetch time, so their revisions are pinned with the pages. */
  modules: {
    'Module:es-verb': 95722301,
    'Module:es-common': 87458143,
    'Template:es-conj': 91683745,
    'Module:romance utilities': 93472717,
    'Module:inflection utilities': 93431792,
  } as Readonly<Record<string, number>>,
} as const;

export interface WiktionaryPage {
  readonly title: string;
  readonly revid: number;
  readonly url: string;
  readonly history: string;
  /** The table's footnotes by number; a form's marks are written `[n]` after it in the cell's `original`. */
  readonly notes: Readonly<Record<string, string>>;
  readonly cells: readonly CorpusCell[];
}

export interface WiktionaryFixture {
  readonly licence: 'CC BY-SA 4.0';
  readonly licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/';
  readonly attribution: string;
  readonly retrieved: string;
  readonly modules: Readonly<Record<string, number>>;
  readonly pages: readonly WiktionaryPage[];
}

/** CC BY-SA 4.0 §3(a)(1)(B): the authors, and that the tables were modified. */
export const attribution = 'English Wiktionary contributors; adapted: the Spanish conjugation tables were parsed into cells, omitting voseo and adjectival participle agreement';

/** What the tables show that the engine does not model. */
export const wiktionaryUnmodelled: Readonly<Record<string, string>> = {
  'personal-non-finite': 'Personal reflexive infinitives and gerunds (arrepentirme, arrepintiéndome) are outside the catalogue; only the citation forms arrepentirse and arrepintiéndose are modelled.',
};

const finiteSlots = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl'] as const;
const imperativeSlots = [null, '2sg', '2sg.formal', '1pl', '2pl', '2pl.formal'] as const;

const indicativeRows: Readonly<Record<string, readonly [Mood, Tense]>> = {
  present: ['indicative', 'present'],
  imperfect: ['indicative', 'imperfect'],
  preterite: ['indicative', 'simple_past'],
  future: ['indicative', 'future'],
  conditional: ['conditional', 'present'],
};

const subjunctiveRows: Readonly<Record<string, readonly [Tense, CorpusCellVariant | undefined]>> = {
  present: ['present', undefined],
  'imperfect (ra)': ['imperfect', { pattern: 'ra' }],
  'imperfect (se)': ['imperfect', { pattern: 'se' }],
  future: ['future', undefined],
};

const imperativeRows: Readonly<Record<string, Tense>> = {
  affirmative: 'present',
  negative: 'negative',
};

interface ParsedForm { readonly text: string; readonly notes: readonly string[] }

/** The first conjugation table in the Spanish section of a rendered en.wiktionary page. */
function tableOf($: ReturnType<typeof load>, title: string): Cheerio<AnyNode> {
  const heading = $('h2#Spanish').first();
  if (!heading.length) throw new Error(`${title}: no Spanish section.`);
  const sectionStart = heading.closest('.mw-heading2').length ? heading.closest('.mw-heading2') : heading;
  const section = sectionStart.nextUntil('.mw-heading2');
  const table = section.find('table.roa-inflection-table').add(section.filter('table.roa-inflection-table')).first();
  if (!table.length) throw new Error(`${title}: no Spanish conjugation table.`);
  return table;
}

/** The row label without footnote marks, whitespace-normalised. */
function labelOf(th: Cheerio<AnyNode>): string {
  const copy = th.clone();
  copy.find('sup').remove();
  return normalizeText(copy.text().replace(/\(/gu, ' (')).replace(/\s+/gu, ' ');
}

/** Footnote numbers attached directly after a span (excluding tú/vos labels). */
function notesAfter(span: Cheerio<AnyNode>): string[] {
  const notes: string[] = [];
  for (let next = span.next(); next.length && next.is('sup'); next = next.next()) {
    const text = normalizeText(next.text());
    if (/^(?:tú|vos)/u.test(text)) continue;
    for (const num of text.match(/\d+/gu) ?? []) notes.push(num);
  }
  return notes;
}

/**
 * Parses a single table cell into its non-voseo forms. Cells with voseo separate `tú` and `vos` lines by `<br>`; the
 * `vos` line (marked by `<sup><sup>vos...</sup></sup>`) is omitted because voseo is out of scope.
 */
function formsOf(tdHtml: string): ParsedForm[] {
  const lines = tdHtml.split(/<br\s*\/?>/iu);
  const kept = lines.filter(line => !/<sup>\s*<sup>\s*vos\b/iu.test(line));
  const forms: ParsedForm[] = [];
  for (const line of kept) {
    const $line = load(`<div>${line}</div>`);
    const root = $line('div').first();
    const spans = root.children('span.Latn');
    if (spans.length > 0) {
      spans.each((_, el) => {
        const span = $line(el);
        const clone = span.clone();
        clone.find('sup').remove();
        const text = normalizeText(clone.text());
        if (!text || text === '—' || text === '-') return;
        const notes = notesAfter(span);
        if (!forms.some(f => f.text === text)) forms.push({ text, notes });
      });
      continue;
    }
    root.find('sup').remove();
    const plain = normalizeText(root.text());
    if (!plain || plain === '—' || plain === '-') continue;
    for (const item of plain.split(/,\s*/u).map(normalizeText).filter(Boolean)) {
      if (item !== '—' && item !== '-' && !forms.some(f => f.text === item)) forms.push({ text: item, notes: [] });
    }
  }
  return forms;
}

const originalOf = (forms: readonly ParsedForm[]): string =>
  forms.length ? forms.map(form => form.text + form.notes.map(note => `[${note}]`).join('')).join(', ') : '-';

/** The footnotes printed in the table's footer, by number. */
export function parseWiktionarySpanishNotes(html: string, title: string): Record<string, string> {
  const $ = load(html);
  const table = tableOf($, title);
  const notes: Record<string, string> = {};
  const inner = table.closest('.NavContent').find('.roa-footnote-inner-div').first();
  if (!inner.length) return notes;
  const parts = (inner.html() ?? '').split(/<br\s*\/?>/iu);
  for (const part of parts) {
    const $part = load(`<div>${part}</div>`);
    const sup = $part('sup').first();
    const number = normalizeText(sup.text());
    sup.remove();
    const text = normalizeText($part('div').text());
    if (number && text) notes[number] = text;
  }
  return notes;
}

/** Parses the first Spanish conjugation table of a rendered en.wiktionary page into CorpusCells. */
export function parseWiktionarySpanish(html: string, title: string): CorpusCell[] {
  const $ = load(html);
  const table = tableOf($, title);
  const cells: CorpusCell[] = [];
  let block = 'non-finite';

  for (const row of table.find('tr').toArray()) {
    const headers = $(row).children('th').toArray().map(th => $(th));
    const data = $(row).children('td').toArray().map(td => $(td));
    const first = headers[0] ? labelOf(headers[0]) : '';

    // Section-header rows (no data cells, or the past-participle header row with one empty td).
    if (data.length === 0) {
      if (['personal non-finite', 'indicative', 'subjunctive', 'imperative'].includes(first)) block = first;
      continue;
    }
    if (first === 'past participle') {
      block = 'past participle';
      continue;
    }

    if (block === 'non-finite') {
      if (first === 'infinitive') {
        const forms = formsOf(data[0]!.html() ?? '');
        cells.push(corpusCell({ mood: 'infinitive', tense: 'present', original: originalOf(forms), index: 0, expected: forms.map(f => f.text) }));
        continue;
      }
      if (first === 'gerund') {
        const forms = formsOf(data[0]!.html() ?? '');
        cells.push(corpusCell({ mood: 'gerund', tense: 'present', original: originalOf(forms), index: 0, expected: forms.map(f => f.text) }));
        continue;
      }
    }

    if (block === 'past participle') {
      if (first === 'singular') {
        // Masculine singular only; feminine and plural adjectival participle agreement is out of scope.
        const forms = formsOf(data[0]!.html() ?? '');
        cells.push(corpusCell({ mood: 'participle', tense: 'past', original: originalOf(forms), index: 0, expected: forms.map(f => f.text) }));
        continue;
      }
      if (first === 'plural') continue;
    }

    if (block === 'personal non-finite') {
      const mood: Mood = first === 'infinitive' ? 'infinitive' : first === 'gerund' ? 'gerund' : (() => { throw new Error(`${title}: unknown personal non-finite row ${first}.`); })();
      if (data.length !== 6) throw new Error(`${title}: personal non-finite ${first} has ${data.length} cells.`);
      data.forEach((td, index) => {
        const forms = formsOf(td.html() ?? '');
        if (forms.length) {
          cells.push(corpusCell({
            mood, tense: 'present', original: originalOf(forms), index: 0, subject: finiteSlots[index]!,
            expected: forms.map(f => f.text), scope: 'unmodelled', reason: 'personal-non-finite', heading: `personal non-finite/${first}`,
          }));
        }
      });
      continue;
    }

    if (block === 'indicative') {
      const mapped = indicativeRows[first];
      if (!mapped) throw new Error(`${title}: unknown indicative row ${first}.`);
      if (data.length !== 6) throw new Error(`${title}: indicative ${first} has ${data.length} cells.`);
      const [mood, tense] = mapped;
      data.forEach((td, index) => {
        const forms = formsOf(td.html() ?? '');
        cells.push(corpusCell({ mood, tense, original: originalOf(forms), index, subject: finiteSlots[index]!, expected: forms.map(f => f.text) }));
      });
      continue;
    }

    if (block === 'subjunctive') {
      const mapped = subjunctiveRows[first];
      if (!mapped) throw new Error(`${title}: unknown subjunctive row ${first}.`);
      if (data.length !== 6) throw new Error(`${title}: subjunctive ${first} has ${data.length} cells.`);
      const [tense, variant] = mapped;
      data.forEach((td, index) => {
        const forms = formsOf(td.html() ?? '');
        cells.push(corpusCell({ mood: 'subjunctive', tense, original: originalOf(forms), index, subject: finiteSlots[index]!, variant, expected: forms.map(f => f.text) }));
      });
      continue;
    }

    if (block === 'imperative') {
      const tense = imperativeRows[first];
      if (!tense) throw new Error(`${title}: unknown imperative row ${first}.`);
      if (data.length !== 6) throw new Error(`${title}: imperative ${first} has ${data.length} cells.`);
      data.forEach((td, index) => {
        const subject = imperativeSlots[index];
        const forms = formsOf(td.html() ?? '');
        if (subject === null) {
          if (forms.length) throw new Error(`${title}: a form in the structural 1sg imperative slot (${first}).`);
          return;
        }
        cells.push(corpusCell({ mood: 'imperative', tense, original: originalOf(forms), index, subject, expected: forms.map(f => f.text) }));
      });
      continue;
    }

    throw new Error(`${title}: unexpected row "${first}" in block "${block}".`);
  }

  if (!cells.length) throw new Error(`${title}: parsed zero Spanish cells.`);
  return cells;
}

async function main(): Promise<void> {
  const { existsSync, mkdirSync, readFileSync, writeFileSync } = await import('node:fs');
  const { join, resolve, sep } = await import('node:path');
  const { fileURLToPath } = await import('node:url');

  const cacheIndex = process.argv.indexOf('--cache');
  if (cacheIndex < 0) throw new Error('Give --cache <dir>, a directory outside the repository for the raw responses.');
  const cache = resolve(process.argv[cacheIndex + 1]!);
  const repository = resolve(fileURLToPath(new URL('../../../../../', import.meta.url)));
  if (cache === repository || cache.startsWith(repository + sep)) {
    throw new Error(`The cache ${cache} lies inside the repository ${repository}; give a directory outside it.`);
  }
  mkdirSync(cache, { recursive: true });

  const delayIndex = process.argv.indexOf('--delay');
  const delayMs = delayIndex >= 0 ? Number(process.argv[delayIndex + 1]) : 2000;
  const api = 'https://en.wiktionary.org/w/api.php';
  const userAgent = 'verbodrome-oracle-client/1.0 (https://github.com/woutervanranst/verbodrome)';
  const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
  let last = 0;

  async function get(params: Record<string, string>): Promise<unknown> {
    for (let attempt = 0; attempt < 6; attempt++) {
      const wait = Math.max(0, last + delayMs - Date.now());
      if (wait) await pause(wait);
      last = Date.now();
      const response = await fetch(
        `${api}?${new URLSearchParams({ ...params, format: 'json', formatversion: '2', maxlag: '5' })}`,
        { headers: { 'User-Agent': userAgent } },
      );
      if (response.status === 429 || response.status === 503) {
        await pause(1000 * Number(response.headers.get('retry-after') ?? '60'));
        continue;
      }
      const body = await response.json() as { error?: { code: string; info: string } };
      if (body.error?.code === 'maxlag') { await pause(1000 * Number(response.headers.get('retry-after') ?? '5')); continue; }
      if (body.error) throw new Error(`${body.error.code}: ${body.error.info}`);
      return body;
    }
    throw new Error('Too many retries.');
  }

  const modulesFile = join(cache, 'modules.json');
  if (!existsSync(modulesFile)) {
    const modules = await get({ action: 'query', prop: 'revisions', titles: Object.keys(wiktionaryPins.modules).join('|'), rvprop: 'ids|timestamp' });
    writeFileSync(modulesFile, JSON.stringify(modules));
  }
  const modules = JSON.parse(readFileSync(modulesFile, 'utf8')) as { query: { pages: { title: string; revisions: { revid: number }[] }[] } };
  const current = Object.fromEntries(modules.query.pages.map(p => [p.title, p.revisions[0]!.revid]));
  const changed = Object.entries(wiktionaryPins.modules).filter(([name, revid]) => current[name] !== revid);
  if (changed.length && !process.argv.includes('--accept-modules')) {
    throw new Error(`Module revisions changed: ${changed.map(([name]) => `${name} ${current[name]}`).join(', ')}; compare and re-run with --accept-modules.`);
  }

  const pages: WiktionaryPage[] = [];
  for (const { title, revid } of wiktionaryPins.pages) {
    const file = join(cache, `${title}-${revid}.json`);
    if (!existsSync(file)) {
      const fetched = await get({ action: 'parse', oldid: String(revid), prop: 'text|revid' }) as { parse: { revid: number } };
      writeFileSync(file, JSON.stringify(fetched));
      process.stdout.write(`${title} `);
    }
    const body = JSON.parse(readFileSync(file, 'utf8')) as { parse: { text: string; revid: number } };
    if (body.parse.revid !== revid) throw new Error(`${title}: got revision ${body.parse.revid}, pinned ${revid}.`);
    pages.push({
      title, revid,
      url: `https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(title)}&oldid=${revid}`,
      history: `https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(title)}&action=history`,
      notes: parseWiktionarySpanishNotes(body.parse.text, title),
      cells: parseWiktionarySpanish(body.parse.text, title),
    });
  }

  const fixture: WiktionaryFixture = {
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attribution,
    retrieved: new Date().toISOString().slice(0, 10),
    modules: Object.fromEntries(Object.keys(wiktionaryPins.modules).map(name => [name, current[name]!])),
    pages,
  };
  const fixtureUrl = new URL('../../../tests/fixtures/wiktionary-es.json', import.meta.url);
  writeFileSync(fixtureUrl, `${JSON.stringify(fixture, null, 1)}\n`);
  process.stdout.write(`\nwrote ${pages.length} pages (${pages.reduce((s, p) => s + p.cells.length, 0)} cells)\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
