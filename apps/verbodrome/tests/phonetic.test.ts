import { describe, expect, it } from 'vitest';
import { LANGS } from '../src/config/languages';
import type { Lang } from '../src/config/languages';
import { verbsOf } from '../src/config/verbs';
import { mistakes } from '../src/trainer/distractors';
import { formAt, verbForms } from '../src/trainer/forms';
import { PHONETIC } from '../src/trainer/kinds';
import { damerauLevenshtein, distractorRank, phoneticKey, soundsAlike } from '../src/trainer/phonetic';
import { questionFor } from '../src/trainer/question';
import { buildReport } from '../src/trainer/report';
import type { Answer } from '../src/trainer/coach';

describe('damerauLevenshtein', () => {
  it('counts insertions, deletions, substitutions and adjacent transpositions as 1 edit', () => {
    expect(damerauLevenshtein('parle', 'parle')).toBe(0);
    expect(damerauLevenshtein('parle', 'parles')).toBe(1);
    expect(damerauLevenshtein('parle', 'palre')).toBe(1);
    expect(damerauLevenshtein('parlez', 'parliez')).toBe(1);
    expect(damerauLevenshtein('parlais', 'parlaient')).toBe(3);
  });
});

describe('Flemish-ear phonetic matching across all six languages', () => {
  it.each<[Lang, string, string]>([
    // French
    ['fr', 'je parle', 'je parles'],
    ['fr', 'je parle', 'je parlent'],
    ['fr', 'il parle', 'ils parlent'],
    ['fr', 'je parlais', 'je parlait'],
    ['fr', 'je parlais', 'je parlaient'],
    ['fr', 'je parlais', 'je parlai'],
    ['fr', 'je parlerai', 'je parlerais'],
    ['fr', "j'ai mangé", "j'ai manger"],
    ['fr', "j'ai mangé", "j'ai mangés"],
    ['fr', "j'ai mangé", "j'ai mangée"],
    ['fr', 'vous parlez', 'vous parler'],
    ['fr', 'vous parlez', 'vous parlé'],
    ['fr', 'parlez !', 'parler !'],
    ['fr', 'parle !', 'parles !'],
    ['fr', 'je pars', 'je parts'],
    ['fr', 'je peux', 'je peus'],
    ['fr', 'je veux', 'je veut'],
    ['fr', "j'ai écrit", "j'ai écris"],
    ['fr', "j'ai fait", "j'ai fais"],
    ['fr', "j'ai pris", "j'ai prit"],
    ['fr', "j'ai vu", "j'ai vue"],
    ['fr', "j'ai eu", "j'ai eus"],
    ['fr', 'il est', 'il ait'],
    ['fr', 'tu es', 'tu est'],
    ['fr', 'il a', 'il as'],
    ['fr', 'je faisais', 'je fesais'],
    // English
    ['en', 'he paid', 'he payed'],
    ['en', 'he tried', 'he tryed'],
    ['en', 'he walked', 'he walkt'],
    ['en', 'he stopped', 'he stopt'],
    ['en', 'he knew', 'he new'],
    ['en', 'he wrote', 'he rote'],
    ['en', 'he threw', 'he through'],
    ['en', 'he ate', 'he eight'],
    ['en', 'he bought', 'he baut'],
    // German
    ['de', 'ihr seid', 'ihr seit'],
    ['de', 'er wird', 'er wirt'],
    ['de', 'er gab', 'er gap'],
    ['de', 'du fährst', 'du färst'],
    ['de', 'er sieht', 'er siet'],
    ['de', 'wir gehen', 'wir geen'],
    ['de', 'er heißt', 'er heisst'],
    ['de', 'er isst', 'er ist'],
    ['de', 'er läuft', 'er leuft'],
    ['de', 'ich nähme', 'ich nehme'],
    // Spanish
    ['es', 'yo hablo', 'yo ablo'],
    ['es', 'él hizo', 'él izo'],
    ['es', 'yo estuve', 'yo estube'],
    ['es', 'yo voy', 'yo boy'],
    ['es', 'yo dije', 'yo dige'],
    ['es', 'yo empecé', 'yo empezé'],
    ['es', 'él leyó', 'él lelló'],
    // Italian
    ['it', 'io ho parlato', 'io o parlato'],
    ['it', 'loro hanno', 'loro anno'],
    ['it', 'io ho fatto', 'io ho fato'],
    ['it', 'io mangerò', 'io mangierò'],
    // Latin
    ['la', 'esse', 'ese'],
    ['la', 'possum', 'posum'],
    ['la', 'amavisse', 'amavise'],
    ['la', 'dixi', 'dicsi'],
    ['la', 'amatae', 'amate'],
  ])('matches %s homophones: %s ≈ %s', (language, a, b) => {
    expect(soundsAlike(language, a, b), `${phoneticKey(language, a)} vs ${phoneticKey(language, b)}`).toBe(true);
  });

  it.each<[Lang, string, string]>([
    // French non-homophones (critical false-positive guards)
    ['fr', "j'ai pris", "j'ai prise"],
    ['fr', "j'ai fait", "j'ai faite"],
    ['fr', "j'ai écrit", "j'ai écrite"],
    ['fr', 'il vient', 'il viennent'],
    ['fr', 'il ment', 'il mentent'],
    ['fr', 'il prend', 'il prennent'],
    ['fr', 'je parle', 'je parlais'],
    ['fr', 'nous parlons', 'nous parlions'],
    ['fr', 'vous parlez', 'vous parliez'],
    ['fr', 'ils parlent', 'ils parlont'],
    ['fr', 'il arrive', 'ils arrivent'],
    ['fr', "j'écris", 'je écris'],
    ['fr', "j'ai eu", "j'ai œuf"],
    ['fr', "j'ai mangé", "j'ai mange"],
    // English
    ['en', 'he sends', 'he sent'],
    ['en', 'he writes', 'he wrote'],
    ['en', 'he is writing', 'he is writting'],
    // German
    ['de', 'ich gehe', 'ich ging'],
    ['de', 'er liest', 'er lest'],
    // Spanish & Italian stress distinctions
    ['es', 'yo hablo', 'yo habló'],
    ['es', 'él hizo', 'él hico'],
    ['it', 'io parlo', 'io parlò'],
    ['it', 'io faccio', 'io facco'],
  ])('distinguishes %s non-homophones: %s ≠ %s', (language, a, b) => {
    expect(soundsAlike(language, a, b), `${phoneticKey(language, a)} vs ${phoneticKey(language, b)}`).toBe(false);
  });
});

