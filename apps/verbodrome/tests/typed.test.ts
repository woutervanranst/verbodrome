import { describe, expect, it } from 'vitest';
import { questionFor } from '../src/trainer/question';
import type { Question } from '../src/trainer/question';
import { classify } from '../src/trainer/typed';
import { mistakeLine } from '../src/trainer/notes';

const selection = {
  language: 'fr' as const,
  verbs: ['écrire', 'aller', 'partir', 'payer', 'céder'],
  tenses: ['indicative.present', 'indicative.perfect', 'indicative.imperfect', 'indicative.future', 'imperative.present'],
};
const ask = (verb: string, tense: string, slot: string): Question => questionFor(selection, { verb, tense, slot })!;
const check = (question: Question, typed: string) => classify(question, typed, selection.tenses);

describe('typed answers', () => {
  it('accepts the right form whatever the capitals, spacing, apostrophe or missing exclamation mark', () => {
    const present = ask('écrire', 'indicative.present', '1s');
    for (const typed of ["j'écris", "J'ÉCRIS", '  j’écris ', "j' écris", "j'écris "]) {
      expect(check(present, typed), typed).toMatchObject({ correct: true, kind: '', label: '' });
    }
    const imperative = ask('écrire', 'imperative.present', '2s');
    expect(check(imperative, 'écris').correct).toBe(true);
    expect(check(imperative, 'écris!').correct).toBe(true);
  });

  it('accepts every spelling the engine accepts', () => {
    const question = ask('payer', 'indicative.present', '1s');
    expect(check(question, 'je paie').correct).toBe(true);
    expect(check(question, 'je paye').correct).toBe(true);
  });

  it("labels another person's form, said with its own subject or with the asked one", () => {
    const question = ask('partir', 'indicative.present', '1s');
    const own = check(question, 'nous partons');
    expect(own).toMatchObject({ correct: false, kind: 'person', text: 'nous partons' });
    expect(own.label).toContain('nous');
    expect(own.nl).not.toBeNull();
    expect(check(question, 'je partons')).toMatchObject({ correct: false, kind: 'person', label: 'vorm van nous' });
  });

  it('says once what is wrong with an answer, and whose form it is', () => {
    const question = ask('partir', 'indicative.present', '1s');
    // Another person's form, with its own subject or with the asked one: the mistake, then whose form.
    expect(mistakeLine(check(question, 'nous partons'))).toEqual({ category: 'verkeerde persoon', detail: 'vorm van nous', phonetic: false });
    expect(mistakeLine(check(question, 'je partons'))).toEqual({ category: 'verkeerde persoon', detail: 'vorm van nous', phonetic: false });
    // Another person's form that sounds the same keeps its grammatical category and adds the phonetic badge.
    expect(mistakeLine(check(question, 'je part'))).toEqual({ category: 'verkeerde persoon', detail: 'vorm van il', phonetic: true });
    // Another tense of the asked person: only that; the tense itself is named in the line under the answer.
    expect(check(question, 'je partais')).toMatchObject({ kind: 'tense:indicative.imperfect', person: null });
    expect(mistakeLine(check(question, 'je partais'))).toEqual({ category: 'verkeerde tijd', detail: null, phonetic: false });
    // Another tense and another person.
    expect(mistakeLine(check(question, 'nous partions'))).toEqual({ category: 'verkeerde tijd', detail: 'vorm van nous', phonetic: false });
    // A pure phonetic trap names "klinkt hetzelfde" as its category without repeating the badge.
    expect(mistakeLine(check(question, 'je parts'))).toEqual({ category: 'klinkt hetzelfde', detail: null, phonetic: false });
    expect(check(question, 'je pars').person).toBeNull();
  });

  it('labels a form of another tense with that tense', () => {
    expect(check(ask('aller', 'indicative.perfect', '1p'), 'nous allions'))
      .toMatchObject({ correct: false, kind: 'tense:indicative.imperfect', text: 'nous allions' });
  });

  it('recognises the mistakes the cards are made of', () => {
    expect(check(ask('aller', 'indicative.perfect', '1s'), "j'ai allé"))
      .toMatchObject({ correct: false, kind: 'auxiliary', label: 'verkeerd hulpwerkwoord', nl: null });
  });

  it('counts a missing accent as "accent vergeten", the same category as the card', () => {
    expect(check(ask('écrire', 'indicative.present', '1s'), "j'ecris"))
      .toMatchObject({ correct: false, kind: 'accent-missing', label: 'accent vergeten', text: "j'ecris" });
    expect(check(ask('écrire', 'imperative.present', '2s'), 'ecris'))
      .toMatchObject({ correct: false, kind: 'accent-missing', text: 'ecris !' });
    // One of two accents left out is still a forgotten accent.
    expect(check(ask('céder', 'indicative.perfect', '1s'), "j'ai céde"))
      .toMatchObject({ correct: false, kind: 'accent-missing', text: "j'ai céde" });
  });

  it('counts a different accent as "verkeerd accent"', () => {
    expect(check(ask('écrire', 'indicative.present', '1s'), "j'êcris"))
      .toMatchObject({ correct: false, kind: 'accent-wrong', label: 'verkeerd accent', nl: null, text: "j'êcris" });
  });

  it('names the bigger mistake when a wrong tense also lacks an accent', () => {
    expect(check(ask('écrire', 'indicative.present', '1s'), "j'ecrivais"))
      .toMatchObject({ correct: false, kind: 'tense:indicative.imperfect', text: "j'ecrivais" });
  });

  it('calls anything else that sounds the same "klinkt hetzelfde", and other errors a spelling mistake', () => {
    expect(check(ask('partir', 'indicative.present', '1s'), 'je parre'))
      .toMatchObject({ correct: false, kind: 'phonetic', label: 'klinkt hetzelfde', phonetic: true, text: 'je parre' });
    expect(check(ask('écrire', 'indicative.present', '1s'), 'Je  écris'))
      .toEqual({ text: 'je écris', correct: false, label: 'spelfout', nl: null, person: null, kind: 'spelling' });
    // Spelling mistakes on French imperatives do not get a fake exclamation mark appended.
    expect(check(ask('écrire', 'imperative.present', '2s'), 'zzz'))
      .toEqual({ text: 'zzz', correct: false, label: 'spelfout', nl: null, person: null, kind: 'spelling' });

    const deSel = { language: 'de' as const, verbs: ['sein', 'gehen'], tenses: ['indicative.present'] };
    // "ihr seit" is a regularised form of sein that also sounds identical: keeps its grammatical kind + phonetic badge.
    expect(classify(questionFor(deSel, { verb: 'sein', tense: 'indicative.present', slot: '2p' })!, 'ihr seit', deSel.tenses))
      .toMatchObject({ correct: false, kind: 'regularised', phonetic: true });
    expect(classify(questionFor(deSel, { verb: 'gehen', tense: 'indicative.present', slot: '1p' })!, 'wir geen', deSel.tenses))
      .toMatchObject({ correct: false, kind: 'phonetic', phonetic: true });
    const esSel = { language: 'es' as const, verbs: ['hablar'], tenses: ['indicative.present'] };
    expect(classify(questionFor(esSel, { verb: 'hablar', tense: 'indicative.present', slot: '1s' })!, 'ablo', esSel.tenses))
      .toMatchObject({ correct: false, kind: 'phonetic', phonetic: true, text: 'ablo' });
    const itSel = { language: 'it' as const, verbs: ['parlare'], tenses: ['indicative.perfect'] };
    expect(classify(questionFor(itSel, { verb: 'parlare', tense: 'indicative.perfect', slot: '1s' })!, 'o parlato', itSel.tenses))
      .toMatchObject({ correct: false, kind: 'phonetic', phonetic: true, text: 'o parlato' });
  });
});

