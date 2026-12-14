import { describe, expect, it } from 'vitest';
import type { Lang } from '../src/config/languages';
import { formAt, verbForms } from '../src/trainer/forms';
import { plain } from '../src/trainer/rich';
import { soundNote, soundsAlike } from '../src/trainer/sound';

const at = (lemma: string, tense: string, slot: string) => formAt(verbForms({ language: 'fr', lemma }), tense, slot)!;
const ear = (lemma: string, tense: string, slot: string, wrong: string) => soundsAlike('fr', wrong, at(lemma, tense, slot))?.ear ?? null;

describe('French answers that sound like the right one', () => {
  it('hears -ient as a nasal outside the third person plural', () => {
    expect(ear('vivre', 'indicative.present', '3s', 'il vient')).toBeNull();
    expect(ear('finir', 'indicative.present', '3s', 'il finient')).toBeNull();
    expect(ear('voir', 'indicative.present', '3p', 'ils voit')).toBe('native');
  });

  it('does not hear -ai as é after c or g, which it would harden', () => {
    expect(ear('manger', 'indicative.perfect', '1s', "j'ai mangai")).toBeNull();
    expect(ear('placer', 'indicative.present', '2p', 'vous placai')).toBeNull();
    expect(ear('placer', 'indicative.present', '2p', 'vous placer')).toBe('native');
    expect(ear('parler', 'indicative.perfect', '1s', "j'ai parlai")).toBe('native');
  });

  it('hears silent endings and the é sound as the same', () => {
    expect(ear('parler', 'indicative.present', '1s', 'je parles')).toBe('native');
    expect(ear('parler', 'indicative.present', '1s', 'je parlent')).toBe('native');
    expect(ear('parler', 'indicative.present', '3p', 'ils parle')).toBe('native');
    expect(ear('parler', 'indicative.present', '2p', 'vous parlé')).toBe('native');
    expect(ear('parler', 'indicative.present', '2p', 'vous parler')).toBe('native');
    expect(ear('parler', 'indicative.perfect', '1s', "j'ai parlez")).toBe('native');
    expect(ear('parler', 'indicative.perfect', '1s', "j'ai parlée")).toBe('native');
    expect(ear('finir', 'indicative.present', '3s', 'il finis')).toBe('native');
    expect(ear('finir', 'indicative.present', '3s', 'il fini')).toBe('native');
    expect(ear('prendre', 'indicative.present', '3s', 'il prends')).toBe('native');
    expect(ear('venir', 'indicative.present', '1s', 'je vient')).toBe('native');
    expect(ear('pouvoir', 'indicative.present', '1s', 'je peut')).toBe('native');
    expect(ear('parler', 'indicative.imperfect', '1s', 'je parlait')).toBe('native');
    expect(ear('parler', 'indicative.imperfect', '1s', 'je parlaient')).toBe('native');
    expect(ear('parler', 'subjunctive.imperfect', '3s', "qu'il parlat")).toBe('native');
  });

  it('hears -ai and -ais as the same only with a Flemish ear', () => {
    expect(ear('parler', 'indicative.imperfect', '1s', 'je parlai')).toBe('flemish');
    expect(ear('parler', 'indicative.future', '1s', 'je parlerais')).toBe('flemish');
    expect(ear('parler', 'conditional.present', '1s', 'je parlerai')).toBe('flemish');
  });

  it('never claims a false sound-alike', () => {
    expect(ear('sentir', 'indicative.present', '3s', 'il se')).toBeNull();
    expect(ear('sentir', 'indicative.present', '3s', 'il ses')).toBeNull();
    expect(ear('venir', 'indicative.present', '3s', 'il vie')).toBeNull();
    expect(ear('tenir', 'indicative.present', '3s', 'il tie')).toBeNull();
    expect(ear('parler', 'indicative.present', '1s', 'je parlé')).toBeNull();
    expect(ear('parler', 'participle.past', '-', 'parlais')).toBeNull();
    // é and ais do not chain through ai.
    expect(ear('parler', 'indicative.imperfect', '1s', 'je parlé')).toBeNull();
    expect(ear('parler', 'indicative.perfect', '1s', "j'ai parlait")).toBeNull();
    expect(ear('parler', 'indicative.perfect', '1s', 'je parlais')).toBeNull();
    expect(ear('aimer', 'indicative.present', '3s', 'ils aiment')).toBeNull();
    // The right answer itself is no mistake.
    expect(ear('parler', 'indicative.present', '1s', 'je parle')).toBeNull();
  });

  it('reads typed text and imperatives the way the cards are written', () => {
    expect(ear('parler', 'indicative.perfect', '1s', 'J’ai  Parler')).toBe('native');
    expect(ear('parler', 'imperative.present', '2p', 'parlé !')).toBe('native');
    expect(ear('parler', 'imperative.present', '2p', 'parlé')).toBe('native');
  });

  it('knows no sound-alikes in Latin', () => {
    const amare = verbForms({ language: 'la', lemma: 'amare' });
    expect(soundsAlike('la', 'amas', amare.all[0]!)).toBeNull();
  });

  it('says what is not heard, and the tip', () => {
    expect(plain(soundNote('fr', 'je parles', at('parler', 'indicative.present', '1s'))!))
      .toBe('Klinkt hetzelfde als je parle: -e, -es en -ent achteraan hoor je niet. Je en il krijgen -e, tu -es, ils -ent.');
    expect(plain(soundNote('fr', 'je parlai', at('parler', 'indicative.imperfect', '1s'))!)).toMatch(/^Klinkt voor ons oor hetzelfde als je parlais: /);
    expect(soundNote('fr', 'je parlons', at('parler', 'indicative.present', '1s'))).toBeNull();
  });
});

