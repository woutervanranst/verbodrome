import { v } from './define';
import type { VerbEntry } from './define';

/** Latin: the verbs of the engine's reference data: the model verb of each conjugation, deponents and the irregular verbs. Written without length marks; the engine adds them. */
export const LATIN: readonly VerbEntry[] = [
  // 1e graad
  v('amare', 'beminnen', 'g1'),
  v('monere', 'vermanen', 'g1'),
  v('tegere', 'bedekken', 'g1'),
  v('audire', 'horen', 'g1'),
  v('capere', 'nemen', 'g1'),
  v('esse', 'zijn', 'g1'),
  v('posse', 'kunnen', 'g1'),
  v('ire', 'gaan', 'g1'),
  // 2e graad
  v('velle', { infinitive: 'willen', stems: { pastSingular: 'wilde', pastPlural: 'wilden' } }, 'g2'),
  v('nolle', { infinitive: 'willen', complement: 'niet', stems: { pastSingular: 'wilde', pastPlural: 'wilden' } }, 'g2'),
  v('malle', { infinitive: 'willen', complement: 'liever', stems: { pastSingular: 'wilde', pastPlural: 'wilden' } }, 'g2'),
  v('ferre', 'dragen', 'g2'),
  v('fieri', 'worden', 'g2'),
  v('hortari', 'aansporen', 'g2'),
  v('vereri', 'vrezen', 'g2'),
  v('sequi', 'volgen', 'g2'),
  // 3e graad
  v('largiri', 'schenken', 'g3'),
  v('pati', 'lijden', 'g3'),
];
