import { useEffect, useReducer } from 'react';
import type { Host } from '../../schoolwijs/host';
import type { Board } from '../../schoolwijs/live';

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
