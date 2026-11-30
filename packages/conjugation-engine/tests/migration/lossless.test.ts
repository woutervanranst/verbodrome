/**
 * Transitional proof that moving the reference data into `tests/corpus/data/` loses nothing (proofs D2 and D3 of the
 * split). It exists only while the old path (fixtures, correction ledgers and language modules under `scripts/corpus/`,
 * the three Wiktionary tests' own matching) and the new one (`tests/corpus/`) coexist, and is deleted with the old path.
 *
 * Both paths are turned into one line per table (its query options, and the auxiliaries it expects) and one line per
 * cell: language, dataset, table, target, expectation, a hash of the engine's candidate forms (text, resolved target and
 * variant of each) and the verdict (missing, unexpected, untagged extras, declared unavailable). The two multisets must
 * be equal. With `VERBODROME_DUMP_DIR` set, both are written there as `before.jsonl` and `after.jsonl`.
 *
 * The old path is copied here as the old tests ran it, including each Wiktionary test's own matching; only the Italian
 * Wiktionary cells take their person and number from the engine's subject slots, as the new format states them.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { resolvedTargetKey, targetKey } from '../../src/catalogue.js';
import { conjugate, getSubjects, parseConjugationOptions, renderParts } from '../../src/index.js';
import type { Agreement, ConjugatedForm, ConjugationResult, Language, ResolvedTarget } from '../../src/types.js';
import { candidateForms, cellSatisfied, untaggedExtras } from '../../scripts/corpus/model.ts';
import type { CorpusCell, CorpusCorrection, CorpusFile, CorpusLanguage } from '../../scripts/corpus/model.ts';
import { corpusLanguages } from '../../scripts/corpus/languages/index.ts';
import { wiktionarySpanishCorrection } from '../../scripts/corpus/corrections/wiktionary-es.ts';
import { wiktionaryItalianCorrection } from '../../scripts/corpus/corrections/wiktionary-it.ts';
import { wiktionaryLatinCorrection } from '../../scripts/corpus/corrections/wiktionary-la.ts';
import type { WiktionaryFixture as SpanishFixture } from '../../scripts/corpus/sources/wiktionary-es.ts';
import type { WiktionaryCell as ItalianCell, WiktionaryFixture as ItalianFixture } from '../../scripts/corpus/sources/wiktionary-it.ts';
import type { WiktionaryFixture as LatinFixture } from '../../scripts/corpus/sources/wiktionary-la.ts';
import type { Cell } from '../corpus/artifact.ts';
import { candidates, cellSatisfied as satisfied, declaredUnavailable, expectedTexts, runQueries, untaggedExtras as extrasOf } from '../corpus/compare.ts';
import { loadArtifact } from '../corpus/load.ts';
import { settingsOf } from '../corpus/settings.ts';

// ---------------------------------------------------------------------------------------------------------------- lines

const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** JSON with object keys in code-point order at every level. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort(byCodePoint).map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
const sorted = (texts: readonly string[]): string[] => [...texts].sort(byCodePoint);
const unique = (texts: readonly string[]): string[] => sorted([...new Set(texts)]);

/** The candidate forms as a set: text, resolved target and variant of each. */
function signatures(forms: readonly ConjugatedForm[]): { hash: string; duplicates: number } {
  const all = forms.map(form => `${form.text}|${resolvedTargetKey(form.target)}|${JSON.stringify(form.variant)}`);
  const set = unique(all);
  return { hash: sha256(set.join('\n')), duplicates: all.length - set.length };
}

const agreementOf = (agreement: Agreement | null | undefined) =>
  agreement ? { gender: agreement.gender, number: agreement.number, ...agreement.case ? { case: agreement.case } : {} } : null;

type Expectation = readonly ['forms', readonly string[]] | readonly ['absent'] | readonly ['unmodelled', string];
interface Verdict { missing: string[]; unexpected: string[]; extras: string[] | null; declared: boolean | null }

function cellLine(
  d: string, l: string, t: string, at: readonly unknown[], x: Expectation, found: readonly ConjugatedForm[] | null, v: Verdict | null,
): string {
  return canonical({ d, l, t, at, x, cand: found === null ? null : signatures(found).hash, v });
}

