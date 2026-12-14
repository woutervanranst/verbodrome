import { mark } from '../rich';
import type { Contrast } from './index';

/**
 * Italian spellings that sound the same: the silent h, and the i that only softens c, g or sc before
 * e (and follows gn). A double consonant and the open è are heard by an Italian, not by a Flemish ear.
 * A single s between vowels is often said as z, which we do hear, so ss stays apart.
 */

const VOWEL_BEFORE = /[aeiouàèéìòù]$/;
const VOWEL_AFTER = /^[aeiouàèéìòù]/;

const double = {
  id: 'it.double', where: 'any', ear: 'flemish', kind: 'double-consonant',
  explain: 'een dubbele medeklinker klinkt langer: een Italiaan hoort dat verschil, wij meestal niet',
  tip: `De wij-vorm: ${mark('-iamo')} in de presente (${mark('parliamo')}), ${mark('-emo')} in de futuro (${mark('parleremo')}), ${mark('-emmo')} in de condizionale (${mark('parleremmo')}) en ${mark('-mmo')} in de passato remoto (${mark('parlammo')}); de condizionale heeft ook ${mark('-bbe')} (${mark('parlerebbe')}).`,
} as const;

const silentI = {
  id: 'it.silent-i', where: 'any', ear: 'native', kind: 'silent-i',
  explain: `de ${mark('i')} na ${mark('c')}, ${mark('g')}, ${mark('sc')} en ${mark('gn')} hoor je voor een klinker niet`,
  tip: `Werkwoorden op -ciare en -giare verliezen hun i voor e (${mark('mangiare')} → ${mark('mangerò')}); de wij-vorm eindigt altijd op ${mark('-iamo')}, ook na gn (${mark('sogniamo')}).`,
} as const;

export const ITALIAN: readonly Contrast[] = [
  {
    id: 'it.h', spellings: ['h', ''], from: ['h'], where: 'start', ear: 'native', kind: 'h-missing',
    explain: `de ${mark('h')} hoor je in het Italiaans niet`,
    tip: `Alleen ${mark('ho')}, ${mark('hai')}, ${mark('ha')} en ${mark('hanno')} van ${mark('avere')} hebben een h; zonder h zijn het andere woorden (${mark('o')} of, ${mark('a')} naar, ${mark('anno')} jaar).`,
  },
  { ...silentI, spellings: ['ci', 'c'], after: /^e/ },
  { ...silentI, spellings: ['gi', 'g'], after: /^e/ },
  { ...silentI, spellings: ['sci', 'sc'], after: /^e/ },
  { ...silentI, spellings: ['gni', 'gn'], after: /^a/ },
  ...[...'bcdfglmnprtvz'].map((consonant): Contrast => ({
    ...double, spellings: [consonant + consonant, consonant], from: [consonant + consonant], before: VOWEL_BEFORE, after: VOWEL_AFTER,
  })),
  // Both ways at the end of a "we" form: parliamo is also misspelled as parliammo.
  { ...double, spellings: ['mmo', 'mo'], where: 'end', before: VOWEL_BEFORE },
  {
    id: 'it.e-grave', spellings: ['è', 'e'], from: ['è'], where: 'word', ear: 'flemish', kind: 'accent-missing',
    explain: `${mark('è')} (is) klinkt open en ${mark('e')} (en) gesloten: een Italiaan hoort dat verschil, wij meestal niet`,
    tip: `Is het een vorm van ${mark('essere')}, dan schrijf je ${mark('è')}.`,
  },
];