describe('three-tier distractor ranking', () => {
  it('places exact homophones in Tier 0, near phonetic/spelling neighbours in Tier 1, and distant forms after', () => {
    expect(distractorRank('fr', 'je parle', 'je parlent')).toBe(0);
    expect(distractorRank('fr', 'je parle', 'je parlais')).toBe(1);
    expect(distractorRank('fr', 'nous parlons', 'nous parlions')).toBe(1);
    expect(distractorRank('fr', 'vous parlez', 'vous parliez')).toBe(1);
    expect(distractorRank('fr', 'je parle', "j'avais parlé")).toBeGreaterThan(1);

    expect(distractorRank('en', 'he wrote', 'he rote')).toBe(0);
    expect(distractorRank('en', 'he wrote', 'he write')).toBe(1);
    expect(distractorRank('en', 'he wrote', 'he has written')).toBeGreaterThan(1);

    expect(distractorRank('es', 'yo hablo', 'yo ablo')).toBe(0);
    expect(distractorRank('es', 'yo hablo', 'yo habló')).toBe(1);
  });

  it('prioritises homophones and near-homophones within multiple-choice pools while only badging exact homophones', () => {
    const selection = {
      language: 'fr' as const,
      verbs: ['parler'],
      tenses: [
        'indicative.present', 'indicative.imperfect', 'indicative.future',
        'conditional.present', 'indicative.perfect', 'indicative.pluperfect', 'subjunctive.present',
      ],
    };
    const question = questionFor(selection, { verb: 'parler', tense: 'indicative.present', slot: '1s' }, () => 0.42)!;
    const wrong = question.options.filter(option => !option.correct);
    const texts = wrong.map(option => option.text);

    // All three exact homophone other-person forms fit the 3 otherPersons slots and must be present.
    expect(texts).toContain('je parles');
    expect(texts).toContain('je parlent');
    // Near-homophone tense "je parlais" (Tier 1) outranks distant compound "j'avais parlé" in otherTenses.
    expect(texts).toContain('je parlais');

    // Only exact homophones receive `phonetic: true`; Tier 1 near-neighbours like "je parlais" do not.
    expect(wrong.find(option => option.text === 'je parles')?.phonetic).toBe(true);
    expect(wrong.find(option => option.text === 'je parlent')?.phonetic).toBe(true);
    expect(wrong.find(option => option.text === 'je parlais')?.phonetic).toBeUndefined();
    expect(question.options.find(option => option.correct)?.phonetic).toBeUndefined();
  });
});