function tableLine(d: string, l: string, t: string, queries: readonly Readonly<Record<string, unknown>>[], aux: unknown): string {
  const options = unique(queries.map(options => {
    const { language: _, ...rest } = options as Record<string, unknown>;
    return canonical(rest);
  }));
  return canonical({ d, l, t, q: options, aux });
}

const verdict = (found: readonly ConjugatedForm[], expected: readonly string[], absent: boolean, extras: string[] | null, declared: boolean | null): Verdict => {
  const result = cellSatisfied(found, expected, absent);
  return { missing: sorted(result.missing), unexpected: unique(result.unexpected), extras: extras === null ? null : sorted(extras), declared };
};

// ------------------------------------------------------------------------------------------------- before: the old path

const fixture = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8')) as T;
const corrections = fixture<CorpusCorrection[]>('corrections');
const ledger = new Map(corrections.map(correction => [`${correction.file}:${correction.cell}`, correction]));
/** Per table, the candidate forms the old path counted more than once. */
const beforeDuplicates = new Map<string, number>();
const duplicated = (table: string, found: readonly ConjugatedForm[]): void => {
  const count = signatures(found).duplicates;
  if (count) beforeDuplicates.set(table, (beforeDuplicates.get(table) ?? 0) + count);
};

/** As tests/corpus.test.ts narrowed a query's forms to a cell. */
function targetForms(language: Pick<CorpusLanguage, 'fixturesWithoutSubjects'>, target: CorpusCell['target'], cell: CorpusCell, forms: readonly ConjugatedForm[]): ConjugatedForm[] {
  const wanted: ResolvedTarget = { ...target, gender: null, ...(cell.voice ? { voice: cell.voice } : {}), ...(cell.subject ? { subject: cell.subject } : {}) };
  const anySlot = language.fixturesWithoutSubjects === true && cell.subject === undefined;
  const keyOf = (form: ConjugatedForm): string => {
    if (!anySlot) return targetKey(form.target);
    const { subject: _, ...withoutSubject } = form.target;
    return targetKey(withoutSubject);
  };
  return forms.filter(form => {
    if (keyOf(form) !== targetKey(wanted)) return false;
    const agreement = form.target.agreement;
    return !target.agreement || (agreement !== null && agreement.gender === target.agreement.gender
      && agreement.number === target.agreement.number && agreement.case === target.agreement.case);
  });
}

function beforeScraped(language: CorpusLanguage): string[] {
  const lines: string[] = [];
  for (const file of fixture<CorpusFile[]>(language.language)) {
    const queries = language.query(file);
    lines.push(tableLine('reference', file.language, file.file, queries.map(query => query.options), null));
    const generated = new Map(queries.map(query => [query.label, conjugate(parseConjugationOptions(query.options)).forms] as const));
    for (const [index, cell] of file.cells.entries()) {
      const correction = ledger.get(`${file.file}:${index}`);
      const target = correction?.correctedTarget ?? cell.target;
      const at = [target.mood, target.tense, target.person, target.number, cell.voice ?? null, cell.subject ?? null, agreementOf(target.agreement)];
      if (cell.scope === 'unmodelled') {
        lines.push(cellLine('reference', file.language, file.file, at, ['unmodelled', cell.reason ?? ''], null, null));
        continue;
      }
      const expected = correction?.expected ?? cell.expected;
      const unavailable = correction?.unavailable ?? cell.sourceUnavailable;
      const byLabel = new Map([...generated].map(([label, forms]) => [label, targetForms(language, target, cell, forms)] as const));
      const found = candidateForms(language, file, cell, byLabel);
      duplicated(file.file, found);
      const extras = !unavailable && language.requireTaggedExtras
        ? untaggedExtras(found, expected, resolvedTargetKey, form => language.acceptsUntagged?.(form, file) ?? false).map(form => form.text) : null;
      lines.push(cellLine('reference', file.language, file.file, at, unavailable ? ['absent'] : ['forms', sorted(expected)], found,
        verdict(found, unavailable ? [] : expected, unavailable, extras, null)));
    }
  }
  return lines;
}

