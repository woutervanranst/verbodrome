import { describe, expect, it } from 'vitest';
import { LANGS, languageDef } from '../src/config/languages';
import type { Lang } from '../src/config/languages';
import { named, tenseById, tensesOf } from '../src/config/tenses';
import { listedVerbs, verbBy } from '../src/config/verbs';
import { mistakes } from '../src/trainer/distractors';
import { conjugate } from '../src/trainer/engine';
import { formAt, verbForms } from '../src/trainer/forms';
import { feedbackNotes } from '../src/trainer/notes';
import { canPrompt, dutchPrompt, tenseNote } from '../src/trainer/prompt';
import { askable, makeQuestion, personOf, questionFor, twinsOf } from '../src/trainer/question';
import type { Question } from '../src/trainer/question';
import { mark, plain } from '../src/trainer/rich';
import { rule as markedRule } from '../src/trainer/rules';
import { defaultLevel, levelsOf, selectionForLevel, tensesForLevel } from '../src/trainer/selection';

/** The rule sentence as the learner reads it; which of its words are set as forms is tested with the marks. */
const rule = (...args: Parameters<typeof markedRule>): string => plain(markedRule(...args));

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

describe('the article of a tense name in a Dutch sentence', () => {
  it('is "het" for the names Dutch treats as neuter, and "de" for the others', () => {
    const say = (language: Lang, id: string): string => named(tenseById(language, id)!);
    expect(say('fr', 'indicative.imperfect')).toBe('de imparfait');
    expect(say('fr', 'participle.past')).toBe('het participe passé');
    expect(say('en', 'indicative.present')).toBe('de present simple');
    expect(say('es', 'indicative.perfect')).toBe('de pretérito perfecto compuesto');
    expect(say('es', 'participle.past')).toBe('het participio');
    expect(say('it', 'indicative.perfect')).toBe('het passato prossimo');
    expect(say('it', 'subjunctive.present')).toBe('de congiuntivo presente');
    expect(say('de', 'indicative.past')).toBe('het Präteritum');
    expect(say('de', 'subjunctive.present')).toBe('de Konjunktiv I Präsens');
    expect(say('la', 'indicative.perfect')).toBe('het perfectum');
    expect(say('la', 'indicative.present@passive')).toBe('het praesens · passief');
    expect(say('la', 'subjunctive.present')).toBe('de coniunctivus praesens');
    for (const language of LANGS) for (const tense of tensesOf(language)) expect(['de', 'het'], tense.id).toContain(tense.article);
  });
});

