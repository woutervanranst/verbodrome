import { conceptOf, conjugate, dutchTarget, renderParts } from './engine';
import type { ConjugatedForm, ConjugationPart, GrammaticalNumber, Person } from 'conjugation-engine';
import { languageDef } from '../config/languages';
import type { TenseDef } from '../config/tenses';
import { verbBy } from '../config/verbs';
import type { DutchCounterpart, VerbDef } from '../config/verbs';
import { exampleForm, verbForms } from './forms';

interface Subject {
  readonly person: Person;
  readonly number: GrammaticalNumber;
  /** A Dutch subject slot other than the default of this person: "zij" for a feminine third person. */
  readonly slot?: string;
}

function subjectOf(slot: string): Subject | null {
  if (slot === '-') return null;
  const subject = { person: Number(slot[0]) as Person, number: slot[1] === 's' ? 'singular' as const : 'plural' as const };
  return slot === '3s.f' ? { ...subject, slot: '3sg.zij' } : subject;
}

/** A free-standing word we weave into engine parts ("net", "geboren"). */
function word(text: string): ConjugationPart {
  return {
    role: 'particle', text, lemma: null,
    features: { mood: null, tense: null, person: null, number: null, gender: null, verbForm: null },
    phonology: { onset: 'consonant' }, joinBefore: 'space',
  };
}

function hints(nl: DutchCounterpart): Record<string, unknown> {
  const { infinitive: _infinitive, complement: _complement, tail: _tail, ...rest } = nl;
  return rest;
}

/** Preferred Dutch form for one target, or null when the engine has none. */
function dutch(nl: DutchCounterpart, mood: string, tense: string, subject: Subject | null, impersonal: boolean): ConjugatedForm | null {
  try {
    const forms = conjugate({
      language: 'nl', infinitive: nl.infinitive, ...hints(nl), mood, tense,
      ...(subject ? { person: subject.person, number: subject.number } : {}),
      ...(subject?.slot ? { subject: subject.slot } : {}),
      ...(impersonal && subject?.person === 3 && subject.number === 'singular' ? { pronoun: 'het' } : {}),
    }).forms;
    return forms.find(form => form.preferred) ?? forms[0] ?? null;
  } catch {
    return null;
  }
}

const isFinite = (part: ConjugationPart): boolean => part.features.verbForm === 'finite';

/** Main clause, with optional words placed right after the finite verb (and its reflexive pronoun). */
function mainClause(parts: readonly ConjugationPart[], extra: readonly string[]): string {
  if (!extra.length) return renderParts('nl', parts);
  let at = parts.findIndex(isFinite) + 1;
  while (parts[at]?.role === 'reflexivePronoun') at++;
  return renderParts('nl', [...parts.slice(0, at), ...extra.map(word), ...parts.slice(at)]);
}

/** Subordinate word order: "…dat ik teruggeef", "…dat ik gegeten heb". */
function subordinate(parts: readonly ConjugationPart[], extra: readonly string[]): string {
  const finite = parts.find(isFinite);
  if (!finite) return renderParts('nl', parts);
  const prefix = finite.role === 'lexicalVerb'
    ? parts.filter(part => part.role === 'particle').map(part => part.text).join('')
    : '';
  const before = parts.filter(part => part.role === 'subject' || part.role === 'reflexivePronoun');
  const rest = parts.filter(part => part !== finite && !before.includes(part)
    && !(prefix && part.role === 'particle'));
  const ordered = [...before, ...extra.map(word), ...rest, { ...finite, text: prefix + finite.text }];
  return `…dat ${renderParts('nl', ordered)}`;
}

const text = (form: ConjugatedForm | null): string | null => form ? form.text : null;

/** Past participle and perfect auxiliary of the Dutch verb, read from a third-person perfect. */
function perfectPieces(nl: DutchCounterpart, impersonal: boolean): { participle: string; auxiliary: string } | null {
  const perfect = dutch(nl, 'indicative', 'perfect', { person: 3, number: 'singular' }, impersonal);
  const participle = perfect?.parts.find(part => part.features.verbForm === 'pastParticiple');
  const auxiliary = perfect?.parts.find(part => part.role === 'auxiliary');
  if (!participle || !auxiliary) return null;
  return { participle: participle.text, auxiliary: auxiliary.lemma ?? perfect?.variant.auxiliary ?? 'hebben' };
}

const join = (...words: (string | undefined | null)[]): string => words.filter(Boolean).join(' ');

const cache = new Map<string, string | null>();

/**
 * The Dutch prompt for a form of the practised language. The Dutch tense is the engine's
 * equivalent of the form's tense and every Dutch verb form comes from the engine; this only
 * arranges them where Dutch has no one-to-one form (a near future, a recent past, a
 * continuous tense, a subjunctive, an imperative, a passive, the non-finite forms).
 */
