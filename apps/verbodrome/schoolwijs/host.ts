import type { Lang } from '../src/config/languages';
import { levelDef } from '../src/config/levels';
import type { Level } from '../src/config/levels';
import { read, write } from '../src/storage/local';
import type { KeyValue } from '../src/storage/local';
import { createStore } from '../src/storage/store';
import { record } from '../src/trainer/coach';
import type { Asked } from '../src/trainer/coach';
import type { Option, Selection } from '../src/trainer/question';
import { selectionLevel } from '../src/trainer/selection';
import { assignmentOf, defaultSelectionForVariant, practiceOf, roundLength } from './assignment';
import type { Assignment } from './assignment';
import { errorTypeOf, skillKey } from './keys';
import { answerIn, judge, parseRound, questionOf, ROUND } from './live';
import type { Practice, Sent } from './live';
import { afterAnswer, afterRound, parseMilestones } from './milestones';
import type { Context, ExploreDimension, ExploreEvent, ExploreOption, Live, Preferences, Session } from './sdk';
import { makeRoom, MILESTONES_KEY, TOGETHER_KEY } from './storage';
import { initialLevelOf, resolveVariant, variantMasteryTenses, variantSchoolTenses, variantSkillKeys } from './variants';
import type { VariantDef } from './variants';

/** Screen states a teacher or reviewer can jump to in Schoolwijs Verkennen mode. */
export const EXPLORE_STATES: readonly ExploreOption[] = [
  { value: 'picker', label: 'Keuzescherm' },
  { value: 'cards', label: 'Oefenen (multiple choice)' },
  { value: 'typing', label: 'Oefenen (typen)' },
  { value: 'tip', label: 'Tip na een fout' },
  { value: 'wrong', label: 'Fout antwoord + uitleg' },
  { value: 'done', label: 'Eindscherm' },
];

/** The skill (vaardigheid) option in Verkennen that practises every tense of the level. */
const ALL_TENSES = 'all';

/** Where a teacher jumps to in Verkennen. Without a skill, the app asks every tense of the level. */
export interface ExploreTarget {
  readonly skill?: string;
  readonly level?: Level;
  readonly state?: string;
}

/** The dimensions of Verkennen, set to the tense and the level of the selection. Without a value, the player keeps the last choice. */
function exploreDimensions(variant: VariantDef, selection: Selection): ExploreDimension[] {
  const tenses = variantSchoolTenses(variant).map(tense => ({ value: skillKey(variant.language, tense.id), label: tense.label }));
  const levels = variant.levels.map(id => ({ value: id, label: levelDef(id).name }));
  const level = selectionLevel(selection);
  const only = selection.tenses.length === 1 ? skillKey(variant.language, selection.tenses[0]!) : null;
  const skill = tenses.find(tense => tense.value === only)?.value ?? (level ? ALL_TENSES : undefined);
  return [
    { id: 'skill', label: 'Tijd', options: [{ value: ALL_TENSES, label: 'Alle tijden' }, ...tenses], ...(skill ? { value: skill } : {}) },
    ...(levels.length > 1 ? [{ id: 'level', label: 'Graad', options: levels, ...(level && variant.levels.includes(level) ? { value: level } : {}) }] : []),
    { id: 'state', label: 'Toon', options: EXPLORE_STATES },
  ];
}

function exploreTarget(variant: VariantDef, { values }: ExploreEvent): ExploreTarget {
  const { skill, level, state } = values;
  const known = variant.levels.find(id => id === level);
  return {
    ...(typeof skill === 'string' && skill !== ALL_TENSES ? { skill } : {}),
    ...(known ? { level: known } : {}),
    ...(typeof state === 'string' ? { state } : {}),
  };
}

