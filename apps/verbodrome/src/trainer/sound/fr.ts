import type { Form } from '../forms';
import { mark } from '../rich';
import type { Contrast } from './index';

/**
 * French spellings that sound the same. Most are silent word endings; the é sound has its own
 * spellings, and -ai next to -ais is the one difference a Flemish ear does not hear. -é, -er and -ez
 * stay apart from -ais, -ait and -aient.
 */

const CONSONANT = /[bcdfghjklmnpqrstvwxzç]$/;
/** -ent is a silent ending only in the third person plural: "il ment", "il vient" are not "il me", "il vie". */
const thirdPlural = (right: Form): boolean => right.slot.startsWith('3p');

const silentE = {
  id: 'fr.silent-e', spellings: ['e', 'es', 'ent'], where: 'end', before: CONSONANT, ear: 'native', kind: 'ending',
  explain: `${mark('-e')}, ${mark('-es')} en ${mark('-ent')} achteraan hoor je niet`,
  tip: `Je en il krijgen ${mark('-e')}, tu ${mark('-es')}, ils ${mark('-ent')}.`,
} as const;

/** After i or u, but not in ai, ei, eu (their own contrasts) or gu, qu (where the u is no vowel of its own). */
const silentVowel = {
  id: 'fr.silent-vowel', spellings: ['', 'e', 's', 'es', 't', 'ent'], where: 'end', before: /(?:^|[^aegq])[iu]$/, ear: 'native', kind: 'ending',
  explain: `na een i of u hoor je ${mark('-e')}, ${mark('-s')}, ${mark('-t')} en ${mark('-ent')} achteraan niet`,
  tip: `Je en tu krijgen ${mark('-s')}, il ${mark('-t')}; een voltooid deelwoord eindigt op de klinker (${mark('fini')}, ${mark('vu')}).`,
} as const;

const eSound = {
  id: 'fr.e-sound', where: 'end', before: CONSONANT, ear: 'native', kind: 'ending',
  explain: `${mark('-é')}, ${mark('-er')}, ${mark('-ez')} en ${mark('-ai')} klinken allemaal als é`,
  tip: `Vervang het door ${mark('vendre')}: hoor je ${mark('vendu')}, dan schrijf je ${mark('-é')}; hoor je ${mark('vendre')}, dan ${mark('-er')}; na ${mark('vous')} ${mark('-ez')}.`,
} as const;

export const FRENCH: readonly Contrast[] = [
  { ...silentE, from: ['e', 'es'] },
  { ...silentE, from: ['ent'], applies: thirdPlural },
  // -ent only in the third person plural, both ways, and only on the verb: -ient is a nasal in il vient, il tient.
  { ...silentVowel, spellings: ['', 'e', 's', 'es', 't'] },
  { ...silentVowel, applies: thirdPlural, respells: ['finite'] },
  {
    // Not after on (nous parlons), and not in the third person plural, where -ent is silent as a whole.
    id: 'fr.silent-nasal', spellings: ['s', 't', 'd', 'ds'], where: 'end', before: /[aei]n$/, ear: 'native', kind: 'ending',
    applies: right => !thirdPlural(right),
    explain: `na een neusklank hoor je ${mark('-s')}, ${mark('-t')}, ${mark('-d')} en ${mark('-ds')} achteraan niet`,
    tip: `Je en tu krijgen ${mark('-s')} (${mark('je prends')}), il ${mark('-t')}, of ${mark('-d')} bij werkwoorden op -dre (${mark('il prend')}).`,
  },
  {
    // Not after a word that starts with eu: "il eut" is said with u, "eux" with eu.
    id: 'fr.silent-x', spellings: ['s', 't', 'x'], where: 'end', before: /(?:au|.eu)$/, ear: 'native', kind: 'ending',
    explain: `na eu en au hoor je ${mark('-s')}, ${mark('-t')} en ${mark('-x')} achteraan niet`,
    tip: `Je en tu krijgen ${mark('-x')} (${mark('je peux')}, ${mark('je veux')}), il ${mark('-t')}.`,
  },
  // Only a past participle is respelled as if it agreed (parlée, parlés): "vous parlées" is no mistake anyone makes.
  { ...eSound, spellings: ['é', 'ée', 'és', 'ées', 'er', 'ez'], respells: ['pastParticiple'] },
  { ...eSound, spellings: ['é', 'er', 'ez'], respells: ['finite', 'infinitive'] },
  // -ai not after c or g, which it would make hard: mangé and placé are no "mangai", "placai".
  { ...eSound, spellings: ['é', 'er', 'ez', 'ai'], before: /[bdfhjklmnpqrstvwxzç]$/, respells: ['finite', 'pastParticiple', 'infinitive'] },
  {
    id: 'fr.ais-sound', spellings: ['ais', 'ait', 'aient'], where: 'end', before: CONSONANT, ear: 'native', kind: 'ending',
    explain: `${mark('-ais')}, ${mark('-ait')} en ${mark('-aient')} klinken hetzelfde`,
    tip: `Je en tu krijgen ${mark('-ais')}, il ${mark('-ait')}, ils ${mark('-aient')}.`,
  },
  {
    id: 'fr.ai-ais', spellings: ['ai', 'ais', 'ait', 'aient'], where: 'end', before: CONSONANT, ear: 'flemish', kind: 'ending',
    explain: `${mark('-ai')} klinkt als é en ${mark('-ais')} als è: een Franstalige hoort dat verschil, wij meestal niet`,
    tip: `Zet het in de nous-vorm: ${mark('nous parlerons')} of ${mark('nous parlâmes')} → ${mark('-ai')}; ${mark('nous parlerions')} of ${mark('nous parlions')} → ${mark('-ais')}.`,
  },
  ...[['â', 'a'], ['î', 'i'], ['û', 'u']].map(([accented, plain]): Contrast => ({
    id: 'fr.circumflex', spellings: [accented!, plain!], from: [accented!], where: 'any', ear: 'native', kind: 'accent-missing',
    explain: `het accent circonflexe op ${mark('â')}, ${mark('î')} en ${mark('û')} hoor je niet`,
    tip: `Het staat bij ${mark('nous')} en ${mark('vous')} in de passé simple (${mark('nous parlâmes')}) en bij ${mark('il')} in de subjonctif imparfait (${mark("qu'il parlât")}, ${mark("qu'il fût")}).`,
  })),
];
