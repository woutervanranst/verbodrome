import { conjugate, renderParts } from './engine';
import type { ConjugationPart } from 'conjugation-engine';
import { languageDef } from '../config/languages';
import type { Lang } from '../config/languages';
import { formAt, verbForms } from './forms';
import type { MistakeKind } from './kinds';
import type { Form, VerbForms } from './forms';
import { respell, soundsAlike } from './sound';

/** A deliberately wrong answer and the kind of mistake it represents. */
export interface Mistake {
  readonly text: string;
  readonly kind: MistakeKind;
}

const FUTURE_ENDINGS = ['ai', 'as', 'a', 'ons', 'ez', 'ont'];
const IMPERFECT_ENDINGS = ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'];
const SLOT_INDEX: Readonly<Record<string, number>> = { '1s': 0, '2s': 1, '3s': 2, '1p': 3, '2p': 4, '3p': 5 };

/** Typical ending slips, tried in order on the conjugated verb itself. */
const ENDING_SLIPS: readonly (readonly [RegExp, string])[] = [
  [/x$/, 's'], [/ent$/, 'ont'], [/ont$/, 'ent'], [/ons$/, 'ont'], [/ez$/, 'é'], [/ais$/, 'ait'],
  [/ait$/, 'ais'], [/er$/, 'é'], [/s$/, 't'], [/t$/, 's'], [/ai$/, 'é'], [/e$/, 'es'],
  [/é$/, 'er'], [/i$/, 'it'], [/u$/, 'ue'],
];

const isLexical = (part: ConjugationPart): boolean => part.role === 'lexicalVerb';
const isAuxiliary = (part: ConjugationPart): boolean =>
  part.role === 'auxiliary' && (part.lemma === 'avoir' || part.lemma === 'être');

/** Re-render recombined engine parts the way a card shows them. */
function render(target: Form, parts: readonly ConjugationPart[], bare = false): string {
  const { language } = target.tense;
  const text = renderParts(language, parts, { bare });
  return language === 'fr' && target.tense.mood === 'imperative' ? `${text} !` : text;
}

/** Replace one part's text, recomputing its onset so elision ("j'", "qu'") follows the new word. */
function swap(parts: readonly ConjugationPart[], index: number, text: string): ConjugationPart[] {
  const onset = /^h/i.test(text) ? 'muteH' : /^[aeiouyàâäéèêëîïôöùûüœæ]/i.test(text) ? 'vowel' : 'consonant';
  return parts.map((part, at) => at === index ? { ...part, text, phonology: { onset } } : part);
}

/** The same auxiliary slot, but conjugated from the other auxiliary verb. */
function otherAuxiliary(auxiliary: ConjugationPart): ConjugationPart | null {
  const { mood, tense, person, number } = auxiliary.features;
  if (!mood || !tense) return null;
  try {
    const forms = conjugate({
      language: 'fr', infinitive: auxiliary.lemma === 'avoir' ? 'être' : 'avoir', mood, tense,
      ...(person && number ? { person, number, gender: 'masculine' } : {}),
    }).forms;
    const verb = (forms.find(form => form.preferred) ?? forms[0])?.parts.find(isLexical);
    return verb ? { ...verb, role: 'auxiliary' } : null;
  } catch {
    return null;
  }
}

/**
 * Plausible wrong answers for one target form. They are produced by recombining
 * or editing the engine's own grammatical parts, so elision and spacing stay
 * natural ("j'ai allé", "que je suis"). conjugation-engine itself never emits
 * wrong forms; that is this module's job.
 */
export function mistakes(forms: VerbForms, target: Form): Mistake[] {
  // The language's own mistakes first: on the same text their kind says more than a respelling's.
  const made = [...(forms.language === 'fr' ? french(forms, target) : general(forms, target)), ...soundAlikes(forms, target)];
  const seen = new Set<string>(target.accepted);
  return made.filter(mistake => !seen.has(mistake.text) && !!seen.add(mistake.text));
}

/**
 * Respellings of the verb words that sound like the right form: "vous parlé", "io o parlato", "ihr seit".
 * The subject is never respelled, so the asked person stays as it is.
 */
function soundAlikes(forms: VerbForms, target: Form): Mistake[] {
  const { language } = forms;
  const parts = target.form.parts;
  const out: Mistake[] = [];
  parts.forEach((part, index) => {
    const verbForm = part.features.verbForm;
    if ((part.role !== 'lexicalVerb' && part.role !== 'auxiliary') || !verbForm) return;
    for (const { text, contrast } of respell(language, part.text, target, verbForm)) {
      const phrase = language === 'fr'
        ? render(target, swap(parts, index, text))
        : renderParts(language, parts.map((old, at) => at === index ? { ...old, text } : old));
      if (soundsAlike(language, phrase, target)) out.push({ text: phrase, kind: contrast.kind });
    }
  });
  return out;
}

