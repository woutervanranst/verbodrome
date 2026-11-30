/**
 * The only place that knows how a reference cell meets the engine.
 *
 * 1. Every query of a table is run once (`runQueries`), with the table's language, through `parseConjugationOptions`.
 * 2. A cell's candidates (`candidates`) are the forms of its own query (`default` unless it names one; none for
 *    `query: null`) whose target is the cell's: mood, tense, person, number, voice and subject slot (in a
 *    `person-number` dataset a cell without a subject answers any slot of its person and number), and, when the cell
 *    has an agreement, the same gender, number and case. `only` narrows them further; a `bare` dataset compares the
 *    bare rendering; a `byRegion` cell reads a form with a region as `text (REGION)`.
 * 3. A cell with forms is satisfied when every expected text is a candidate's; an absent cell when there is no
 *    candidate (`cellSatisfied`). Where the dataset asks for it, the engine must also declare an absent target
 *    unavailable (`declaredUnavailable`), and every candidate beyond the expected forms must carry a variant tag or be
 *    excused (`untaggedExtras`). Unmodelled cells are counted, never compared.
 */
import { targetKey } from '../../src/catalogue.js';
import { conjugate, parseConjugationOptions, renderParts } from '../../src/index.js';
import type { ConjugatedForm, ConjugationResult, FormVariant, Language, ResolvedTarget } from '../../src/types.js';
import type { Cell, Dataset, Table } from './artifact.ts';

/** True when the variant carries a label that sets a form apart from the default one: a pattern, a region, a non-standard usage or an orthography other than `both`. */
export function hasVariantTag(variant: FormVariant): boolean {
  return variant.pattern !== null || (variant.region ?? null) !== null || variant.usage !== 'standard' || variant.orthography !== 'both';
}

/**
 * The forms beyond the expected ones that carry no variant tag; a dataset with `requireTaggedExtras` wants none. An
 * extra is looked for only among the forms that share a resolved target (`targetId`, the engine's `resolvedTargetKey`:
 * it includes gender, agreement, voice and subject) with a form whose text is expected, so forms of another gender or
 * subject in the same cell are not extras. `accepts` excuses the extras a language has reviewed.
 */
export function untaggedExtras(
  forms: readonly ConjugatedForm[], expected: readonly string[], targetId: (target: ResolvedTarget) => string,
  accepts: (form: ConjugatedForm) => boolean = () => false,
): ConjugatedForm[] {
  const answered = new Set(forms.filter(form => expected.includes(form.text)).map(form => targetId(form.target)));
  return forms.filter(form => answered.has(targetId(form.target)) && !expected.includes(form.text) && !hasVariantTag(form.variant) && !accepts(form));
}

export interface CellVerdict {
  readonly satisfied: boolean;
  /** Expected forms that no candidate has (a cell with forms). */
  readonly missing: string[];
  /** Candidate texts of a cell that should have none (an absent cell). */
  readonly unexpected: string[];
}

/** A cell with forms is satisfied when every expected form is the text of a candidate; an absent cell when there is no candidate. */
export function cellSatisfied(candidates: readonly ConjugatedForm[], expected: readonly string[], absent: boolean): CellVerdict {
  const texts = new Set(candidates.map(form => form.text));
  const missing = absent ? [] : expected.filter(text => !texts.has(text));
  const unexpected = absent ? [...texts] : [];
  return { satisfied: !missing.length && !unexpected.length, missing, unexpected };
}

/** Every query of the table, by label, run once with the table's language. */
export function runQueries(language: Language, table: Table): ReadonlyMap<string, ConjugationResult> {
  return new Map(Object.entries(table.queries).map(([label, options]) => [label, conjugate(parseConjugationOptions({ ...options, language }))] as const));
}

/** The engine target a cell names. */
export function wantedTarget(cell: Cell): ResolvedTarget {
  return {
    mood: cell.mood, tense: cell.tense, person: cell.person ?? null, number: cell.number ?? null, gender: null, agreement: cell.agreement ?? null,
    ...cell.voice ? { voice: cell.voice } : {},
    ...cell.subject ? { subject: cell.subject } : {},
  } as ResolvedTarget;
}

