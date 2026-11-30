import { v } from './define';
import type { VerbEntry } from './define';

/** Italian: the verbs of the engine's reference data plus a few regular school staples (parlare, credere, dormire, finire, lavorare, comprare, capire). */
export const ITALIAN: readonly VerbEntry[] = [
  // 3e graad
  v('essere', 'zijn', 'g3'),
  v('avere', 'hebben', 'g3'),
  v('andare', 'gaan', 'g3'),
  v('fare', 'doen', 'g3'),
  v('parlare', 'spreken', 'g3'),
  v('dire', 'zeggen', 'g3'),
  v('potere', 'kunnen', 'g3'),
  v('volere', { infinitive: 'willen', stems: { pastSingular: 'wilde', pastPlural: 'wilden' } }, 'g3'),
  v('dovere', 'moeten', 'g3'),
  v('sapere', 'weten', 'g3'),
  v('venire', 'komen', 'g3'),
  v('dare', 'geven', 'g3'),
  v('stare', 'blijven', 'g3'),
  v('mangiare', 'eten', 'g3'),
  v('bere', 'drinken', 'g3'),
  v('aprire', 'openen', 'g3'),
  v('uscire', 'uitgaan', 'g3'),
  v('credere', 'geloven', 'g3'),
  v('dormire', 'slapen', 'g3'),
  v('finire', 'eindigen', 'g3'),
  v('lavorare', 'werken', 'g3'),
  v('comprare', 'kopen', 'g3'),
  v('capire', 'begrijpen', 'g3'),
  // Extra: zeldzaam, in geen enkele graad
  v('accendere', 'aansteken', 'extra'),
  v('cadere', 'vallen', 'extra'),
  v('salire', 'stijgen', 'extra'),
  v('tradurre', 'vertalen', 'extra'),
];
