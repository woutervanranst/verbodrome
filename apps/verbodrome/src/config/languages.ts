import type { Level } from './levels';

/** The languages a learner can practise. Dutch is the language of the prompts, not one of them. */
export type Lang = 'fr' | 'en' | 'la' | 'es' | 'it' | 'de';

/** In the order of the picker. */
export const LANGS: readonly Lang[] = ['fr', 'en', 'la', 'es', 'it', 'de'];

/** The time axis of the picker, from furthest past to furthest future. */
export type Era = 'voorverleden' | 'verleden' | 'nu' | 'straks' | 'later';

export interface LanguageDef {
  readonly id: Lang;
  /** Dutch name, as a noun: "Frans", used in "Typ het in het Frans…". */
  readonly name: string;
  /** The language's own name. */
  readonly native: string;
  /** Verb used to illustrate each tense in the picker ("je parlais"). It must be in the verb list. */
  readonly exampleVerb: string;
  /** Buttons under the answer field, for letters a Dutch keyboard does not have. */
  readonly accentKeys: readonly string[];
  /** Shown instead of the buttons when there are none. */
  readonly typingHint?: string;
  /** The level a first visit starts from. */
  readonly startLevel: Level;
  /** At which level each tense is introduced. A tense not listed here lands in `extra`. */
  readonly tenseLevels: Readonly<Partial<Record<Level, readonly string[]>>>;
  /**
   * Chronological order of the tenses, earliest first, with their place on the time axis.
   * Without it a tense is placed by its Dutch equivalent, in the order of the engine's catalogue.
   */
  readonly timeline?: readonly (readonly [Era, readonly string[]])[];
  /** The regular verb each class is rebuilt on for the "regelmatig vervoegd" mistake, by infinitive ending or class. */
  readonly models: Readonly<Record<string, string>>;
  /** The two perfect auxiliaries, where a language has a choice. */
  readonly auxiliaries?: readonly [string, string];
  /** Tense names are written without capitals, as French and Latin school books do. */
  readonly lowercaseLabels: boolean;
  /**
   * The tense names that are "het" in a Dutch sentence (het Perfekt, het participe passé), by how the
   * name starts or what it contains; every other name is "de" (de imparfait, de Konjunktiv).
   */
  readonly neuter: RegExp;
}

const fr: LanguageDef = {
  id: 'fr', name: 'Frans', native: 'français', exampleVerb: 'parler',
  accentKeys: ['é', 'è', 'ê', 'ë', 'à', 'â', 'î', 'ï', 'ô', 'û', 'ù', 'ç', 'œ'],
  startLevel: 'g1',
  tenseLevels: {
    lager: ['indicative.present'],
    g1: ['imperative.present', 'indicative.near_future', 'indicative.recent_past', 'indicative.perfect', 'indicative.imperfect'],
    g2: ['indicative.future', 'conditional.present', 'indicative.pluperfect', 'gerund.present', 'participle.present'],
    g3: ['subjunctive.present', 'conditional.past', 'indicative.future_perfect', 'indicative.simple_past'],
  },
  timeline: [
    ['voorverleden', ['indicative.pluperfect', 'indicative.past_anterior', 'subjunctive.pluperfect']],
    ['verleden', [
      'indicative.simple_past', 'indicative.imperfect', 'indicative.perfect', 'indicative.recent_past',
      'subjunctive.imperfect', 'subjunctive.past', 'conditional.past', 'imperative.past',
      'infinitive.past', 'participle.past', 'participle.perfect', 'gerund.past',
    ]],
    ['nu', [
      'indicative.present', 'imperative.present', 'subjunctive.present', 'conditional.present',
      'infinitive.present', 'participle.present', 'gerund.present',
    ]],
    ['straks', ['indicative.near_future']],
    ['later', ['indicative.future_perfect', 'indicative.future']],
  ],
  models: { er: 'parler', ir: 'finir', re: 'rendre' },
  auxiliaries: ['avoir', 'être'],
  lowercaseLabels: true,
  neuter: /^participe/i,
};

const en: LanguageDef = {
  id: 'en', name: 'Engels', native: 'English', exampleVerb: 'walk',
  accentKeys: [], typingHint: 'Engels heeft geen accenten.',
  startLevel: 'g1',
  tenseLevels: {
    g1: ['indicative.present', 'indicative.present_progressive', 'indicative.past', 'indicative.future', 'imperative.present'],
    g2: ['indicative.perfect', 'indicative.past_progressive', 'conditional.present', 'infinitive.present', 'participle.present', 'participle.past'],
    g3: ['indicative.pluperfect', 'indicative.future_perfect', 'indicative.perfect_progressive', 'indicative.future_progressive', 'conditional.past'],
  },
  models: { '': 'walk' },
  lowercaseLabels: true,
  neuter: /participle/i,
};