describe('phonetic traps and report category', () => {
  it('generates phonetic traps across all six languages', () => {
    const traps = (language: Lang, lemma: string, tense: string, slot: string) => {
      const verb = verbsOf(language).find(candidate => candidate.lemma === lemma)!;
      const forms = verbForms(verb);
      return mistakes(forms, formAt(forms, tense, slot)!);
    };
    expect(traps('fr', 'manger', 'indicative.perfect', '1s')).toContainEqual({ text: "j'ai mangés", kind: PHONETIC });
    expect(traps('en', 'write', 'indicative.past', '3s')).toContainEqual({ text: 'he rote', kind: PHONETIC });
    expect(traps('de', 'gehen', 'indicative.present', '1p')).toContainEqual({ text: 'wir geen', kind: PHONETIC });
    expect(traps('es', 'hablar', 'indicative.present', '1s')).toContainEqual({ text: 'yo ablo', kind: PHONETIC });
    expect(traps('it', 'parlare', 'indicative.perfect', '1s')).toContainEqual({ text: 'io o parlato', kind: PHONETIC });
    expect(traps('la', 'esse', 'infinitive.present', '-')).toContainEqual({ text: 'ese', kind: PHONETIC });
  });

  it('never generates a phonetic trap that is an accepted spelling of the target', () => {
    for (const language of LANGS) {
      for (const verb of verbsOf(language).slice(0, 8)) {
        const forms = verbForms(verb);
        for (const form of forms.all) {
          const accepted = new Set(form.accepted);
          for (const made of mistakes(forms, form)) {
            expect(accepted.has(made.text), `${language} ${verb.lemma} ${form.tense.id} ${form.slot}: ${made.text}`).toBe(false);
          }
        }
      }
    }
  });

  it('counts pure phonetic traps under "klinkt hetzelfde" in the report without hijacking tense or person mistakes', () => {
    const answers: Answer[] = [
      { at: 1, verb: 'parler', tense: 'indicative.perfect', slot: '1s', ok: false, pick: "j'ai parlés", want: "j'ai parlé", kind: PHONETIC },
      { at: 2, verb: 'parler', tense: 'indicative.present', slot: '1s', ok: false, pick: 'je parlent', want: 'je parle', kind: 'person' },
      { at: 3, verb: 'parler', tense: 'indicative.future', slot: '1s', ok: false, pick: 'je parlerais', want: 'je parlerai', kind: 'tense:conditional.present' },
    ];
    const selection = {
      language: 'fr' as const,
      verbs: ['parler'],
      tenses: ['indicative.present', 'indicative.perfect', 'indicative.future', 'conditional.present'],
    };
    const report = buildReport({ count: 3, answers, reviews: [] }, selection, 100);
    const categories = report.mistakes.map(({ category, count }) => ({ category, count }));
    expect(categories).toContainEqual({ category: 'klinkt hetzelfde', count: 1 });
    expect(categories).toContainEqual({ category: 'verkeerde persoon', count: 1 });
    expect(categories).toContainEqual({ category: 'verkeerde tijd', count: 1 });
  });
});