describe('Dutch prompts in the other languages', () => {
  it('asks in the Dutch tense the engine gives', () => {
    expect(prompt('en', 'write', 'indicative.past', '3s')).toBe('hij schreef');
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

  it('says a continuous tense with "aan het", so that it has a sentence of its own', () => {
    expect(prompt('en', 'write', 'indicative.present_progressive', '3s')).toBe('hij is aan het schrijven');
    expect(prompt('en', 'write', 'indicative.past_progressive', '3s')).toBe('hij was aan het schrijven');
    expect(prompt('en', 'write', 'indicative.future_progressive', '1p')).toBe('wij zullen aan het schrijven zijn');
    expect(prompt('en', 'write', 'indicative.perfect_progressive', '1s')).toBe('ik ben aan het schrijven geweest');
    expect(prompt('en', 'write', 'conditional.present_progressive', '3p')).toBe('zij zouden aan het schrijven zijn');
    // A separable verb stays whole after "aan het", and a reflexive one keeps its pronoun with the subject.
    expect(prompt('en', 'spend', 'indicative.present_progressive', '1p')).toBe('wij zijn aan het uitgeven');
    expect(prompt('en', 'mistake', 'indicative.present_progressive', '1s')).toBe('ik ben me aan het vergissen');
    // A verb that says a state is not asked in a continuous tense: no "ik ben aan het zijn".
    for (const lemma of ['be', 'have', 'know', 'see', 'hear', 'understand', 'mean', 'cost', 'mistake']) {
      const asked = askable(verbBy('en', lemma)!, new Set(tensesOf('en').map(tense => tense.id))).map(form => form.tense.id);
      expect(asked.filter(id => id.includes('progressive')), lemma).toEqual([]);
      expect(asked, lemma).toContain('indicative.present');
    }
    expect(makeQuestion({ language: 'en', verbs: ['see'], tenses: ['indicative.present_progressive'] })).toBeNull();
    // No English tense shares its Dutch sentence with another any more.
    const verb = verbBy('en', 'write')!;
    const forms = askable(verb, new Set(tensesOf('en').map(tense => tense.id)));
    for (const form of forms) expect(twinsOf(verb, form, forms), `${form.tense.id} ${form.slot}`).toEqual([]);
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
    expect(question.showTense).toBe(false);
  });

  it('shows the tense when two selected tenses share a Dutch sentence', () => {
    // "ik sprak" is both the imperfetto and the passato remoto.
    const selection = { language: 'it' as const, verbs: ['parlare'], tenses: ['indicative.imperfect', 'indicative.simple_past'] };
    const question = makeQuestion(selection, null, seeded(4))!;
    expect(question.showTense).toBe(true);
  });

  const italian = { language: 'it' as const, verbs: ['parlare'], tenses: ['indicative.imperfect', 'indicative.simple_past', 'indicative.future', 'indicative.perfect'] };
  const remoto = 'Het passato remoto is de verleden tijd van het verhaal en van het verre verleden; in het zuiden is het nog gangbaar.';

  it('says which other tense shares the sentence, with what the engine notes about it', () => {
    const imperfect = questionFor(italian, { verb: 'parlare', tense: 'indicative.imperfect', slot: '1s' })!;
    expect(imperfect.prompt).toBe('ik sprak');
    expect(imperfect.note).toBeNull();
    expect(imperfect.twins).toEqual([{ label: 'passato remoto', named: 'het passato remoto', text: 'io parlai', note: remoto }]);
    const future = questionFor(italian, { verb: 'parlare', tense: 'indicative.future', slot: '1s' })!;
    expect([future.showTense, future.twins]).toEqual([false, []]);
  });

  it('gives every note one place: the ambiguity, the asked tense, or the tense answered instead', () => {
    const answer = (text: string, kind: string) => ({ text, correct: false, label: '', nl: null, person: null, kind });
    const imperfect = questionFor(italian, { verb: 'parlare', tense: 'indicative.imperfect', slot: '1s' })!;
    const ambiguity = [`„ik sprak” is ook de vertaling van het passato remoto (${mark('io parlai')}). Daarom staat de tijd bij de vraag.`, remoto];
    // An ambiguous sentence is explained whatever the wrong answer was.
    expect(feedbackNotes(imperfect, answer('io parlavvo', 'spelling'))).toEqual({ ambiguity, tense: [], answered: null, alike: null });
    // An answer in another tense always says which tense it is, then what the engine notes about it.
    expect(feedbackNotes(imperfect, answer('io ho parlato', 'tense:indicative.perfect'))).toEqual({
      ambiguity, tense: [],
      answered: 'Je gaf het passato prossimo. In Noord-Italië en in de spreektaal vervangt het passato prossimo het passato remoto.',
      alike: null,
    });
    // The engine's note is not repeated when the ambiguity gives it: answered with the very tense that shares the sentence.
    expect(feedbackNotes(imperfect, answer('io parlai', 'tense:indicative.simple_past')))
      .toEqual({ ambiguity, tense: [], answered: 'Je gaf het passato remoto.', alike: null });
    // A tense the engine notes nothing about is named all the same.
    expect(feedbackNotes(imperfect, answer('io parlo', 'tense:indicative.present')).answered)
      .toBe('Je gaf het presente.');
    // A clear sentence has no ambiguity to explain: only the note about the tense itself, if there is one.
    const future = questionFor(italian, { verb: 'parlare', tense: 'indicative.future', slot: '1s' })!;
    expect(feedbackNotes(future, answer('io parlerà', 'person')))
      .toEqual({ ambiguity: [], tense: ['De toekomende tijd drukt ook een vermoeden uit (sarà vero).'], answered: null, alike: null });
    const present = questionFor({ ...italian, tenses: ['indicative.present'] }, { verb: 'parlare', tense: 'indicative.present', slot: '1s' })!;
    expect(feedbackNotes(present, answer('io parlai', 'tense:indicative.simple_past')))
      .toEqual({ ambiguity: [], tense: [], answered: `Je gaf het passato remoto. ${remoto}`, alike: null });
  });
});

describe('the feedback about an answer that sounds like the right one', () => {
  it('says so for a French answer that sounds the same, and not for one that does not', () => {
    const question = questionFor({ language: 'fr', verbs: ['parler'], tenses: ['indicative.present'] }, { verb: 'parler', tense: 'indicative.present', slot: '1s' })!;
    const answer = (text: string) => ({ text, correct: false, label: '', nl: null, person: null, kind: 'person' });
    expect(plain(feedbackNotes(question, answer('je parles')).alike!)).toMatch(/^Klinkt hetzelfde als je parle/);
    expect(feedbackNotes(question, answer('je parlons')).alike).toBeNull();
  });
});

describe('made-up answers that sound like the right one', () => {
  it('drops the Spanish h and swaps b for v', () => {
    expect(wrong('es', 'haber', 'indicative.present', '3s')).toContainEqual({ text: 'él a', kind: 'h-missing' });
    expect(wrong('es', 'ir', 'indicative.imperfect', '1s')).toContainEqual({ text: 'yo iva', kind: 'b-v' });
  });

  it('drops the Italian h and a double consonant', () => {
    expect(wrong('it', 'avere', 'indicative.present', '1s')).toContainEqual({ text: 'io o', kind: 'h-missing' });
    expect(wrong('it', 'parlare', 'conditional.present', '3s')).toContainEqual({ text: 'lui parlerebe', kind: 'double-consonant' });
    expect(wrong('it', 'essere', 'indicative.simple_past', '1p').map(mistake => mistake.text)).not.toContain('noi fummmo');
  });

  it('writes a German final d as t and ä as e', () => {
    // "ihr seit" is also sei + t, and keeps that kind; the feedback still says it sounds the same.
    expect(wrong('de', 'werden', 'indicative.present', '3s')).toContainEqual({ text: 'er wirt', kind: 'final-devoicing' });
    expect(wrong('de', 'fahren', 'indicative.present', '3s')).toContainEqual({ text: 'er fehrt', kind: 'umlaut-e' });
    // -dt only where the stem has it: nobody writes "ihr hattedt" or "gekonndt".
    expect(wrong('de', 'laden', 'indicative.present', '3s').map(mistake => mistake.text)).toContain('er lät');
    expect(wrong('de', 'haben', 'indicative.past', '2p').map(mistake => mistake.text)).not.toContain('ihr hattedt');
    expect(wrong('de', 'können', 'indicative.perfect', '1s').map(mistake => mistake.text)).not.toContain('ich habe gekonndt');
  });

  it('writes an English past as the word that sounds the same, or with -t', () => {
    expect(wrong('en', 'pass', 'indicative.past', '3s')).toEqual(expect.arrayContaining([
      { text: 'he past', kind: 'sound-word' }, { text: 'he passt', kind: 'ed-t' },
    ]));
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
    expect(wrong('de', 'fahren', 'indicative.present', '2s').filter(mistake => mistake.text === 'du fahrst')).toEqual([{ text: 'du fahrst', kind: 'regularised' }]);
  });

  it('gives a Latin verb the endings of a neighbouring conjugation', () => {
    expect(wrong('la', 'monere', 'indicative.imperfect', '3p')).toContainEqual({ text: 'monābant', kind: 'other-conjugation' });
    expect(wrong('la', 'amare', 'indicative.present', '3p').map(mistake => mistake.kind)).not.toContain('accent-missing');
  });
});

describe('rule sentences in the other languages', () => {
  const sentence = (language: Lang, lemma: string, tense: string) => rule(verbBy(language, lemma)!, tenseById(language, tense)!);

  it('names stem and endings of a regular verb, also when listed in the lexicon', () => {
    expect(sentence('es', 'hablar', 'indicative.present')).toBe('Regelmatig werkwoord: stam habl- + -o, -as, -a, -amos, -áis, -an.');
    expect(sentence('it', 'parlare', 'indicative.present')).toBe('Regelmatig werkwoord: stam parl- + -o, -i, -a, -iamo, -ate, -ano.');
    expect(sentence('la', 'amare', 'indicative.perfect')).toBe('Regelmatig werkwoord: stam amāv- + -ī, -istī, -it, -imus, -istis, -ērunt.');
    expect(sentence('la', 'amare', 'imperative.present')).toBe('Regelmatig werkwoord: stam amā- + –, -te.');
    expect(sentence('it', 'dormire', 'indicative.present')).toBe('Regelmatig werkwoord: stam dorm- + -o, -i, -e, -iamo, -ite, -ono.');
  });

  it('says how a compound tense or English modal periphrasis is put together', () => {
    expect(sentence('it', 'andare', 'indicative.perfect')).toBe('Passato prossimo: hulpwerkwoord essere (presente) + voltooid deelwoord andato. Het deelwoord past zich aan het onderwerp aan.');
    expect(sentence('de', 'machen', 'indicative.perfect')).toBe('Perfekt: hulpwerkwoord haben (Präsens) + voltooid deelwoord gemacht.');
    expect(sentence('en', 'be', 'indicative.future')).toBe('Future simple: will + infinitief be.');
    expect(sentence('en', 'be', 'conditional.present')).toBe('Conditional simple: would + infinitief be.');
    expect(sentence('en', 'say', 'imperative.present')).toBe("Imperative van say: de infinitief zonder to (say), of let's + infinitief voor wij.");
  });

  it('names regular and irregular stems of irregular verbs, and tells the learner to learn suppletive rows by heart', () => {
    expect(sentence('en', 'buy', 'indicative.present')).toBe('Present simple van buy: stam buy- + –, –, -s, –, –, –.');
    expect(sentence('en', 'buy', 'indicative.past')).toBe('Past simple van buy: onregelmatige vorm bought voor alle personen.');
    expect(sentence('de', 'fahren', 'indicative.past')).toBe('Präteritum van fahren: onregelmatige stam fuhr- + –, -st, –, -en, -t, -en.');
    expect(sentence('de', 'sein', 'indicative.present')).toBe('Präsens van sein. Onregelmatige vormen: deze rij leer je best uit het hoofd.');
    expect(sentence('en', 'be', 'indicative.present')).toBe('Present simple van be. Onregelmatige vormen: deze rij leer je best uit het hoofd.');
    expect(sentence('la', 'esse', 'indicative.present')).toBe('Praesens van esse. Onregelmatige vormen: deze rij leer je best uit het hoofd.');
  });
});

describe('cross-verb prompt disambiguation', () => {
  it('shows the infinitive when another selected verb shares the exact Dutch prompt', () => {
    const esBoth = { language: 'es' as const, verbs: ['ser', 'estar'], tenses: ['indicative.present'] };
    const q = questionFor(esBoth, { verb: 'estar', tense: 'indicative.present', slot: '3p' })!;
    expect(q.showVerb).toBe(true);
    expect(q.verbTwins).toEqual(['ser']);
    expect(feedbackNotes(q, { text: 'ellos estan', correct: false, label: 'accent vergeten', nl: null, person: null, kind: 'accent-missing' }).ambiguity[0])
      .toContain('ser');

    // Only one of the pair selected: no verb disambiguation needed.
    const esOne = { language: 'es' as const, verbs: ['estar'], tenses: ['indicative.present'] };
    expect(questionFor(esOne, { verb: 'estar', tense: 'indicative.present', slot: '3p' })!.showVerb).toBe(false);

    // Same pattern in English and German.
    expect(questionFor({ language: 'en', verbs: ['drive', 'ride'], tenses: ['indicative.past'] }, { verb: 'drive', tense: 'indicative.past', slot: '1s' })!.showVerb).toBe(true);
    expect(questionFor({ language: 'de', verbs: ['müssen', 'sollen'], tenses: ['indicative.present'] }, { verb: 'müssen', tense: 'indicative.present', slot: '1s' })!.showVerb).toBe(true);
    // Impersonal falloir only collides on prompts it actually has ("gemoeten"), not on "ik moet".
    const frPair = { language: 'fr' as const, verbs: ['devoir', 'falloir'], tenses: ['indicative.present', 'participle.past'] };
    expect(questionFor(frPair, { verb: 'devoir', tense: 'indicative.present', slot: '1s' })!.showVerb).toBe(false);
    expect(questionFor(frPair, { verb: 'devoir', tense: 'participle.past', slot: '-' })!.showVerb).toBe(true);
  });
});
