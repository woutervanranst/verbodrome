import type { Lang } from '../config/languages';

/**
 * Rule-based phonetic normalisation tuned to a Flemish-speaking ear, plus
 * Damerau-Levenshtein distance for 3-tier multiple-choice distractor ranking.
 *
 * Exact homophones (`soundsAlike`) power both Tier 1 priority and the explicit
 * "klinkt hetzelfde" feedback category/badge. Near-homophones and 1-letter
 * orthographic neighbours (`distractorRank`) push obvious outliers to the back
 * of each multiple-choice pool without ever earning the "klinkt hetzelfde" badge.
 */

const normalizeText = (text: string): string =>
  text.normalize('NFC').toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/' /g, "'")
    .trim()
    .replace(/\s*!$/, '');

const stripMarks = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');

const FR_VOWEL_START = /^[haeiouyàâäéèêëîïôöùûüœæ]/;

/** High-frequency French verb and pronoun tokens whose pronunciation diverges from general spelling rules. */
const FR_IRREGULAR: Readonly<Record<string, string>> = {
  je: 'Z@', tu: 'tY', il: 'il', elle: 'El', on: 'ON', nous: 'nu', vous: 'vu',
  que: 'k@', se: 's@', me: 'm@', te: 't@', ne: 'n@', de: 'd@', le: 'l@', la: 'la', les: 'lE',
  es: 'E', est: 'E', êtes: 'Et', suis: 'sHi', sommes: 'sOm', sont: 'sON',
  sois: 'swa', soit: 'swa', soient: 'swa', soyons: 'swaJON', soyez: 'swaJE', été: 'EtE', être: 'EtR',
  ai: 'E', as: 'a', a: 'a', aie: 'E', aies: 'E', ait: 'E', aient: 'E',
  avons: 'avON', avez: 'avE', ont: 'ON', ayons: 'EJON', ayez: 'EJE',
  eu: 'Y', eue: 'Y', eus: 'Y', eues: 'Y', eut: 'Y', eût: 'Y',
  eûmes: 'Ym', eûtes: 'Yt', eurent: 'YR', eusse: 'Ys', eusses: 'Ys', eussent: 'Ys',
  vais: 'vE', vas: 'va', va: 'va', vont: 'vON',
  faisons: 'f@zON', faisais: 'f@zE', faisait: 'f@zE', faisaient: 'f@zE',
  faisions: 'f@zJON', faisiez: 'f@zJE', faisant: 'f@zAN',
  dites: 'dit', faites: 'fEt',
};

const FR_CLITICS: Readonly<Record<string, string>> = {
  j: 'Z', qu: 'k', s: 's', t: 't', m: 'm', l: 'l', n: 'n', c: 's', d: 'd',
};

const FR_PRONOUNCED_ENT = /^(?:dé|re|con|pres)?(?:ment|sent)$|^repent$/;
const FR_VOWEL = 'aeiouyàâäéèêëîïôöùûüœæ';

