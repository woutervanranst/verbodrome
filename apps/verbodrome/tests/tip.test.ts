import { describe, expect, it } from 'vitest';
import { mistakeLine, tipFor } from '../src/trainer/notes';
import { questionFor } from '../src/trainer/question';
import type { Option, Question } from '../src/trainer/question';
import { pieces, plain } from '../src/trainer/rich';
import { selectionForLevel } from '../src/trainer/selection';

const everything = selectionForLevel('fr', 'extra');
const asked = (verb: string, tense: string, slot: string): Question => questionFor(everything, { verb, tense, slot }, () => 0.5)!;
const tip = (question: Question, picked: Option): string => plain(tipFor(question, picked));
const wrong = (text: string, kind: string, person: string | null = null): Option => ({ text, correct: false, label: '', nl: null, person, kind });

describe('the tip after a first wrong answer', () => {
  it('says whose form the answer is', () => {
    expect(tip(asked('parler', 'indicative.present', '2s'), wrong('il parle', 'person', 'il')))
      .toBe('Dit is de vorm van il. Kijk wie het doet in de vraag.');
  });

  it('names a person without a pronoun in Dutch', () => {
    const latin = questionFor(selectionForLevel('la', 'g3'), { verb: 'tegere', tense: 'indicative.present', slot: '1s' }, () => 0.5)!;
    const person = '2e persoon enkelvoud';
    const text = tipFor(latin, wrong('tegis', 'person', person));
    expect(plain(text)).toBe('Dit is de vorm van de 2e persoon enkelvoud. Kijk wie het doet in de vraag.');
    expect(pieces(text).some(piece => piece.form)).toBe(false);
    expect(mistakeLine(wrong('tegis', 'person', person)).detail).toBe('vorm van de 2e persoon enkelvoud');
  });

  it('says which tense the answer is, and which tense the question asks', () => {
    expect(tip(asked('parler', 'indicative.imperfect', '1s'), wrong('je parle', 'tense:indicative.present')))
      .toBe('Dit is de présent. Je zoekt de imparfait.');
  });

  it('names a mistake of another kind', () => {
    expect(tip(asked('manger', 'indicative.present', '1p'), wrong('nous mangons', 'spelling')))
      .toBe('In je antwoord zit een fout: spelfout.');
  });

  it('never gives the right answer', () => {
    let checked = 0;
    for (const tense of everything.tenses) {
      for (const slot of ['1s', '2s', '3s', '1p', '2p', '3p', '-']) {
        const question = questionFor(everything, { verb: 'être', tense, slot }, () => 0.5);
        for (const option of question?.options.filter(item => !item.correct) ?? []) {
          expect(tip(question!, option), `${tense} ${slot} ${option.text}`).not.toContain(question!.correct);
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
});
