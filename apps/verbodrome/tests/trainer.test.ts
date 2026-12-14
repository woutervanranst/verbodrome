import { describe, expect, it } from 'vitest';
import type { Level } from '../src/config/levels';
import { tenseById as tenseIn, tensesOf } from '../src/config/tenses';
import { verbBy, verbsOf } from '../src/config/verbs';
import { diff, subjectLength } from '../src/trainer/diff';
import { mistakes } from '../src/trainer/distractors';
import * as forms from '../src/trainer/forms';
import { formAt } from '../src/trainer/forms';
import { dutchPrompt } from '../src/trainer/prompt';
import * as questions from '../src/trainer/question';
import { askable, inPerson } from '../src/trainer/question';
import type { Question, Random } from '../src/trainer/question';
import { plain } from '../src/trainer/rich';
import { soundsAlike } from '../src/trainer/sound';
import { rule as markedRule } from '../src/trainer/rules';
import { applyAnswer } from '../src/trainer/score';
import * as selections from '../src/trainer/selection';

/** The rule sentence as the learner reads it; which of its words are set as forms is tested with the marks. */
const rule = (...args: Parameters<typeof markedRule>): string => plain(markedRule(...args));

// These tests are about French: the same calls as the trainer makes, with the language filled in.
const TENSES = tensesOf('fr');
const VERBS = verbsOf('fr');
const tenseById = (id: string) => tenseIn('fr', id);
const verbForms = (lemma: string) => forms.verbForms({ language: 'fr', lemma });
const exampleOf = (lemma: string, id: string) => forms.exampleOf('fr', lemma, id);
const tensesForLevel = (level: Level) => selections.tensesForLevel('fr', level);
const verbsForLevel = (level: Level) => selections.verbsForLevel('fr', level);
const selectionForLevel = (level: Level) => selections.selectionForLevel('fr', level);
const matchingLevel = (ids: readonly string[], forLevel: (level: Level) => string[]) => selections.matchingLevel('fr', ids, (_language, level) => forLevel(level));
const sanitize = (value: unknown) => selections.sanitize('fr', value);
type Choice = { readonly verbs: readonly string[]; readonly tenses: readonly string[] };
const makeQuestion = (selection: Choice, previous: Question | null = null, random?: Random) =>
  questions.makeQuestion({ language: 'fr', ...selection }, previous, random);
const questionFor = (selection: Choice, item: { verb: string; tense: string; slot: string }, random?: Random) =>
  questions.questionFor({ language: 'fr', ...selection }, item, random);

const verb = (fr: string) => verbBy('fr', fr)!;
const tense = (id: string) => tenseById(id)!;
const prompt = (fr: string, id: string, slot: string) => dutchPrompt(verb(fr), tense(id), slot);

