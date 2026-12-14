/**
 * The kinds of mistake the trainer knows, each with a stable id and its Dutch name.
 *
 * The answer log keeps the id, never the name: the name can be reworded, and results can be counted
 * per kind across verbs, languages and learners without matching text. Besides these, a wrong
 * answer that is a real form of the verb has the kind `person` (the form of another person) or
 * `tense:<tense id>` (the form of another tense).
 */
export const MISTAKES = {
  auxiliary: 'verkeerd hulpwerkwoord',
  'infinitive-for-participle': 'infinitief in plaats van deelwoord',
  'participle-for-infinitive': 'deelwoord in plaats van infinitief',
  stem: 'verkeerde stam',
  ending: 'verkeerde uitgang',
  regularised: 'regelmatig vervoegd',
  'other-conjugation': 'uitgangen van een andere conjugatie',
  'indicative-after-que': 'indicatief na que',
  'present-without-subject': 'présent zonder onderwerp',
  'subjunctive-without-subject': 'subjonctif zonder onderwerp',
  'future-without-subject': 'futur zonder onderwerp',
  'imperfect-without-subject': 'imparfait zonder onderwerp',
  'imperative-with-subject': 'met onderwerp: geen gebiedende wijs',
  'prefix-attached': 'voorvoegsel niet gescheiden',
  'ge-missing': 'ge- vergeten',
  'accent-missing': 'accent vergeten',
  'accent-wrong': 'verkeerd accent',
  'umlaut-missing': 'umlaut vergeten',
  // Spellings that sound like the right one.
  'h-missing': 'h vergeten',
  'b-v': 'b en v verward',
  'll-y': 'll en y verward',
  'g-j': 'g en j verward',
  'c-z': 'c en z verward',
  'double-consonant': 'enkele en dubbele medeklinker verward',
  'silent-i': 'stomme i verkeerd',
  'final-devoicing': 'd/t, b/p of g/k achteraan verward',
  'umlaut-e': 'ä en e verward',
  'umlaut-eu': 'äu en eu verward',
  'ss-sz': 'ss en ß verward',
  'silent-h': 'stomme h vergeten',
  'ed-t': '-ed als -t geschreven',
  'sound-word': 'ander woord, zelfde klank',
  spelling: 'spelfout',
} as const;

export type MistakeKind = keyof typeof MISTAKES;

/** The form of another person of the same tense. */
export const PERSON = 'person';
/** Prefix of the kind of a form of another tense: `tense:indicative.imperfect`. */
export const TENSE = 'tense:';

const names: Readonly<Record<string, string>> = MISTAKES;

/** The Dutch name of a made-up mistake; a kind this version does not know is shown as it is. */
export const mistakeName = (kind: string): string => names[kind] ?? kind;

const byName = new Map<string, string>(Object.entries(MISTAKES).map(([id, name]) => [name, id]));

/** The kind as an id, from a log written when the Dutch name itself was kept (`persoon`, `tijd:…`, `accent vergeten`). */
export function canonicalKind(stored: string): string {
  if (stored === 'persoon') return PERSON;
  if (stored.startsWith('tijd:')) return TENSE + stored.slice('tijd:'.length);
  return byName.get(stored) ?? stored;
}
