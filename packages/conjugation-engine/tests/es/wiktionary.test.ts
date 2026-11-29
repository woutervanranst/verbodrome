/**
 * The en.wiktionary second oracle for Spanish (issue #17): the parser on samples cut from real responses, then every
 * cell of the 63 pinned pages, through the corrections ledger, against the engine's bare forms for the cell's target.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wiktionarySpanishCorrection } from '../../scripts/corpus/corrections/wiktionary-es.ts';
import type { CorpusCell, CorpusFile } from '../../scripts/corpus/model.ts';
import { untaggedExtras } from '../../scripts/corpus/model.ts';
import { attribution, parseWiktionarySpanish, parseWiktionarySpanishNotes, wiktionaryPins, wiktionaryUnmodelled } from '../../scripts/corpus/sources/wiktionary-es.ts';
import type { WiktionaryFixture } from '../../scripts/corpus/sources/wiktionary-es.ts';
import { resolvedTargetKey, targetKey } from '../../src/catalogue.js';
import { conjugate, renderParts } from '../../src/index.js';
import type { ConjugatedForm, ResolvedTarget } from '../../src/types.js';

const sample = (name: string): string => readFileSync(new URL(`./wiktionary-samples/${name}.html`, import.meta.url), 'utf8');
const fixture = JSON.parse(readFileSync(new URL('../fixtures/wiktionary-es.json', import.meta.url), 'utf8')) as WiktionaryFixture;
const firstCorpus = JSON.parse(readFileSync(new URL('../fixtures/es.json', import.meta.url), 'utf8')) as readonly CorpusFile[];
const find = (cells: readonly CorpusCell[], mood: string, tense: string, subject?: string): CorpusCell =>
  cells.find(c => c.target.mood === mood && c.target.tense === tense && (subject === undefined || c.subject === subject) && !c.scope)!;

describe('en.wiktionary parser', () => {
  it('reads a regular verb, both -ra/-se imperfect subjunctives, and skips voseo columns', () => {
    const hablar = parseWiktionarySpanish(sample('hablar'), 'hablar');
    expect(hablar).toHaveLength(67);
    expect(find(hablar, 'indicative', 'present', '1sg').expected).toEqual(['hablo']);
    expect(find(hablar, 'indicative', 'present', '2sg').expected).toEqual(['hablas']);
    expect(
      hablar.filter(c => c.target.mood === 'subjunctive' && c.target.tense === 'imperfect' && c.subject === '1sg').flatMap(c => c.expected),
    ).toEqual(['hablara', 'hablase']);
    expect(find(hablar, 'imperative', 'present', '2sg').expected).toEqual(['habla']);
    expect(find(hablar, 'imperative', 'negative', '2sg').expected).toEqual(['no hables']);
    expect(find(hablar, 'participle', 'past').expected).toEqual(['hablado']);
  });

  it('reads reflexive clitics, marks personal non-finite cells unmodelled, and fails on a missing Spanish section', () => {
    const arrepentirse = parseWiktionarySpanish(sample('arrepentirse'), 'arrepentirse');
    expect(find(arrepentirse, 'indicative', 'present', '1sg').expected).toEqual(['me arrepiento']);
    expect(find(arrepentirse, 'imperative', 'present', '2sg').expected).toEqual(['arrepiéntete']);
    expect(find(arrepentirse, 'imperative', 'present', '1pl').expected).toEqual(['arrepintámonos']);
    expect(find(arrepentirse, 'imperative', 'present', '2pl').expected).toEqual(['arrepentíos']);
    expect(find(arrepentirse, 'imperative', 'negative', '2sg').expected).toEqual(['no te arrepientas']);
    expect(arrepentirse.filter(c => c.scope === 'unmodelled')).toHaveLength(12);
    expect(new Set(arrepentirse.filter(c => c.scope === 'unmodelled').map(c => c.reason))).toEqual(new Set(['personal-non-finite']));
    expect(() => parseWiktionarySpanish('<div>no spanish section</div>', 'hablar')).toThrow('hablar: no Spanish section.');
  });

  it('reads unavailable cells and footnotes on a defective verb', () => {
    const embair = parseWiktionarySpanish(sample('embair'), 'embaír');
    expect(find(embair, 'indicative', 'present', '1sg')).toMatchObject({ expected: [], sourceUnavailable: true });
    expect(find(embair, 'indicative', 'present', '1pl').expected).toEqual(['embaímos']);
    expect(find(embair, 'imperative', 'present', '2pl').expected).toEqual(['embaíd']);
    expect(Object.keys(parseWiktionarySpanishNotes(sample('embair'), 'embaír')).length).toBeGreaterThan(0);
  });
});

function targetForms(cell: CorpusCell, target: CorpusCell['target'], forms: readonly ConjugatedForm[]): ConjugatedForm[] {
  const wanted = { ...target, gender: null, ...(cell.subject ? { subject: cell.subject } : {}) } as ResolvedTarget;
  return forms.filter(form => targetKey(form.target) === targetKey(wanted));
}

const ledger = fixture.pages.flatMap(page => page.cells.flatMap((cell, index) => {
  const correction = wiktionarySpanishCorrection(page, cell, index);
  return correction ? [correction] : [];
}));

describe('en.wiktionary oracle', () => {
  it('has every pinned page, no overlap with the first corpus, and its licence, attribution and revisions', () => {
    expect(fixture.pages.map(page => [page.title, page.revid])).toEqual(wiktionaryPins.pages.map(page => [page.title, page.revid]));
    const scraped = new Set(firstCorpus.map(file => file.infinitive));
    for (const page of fixture.pages) expect(scraped.has(page.title), `${page.title} overlaps tests/fixtures/es.json`).toBe(false);
    expect([fixture.licence, fixture.licenceUrl, fixture.attribution]).toEqual(['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', attribution]);
    expect(attribution).toMatch(/adapted/u);
    expect(fixture.modules).toEqual(wiktionaryPins.modules);
    for (const page of fixture.pages) {
      expect(page.url).toBe(`https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(page.title)}&oldid=${page.revid}`);
      expect(page.history).toBe(`https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(page.title)}&action=history`);
    }
  });

  it.each(fixture.pages.map(page => [page.title, page] as const))('%s', (_, page) => {
    const results = [
      conjugate({ language: 'es', infinitive: page.title }),
      conjugate({ language: 'es', infinitive: page.title, mood: 'imperative', subject: '2sg.formal' }),
      conjugate({ language: 'es', infinitive: page.title, mood: 'imperative', subject: '2pl.formal' }),
    ];
    const bareForms = results.flatMap(result =>
      result.forms.map(form => ({ ...form, text: renderParts('es', form.parts, { bare: true }) })),
    );
    const unavailableTargets = results.flatMap(result => result.unavailableTargets);
    page.cells.forEach((cell, index) => {
      if (cell.scope === 'unmodelled') return;
      const fix = wiktionarySpanishCorrection(page, cell, index);
      const target = fix?.correctedTarget ?? cell.target;
      const pattern = cell.variant?.pattern;
      const candidates = targetForms(cell, target, bareForms).filter(form => !pattern || form.variant.pattern === pattern);
      const generated = candidates.map(form => form.text);
      const label = `${page.title} ${target.mood}.${target.tense} ${cell.subject ?? ''}`;
      if (fix?.unavailable ?? cell.sourceUnavailable) {
        expect(generated, `${label} is unavailable`).toEqual([]);
        const wanted = { ...target, gender: null, ...(cell.subject ? { subject: cell.subject } : {}) } as ResolvedTarget;
        expect(unavailableTargets.some(u => targetKey(u.target) === targetKey(wanted)), `${label} is declared unavailable`).toBe(true);
        return;
      }
      const expected = fix?.expected ?? cell.expected;
      for (const form of expected) expect(generated, `${label}: ${form}`).toContain(form);
      expect(untaggedExtras(candidates, expected, resolvedTargetKey).map(form => form.text), `${label}: untagged extras`).toEqual([]);
    });
  });

  it('keeps a sourced ledger and pins the size of the oracle', () => {
    expect(fixture.pages).toHaveLength(63);
    const cells = fixture.pages.flatMap(page => page.cells);
    expect(cells).toHaveLength(OracleCells);
    expect(cells.filter(c => c.scope === 'unmodelled')).toHaveLength(OracleUnmodelled);
    expect(new Set(cells.flatMap(c => c.reason ? [c.reason] : []))).toEqual(new Set(Object.keys(wiktionaryUnmodelled)));
    expect(ledger).toHaveLength(LedgerCells);
    // The ledger's content, not only its size: which cells it changes, to what, and on which target.
    const content = ledger.map(c => [c.file, c.cell, c.expected, c.unavailable, c.correctedTarget ?? c.target]);
    expect(createHash('sha256').update(JSON.stringify(content)).digest('hex')).toBe(LedgerHash);
    for (const correction of ledger) {
      expect(correction.reason.length, correction.reason).toBeGreaterThan(30);
      expect(correction.source).toMatch(/^https:\/\//u);
      expect(correction.source).not.toMatch(/wiktionary\.org/u);
    }
  });
});

const OracleCells = 4233;
const OracleUnmodelled = 12;
const LedgerCells = 56;
const LedgerHash = '4e4f34ad8d4d46ea223765ad058e28da31ae87cfaf47ead5fd3f9a3e01d6bb0a';