function frenchWord(word: string, nextWord?: string): string {
  if (word.includes("'")) {
    const parts = word.split("'");
    return parts.map((part, at) => {
      if (at < parts.length - 1 && FR_CLITICS[part]) return FR_CLITICS[part]!;
      return frenchWord(part, at === parts.length - 1 ? nextWord : undefined);
    }).join("'");
  }

  // Liaison on plural third-person pronouns before a vowel/mute-h ("ils arrivent" ≠ "il arrive",
  // while "ils parlent" = "il parle").
  if (word === 'ils') return nextWord && FR_VOWEL_START.test(nextWord) ? 'ilz' : 'il';
  if (word === 'elles') return nextWord && FR_VOWEL_START.test(nextWord) ? 'Elz' : 'El';

  const fixed = FR_IRREGULAR[word];
  if (fixed !== undefined) return fixed;

  let s = word;

  // 1. Irregular nasal -ient (venir/tenir and compounds) before general -ent handling.
  s = s.replace(/(^|[a-zà-ÿ])([vt])iens?$/, '$1$2JIN');
  s = s.replace(/(^|[a-zà-ÿ])([vt])ient$/, '$1$2JIN');

  // 2. Context-dependent consonant softening BEFORE stripping silent endings (-e, -es, -ent).
  s = s.replace(/ge(?=[aouàâôùû])/g, 'Z');
  s = s.replace(/g(?=[eiyéèêëîï])/g, 'Z');
  s = s.replace(/c(?=[eiyéèêëîï])/g, 's');
  s = s.replace(/ç/g, 's');
  s = s.replace(new RegExp(`(?<=[${FR_VOWEL}])s(?=[${FR_VOWEL}])`, 'g'), 'z');

  // 3. Open e before double consonants ("prennent", "viennent", "appellent", "jettent", "mettent").
  s = s.replace(/e([bcdfgklmnprstvz])\1/g, 'E$1$1');

  // 4. Word-final endings. Protected consonants are marked with `·` so silent-final stripping keeps them.
  if (/aient$/.test(s)) {
    s = s.replace(/aient$/, 'E');
  } else if (/oient$/.test(s)) {
    s = s.replace(/oient$/, 'wa');
  } else if (/uient$/.test(s)) {
    s = s.replace(/uient$/, 'Hi');
  } else if (/ouent$/.test(s)) {
    s = s.replace(/ouent$/, 'u');
  } else if (/éent$/.test(s)) {
    s = s.replace(/éent$/, 'E');
  } else if (/ient$/.test(s)) {
    s = s.replace(/ient$/, 'i');
  } else if (/uent$/.test(s)) {
    s = s.replace(/uent$/, 'Y');
  } else if (s.length >= 4 && /ent$/.test(s) && !FR_PRONOUNCED_ENT.test(s)) {
    s = s.replace(/ent$/, '·');
  } else if (/ées?$|és?$/.test(s)) {
    s = s.replace(/ées?$|és?$/, 'E');
  } else if (s.length >= 3 && /ers?$/.test(s)) {
    s = s.replace(/ers?$/, 'E');
  } else if (/ez$/.test(s)) {
    s = s.replace(/ez$/, 'E');
  } else if (/aies?$|ai[st]?$/.test(s)) {
    s = s.replace(/aies?$|ai[st]?$/, 'E');
  } else if (/ets?$/.test(s)) {
    s = s.replace(/ets?$/, 'E');
  } else if (/oies?$/.test(s)) {
    s = s.replace(/oies?$/, 'wa');
  } else if (/oues?$/.test(s)) {
    s = s.replace(/oues?$/, 'u');
  } else if (/uies?$/.test(s)) {
    s = s.replace(/uies?$/, 'Hi');
  } else if (/ies?$/.test(s)) {
    s = s.replace(/ies?$/, 'i');
  } else if (/ues?$/.test(s)) {
    s = s.replace(/ues?$/, 'Y');
  } else if (s.length > 2 && /es?$/.test(s)) {
    s = s.replace(/es?$/, '·');
  }

  // 5. Unprotected silent final consonants (-s, -t, -d, -x, -p, -z, and -c after nasal like "vainc").
  if (!s.endsWith('·')) {
    s = s.replace(/[stdxpz]+$/, '');
    s = s.replace(/([aeio]n)c$/, '$1');
  }
  s = s.replace(/·/g, '');

  // 6. Consonant digraphs and palatal clusters.
  s = s.replace(/ch/g, 'S');
  s = s.replace(/ph/g, 'f');
  s = s.replace(/gn/g, 'NJ');
  s = s.replace(/qu/g, 'k');
  s = s.replace(/gu(?=[eiyéèêëîïE@])/g, 'g');
  s = s.replace(/h/g, '');
  s = s.replace(/aill/g, 'aJ');
  s = s.replace(/(?:eu|ue|œu)ill/g, '2J');
  s = s.replace(/ouill/g, 'uJ');
  s = s.replace(new RegExp(`(?<=[${FR_VOWEL}])ill`, 'g'), 'J');
  s = s.replace(/ill/g, 'iJ');
  s = s.replace(new RegExp(`ay(?=[${FR_VOWEL}E@])`, 'g'), 'EJ');
  s = s.replace(new RegExp(`oy(?=[${FR_VOWEL}E@])`, 'g'), 'waJ');
  s = s.replace(new RegExp(`uy(?=[${FR_VOWEL}E@])`, 'g'), 'HiJ');
  s = s.replace(/c/g, 'k');
  s = s.replace(/j/g, 'Z');
  s = s.replace(/r/g, 'R');

  // 7. Nasal vowels (before non-vowel, non-nasal consonant or end of word).
  const nasalStop = `(?![${FR_VOWEL}E@2OYiyunm])`;
  s = s.replace(new RegExp(`oin${nasalStop}`, 'g'), 'wIN');
  s = s.replace(new RegExp(`(?:ain|aim|ein|eim|in|im|yn|ym|un|um)${nasalStop}`, 'g'), 'IN');
  s = s.replace(new RegExp(`(?:an|am|en|em)${nasalStop}`, 'g'), 'AN');
  s = s.replace(new RegExp(`(?:on|om)${nasalStop}`, 'g'), 'ON');

  // 8. Oral vowels (multi-letter first).
  s = s.replace(/eau|au|ô/g, 'O');
  s = s.replace(/ou|où|oû/g, 'u');
  s = s.replace(/oi|oî/g, 'wa');
  s = s.replace(/œu|eu|œ/g, '2');
  s = s.replace(/ui/g, 'Hi');
  s = s.replace(/ai|ei|[éèêë]/g, 'E');
  s = s.replace(/[âà]/g, 'a');
  s = s.replace(/[îïy]/g, 'i');
  s = s.replace(/[ûùu]/g, 'Y');
  s = s.replace(/o/g, 'O');
  s = s.replace(/e/g, '@');

  // 9. Collapse geminate consonants (French does not contrast double consonants in speech).
  s = s.replace(/([bcdfgklmnpRstvzSZ])\1+/g, '$1');

  return s;
}

