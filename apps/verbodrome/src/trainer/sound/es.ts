import { mark } from '../rich';
import type { Contrast } from './index';

/**
 * Spanish spellings that sound the same: the silent h, b and v, ll and y (as most speakers say it),
 * g and j or c and z before e and i, and the accent that only tells two words of one syllable apart.
 * The accent that marks the stress (habló, hablo) is heard and is not listed.
 */

const BEFORE_E_I = /^[eiéí]/;
/** No vowel before the spelling and none after it: a word of one syllable. */
const NO_VOWEL_BEFORE = /^[^aeiouáéíóú]*$/;
const NO_VOWEL_AFTER = /^[^aeiouáéíóú]*$/;

export const SPANISH: readonly Contrast[] = [
  {
    id: 'es.h', spellings: ['h', ''], from: ['h'], where: 'start', ear: 'native', kind: 'h-missing',
    explain: `de ${mark('h')} hoor je in het Spaans nooit`,
    tip: `Kijk naar de infinitief: begint die met h (${mark('haber')}, ${mark('hacer')}), dan elke vorm ook (${mark('ha')}, ${mark('hice')}).`,
  },
  {
    id: 'es.b-v', spellings: ['b', 'v'], where: 'any', ear: 'native', kind: 'b-v',
    explain: `${mark('b')} en ${mark('v')} klinken in het Spaans hetzelfde`,
    tip: `De imperfecto op -aba en van ${mark('ir')} schrijf je met b (${mark('hablaba')}, ${mark('iba')}), de pretérito op -uve met v (${mark('tuve')}, ${mark('estuve')}); verder volg je de infinitief (${mark('vivir')} → ${mark('vivo')}).`,
  },
  {
    // Only before a vowel: a y at the end of a word (estoy, soy) is a vowel itself.
    id: 'es.ll-y', spellings: ['ll', 'y'], where: 'any', after: /^[aeiouáéíóú]/, ear: 'native', kind: 'll-y',
    explain: `${mark('ll')} en ${mark('y')} klinken bij de meeste Spaanstaligen hetzelfde`,
    tip: `Een i tussen twee klinkers wordt y (${mark('cayó')}, ${mark('leyó')}, ${mark('oyendo')}); ll staat alleen waar de infinitief het heeft (${mark('callar')}, ${mark('llamar')}).`,
  },
  {
    id: 'es.g-j', spellings: ['g', 'j'], where: 'any', after: BEFORE_E_I, ear: 'native', kind: 'g-j',
    explain: `voor e en i klinken ${mark('g')} en ${mark('j')} hetzelfde`,
    tip: `Volg de infinitief (${mark('coger')} → ${mark('coges')}); een pretérito met j houdt die j (${mark('dije')}, ${mark('dijeron')}, ${mark('traje')}).`,
  },
  {
    // Only from c: a z before a, o or u in the right word (empiezo) would change its sound as c.
    id: 'es.c-z', spellings: ['c', 'z'], from: ['c'], where: 'any', after: BEFORE_E_I, ear: 'native', kind: 'c-z',
    explain: `voor e en i klinken ${mark('c')} en ${mark('z')} hetzelfde`,
    tip: `Voor e en i schrijf je c, ook als de infinitief een z heeft: ${mark('empezar')} → ${mark('empecé')}, ${mark('hizo')} → ${mark('hice')}.`,
  },
  ...[['é', 'e'], ['ú', 'u'], ['í', 'i'], ['á', 'a'], ['ó', 'o']].map(([accented, plain]): Contrast => ({
    id: 'es.mono-accent', spellings: [accented!, plain!], from: [accented!], where: 'any',
    before: NO_VOWEL_BEFORE, after: NO_VOWEL_AFTER, ear: 'native', kind: 'accent-missing',
    explain: 'het accent op een woord van één lettergreep hoor je niet',
    tip: `Het onderscheidt twee woorden: ${mark('él')} (hij) en ${mark('el')} (de), ${mark('tú')} (jij) en ${mark('tu')} (jouw), ${mark('sé')} (ik weet) en ${mark('se')}.`,
  })),
];
