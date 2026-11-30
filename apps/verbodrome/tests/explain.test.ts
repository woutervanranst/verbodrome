import { describe, expect, it } from 'vitest';
import type { Lang } from '../src/config/languages';
import { explainForm } from '../src/trainer/explain';
import { formAt, verbForms } from '../src/trainer/forms';

const blocks = (language: Lang, lemma: string, tense: string, slot: string) =>
  explainForm(language, formAt(verbForms({ language, lemma }), tense, slot)!.form);

describe('how a form is built', () => {
  it('gives the steps of a simple form per word, in Dutch, without the step about the subject', () => {
    const [word, ...rest] = blocks('es', 'pedir', 'indicative.present', '1s');
    expect(rest).toEqual([]);
    expect(word!.word).toBe('pido');
    expect(word!.steps.map(step => [step.before, step.after])).toEqual([['pedir', 'ped'], ['ped', 'pid'], ['pid', 'pido']]);
    expect(word!.steps[1]!.text).toMatch(/klemtoon/);
  });

  it('keeps what is said about the whole phrase of a compound tense', () => {
    const all = blocks('it', 'andare', 'indicative.perfect', '1p');
    expect(all.map(block => block.word)).toEqual(['siamo', 'andati', null]);
    const whole = all.at(-1)!.steps.map(step => step.text);
    expect(whole).toHaveLength(2);
    expect(whole[0]).toMatch(/essere/);
    expect(whole.join(' ')).not.toMatch(/Onderwerp noi/);
  });

  it('has something to say in every language', () => {
    for (const [language, lemma] of [['fr', 'manger'], ['en', 'write'], ['de', 'fahren'], ['la', 'monere']] as const) {
      expect(blocks(language, lemma, 'indicative.present', '1s').length, language).toBeGreaterThan(0);
    }
  });

  it('uses learner-friendly Dutch wording instead of internal lexicon jargon', () => {
    const texts = [
      ...blocks('es', 'haber', 'indicative.simple_past', '2p'),
      ...blocks('it', 'andare', 'indicative.present', '1s'),
      ...blocks('la', 'esse', 'indicative.present', '1s'),
    ].flatMap(block => block.steps.map(step => step.text)).join(' ');
    expect(texts).not.toMatch(/lexicon|woordenlijst|woordenboek/i);
  });

  it('skips circular strip-and-readd steps on present infinitives across languages', () => {
    for (const [language, lemma] of [['fr', 'parler'], ['de', 'haben'], ['es', 'hablar'], ['la', 'amare']] as const) {
      expect(blocks(language, lemma, 'infinitive.present', '-'), `${language} ${lemma}`).toEqual([]);
    }
    // English keeps the non-circular step explaining "to" + bare infinitive.
    expect(blocks('en', 'walk', 'infinitive.present', '-').length).toBeGreaterThan(0);
  });
});
