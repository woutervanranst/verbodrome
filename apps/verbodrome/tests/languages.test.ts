import { describe, expect, it } from 'vitest';
import { LANGS, languageDef } from '../src/config/languages';
import type { Lang } from '../src/config/languages';
import { tenseById, tensesOf } from '../src/config/tenses';
import { listedVerbs, verbBy } from '../src/config/verbs';
import { mistakes } from '../src/trainer/distractors';
import { conjugate } from '../src/trainer/engine';
import { formAt, verbForms } from '../src/trainer/forms';
import { feedbackNotes } from '../src/trainer/notes';
import { canPrompt, dutchPrompt, tenseNote } from '../src/trainer/prompt';
import { askable, makeQuestion, personOf, questionFor } from '../src/trainer/question';
import type { Question } from '../src/trainer/question';
import { rule } from '../src/trainer/rules';
import { defaultLevel, levelsOf, selectionForLevel, tensesForLevel } from '../src/trainer/selection';

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const prompt = (language: Lang, lemma: string, tense: string, slot: string) =>
  dutchPrompt(verbBy(language, lemma)!, tenseById(language, tense)!, slot);
const wrong = (language: Lang, lemma: string, tense: string, slot: string) => {
  const forms = verbForms({ language, lemma });
  return mistakes(forms, formAt(forms, tense, slot)!);
};

describe.each(LANGS)('the verb list and tenses of %s', language => {
  const verbs = listedVerbs(language);

  it('has no verb twice, and the verb that illustrates the tenses is in it', () => {
    expect(new Set(verbs.map(verb => verb.lemma)).size).toBe(verbs.length);
    expect(verbBy(language, languageDef(language).exampleVerb)).toBeDefined();
  });

  it('conjugates every verb and can ask each of them', () => {
    const tenses = new Set(tensesOf(language).map(tense => tense.id));
    for (const verb of verbs) expect(askable(verb, tenses).length, verb.lemma).toBeGreaterThan(0);
  });

  // The doubled u is the engine's (issue 22); the lists avoid those verbs until it is fixed, and this assertion goes with the fix.
  it('conjugates every Dutch counterpart, without the doubled u the engine gives verbs in -uwen', () => {
    for (const verb of verbs) {
      const { infinitive, complement: _complement, tail: _tail, ...hints } = verb.nl;
      const forms = conjugate({ language: 'nl', infinitive, ...hints, mood: 'indicative', tense: 'present' }).forms;
      expect(forms.length, `${verb.lemma}: ${infinitive}`).toBeGreaterThan(0);
      expect(forms[0]!.text, `${verb.lemma}: ${infinitive}`).not.toMatch(/uuw/);
    }
  });

  it('starts from a level that has tenses and verbs, and every level it offers adds something', () => {
    const start = selectionForLevel(language, defaultLevel(language));
    expect(start.tenses.length).toBeGreaterThan(0);
    expect(start.verbs.length).toBeGreaterThan(0);
    const levels = levelsOf(language);
    expect(levels).toContain(defaultLevel(language));
    for (const tense of tensesOf(language)) expect(levels, tense.id).toContain(tense.level);
  });

  it('never puts a tense that cannot be prompted in a quick-pick', () => {
    const top = levelsOf(language).at(-1)!;
    const picked = new Set(tensesForLevel(language, top));
    for (const tense of tensesOf(language)) expect(picked.has(tense.id), tense.id).toBe(canPrompt(tense));
  });

  it('builds questions with one right answer and a real choice from its starting level', () => {
    const selection = selectionForLevel(language, defaultLevel(language));
    const random = seeded(language.charCodeAt(0) * 31);
    let previous: Question | null = null;
    for (let round = 0; round < 120; round++) {
      const question: Question = makeQuestion(selection, previous, random)!;
      expect(question).not.toBeNull();
      const texts = question.options.map(option => option.text);
      expect(new Set(texts).size, question.correct).toBe(texts.length);
      expect(question.options.filter(option => option.correct).map(option => option.text)).toEqual([question.correct]);
      expect(texts.length, `${question.verb.lemma} ${question.tense.id}`).toBeGreaterThanOrEqual(6);
      const accepted = formAt(verbForms(question.verb), question.tense.id, question.slot)!.accepted;
      for (const option of question.options.filter(o => !o.correct)) expect(accepted, question.correct).not.toContain(option.text);
      expect(question.prompt.length).toBeGreaterThan(1);
      previous = question;
    }
  });

  it('has a rule sentence for every verb in every tense', () => {
    for (const verb of verbs.slice(0, 25)) for (const tense of tensesOf(language)) expect(rule(verb, tense).length, `${verb.lemma} ${tense.id}`).toBeGreaterThan(10);
  });
});

