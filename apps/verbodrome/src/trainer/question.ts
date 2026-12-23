import type { Lang } from '../config/languages';
import { named, tenseById } from '../config/tenses';
import type { TenseDef } from '../config/tenses';
import { APP } from '../config/app';
import type { VerbDef } from '../config/verbs';
import { verbBy } from '../config/verbs';
import { getSubjects, renderParts } from './engine';
import { mistakes } from './distractors';
import type { Mistake } from './distractors';
import { mistakeName, PERSON, TENSE } from './kinds';
import { formAt, verbForms } from './forms';
import type { Form, VerbForms } from './forms';
import { dutchPrompt, tenseNote } from './prompt';
import { mark } from './rich';
import type { Marked } from './rich';
import { soundsAlike } from './sound';

export interface Selection {
  /** The language that is practised; verbs and tenses are its ids. */
  readonly language: Lang;
  /** Infinitives. */
  readonly verbs: readonly string[];
  /** Tense ids (`mood.tense`). */
  readonly tenses: readonly string[];
}

export interface Option {
  readonly text: string;
  readonly correct: boolean;
  /** What this answer is: "imparfait · vous", or the kind of mistake. Empty for the correct one. */
  readonly label: string;
  /** Dutch meaning when the option is a real form of the verb. */
  readonly nl: string | null;
  /** The subject whose form this is ("ellos", or "3e persoon meervoud" in Latin), when it is the form of another person than the asked one; null otherwise. */
  readonly person: string | null;
  /**
   * Stable kind of the mistake, for the answer log: `person` (another person's form),
   * `tense:<tense id>` (another tense), or the id of a made-up mistake (see kinds.ts). Empty for the correct one.
   */
  readonly kind: string;
}

/** A wrong answer the learner gave before; it is offered again so the same slip can show up. */
export interface Earlier {
  readonly text: string;
  readonly kind: string;
}

export const WRONG_TENSE = 'verkeerde tijd';
export const WRONG_PERSON = 'verkeerde persoon';

/**
 * The category a mistake is counted under, with the same name in the feedback
 * and in the report. Every mix-up of two tenses is one category.
 */
export function categoryOf(kind: string): string {
  if (kind === PERSON) return WRONG_PERSON;
  return kind.startsWith(TENSE) ? WRONG_TENSE : mistakeName(kind);
}

/** The mistake in detail, naming the tense it was confused with: "verward met imparfait", "verkeerde persoon". */
export function kindLabel(language: Lang, kind: string): string {
  if (kind === PERSON) return WRONG_PERSON;
  if (kind.startsWith(TENSE)) return `verward met ${tenseById(language, kind.slice(TENSE.length))?.label ?? 'een andere tijd'}`;
  return mistakeName(kind);
}

export interface Question {
  readonly verb: VerbDef;
  readonly tense: TenseDef;
  readonly slot: string;
  readonly correct: string;
  /** Dutch prompt. */
  readonly prompt: string;
  /** True when the prompt alone does not identify the tense within the selection. */
  readonly showTense: boolean;
  /** True when another selected verb produces the exact same Dutch prompt (e.g. ser/estar, drive/ride, müssen/sollen). */
  readonly showVerb: boolean;
  /** What the engine says about how this tense corresponds to the Dutch one; shown in the feedback. */
  readonly note: string | null;
  /**
   * The other selected tenses of this verb that give the same Dutch prompt: why the tense is shown
   * with the question. With what the engine notes about each, for the feedback.
   */
  readonly twins: readonly Twin[];
  /** Infinitives of other selected verbs that share the same Dutch prompt. */
  readonly verbTwins: readonly string[];
  readonly options: readonly Option[];
}

export type Random = () => number;

const pickOne = <T>(items: readonly T[], random: Random): T => items[Math.floor(random() * items.length)]!;

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const PERSON_NAMES: Readonly<Record<string, string>> = {
  '1s': '1e persoon enkelvoud', '2s': '2e persoon enkelvoud', '3s': '3e persoon enkelvoud',
  '1p': '1e persoon meervoud', '2p': '2e persoon meervoud', '3p': '3e persoon meervoud',
};

/** Who a slot is, for a form that does not say it itself: the pronoun ("tu" for an imperative), or the person where the language has none (Latin). */
export function personOf(language: Lang, slot: string): string | null {
  if (slot === '-') return null;
  const person = Number(slot[0]), number = slot[1] === 's' ? 'singular' : 'plural';
  const subjects = getSubjects(language).filter(subject => subject.default && subject.person === person && subject.number === number);
  const subject = subjects.find(candidate => /\.f$/.test(candidate.id) === slot.endsWith('.f')) ?? subjects[0];
  return subject?.pronoun ?? PERSON_NAMES[slot.slice(0, 2)] ?? null;
}

