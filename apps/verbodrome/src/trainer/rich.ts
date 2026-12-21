/**
 * Text for the learner in which the pieces of the language being practised are marked, so that the
 * screen can set every verb form, stem and ending in the face of that language and the Dutch around
 * it in the face of the interface.
 */

/** A string in which `mark` has wrapped the pieces of the practised language. Shown through `pieces`, compared through `plain`. */
export type Marked = string;

/** Private-use characters: they cannot occur in a form or in a sentence. */
const OPEN = '\uE000', CLOSE = '\uE001', ASKED = '\uE002';

/** Marks a form, a stem or an ending inside a sentence. Nothing for an empty one. */
export const mark = (form: string | null | undefined): Marked => form ? `${OPEN}${form}${CLOSE}` : '';

/** Marks the piece that is the answer to the question asked: the ending of the asked person in a row of endings. */
export const ask = (form: string | null | undefined): Marked => form ? `${ASKED}${form}${CLOSE}` : '';

/** The sentence as plain text, for a comparison or a place that cannot set type. */
export const plain = (text: Marked): string => text.replace(/[\uE000-\uE002]/gu, '');

export interface Piece {
  readonly text: string;
  /** A piece of the practised language (a form, a stem, an ending) and not Dutch. */
  readonly form: boolean;
  /** The piece the question was about. */
  readonly asked: boolean;
}

/**
 * An ending or a stem written with its hyphen (-ons, parl-, -duj-), which no Dutch word of these sentences is.
 * The first group is the character before it: Safari before 16.4 has no lookbehind, and does not start a script that uses it.
 */
const AFFIX = /(^|[^\p{L}\p{N}-])(-\p{L}+-?(?![\p{L}\p{N}])|\p{L}+-(?![\p{L}\p{N}-]))/gu;

/** The Dutch of a sentence, with the affixes it spells out set apart. */
function affixes(text: string): Piece[] {
  const out: Piece[] = [];
  let from = 0;
  for (const { index, 1: before = '', 2: affix = '' } of text.matchAll(AFFIX)) {
    const at = index + before.length;
    if (at > from) out.push({ text: text.slice(from, at), form: false, asked: false });
    out.push({ text: affix, form: true, asked: false });
    from = at + affix.length;
  }
  if (from < text.length) out.push({ text: text.slice(from), form: false, asked: false });
  return out;
}

/**
 * A marked sentence in order, piece by piece. The hyphen that makes a marked piece a stem or an
 * ending belongs to it ("cort" followed by "-" is the stem cort-), and so does an affix the sentence
 * spells out itself.
 */
export function pieces(text: Marked): Piece[] {
  const joined = text
    .replace(/\uE001-(?![\p{L}\p{N}])/gu, `-${CLOSE}`)
    .replace(/(^|[^\p{L}\p{N}\uE001-])-([\uE000\uE002])/gu, '$1$2-');
  // In turn: Dutch, the kind of mark, what it marks.
  const parts = joined.split(/([\uE000\uE002])([^\uE001]*)\uE001/u);
  return parts.flatMap((part, at) => at % 3 === 0 ? affixes(part)
    : at % 3 === 2 && part ? [{ text: part, form: true, asked: parts[at - 1] === ASKED }] : []);
}
