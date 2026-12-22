import { describe, expect, it } from 'vitest';
import { makeRoom, SCHOOLWIJS_LIMIT, storedSize, TOGETHER_KEY } from '../../schoolwijs/storage';
import { LANGS } from '../../src/config/languages';
import type { Lang } from '../../src/config/languages';
import { createStore, DEFAULT_SETTINGS } from '../../src/storage/store';
import type { KeyValue } from '../../src/storage/local';
import type { Answer, History } from '../../src/trainer/coach';
import { selectionForLevel } from '../../src/trainer/selection';

function memory(): KeyValue {
  const values = new Map<string, string>();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value), removeItem: key => void values.delete(key) };
}

/** A log of `count` answers, every third one wrong and waiting to come back. */
function log(count: number, start: number): History {
  const answers = Array.from({ length: count }, (_, at): Answer => ({
    at: 1_796_000_000_000 + start + at, verb: 'comprendre', tense: 'indicative.perfect', slot: '3p', ok: at % 3 !== 0,
    ...(at % 3 === 0 ? { pick: 'ils sont compris', want: 'ils ont compris', kind: 'auxiliary' } : {}),
  }));
  const reviews = answers.slice(-30).filter(answer => !answer.ok)
    .map(({ verb, tense, slot }, at) => ({ verb, tense, slot: `${slot}${at}`, due: count + 5, stage: 0 as const, pick: 'ils sont compris', kind: 'auxiliary', misses: 1 }));
  return { count, answers, reviews };
}

describe('the 64 KB a pupil has on Schoolwijs', () => {
  it('is never exceeded, also with all six languages in use', () => {
    const storage = memory();
    const store = createStore(storage);
    const selections = Object.fromEntries(LANGS.map(language => [language, selectionForLevel(language, 'extra')])) as Record<Lang, ReturnType<typeof selectionForLevel>>;
    store.saveSettings({ ...DEFAULT_SETTINGS, selections });
    LANGS.forEach((language, at) => { store.saveHistory(language, log(400, at * 1000)); makeRoom(storage, store); });
    expect(storedSize(storage)).toBeLessThanOrEqual(SCHOOLWIJS_LIMIT);
    expect(store.loadHistory('de').answers.length).toBeGreaterThan(100);
  });

  it('drops the oldest answers first and keeps the latest', () => {
    const storage = memory();
    const store = createStore(storage);
    store.saveHistory('fr', log(1000, 0));
    makeRoom(storage, store);
    const { answers, count, reviews } = store.loadHistory('fr');
    expect(answers.at(-1)).toEqual(log(1000, 0).answers.at(-1));
    expect(answers.length).toBeGreaterThan(300);
    expect(count).toBe(1000);
    expect(reviews).toHaveLength(10);
  });

  it('counts the marker in the size of the storage', () => {
    const storage = memory();
    const before = storedSize(storage);
    storage.setItem(TOGETHER_KEY, JSON.stringify({ id: 'abcd1234', n: 12 }));
    expect(storedSize(storage)).toBeGreaterThan(before);
  });

  it('leaves everything alone while there is room', () => {
    const storage = memory();
    const store = createStore(storage);
    store.saveHistory('fr', log(50, 0));
    makeRoom(storage, store);
    expect(store.loadHistory('fr')).toEqual(log(50, 0));
  });
});
