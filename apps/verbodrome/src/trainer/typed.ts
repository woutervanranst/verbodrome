import { comparisonKey } from './engine';
import { formAt, PRO_DROP, verbForms } from './forms';
import { mistakeName, PHONETIC } from './kinds';
import type { MistakeKind } from './kinds';
import { soundsAlike } from './phonetic';
import { wrongAnswers } from './question';
import type { Option, Question } from './question';

/**
 * A typed answer, turned into the same Option a card would be, so the log, the
 * repeats, the feedback and the report treat both ways of answering alike.
 * A slip that matches a card's trap gets that card's label; anything else is
 * an accent or spelling mistake.
 */

/** The same kind as the card trap in distractors.ts, so the report counts both ways of answering together. */
export const FORGOTTEN_ACCENT: MistakeKind = 'accent-missing';
export const WRONG_ACCENT: MistakeKind = 'accent-wrong';
export const SPELLING: MistakeKind = 'spelling';

/** What does not count when comparing: capitals, spacing, the kind of apostrophe and a closing "!". */
export function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/' /g, "'")
    .trim()
    .replace(/\s*!$/, '');
}

const strip = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
/** The letters without their accents, for "right but for the accents". */
const bare = (text: string): string => strip(text).replace(/œ/g, 'oe').replace(/æ/g, 'ae');

/** Every letter is the right one or the right one without its accent: accents were left out, none put wrong. */
function onlyLeftOut(typed: string, right: string): boolean {
  const have = [...typed];
  const want = [...right];
  return have.length === want.length && have.every((letter, at) => letter === want[at] || letter === strip(want[at]!));
}

/**
 * Check a typed answer, in order: an accepted spelling; a wrong answer a card
 * could have shown; the right form with an accent left out or wrong; a card's
 * wrong answer with an accent off (the bigger mistake is named); else a spelling mistake.
 */
export function classify(question: Question, typed: string, tenses: readonly string[]): Option {
  const { language } = question.verb;
  // Latin answers count without their length marks; the engine knows what does not count per language.
  const same = (value: string): string => comparisonKey(language, normalize(value));
  const target = formAt(verbForms(question.verb), question.tense.id, question.slot);
  const text = same(typed);
  const accepted = (target?.accepted ?? [question.correct]).map(same);
  if (accepted.includes(text)) return { text: question.correct, correct: true, label: '', nl: question.prompt, person: null, kind: '' };

  const clean = normalize(typed);
  // Shown like a card for accent slips and known traps on French imperatives, so the comparison lines up.
  const shown = language === 'fr' && question.tense.mood === 'imperative' ? `${clean} !` : clean;
  const mistake = (kind: MistakeKind, displayText = shown, phonetic = false): Option =>
    ({ text: displayText, correct: false, label: mistakeName(kind), nl: null, person: null, kind, ...(phonetic ? { phonetic: true } : {}) });
  const pool = target ? wrongAnswers(question.verb, target, new Set(tenses)) : [];

  // In pro-drop languages (Spanish, Italian), a wrong answer typed without a subject pronoun still matches its trap.
  const subjects = PRO_DROP.has(language)
    ? [...new Set(verbForms(question.verb).all.map(form => form.subject).filter((subject): subject is string => !!subject))]
    : [];
  const dropSubject = (value: string): string | null => {
    for (const subject of subjects) {
      const prefix = `${same(subject)} `;
      if (value.startsWith(prefix)) return value.slice(prefix.length);
      const afterQue = `que ${prefix}`;
      if (value.startsWith(afterQue)) return `que ${value.slice(afterQue.length)}`;
    }
    return null;
  };
  const keysOf = (option: Option): string[] => {
    const full = same(option.text);
    const bareSubject = subjects.length ? dropSubject(full) : null;
    return bareSubject ? [full, bareSubject] : [full];
  };
  const soundTargets = (target?.accepted ?? [question.correct]).flatMap(variant => {
    const bareSubject = subjects.length ? dropSubject(same(variant)) : null;
    return bareSubject ? [variant, bareSubject] : [variant];
  });
  const homophone = soundTargets.some(variant => soundsAlike(language, clean, variant));

  const exact = pool.find(option => keysOf(option).includes(text));
  if (exact) return same(exact.text) === text ? exact : { ...exact, text: clean };
  const right = accepted.find(variant => bare(variant) === bare(text));
  if (right !== undefined) return mistake(onlyLeftOut(text, right) ? FORGOTTEN_ACCENT : WRONG_ACCENT, shown, homophone);
  const near = pool.find(option => keysOf(option).some(key => bare(key) === bare(text)));
  if (near) {
    return {
      ...near,
      text: same(near.text) === text || !subjects.length ? shown : clean,
      ...(homophone ? { phonetic: true } : {}),
    };
  }
  if (homophone) return mistake(PHONETIC, shown, true);
  return mistake(SPELLING, clean);
}
