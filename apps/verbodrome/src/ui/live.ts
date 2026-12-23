import { useEffect, useReducer } from 'react';
import type { Host } from '../../schoolwijs/host';
import { answerIn, choiceOf, cleanText, slotKey } from '../../schoolwijs/live';
import type { Board, Practice, Round, Step } from '../../schoolwijs/live';
import type { Live } from '../../schoolwijs/sdk';
import type { Question } from '../trainer/question';

/** Draws again at each event `live`, and gives a function to draw after an own write. */
export function useLive(host: Host): () => void {
  const [, draw] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    const stop = host.onLive(draw);
    // Something can have changed between the first draw and this effect.
    draw();
    return stop;
  }, [host]);
  return draw;
}

/** What the teacher (leerkracht) does on the board: 'similar' and 'any' ask the next question. */
export type BoardAction = 'start' | 'show' | 'similar' | 'any' | 'end';

/** "Volgende" stands where "Toon" was: the second half of a double click would skip the discussion. */
const DOUBLE_CLICK_MS = 500;

export interface BoardActions {
  run(action: BoardAction): void;
  /** The last action did not get through. */
  failed(): boolean;
}

/** `draw` runs right after an action, because a write can take long, and again when the write fails. */
export function createActions(board: Board, draw: () => void, now: () => number = () => performance.now()): BoardActions {
  let last = -Infinity;
  let latest: Promise<void> | null = null;
  let failed = false;
  const write: Record<BoardAction, () => Promise<void>> = {
    start: () => board.start(),
    show: () => board.show(),
    similar: () => board.next('similar'),
    any: () => board.next('any'),
    end: () => board.end(),
  };
  return {
    run(action) {
      if (now() - last < DOUBLE_CLICK_MS) return;
      last = now();
      failed = false;
      const writing = latest = write[action]();
      writing.catch(() => {
        // Each write holds the whole round, so a later one makes up for it.
        if (writing === latest) failed = true;
        draw();
      });
      draw();
    },
    failed: () => failed,
  };
}

/** What the screen of a pupil (leerling) says about the own answers, next to the step. */
export interface Delivery {
  /** The answer to this question is on its way. */
  readonly sending: boolean;
  /** The answer to this question, when it did not leave. */
  readonly unsent: string | null;
  /** An answer to an earlier question did not arrive, and the pupil did not send another one since. */
  readonly lost: boolean;
}

export interface Sender {
  /** Sends the answer of the pupil. Only the first one to a question counts. */
  send(round: Round, question: Question, text: string): void;
  /** Sends the answer to this question, that failed, again. */
  retry(round: Round): void;
  /** An answer is on its way. The SDK shows it in the slot already. */
  isOpen(): boolean;
  look(step: Step): Delivery;
}

interface Sending {
  readonly round: Round;
  readonly question: Question;
  readonly text: string;
  readonly failed: boolean;
}

/** `draw` runs right after a send, because a write can take long, and again when it ends. */
export function createSender(live: Live, practice: Practice, draw: () => void): Sender {
  /** By the number of the question: what is on its way, and what failed. */
  const sendings = new Map<number, Sending>();
  const isIn = (round: Round): boolean => answerIn(live.slot(), round) !== null;

  const write = async (sending: Sending): Promise<void> => {
    const { round, question, text } = sending;
    sendings.set(round.n, sending);
    try {
      await live.submit(slotKey(round.n), choiceOf(round, question, text, practice));
      sendings.delete(round.n);
    } catch {
      sendings.set(round.n, { ...sending, failed: true });
    }
    draw();
  };

  return {
    send(round, question, text) {
      if (sendings.has(round.n) || isIn(round) || !cleanText(text)) return;
      // The pupil saw on this question that an earlier answer is lost.
      for (const [n, { failed }] of sendings) if (failed) sendings.delete(n);
      void write({ round, question, text, failed: false });
      draw();
    },
    retry(round) {
      const sending = sendings.get(round.n);
      if (!sending?.failed) return;
      void write({ ...sending, failed: false });
      draw();
    },
    isOpen: () => [...sendings.values()].some(sending => !sending.failed),
    look(step) {
      const now = 'round' in step ? step.round.n : null;
      const own = now === null ? undefined : sendings.get(now);
      // A write can fail here and still have arrived.
      const failed = [...sendings.values()].filter(sending => sending.failed && !isIn(sending.round));
      return {
        sending: own !== undefined && !own.failed,
        unsent: failed.find(sending => sending.round.n === now)?.text ?? null,
        lost: failed.some(sending => sending.round.n !== now),
      };
    },
  };
}