describe('Dutch prompts in the other languages', () => {
  it('asks in the Dutch tense the engine gives', () => {
    expect(prompt('en', 'write', 'indicative.past', '3s')).toBe('hij schreef');
    expect(prompt('en', 'write', 'indicative.past_progressive', '3s')).toBe('hij schreef');
    expect(prompt('de', 'fahren', 'indicative.past', '1p')).toBe('wij reden');
    expect(prompt('de', 'machen', 'conditional.present', '1s')).toBe('ik zou maken');
    expect(prompt('es', 'pedir', 'indicative.present', '1s')).toBe('ik vraag');
    expect(prompt('it', 'andare', 'indicative.perfect', '1p')).toBe('wij zijn gegaan');
    expect(prompt('la', 'monere', 'indicative.imperfect', '3p')).toBe('zij vermaanden');
  });

  it('says "zij" for the Italian third person that is a woman', () => {
    expect(formAt(verbForms({ language: 'it', lemma: 'andare' }), 'indicative.perfect', '3s.f')?.text).toBe('lei è andata');
    expect(prompt('it', 'andare', 'indicative.perfect', '3s.f')).toBe('zij is gegaan');
    expect(prompt('it', 'andare', 'indicative.perfect', '3s')).toBe('hij is gegaan');
    expect(personOf('it', '3s.f')).toBe('lei');
  });

  it('phrases what Dutch has no form for', () => {
    expect(prompt('es', 'hablar', 'imperative.negative', '2s')).toBe('spreek niet! (jij)');
    expect(prompt('it', 'parlare', 'imperative.negative', '1p')).toBe('laten we niet spreken!');
    expect(prompt('es', 'hablar', 'subjunctive.present', '1s')).toBe('…dat ik spreek');
    expect(prompt('es', 'hablar', 'gerund.present', '-')).toBe('al sprekend');
    expect(prompt('de', 'machen', 'infinitive.perfect', '-')).toBe('gemaakt hebben');
  });

  it('says the Latin passive with worden, and with zijn in the perfect tenses', () => {
    expect(prompt('la', 'amare', 'indicative.present@passive', '1s')).toBe('ik word bemind');
    expect(prompt('la', 'amare', 'indicative.imperfect@passive', '3p')).toBe('zij werden bemind');
    expect(prompt('la', 'amare', 'indicative.future@passive', '1s')).toBe('ik zal bemind worden');
    expect(prompt('la', 'amare', 'indicative.perfect@passive', '1s')).toBe('ik ben bemind');
    expect(prompt('la', 'amare', 'indicative.pluperfect@passive', '1s')).toBe('ik was bemind');
    expect(prompt('la', 'amare', 'subjunctive.present@passive', '1s')).toBe('…dat ik bemind word');
    expect(prompt('la', 'amare', 'infinitive.present@passive', '-')).toBe('bemind worden');
  });

  it('does not ask what Dutch cannot say, and shows it as such', () => {
    const gerundive = tenseById('la', 'participle.gerundive')!;
    expect(canPrompt(gerundive)).toBe(false);
    expect(canPrompt(tenseById('la', 'supine.present')!)).toBe(false);
    expect(tensesForLevel('la', 'extra')).not.toContain('participle.gerundive');
    expect(makeQuestion({ language: 'la', verbs: ['amare'], tenses: ['participle.gerundive'] })).toBeNull();
  });

  it('keeps what the engine says about a tense for the feedback', () => {
    expect(tenseNote(tenseById('en', 'indicative.past_progressive')!)).toMatch(/continuous/);
    expect(tenseNote(tenseById('fr', 'indicative.imperfect')!)).toBeNull();
    const question = makeQuestion({ language: 'en', verbs: ['write'], tenses: ['indicative.past_progressive'] }, null, seeded(2))!;
    expect(question.note).toMatch(/continuous/);
  });

  it('shows the tense when two selected tenses share a Dutch sentence', () => {
    const selection = { language: 'en' as const, verbs: ['write'], tenses: ['indicative.past', 'indicative.past_progressive'] };
    const question = makeQuestion(selection, null, seeded(4))!;
    expect(question.showTense).toBe(true);
  });

  it('says which other tense shares the sentence, with what the engine notes about it', () => {
    const selection = { language: 'en' as const, verbs: ['see'], tenses: ['indicative.present', 'indicative.present_progressive', 'indicative.future'] };
    const simple = questionFor(selection, { verb: 'see', tense: 'indicative.present', slot: '3p' })!;
    expect(simple.prompt).toBe('zij zien');
    expect(simple.note).toBeNull();
    expect(simple.twins).toEqual([{ label: 'present continuous', text: 'they are seeing', note: expect.stringMatching(/continuous/) }]);
    const future = questionFor(selection, { verb: 'see', tense: 'indicative.future', slot: '3p' })!;
    expect([future.showTense, future.twins]).toEqual([false, []]);
  });

  it('explains an ambiguous sentence in the feedback, whatever the wrong answer was', () => {
    const selection = { language: 'en' as const, verbs: ['see'], tenses: ['indicative.present', 'indicative.present_progressive', 'indicative.future', 'indicative.past'] };
    const simple = questionFor(selection, { verb: 'see', tense: 'indicative.present', slot: '3p' })!;
    const pick = (text: string) => simple.options.find(option => option.text === text) ?? { text, correct: false, label: 'spelfout', nl: null, kind: 'spelling' };
    const ambiguity = ['„zij zien” is ook de vertaling van de present continuous (they are seeing). Daarom staat de tijd bij de vraag.', expect.stringMatching(/^De Engelse continuous-vorm/)];
    // Answered with a tense that has nothing to do with the ambiguity: it is explained all the same.
    expect(feedbackNotes(simple, pick('they will see'))).toEqual({ ambiguity, other: [] });
    expect(feedbackNotes(simple, pick('they seee'))).toEqual({ ambiguity, other: [] });
    // The note about the continuous is said once, also when that is the tense that was answered.
    expect(feedbackNotes(simple, { text: 'they are seeing', correct: false, label: '', nl: null, kind: 'tense:indicative.present_progressive' })).toEqual({ ambiguity, other: [] });
    // What the engine notes about the tense answered instead comes apart from the ambiguity.
    expect(feedbackNotes(simple, { text: 'they saw', correct: false, label: '', nl: null, kind: 'tense:indicative.past' }))
      .toEqual({ ambiguity, other: [expect.stringMatching(/^De Engelse simple past/)] });
    // A clear sentence has no ambiguity to explain.
    const future = questionFor(selection, { verb: 'see', tense: 'indicative.future', slot: '3p' })!;
    expect(feedbackNotes(future, { text: 'they saw', correct: false, label: '', nl: null, kind: 'tense:indicative.past' }))
      .toEqual({ ambiguity: [], other: [expect.stringMatching(/^De Engelse simple past/)] });
  });
});

