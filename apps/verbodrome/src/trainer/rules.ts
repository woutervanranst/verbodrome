import { tenseById } from '../config/tenses';
import type { TenseDef } from '../config/tenses';
import type { VerbDef } from '../config/verbs';
import { formAt, verbForms } from './forms';
import type { VerbForms } from './forms';
import { ask, mark } from './rich';
import type { Marked } from './rich';

const IMPERFECT_ENDINGS = '-ais, -ais, -ait, -ions, -iez, -aient';
const FUTURE_ENDINGS = '-ai, -as, -a, -ons, -ez, -ont';
const SUBJUNCTIVE_ENDINGS = '-e, -es, -e, -ions, -iez, -ent';
/** Present endings of the regular classes, keyed by infinitive ending. */
const PRESENT: Readonly<Record<string, string>> = {
  er: '-e, -es, -e, -ons, -ez, -ent',
  ir: '-is, -is, -it, -issons, -issez, -issent',
  re: '-s, -s, –, -ons, -ez, -ent',
};
const SIMPLE_PAST: readonly (readonly [string, string])[] = [
  ['ai', '-ai, -as, -a, -âmes, -âtes, -èrent'],
  ['ins', '-ins, -ins, -int, -înmes, -întes, -inrent'],
  ['is', '-is, -is, -it, -îmes, -îtes, -irent'],
  ['us', '-us, -us, -ut, -ûmes, -ûtes, -urent'],
];

/** The conjugated verb word of a form (last lexical part), or null. */
function word(forms: VerbForms, tenseId: string, slot: string): string | null {
  const parts = formAt(forms, tenseId, slot)?.form.parts;
  return parts?.findLast(part => part.role === 'lexicalVerb')?.text ?? null;
}

const cut = (text: string | null, ending: string): string | null =>
  text && text.endsWith(ending) ? text.slice(0, -ending.length) : null;

/** The persons a row of six endings runs through. */
const PERSONS = ['1s', '2s', '3s', '1p', '2p', '3p'];