/** As tests/es/wiktionary.test.ts compared a page: three queries together, bare forms, the cell's pattern exactly. */
function beforeSpanishWiktionary(): string[] {
  const lines: string[] = [];
  for (const page of fixture<SpanishFixture>('wiktionary-es').pages) {
    const options = [{ language: 'es', infinitive: page.title }, { language: 'es', infinitive: page.title, mood: 'imperative', subject: '2sg.formal' },
      { language: 'es', infinitive: page.title, mood: 'imperative', subject: '2pl.formal' }];
    lines.push(tableLine('wiktionary', 'es', `es/${page.title}`, options, null));
    const results = options.map(query => conjugate(query as never));
    const bareForms = results.flatMap(result => result.forms.map(form => ({ ...form, text: renderParts('es', form.parts, { bare: true }) })));
    const unavailableTargets = results.flatMap(result => result.unavailableTargets);
    page.cells.forEach((cell, index) => {
      const fix = wiktionarySpanishCorrection(page, cell, index);
      const target = fix?.correctedTarget ?? cell.target;
      const at = [target.mood, target.tense, target.person, target.number, cell.voice ?? null, cell.subject ?? null, agreementOf(target.agreement)];
      if (cell.scope === 'unmodelled') {
        lines.push(cellLine('wiktionary', 'es', `es/${page.title}`, at, ['unmodelled', cell.reason ?? ''], null, null));
        return;
      }
      const wanted = { ...target, gender: null, ...(cell.subject ? { subject: cell.subject } : {}) } as ResolvedTarget;
      const pattern = cell.variant?.pattern;
      const found = bareForms.filter(form => targetKey(form.target) === targetKey(wanted)).filter(form => !pattern || form.variant.pattern === pattern);
      duplicated(`es/${page.title}`, found);
      const unavailable = fix?.unavailable ?? cell.sourceUnavailable;
      const expected = fix?.expected ?? cell.expected;
      const declared = unavailable ? unavailableTargets.some(u => targetKey(u.target) === targetKey(wanted)) : null;
      const extras = unavailable ? null : untaggedExtras(found, expected, resolvedTargetKey).map(form => form.text);
      lines.push(cellLine('wiktionary', 'es', `es/${page.title}`, at, unavailable ? ['absent'] : ['forms', sorted(expected)], found,
        verdict(found, unavailable ? [] : expected, unavailable, extras, declared)));
    });
  }
  return lines;
}

/** As tests/it/wiktionary.test.ts compared a page: three queries together, bare forms matched by mood, tense and slot. */
function beforeItalianWiktionary(): string[] {
  const lines: string[] = [];
  const slots = new Map(getSubjects('it').map(slot => [slot.id, slot]));
  const subjectOf = (c: ItalianCell): string | undefined => c.subject === null ? undefined
    : c.mood === 'imperative' && c.subject === '3sg' ? '3sg.formal' : c.mood === 'imperative' && c.subject === '3pl' ? '3pl.formal'
      : c.subject === '3sg' ? '3sg.m' : c.subject;
  for (const page of fixture<ItalianFixture>('wiktionary-it').pages) {
    const options = [{}, { mood: 'imperative', subject: '3sg.formal' }, { mood: 'imperative', subject: '3pl.formal' }]
      .map(extra => ({ language: 'it', infinitive: page.title, ...extra }));
    const results = options.map(query => conjugate(query as never));
    const forms = results.flatMap(result => result.forms);
    const unavailable = results.flatMap(result => result.unavailableTargets);
    const analysis = results[0]!.analysis;
    const engineAuxiliaries = [...new Set([analysis, ...analysis.alternatives ?? []].flatMap(a => a.auxiliaries))].sort(byCodePoint);
    const auxiliaryCell = { key: 'auxiliary', mood: 'auxiliary', tense: '', subject: null, forms: page.auxiliaries.map(a => ({ text: a.lemma, notes: a.notes })), unavailable: false };
    const expectedAuxiliaries = [...wiktionaryItalianCorrection(page, auxiliaryCell)?.expected ?? page.auxiliaries.map(a => a.lemma)].sort(byCodePoint);
    lines.push(tableLine('wiktionary', 'it', `it/${page.title}`, options, { expected: expectedAuxiliaries, ok: canonical(engineAuxiliaries) === canonical(expectedAuxiliaries) }));
    for (const c of page.cells) {
      const subject = subjectOf(c);
      const slot = subject === undefined ? undefined : slots.get(subject);
      const at = [c.mood, c.tense, slot?.person ?? null, slot?.number ?? null, null, subject ?? null, null];
      if (c.scope === 'unmodelled') {
        lines.push(cellLine('wiktionary', 'it', `it/${page.title}`, at, ['unmodelled', c.reason ?? ''], null, null));
        continue;
      }
      const fix = wiktionaryItalianCorrection(page, c);
      const expected = fix?.expected ?? c.forms.map(form => form.text);
      const matches = (target: { mood: string; tense: string; subject?: string }) =>
        target.mood === c.mood && target.tense === c.tense && (subject === undefined || target.subject === subject);
      const found = forms.filter(form => matches(form.target)).map(form => ({ ...form, text: renderParts('it', form.parts, { bare: true }) }));
      duplicated(`it/${page.title}`, found);
      const absent = fix?.unavailable ?? c.unavailable;
      const declared = absent ? unavailable.some(u => matches(u.target)) : null;
      lines.push(cellLine('wiktionary', 'it', `it/${page.title}`, at, absent ? ['absent'] : ['forms', sorted(expected)], found,
        verdict(found, absent ? [] : expected, absent, null, declared)));
    }
  }
  return lines;
}

