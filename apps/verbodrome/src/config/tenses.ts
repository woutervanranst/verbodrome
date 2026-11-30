import { conceptOf, dutchTarget, getCatalogue } from '../trainer/engine';
import type { Era, Lang } from './languages';
import { languageDef } from './languages';
import type { Level } from './levels';

export type { Era } from './languages';

export interface TenseDef {
  /** `${mood}.${tense}` in the engine's identifiers, with `@passive` for a passive entry (Latin). */
  readonly id: string;
  readonly language: Lang;
  readonly mood: string;
  readonly tense: string;
  /** Set where the language conjugates in two voices; the passive is a tense of its own in the picker. */
  readonly voice: 'active' | 'passive' | null;
  /** The name pupils know it by, in the language itself: "passé composé", "Präteritum", "praesens · passief". */
  readonly label: string;
  /** The article the name takes in a Dutch sentence: de imparfait, het Perfekt. */
  readonly article: 'de' | 'het';
  readonly finite: boolean;
  readonly level: Level;
  /** Where the tense sits on the time axis. */
  readonly era: Era;
}

export const ERAS: readonly { readonly id: Era; readonly label: string }[] = [
  { id: 'voorverleden', label: 'nog vroeger' },
  { id: 'verleden', label: 'verleden' },
  { id: 'nu', label: 'nu' },
  { id: 'straks', label: 'straks' },
  { id: 'later', label: 'later' },
];

/** The era of a Dutch tense: a tense without a place of its own in `timeline` goes where its Dutch equivalent is. */
const DUTCH_ERA: Readonly<Record<string, Era>> = {
  'indicative.present': 'nu', 'indicative.past': 'verleden', 'indicative.perfect': 'verleden', 'indicative.pluperfect': 'voorverleden',
  'indicative.future': 'later', 'indicative.future_perfect': 'later', 'conditional.present': 'nu', 'conditional.past': 'verleden',
  'imperative.present': 'nu', 'infinitive.present': 'nu', 'participle.present': 'nu', 'participle.past': 'verleden',
};

function eraOf(language: Lang, mood: string, tense: string, voice: 'active' | 'passive' | null): Era {
  const concept = conceptOf(language, mood, tense) ?? '';
  if (concept === 'NEAR_FUTURE') return 'straks';
  if (/FUTURE/.test(concept) && !/PERFECT/.test(concept)) return 'later';
  const dutch = dutchTarget(language, mood, tense, voice).tense;
  if (dutch) return DUTCH_ERA[`${dutch.tense.mood}.${dutch.tense.tense}`] ?? 'nu';
  return /future|gerundive/.test(tense) ? 'later' : /perfect|past/.test(tense) ? 'verleden' : 'nu';
}

/** "passé composé", "subjonctif présent", "Konjunktiv I Präsens": the mood is named unless the tense name already says it. */
function label(language: Lang, mood: string, moodLabel: string, tenseLabel: string): string {
  const alone = mood === 'indicative'
    || tenseLabel.toLowerCase().includes(moodLabel.toLowerCase().slice(0, 6))
    || (language === 'en' && mood !== 'subjunctive' && mood !== 'conditional')
    || (language === 'de' && mood === 'participle');
  const text = alone ? tenseLabel : `${moodLabel} ${tenseLabel}`;
  return languageDef(language).lowercaseLabels ? text.toLowerCase() : text;
}

const built = new Map<Lang, readonly TenseDef[]>();

/** Every tense of a language the engine knows; the engine's catalogue is the source of truth. */
export function tensesOf(language: Lang): readonly TenseDef[] {
  const known = built.get(language);
  if (known) return known;
  const def = languageDef(language);
  const levels = Object.entries(def.tenseLevels) as [Level, readonly string[]][];
  const placed = new Map<string, Era>(def.timeline?.flatMap(([era, ids]) => ids.map(id => [id, era] as const)));
  const order = def.timeline?.flatMap(([, ids]) => ids) ?? [];
  const eras = ERAS.map(era => era.id);

  const tenses: TenseDef[] = [];
  for (const entry of getCatalogue(language)) {
    for (const voice of entry.voices ?? [null]) {
      const id = `${entry.mood}.${entry.tense}${voice === 'passive' ? '@passive' : ''}`;
      const name = label(language, entry.mood, entry.moodLabel, entry.tenseLabel);
      tenses.push({
        id, language, mood: entry.mood, tense: entry.tense, voice,
        label: name + (voice === 'passive' ? ' · passief' : ''),
        article: def.neuter.test(name) ? 'het' : 'de',
        finite: entry.finite,
        level: levels.find(([, ids]) => ids.includes(id))?.[0] ?? 'extra',
        era: placed.get(id) ?? eraOf(language, entry.mood, entry.tense, voice),
      });
    }
  }
  // Stable: within an era the configured order, else the catalogue's.
  const rank = (tense: TenseDef): number => order.includes(tense.id) ? order.indexOf(tense.id) : 1000 + eras.indexOf(tense.era);
  const sorted = tenses.map((tense, at) => ({ tense, at })).sort((a, b) => rank(a.tense) - rank(b.tense) || a.at - b.at).map(item => item.tense);
  built.set(language, sorted);
  return sorted;
}

export const tenseById = (language: Lang, id: string): TenseDef | undefined => tensesOf(language).find(tense => tense.id === id);

/** A tense by its name inside a Dutch sentence, with its article: "de imparfait", "het Perfekt". */
export const named = (tense: TenseDef): string => `${tense.article} ${tense.label}`;
