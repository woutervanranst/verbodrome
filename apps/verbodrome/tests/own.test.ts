import { describe, expect, it } from 'vitest';
import { setOwnVerbs, verbBy, verbsOf } from '../src/config/verbs';
import { checkOwnVerb, lemmaOf, parseDutch } from '../src/trainer/own';
import { makeQuestion } from '../src/trainer/question';
import { sanitize } from '../src/trainer/selection';

describe('the Dutch translation of a verb of your own', () => {
  it('finds the verb among the words around it', () => {
    expect(parseDutch('dansen')).toEqual({ infinitive: 'dansen' });
    expect(parseDutch(' Houden  van ')).toEqual({ infinitive: 'houden', tail: 'van' });
    expect(parseDutch('geboren worden')).toEqual({ infinitive: 'worden', complement: 'geboren' });
    expect(parseDutch('zich vergissen')).toEqual({ infinitive: 'vergissen', reflexive: true });
    expect(parseDutch('naar huis gaan')).toEqual({ infinitive: 'gaan', complement: 'naar huis' });
  });

  it('refuses what holds no Dutch verb', () => {
    expect(parseDutch('')).toBeNull();
    expect(parseDutch('xyz')).toBeNull();
    expect(parseDutch('van de')).toBeNull();
  });
});

describe('checking a verb before it is added', () => {
  it('tidies what was typed', () => {
    expect(lemmaOf('fr', '  Danser ')).toBe('danser');
    expect(lemmaOf('en', 'To Dance')).toBe('dance');
    expect(lemmaOf('fr', 'S’amuser')).toBe("s'amuser");
  });

  it('shows how a regular verb comes out, with its Dutch sentences', () => {
    const check = checkOwnVerb('fr', 'Danser ', 'dansen');
    expect(check).toEqual({
      status: 'ok', source: 'regular', verb: { lemma: 'danser', nl: { infinitive: 'dansen' } },
      preview: [['je danse', 'ik dans'], ['nous dansons', 'wij dansen'], ["j'ai dansé", 'ik heb gedanst']],
    });
    expect(checkOwnVerb('en', 'to dance', 'dansen')).toMatchObject({ status: 'ok', verb: { lemma: 'dance' }, preview: [['I dance', 'ik dans'], ['we dance', 'wij dansen'], ['I danced', 'ik danste']] });
    expect(checkOwnVerb('la', 'saltare', 'dansen')).toMatchObject({ status: 'ok', source: 'regular' });
  });

  it('says so when the engine knows the verb as an irregular one', () => {
    expect(checkOwnVerb('fr', 'résoudre', 'oplossen')).toMatchObject({ status: 'ok', source: 'lexicon', preview: [['je résous', 'ik los op'], ['nous résolvons', 'wij lossen op'], ["j'ai résolu", 'ik heb opgelost']] });
    expect(checkOwnVerb('de', 'schwellen', 'zwellen')).toMatchObject({ status: 'ok', source: 'lexicon' });
  });

  it('keeps fixed words of the translation in the sentence', () => {
    expect(checkOwnVerb('fr', 'adorer', 'houden van')).toMatchObject({ status: 'ok', preview: [["j'adore", 'ik houd van'], ['nous adorons', 'wij houden van'], ["j'ai adoré", 'ik heb gehouden van']] });
  });

  it('asks which of two Dutch verbs is meant, and takes the answer', () => {
    const check = checkOwnVerb('fr', 'empêcher', 'voorkomen');
    expect(check.status).toBe('choose');
    if (check.status !== 'choose') return;
    expect(check.readings.map(reading => [reading.label, reading.sample])).toEqual([['scheidbaar', 'ik kom voor'], ['onscheidbaar', 'ik voorkom']]);
    const chosen = checkOwnVerb('fr', 'empêcher', check.readings[1]!.nl);
    expect(chosen).toMatchObject({ status: 'ok', verb: { lemma: 'empêcher', nl: { infinitive: 'voorkomen', inseparablePrefix: 'voor' } }, preview: [["j'empêche", 'ik voorkom'], ['nous empêchons', 'wij voorkomen'], ["j'ai empêché", 'ik heb voorkomen']] });
  });

  it('refuses in Dutch what it cannot conjugate', () => {
    for (const [language, typed] of [['fr', 'dansé'], ['es', 'bailando'], ['it', 'ballato'], ['de', 'getanzt'], ['la', 'saltat'], ['en', 'to be going']] as const) {
      const check = checkOwnVerb(language, typed, 'dansen');
      expect(check.status, typed).toBe('refused');
      if (check.status === 'refused') expect(check.message, typed).toMatch(/herken ik niet als een werkwoord in het/);
    }
    expect(checkOwnVerb('fr', 'danser', 'xyz')).toMatchObject({ status: 'refused', message: expect.stringMatching(/Nederlands werkwoord/) });
    expect(checkOwnVerb('fr', '  ', 'dansen')).toMatchObject({ status: 'refused' });
  });

  it('points at a verb that is already in the list', () => {
    expect(checkOwnVerb('fr', 'Parler', 'spreken')).toEqual({ status: 'refused', message: '„parler” staat al in de lijst.' });
  });
});

describe('own verbs in the trainer', () => {
  it('can be asked like any other verb, and leave a stored selection when they are removed', () => {
    const check = checkOwnVerb('es', 'bailar', 'dansen');
    expect(check.status).toBe('ok');
    if (check.status !== 'ok') return;
    setOwnVerbs('es', [check.verb]);
    expect(verbBy('es', 'bailar')).toMatchObject({ own: true, level: 'extra' });
    expect(verbsOf('es').at(-1)?.lemma).toBe('bailar');
    const question = makeQuestion({ language: 'es', verbs: ['bailar'], tenses: ['indicative.present'] })!;
    expect(question.verb.lemma).toBe('bailar');
    expect(question.prompt).toMatch(/dans/);
    const stored = { verbs: ['bailar', 'ser'], tenses: ['indicative.present'] };
    expect(sanitize('es', stored)?.verbs).toEqual(['ser', 'bailar']);
    setOwnVerbs('es', []);
    expect(sanitize('es', stored)?.verbs).toEqual(['ser']);
    expect(sanitize('es', { verbs: ['bailar'], tenses: ['indicative.present'] })).toBeNull();
  });

  it('never shadows a verb of the list', () => {
    setOwnVerbs('fr', [{ lemma: 'parler', nl: { infinitive: 'praten' } }]);
    expect(verbBy('fr', 'parler')?.nl.infinitive).toBe('spreken');
    setOwnVerbs('fr', []);
  });
});