/** The Schoolwijs player around the app: it resolves the active variant, assigns, and gets every answer of a round. */
export interface Host {
  /** The active Schoolwijs variant (locks language, levels, skills and milestones). */
  readonly variant: VariantDef;
  /** The language of the active variant. */
  readonly language: Lang;
  /** The initial level inside the variant (uses class.grade when it fits). */
  readonly initialLevel: Level;
  /** The Schoolwijs session mode. */
  readonly mode: Context['mode'];
  /** App version from Schoolwijs context, shown subtly on the start screen. */
  readonly version: string | null;
  /** Disabled on the interactive whiteboard (`classroom`) so the teacher controls the pace. */
  readonly autoAdvance: boolean;
  /** Null when the pupil practises freely. The language must be loaded. */
  assignment(): Assignment | null;
  /** Null outside a live session. */
  readonly live: Live | null;
  /** What the class practises together. The language must be loaded. */
  readonly practice: () => Practice;
  /** Something changed in `live`; read it again. */
  onLive(handler: () => void): () => void;
  /**
   * Logs and reports what the pupil answered in the questions that the board has shown. Each answer once.
   * Resolves when that is done, which waits for a save at Schoolwijs. Never rejects. The language must be loaded.
   * Does nothing while an answer `isSending`: it stands in the slot already, and may still fail.
   */
  settle(isSending?: () => boolean): Promise<void>;
  /**
   * Report an answer. Call it after the answer is saved. `hints` is the number of tips before this attempt:
   * such an attempt is the same question again, so it does not count for the progress or the milestones.
   */
  answered(asked: Asked, option: Option, hints?: number): void;
  isOver(): boolean;
  score(): { readonly right: number; readonly total: number };
  /** Schoolwijs shows the result after this. */
  finish(): Promise<void>;
  /** Tells Schoolwijs what a teacher can choose in Verkennen, and what the app shows now. */
  offerExplore(selection: Selection): void;
  onExplore(handler: (target: ExploreTarget) => void): () => void;
  onPreferences(handler: (preferences: Preferences) => void): () => void;
}

const MAX_ITEM = 64;
const MAX_TEXT = 200;

/** Reflects Schoolwijs reading and motion preferences on `<html>` so CSS can react immediately. */
export function applyPreferences(preferences: Preferences | null | undefined, root?: HTMLElement | null): void {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) return;
  const reading = preferences?.reading;
  if (reading === 'large' || reading === 'dyslexia') target.dataset.swReading = reading;
  else delete target.dataset.swReading;
  if (preferences?.reducedMotion) target.dataset.swReducedMotion = 'true';
  else delete target.dataset.swReducedMotion;
}

/** The player, or null when the app runs on its own: on the website, or opened from disk. */
export async function connect(): Promise<Session | null> {
  try {
    const session = await window.Schoolwijs?.connect();
    return session && session.context.mode !== 'standalone' ? session : null;
  } catch {
    return null;
  }
}

