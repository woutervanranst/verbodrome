import { conjugate, renderParts } from './engine';
import type { ConjugatedForm, ConjugationResult, ResolvedTarget } from 'conjugation-engine';
import type { Lang } from '../config/languages';
import { tensesOf } from '../config/tenses';
import type { TenseDef } from '../config/tenses';

/** Languages where the subject pronoun is normally left out in speech and writing. */
export const PRO_DROP: ReadonlySet<Lang> = new Set(['es', 'it']);

/** Render a form without its subject pronoun, for pro-drop languages; null when the form has no subject. */
export function withoutSubject(language: Lang, form: ConjugatedForm): string | null {
  if (!PRO_DROP.has(language) || !form.parts.some(part => part.role === 'subject')) return null;
  return renderParts(language, form.parts.filter(part => part.role !== 'subject'));
}

/** One askable form: the preferred phrase for a tense and grammatical slot. */
export interface Form {
  readonly tense: TenseDef;
  /**
   * `1s`…`3p` for finite forms, `-` for non-finite ones. A second default subject of a person
   * has a qualifier: `3s.f` is Italian "lei" next to "lui".
   */
  readonly slot: string;
  /** Text as shown on a card, e.g. "j'ai été", "sois !", "wir fuhren". */
  readonly text: string;
  /**
   * Every accepted spelling/variant for this slot, in card form, plus the feminine forms where the
   * Dutch prompt leaves gender open (every finite slot but 3s). Never used as a wrong answer.
   */
  readonly accepted: readonly string[];
  /** Subject pronoun as rendered ("je", "ils"), or null for subjectless forms. */
  readonly subject: string | null;
  readonly form: ConjugatedForm;
}

export interface VerbForms {
  readonly language: Lang;
  readonly infinitive: string;
  readonly analysis: ConjugationResult['analysis'];
  /** True when the engine restricts the verb to an impersonal subject (falloir, pleuvoir). */
  readonly impersonal: boolean;
  readonly all: readonly Form[];
  readonly byTense: ReadonlyMap<string, readonly Form[]>;
}

export const SLOT_ORDER = ['1s', '2s', '3s', '3s.f', '1p', '2p', '3p', '-'] as const;

/** The tense a form belongs to, as its `TenseDef.id`: the passive voice is a tense of its own. */
export const tenseKey = (target: ResolvedTarget): string =>
  `${target.mood}.${target.tense}${target.voice === 'passive' ? '@passive' : ''}`;

/** The feminine subject of a slot of its own (Italian "lei"), as opposed to the feminine form of a shared slot. */
const ownFeminineSlot = (target: ResolvedTarget): boolean => /\.f$/.test(target.subject ?? '');

export function slotOf(form: ConjugatedForm): string {
  const { person, number } = form.target;
  if (person === null || number === null) return '-';
  return `${person}${number === 'singular' ? 's' : 'p'}${ownFeminineSlot(form.target) ? '.f' : ''}`;
}

/** Card text: French imperatives carry their exclamation mark so they read as commands. */
export function display(language: Lang, form: ConjugatedForm): string {
  return language === 'fr' && form.target.mood === 'imperative' ? `${form.text} !` : form.text;
}

/** Agreeing participles: keep the dictionary form (masculine singular, nominative) only. */
function isBaseAgreement(form: ConjugatedForm): boolean {
  if (form.target.person !== null) return true;
  const agreement = form.target.agreement;
  return agreement === null
    || (agreement.gender === 'masculine' && agreement.number === 'singular' && (agreement.case ?? 'nominative') === 'nominative');
}

/**
 * Slots whose Dutch prompt leaves the subject's gender open (ik, jij, wij, jullie, and zij in the plural).
 * The third person singular is prompted as "hij" (or "zij" for a slot of its own), so only that form is right.
 */
const OPEN_GENDER: ReadonlySet<string> = new Set(['1s', '2s', '1p', '2p', '3p']);

const cache = new Map<string, VerbForms>();

/**
 * All forms of a verb, straight from conjugation-engine (one wildcard query).
 * Subjects are masculine on cards, as in a classic conjugation table; the other genders
 * are accepted where the prompt leaves gender open ("je suis allée", "noi siamo andate").
 */
export function verbForms(verb: { readonly language: Lang; readonly lemma: string }): VerbForms {
  const { language, lemma } = verb;
  const cached = cache.get(`${language}|${lemma}`);
  if (cached) return cached;

  // Without a gender the engine returns every subject gender, each form tagged with `target.gender`.
  const result = conjugate({ language, infinitive: lemma });
  const grouped = new Map<string, ConjugatedForm[]>();
  const twins = new Map<string, ConjugatedForm[]>();
  for (const form of result.forms) {
    if (!isBaseAgreement(form)) continue;
    const key = `${tenseKey(form.target)}|${slotOf(form)}`;
    const gender = form.target.gender;
    const into = (gender === 'feminine' && !ownFeminineSlot(form.target)) || gender === 'neuter' ? twins : grouped;
    const list = into.get(key);
    if (list) list.push(form); else into.set(key, [form]);
  }

  const all: Form[] = [];
  const byTense = new Map<string, Form[]>();
  for (const tense of tensesOf(language)) {
    const forms: Form[] = [];
    for (const slot of SLOT_ORDER) {
      const variants = grouped.get(`${tense.id}|${slot}`);
      if (!variants?.length) continue;
      const preferred = variants.find(variant => variant.preferred) ?? variants[0]!;
      const others = OPEN_GENDER.has(slot) ? twins.get(`${tense.id}|${slot}`) ?? [] : [];
      const accepted = new Set<string>();
      for (const form of [...variants, ...others]) {
        accepted.add(display(language, form));
        const bare = withoutSubject(language, form);
        if (bare) accepted.add(bare);
      }
      forms.push({
        tense, slot,
        text: display(language, preferred),
        accepted: [...accepted],
        subject: preferred.parts.find(part => part.role === 'subject')?.text ?? null,
        form: preferred,
      });
    }
    if (forms.length) byTense.set(tense.id, forms);
    all.push(...forms);
  }

  const value: VerbForms = {
    language,
    infinitive: lemma,
    analysis: result.analysis,
    impersonal: result.unavailableTargets.some(target => target.reason === 'impersonal'),
    all, byTense,
  };
  cache.set(`${language}|${lemma}`, value);
  return value;
}

/** One representative form of a tense, for illustration: "je parlais", "parle !", "parlant". */
export function exampleForm(language: Lang, lemma: string, tenseId: string): Form | null {
  const forms = verbForms({ language, lemma }).byTense.get(tenseId) ?? [];
  return forms.find(form => form.slot === '1s') ?? forms.find(form => form.slot === '2s') ?? forms[0] ?? null;
}

export const exampleOf = (language: Lang, lemma: string, tenseId: string): string | null =>
  exampleForm(language, lemma, tenseId)?.text ?? null;

export function formAt(forms: VerbForms, tenseId: string, slot: string): Form | undefined {
  return forms.byTense.get(tenseId)?.find(form => form.slot === slot);
}
