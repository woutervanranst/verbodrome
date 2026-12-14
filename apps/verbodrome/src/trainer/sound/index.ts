import type { ConjugationPart } from 'conjugation-engine';
import type { Lang } from '../../config/languages';
import { withoutSubject } from '../forms';
import type { Form } from '../forms';
import type { MistakeKind } from '../kinds';
import { mark } from '../rich';
import type { Marked } from '../rich';
import { normalize } from '../text';
import { GERMAN } from './de';
import { ENGLISH } from './en';
import { SPANISH } from './es';
import { FRENCH } from './fr';
import { ITALIAN } from './it';

/**
 * Answers that sound like the right one to a Flemish ear. Each language has a table of contrasts:
 * spellings that sound the same in a given place of a word. From it come the recognition of a wrong
 * answer that sounds right, the sentence that says so in the feedback, and the respellings offered
 * as wrong cards. A contrast is only listed when every pair it joins sounds the same: a missed
 * sound-alike does no harm, a false one teaches something wrong.
 */

/** Native: the language itself does not tell the spellings apart. Flemish: a Dutch-speaking ear does not. */
export type Ear = 'native' | 'flemish';
/** Where in a word the spelling sits: at its end, at its start, anywhere, or as the whole word. */
export type Where = 'end' | 'start' | 'any' | 'word';
export type VerbForm = NonNullable<ConjugationPart['features']['verbForm']>;

export interface Contrast {
  /** Stable name of the contrast; one name may cover several entries of a table. */
  readonly id: string;
  /** The spellings that sound the same here; '' is "no letters". */
  readonly spellings: readonly string[];
  readonly where: Where;
  /** Tested on the right word before the spelling. */
  readonly before?: RegExp;
  /** Tested on what follows the spelling, in both words. */
  readonly after?: RegExp;
  /** The spellings the right word may have here; all of them when left out. */
  readonly from?: readonly string[];
  /** Whether the contrast holds for this right form at all. */
  readonly applies?: (right: Form) => boolean;
  /** The kinds of word `respell` may change; finite verbs and past participles when left out. */
  readonly respells?: readonly VerbForm[];
  readonly ear: Ear;
  /** The kind of mistake a made-up respelling is. */
  readonly kind: MistakeKind;
  /** What is not heard, without a closing full stop. */
  readonly explain: Marked;
  /** How to tell the spellings apart, as a sentence. */
  readonly tip: Marked | null;
}

/** Why a wrong answer sounds like the right one: the contrasts that make the difference. */
export interface Alike {
  readonly contrasts: readonly Contrast[];
  /** Flemish when any of the contrasts is. */
  readonly ear: Ear;
}

const CONTRASTS: Readonly<Partial<Record<Lang, readonly Contrast[]>>> = { fr: FRENCH, es: SPANISH, it: ITALIAN, de: GERMAN, en: ENGLISH };

/** At most this many substitutions explain one word. */
const DEPTH = 2;
const RESPELLS: readonly VerbForm[] = ['finite', 'pastParticiple'];

/** Does `spelling`, at `at` in `word`, sit where the contrast allows it? `prefix` is the right word before it. */
function fits(contrast: Contrast, word: string, at: number, spelling: string, prefix: string): boolean {
  const start = at === 0, end = at + spelling.length === word.length;
  if ((contrast.where === 'start' || contrast.where === 'word') && !start) return false;
  if ((contrast.where === 'end' || contrast.where === 'word') && !end) return false;
  if (contrast.before && !contrast.before.test(prefix)) return false;
  return !contrast.after || contrast.after.test(word.slice(at + spelling.length));
}

/**
 * The contrasts that turn the rest of the right word `r` (from `ir`) into the rest of the wrong word
 * `w` (from `iw`), left to right, or null. A substitution starts no later than the first difference
 * and the next one starts after it, so they never overlap: é → ai → ais cannot chain.
 */
