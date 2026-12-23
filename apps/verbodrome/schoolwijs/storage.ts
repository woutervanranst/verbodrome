import { LANGS } from '../src/config/languages';
import type { KeyValue } from '../src/storage/local';
import { KEYS } from '../src/storage/store';
import type { Store } from '../src/storage/store';

/** What Schoolwijs keeps per pupil. A save that is larger is refused as a whole. */
export const SCHOOLWIJS_LIMIT = 64 * 1024;
/** Room for the next answers, for a choice in the picker, and for `TOGETHER_KEY` in `sw.storage`. */
const TARGET = SCHOOLWIJS_LIMIT - 6 * 1024;
const STEP = 20;

export const MILESTONES_KEY = 'verbodrome:v3:schoolwijs';
export const TOGETHER_KEY = 'verbodrome:v3:together';

/** The size as Schoolwijs counts it: the SDK saves everything in localStorage as one JSON value. */
export function storedSize(storage: KeyValue): number {
  const keys = [KEYS.settings, KEYS.progress, MILESTONES_KEY, ...LANGS.map(KEYS.history)];
  const saved = Object.fromEntries(keys.flatMap(key => { const value = storage.getItem(key); return value === null ? [] : [[key, value]]; }));
  return new TextEncoder().encode(JSON.stringify(saved)).length;
}

/** Forget the oldest answers, of whichever language, until everything fits. The coach looks at recent answers. */
export function makeRoom(storage: KeyValue, store: Store): void {
  while (storedSize(storage) > TARGET) {
    const [oldest] = LANGS
      .map(language => ({ language, history: store.loadHistory(language) }))
      .filter(({ history }) => history.answers.length > 0)
      .sort((a, b) => a.history.answers[0]!.at - b.history.answers[0]!.at);
    if (!oldest) return;
    store.saveHistory(oldest.language, { ...oldest.history, answers: oldest.history.answers.slice(STEP) });
  }
}
