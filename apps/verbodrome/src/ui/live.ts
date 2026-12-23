import { useEffect, useReducer } from 'react';
import type { Host } from '../../schoolwijs/host';
import { answerIn, choiceOf, cleanText, parseRound, ROUND, slotKey } from '../../schoolwijs/live';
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

/** A tap that was meant for the screen before can land on a card of a new question, and the first choice is final. */
const NEW_QUESTION_MS = 400;

export interface Gate {
  /** The cards of question `n` take a choice. */
  isOpen(n: number): boolean;
  /** Opens question `n` in a moment, and draws. Returns how to stop that. */
  openSoon(n: number): () => void;
}

export function createGate(draw: () => void): Gate {
  let open: number | null = null;
  return {
    isOpen: n => n === open,
    openSoon(n) {
      const timer = setTimeout(() => { open = n; draw(); }, NEW_QUESTION_MS);
      return () => clearTimeout(timer);
    },
  };
}

/** What the screen of a pupil (leerling) says about the own answers, next to the step. */
export interface Delivery {
  /** The answer to this question is on its way. */
  readonly sending: boolean;
  /** The answer to this question, when it did not leave. */
  readonly unsent: string | null;
  /**
   * What became of an answer to a question that the board has left, until the pupil sends another one.
   * 'late': the board had gone on when Schoolwijs confirmed the answer. The answer itself can have been in time.
   */
  readonly earlier: 'sending' | 'late' | 'lost' | null;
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
  readonly state: 'open' | 'failed' | 'late';
}

/** `draw` runs right after a send, because a write can take long, and again when it ends. */
export function createSender(live: Live, practice: Practice, draw: () => void): Sender {
  /** By the number of the question: what is on its way, what failed, and what maybe came too late. */
  const sendings = new Map<number, Sending>();
  const isIn = (round: Round): boolean => answerIn(live.slot(), round) !== null;
  /** The board has gone on, before the answer arrived or before Schoolwijs said so: the app cannot see which. */
  const isLeft = ({ n }: Round): boolean => {
    const now = parseRound(live.state()[ROUND]);
    return now !== null && (now.n > n || now.phase === 'end');
  };

  const write = async (sending: Sending): Promise<void> => {
    const { round, question, text } = sending;
    sendings.set(round.n, sending);
    try {
      await live.submit(slotKey(round.n), choiceOf(round, question, text, practice));
      if (isLeft(round)) sendings.set(round.n, { ...sending, state: 'late' });
      else sendings.delete(round.n);
    } catch {
      sendings.set(round.n, { ...sending, state: 'failed' });
    }
    draw();
  };

  return {
    send(round, question, text) {
      if (sendings.has(round.n) || isIn(round) || !cleanText(text)) return;
      // The pupil saw on this question what became of an earlier answer.
      for (const [n, { state }] of sendings) if (state !== 'open') sendings.delete(n);
      void write({ round, question, text, state: 'open' });
      draw();
    },
    retry(round) {
      const sending = sendings.get(round.n);
      if (sending?.state !== 'failed') return;
      void write({ ...sending, state: 'open' });
      draw();
    },
    isOpen: () => [...sendings.values()].some(sending => sending.state === 'open'),
    look(step) {
      const now = 'round' in step ? step.round.n : null;
      const own = now === null ? undefined : sendings.get(now);
      // A write can fail here and still have arrived.
      const failed = [...sendings.values()].filter(({ state, round }) => state === 'failed' && !isIn(round));
      const earlier = [...sendings.values()].filter(({ round }) => round.n !== now).map(({ state }) => state);
      return {
        sending: own?.state === 'open',
        unsent: failed.find(sending => sending.round.n === now)?.text ?? null,
        earlier: failed.some(sending => sending.round.n !== now) ? 'lost'
          : earlier.includes('open') ? 'sending' : earlier.includes('late') ? 'late' : null,
      };
    },
  };
}
