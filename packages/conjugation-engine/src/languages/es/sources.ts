/**
 * The works the Spanish pack cites and the citation of each rule.
 *
 * Status of the sources (29 Nov 2026): every NGLE section (§4.3–4.16, §24.2), Ortografía 2010 section (cap. I §6.2.2,
 * §6.3.1.1; cap. II §3.4.1, §3.4.1.1, §3.4.2.3, §3.4.3, §3.4.5.1.3; cap. III §2.2; cap. V §2.1.4), DPD 2.ª ed. entry,
 * GTG entry and DLE 23.8 conjugation table cited here was opened and read in full on rae.es / dle.rae.es through a
 * browser session. `secondaryOnly` is empty because every rule's primary RAE source was read directly. The record of
 * what was read per lexicon lemma is `verification.ts`.
 */
import type { Citation, Work } from '../../core/sources.js';
import type { SpanishRuleId } from './rules.js';

export const spanishWorks = {
  ngle: {
    id: 'ngle', title: 'Nueva gramática de la lengua española, cap. 4: La flexión verbal', author: 'Real Academia Española y Asociación de Academias de la Lengua Española', year: 2009,
    url: 'https://www.rae.es/gram%C3%A1tica/morfolog%C3%ADa/',
  },
  orto: {
    id: 'orto', title: 'Ortografía de la lengua española', author: 'Real Academia Española y Asociación de Academias de la Lengua Española', year: 2010,
    url: 'https://www.rae.es/ortograf%C3%ADa/',
  },
  // Read: a copy of the RAE's own summary of the 2010 Ortografía.
  'orto-novedades': {
    id: 'orto-novedades', title: 'Principales novedades de la última edición de la Ortografía de la lengua española (2010)', author: 'Real Academia Española',
    url: 'https://www.edu.xunta.gal/centros/cpicovaterrena/system/files/Principales%20novedades%20de%20la%20Ortograf%C3%ADa%20de%20la%20RAE.pdf',
  },
  // Read: the DPD entry "tilde²", reproduced by the Universidad del Rosario.
  'dpd-tilde': {
    id: 'dpd-tilde', title: 'Diccionario panhispánico de dudas, «tilde²» (copia de la Universidad del Rosario)', author: 'Real Academia Española', year: 2005,
    url: 'https://induccion.urosario.edu.co/sites/default/files/2023-02/material-de-apoyo-la-tilde-segun-la-rae.pdf',
  },
  dle: { id: 'dle', title: 'Diccionario de la lengua española (23.ª ed., v. 23.8)', author: 'Real Academia Española', url: 'https://dle.rae.es/' },
  dpd: { id: 'dpd', title: 'Diccionario panhispánico de dudas (2.ª ed.)', author: 'Real Academia Española y Asociación de Academias de la Lengua Española', year: 2023, url: 'https://www.rae.es/dpd/' },
  gtg: { id: 'gtg', title: 'Glosario de términos gramaticales', author: 'Real Academia Española y Asociación de Academias de la Lengua Española', year: 2019, url: 'https://www.rae.es/gtg/' },
  // Read in full (24 Nov 2026).
  'rae-iros': {
    id: 'rae-iros', title: 'Nota sobre la aceptación de iros como forma de imperativo de 2.ª pers. plural', author: 'Real Academia Española',
    url: 'https://www.rae.es/gram%C3%A1tica/docs/%C2%ABiros%C2%BB%20imperativo.pdf',
  },
  'nrfh-abolir': {
    id: 'nrfh-abolir', title: 'Verbos defectivos: el caso de abolir', author: 'Ponce de León', year: 2021,
    url: 'https://www.redalyc.org/journal/602/60266067008/html/',
  },
  'aml-minucias': {
    id: 'aml-minucias', title: 'Minucias del lenguaje: licuo y licúo', author: 'Academia Mexicana de la Lengua',
    url: 'https://academia.org.mx/consultas/obras-de-consulta-en-linea/diccionario-minucias-del-lenguaje/item/licuo-y-licuo',
  },
  saarland: {
    id: 'saarland', title: 'Irregularidad sistemática (apuntes de curso)', author: 'Universität des Saarlandes',
    url: 'https://www.aula.uni-saarland.de/wp-content/uploads/2026/09/Envio_3_1_Irregularidad-sistematica_rev_.pdf',
  },
} as const satisfies Record<string, Work>;