/** A person inside a sentence: the pronoun as a form, or the Dutch name with its article ("de 2e persoon enkelvoud"). */
export const personInText = (person: string): Marked =>
  Object.values(PERSON_NAMES).includes(person) ? `de ${person}` : mark(person);

/** "imparfait · vous", "impératif présent · tu", "participe passé", "imperfectum · 3e persoon meervoud". */
export function describe(form: Form): string {
  const who = form.subject ?? personOf(form.tense.language, form.slot);
  return who ? `${form.tense.label} · ${who}` : form.tense.label;
}

/** A form can be asked when its tense is selected and not excluded for the verb, and it has a Dutch prompt. */
export const canAsk = (verb: VerbDef, tenses: ReadonlySet<string>, form: Form): boolean => tenses.has(form.tense.id)
  && !verb.exclude?.includes(form.tense.id)
  && dutchPrompt(verb, form.tense, form.slot) !== null;

/** Forms of one verb that can be asked. */
export function askable(verb: VerbDef, tenses: ReadonlySet<string>): Form[] {
  let forms: VerbForms;
  try { forms = verbForms(verb); } catch { return []; }
  return forms.all.filter(form => canAsk(verb, tenses, form));
}

/**
 * Does another selected tense of this verb produce the same Dutch prompt?
 * ("ik was" is both imparfait and passé simple.)
 */
export function isAmbiguous(verb: VerbDef, target: Form, candidates: readonly Form[]): boolean {
  return twinsOf(verb, target, candidates).length > 0;
}

/** A form of another tense that is prompted with the same Dutch sentence: "he was writing" next to "he wrote", both "hij schreef". */
export interface Twin {
  /** The name of the other tense. */
  readonly label: string;
  /** That name with its article, for inside a sentence: "het passato remoto". */
  readonly named: string;
  /** Its form for the asked person. */
  readonly text: string;
  /** What the engine notes about that tense and its Dutch counterpart, if anything. */
  readonly note: string | null;
}

/** The forms of other selected tenses that share the target's Dutch prompt, one per tense. */
export function twinsOf(verb: VerbDef, target: Form, candidates: readonly Form[]): Twin[] {
  const prompt = dutchPrompt(verb, target.tense, target.slot);
  const seen = new Set<string>();
  return candidates
    .filter(other => other.tense.id !== target.tense.id && other.text !== target.text
      && dutchPrompt(verb, other.tense, other.slot) === prompt
      && !seen.has(other.tense.id) && !!seen.add(other.tense.id))
    .map(other => ({ label: other.tense.label, named: named(other.tense), text: other.text, note: tenseNote(other.tense, other.slot) }));
}

/** Other selected verbs whose askable forms produce the exact same Dutch prompt (e.g. ser/estar, drive/ride, müssen/sollen). */
export function verbTwinsOf(verb: VerbDef, prompt: string, selection: Selection, tenses: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const lemma of selection.verbs) {
    if (lemma === verb.lemma) continue;
    const other = verbBy(selection.language, lemma);
    if (!other || other.nl.infinitive !== verb.nl.infinitive) continue;
    if (askable(other, tenses).some(form => dutchPrompt(other, form.tense, form.slot) === prompt)) {
      out.push(other.lemma);
    }
  }
  return out;
}

const PERSONAL = new Set(['subject', 'reflexivePronoun']);

/**
 * A form of another person, said with the asked person's pronouns: "nous partons" → "je partons".
 * The subject would otherwise give the answer away; the verb after it is the real trap.
 * Null when the form has no subject to replace or the result cannot be built.
 */
export function inPerson(forms: VerbForms, source: Form, slot: string): string | null {
  if (source.slot === slot) return source.text;
  if (source.subject === null) return null;
  const own = formAt(forms, source.tense.id, slot)?.form.parts.filter(part => PERSONAL.has(part.role));
  if (!own) return null;
  let used = 0;
  const parts = source.form.parts.map(part => PERSONAL.has(part.role) ? own[used++] : part);
  if (used !== own.length || parts.some(part => part === undefined)) return null;
  return renderParts(forms.language, parts as Form['form']['parts']);
}

export const DEFAULT_OPTION_COUNT = 10;

/**
 * Build the next question from the current selection, or null when the
 * selection yields nothing to ask.
 */
