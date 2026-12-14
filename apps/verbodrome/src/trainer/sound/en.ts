import type { Form } from '../forms';
import { mark } from '../rich';
import type { Contrast } from './index';

/**
 * English spellings that sound the same: -ed said as t, and whole words that sound like a form of the
 * verb (passed and past, knew and new). -ed is only respelled where the stem keeps its sound without it:
 * not baked (bakt has a short a) nor used (its s is voiced), and only after a stem with a vowel (not shed, sped).
 */

/** Read is said as red in the past and as its participle. */
const pastRead = (right: Form): boolean => right.tense.tense === 'past'
  || right.form.parts.some(part => part.role === 'lexicalVerb' && part.features.verbForm === 'pastParticiple');

const listed = (words: readonly string[]): string =>
  `${words.slice(0, -1).map(word => mark(word)).join(', ')} en ${mark(words.at(-1)!)}`;

const WORDS: readonly (readonly string[])[] = [
  ['passed', 'past'], ['threw', 'through'], ['knew', 'new'], ['won', 'one'], ['ate', 'eight'], ['rode', 'road', 'rowed'],
  ['blew', 'blue'], ['flew', 'flu'], ['heard', 'herd'], ['sent', 'scent', 'cent'], ['seen', 'scene'], ['made', 'maid'],
  ['paid', 'payed'], ['sold', 'soled'], ['told', 'tolled'], ['wrote', 'rote'], ['rose', 'rows'], ['tied', 'tide'],
  ['guessed', 'guest'], ['allowed', 'aloud'], ['missed', 'mist'], ['bred', 'bread'],
];

export const ENGLISH: readonly Contrast[] = [
  {
    id: 'en.ed-t', spellings: ['ed', 't'], from: ['ed'], where: 'end', before: /[aeiouy].*(?:[^aeiouy][pkf]|x|ss|sh|ch|ck)$/, ear: 'native', kind: 'ed-t',
    explain: `${mark('-ed')} klinkt na p, k, f, s, sh en ch als t`,
    tip: `Een regelmatige verleden tijd schrijf je altijd met ${mark('-ed')}, ook als je t hoort: ${mark('worked')}, ${mark('stopped')}, ${mark('passed')}.`,
  },
  ...[...WORDS.map(words => ({ words, applies: undefined })), { words: ['read', 'red'], applies: pastRead }].map(({ words, applies }): Contrast => ({
    id: 'en.words', spellings: words, where: 'word', ...(applies ? { applies } : {}), ear: 'native', kind: 'sound-word',
    explain: `${listed(words)} klinken hetzelfde, maar het zijn verschillende woorden`,
    tip: `Alleen de vorm van het werkwoord past in de zin: ${mark('passed')} van ${mark('pass')}, ${mark('knew')} van ${mark('know')}, ${mark('threw')} van ${mark('throw')}.`,
  })),
];