/** Exact English verb-form homophones that regular G2P cannot guess. */
const EN_HOMOPHONES: Readonly<Record<string, string>> = {
  paid: 'pEd', payed: 'pEd',
  laid: 'lEd', layed: 'lEd',
  said: 'sEd', sed: 'sEd',
  knew: 'nju', new: 'nju',
  wrote: 'rOt', rote: 'rOt',
  write: 'rAjt', rite: 'rAjt',
  threw: 'Tru', through: 'Tru',
  flew: 'flu', flue: 'flu',
  blew: 'blu', blue: 'blu',
  ate: 'Et', eight: 'Et',
  won: 'wVn', one: 'wVn',
  made: 'mEd', maid: 'mEd',
  wore: 'wOr', war: 'wOr',
  heard: 'h3rd', herd: 'h3rd',
  sent: 'sEnt', scent: 'sEnt',
  caught: 'kOt', caut: 'kOt',
  taught: 'tOt', taut: 'tOt',
  bought: 'bOt', baut: 'bOt',
  brought: 'brOt', braut: 'brOt',
  thought: 'TOt', thaut: 'TOt',
  fought: 'fOt', faut: 'fOt',
  see: 'si', sea: 'si',
  meet: 'mit', meat: 'mit',
  steal: 'stil', steel: 'stil',
  beat: 'bit', beet: 'bit',
  flee: 'fli', flea: 'fli',
  bear: 'bEr', bare: 'bEr',
  wear: 'wEr', ware: 'wEr',
  break: 'brEk', brake: 'brEk',
  hear: 'hir', here: 'hir',
  sell: 'sEl', cell: 'sEl',
  buy: 'bAj', by: 'bAj', bye: 'bAj',
  seen: 'sin', scene: 'sin',
  grown: 'grOn', groan: 'grOn',
  thrown: 'TrOn', throne: 'TrOn',
  passed: 'past', past: 'past',
};