const la: LanguageDef = {
  id: 'la', name: 'Latijn', native: 'lingua Latina', exampleVerb: 'amare',
  accentKeys: [], typingHint: 'Lengtetekens (ā, ē) hoef je niet te typen.',
  startLevel: 'g1',
  tenseLevels: {
    g1: ['indicative.present', 'indicative.imperfect', 'indicative.perfect', 'indicative.future', 'indicative.pluperfect', 'imperative.present', 'infinitive.present'],
    g2: [
      'indicative.future_perfect', 'indicative.present@passive', 'indicative.imperfect@passive', 'indicative.future@passive',
      'indicative.perfect@passive', 'indicative.pluperfect@passive', 'subjunctive.present', 'subjunctive.imperfect',
      'infinitive.perfect', 'infinitive.present@passive', 'participle.present', 'participle.perfect',
    ],
    g3: [
      'indicative.future_perfect@passive', 'subjunctive.perfect', 'subjunctive.pluperfect', 'subjunctive.present@passive',
      'subjunctive.imperfect@passive', 'subjunctive.perfect@passive', 'subjunctive.pluperfect@passive', 'participle.future',
      'participle.gerundive', 'gerund.present', 'supine.present', 'infinitive.future', 'infinitive.perfect@passive',
      'infinitive.future@passive', 'imperative.future', 'imperative.present@passive', 'imperative.future@passive',
    ],
  },
  // By the engine's classification of the verb, not by its ending: -ere is both the second and the third conjugation.
  models: { first: 'amare', second: 'monere', third: 'tegere', thirdIo: 'capere', fourth: 'audire' },
  lowercaseLabels: true,
  neuter: /^(praesens|imperfectum|perfectum|plusquamperfectum|futurum|participium|gerundium|supinum)/i,
};

const es: LanguageDef = {
  id: 'es', name: 'Spaans', native: 'español', exampleVerb: 'hablar',
  accentKeys: ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ'],
  startLevel: 'g3',
  tenseLevels: {
    g3: [
      'indicative.present', 'indicative.perfect', 'indicative.simple_past', 'indicative.imperfect', 'indicative.future',
      'imperative.present', 'infinitive.present', 'gerund.present', 'participle.past',
    ],
  },
  models: { ar: 'hablar', er: 'comer', ir: 'vivir' },
  lowercaseLabels: true,
  neuter: /^(participio|gerundio)/i,
};

const it: LanguageDef = {
  id: 'it', name: 'Italiaans', native: 'italiano', exampleVerb: 'parlare',
  accentKeys: ['à', 'è', 'é', 'ì', 'ò', 'ù'],
  startLevel: 'g3',
  tenseLevels: {
    g3: [
      'indicative.present', 'indicative.perfect', 'indicative.imperfect', 'indicative.future', 'imperative.present',
      'infinitive.present', 'gerund.present', 'participle.past',
    ],
  },
  models: { are: 'parlare', ere: 'credere', ire: 'dormire' },
  auxiliaries: ['avere', 'essere'],
  lowercaseLabels: true,
  neuter: /^(presente|imperfetto|passato|trapassato|futuro|condizionale|participio|gerundio)/i,
};

const de: LanguageDef = {
  id: 'de', name: 'Duits', native: 'Deutsch', exampleVerb: 'machen',
  accentKeys: ['ä', 'ö', 'ü', 'ß'],
  startLevel: 'g2',
  tenseLevels: {
    g2: ['indicative.present', 'indicative.perfect', 'indicative.past', 'imperative.present', 'infinitive.present', 'participle.past'],
    g3: ['indicative.future', 'indicative.pluperfect', 'conditional.present', 'subjunctive.past'],
  },
  models: { n: 'machen' },
  auxiliaries: ['haben', 'sein'],
  // German nouns keep their capital: Präteritum, Konjunktiv II.
  lowercaseLabels: false,
  neuter: /^(Präsens|Präteritum|Perfekt|Plusquamperfekt|Futur|Partizip)/i,
};

const DEFS: Readonly<Record<Lang, LanguageDef>> = { fr, en, la, es, it, de };

export const languageDef = (language: Lang): LanguageDef => DEFS[language];

export const isLang = (value: unknown): value is Lang => typeof value === 'string' && (LANGS as readonly string[]).includes(value);
