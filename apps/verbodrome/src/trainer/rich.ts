/**
 * Text for the learner in which the pieces of the language being practised are marked, so that the
 * screen can set every verb form, stem and ending in the face of that language and the Dutch around
 * it in the face of the interface.
 */

/** A string in which `mark` has wrapped the pieces of the practised language. Shown through `pieces`, compared through `plain`. */
export type Marked = string;

/** Private-use characters: they cannot occur in a form or in a sentence. */
const OPEN = '\uE000', CLOSE = '\uE001';

/** Marks a form, a stem or an ending inside a sentence. Nothing for an empty one. */
export const mark = (form: string | null | undefined): Marked => form ? `${OPEN}${form}${CLOSE}` : '';

/** The sentence as plain text, for a comparison or a place that cannot set type. */
export const plain = (text: Marked): string => text.replace(/[\uE000\uE001]/gu, '');

export interface Piece {
  readonly text: string;
  /** A piece of the practised language (a form, a stem, an ending) and not Dutch. */
  readonly form: boolean;
}

/** An ending or a stem written with its hyphen (-ons, parl-, -duj-), which no Dutch word of these sentences is. */
const AFFIX = /(?<![\p{L}\p{N}-])-\p{L}+-?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}-])\p{L}+-(?![\p{L}\p{N}-])/gu;

/** The Dutch of a sentence, with the affixes it spells out set apart. */
function affixes(text: string): Piece[] {
  const out: Piece[] = [];
  let from = 0;
  for (const match of text.matchAll(AFFIX)) {
    if (match.index > from) out.push({ text: text.slice(from, match.index), form: false });
    out.push({ text: match[0], form: true });
    from = match.index + match[0].length;
  }
  if (from < text.length) out.push({ text: text.slice(from), form: false });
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
    .replace(/(?<![\p{L}\p{N}\uE001-])-\uE000/gu, `${OPEN}-`);
  return joined.split(/\uE000([^\uE001]*)\uE001/u)
    .flatMap((part, at) => at % 2 ? (part ? [{ text: part, form: true }] : []) : affixes(part));
}
