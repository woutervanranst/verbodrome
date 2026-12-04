import type { Lang } from '../src/config/languages';
import { read, write } from '../src/storage/local';
import type { KeyValue } from '../src/storage/local';
import { createStore } from '../src/storage/store';
import type { Asked } from '../src/trainer/coach';
import type { Option } from '../src/trainer/question';
import { assignedLanguage, assignmentOf, roundLength } from './assignment';
import type { Assignment } from './assignment';
import { errorTypeOf, skillKey } from './keys';
import { afterAnswer, afterRound, parseMilestones } from './milestones';
import type { Session } from './sdk';
import { makeRoom, MILESTONES_KEY } from './storage';

/** The Schoolwijs player around the app: it assigns, and gets every answer of a round. */
export interface Host {
  /** The language a teacher assigned, to load before anything else. */
  readonly language: Lang | null;
  /** Null when the pupil practises freely. The language must be loaded. */
  assignment(): Assignment | null;
  /** Report an answer. Call it after the answer is saved. */
  answered(asked: Asked, option: Option): void;
  /** The pupil chose something else to practise: a new round. */
  restart(): void;
  isOver(): boolean;
  score(): { readonly right: number; readonly total: number };
  /** Schoolwijs shows the result after this. */
  finish(): Promise<void>;
  onPause(handler: () => void): () => void;
}

const MAX_ITEM = 64;
const MAX_TEXT = 200;

/** The player, or null when the app runs on its own: on the website, or opened from disk. */
export async function connect(): Promise<Session | null> {
  try {
    const session = await window.Schoolwijs?.connect();
    return session && session.context.mode !== 'standalone' ? session : null;
  } catch {
    return null;
  }
}

export function createHost(session: Session, storage: KeyValue | null): Host {
  const { context, evidence } = session;
  const total = roundLength(context);
  const store = createStore(storage);
  let milestones = parseMilestones(read(storage, MILESTONES_KEY));
  let done = 0, right = 0;
  let language: Lang | null = null;
  let completed = false;
  const sent: Promise<unknown>[] = [];

  /** A problem at Schoolwijs never stops the exercise. */
  const send = (call: Promise<unknown>): void => void sent.push(call.catch((error: unknown) => console.warn('Schoolwijs:', error)));

  const reach = ({ milestones: next, earned }: ReturnType<typeof afterAnswer>): void => {
    milestones = next;
    write(storage, MILESTONES_KEY, milestones);
    for (const id of earned) send(evidence.milestone(id));
  };

  return {
    language: assignedLanguage(context),
    assignment: () => assignmentOf(context),
    answered({ question, review }, option) {
      const { verb, tense, slot } = question;
      language = verb.language;
      done += 1;
      if (option.correct) right += 1;
      send(evidence.answer({
        item: `${language}:${verb.lemma}:${tense.id}:${slot}`.slice(0, MAX_ITEM),
        ...(tense.level === 'extra' ? {} : { skills: [skillKey(language, tense.id)] }),
        correct: option.correct,
        response: option.text.slice(0, MAX_TEXT),
        expected: question.correct.slice(0, MAX_TEXT),
        ...(option.correct ? {} : { errorType: errorTypeOf(option.kind) }),
      }));
      session.progress(done, total);
      reach(afterAnswer(milestones, { language, verb: verb.lemma, tense: tense.id, correct: option.correct, cleared: review?.stage === 1 }));
      if (storage) makeRoom(storage, store);
    },
    restart() {
      done = 0;
      right = 0;
      session.progress(0, total);
    },
    isOver: () => done >= total,
    score: () => ({ right, total }),
    async finish() {
      if (completed) return;
      completed = true;
      if (language) reach(afterRound(milestones, language, right === total));
      await Promise.all(sent);
      send(evidence.complete({ score: right, max: total }));
      await Promise.all(sent);
    },
    onPause: handler => session.on('pause', handler),
  };
}