/** The infinitive ending a regular class is recognised by, longest first. */
const ENDINGS: Readonly<Partial<Record<Lang, readonly string[]>>> = {
  es: ['ar', 'er', 'ir'], it: ['are', 'ere', 'ire'], de: ['en', 'n'], en: [''], la: ['are', 'ere', 'ire'],
};
/** Latin: the conjugation whose endings a learner mixes this one up with. */
const NEIGHBOUR: Readonly<Record<string, string>> = { first: 'second', second: 'first', third: 'fourth', thirdIo: 'fourth', fourth: 'third' };

const unaccented = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');

function stemOf(language: Lang, infinitive: string): string | null {
  const plain = unaccented(infinitive).replace(/se$/, match => language === 'es' ? '' : match);
  const ending = ENDINGS[language]?.find(candidate => plain.endsWith(candidate));
  return ending === undefined ? null : plain.slice(0, plain.length - ending.length);
}

/**
 * The form a learner makes who conjugates the verb like a regular one: the stem of its infinitive
 * with what the regular model verb has after its own stem ("wir fahrten", "he writed", "yo pedo").
 * For Latin the model is that of a neighbouring conjugation ("monābant").
 */
function onModel(forms: VerbForms, target: Form, lexical: ConjugationPart): string | null {
  const { language } = forms;
  const { models } = languageDef(language);
  const stem = stemOf(language, forms.infinitive);
  if (stem === null) return null;
  const key = language === 'la' ? NEIGHBOUR[forms.analysis.classification]
    : language === 'de' ? 'n'
    : ENDINGS[language]?.find(ending => unaccented(forms.infinitive).replace(/se$/, '').endsWith(ending));
  const model = key === undefined ? undefined : models[key];
  if (!model || model === forms.infinitive) return null;
  let pattern: Form | undefined;
  try { pattern = formAt(verbForms({ language, lemma: model }), target.tense.id, target.slot); } catch { return null; }
  const word = pattern?.form.parts.findLast(isLexical)?.text;
  const modelStem = stemOf(language, model);
  if (!word || modelStem === null) return null;
  // German builds its participle around the stem: ge-mach-t.
  const lead = language === 'de' && word.startsWith(`ge${modelStem}`) ? 'ge' : '';
  if (!unaccented(word).startsWith(lead + modelStem)) return null;
  let rest = word.slice(lead.length + modelStem.length);
  // English drops a silent e before an ending that starts with one: write + ed is "writed".
  if (language === 'en' && stem.endsWith('e') && rest.startsWith('e')) rest = rest.slice(1);
  const made = lead + stem + rest;
  return made === lexical.text ? null : made;
}

/** The same auxiliary slot from the other auxiliary verb of the language (haben for sein, avere for essere). */
function swappedAuxiliary(language: Lang, auxiliary: ConjugationPart): ConjugationPart | null {
  const pair = languageDef(language).auxiliaries;
  if (!pair || !auxiliary.lemma || !pair.includes(auxiliary.lemma)) return null;
  const other = pair[0] === auxiliary.lemma ? pair[1] : pair[0];
  const { mood, tense, person, number } = auxiliary.features;
  if (!mood || !tense) return auxiliary.features.verbForm === 'infinitive' ? { ...auxiliary, text: other, lemma: other } : null;
  try {
    const found = conjugate({ language, infinitive: other, mood, tense, ...(person && number ? { person, number } : {}) }).forms;
    const verb = (found.find(form => form.preferred && form.target.gender !== 'feminine') ?? found[0])?.parts.find(isLexical);
    return verb ? { ...verb, role: 'auxiliary' } : null;
  } catch {
    return null;
  }
}

/**
 * Typical mistakes that work the same way in every language but French, which has its own below:
 * the other auxiliary, the infinitive for the participle, the verb conjugated as a regular one,
 * a mark left off a letter, and for German a prefix that stays attached or a participle without ge-.
 */