export function createHost(session: Session, storage: KeyValue | null, search = ''): Host {
  const { context, evidence } = session;
  const variant = resolveVariant(context, search);
  const initialLevel = initialLevelOf(variant, context);
  const total = roundLength(context);
  const store = createStore(storage);
  let milestones = parseMilestones(read(storage, MILESTONES_KEY));
  let done = 0, right = 0;
  let answeredAny = false;
  let completed = false;
  const sent: Promise<unknown>[] = [];
  const live = session.live ?? null;
  // Not the level of the class: the board and a pupil can have another `context.class`, and then other cards.
  const practice = (): Practice => practiceOf(context, variant, defaultSelectionForVariant(variant));
  /** The last answer that `settle` took. Undefined until it is read from `sw.storage`. */
  let marker: { readonly id?: unknown; readonly n?: unknown } | null | undefined;
  let settling = Promise.resolve();

  /** A problem at Schoolwijs never stops the exercise. */
  const send = (call: Promise<unknown>): void => void sent.push(call.catch((error: unknown) => console.warn('Schoolwijs:', error)));

  const reach = ({ milestones: next, earned }: ReturnType<typeof afterAnswer>): void => {
    milestones = next;
    write(storage, MILESTONES_KEY, milestones);
    for (const id of earned) send(evidence.milestone(id));
  };

  const sendAnswer = ({ question }: Asked, option: Option, hints: number): void => {
    const { verb, tense, slot } = question;
    const key = skillKey(verb.language, tense.id);
    send(evidence.answer({
      item: `${verb.language}:${verb.lemma}:${tense.id}:${slot}`.slice(0, MAX_ITEM),
      ...(variantSkillKeys(variant).has(key) ? { skills: [key] } : {}),
      correct: option.correct,
      response: option.text.slice(0, MAX_TEXT),
      expected: question.correct.slice(0, MAX_TEXT),
      ...(option.correct ? {} : { errorType: errorTypeOf(option.kind) }),
      ...(hints > 0 ? { hints } : {}),
    }));
  };

  const countForMilestones = ({ question: { verb, tense }, review }: Asked, option: Option): void => reach(afterAnswer(milestones, {
    language: verb.language,
    verb: verb.lemma,
    tense: tense.id,
    correct: option.correct,
    cleared: review?.stage === 1,
    masteryTenses: variantMasteryTenses(variant),
  }));

  const settleShown = async (isSending: () => boolean): Promise<void> => {
    if (!live || live.names === 'anonymous') return;
    // Read once: after a refused save, the player still holds the value that the server does not have.
    if (marker === undefined) marker = await session.storage.get(TOGETHER_KEY) as typeof marker ?? null;
    const round = parseRound(live.state()[ROUND]);
    // Not before the queue and the read of the marker: an answer can leave during those.
    if (!round || isSending()) return;
    const slot = live.slot();
    const marked = marker?.id === round.id && typeof marker.n === 'number' ? marker.n : 0;
    const shown = round.phase === 'ask' ? round.n - 1 : round.n;
    const answers: Sent[] = [];
    for (let n = marked + 1; n <= shown; n++) {
      const answer = answerIn(slot, { id: round.id, n });
      if (answer) answers.push(answer);
    }
    const last = answers.at(-1);
    if (!last) return;
    // Saved first, so that an answer is never reported twice. Not in `localStorage`: the SDK sends that
    // later, and a report would leave before it.
    const next = { id: round.id, n: last.n };
    await session.storage.set(TOGETHER_KEY, next);
    marker = next;
    const agreed = practice();
    const { language } = agreed.selection;
    let log = store.loadHistory(language);
    for (const answer of answers) {
      const question = questionOf(answer, agreed);
      if (!question) continue;
      const asked: Asked = { question, review: null, easy: false };
      const option = judge(question, answer.text, agreed);
      log = record(log, asked, option, Math.random, Date.now(), agreed.mode === 'typing');
      sendAnswer(asked, option, 0);
      countForMilestones(asked, option);
    }
    store.saveHistory(language, log);
    if (storage) makeRoom(storage, store);
  };

  return {
    variant,
    language: variant.language,
    initialLevel,
    mode: context.mode,
    version: context.app?.version ?? null,
    autoAdvance: context.mode !== 'classroom',
    assignment: () => assignmentOf(context, variant),
    live,
    practice,
    onLive: handler => live ? session.on('live', handler) : () => {},
    // One after the other: a call during an open save must not take the same answers.
    settle: (isSending = () => false) => settling = settling.then(() => settleShown(isSending)).catch((error: unknown) => console.warn('Schoolwijs:', error)),
    answered(asked, option, hints = 0) {
      sendAnswer(asked, option, hints);
      if (hints > 0) return;
      answeredAny = true;
      done += 1;
      if (option.correct) right += 1;
      session.progress(done, total);
      countForMilestones(asked, option);
      if (storage) makeRoom(storage, store);
    },
    isOver: () => done >= total,
    score: () => ({ right, total }),
    async finish() {
      if (completed) return;
      completed = true;
      if (answeredAny) reach(afterRound(milestones, variant.language, right === total));
      await Promise.all(sent);
      send(evidence.complete({ score: right, max: total }));
      await Promise.all(sent);
    },
    offerExplore(selection) {
      session.explore?.offer({ dimensions: exploreDimensions(variant, selection), again: 'Andere vraag' });
    },
    onExplore: handler => session.on('explore', event => handler(exploreTarget(variant, event))),
    onPreferences: handler => session.on('preferences', handler),
  };
}
