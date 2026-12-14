import { mark } from '../rich';
import type { Contrast } from './index';

/**
 * German spellings that sound the same: a voiced consonant at the end of a word (seid, gibt, lag),
 * äu and eu, ss and ß where both follow the same vowel. ä and e, and a lengthening h, are heard by
 * a German more than by a Flemish ear. A short vowel before ss against a long one before ß (aß, ass)
 * and ie against i (liest, list) are heard and are not listed.
 */

const VOWEL_BEFORE = /[aeiouäöü]$/;

const finalDt = {
  id: 'de.final-dt', where: 'end', before: /[aeiouäöüyhlnr]$/, ear: 'native', kind: 'final-devoicing',
  explain: `${mark('d')}, ${mark('t')} en ${mark('dt')} klinken achteraan allemaal als t`,
  tip: `Kijk naar de stam: ${mark('laden')} → ${mark('er lädt')} (stam + t); ${mark('ihr seid')} is van ${mark('sein')}, ${mark('seit')} betekent sinds.`,
} as const;

export const GERMAN: readonly Contrast[] = [
  { ...finalDt, spellings: ['d', 't'] },
  // dt only where the stem has its d (er lädt): "ihr hattedt" is no mistake anyone makes.
  { ...finalDt, spellings: ['dt', 'd', 't'], from: ['dt'] },
  {
    id: 'de.final-bp', spellings: ['b', 'p'], where: 'any', before: VOWEL_BEFORE, after: /^(?:s?t)?$/, ear: 'native', kind: 'final-devoicing',
    explain: `een ${mark('b')} klinkt achteraan en voor t als p`,
    tip: `De stam houdt zijn b: ${mark('geben')} → ${mark('er gibt')}, ${mark('bleiben')} → ${mark('er bleibt')}.`,
  },
  {
    // Not after a lone i: -ig is said as ich.
    id: 'de.final-gk', spellings: ['g', 'k'], where: 'end', before: /(?:[aeouäöüh]|ie)$/, ear: 'native', kind: 'final-devoicing',
    explain: `een ${mark('g')} klinkt achteraan als k`,
    tip: `De stam houdt zijn g: ${mark('liegen')} → ${mark('er lag')}, ${mark('tragen')} → ${mark('er trug')}.`,
  },
  {
    id: 'de.umlaut-eu', spellings: ['äu', 'eu'], from: ['äu'], where: 'any', ear: 'native', kind: 'umlaut-eu',
    explain: `${mark('äu')} en ${mark('eu')} klinken hetzelfde`,
    tip: `${mark('äu')} komt van een au in de infinitief: ${mark('laufen')} → ${mark('er läuft')}.`,
  },
  {
    id: 'de.umlaut-e', spellings: ['ä', 'e'], from: ['ä'], where: 'any', after: /^[^u]/, ear: 'flemish', kind: 'umlaut-e',
    explain: `${mark('ä')} en ${mark('e')} klinken bijna hetzelfde: een Duitser hoort het verschil, wij meestal niet`,
    tip: `Een ä komt van een a in de infinitief: ${mark('fahren')} → ${mark('er fährt')}, ${mark('tragen')} → ${mark('du trägst')}.`,
  },
  // ss as ß only where no vowel follows (muss, muß: the old spelling); between vowels ß makes the vowel long (bissen, bißen).
  // ß as ss only after a long vowel or a diphthong, which stays long (hieß, hiess).
  ...([[['ss'], VOWEL_BEFORE, /^(?![aeiouäöü])/], [['ß'], /(?:ie|ei|au|eu|äu)$/, undefined]] as const).map(([from, before, after]): Contrast => ({
    id: 'de.ss-sz', spellings: ['ss', 'ß'], from, where: 'any', before, ...(after ? { after } : {}), ear: 'native', kind: 'ss-sz',
    explain: `${mark('ss')} en ${mark('ß')} klinken allebei als s`,
    tip: `Na een korte klinker schrijf je ss (${mark('ich muss')}), na een lange klinker of een tweeklank ß (${mark('er aß')}, ${mark('ich hieß')}).`,
  })),
  {
    // Only before l, m, n or r and a vowel: in a closed syllable the vowel would go short (wohnt, wont; nahm, nam).
    id: 'de.silent-h', spellings: ['h', ''], from: ['h'], where: 'any', before: VOWEL_BEFORE, after: /^[lmnr][aeiouäöü]/, ear: 'flemish', kind: 'silent-h',
    explain: `de ${mark('h')} na een klinker hoor je niet: ze maakt de klinker alleen lang`,
    tip: `Volg de infinitief: ${mark('wohnen')} → ${mark('wir wohnen')}, ${mark('befehlen')} → ${mark('wir befahlen')}.`,
  },
];