describe('pro-drop typed answers in Spanish and Italian', () => {
  it('accepts subjectless answers in Spanish and Italian, including reflexives and subjunctives', () => {
    const esSel = { language: 'es' as const, verbs: ['estar', 'haber', 'hablar', 'levantarse'], tenses: ['indicative.present', 'indicative.simple_past', 'subjunctive.present'] };
    const itSel = { language: 'it' as const, verbs: ['stare', 'parlare'], tenses: ['indicative.present', 'indicative.future', 'subjunctive.present'] };

    expect(classify(questionFor(esSel, { verb: 'haber', tense: 'indicative.simple_past', slot: '2p' })!, 'hubisteis', esSel.tenses).correct).toBe(true);
    expect(classify(questionFor(esSel, { verb: 'hablar', tense: 'subjunctive.present', slot: '1s' })!, 'que hable', esSel.tenses).correct).toBe(true);
    expect(classify(questionFor(esSel, { verb: 'levantarse', tense: 'indicative.present', slot: '1s' })!, 'me levanto', esSel.tenses).correct).toBe(true);
    expect(classify(questionFor(itSel, { verb: 'stare', tense: 'indicative.future', slot: '1s' })!, 'starò', itSel.tenses).correct).toBe(true);
    expect(classify(questionFor(itSel, { verb: 'parlare', tense: 'subjunctive.present', slot: '1s' })!, 'parli', itSel.tenses).correct).toBe(true);
  });

  it('classifies accent slips, regularisations and wrong-person traps without a subject pronoun', () => {
    const esSel = { language: 'es' as const, verbs: ['estar', 'hablar'], tenses: ['indicative.present', 'indicative.imperfect'] };
    const itSel = { language: 'it' as const, verbs: ['stare'], tenses: ['indicative.future'] };

    expect(classify(questionFor(esSel, { verb: 'hablar', tense: 'indicative.present', slot: '2p' })!, 'hablais', esSel.tenses))
      .toMatchObject({ correct: false, kind: 'accent-missing', text: 'hablais' });
    expect(classify(questionFor(esSel, { verb: 'estar', tense: 'indicative.present', slot: '3p' })!, 'estan', esSel.tenses))
      .toMatchObject({ correct: false, kind: 'regularised', text: 'estan' });
    expect(classify(questionFor(esSel, { verb: 'hablar', tense: 'indicative.present', slot: '2s' })!, 'hablo', esSel.tenses))
      .toMatchObject({ correct: false, kind: 'person', person: 'yo', text: 'hablo' });
    expect(classify(questionFor(itSel, { verb: 'stare', tense: 'indicative.future', slot: '1s' })!, 'staro', itSel.tenses))
      .toMatchObject({ correct: false, kind: 'accent-missing', text: 'staro' });
  });
});