function englishWord(word: string): string {
  const fixed = EN_HOMOPHONES[word];
  if (fixed !== undefined) return fixed;

  let s = word;
  // Voiceless -ed pronounced /t/ ("walked" = "walkt", "stopped" = "stopt").
  s = s.replace(/(sh|ch)ed$/, '$1t');
  s = s.replace(/([pkfsx])\1?ed$/, '$1t');
  // -ied / -yed ("tried" = "tryed") and -aid / -ayed ("stayed" = "staid").
  s = s.replace(/[iy]ed$/, 'Id');
  s = s.replace(/(?:aid|ayed)$/, 'Ed');
  // Silent initial kn- / wr-.
  s = s.replace(/^kn/, 'n');
  s = s.replace(/^wr/, 'r');
  // Consonant spelling equivalents (keeping double consonants intact so "writing" ≠ "writting").
  s = s.replace(/ch/g, 'C');
  s = s.replace(/sh/g, 'S');
  s = s.replace(/ph/g, 'f');
  s = s.replace(/ck/g, 'k');
  s = s.replace(/c(?=[eiy])/g, 's');
  s = s.replace(/c/g, 'k');
  return s;
}

function germanWord(word: string): string {
  let s = word;
  s = s.replace(/sch/g, 'S');
  s = s.replace(/ch/g, 'X');
  s = s.replace(/ph/g, 'f');
  s = s.replace(/th/g, 't');
  // Silent h after a vowel (both Dehnungs-h "fährt"/"nahm" and Silbenfugen-h "gehen"/"sieht").
  s = s.replace(/(?<=[aeiouäöü])h/g, '');
  s = s.replace(/ß/g, 'ss');
  s = s.replace(/äu|eu/g, 'OJ');
  s = s.replace(/ei|ai/g, 'AJ');
  s = s.replace(/ie/g, 'i');
  // Flemish ear merges German ä with e ("nähme" = "nehme", "fällt" = "felt").
  s = s.replace(/ä/g, 'e');
  s = s.replace(/v/g, 'f');
  s = s.replace(/ck/g, 'k');
  s = s.replace(/tz/g, 'z');
  s = s.replace(/dt/g, 't');
  s = s.replace(/qu/g, 'kw');
  s = s.replace(/([bcdfgklmnprstzSX])\1+/g, '$1');
  // Auslautverhärtung: final voiced stops devoice ("seid" = "seit", "gab" = "gap", "lag" = "lak").
  s = s.replace(/d$/, 't');
  s = s.replace(/b$/, 'p');
  s = s.replace(/g$/, 'k');
  return s;
}

function spanishWord(word: string): string {
  let s = word;
  s = s.replace(/ch/g, 'C');
  s = s.replace(/qu(?=[eiéí])/g, 'k');
  s = s.replace(/gu(?=[eiéí])/g, 'g');
  s = s.replace(/ll/g, 'J');
  s = s.replace(/y(?=[aeiouáéíóú])/g, 'J');
  s = s.replace(/y$/, 'i');
  s = s.replace(/h/g, '');
  s = s.replace(/v/g, 'b');
  s = s.replace(/g(?=[eiéí])/g, 'X');
  s = s.replace(/j/g, 'X');
  s = s.replace(/c(?=[eiéí])/g, 'Z');
  s = s.replace(/z/g, 'Z');
  s = s.replace(/c/g, 'k');
  s = s.replace(/x/g, 'ks');
  return s;
}