/** As tests/la/wiktionary.test.ts compared a page: one masculine, fully declined query. */
function beforeLatinWiktionary(): string[] {
  const lines: string[] = [];
  for (const page of fixture<LatinFixture>('wiktionary-la').pages) {
    const options = { language: 'la', infinitive: page.infinitive, gender: 'masculine', agreement: {} };
    lines.push(tableLine('wiktionary', 'la', `la/${page.title}`, [options], null));
    const forms = conjugate(options as never).forms;
    page.cells.forEach((cell, index) => {
      const fix = wiktionaryLatinCorrection(page, cell, index);
      const target = fix?.correctedTarget ?? cell.target;
      const at = [target.mood, target.tense, target.person, target.number, cell.voice ?? null, cell.subject ?? null, agreementOf(target.agreement)];
      if (cell.scope === 'unmodelled') {
        lines.push(cellLine('wiktionary', 'la', `la/${page.title}`, at, ['unmodelled', cell.reason ?? ''], null, null));
        return;
      }
      const found = targetForms({}, target, cell, forms);
      duplicated(`la/${page.title}`, found);
      const unavailable = fix?.unavailable ?? cell.sourceUnavailable;
      const expected = fix?.expected ?? cell.expected;
      const extras = unavailable ? null : untaggedExtras(found, expected, resolvedTargetKey).map(form => form.text);
      lines.push(cellLine('wiktionary', 'la', `la/${page.title}`, at, unavailable ? ['absent'] : ['forms', sorted(expected)], found,
        verdict(found, unavailable ? [] : expected, unavailable, extras, null)));
    });
  }
  return lines;
}

// ------------------------------------------------------------------------------------------------- after: the new path

let afterDuplicates = 0;