export function dutchPrompt(verb: VerbDef, tense: TenseDef, slot: string): string | null {
  const key = `${verb.language}|${verb.lemma}|${JSON.stringify(verb.nl)}|${tense.id}|${slot}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const value = withTail(compose(verb, tense, slot), verb.nl.tail);
  cache.set(key, value);
  return value;
}

/** Notes that only apply to one grammatical slot (e.g. French 1st-person plural hortative imperative). */
const SLOT_ONLY_NOTE: Readonly<Record<string, string>> = {
  'eq.pair.fr-nl.hortative': '1p',
};

/** What the engine says about how this tense corresponds to the Dutch one, for the learner; null when it says nothing. */
export function tenseNote(tense: TenseDef, slot?: string): string | null {
  return dutchTarget(tense.language, tense.mood, tense.tense, tense.voice).noteEntries
    .filter(entry => !slot || !(entry.key in SLOT_ONLY_NOTE) || SLOT_ONLY_NOTE[entry.key] === slot)
    .map(entry => entry.text)
    .join(' ') || null;
}

const promptable = new Map<string, boolean>();

/** Can this tense be asked at all? Not when Dutch has nothing to prompt it with (a Latin gerundive or supine). */
export function canPrompt(tense: TenseDef): boolean {
  const key = `${tense.language}|${tense.id}`;
  let known = promptable.get(key);
  if (known === undefined) {
    const lemma = languageDef(tense.language).exampleVerb;
    const verb = verbBy(tense.language, lemma);
    const form = exampleForm(tense.language, lemma, tense.id);
    known = !!verb && !!form && dutchPrompt(verb, tense, form.slot) !== null;
    promptable.set(key, known);
  }
  return known;
}

/** "houden van": the fixed word closes the phrase, before any exclamation mark. */
function withTail(prompt: string | null, tail: string | undefined): string | null {
  if (!prompt || !tail) return prompt;
  const bang = prompt.indexOf('!');
  return bang < 0 ? `${prompt} ${tail}` : `${prompt.slice(0, bang)} ${tail}${prompt.slice(bang)}`;
}

/** The passive: Dutch says it with "worden", and with "zijn" in the perfect tenses ("ik word bemind", "ik ben bemind"). */
function passive(nl: DutchCounterpart, tense: TenseDef, subject: Subject | null, who: string | null): string | null {
  const target = dutchTarget(tense.language, tense.mood, tense.tense, 'passive').tense;
  const participle = perfectPieces(nl, false)?.participle;
  if (!target || !participle) return null;
  const id = `${target.tense.mood}.${target.tense.tense}`;
  const worden = { infinitive: 'worden' }, zijn = { infinitive: 'zijn' }, zullen = { infinitive: 'zullen' };
  if (!subject) {
    if (id === 'infinitive.present') return join(nl.complement, participle, 'worden');
    return id === 'participle.past' ? join(nl.complement, participle) : null;
  }
  if (tense.mood === 'imperative') return who ? `word ${join(nl.complement, participle)}! (${who})` : null;
  const complement = [nl.complement, participle].filter((part): part is string => !!part);
  const clause = (auxiliary: ConjugatedForm | null, last?: string): string | null => {
    if (!auxiliary) return null;
    if (tense.mood === 'subjunctive') return subordinate(auxiliary.parts, last ? [...complement, last] : complement);
    return join(auxiliary.text, ...complement, last);
  };
  switch (id) {
    case 'indicative.perfect': return clause(dutch(zijn, 'indicative', 'present', subject, false));
    case 'indicative.pluperfect': return clause(dutch(zijn, 'indicative', 'past', subject, false));
    case 'indicative.future': return clause(dutch(zullen, 'indicative', 'present', subject, false), 'worden');
    case 'indicative.future_perfect': return clause(dutch(zullen, 'indicative', 'present', subject, false), 'zijn');
  }
  return clause(dutch(worden, target.tense.mood, target.tense.tense, subject, false));
}

/**
 * A continuous tense is said with "aan het … zijn", in the Dutch tense of the same time. The engine's
 * equivalence gives the plain Dutch tense, which would make "he was writing" and "he wrote" the same
 * sentence; said this way each continuous tense has a sentence of its own.
 */
const CONTINUOUS: Readonly<Record<string, readonly [mood: string, tense: string]>> = {
  PRESENT_PROGRESSIVE: ['indicative', 'present'],
  PAST_PROGRESSIVE: ['indicative', 'past'],
  FUTURE_PROGRESSIVE: ['indicative', 'future'],
  PRESENT_PERFECT_PROGRESSIVE: ['indicative', 'perfect'],
  PLUPERFECT_PROGRESSIVE: ['indicative', 'pluperfect'],
  FUTURE_PERFECT_PROGRESSIVE: ['indicative', 'future_perfect'],
  COND_PROGRESSIVE: ['conditional', 'present'],
  COND_PERFECT_PROGRESSIVE: ['conditional', 'past'],
};

/** "hij was aan het schrijven", "wij zullen aan het eten zijn", "ik ben me aan het vergissen". */
function progressive(nl: DutchCounterpart, [mood, tense]: readonly [string, string], subject: Subject, impersonal: boolean): string | null {
  const being = dutch({ infinitive: 'zijn' }, mood, tense, subject, impersonal);
  const infinitive = dutch(nl, 'infinitive', 'present', null, false);
  if (!being || !infinitive) return null;
  // A reflexive verb keeps its pronoun with the subject: "ik ben me aan het vergissen".
  const reflexive = dutch(nl, 'indicative', 'present', subject, impersonal)?.parts.find(part => part.role === 'reflexivePronoun')?.text;
  const verb = renderParts('nl', infinitive.parts.filter(part => part.role !== 'reflexivePronoun'));
  return mainClause(being.parts, [reflexive, nl.complement, 'aan het', verb].filter((piece): piece is string => !!piece));
}

function compose(verb: VerbDef, tense: TenseDef, slot: string): string | null {
  const nl = verb.nl;
  const impersonal = verbForms(verb).impersonal;
  const subject = subjectOf(slot);
  const complement = nl.complement ? [nl.complement] : [];
  const infinitive = text(dutch(nl, 'infinitive', 'present', null, false));
  if (!infinitive) return null;
  const concept = conceptOf(tense.language, tense.mood, tense.tense) ?? '';
  // Who a command is said to; a third-person command has no Dutch form.
  const who = slot === '2s' ? 'jij' : slot === '2p' ? 'jullie' : null;
  const hortative = slot === '1p';

  if (tense.voice === 'passive') return passive(nl, tense, subject, who);

  if (subject) {
    switch (concept) {
      case 'NEAR_FUTURE': {
        const going = dutch({ infinitive: 'gaan' }, 'indicative', 'present', subject, impersonal);
        return going ? join(going.text, nl.complement, infinitive) : null;
      }
      case 'RECENT_PAST': {
        const form = dutch(nl, 'indicative', 'perfect', subject, impersonal);
        return form ? mainClause(form.parts, ['net', ...complement]) : null;
      }
      case 'IMP_PRESENT': case 'IMP_FUTURE': case 'IMP_NEGATIVE': {
        const not = concept === 'IMP_NEGATIVE' ? 'niet' : undefined;
        if (hortative) return `laten we ${join(not, nl.complement, infinitive)}!`;
        if (!who) return null;
        const form = dutch(nl, 'imperative', 'present', { person: 2, number: 'singular' }, false);
        return form ? `${join(form.text, nl.complement, not)}! (${who})` : null;
      }
      case 'IMP_PERFECT': {
        const pieces = perfectPieces(nl, impersonal);
        if (!pieces) return null;
        if (hortative) return `laten we ${join(nl.complement, pieces.participle, pieces.auxiliary)}!`;
        if (!who) return null;
        const command = dutch({ infinitive: pieces.auxiliary }, 'imperative', 'present', { person: 2, number: 'singular' }, false);
        return command ? `${join(command.text, nl.complement, pieces.participle)}! (${who})` : null;
      }
    }
    const continuous = CONTINUOUS[concept];
    if (continuous) return progressive(nl, continuous, subject, impersonal);
    const target = dutchTarget(tense.language, tense.mood, tense.tense, null).tense;
    if (!target) return null;
    const form = dutch(nl, target.tense.mood, target.tense.tense, subject, impersonal);
    if (!form) return null;
    // A subjunctive is shown as a Dutch "dat" clause, unless Dutch answers it with its conditional ("ik zou maken").
    return concept.startsWith('SUBJ') && target.tense.mood === 'indicative'
      ? subordinate(form.parts, complement)
      : mainClause(form.parts, complement);
  }

  switch (concept) {
    case 'INF_PRESENT': return join(nl.complement, infinitive);
    case 'PART_PRESENT': return join(nl.complement, text(dutch(nl, 'participle', 'present', null, false))) || null;
    case 'GERUND': {
      const participle = text(dutch(nl, 'participle', 'present', null, false));
      return participle ? join('al', nl.complement, participle) : null;
    }
  }
  const pieces = perfectPieces(nl, impersonal);
  if (!pieces) return null;
  switch (concept) {
    case 'PART_PAST': return join(nl.complement, pieces.participle);
    case 'INF_PERFECT': return join(nl.complement, pieces.participle, pieces.auxiliary);
    case 'PART_PERFECT': {
      const having = text(dutch({ infinitive: pieces.auxiliary }, 'participle', 'present', null, false));
      return having ? join(nl.complement, pieces.participle, having) : null;
    }
    case 'GERUND_PERFECT': return join('na', nl.complement, pieces.participle, 'te', pieces.auxiliary);
  }
  return null;
}
