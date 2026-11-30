import { LEVELS } from '../config/levels';
import { languageDef } from '../config/languages';
import type { Lang } from '../config/languages';
import { tensesOf } from '../config/tenses';
import { verbBy } from '../config/verbs';
import type { DutchCounterpart, OwnVerb, VerbDef } from '../config/verbs';
import { conjugate } from './engine';
import { formAt, verbForms } from './forms';
import { canPrompt, dutchPrompt } from './prompt';

/**
 * A verb the learner adds: the infinitive in the practised language and what it means in Dutch.
 * Both are conjugated by the engine before the verb is accepted, and the learner sees a few
 * forms first, because a verb the engine does not know is conjugated as a regular one.
 */

/** One of two Dutch verbs that are written alike: "voorkomen" is "ik kom voor" or "ik voorkom". */
export interface Reading {
  readonly label: string;
  /** "ik kom voor": the sentence that tells the readings apart. */
  readonly sample: string;
  readonly nl: DutchCounterpart;
}

export type OwnCheck =
  | {
    readonly status: 'ok';
    readonly verb: OwnVerb;
    /** In the engine's word list (an irregular verb), or conjugated by the regular rule. */
    readonly source: 'lexicon' | 'regular';
    /** A few forms with their Dutch sentence. */
    readonly preview: readonly (readonly [form: string, dutch: string])[];
  }
  | { readonly status: 'choose'; readonly readings: readonly Reading[] }
  | { readonly status: 'refused'; readonly message: string };

const INFINITIVE: Readonly<Record<Lang, string>> = {
  fr: 'op -er, -ir of -re', en: 'één woord, zoals dance', la: 'op -are, -ere of -ire', es: 'op -ar, -er of -ir', it: 'op -are, -ere of -ire', de: 'op -en of -n',
};

const tidy = (text: string): string => text.normalize('NFC').toLowerCase().replace(/[’‘ʼ`´]/g, "'").replace(/\s+/g, ' ').trim();

/** The infinitive as the engine wants it: "To Dance " is `dance`. */
export function lemmaOf(language: Lang, typed: string): string {
  const lemma = tidy(typed);
  return language === 'en' ? lemma.replace(/^to /, '') : lemma;
}

function dutchVerb(infinitive: string): { readonly known: boolean } | null {
  try { return { known: conjugate({ language: 'nl', infinitive, mood: 'infinitive', tense: 'present' }).analysis.classificationSource === 'lexicon' }; }
  catch { return null; }
}

/**
 * The Dutch counterpart from what a learner types: one verb, optionally with fixed words around it.
 * "houden van" is houden with the tail "van", "geboren worden" is worden after "geboren", and
 * "zich vergissen" is reflexive. Null when no word of it is a Dutch verb.
 */
export function parseDutch(typed: string): DutchCounterpart | null {
  const words = tidy(typed).split(' ').filter(Boolean);
  const reflexive = words.includes('zich');
  const rest = words.filter(word => word !== 'zich');
  const verbs = rest.map((word, at) => ({ at, verb: dutchVerb(word) })).filter(item => item.verb !== null);
  // A verb the engine lists wins from a word it would merely conjugate as regular ("geboren").
  const pick = verbs.findLast(item => item.verb!.known) ?? verbs[0];
  if (!pick) return null;
  const complement = rest.slice(0, pick.at).join(' ');
  const tail = rest.slice(pick.at + 1).join(' ');
  return {
    infinitive: rest[pick.at]!,
    ...(complement ? { complement } : {}),
    ...(tail ? { tail } : {}),
    ...(reflexive ? { reflexive: true } : {}),
  };
}

/** The two readings of a Dutch verb that is separable in one sense and not in another, or none. */
function readingsOf(nl: DutchCounterpart): Reading[] {
  try {
    const result = conjugate({ language: 'nl', infinitive: nl.infinitive, mood: 'indicative', tense: 'present', subject: '1sg' });
    if (!result.analysis.alternatives?.length) return [];
    const prefix = result.forms.flatMap(form => form.parts).find(part => part.role === 'particle')?.text;
    if (!prefix) return [];
    return result.forms.flatMap((form): Reading[] => {
      if (form.variant.pattern === 'separable') return [{ label: 'scheidbaar', sample: form.text, nl: { ...nl, separablePrefix: prefix } }];
      if (form.variant.pattern === 'inseparable') return [{ label: 'onscheidbaar', sample: form.text, nl: { ...nl, inseparablePrefix: prefix } }];
      return [];
    });
  } catch {
    return [];
  }
}

/** The past tenses a preview can show next to the present, in order of preference when two are taught at the same level. */
const PAST = ['indicative.perfect', 'indicative.past', 'indicative.imperfect', 'indicative.simple_past'];

/** How the verb comes out: the present for "ik" and "wij", and the past tense a school teaches first. */
function previewOf(verb: VerbDef): (readonly [string, string])[] {
  const order = LEVELS.map(level => level.id);
  const tenses = tensesOf(verb.language).filter(canPrompt);
  const present = tenses.find(tense => tense.id === 'indicative.present');
  const past = PAST.map(id => tenses.find(tense => tense.id === id)).filter(tense => tense !== undefined)
    .map((tense, at) => ({ tense, at }))
    .sort((a, b) => order.indexOf(a.tense.level) - order.indexOf(b.tense.level) || a.at - b.at)[0]?.tense;
  const forms = verbForms(verb);
  const rows: (readonly [string, string])[] = [];
  for (const [tense, slot] of [[present, '1s'], [present, '1p'], [past, '1s']] as const) {
    const form = tense && formAt(forms, tense.id, slot);
    const prompt = form && dutchPrompt(verb, tense, slot);
    if (form && prompt) rows.push([form.text, prompt]);
  }
  return rows;
}

/**
 * Check a verb before it is added. `dutch` is what the learner typed as its translation, or the
 * reading they picked when the check came back with `choose`.
 */
export function checkOwnVerb(language: Lang, typed: string, dutch: string | DutchCounterpart): OwnCheck {
  const { name } = languageDef(language);
  const lemma = lemmaOf(language, typed);
  const refuse = (message: string): OwnCheck => ({ status: 'refused', message });
  if (!lemma) return refuse('Typ een werkwoord.');
  if (verbBy(language, lemma)) return refuse(`„${lemma}” staat al in de lijst.`);

  let source: 'lexicon' | 'regular';
  try {
    source = verbForms({ language, lemma }).analysis.classificationSource === 'lexicon' ? 'lexicon' : 'regular';
  } catch {
    return refuse(`„${lemma}” herken ik niet als een werkwoord in het ${name}. Typ de onbepaalde wijs: ${INFINITIVE[language]}.`);
  }

  const nl = typeof dutch === 'string' ? parseDutch(dutch) : dutch;
  if (!nl) return refuse('Die vertaling herken ik niet als een Nederlands werkwoord. Typ de onbepaalde wijs, zoals „dansen” of „houden van”.');
  if (typeof dutch === 'string' && !nl.separablePrefix && !nl.inseparablePrefix) {
    const readings = readingsOf(nl);
    if (readings.length > 1) return { status: 'choose', readings };
  }

  const verb: VerbDef = { language, lemma, nl, level: 'extra', own: true };
  const preview = previewOf(verb);
  if (!preview.length) return refuse(`Met „${nl.infinitive}” kan ik geen Nederlandse zin maken. Probeer een andere vertaling.`);
  return { status: 'ok', verb: { lemma, nl }, source, preview };
}