/** A row of endings ("-e, -es, -e, …") with the one of the asked person marked as what was asked. */
function endingsFor(row: string, slot: string | undefined): Marked {
  const at = slot ? PERSONS.indexOf(slot.slice(0, 2)) : -1;
  return at < 0 ? row : row.split(', ').map((ending, index) => index === at ? ask(ending) : ending).join(', ');
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** What the main verb of a compound tense is, in Dutch. */
const PIECE: Readonly<Record<string, string>> = { pastParticiple: 'voltooid deelwoord', presentParticiple: 'tegenwoordig deelwoord', infinitive: 'infinitief', gerund: 'gerundium' };

const REGULAR_ITALIAN: ReadonlySet<string> = new Set(['are', 'ere', 'ire', 'ire-isc']);
const REGULAR_SPANISH: ReadonlySet<string> = new Set(['amar', 'temer', 'partir']);

/** True when the engine classifies this verb in a regular conjugation (even if it came from the lexicon). */
function isRegularVerb(forms: VerbForms): boolean {
  if (forms.analysis.classificationSource === 'regularRule') return true;
  const { classification } = forms.analysis;
  switch (forms.language) {
    case 'la': return classification !== 'irregular';
    case 'it': return REGULAR_ITALIAN.has(classification);
    case 'en': return classification === 'regular';
    case 'de': return classification === 'weak';
    case 'es': return REGULAR_SPANISH.has(classification);
    case 'fr': return forms.analysis.lemma.endsWith('er') && classification !== 'aller';
  }
}

const stripDiacritics = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The rule for a language without hand-written ones, read from the engine's forms: how a compound
 * tense is put together, the stem and endings of a regular verb, or that the row is to be learnt.
 */
function general(verb: VerbDef, tense: TenseDef, slot: string | undefined): Marked {
  const forms = verbForms(verb);
  const row = forms.byTense.get(tense.id) ?? [];
  const first = row[0];
  const name = capital(tense.label);
  if (!first) return `${name} van ${mark(verb.lemma)}.`;
  const parts = first.form.parts;
  const lexical = parts.findLast(part => part.role === 'lexicalVerb');
  const auxiliaries = parts.filter(part => part.role === 'auxiliary' && part.lemma);
  if (lexical && auxiliaries.length) {
    const lemmas = [...new Set(auxiliaries.map(part => part.lemma))];
    const only = auxiliaries.length === 1 ? auxiliaries[0]! : null;
    const when = only?.features.mood && only.features.tense ? tenseById(verb.language, `${only.features.mood}.${only.features.tense}`)?.label : undefined;
    const piece = PIECE[lexical.features.verbForm ?? ''];
    const agrees = lexical.features.verbForm === 'pastParticiple' && (lemmas.includes('essere') || (verb.language === 'la' && lemmas.includes('esse')));
    return `${name}: hulpwerkwoord ${lemmas.map(mark).join(' + ')}${when ? ` (${when})` : ''} + ${piece ? `${piece} ` : ''}${mark(lexical.text)}.`
      + (agrees ? ' Het deelwoord past zich aan het onderwerp aan.' : '');
  }
  const marker = parts.find(part => part.role === 'moodMarker');
  if (lexical && marker && lexical.features.verbForm === 'infinitive') {
    return `${name}: ${mark(marker.text)} + infinitief ${mark(lexical.text)}.`;
  }
  if (!tense.finite) return `${name} van ${mark(verb.lemma)}: ${mark(first.text)}.`;
  // Skip duplicate feminine-only slots (Italian 3s.f "lei") so the row lists one ending per person.
  const listed = row.filter(form => !form.slot.endsWith('.f')).flatMap(form => {
    const word = form.form.parts.findLast(part => part.role === 'lexicalVerb')?.text;
    return word ? [{ word, asked: form.slot === slot || (form.slot === '3s' && slot === '3s.f') }] : [];
  });
  const regular = isRegularVerb(forms);
  if (verb.language === 'en' && tense.id === 'imperative.present' && listed.length) {
    return `${name} van ${mark(verb.lemma)}: de infinitief zonder ${mark('to')} (${mark(listed[0]!.word)}), of ${mark("let's")} + infinitief voor wij.`;
  }
  if (listed.length >= 2 && listed.every(({ word }) => word === listed[0]!.word)) {
    const only = listed[0]!.word;
    if (regular) return `Regelmatig werkwoord: voor alle personen ${mark(only)}.`;
    const fromInfinitive = stripDiacritics(forms.analysis.lemma).includes(stripDiacritics(only));
    return fromInfinitive
      ? `${name} van ${mark(verb.lemma)}: voor alle personen ${mark(only)}.`
      : `${name} van ${mark(verb.lemma)}: onregelmatige vorm ${mark(only)} voor alle personen.`;
  }
  if (listed.length >= 2) {
    let stem = listed[0]!.word;
    for (const { word } of listed) while (!word.startsWith(stem)) stem = stem.slice(0, -1);
    const ending = (word: string): string => word.length > stem.length ? `-${word.slice(stem.length)}` : '–';
    if (stem.length >= 2) {
      const endings = listed.map(({ word, asked }) => asked ? ask(ending(word)) : ending(word)).join(', ');
      if (regular) return `Regelmatig werkwoord: stam ${stem}- + ${endings}.`;
      const fromInfinitive = stripDiacritics(forms.analysis.lemma).includes(stripDiacritics(stem));
      return `${name} van ${mark(verb.lemma)}: ${fromInfinitive ? 'stam' : 'onregelmatige stam'} ${stem}- + ${endings}.`;
    }
  }
  return `${name} van ${mark(verb.lemma)}. Onregelmatige vormen: deze rij leer je best uit het hoofd.`;
}

/**
 * A one- or two-sentence Dutch explanation of how a tense is formed for this
 * verb. Stems, participles and auxiliaries are read from the engine's forms,
 * and every form in the sentence is marked as a piece of the language. With
 * the asked person, its ending in a row of endings is marked as what was asked.
 */
export function rule(verb: VerbDef, tense: TenseDef, slot?: string): Marked {
  if (verb.language !== 'fr') return general(verb, tense, slot);
  const IMPERFECT = endingsFor(IMPERFECT_ENDINGS, slot), FUTURE = endingsFor(FUTURE_ENDINGS, slot), SUBJUNCTIVE = endingsFor(SUBJUNCTIVE_ENDINGS, slot);
  const forms = verbForms(verb);
  const lemma = forms.analysis.lemma;
  const inf = mark(lemma);
  const regular = isRegularVerb(forms);
  // A regular verb's class follows from its infinitive (-er, -ir/-ïr, -re).
  const regularClass = regular ? lemma.slice(-2).replace('ï', 'i') : null;
  const participle = word(forms, 'participle.past', '-');
  const auxiliary = forms.analysis.auxiliaries.includes('être') && !forms.analysis.auxiliaries.includes('avoir') ? 'être' : 'avoir';
  const pp = participle ? ` + voltooid deelwoord ${mark(participle)}` : ' + voltooid deelwoord';
  const agreement = auxiliary === 'être' ? ` Met ${mark('être')} past het deelwoord zich aan het onderwerp aan.` : '';
  const compound = (auxTense: string, note = ''): string =>
    `Hulpwerkwoord ${mark(auxiliary)} in ${auxTense}${pp}.${agreement}${note}`;

  const nous = word(forms, 'indicative.present', '1p');
  const ils = word(forms, 'indicative.present', '3p');
  const futureStem = cut(word(forms, 'indicative.future', '1s'), 'ai') ?? cut(word(forms, 'indicative.future', '3s'), 'a');
  const regularFuture = futureStem !== null && futureStem === (lemma.endsWith('e') ? lemma.slice(0, -1) : lemma);

  switch (tense.id) {
    case 'indicative.present': {
      const endings = regularClass ? PRESENT[regularClass] : undefined;
      if (endings) {
        const stem = lemma.slice(0, -2);
        return `Regelmatig werkwoord op -${lemma.slice(-2)}: stam ${stem}- + ${endingsFor(endings, slot)}. Let op de schrijfwijze van de stam.`;
      }
      return `Présent van ${inf}. Een onregelmatig werkwoord: deze rij leer je best uit het hoofd.`;
    }
    case 'indicative.perfect': return compound('de présent');
    case 'indicative.pluperfect': return compound('de imparfait');
    case 'indicative.past_anterior': return compound('de passé simple', ' Een tijd uit de schrijftaal.');
    case 'indicative.future_perfect': return compound('de futur simple');
    case 'conditional.past': return compound('de conditionnel présent');
    case 'subjunctive.past': return compound('de subjonctif présent');
    case 'subjunctive.pluperfect': return compound('de subjonctif imparfait', ' Een literaire tijd.');
    case 'imperative.past': return compound('de impératif', ' Komt zelden voor.');
    case 'infinitive.past': return compound('de infinitief');
    case 'participle.perfect': return compound('het participe présent');
    case 'gerund.past': return `${mark('en')} + ${compound('het participe présent')}`;

    case 'indicative.imperfect': {
      const stem = cut(word(forms, 'indicative.imperfect', '1s'), 'ais') ?? cut(word(forms, 'indicative.imperfect', '3s'), 'ait');
      const fromNous = cut(nous, 'ons');
      if (stem && fromNous === stem) return `Neem de nous-vorm van de présent (${mark(`nous ${nous}`)}), schrap -ons: ${stem}- + ${IMPERFECT}.`;
      return stem ? `Uitzondering: stam ${stem}- + ${IMPERFECT}.` : `Stam van de nous-vorm van de présent + ${IMPERFECT}.`;
    }
    case 'indicative.simple_past': {
      const first = word(forms, 'indicative.simple_past', '1s');
      const match = first ? SIMPLE_PAST.find(([ending]) => first.endsWith(ending)) : undefined;
      return match && first
        ? `Passé simple, een tijd uit de schrijftaal: stam ${first.slice(0, -match[0].length)}- + ${endingsFor(match[1], slot)}.`
        : 'Passé simple, een tijd uit de schrijftaal. Je moet hem vooral kunnen herkennen bij het lezen.';
    }
    case 'indicative.future':
      if (!futureStem) return `De futur simple: stam + ${FUTURE}.`;
      return regularFuture
        ? `Neem de infinitief (${inf}${lemma.endsWith('e') ? ', zonder de slot-e' : ''}) + ${FUTURE}.`
        : `Onregelmatige stam ${futureStem}- + ${FUTURE}.`;
    case 'conditional.present':
      return futureStem
        ? `Stam van de futur (${futureStem}-) + uitgangen van de imparfait: ${IMPERFECT}.`
        : `Stam van de futur + uitgangen van de imparfait: ${IMPERFECT}.`;
    case 'indicative.near_future':
      return `${mark('aller')} in de présent + infinitief (${inf}), net als „gaan + infinitief” in het Nederlands.`;
    case 'indicative.recent_past':
      return `${mark('venir')} in de présent + ${mark('de')} + infinitief (${inf}): iets is net gebeurd.`;
    case 'subjunctive.present': {
      const stem = cut(word(forms, 'subjunctive.present', '1s'), 'e') ?? cut(word(forms, 'subjunctive.present', '3s'), 'e');
      const fromIls = cut(ils, 'ent');
      const intro = `Na uitdrukkingen als ${mark('il faut que')}.`;
      if (stem && fromIls === stem) return `${intro} Neem de ils-vorm van de présent (${mark(`ils ${ils}`)}), schrap -ent: ${stem}- + ${SUBJUNCTIVE}.`;
      return `${intro} ${inf} heeft een onregelmatige subjonctif: leer de vormen uit het hoofd.`;
    }
    case 'subjunctive.imperfect':
      return 'Subjonctif imparfait, een literaire tijd afgeleid van de passé simple. Je moet hem vooral kunnen herkennen.';
    case 'imperative.present':
      return 'Gebiedende wijs, zonder onderwerp. Er zijn drie vormen: tu, nous en vous.'
        + (regularClass === 'er' && (!slot || slot === '2s') ? ' Bij werkwoorden op -er valt de -s van de tu-vorm weg.' : '');
    case 'infinitive.present':
      return `De infinitief is de onvervoegde vorm die je in het woordenboek vindt: ${inf}.`;
    case 'participle.present':
    case 'gerund.present': {
      const present = word(forms, 'participle.present', '-');
      const fromNous = cut(nous, 'ons');
      const lead = tense.id === 'gerund.present' ? `Gérondif: ${mark('en')} + participe présent. ` : '';
      if (present && fromNous && present === `${fromNous}ant`) return `${lead}Neem de nous-vorm van de présent (${mark(`nous ${nous}`)}), schrap -ons en voeg -ant toe: ${mark(present)}.`;
      return present ? `${lead}Onregelmatig participe présent: ${mark(present)}.` : `${lead}Stam van de nous-vorm + -ant.`;
    }
    case 'participle.past':
      return participle ? `Het voltooid deelwoord van ${inf} is ${mark(participle)}.` : `Het voltooid deelwoord van ${inf}.`;
  }
  return `${tense.label} van ${inf}.`;
}