const nglePaths = {
  '4.3': 'distribuci%C3%B3n-de-los-morfemas-flexivos-i-la-vocal-tem%C3%A1tica',
  '4.4': 'distribuci%C3%B3n-de-los-morfemas-flexivos-ii-persona-y-n%C3%BAmero',
  '4.5': 'distribuci%C3%B3n-de-los-morfemas-flexivos-iii-tiempo-y-modo',
  '4.6': 'la-conjugaci%C3%B3n-regular-i-caracter%C3%ADsticas-generales',
  '4.9': 'los-verbos-irregulares-i-verbos-voc%C3%A1licos',
  '4.10': 'verbos-irregulares-ii-verbos-con-alternancia-voc%C3%A1lica',
  '4.11': 'verbos-irregulares-iii-verbos-con-alternancia-conson%C3%A1ntica-su-concurrencia-con-las-voc%C3%A1licas',
  '4.12': 'verbos-irregulares-iv-pret%C3%A9ritos-fuertes-y-participios-irregulares',
  '4.13': 'verbos-irregulares-v-verbos-de-conjugaci%C3%B3n-especial-haber-ser-ir-estar-dar-ra%C3%ADces-verbales-supletivas',
  '4.14': 'verbos-irregulares-vi-verbos-defectivos',
  '4.15': 'modelos-de-conjugaci%C3%B3n',
  '4.16': '%C3%ADndice-alfab%C3%A9tico-de-verbos-irregulares',
} as const;

const ngle = (locator: string, section?: keyof typeof nglePaths): Citation => ({
  work: 'ngle',
  locator,
  ...(section === undefined ? {} : { url: `https://www.rae.es/gram%C3%A1tica/morfolog%C3%ADa/${nglePaths[section]}` }),
});
const ngle24_2: Citation = {
  work: 'ngle',
  locator: '§24.2c',
  url: 'https://www.rae.es/gram%C3%A1tica/sintaxis/los-tiempos-del-subjuntivo-ii--el-pret%C3%A9rito-imperfecto-cantara-o-cantase-y-el-pret%C3%A9rito-pluscuamperfecto-hubiera-o-hubiese-cantado',
};
const orto = (locator: string, path: string): Citation => ({ work: 'orto', locator, url: `https://www.rae.es/ortograf%C3%ADa/${path}` });
const dpd = (entry: string, path = entry): Citation => ({ work: 'dpd', locator: `«${entry}»`, url: `https://www.rae.es/dpd/${path}` });
const dle = (locator: string, lemma?: string): Citation => ({
  work: 'dle',
  locator,
  ...(lemma === undefined ? {} : { url: `https://dle.rae.es/${encodeURIComponent(lemma)}` }),
});
const dpdTilde = (locator: string): Citation => ({ work: 'dpd-tilde', locator });
const gtg = (term: string, path: string): Citation => ({ work: 'gtg', locator: `«${term}»`, url: `https://www.rae.es/gtg/${path}` });
const letters = [
  orto('cap. I, §6.2.2 (c, z, g, j)', 'fonemas-conson%C3%A1nticos-representados-por-m%C3%A1s-de-un-grafema-o-d%C3%ADgrafo'),
  gtg('verbo regular', 'verbo-regular'),
] as const satisfies readonly Citation[];
const diaeresis = orto('cap. III, §2.2 (la diéresis)', 'la-di%C3%A9resis');
const hMuda = orto('cap. I, §6.3.1.1 (la h muda)', 'la-h-muda');
const endings = ngle('§4.4–4.6', '4.6');
const models = ngle('§4.15 (model tables)', '4.15');
const clitics = dpd('pronombres personales átonos', 'pronombres%20personales%20%C3%A1tonos');
const iros: Citation = { work: 'rae-iros', locator: 'paragraphs 1–2', url: 'https://www.rae.es/gram%C3%A1tica/docs/%C2%ABiros%C2%BB%20imperativo.pdf' };