describe('typed feminine answers', () => {
  const gendered = { language: 'fr' as const, verbs: ['aller', 'venir', 'se méfier', 'manger'], tenses: ['indicative.perfect'] };
  const perfect = (verb: string, slot: string): Question => questionFor(gendered, { verb, tense: 'indicative.perfect', slot })!;
  const typed = (verb: string, slot: string, answer: string): boolean => classify(perfect(verb, slot), answer, gendered.tenses).correct;

  it('accepts a feminine participle where the Dutch prompt leaves the gender open', () => {
    expect(typed('aller', '1s', 'je suis allée')).toBe(true);
    expect(typed('aller', '1p', 'nous sommes allées')).toBe(true);
    expect(typed('se méfier', '1s', 'je me suis méfiée')).toBe(true);
    expect(typed('aller', '3p', 'elles sont allées')).toBe(true);
    expect(typed('venir', '1s', 'je suis venue')).toBe(true);
  });

  it('keeps the masculine answer right, and shows it as the correct one', () => {
    expect(typed('aller', '1s', 'je suis allé')).toBe(true);
    expect(classify(perfect('aller', '1s'), 'je suis allée', gendered.tenses).text).toBe('je suis allé');
  });

  it('rejects a feminine form where the prompt says "hij", and agreement with avoir', () => {
    expect(typed('aller', '3s', 'il est allée')).toBe(false);
    expect(typed('aller', '3s', 'elle est allée')).toBe(false);
    expect(typed('manger', '1s', "j'ai mangée")).toBe(false);
  });
});