export function makeQuestion(
  selection: Selection,
  previous: Question | null = null,
  random: Random = Math.random,
  optionCount = DEFAULT_OPTION_COUNT,
): Question | null {
  const tenses = new Set(selection.tenses);
  const verbs = shuffle(selection.verbs.map(lemma => verbBy(selection.language, lemma)).filter((verb): verb is VerbDef => verb !== undefined), random);

  for (let attempt = 0; attempt < 2; attempt++) {
    for (const verb of verbs) {
      const candidates = askable(verb, tenses);
      if (!candidates.length) continue;
      const tenseId = pickOne([...new Set(candidates.map(form => form.tense.id))], random);
      const target = pickOne(candidates.filter(form => form.tense.id === tenseId), random);
      const repeat = previous && previous.verb.lemma === verb.lemma && previous.tense.id === tenseId && previous.slot === target.slot;
      // First pass avoids repeating the previous question; a one-question selection may repeat.
      if (repeat && attempt === 0) continue;
      return build(verb, target, candidates, selection, tenses, random, optionCount);
    }
  }
  return null;
}

/** The question for one specific form, or null when it cannot be asked within the selection. */
export function questionFor(
  selection: Selection, item: { readonly verb: string; readonly tense: string; readonly slot: string },
  random: Random = Math.random, optionCount = DEFAULT_OPTION_COUNT, earlier: Earlier | null = null,
): Question | null {
  const verb = verbBy(selection.language, item.verb);
  if (!verb || !selection.verbs.includes(item.verb)) return null;
  const tenses = new Set(selection.tenses);
  const candidates = askable(verb, tenses);
  const target = candidates.find(form => form.tense.id === item.tense && form.slot === item.slot);
  return target ? build(verb, target, candidates, selection, tenses, random, optionCount, earlier) : null;
}

const LEVEL_RANK: readonly string[] = ['lager', 'g1', 'g2', 'g3', 'extra'];

/** A wrong answer before it is labelled: its text, and what it is when it is not a real form. */
interface Candidate {
  readonly text: string;
  readonly label: string;
  readonly kind?: string;
  /** The subject of the other person whose form this is, said with the asked subject. */
  readonly person?: string;
  /** The kind of a made-up mistake; it only counts when the text is no real form of the verb after all. */
  readonly made?: string;
}

const asMade = (mistake: Mistake): Candidate => ({ text: mistake.text, label: mistakeName(mistake.kind), made: mistake.kind });

const asCandidate = (form: Form): Candidate => ({ text: form.text, label: describe(form) });

/** Every real form of the verb by its text. "je finis" is both présent and passé simple: it is named after the tense the learner knows best. */
function realForms(forms: VerbForms, selected: ReadonlySet<string>): Map<string, Form> {
  const familiarity = (form: Form): number => (selected.has(form.tense.id) ? 0 : 10) + LEVEL_RANK.indexOf(form.tense.level);
  const real = new Map<string, Form>();
  for (const form of [...forms.all].sort((x, y) => familiarity(x) - familiarity(y))) {
    if (!real.has(form.text)) real.set(form.text, form);
  }
  return real;
}

/** Forms of other persons, said with the asked subject when it has one: only the verb may differ ("je partons"). */
function recast(forms: VerbForms, target: Form, pool: readonly Form[]): Candidate[] {
  if (target.subject === null) return pool.map(asCandidate);
  return pool.flatMap(form => {
    if (form.subject === null || form.slot === target.slot) return [asCandidate(form)];
    const text = inPerson(forms, form, target.slot);
    const tense = form.tense.id === target.tense.id ? '' : `${form.tense.label} · `;
    return text ? [{ text, label: `${tense}vorm van ${form.subject}`, kind: PERSON, person: form.subject }] : [];
  });
}

/** A wrong answer as an option: a real form is named after its tense and person, anything else after its mistake. */
function toOption(verb: VerbDef, target: Form, real: ReadonlyMap<string, Form>, candidate: Candidate): Option {
  const match = real.get(candidate.text);
  return {
    text: candidate.text,
    correct: false,
    label: match ? describe(match) : candidate.label,
    nl: match ? dutchPrompt(verb, match.tense, match.slot) : null,
    person: candidate.person ?? (match && match.slot !== target.slot ? (match.subject ?? personOf(verb.language, match.slot)) || null : null),
    kind: candidate.kind ?? (!match ? candidate.made ?? candidate.label : match.tense.id === target.tense.id ? PERSON : `${TENSE}${match.tense.id}`),
  };
}

/**
 * Every wrong answer a question about `target` can be met with, labelled as its card would be:
 * all real forms of the verb (other persons with their own subject included), other persons said
 * with the asked subject, and the made-up mistakes. Used to recognise a typed answer.
 */
