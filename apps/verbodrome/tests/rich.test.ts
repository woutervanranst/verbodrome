import { describe, expect, it } from 'vitest';
import { tenseById } from '../src/config/tenses';
import type { Lang } from '../src/config/languages';
import { verbBy } from '../src/config/verbs';
import { recall } from '../src/trainer/coach';
import { explainForm } from '../src/trainer/explain';
import { formAt, verbForms } from '../src/trainer/forms';
import { ask, mark, pieces, plain } from '../src/trainer/rich';
import { rule } from '../src/trainer/rules';

/** The pieces of a sentence that are set as forms of the language. */
const forms = (text: string): string[] => pieces(text).filter(piece => piece.form).map(piece => piece.text);
const sentence = (language: Lang, lemma: string, tense: string): string => rule(verbBy(language, lemma)!, tenseById(language, tense)!);
const steps = (language: Lang, lemma: string, tense: string, slot: string): string[] =>
  explainForm(language, formAt(verbForms({ language, lemma }), tense, slot)!.form).flatMap(block => block.steps.map(step => step.text));

describe('the pieces of the language inside a Dutch sentence', () => {
  it('splits a sentence into Dutch and marked forms, in order', () => {
    const text = `Het voltooid deelwoord van ${mark('aller')} is ${mark('allé')}.`;
    expect(pieces(text).map(piece => [piece.text, piece.form])).toEqual([
      ['Het voltooid deelwoord van ', false], ['aller', true], [' is ', false], ['allé', true], ['.', false],
    ]);
    expect(plain(text)).toBe('Het voltooid deelwoord van aller is allé.');
    expect(pieces('Opnieuw juist.')).toEqual([{ text: 'Opnieuw juist.', form: false, asked: false }]);
    expect(mark('')).toBe('');
    expect(mark(null)).toBe('');
  });

  it('sets an ending or a stem the sentence spells out, with its hyphen', () => {
    expect(forms('Regelmatig werkwoord: stam cort- + -o, -as, -a, -amos, -áis, -an.')).toEqual(['cort-', '-o', '-as', '-a', '-amos', '-áis', '-an']);
    expect(forms('Werkwoorden op -ducir maken de indefinido met -duj-: zo.')).toEqual(['-ducir', '-duj-']);
    expect(forms('-ons hoort bij nous.')).toEqual(['-ons']);
    // A hyphen inside a Dutch compound is no affix, and neither is a dash for "no ending".
    expect(forms('Neem de nous-vorm van de Latijns-Amerikaanse yo-vorm, –, e → ie.')).toEqual([]);
    expect(forms('De -s van de tu-vorm valt weg bij -er-werkwoorden.')).toEqual(['-s', '-er']);
  });

  it('keeps the hyphen with the marked stem or ending it belongs to', () => {
    expect(forms(`Haal ${mark('-ar')} van ${mark('cortar')} af: de stam is ${mark('cort')}-.`)).toEqual(['-ar', 'cortar', 'cort-']);
    expect(forms(`${mark('beb')}- wordt ${mark('bib')}-: voeg -${mark('amos')} toe.`)).toEqual(['beb-', 'bib-', '-amos']);
  });
});

describe('what the feedback sets as forms', () => {
  it('marks the verb, its forms and its auxiliaries in a rule sentence', () => {
    expect(forms(sentence('es', 'cortar', 'indicative.present'))).toEqual(['cort-', '-o', '-as', '-a', '-amos', '-áis', '-an']);
    expect(forms(sentence('es', 'ser', 'indicative.present'))).toEqual(['ser']);
    expect(forms(sentence('fr', 'aller', 'indicative.perfect'))).toEqual(['être', 'allé', 'être']);
    expect(forms(sentence('fr', 'boire', 'indicative.imperfect'))).toEqual(['nous buvons', '-ons', 'buv-', '-ais', '-ais', '-ait', '-ions', '-iez', '-aient']);
    expect(forms(sentence('fr', 'parler', 'indicative.near_future'))).toEqual(['aller', 'parler']);
    expect(forms(sentence('de', 'machen', 'indicative.perfect'))).toEqual(['haben', 'gemacht']);
  });

  it('marks the ending of the asked person in a row of endings as what was asked', () => {
    const asked = (text: string): string[] => pieces(text).filter(piece => piece.asked).map(piece => piece.text);
    const said = (language: Lang, lemma: string, tense: string, slot: string): string => rule(verbBy(language, lemma)!, tenseById(language, tense)!, slot);
    expect(pieces(`stam ${mark('cort')}- + -o, ${ask('-an')}.`).map(piece => [piece.text, piece.form, piece.asked]))
      .toEqual([['stam ', false, false], ['cort-', true, false], [' + ', false, false], ['-o', true, false], [', ', false, false], ['-an', true, true], ['.', false, false]]);
    expect(asked(said('es', 'cortar', 'indicative.present', '3p'))).toEqual(['-an']);
    expect(asked(said('es', 'cortar', 'indicative.present', '1s'))).toEqual(['-o']);
    expect(asked(said('fr', 'parler', 'indicative.present', '1p'))).toEqual(['-ons']);
    expect(asked(said('fr', 'boire', 'indicative.imperfect', '2p'))).toEqual(['-iez']);
    expect(asked(said('fr', 'être', 'indicative.future', '3s'))).toEqual(['-a']);
    // Marking what was asked changes nothing of what the sentence says, and a sentence without a row of endings marks nothing.
    expect(plain(said('es', 'cortar', 'indicative.present', '3p'))).toBe(plain(sentence('es', 'cortar', 'indicative.present')));
    expect(asked(said('fr', 'aller', 'indicative.perfect', '1s'))).toEqual([]);
    expect(asked(sentence('es', 'cortar', 'indicative.present'))).toEqual([]);
  });

  it('marks what the engine filled into a step: the verb, the stem, the ending', () => {
    const cortan = steps('es', 'cortar', 'indicative.present', '3p');
    expect(cortan.map(plain)).toEqual(['Haal -ar van cortar af: de stam is cort-.', 'Presente: voeg -an toe aan cort-.']);
    expect(cortan.map(forms)).toEqual([['-ar', 'cortar', 'cort-'], ['-an', 'cort-']]);
    // In every language, whatever a step marks is part of its sentence, and nothing of the marking is left in the text.
    for (const [language, lemma] of [['fr', 'finir'], ['en', 'write'], ['de', 'fahren'], ['it', 'andare'], ['la', 'amare']] as const) {
      for (const tense of ['indicative.present', 'indicative.perfect']) {
        for (const step of steps(language, lemma, tense, '3s')) {
          expect(pieces(step).map(piece => piece.text).join(''), step).toBe(plain(step));
          expect(plain(step)).not.toMatch(/[\uE000\uE001]/u);
        }
      }
    }
  });

  it('marks the answers a repeated question quotes', () => {
    const review = { key: 'k', due: 0, stage: 0, misses: 1, pick: 'ellos han cortado', kind: 'tense:indicative.perfect' };
    const right = { text: 'ellos cortan', correct: true, label: '', nl: null, person: null, kind: '' };
    expect(forms(recall('es', review as never, right)!.text)).toEqual(['ellos han cortado']);
  });
});
