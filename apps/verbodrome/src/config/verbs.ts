import type { Lang } from './languages';
import type { DutchCounterpart, VerbEntry } from './verbs/define';
import { GERMAN } from './verbs/de';
import { ENGLISH } from './verbs/en';
import { SPANISH } from './verbs/es';
import { FRENCH } from './verbs/fr';
import { ITALIAN } from './verbs/it';
import { LATIN } from './verbs/la';

export type { DutchCounterpart, DutchHints, VerbEntry } from './verbs/define';

/**
 * CONFIGURATION: the verbs offered by the trainer, one list per language in `verbs/<language>.ts`.
 *
 * The engine conjugates any verb, so adding one is a single line in its list: the infinitive, its
 * Dutch counterpart and the level at which it is introduced. No conjugation tables live in this app.
 * The Dutch counterparts are a first pass and deserve a review by a teacher.
 */
const LISTS: Readonly<Record<Lang, readonly VerbEntry[]>> = { fr: FRENCH, en: ENGLISH, la: LATIN, es: SPANISH, it: ITALIAN, de: GERMAN };

export interface VerbDef extends VerbEntry {
  readonly language: Lang;
  /** Added by the learner on this device. */
  readonly own?: true;
}

/** A verb the learner added: the infinitive and its Dutch counterpart. */
export interface OwnVerb {
  readonly lemma: string;
  readonly nl: DutchCounterpart;
}

const own = new Map<Lang, readonly VerbDef[]>();
const lists = new Map<Lang, readonly VerbDef[]>();

/** The verbs of a language's list, without the learner's own. */
export function listedVerbs(language: Lang): readonly VerbDef[] {
  let list = lists.get(language);
  if (!list) {
    list = LISTS[language].map(entry => ({ ...entry, language }));
    lists.set(language, list);
  }
  return list;
}

/** The learner's own verbs of a language; the app sets them when it starts and when they change. */
export function setOwnVerbs(language: Lang, verbs: readonly OwnVerb[]): void {
  const listed = new Set(listedVerbs(language).map(verb => verb.lemma));
  own.set(language, verbs.filter(verb => !listed.has(verb.lemma))
    .map(verb => ({ language, lemma: verb.lemma, nl: verb.nl, level: 'extra', own: true })));
}

export const ownVerbs = (language: Lang): readonly VerbDef[] => own.get(language) ?? [];

/** Everything that can be practised in a language: its list, then the learner's own verbs. */
export const verbsOf = (language: Lang): readonly VerbDef[] => [...listedVerbs(language), ...ownVerbs(language)];

export const verbBy = (language: Lang, lemma: string): VerbDef | undefined => verbsOf(language).find(verb => verb.lemma === lemma);