export function wrongAnswers(verb: VerbDef, target: Form, selected: ReadonlySet<string>): Option[] {
  const forms = verbForms(verb);
  const real = realForms(forms, selected);
  const others = forms.all.filter(form => form !== target);
  const seen = new Set(target.accepted);
  const out: Option[] = [];
  for (const candidate of [...others.map(asCandidate), ...recast(forms, target, others), ...mistakes(forms, target).map(asMade)]) {
    if (seen.has(candidate.text)) continue;
    seen.add(candidate.text);
    out.push(toOption(verb, target, real, candidate));
  }
  return out;
}

function build(
  verb: VerbDef, target: Form, candidates: readonly Form[],
  selection: Selection, selected: ReadonlySet<string>, random: Random, optionCount: number, earlier: Earlier | null = null,
): Question {
  const forms = verbForms(verb);
  const prompt = dutchPrompt(verb, target.tense, target.slot)!;
  const twins = twinsOf(verb, target, candidates);
  const showTense = twins.length > 0;
  const verbTwins = verbTwinsOf(verb, prompt, selection, selected);
  const showVerb = verbTwins.length > 0;
  const real = realForms(forms, selected);
  const finite = target.slot !== '-';

  const sameSlot = forms.all.filter(form => form.tense.id !== target.tense.id
    && (finite ? form.slot === target.slot : form.slot === '-'));
  const otherTenses = sameSlot.filter(form => selected.has(form.tense.id)).map(asCandidate);
  const imperative = target.tense.mood === 'imperative';
  const otherPersons = recast(forms, target, (forms.byTense.get(target.tense.id) ?? []).filter(form => form.slot !== target.slot));
  const top = Math.max(...[...selected].map(id => LEVEL_RANK.indexOf(tenseById(verb.language, id)?.level ?? 'extra')));
  // A made-up card can be a real form of a tense above the pupil's level (noi mangiammo next to noi mangiamo): not those.
  const withinLevel = (candidate: Candidate): boolean => {
    const match = real.get(candidate.text);
    return !match || selected.has(match.tense.id) || LEVEL_RANK.indexOf(match.tense.level) <= top;
  };
  const errors = mistakes(forms, target).map(asMade).filter(withinLevel);

  const seen = new Set<string>(target.accepted);
  const picked: Candidate[] = [];
  /** Adds up to `count` cards from the pool, in random order, and says how many it added. */
  const take = (pool: readonly Candidate[], count: number): number => {
    let taken = 0;
    for (const candidate of shuffle(pool, random)) {
      if (picked.length >= optionCount - 1 || taken >= count) break;
      if (seen.has(candidate.text)) continue;
      seen.add(candidate.text);
      // A real form that means the same in Dutch would be a second right answer,
      // unless the tense is shown and tells them apart.
      const match = real.get(candidate.text);
      if (match && !showTense && dutchPrompt(verb, match.tense, match.slot) === prompt) continue;
      picked.push(candidate);
      taken++;
    }
    return taken;
  };

  if (earlier) take([{ text: earlier.text, label: kindLabel(verb.language, earlier.kind), kind: earlier.kind }], 1);
  // Cards that sound like the right answer, so that hearing it is not enough: real forms of what is practised first,
  // then made-up spellings, then other tenses up to the highest school level of the selection.
  const alike = (candidate: Candidate): boolean => soundsAlike(verb.language, candidate.text, target) !== null;
  const tiers = [
    recast(forms, target, forms.all.filter(form => form !== target && selected.has(form.tense.id))),
    errors,
    recast(forms, target, forms.all.filter(form => !selected.has(form.tense.id) && LEVEL_RANK.indexOf(form.tense.level) <= top)),
  ];
  let left = Math.floor(APP.alikeShare * (optionCount - 1));
  for (const tier of tiers) left -= take(tier.filter(alike), left);
  // A balanced first draw from what the learner is practising, then the rest of it.
  if (imperative) { take(errors, 5); take(otherPersons, 2); take(otherTenses, 2); }
  else { take(otherTenses, 4); take(otherPersons, 3); take(errors, 2); }
  take(errors, 99); take(otherTenses, 99); take(otherPersons, 99);
  // Still short: tenses outside the selection, nearest school level first.
  for (const level of LEVEL_RANK) take(sameSlot.filter(form => form.tense.level === level).map(asCandidate), 99);
  for (const level of LEVEL_RANK) take(recast(forms, target, forms.all.filter(form => form.tense.level === level)), 99);

  const options: Option[] = picked.map(candidate => toOption(verb, target, real, candidate));
  options.push({ text: target.text, correct: true, label: '', nl: prompt, person: null, kind: '' });

  return {
    verb, tense: target.tense, slot: target.slot, correct: target.text, prompt, showTense, showVerb,
    note: tenseNote(target.tense, target.slot), twins, verbTwins,
    options: shuffle(options, random),
  };
}
