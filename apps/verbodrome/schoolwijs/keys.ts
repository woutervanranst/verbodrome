import type { Lang } from '../src/config/languages';
import { PERSON, TENSE } from '../src/trainer/kinds';

/** The keys Schoolwijs knows things by. It accepts small letters, digits, `-` and `_`, at most 40 of them. */

/** A tense as a skill, and as the milestone for mastering it: `fr-indicative-perfect`. */
export const skillKey = (language: Lang, tenseId: string): string => `${language}-${tenseId.replace(/[.@]/g, '-')}`;

/** A milestone that is not about one tense: `fr-start`. */
export const milestoneKey = (language: Lang, name: 'start' | 'fixed' | 'flawless'): string => `${language}-${name}`;

/** The kind of a mistake as an error type. Which other tense it was is left out: the teacher sees that the tenses get mixed up. */
export const errorTypeOf = (kind: string): string => kind === PERSON ? 'person' : kind.startsWith(TENSE) ? 'tense' : kind;
