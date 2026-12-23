import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Host } from '../schoolwijs/host';
import { questionOf, ROUND } from '../schoolwijs/live';
import type { Practice, Round } from '../schoolwijs/live';
import { selectionForLevel } from '../src/trainer/selection';
import type { Sender } from '../src/ui/live';
import { Together } from '../src/ui/Together';
import { fakeClass } from './schoolwijs/fake-class';

/** A server render skips the effects, so they are kept here to run by hand. */
const kept = vi.hoisted(() => ({ effects: [] as (() => unknown)[], sender: null as unknown }));

vi.mock('react', async original => ({
  ...await original<typeof import('react')>(),
  useEffect: (effect: () => unknown) => { kept.effects.push(effect); },
}));
vi.mock('../src/ui/live', async original => {
  const real = await original<typeof import('../src/ui/live')>();
  return { ...real, createSender: (...args: Parameters<typeof real.createSender>) => kept.sender = real.createSender(...args) };
});

const practice: Practice = { selection: selectionForLevel('fr', 'lager'), mode: 'cards', length: 10 };
const round: Round = {
  v: 1, id: 'abcd1234', n: 1, item: { verb: 'aller', tense: 'indicative.present', slot: '1p' }, seed: 7, phase: 'ask',
  score: { all: [0, 0], groups: {} }, recent: ['aller|indicative.present|1p'],
};

/** The screen of a pupil (leerling) on the first question, after its effects. */
async function opened() {
  const cls = fakeClass({ pupils: 1 });
  await cls.board().publish(ROUND, round);
  const settle = vi.fn<Host['settle']>(async () => {});
  const host = { language: 'fr', practice: () => practice, onLive: () => () => {}, settle } as unknown as Host;
  const page = new EventTarget();
  vi.stubGlobal('window', page);
  kept.effects = [];
  renderToStaticMarkup(createElement(Together, { host, live: cls.pupil(0) }));
  const stops = kept.effects.map(effect => effect());
  const close = (): void => { for (const stop of stops) if (typeof stop === 'function') stop(); };
  return { cls, settle, page, close, sender: kept.sender as Sender };
}

describe('what the screen of a pupil does with the answers', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('settles after a draw, and when the connection is back', async () => {
    const { settle, page, close } = await opened();
    expect(settle).toHaveBeenCalledTimes(1);
    page.dispatchEvent(new Event('online'));
    expect(settle).toHaveBeenCalledTimes(2);
    close();
    page.dispatchEvent(new Event('online'));
    expect(settle).toHaveBeenCalledTimes(2);
  });

  it('lets no answer be reported that is still on its way', async () => {
    const { cls, settle, page, sender } = await opened();
    page.dispatchEvent(new Event('online'));
    const asks = settle.mock.calls.map(([isSending]) => isSending!);
    expect(asks.map(ask => ask())).toEqual([false, false]);
    const arrives = cls.holdNext();
    sender.send(round, questionOf(round, practice)!, 'nous allez');
    expect(asks.map(ask => ask())).toEqual([true, true]);
    arrives();
    await vi.waitFor(() => expect(asks.map(ask => ask())).toEqual([false, false]));
  });
});