const in_ = (language: Lang, lemma: string, tense: string, slot: string) => formAt(verbForms({ language, lemma }), tense, slot)!;
const heard = (language: Lang, lemma: string, tense: string, slot: string, wrong: string) => soundsAlike(language, wrong, in_(language, lemma, tense, slot))?.ear ?? null;

describe('Spanish answers that sound like the right one', () => {
  const es = (lemma: string, tense: string, slot: string, wrong: string) => heard('es', lemma, tense, slot, wrong);

  it('does not hear h, b against v, ll against y, g against j or c against z before e and i', () => {
    expect(es('haber', 'indicative.present', '3s', 'él a')).toBe('native');
    expect(es('haber', 'indicative.present', '3s', 'a')).toBe('native');
    expect(es('ir', 'indicative.imperfect', '1s', 'yo iva')).toBe('native');
    expect(es('tener', 'indicative.simple_past', '1s', 'yo tube')).toBe('native');
    expect(es('decir', 'indicative.simple_past', '1s', 'yo dige')).toBe('native');
    expect(es('hacer', 'indicative.simple_past', '1s', 'yo hize')).toBe('native');
    expect(es('caer', 'indicative.simple_past', '3s', 'él calló')).toBe('native');
    expect(es('empezar', 'indicative.simple_past', '1s', 'yo empezé')).toBe('native');
  });

  it('does not hear the accent on a word of one syllable', () => {
    expect(es('haber', 'indicative.present', '2s', 'tu has')).toBe('native');
  });

  it('hears the accent that moves the stress, and a c that stops being one before e', () => {
    expect(es('hablar', 'indicative.simple_past', '3s', 'él hablo')).toBeNull();
    expect(es('empezar', 'indicative.simple_past', '1s', 'yo empeze')).toBeNull();
    // A y at the end of a word is a vowel.
    expect(es('estar', 'indicative.present', '1s', 'yo estoll')).toBeNull();
  });
});