function italianWord(word: string): string {
  let s = word;
  // Preserve stress distinction ("parlo" ≠ "parlò"), while merging acute/grave quality.
  s = s.replace(/é/g, 'è').replace(/ó/g, 'ò').replace(/á/g, 'à').replace(/í/g, 'ì').replace(/ú/g, 'ù');
  s = s.replace(/ch(?=[eièì])/g, 'k');
  s = s.replace(/gh(?=[eièì])/g, 'g');
  s = s.replace(/gli/g, 'L');
  s = s.replace(/gn/g, 'N');
  s = s.replace(/sc(?=[eièì])/g, 'S');
  // Silent i in ci/gi before vowels ("mangerò" = "mangierò"), keeping soft c/g distinct from hard k/g.
  s = s.replace(/ci(?=[aoeàòèuù])/g, 'C');
  s = s.replace(/c(?=[eièì])/g, 'C');
  s = s.replace(/gi(?=[aoeàòèuù])/g, 'G');
  s = s.replace(/g(?=[eièì])/g, 'G');
  s = s.replace(/qu/g, 'kw');
  s = s.replace(/c/g, 'k');
  s = s.replace(/h/g, '');
  // Flemish ear collapses Italian geminate consonants ("fatto" = "fato", "hanno" = "anno" = "ano").
  s = s.replace(/([bcdfgklmnprstvzCGLNS])\1+/g, '$1');
  return s;
}

function latinWord(word: string): string {
  let s = stripMarks(word);
  s = s.replace(/ae|oe/g, 'e');
  s = s.replace(/ph/g, 'f');
  s = s.replace(/th/g, 't');
  s = s.replace(/ch/g, 'k');
  s = s.replace(/qu/g, 'kw');
  s = s.replace(/x/g, 'ks');
  s = s.replace(/c/g, 'k');
  s = s.replace(/[yj]/g, 'i');
  s = s.replace(/([bcdfgklmnprstvz])\1+/g, '$1');
  return s;
}

/**
 * A coarse phonetic representation of a conjugated phrase for the Flemish ear.
 * Two forms with the same key sound alike; different keys sound audibly distinct.
 */
export function phoneticKey(language: Lang, text: string): string {
  const words = normalizeText(text).split(' ').filter(Boolean);
  switch (language) {
    case 'fr': return words.map((word, at) => frenchWord(word, words[at + 1])).join(' ');
    case 'en': return words.map(englishWord).join(' ');
    case 'de': return words.map(germanWord).join(' ');
    case 'es': return words.map(spanishWord).join(' ');
    case 'it': return words.map(italianWord).join(' ');
    case 'la': return words.map(latinWord).join(' ');
  }
}

/** True when two forms of `language` sound the same to a Flemish-speaking ear. */
export function soundsAlike(language: Lang, a: string, b: string): boolean {
  return phoneticKey(language, a) === phoneticKey(language, b);
}

/**
 * Optimal String Alignment (restricted Damerau-Levenshtein) edit distance:
 * insertions, deletions, substitutions and adjacent transpositions each cost 1.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const s = [...a];
  const t = [...b];
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const d: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i]![0] = i;
  for (let j = 0; j <= n; j++) d[0]![j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let best = Math.min(
        d[i - 1]![j]! + 1,
        d[i]![j - 1]! + 1,
        d[i - 1]![j - 1]! + cost,
      );
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        best = Math.min(best, d[i - 2]![j - 2]! + 1);
      }
      d[i]![j] = best;
    }
  }
  return d[m]![n]!;
}

/**
 * Three-tier multiple-choice priority rank (lower is preferred):
 * - 0 (Tier 1): exact homophone (`phoneticKey` equal) — also receives the "klinkt hetzelfde" badge
 * - 1 (Tier 2): near-homophone or 1-edit orthographic neighbour (`DL(phonetic) <= 1` or `DL(spelling) <= 1`)
 * - 2+ (Tier 3): ascending phonetic Damerau-Levenshtein distance, pushing obvious outliers to the back.
 */
export function distractorRank(language: Lang, target: string, candidate: string): number {
  const pDist = damerauLevenshtein(phoneticKey(language, target), phoneticKey(language, candidate));
  if (pDist === 0) return 0;
  if (pDist <= 1) return 1;
  const sDist = damerauLevenshtein(normalizeText(target), normalizeText(candidate));
  if (sDist <= 1) return 1;
  return pDist;
}