function general(forms: VerbForms, target: Form): Mistake[] {
  const { language } = forms;
  const out: Mistake[] = [];
  const parts = target.form.parts;
  const render = (changed: readonly ConjugationPart[]): string => renderParts(language, changed);
  const lexicalAt = parts.findLastIndex(isLexical);
  const lexical = parts[lexicalAt];
  const replace = (index: number, part: ConjugationPart): ConjugationPart[] => parts.map((old, at) => at === index ? part : old);

  const auxiliaryAt = parts.findIndex(part => part.role === 'auxiliary' && !!languageDef(language).auxiliaries?.includes(part.lemma ?? ''));
  const auxiliary = parts[auxiliaryAt];
  if (auxiliary && lexical?.features.verbForm === 'pastParticiple') {
    const other = swappedAuxiliary(language, auxiliary);
    if (other) out.push({ text: render(replace(auxiliaryAt, other)), kind: 'auxiliary' });
  }

  // A regular verb rebuilt on its own model is itself; Latin borrows the endings of another conjugation instead.
  if (lexical && (language === 'la' || forms.analysis.classificationSource !== 'regularRule')) {
    const regular = onModel(forms, target, lexical);
    if (regular) out.push({ text: render(replace(lexicalAt, { ...lexical, text: regular })), kind: language === 'la' ? 'other-conjugation' : 'regularised' });
  }

  if (language === 'de' && lexical) {
    const particleAt = parts.findIndex(part => part.role === 'particle');
    const particle = parts[particleAt];
    if (particle && lexical.features.verbForm === 'finite') {
      const joined = parts.filter((_, at) => at !== particleAt).map(part => part === lexical ? { ...lexical, text: particle.text + lexical.text } : part);
      out.push({ text: render(joined), kind: 'prefix-attached' });
    }
    if (lexical.features.verbForm === 'pastParticiple' && /^ge.{3,}/.test(lexical.text)) {
      out.push({ text: render(replace(lexicalAt, { ...lexical, text: lexical.text.slice(2) })), kind: 'ge-missing' });
    }
  }

  // Latin length marks never count, so leaving them off is no mistake.
  if (language !== 'la') {
    const stripped = unaccented(target.text);
    if (stripped !== target.text) out.push({ text: stripped, kind: language === 'de' ? 'umlaut-missing' : 'accent-missing' });
  }
  return out;
}

function french(forms: VerbForms, target: Form): Mistake[] {
  const out: Mistake[] = [];
  const parts = target.form.parts;
  const id = target.tense.id;
  const lexicalAt = parts.findLastIndex(isLexical);
  const lexical = parts[lexicalAt];
  const auxiliaryAt = parts.findIndex(isAuxiliary);
  const auxiliary = parts[auxiliaryAt];
  const infinitive = formAt(forms, 'infinitive.present', '-')?.form.parts.find(isLexical)?.text;
  const participle = formAt(forms, 'participle.past', '-')?.form.parts.find(isLexical)?.text;
  const compound = lexical?.features.verbForm === 'pastParticiple' && auxiliary !== undefined;

  if (compound && auxiliary) {
    const other = otherAuxiliary(auxiliary);
    if (other) out.push({ text: render(target, parts.map((part, at) => at === auxiliaryAt ? other : part)), kind: 'auxiliary' });
    if (infinitive && infinitive !== lexical.text) {
      out.push({ text: render(target, swap(parts, lexicalAt, infinitive)), kind: 'infinitive-for-participle' });
    }
  }

  if (lexical && infinitive && (id === 'indicative.future' || id === 'conditional.present')) {
    const ending = (id === 'indicative.future' ? FUTURE_ENDINGS : IMPERFECT_ENDINGS)[SLOT_INDEX[target.slot] ?? -1];
    if (ending && lexical.text.endsWith(ending)) {
      const regular = (infinitive.endsWith('e') ? infinitive.slice(0, -1) : infinitive) + ending;
      if (regular !== lexical.text) out.push({ text: render(target, swap(parts, lexicalAt, regular)), kind: 'stem' });
    }
  }

  if (id === 'subjunctive.present') {
    const marker = parts.find(part => part.role === 'moodMarker');
    const indicative = formAt(forms, 'indicative.present', target.slot);
    if (marker && indicative) out.push({ text: render(target, [marker, ...indicative.form.parts]), kind: 'indicative-after-que' });
  }

  if (lexical && participle && (id === 'indicative.near_future' || id === 'indicative.recent_past') && participle !== lexical.text) {
    out.push({ text: render(target, swap(parts, lexicalAt, participle)), kind: 'participle-for-infinitive' });
  }

  if (target.tense.mood === 'imperative' && !compound) {
    for (const [tenseId, kind] of [
      ['indicative.present', 'present-without-subject'], ['subjunctive.present', 'subjunctive-without-subject'],
      ['indicative.future', 'future-without-subject'], ['indicative.imperfect', 'imperfect-without-subject'],
    ] as const) {
      const source = formAt(forms, tenseId, target.slot);
      if (source) out.push({ text: render(target, source.form.parts, true), kind });
    }
    const present = formAt(forms, 'indicative.present', target.slot);
    if (present) out.push({ text: `${present.text} !`, kind: 'imperative-with-subject' });
  }

  const stripped = target.text.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
  if (stripped !== target.text) out.push({ text: stripped, kind: 'accent-missing' });

  if (lexical) {
    let found = 0;
    for (const [pattern, replacement] of ENDING_SLIPS) {
      const match = pattern.exec(lexical.text);
      // Leave very short words alone: "ont" → "ent" is noise, not a plausible slip.
      if (!match || lexical.text.length - match[0].length < 2) continue;
      out.push({ text: render(target, swap(parts, lexicalAt, lexical.text.replace(pattern, replacement))), kind: 'ending' });
      if (++found === 3) break;
    }
  }

  return out;
}