describe('Italian answers that sound like the right one', () => {
  const it_ = (lemma: string, tense: string, slot: string, wrong: string) => heard('it', lemma, tense, slot, wrong);

  it('does not hear the h, nor an i that only softens c or g', () => {
    expect(it_('avere', 'indicative.present', '1s', 'io o')).toBe('native');
    expect(it_('avere', 'indicative.present', '1s', 'o')).toBe('native');
    expect(it_('avere', 'indicative.present', '3p', 'loro anno')).toBe('native');
    expect(it_('mangiare', 'indicative.future', '1s', 'io mangierò')).toBe('native');
    expect(it_('sognare', 'indicative.present', '1p', 'noi sognamo')).toBe('native');
  });

  it('counts a double consonant and an open è as the same for our ear', () => {
    expect(it_('andare', 'indicative.simple_past', '1p', 'noi andamo')).toBe('flemish');
    expect(it_('parlare', 'conditional.present', '3s', 'lui parlerebe')).toBe('flemish');
    expect(it_('essere', 'indicative.present', '3s', 'lui e')).toBe('flemish');
  });

  it('hears a stressed last vowel, and a single s that sounds like z', () => {
    expect(it_('parlare', 'indicative.present', '1s', 'io parlò')).toBeNull();
    expect(it_('dire', 'indicative.simple_past', '1s', 'io disi')).toBeNull();
    expect(it_('essere', 'indicative.simple_past', '1p', 'noi fummmo')).toBeNull();
    expect(it_('dormire', 'indicative.present', '1s', 'io dormmo')).toBeNull();
  });
});

describe('German answers that sound like the right one', () => {
  const de = (lemma: string, tense: string, slot: string, wrong: string) => heard('de', lemma, tense, slot, wrong);

  it('hears a final d, b or g as t, p or k, and äu as eu, ss as ß', () => {
    expect(de('sein', 'indicative.present', '2p', 'ihr seit')).toBe('native');
    expect(de('laden', 'indicative.present', '3s', 'er lät')).toBe('native');
    expect(de('geben', 'indicative.present', '3s', 'er gipt')).toBe('native');
    expect(de('liegen', 'indicative.past', '3s', 'er lak')).toBe('native');
    expect(de('laufen', 'indicative.present', '3s', 'er leuft')).toBe('native');
    expect(de('müssen', 'indicative.present', '1s', 'ich muß')).toBe('native');
    expect(de('heißen', 'indicative.past', '1s', 'ich hiess')).toBe('native');
  });

  it('counts ä as e and a lengthening h as nothing for our ear', () => {
    expect(de('fahren', 'indicative.present', '3s', 'er fehrt')).toBe('flemish');
    expect(de('wohnen', 'indicative.present', '1p', 'wir wonen')).toBe('flemish');
  });

  it('hears the vowel go short without its h in a closed syllable', () => {
    expect(de('wohnen', 'indicative.present', '3s', 'er wont')).toBeNull();
    expect(de('fahren', 'indicative.present', '3s', 'er färt')).toBeNull();
  });

  it('hears the umlaut, a short vowel before ss, and a long ie', () => {
    expect(de('fahren', 'indicative.present', '3s', 'er fahrt')).toBeNull();
    expect(de('essen', 'indicative.past', '1s', 'ich ass')).toBeNull();
    expect(de('beißen', 'indicative.past', '1p', 'wir bißen')).toBeNull();
    expect(de('lesen', 'indicative.present', '3s', 'er list')).toBeNull();
  });
});

describe('English answers that sound like the right one', () => {
  const en = (lemma: string, tense: string, slot: string, wrong: string) => heard('en', lemma, tense, slot, wrong);

  it('hears -ed as t after a voiceless sound, and words that sound the same', () => {
    expect(en('pass', 'indicative.past', '3s', 'he passt')).toBe('native');
    expect(en('pass', 'indicative.past', '3s', 'he past')).toBe('native');
    expect(en('work', 'indicative.past', '1s', 'I workt')).toBe('native');
    expect(en('read', 'indicative.past', '1s', 'I red')).toBe('native');
    expect(en('throw', 'indicative.past', '1s', 'I through')).toBe('native');
    expect(en('know', 'indicative.past', '1s', 'I new')).toBe('native');
    expect(en('win', 'indicative.past', '1s', 'I one')).toBe('native');
  });

  it('hears read in the present, a vowel that loses its silent e, and a voiced s', () => {
    expect(en('read', 'indicative.present', '1s', 'I red')).toBeNull();
    expect(en('bake', 'indicative.past', '1s', 'I bakt')).toBeNull();
    expect(en('use', 'indicative.past', '1s', 'I ust')).toBeNull();
    // In shed and sped the -ed is no ending.
    expect(en('shed', 'indicative.past', '1s', 'I sht')).toBeNull();
  });
});