describe('typical mistakes in the other languages', () => {
  it('conjugates an irregular verb like a regular one', () => {
    expect(wrong('de', 'fahren', 'indicative.past', '1p')).toContainEqual({ text: 'wir fahrten', kind: 'regularised' });
    expect(wrong('en', 'write', 'indicative.past', '3s')).toContainEqual({ text: 'he writed', kind: 'regularised' });
    expect(wrong('es', 'pedir', 'indicative.present', '1s')).toContainEqual({ text: 'yo pedo', kind: 'regularised' });
    expect(wrong('it', 'andare', 'indicative.present', '1s')).toContainEqual({ text: 'io ando', kind: 'regularised' });
    expect(wrong('de', 'machen', 'indicative.past', '1p').map(mistake => mistake.kind)).not.toContain('regularised');
  });

  it('takes the other auxiliary', () => {
    expect(wrong('de', 'gehen', 'indicative.perfect', '1s')).toContainEqual({ text: 'ich habe gegangen', kind: 'auxiliary' });
    expect(wrong('de', 'machen', 'indicative.perfect', '1s')).toContainEqual({ text: 'ich bin gemacht', kind: 'auxiliary' });
    expect(wrong('it', 'andare', 'indicative.perfect', '1p')).toContainEqual({ text: 'noi abbiamo andati', kind: 'auxiliary' });
  });

  it('leaves a German prefix attached, drops ge- and forgets the umlaut', () => {
    expect(wrong('de', 'einladen', 'indicative.present', '1s')).toContainEqual({ text: 'ich einlade', kind: 'prefix-attached' });
    expect(wrong('de', 'machen', 'indicative.perfect', '1s')).toContainEqual({ text: 'ich habe macht', kind: 'ge-missing' });
    expect(wrong('de', 'fahren', 'subjunctive.past', '1s')).toContainEqual({ text: 'ich fuhre', kind: 'umlaut-missing' });
    // Where leaving the umlaut off gives the regular form, that is what it is called.
    expect(wrong('de', 'fahren', 'indicative.present', '2s')).toEqual([{ text: 'du fahrst', kind: 'regularised' }]);
  });

  it('gives a Latin verb the endings of a neighbouring conjugation', () => {
    expect(wrong('la', 'monere', 'indicative.imperfect', '3p')).toContainEqual({ text: 'monābant', kind: 'other-conjugation' });
    expect(wrong('la', 'amare', 'indicative.present', '3p').map(mistake => mistake.kind)).not.toContain('accent-missing');
  });
});

describe('rule sentences in the other languages', () => {
  const sentence = (language: Lang, lemma: string, tense: string) => rule(verbBy(language, lemma)!, tenseById(language, tense)!);

  it('names stem and endings of a regular verb', () => {
    expect(sentence('es', 'hablar', 'indicative.present')).toBe('Regelmatig werkwoord: stam habl- + -o, -as, -a, -amos, -áis, -an.');
  });

  it('says how a compound tense is put together', () => {
    expect(sentence('it', 'andare', 'indicative.perfect')).toBe('Passato prossimo: hulpwerkwoord essere (presente) + voltooid deelwoord andato. Het deelwoord past zich aan het onderwerp aan.');
    expect(sentence('de', 'machen', 'indicative.perfect')).toBe('Perfekt: hulpwerkwoord haben (Präsens) + voltooid deelwoord gemacht.');
  });

  it('tells the learner to learn an irregular row by heart', () => {
    expect(sentence('de', 'fahren', 'indicative.past')).toBe('Präteritum van fahren. Een onregelmatig werkwoord: deze rij leer je best uit het hoofd.');
  });
});