/** Deterministic pseudo-random generator so failures are reproducible. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('configuration', () => {
  it('covers every engine tense and has no duplicate verbs', () => {
    expect(TENSES).toHaveLength(25);
    expect(new Set(VERBS.map(v => v.lemma)).size).toBe(VERBS.length);
    expect(VERBS.length).toBeGreaterThanOrEqual(84);
  });

  it('places tenses at the level where Flemish schools introduce them', () => {
    expect(tensesForLevel('lager')).toEqual(expect.arrayContaining(['indicative.present', 'indicative.perfect', 'indicative.near_future']));
    expect(tensesForLevel('lager')).toHaveLength(3);
    expect(tensesForLevel('g1')).toEqual(expect.arrayContaining(['indicative.perfect', 'indicative.imperfect', 'indicative.recent_past']));
    expect(tensesForLevel('g1')).not.toContain('indicative.future');
    expect(tensesForLevel('g2')).toEqual(expect.arrayContaining(['indicative.future', 'conditional.present', 'indicative.pluperfect']));
    expect(tensesForLevel('g2')).not.toContain('gerund.present');
    expect(tensesForLevel('g3')).toEqual(expect.arrayContaining(['gerund.present', 'participle.present', 'subjunctive.present']));
    expect(tensesForLevel('g3')).toHaveLength(15);
    expect(tensesForLevel('g3')).not.toContain('subjunctive.imperfect');
  });

  it('treats Extra as the level above the 3e graad: it selects everything', () => {
    expect(tensesForLevel('extra')).toHaveLength(25);
    expect(verbsForLevel('extra')).toHaveLength(VERBS.length);
    expect(matchingLevel(TENSES.map(t => t.id), tensesForLevel)).toBe('extra');
  });

  it('orders tenses along the time axis, from furthest past to future', () => {
    const order = TENSES.map(t => t.id);
    const at = (id: string) => order.indexOf(id);
    expect(at('indicative.pluperfect')).toBeLessThan(at('indicative.imperfect'));
    expect(at('indicative.imperfect')).toBeLessThan(at('indicative.perfect'));
    expect(at('indicative.recent_past')).toBeLessThan(at('indicative.present'));
    expect(at('indicative.present')).toBeLessThan(at('indicative.near_future'));
    expect(at('indicative.near_future')).toBeLessThan(at('indicative.future'));
    expect(tensesForLevel('g1')).toEqual(['indicative.imperfect', 'indicative.perfect', 'indicative.recent_past', 'indicative.present', 'imperative.present', 'indicative.near_future']);
    expect(tenseById('indicative.pluperfect')?.era).toBe('voorverleden');
    expect(tenseById('indicative.near_future')?.era).toBe('straks');
  });

  it('illustrates every tense with an example form', () => {
    expect(exampleOf('parler', 'indicative.imperfect')).toBe('je parlais');
    expect(exampleOf('parler', 'imperative.present')).toBe('parle !');
    expect(exampleOf('parler', 'gerund.present')).toBe('en parlant');
    for (const t of TENSES) expect(exampleOf('parler', t.id), t.id).not.toBeNull();
  });

  it('keeps quick-picks cumulative and leaves rare verbs out', () => {
    expect(verbsForLevel('g1')).toEqual(expect.arrayContaining(verbsForLevel('lager')));
    expect(verbsForLevel('g3')).not.toContain('gésir');
    expect(matchingLevel(tensesForLevel('g2'), tensesForLevel)).toBe('g2');
    expect(matchingLevel(['indicative.present', 'indicative.future'], tensesForLevel)).toBeNull();
  });

  it('drops unknown ids from a stored selection', () => {
    expect(sanitize({ verbs: ['être', 'nope'], tenses: ['indicative.present', 'x.y'] }))
      .toEqual({ language: 'fr', verbs: ['être'], tenses: ['indicative.present'] });
    expect(sanitize({ verbs: [], tenses: ['indicative.present'] })).toBeNull();
    expect(sanitize('garbage')).toBeNull();
  });
});

describe('forms come from conjugation-engine', () => {
  it('conjugates every configured verb and gives each askable form a Dutch prompt', () => {
    const withoutPrompt: string[] = [];
    for (const v of VERBS) {
      const forms = verbForms(v.lemma);
      expect(forms.all.length, v.lemma).toBeGreaterThan(0);
      for (const form of forms.all) {
        if (dutchPrompt(v, form.tense, form.slot) === null) withoutPrompt.push(`${v.lemma} ${form.tense.id} ${form.slot}`);
      }
    }
    // Dutch "moeten" has no imperative, so "dois !" / "devez !" cannot be prompted and are never asked.
    expect(withoutPrompt).toEqual(['devoir imperative.present 2s', 'devoir imperative.present 2p']);
  });

  it('shows imperatives as commands and elides like French does', () => {
    const etre = verbForms('être');
    expect(formAt(etre, 'imperative.present', '2s')?.text).toBe('sois !');
    expect(formAt(etre, 'indicative.perfect', '1s')?.text).toBe("j'ai été");
    expect(formAt(etre, 'subjunctive.present', '3s')?.text).toBe("qu'il soit");
    expect(formAt(verbForms('aller'), 'indicative.perfect', '1p')?.text).toBe('nous sommes allés');
  });

  it('keeps accepted variants together so they are never offered as wrong answers', () => {
    expect(formAt(verbForms('payer'), 'indicative.present', '1s')?.accepted).toEqual(['je paie', 'je paye']);
  });

  it('restricts impersonal verbs to the forms the engine reports', () => {
    const falloir = verbForms('falloir');
    expect(falloir.impersonal).toBe(true);
    expect(falloir.byTense.get('indicative.present')?.map(f => f.text)).toEqual(['il faut']);
  });
});

describe('Dutch prompts', () => {
  it('uses the engine for tenses Dutch shares with French', () => {
    expect(prompt('être', 'indicative.future', '1s')).toBe('ik zal zijn');
    expect(prompt('compter', 'indicative.present', '1s')).toBe('ik tel');
    expect(prompt('boire', 'indicative.imperfect', '2p')).toBe('jullie dronken');
    expect(prompt('partir', 'indicative.perfect', '1s')).toBe('ik ben vertrokken');
    expect(prompt('aller', 'conditional.present', '3p')).toBe('zij zouden gaan');
  });

  it('composes the tenses Dutch has no direct counterpart for', () => {
    expect(prompt('manger', 'indicative.near_future', '1s')).toBe('ik ga eten');
    expect(prompt('manger', 'indicative.recent_past', '3s')).toBe('hij heeft net gegeten');
    expect(prompt('être', 'subjunctive.present', '1s')).toBe('…dat ik ben');
    expect(prompt('manger', 'subjunctive.past', '1s')).toBe('…dat ik gegeten heb');
    expect(prompt('être', 'imperative.present', '2s')).toBe('wees! (jij)');
    expect(prompt('être', 'imperative.present', '1p')).toBe('laten we zijn!');
    expect(prompt('être', 'imperative.present', '2p')).toBe('wees! (jullie)');
    expect(prompt('manger', 'gerund.present', '-')).toBe('al etend');
    expect(prompt('manger', 'infinitive.past', '-')).toBe('gegeten hebben');
  });

  it('handles separable verbs, complements and impersonal subjects', () => {
    expect(prompt('rendre', 'indicative.present', '1s')).toBe('ik geef terug');
    expect(prompt('rendre', 'subjunctive.present', '1s')).toBe('…dat ik teruggeef');
    expect(prompt('naître', 'indicative.future', '1s')).toBe('ik zal geboren worden');
    expect(prompt('falloir', 'indicative.present', '3s')).toBe('het moet');
    expect(prompt('pleuvoir', 'indicative.imperfect', '3s')).toBe('het regende');
  });

  it('keeps a fixed tail word after the verb (houden van)', () => {
    expect(prompt('aimer', 'indicative.present', '1s')).toBe('ik houd van');
    expect(prompt('aimer', 'indicative.perfect', '3s')).toBe('hij heeft gehouden van');
    expect(prompt('aimer', 'indicative.future', '1p')).toBe('wij zullen houden van');
    expect(prompt('aimer', 'imperative.present', '2s')).toBe('houd van! (jij)');
    expect(prompt('aimer', 'imperative.present', '1p')).toBe('laten we houden van!');
  });
});

describe('wrong answers', () => {
  const wrong = (fr: string, id: string, slot: string) => {
    const forms = verbForms(fr);
    return mistakes(forms, formAt(forms, id, slot)!);
  };

  it('swaps the auxiliary and keeps elision natural', () => {
    expect(wrong('aller', 'indicative.perfect', '1s')).toContainEqual({ text: "j'ai allé", kind: 'auxiliary' });
    expect(wrong('faire', 'indicative.perfect', '1s')).toContainEqual({ text: 'je suis fait', kind: 'auxiliary' });
    expect(wrong('manger', 'indicative.perfect', '1s')).toContainEqual({ text: "j'ai manger", kind: 'infinitive-for-participle' });
  });

  it('regularises irregular future stems and uses the indicative after que', () => {
    expect(wrong('être', 'indicative.future', '1s')).toContainEqual({ text: "j'êtrai", kind: 'stem' });
    expect(wrong('aller', 'conditional.present', '2s')).toContainEqual({ text: 'tu allerais', kind: 'stem' });
    expect(wrong('être', 'subjunctive.present', '1s')).toContainEqual({ text: 'que je suis', kind: 'indicative-after-que' });
    expect(wrong('faire', 'indicative.near_future', '1s')).toContainEqual({ text: 'je vais fait', kind: 'participle-for-infinitive' });
  });

  it('offers subjectless look-alikes for the imperative', () => {
    expect(wrong('manger', 'imperative.present', '2s')).toContainEqual({ text: 'manges !', kind: 'present-without-subject' });
    expect(wrong('être', 'imperative.present', '2p').map(m => m.text)).toContain('êtes !');
  });

  it('never offers the feminine twin of the right answer as a wrong card', () => {
    const selection = { verbs: ['aller', 'venir'], tenses: tensesForLevel('g3') };
    for (const [fr, feminine] of [['aller', 'je suis allée'], ['venir', 'je suis venue']] as const) {
      for (let draw = 0; draw < 50; draw++) {
        const question = questionFor(selection, { verb: fr, tense: 'indicative.perfect', slot: '1s' }, seeded(draw))!;
        expect(question.options.filter(option => !option.correct).map(option => option.text), `${fr} draw ${draw}`).not.toContain(feminine);
      }
    }
  });

  it('never proposes an accepted spelling as a mistake', () => {
    for (const v of VERBS) {
      const forms = verbForms(v.lemma);
      for (const form of forms.all) {
        for (const mistake of mistakes(forms, form)) expect(form.accepted, `${v.lemma} ${form.text}`).not.toContain(mistake.text);
      }
    }
  });
});

describe('sound-alike mistakes', () => {
  const made = (lemma: string, tense: string, slot: string) => { const f = verbForms(lemma); return mistakes(f, formAt(f, tense, slot)!); };

  it('respells the verb the way it sounds', () => {
    expect(made('parler', 'indicative.present', '2p')).toEqual(expect.arrayContaining([{ text: 'vous parler', kind: 'ending' }]));
    expect(made('parler', 'indicative.perfect', '1s')).toEqual(expect.arrayContaining([
      { text: "j'ai parlez", kind: 'ending' }, { text: "j'ai parler", kind: 'infinitive-for-participle' },
    ]));
  });

  it('never makes up a respelling that does not sound the same', () => {
    expect(made('sentir', 'indicative.present', '3s').map(m => m.text)).not.toContain('il se');
    expect(made('venir', 'indicative.present', '3s').map(m => m.text).filter(t => /^il vies?$/.test(t))).toEqual([]);
  });

  it('adds -ent after i or u only to a verb in the third person plural', () => {
    expect(made('finir', 'indicative.present', '3s').map(m => m.text)).not.toContain('il finient');
    expect(made('partir', 'indicative.perfect', '1s').map(m => m.text)).not.toContain('je suis partient');
    expect(made('finir', 'indicative.perfect', '3p').map(m => m.text)).not.toContain('ils ont finient');
  });

  it('makes no -ai after c or g: "j\'ai mangai" would not sound like mangé', () => {
    expect(made('manger', 'indicative.perfect', '1s').map(m => m.text)).not.toContain("j'ai mangai");
    expect(made('placer', 'indicative.present', '2p').map(m => m.text)).not.toContain('vous placai');
  });

  it('lets only a past participle agree: no "vous parlées" or "vous avées parlé"', () => {
    const texts = [...made('parler', 'indicative.present', '2p'), ...made('parler', 'indicative.perfect', '2p')].map(m => m.text);
    const agreeing = ['vous parlée', 'vous parlés', 'vous parlées', 'vous avée parlé', 'vous avés parlé', 'vous avées parlé'];
    expect(texts.filter(t => agreeing.includes(t))).toEqual([]);
    expect(made('parler', 'indicative.perfect', '1s').map(m => m.text)).toEqual(expect.arrayContaining(["j'ai parlée", "j'ai parlés"]));
  });
});

describe('sound-alike cards', () => {
  const sel = { verbs: ['parler'], tenses: ['indicative.present', 'indicative.imperfect', 'indicative.perfect'] };
  const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
  const ask = (tense: string, slot: string, seed: number, choice: Choice = sel) => questionFor(choice, { verb: 'parler', tense, slot }, seeded(seed))!;
  const wrong = (question: Question) => question.options.filter(option => !option.correct);
  // Many tenses: other tenses and persons fill most cards unless sound-alikes are put forward.
  const g2 = () => ({ ...selectionForLevel('g2'), verbs: ['parler'] });

  it('puts three sound-alike cards forward when there are enough', () => {
    const target = formAt(verbForms('parler'), 'indicative.present', '2p')!;
    for (const seed of seeds) {
      expect(wrong(ask('indicative.present', '2p', seed, g2())).filter(option => soundsAlike('fr', option.text, target)).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('offers every sound-alike real form when there are fewer', () => {
    for (const seed of seeds) expect(ask('indicative.present', '1s', seed, g2()).options.map(o => o.text)).toEqual(expect.arrayContaining(['je parles', 'je parlent']));
  });

  it('never adds a hidden tense with the same Dutch sentence', () => {
    for (const seed of seeds) expect(ask('indicative.imperfect', '1s', seed).options.map(o => o.text)).not.toContain('je parlai');
  });

  it("stays within the pupil's level", () => {
    const lager = { ...selectionForLevel('lager'), verbs: ['parler'] };
    for (const seed of seeds) {
      expect(ask('indicative.present', '1s', seed, lager).options.filter(o => /passé simple|subjonctif/.test(o.label))).toEqual([]);
    }
  });

  it("keeps made-up cards that are real forms within the pupil's level", () => {
    // At the Italian start level the passato remoto and the condizionale are not taught yet.
    const selection = { ...selections.selectionForLevel('it', 'g3'), verbs: ['mangiare', 'parlare'] };
    for (const seed of seeds) {
      const texts = (verb: string, tense: string) => questions.questionFor(selection, { verb, tense, slot: '1p' }, seeded(seed))!.options.map(option => option.text);
      expect(texts('mangiare', 'indicative.present')).not.toContain('noi mangiammo');
      expect(texts('parlare', 'indicative.future')).not.toContain('noi parleremmo');
    }
  });

  it('still builds a small set of cards', () => {
    const question = questions.questionFor({ language: 'fr', ...sel }, { verb: 'parler', tense: 'indicative.present', slot: '2p' }, seeded(1), 4)!;
    expect(new Set(question.options.map(o => o.text)).size).toBe(4);
    expect(question.options.filter(o => o.correct)).toHaveLength(1);
  });
});

describe('questions', () => {
  it('builds ten unique options with exactly one correct answer, for every level', () => {
    for (const level of ['lager', 'g1', 'g2', 'g3'] as const) {
      const selection = selectionForLevel(level);
      const random = seeded(level.length * 7919);
      let previous: Question | null = null;
      for (let i = 0; i < 150; i++) {
        const question: Question = makeQuestion(selection, previous, random)!;
        expect(question).not.toBeNull();
        expect(selection.tenses).toContain(question.tense.id);
        expect(selection.verbs).toContain(question.verb.lemma);
        const texts = question.options.map(option => option.text);
        expect(new Set(texts).size, question.correct).toBe(texts.length);
        expect(question.options.filter(option => option.correct).map(option => option.text)).toEqual([question.correct]);
        expect(texts.length, `${question.verb.lemma} ${question.tense.id}`).toBe(10);
        if (previous) {
          expect(`${question.verb.lemma}|${question.tense.id}|${question.slot}`)
            .not.toBe(`${previous.verb.lemma}|${previous.tense.id}|${previous.slot}`);
        }
        previous = question;
      }
    }
  });

  it('can ask every verb in every tense without failing, and always offers a choice', () => {
    const random = seeded(42);
    for (const v of VERBS) {
      for (const t of TENSES) {
        if (!askable(v, new Set([t.id])).length) continue;
        const question = makeQuestion({ verbs: [v.lemma], tenses: [t.id] }, null, random)!;
        expect(question.options.length, `${v.lemma} ${t.id}`).toBeGreaterThanOrEqual(4);
        expect(question.options.every(option => option.text.length > 0)).toBe(true);
      }
    }
  });

  it('labels real distractors with their tense and Dutch meaning, and mistakes with their kind', () => {
    const question = makeQuestion({ verbs: ['boire'], tenses: ['indicative.present'] }, null, seeded(3))!;
    for (const option of question.options.filter(o => !o.correct)) {
      expect(option.label).not.toBe('');
      if (option.nl) expect(option.label).toMatch(/ · |participe|infinitif|gérondif/);
    }
  });

  it('shows the tense only when the Dutch prompt is ambiguous within the selection', () => {
    const ask = (tenses: string[]) => {
      const random = seeded(11);
      let question;
      do { question = makeQuestion({ verbs: ['être'], tenses }, null, random)!; }
      while (question.tense.id !== 'indicative.imperfect');
      return question;
    };
    expect(ask(['indicative.imperfect', 'indicative.present']).showTense).toBe(false);
    const ambiguous = ask(['indicative.imperfect', 'indicative.simple_past']);
    expect(ambiguous.showTense).toBe(true);
    expect(ambiguous.prompt).toMatch(/was|waren/);
  });

  it('never offers a real form with the same Dutch meaning as a wrong answer when the tense is hidden', () => {
    const random = seeded(5);
    for (let i = 0; i < 300; i++) {
      const question = makeQuestion(selectionForLevel('g3'), null, random)!;
      if (question.showTense) continue;
      for (const option of question.options.filter(o => !o.correct)) expect(option.nl, `${question.correct} / ${option.text}`).not.toBe(question.prompt);
    }
  });

  it('says another person\'s form with the asked subject', () => {
    const partir = verbForms('partir'), aimer = verbForms('aimer'), mefier = verbForms('se méfier');
    expect(inPerson(partir, formAt(partir, 'indicative.present', '3p')!, '1s')).toBe('je partent');
    expect(inPerson(aimer, formAt(aimer, 'indicative.present', '1p')!, '1s')).toBe("j'aimons");
    expect(inPerson(aimer, formAt(aimer, 'indicative.perfect', '1s')!, '1p')).toBe('nous ai aimé');
    expect(inPerson(partir, formAt(partir, 'subjunctive.present', '1p')!, '3s')).toBe("qu'il partions");
    expect(inPerson(mefier, formAt(mefier, 'indicative.present', '2p')!, '1s')).toBe('je me méfiez');
  });

  it('never gives the answer away through the subject: every option keeps the asked person', () => {
    const pronoun = /^(?:que |qu')?(j'|je |tu |il |elle |on |nous |vous |ils |elles )/;
    const random = seeded(11);
    for (const level of ['g1', 'g3', 'extra'] as const) {
      const selection = selectionForLevel(level);
      let last: Question | null = null;
      for (let round = 0; round < 300; round++) {
        const question: Question = makeQuestion(selection, last, random)!;
        last = question;
        const asked = pronoun.exec(question.correct)?.[1]?.replace("j'", 'je ');
        if (!asked) continue;
        for (const option of question.options) {
          const said = pronoun.exec(option.text)?.[1]?.replace("j'", 'je ');
          if (said) expect(`${option.text} ← ${said}`).toBe(`${option.text} ← ${asked}`);
        }
      }
    }
  });

  it('prefers distractors from the tenses being practised', () => {
    const random = seeded(8);
    for (let i = 0; i < 50; i++) {
      const question = makeQuestion({ verbs: ['finir'], tenses: tensesForLevel('g1') }, null, random)!;
      const labels = question.options.filter(o => !o.correct && o.nl).map(o => o.label);
      expect(labels.some(label => /subjonctif|antérieur|passé simple/.test(label)), labels.join(' | ')).toBe(false);
    }
  });

  it('never asks a tense that is excluded for a verb', () => {
    expect(verb('aller').exclude).toEqual(['indicative.near_future']);
    expect(makeQuestion({ verbs: ['aller'], tenses: ['indicative.near_future'] })).toBeNull();
    expect(makeQuestion({ verbs: ['naître'], tenses: ['indicative.perfect'] })).toBeNull();
    expect(askable(verb('aller'), new Set(['indicative.near_future', 'indicative.present'])).map(f => f.tense.id))
      .toEqual(Array(6).fill('indicative.present'));
    const random = seeded(21);
    for (let i = 0; i < 200; i++) {
      const question = makeQuestion({ verbs: ['aller', 'naître'], tenses: tensesForLevel('g2') }, null, random)!;
      expect(`${question.verb.lemma} ${question.tense.id}`).not.toMatch(/aller indicative\.near_future|naître indicative\.perfect/);
    }
  });

  it('returns null for a selection with nothing to ask', () => {
    expect(makeQuestion({ verbs: ['falloir'], tenses: ['imperative.present'] })).toBeNull();
    expect(makeQuestion({ verbs: [], tenses: ['indicative.present'] })).toBeNull();
  });
});

describe('feedback helpers', () => {
  it('highlights only the differing middle, and not when the subject already differs', () => {
    expect(diff('vous buviez', 'vous buvez', subjectLength('vous buviez', true))).toEqual(['vous buv', 'i', 'ez']);
    expect(diff("j'ai été", 'je suis été', subjectLength("j'ai été", true))).toEqual(["j'ai été", '', '']);
    expect(diff('nous allons', null)).toEqual(['nous allons', '', '']);
    // An answer that is the right one with something left out has no wrong letter: the word it is missing from is marked, not the subject.
    const marked = (a: string, b: string) => diff(a, b, subjectLength(a, true));
    expect(marked('je ris', 'je rirais')).toEqual(['je ', 'ris', '']);
    expect(marked('je rirais', 'je ris')).toEqual(['je ri', 'rai', 's']);
    expect(marked('tu parle', 'tu parles')).toEqual(['tu ', 'parle', '']);
    expect(marked('nous allés', 'nous sommes allés')).toEqual(['nous ', 'allés', '']);
    expect(marked("j'ai", "j'aurai")).toEqual(["j'", 'ai', '']);
    expect(diff('ellos corta', 'ellos cortan')).toEqual(['ellos ', 'corta', '']);
    expect(diff('parle !', 'parlez !')).toEqual(['', 'parle', ' !']);
    expect(subjectLength("qu'il soit", true)).toBe(6);
    expect(subjectLength('mangeant', false)).toBe(0);
  });

  it('highlights an accent slip on the first letter of a form without subject, but not a whole different word', () => {
    expect(diff('ecris !', 'écris !')).toEqual(['', 'e', 'cris !']);
    expect(diff('écris !', 'ecris !')).toEqual(['', 'é', 'cris !']);
    expect(diff('parlant', 'ayant parlé')).toEqual(['parlant', '', '']);
  });

  it('explains formation with stems read from the engine', () => {
    expect(rule(verb('être'), tense('indicative.future'))).toBe('Onregelmatige stam ser- + -ai, -as, -a, -ons, -ez, -ont.');
    expect(rule(verb('parler'), tense('indicative.future'))).toContain('Neem de infinitief (parler)');
    expect(rule(verb('boire'), tense('indicative.imperfect'))).toContain('nous buvons');
    expect(rule(verb('être'), tense('indicative.imperfect'))).toContain('Uitzondering: stam ét-');
    expect(rule(verb('aller'), tense('indicative.perfect'))).toBe('Hulpwerkwoord être in de présent + voltooid deelwoord allé. Met être past het deelwoord zich aan het onderwerp aan.');
    expect(rule(verb('parler'), tense('indicative.present'))).toContain('stam parl-');
    // Stem-changing -er verbs in the lexicon still get the -er present rule and tu-only imperative note.
    expect(rule(verb('envoyer'), tense('indicative.present'))).toContain('Regelmatig werkwoord op -er');
    expect(rule(verb('jeter'), tense('indicative.present'))).toContain('Regelmatig werkwoord op -er');
    expect(rule(verb('envoyer'), tense('imperative.present'), '2s')).toContain('tu-vorm');
    expect(rule(verb('envoyer'), tense('imperative.present'), '2p')).not.toContain('tu-vorm');
    expect(rule(verb('parler'), tense('imperative.present'), '1p')).not.toContain('tu-vorm');
    // The hortative imperative note only appears on 1p, not on 2s or 2p.
    expect(questionFor({ verbs: ['envoyer'], tenses: ['imperative.present'] }, { verb: 'envoyer', tense: 'imperative.present', slot: '1p' })!.note).toContain('laten we');
    expect(questionFor({ verbs: ['envoyer'], tenses: ['imperative.present'] }, { verb: 'envoyer', tense: 'imperative.present', slot: '2s' })!.note).toBeNull();
    expect(questionFor({ verbs: ['envoyer'], tenses: ['imperative.present'] }, { verb: 'envoyer', tense: 'imperative.present', slot: '2p' })!.note).toBeNull();
    for (const v of VERBS) for (const t of TENSES) expect(rule(v, t).length, `${v.lemma} ${t.id}`).toBeGreaterThan(10);
  });

  it('scores streaks like the design: 10 XP plus 2 per streak step, capped', () => {
    expect(applyAnswer({ streak: 0, best: 0, xp: 0 }, true)).toEqual({ streak: 1, best: 1, xp: 10, gain: 10 });
    expect(applyAnswer({ streak: 3, best: 5, xp: 100 }, true)).toEqual({ streak: 4, best: 5, xp: 116, gain: 16 });
    expect(applyAnswer({ streak: 25, best: 25, xp: 0 }, true).gain).toBe(30);
    expect(applyAnswer({ streak: 7, best: 9, xp: 50 }, false)).toEqual({ streak: 0, best: 9, xp: 50, gain: 0 });
  });

  it('gives more XP for a typed answer, rounded', () => {
    expect(applyAnswer({ streak: 3, best: 5, xp: 100 }, true, 1.5)).toEqual({ streak: 4, best: 5, xp: 124, gain: 24 });
    expect(applyAnswer({ streak: 0, best: 0, xp: 0 }, true, 1.25).gain).toBe(13);
    expect(applyAnswer({ streak: 3, best: 5, xp: 100 }, false, 1.5).gain).toBe(0);
  });
});
