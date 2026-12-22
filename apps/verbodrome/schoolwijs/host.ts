import type { Lang } from '../src/config/languages';
import { levelDef } from '../src/config/levels';
import type { Level } from '../src/config/levels';
import { read, write } from '../src/storage/local';
import type { KeyValue } from '../src/storage/local';
import { createStore } from '../src/storage/store';
import type { Asked } from '../src/trainer/coach';
import type { Option, Selection } from '../src/trainer/question';
import { selectionLevel } from '../src/trainer/selection';
import { assignmentOf, defaultSelectionForVariant, practiceOf, roundLength } from './assignment';
import type { Assignment } from './assignment';
import { errorTypeOf, skillKey } from './keys';
import type { Practice } from './live';
import { afterAnswer, afterRound, parseMilestones } from './milestones';
import type { Context, ExploreDimension, ExploreEvent, ExploreOption, Live, Preferences, Session } from './sdk';
import { makeRoom, MILESTONES_KEY } from './storage';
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

  return {
    variant,
    language: variant.language,
    initialLevel,
    mode: context.mode,
    version: context.app?.version ?? null,
    autoAdvance: context.mode !== 'classroom',
    assignment: () => assignmentOf(context, variant),
    live: session.live ?? null,
    // Not the level of the class: the board and a pupil can have another `context.class`, and then other cards.
    practice: () => practiceOf(context, variant, defaultSelectionForVariant(variant)),
    onLive: handler => session.live ? session.on('live', handler) : () => {},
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