function explainWord(w: string, r: string, iw: number, ir: number, right: Form, table: readonly Contrast[], depth: number): Contrast[] | null {
  if (w.slice(iw) === r.slice(ir)) return [];
  if (depth === 0) return null;
  let same = 0;
  while (iw + same < w.length && ir + same < r.length && w[iw + same] === r[ir + same]) same++;
  for (const contrast of table) {
    if (contrast.applies && !contrast.applies(right)) continue;
    for (const b of contrast.from ?? contrast.spellings) {
      for (const a of contrast.spellings) {
        if (a === b) continue;
        for (let k = 0; k <= same; k++) {
          const sr = ir + k, sw = iw + k;
          if (!r.startsWith(b, sr) || !w.startsWith(a, sw)) continue;
          const prefix = r.slice(0, sr);
          if (!fits(contrast, r, sr, b, prefix) || !fits(contrast, w, sw, a, prefix)) continue;
          const rest = explainWord(w, r, sw + a.length, sr + b.length, right, table, depth - 1);
          if (rest) return [contrast, ...rest];
        }
      }
    }
  }
  return null;
}

const words = (text: string): string[] => normalize(text).split(' ').filter(Boolean);

/**
 * Does `wrong` sound like the right form? Word by word: every word that differs must be explained by
 * contrasts of the language. In Spanish and Italian an answer may leave out the subject.
 */
export function soundsAlike(language: Lang, wrong: string, right: Form): Alike | null {
  const table = CONTRASTS[language];
  if (!table) return null;
  const said = words(wrong);
  const bare = withoutSubject(language, right.form);
  for (const text of bare ? [right.text, bare] : [right.text]) {
    const target = words(text);
    if (target.length !== said.length) continue;
    const used: Contrast[] = [];
    const explained = said.every((word, at) => {
      const found = explainWord(word, target[at]!, 0, 0, right, table, DEPTH);
      if (found) used.push(...found);
      return found !== null;
    });
    if (explained && used.length) {
      const contrasts = [...new Set(used)];
      return { contrasts, ear: contrasts.some(contrast => contrast.ear === 'flemish') ? 'flemish' : 'native' };
    }
  }
  return null;
}

/** Every respelling of one word of the right form by a single contrast, for a word of the given kind. */
export function respell(language: Lang, word: string, right: Form, verbForm: VerbForm): readonly { readonly text: string; readonly contrast: Contrast }[] {
  const out = new Map<string, Contrast>();
  for (const contrast of CONTRASTS[language] ?? []) {
    if (!(contrast.respells ?? RESPELLS).includes(verbForm)) continue;
    if (contrast.applies && !contrast.applies(right)) continue;
    for (const b of contrast.from ?? contrast.spellings) {
      for (let at = 0; at <= word.length; at++) {
        if (!word.startsWith(b, at)) continue;
        const prefix = word.slice(0, at);
        if (!fits(contrast, word, at, b, prefix)) continue;
        for (const a of contrast.spellings) {
          const text = prefix + a + word.slice(at + b.length);
          if (a !== b && text !== word && !out.has(text) && fits(contrast, text, at, a, prefix)) out.set(text, contrast);
        }
      }
    }
  }
  return [...out].map(([text, contrast]) => ({ text, contrast }));
}

/** What the feedback says about a wrong answer that sounds like the right one; null when it does not. */
export function soundNote(language: Lang, wrong: string, right: Form): Marked | null {
  const alike = soundsAlike(language, wrong, right);
  if (!alike) return null;
  const contrasts = [...new Map(alike.contrasts.map(contrast => [contrast.id, contrast])).values()];
  const lead = alike.ear === 'flemish' ? 'Klinkt voor ons oor hetzelfde als' : 'Klinkt hetzelfde als';
  const tips = [...new Set(contrasts.map(contrast => contrast.tip).filter((tip): tip is Marked => tip !== null))];
  return `${lead} ${mark(right.text)}: ${contrasts.map(contrast => contrast.explain).join('; ')}.${tips.map(tip => ` ${tip}`).join('')}`;
}