/** The key two targets are matched by: `targetKey`, without the subject slot for a cell that answers any slot. */
function matcher(dataset: Pick<Dataset, 'slots'>, cell: Cell): (target: ResolvedTarget) => boolean {
  const anySlot = dataset.slots === 'person-number' && cell.subject === undefined;
  const keyOf = (target: ResolvedTarget): string => {
    if (!anySlot) return targetKey(target);
    const { subject: _, ...withoutSubject } = target;
    return targetKey(withoutSubject);
  };
  const wanted = targetKey(wantedTarget(cell));
  return target => keyOf(target) === wanted;
}

function agrees(cell: Cell, form: ConjugatedForm): boolean {
  const want = cell.agreement;
  const have = form.target.agreement;
  return !want || (have !== null && have.gender === want.gender && have.number === want.number && have.case === want.case);
}

function passes(only: NonNullable<Cell['only']>, form: ConjugatedForm): boolean {
  return (only.pattern === undefined || (form.variant.pattern ?? '').split('.').includes(only.pattern))
    && (only.condition === undefined || form.variant.condition === only.condition)
    && (only.notCondition === undefined || form.variant.condition !== only.notCondition)
    && (only.subjectText === undefined || form.parts.some(part => part.role === 'subject' && part.text === only.subjectText));
}

function resultOf(cell: Cell, results: ReadonlyMap<string, ConjugationResult>): ConjugationResult | null {
  if (cell.query === null) return null;
  const label = cell.query ?? 'default';
  const result = results.get(label);
  if (!result) throw new Error(`The table has no query ${label}.`);
  return result;
}

/** The forms that can answer the cell, as the comparison reads them (see the module comment). */
export function candidates(
  dataset: Pick<Dataset, 'slots' | 'render'>, language: Language, cell: Cell, results: ReadonlyMap<string, ConjugationResult>,
): ConjugatedForm[] {
  const result = resultOf(cell, results);
  if (!result) return [];
  const matches = matcher(dataset, cell);
  let forms = result.forms.filter(form => matches(form.target) && agrees(cell, form));
  if (cell.only) forms = forms.filter(form => passes(cell.only!, form));
  if (dataset.render === 'bare') forms = forms.map(form => ({ ...form, text: renderParts(language, form.parts, { bare: true }) }));
  if (cell.byRegion) forms = forms.map(form => form.variant.region ? { ...form, text: `${form.text} (${form.variant.region})` } : form);
  return forms;
}

/** The texts a cell expects; a form with a region reads `text (REGION)`. */
export function expectedTexts(cell: Cell): string[] {
  return (cell.forms ?? []).map(form => typeof form === 'string' ? form : `${form.text} (${form.region})`);
}

/** Whether the cell's query declares the cell's target unavailable. */
export function declaredUnavailable(dataset: Pick<Dataset, 'slots'>, cell: Cell, results: ReadonlyMap<string, ConjugationResult>): boolean {
  const result = resultOf(cell, results);
  const matches = matcher(dataset, cell);
  return result !== null && result.unavailableTargets.some(unavailable => matches(unavailable.target));
}

/** A readable name of a cell, unique enough for test titles and messages. */
export function cellLabel(dataset: Pick<Dataset, 'id'>, table: Pick<Table, 'id'>, cell: Cell): string {
  const slot = cell.subject ?? (cell.person === undefined ? undefined : `${cell.person}.${cell.number}`);
  const agreement = cell.agreement ? [cell.agreement.gender, cell.agreement.number, cell.agreement.case].filter(Boolean).join('.') : undefined;
  return [
    dataset.id, table.id, [cell.mood, cell.tense, cell.voice].filter(Boolean).join('.'), slot, agreement,
    cell.query === undefined ? undefined : String(cell.query), cell.only ? JSON.stringify(cell.only) : undefined,
  ].filter(part => part !== undefined).join(' ');
}