/** The citation of each rule (grammar design §4, cite columns). */
export const spanishCitations = {
  'es.classify.conjugation': [ngle('§4.3', '4.3'), ngle('§4.6', '4.6')],
  'es.classify.reflexive': clitics,
  'es.classify.restore-accent': [orto('cap. II, §3.4.2.3', 'palabras-con-hiato'), dpdTilde('§2.2.2')],
  'es.classify.lexicon': dle('the verb\'s entry and its conjugation table'),
  'es.classify.two-paradigms': [dle('the numbered homographs of the verb'), dpd('lemas con superíndice', 'ayuda/lemas-con-superindice')],
  'es.classify.prefixed': ngle('§4.16', '4.16'),
  'es.classify.family': [ngle('§4.11', '4.11'), ngle('§4.12', '4.12'), dpd('conducir')],
  'es.classify.eir': [ngle('§4.10', '4.10'), dpd('reír')],
  'es.classify.both-stress': [ngle('§4.9', '4.9'), dpd('averiguar'), { work: 'aml-minucias', locator: 'licuo y licúo' }],
  'es.classify.regional-variant': dpd('errar'),
  'es.classify.variants': dle('the verb\'s conjugation table'),
  'es.classify.oir': [ngle('§4.11', '4.11'), dpd('oír')],
  'es.classify.uar-stress': [ngle('§4.9', '4.9'), dpd('averiguar'), { work: 'aml-minucias', locator: 'licuo y licúo' }],
  'es.classify.hint': ngle('§4.10', '4.10'),
  'es.classify.assume-regular': ngle('§4.6', '4.6'),
  'es.classify.assume-glide': ngle('§4.9', '4.9'),
  'es.classify.iar-single-vowel': [ngle('§4.9', '4.9'), orto('cap. II, §3.4.1.1', 'la-acentuaci%C3%B3n-gr%C3%A1fica-de-las-palabras-monos%C3%ADlabas'), { work: 'orto-novedades', locator: 'item 4' }],
  'es.classify.assume-diphthong': ngle('§4.9', '4.9'),
  'es.classify.assume-zc': ngle('§4.11', '4.11'),
  'es.stem.root': ngle('§4.3', '4.3'),
  'es.stem.diphthong': ngle('§4.10', '4.10'),
  'es.stem.e-i': ngle('§4.10', '4.10'),
  'es.stem.raising': ngle('§4.10', '4.10'),
  'es.stem.present-1sg': [ngle('§4.11', '4.11'), dle('the verb\'s conjugation table')],
  'es.stem.subjunctive-from-1sg': ngle('§4.11', '4.11'),
  'es.stem.zc': ngle('§4.11', '4.11'),
  'es.stem.y-insertion': ngle('§4.9', '4.9'),
  'es.stem.strong-preterite': ngle('§4.12', '4.12'),
  'es.stem.ducir-preterite': [ngle('§4.12', '4.12'), dpd('conducir')],
  'es.stem.future-infinitive': ngle('§4.5', '4.5'),
  'es.stem.future-lexical': [models, dle('the verb\'s conjugation table')],
  'es.stem.preterite-3pl': ngle('§4.5', '4.5'),
  'es.stem.lexical': dle('the verb\'s conjugation table'),
  'es.stem.hue': [dle('desosar', 'desosar'), dpd('desosar'), hMuda],
  'es.cell.lexical': [ngle('§4.13', '4.13'), dle('the verb\'s conjugation table')],
  'es.cell.imperative-short': [models, dle('the verb\'s conjugation table')],
  'es.cell.participle': ngle('§4.12', '4.12'),
  'es.cell.gerund': [models, dle('the verb\'s conjugation table')],
  'es.cell.infinitive-variant': dpd('pudrir'),
  'es.end.present': endings,
  'es.end.imperfect': endings,
  'es.end.preterite': endings,
  'es.end.preterite-strong': ngle('§4.12', '4.12'),
  'es.end.future': endings,
  'es.end.conditional': endings,
  'es.end.subjunctive-present': endings,
  'es.end.subjunctive-imperfect': [endings, ngle24_2],
  'es.end.subjunctive-future': [endings, gtg('futuro simple de subjuntivo', 'futuro-simple-de-subjuntivo')],
  'es.end.imperative-tu': [ngle('§4.6', '4.6'), models],
  'es.end.imperative-vosotros': [ngle('§4.6', '4.6'), models],
  'es.end.imperative-subjunctive': [ngle('§4.6', '4.6'), models],
  'es.end.infinitive': ngle('§4.6', '4.6'),
  'es.end.gerund': ngle('§4.6', '4.6'),
  'es.end.participle': ngle('§4.6', '4.6'),
  'es.orth.c-qu': letters,
  'es.orth.g-gu': letters,
  'es.orth.gu-diaeresis': [diaeresis, dpd('averiguar')],
  'es.orth.z-c': letters,
  'es.orth.c-z': letters,
  'es.orth.g-j': letters,
  'es.orth.gu-g': letters,
  'es.orth.qu-c': letters,
  'es.orth.u-diaeresis-y': [diaeresis, ngle('§4.9', '4.9')],
  'es.orth.i-y': [ngle('§4.9', '4.9'), dpd('leer')],
  'es.orth.i-absorbed': ngle('§4.9', '4.9'),
  'es.orth.initial-diphthong': [hMuda, ngle('§4.10', '4.10')],
  'es.orth.g-diphthong': diaeresis,
  'es.orth.accent-hiatus': [orto('cap. II, §3.4.2.3', 'palabras-con-hiato'), dpdTilde('§2.2.2')],
  'es.orth.both-stress': [ngle('§4.9', '4.9'), { work: 'aml-minucias', locator: 'licuo y licúo' }],
  'es.orth.accent-general': [orto('cap. II, §3.4.1', 'reglas-generales'), dpdTilde('§1.1')],
  'es.orth.monosyllable': [orto('cap. II, §3.4.1.1', 'la-acentuaci%C3%B3n-gr%C3%A1fica-de-las-palabras-monos%C3%ADlabas'), { work: 'orto-novedades', locator: 'item 4' }],
  'es.orth.diacritic': [orto('cap. II, §3.4.3', 'la-tilde-diacr%C3%ADtica'), dpdTilde('§3.1')],
  'es.clause.subject': ngle('§4.4', '4.4'),
  'es.clause.que': ngle('§4.5', '4.5'),
  'es.periphrasis.perfect': models,
  'es.periphrasis.pluperfect': models,
  'es.periphrasis.past-anterior': models,
  'es.periphrasis.future-perfect': models,
  'es.periphrasis.conditional-perfect': models,
  'es.periphrasis.subjunctive-perfect': models,
  'es.periphrasis.subjunctive-pluperfect': models,
  'es.periphrasis.subjunctive-future-perfect': [models, gtg('futuro compuesto de subjuntivo', 'futuro-compuesto-de-subjuntivo')],
  'es.periphrasis.infinitive-perfect': models,
  'es.periphrasis.gerund-perfect': models,
  'es.periphrasis.negative-imperative': gtg('modo imperativo', 'modo-imperativo'),
  'es.clause.proclitic': clitics,
  'es.clause.enclitic': [clitics, orto('cap. V, §2.1.4', 'formas-verbales-con-pronombres-cl%C3%ADticos')],
  'es.clause.enclitic-d-drop': [clitics, iros],
  'es.clause.enclitic-s-drop': clitics,
  'es.clause.enclitic-accent': [orto('cap. II, §3.4.5.1.3', 'formas-complejas-escritas-en-una-sola-palabra'), orto('cap. V, §2.1.4', 'formas-verbales-con-pronombres-cl%C3%ADticos'), dpdTilde('§4.3')],
  'es.clause.iros': [iros, ngle('§4.13i', '4.13')],
  'es.avail.impersonal': [ngle('§4.14', '4.14'), dpd('llover')],
  'es.avail.defective': [ngle('§4.14', '4.14'), dpd('soler'), dpd('concernir'), dpd('balbucir')],
  'es.avail.no-imperative': dpd('haber'),
} as const satisfies Record<SpanishRuleId, Citation | readonly Citation[]>;

/** Rules whose only source the implementer could read is a secondary copy of an RAE text (empty: primary RAE texts read). */
export const secondaryOnly: ReadonlySet<SpanishRuleId> = new Set<SpanishRuleId>();