function after(language: Language): string[] {
  const lines: string[] = [];
  for (const dataset of loadArtifact(language).datasets) {
    const settings = settingsOf(language, dataset.id);
    for (const table of dataset.tables) {
      const results: ReadonlyMap<string, ConjugationResult> = runQueries(language, table);
      let aux: unknown = null;
      if (table.auxiliaries) {
        const analysis = results.get('default')!.analysis;
        const engine = [...new Set([analysis, ...analysis.alternatives ?? []].flatMap(a => a.auxiliaries))].sort(byCodePoint);
        const expected = [...table.auxiliaries].sort(byCodePoint);
        aux = { expected, ok: canonical(engine) === canonical(expected) };
      }
      lines.push(tableLine(dataset.id, language, table.id, Object.values(table.queries), aux));
      for (const cell of table.cells as readonly Cell[]) {
        const at = [cell.mood, cell.tense, cell.person ?? null, cell.number ?? null, cell.voice ?? null, cell.subject ?? null, agreementOf(cell.agreement)];
        if (cell.unmodelled !== undefined) {
          lines.push(cellLine(dataset.id, language, table.id, at, ['unmodelled', cell.unmodelled], null, null));
          continue;
        }
        const absent = cell.absent === true;
        const expected = expectedTexts(cell);
        const found = candidates(dataset, language, cell, results);
        afterDuplicates += signatures(found).duplicates;
        const extras = !absent && settings.requireTaggedExtras
          ? extrasOf(found, expected, resolvedTargetKey, form => settings.acceptsUntagged?.(form, table) ?? false).map(form => form.text) : null;
        const declared = absent && settings.declaredUnavailable ? declaredUnavailable(dataset, cell, results) : null;
        const result = satisfied(found, expected, absent);
        lines.push(cellLine(dataset.id, language, table.id, at, absent ? ['absent'] : ['forms', sorted(expected)], found,
          { missing: sorted(result.missing), unexpected: unique(result.unexpected), extras: extras === null ? null : sorted(extras), declared }));
      }
    }
  }
  return lines;
}

// ------------------------------------------------------------------------------------------------------------ the proof

const dumps = { before: [] as string[], after: [] as string[] };

/** The lines only one side has, at most `limit` of each. */
function difference(before: readonly string[], afterLines: readonly string[], limit = 10): { onlyBefore: string[]; onlyAfter: string[] } {
  const counts = new Map<string, number>();
  for (const line of before) counts.set(line, (counts.get(line) ?? 0) + 1);
  const onlyAfter: string[] = [];
  for (const line of afterLines) {
    const left = counts.get(line) ?? 0;
    if (left > 0) counts.set(line, left - 1);
    else if (onlyAfter.length < limit) onlyAfter.push(line);
  }
  const onlyBefore = [...counts].flatMap(([line, left]) => Array<string>(left).fill(line)).slice(0, limit);
  return { onlyBefore, onlyAfter };
}

const kinds = (lines: readonly string[]) => ({
  tables: lines.filter(line => line.includes('"q":')).length,
  cells: lines.filter(line => line.includes('"at":')).length,
});

describe('the reference data against the old fixtures, ledgers and language modules', () => {
  const wiktionary: Partial<Record<Language, () => string[]>> = { es: beforeSpanishWiktionary, it: beforeItalianWiktionary, la: beforeLatinWiktionary };

  it.each(corpusLanguages.map(language => language.language))('%s: the same tables, cells, expectations, candidates and verdicts', language => {
    const old = corpusLanguages.find(item => item.language === language)!;
    const before = [...beforeScraped(old), ...wiktionary[language]?.() ?? []];
    const now = after(language);
    dumps.before.push(...before);
    dumps.after.push(...now);
    expect(kinds(now)).toEqual(kinds(before));
    expect(difference(before, now)).toEqual({ onlyBefore: [], onlyAfter: [] });
  }, 240_000);

  it('covers every table and cell: 840 + 189 tables, 84,304 + 14,272 cells on each side', () => {
    expect(kinds(dumps.before)).toEqual({ tables: 840 + 189, cells: 84_304 + 14_272 });
    expect(kinds(dumps.after)).toEqual(kinds(dumps.before));
    expect(dumps.before.filter(line => line.startsWith('{"at"') && line.includes('"d":"wiktionary"')).length).toBe(14_272);
  });

  it('compares candidates as sets: only the old second pleuvoir tables repeated a form, through their duplicate query', () => {
    // The old French module ran a third query for these tables with the default query's options; its non-finite cells
    // took the forms of both, so each of their forms came twice. The new data asks the default query once.
    expect(afterDuplicates).toBe(0);
    expect(Object.fromEntries(beforeDuplicates)).toEqual({ 'fr/pleuvoir/second': 6, 'fr/pleuvoir/second/feminine': 6 });
  });

  afterAll(() => {
    const directory = process.env.VERBODROME_DUMP_DIR;
    if (!directory) return;
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'before.jsonl'), `${dumps.before.join('\n')}\n`);
    writeFileSync(join(directory, 'after.jsonl'), `${dumps.after.join('\n')}\n`);
  });
});
