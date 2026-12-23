import { createElement } from 'react';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { choiceOf, createBoard, ROUND, slotKey, stepOf } from '../schoolwijs/live';
import type { Practice, Round } from '../schoolwijs/live';
import type { Live } from '../schoolwijs/sdk';
import { seeded } from '../src/trainer/seeded';
import { selectionForLevel } from '../src/trainer/selection';
import { createGate, createSender } from '../src/ui/live';
import { TogetherView } from '../src/ui/Together';
import { fakeClass } from './schoolwijs/fake-class';

const cards: Practice = { selection: selectionForLevel('fr', 'lager'), mode: 'cards', length: 10 };

const nousAllons: Round = {
  v: 1, id: 'abcd1234', n: 1, item: { verb: 'aller', tense: 'indicative.present', slot: '1p' }, seed: 7, phase: 'ask',
  score: { all: [0, 0], groups: {} }, recent: ['aller|indicative.present|1p'],
};

/** A class with one pupil (leerling) and the board on "nous allons". */
async function asked() {
  const cls = fakeClass({ pupils: 1 });
  await cls.board().publish(ROUND, nousAllons);
  const pupil = cls.pupil(0);
  return { cls, board: createBoard(cls.board(), cards, seeded(1)), pupil };
}

const answer = async (pupil: Live, text: string): Promise<void> => {
  const step = stepOf(pupil, cards);
  if (step.at !== 'ask') throw new Error(`no question: ${step.at}`);
  await pupil.submit(slotKey(step.round.n), choiceOf(step.round, step.question, text, cards));
};

const htmlOf = (pupil: Live, over: Partial<ComponentProps<typeof TogetherView>> = {}): string =>
  renderToStaticMarkup(createElement(TogetherView, {
    step: stepOf(pupil, cards), mode: 'cards', language: 'fr', ready: true, sending: false, unsent: null, earlier: null,
    onAnswer: () => {}, onRetry: () => {}, ...over,
  }));
const read = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,:)])/g, '$1');
const textOf = (pupil: Live, over?: Partial<ComponentProps<typeof TogetherView>>): string => read(htmlOf(pupil, over));

describe('the screen of a pupil (leerling)', () => {
  it('waits for the teacher (leerkracht)', () => {
    const html = htmlOf(fakeClass({ pupils: 1 }).pupil(0));
    expect(html).toContain('role="status"');
    expect(read(html)).toContain('Wacht op je leerkracht Straks verschijnt hier een zin.');
  });

  it('asks with ten cards, and says that the first choice counts', async () => {
    const { pupil } = await asked();
    const html = htmlOf(pupil);
    expect(html.match(/<button[^>]*class="card"/g)).toHaveLength(10);
    expect(read(html)).toContain('wij gaan');
    expect(read(html)).toContain('Je kan maar één keer kiezen.');
  });

  it('shows cards that take no choice yet', async () => {
    const { pupil } = await asked();
    expect(htmlOf(pupil)).not.toMatch(/<button[^>]*disabled/);
    const html = htmlOf(pupil, { ready: false });
    expect(html.match(/<button[^>]*class="card is-early"[^>]*disabled=""/g)).toHaveLength(10);
  });

  it('asks with a field', async () => {
    const { pupil } = await asked();
    const html = htmlOf(pupil, { mode: 'typing' });
    expect(html).toMatch(/<input[^>]*maxlength="60"/i);
    expect(html).not.toContain('class="card"');
    expect(read(html)).toContain('Stuur');
    expect(read(html)).toContain('Enter om te sturen');
  });

  it('keeps the result for the discussion', async () => {
    const { pupil } = await asked();
    await answer(pupil, 'nous allez');
    const text = textOf(pupil);
    expect(text).toContain('Jouw antwoord nous allez');
    expect(text).toContain('Verstuurd. Kijk naar het bord.');
    for (const verdict of ['Juist', 'Nog niet', 'nous allons', 'verkeerde persoon']) expect(text).not.toContain(verdict);
  });

  it('says that the answer is on its way', async () => {
    const { pupil } = await asked();
    await answer(pupil, 'nous allez');
    const text = textOf(pupil, { sending: true });
    expect(text).toContain('Je antwoord wordt verstuurd…');
    expect(text).not.toContain('Verstuurd.');
  });

  it('shows the own mistake next to the right form', async () => {
    const { board, pupil } = await asked();
    await answer(pupil, 'nous allez');
    await board.show();
    const text = textOf(pupil);
    expect(text).toMatch(/Nog niet.*Jij nous allez.*verkeerde persoon.*vorm van vous.*Juist nous allons.*Kijk naar het bord\./);
  });

  it('cheers a right answer', async () => {
    const { board, pupil } = await asked();
    await answer(pupil, 'nous allons');
    await board.show();
    const text = textOf(pupil);
    expect(text).toContain('Juist!');
    expect(text).toContain('nous allons');
    expect(text).not.toContain('Nog niet');
    expect(text).not.toContain('Jij');
  });

  it('shows the right form to a pupil that comes late', async () => {
    const { board, pupil } = await asked();
    await board.show();
    expect(textOf(pupil)).toMatch(/Deze vraag is al besproken\. Juist nous allons.*Straks komt er een nieuwe\./);
  });

  it('counts the own answers at the end', async () => {
    const { board, pupil } = await asked();
    await answer(pupil, 'nous allons');
    await board.show();
    await board.end();
    expect(textOf(pupil)).toContain('Klaar! Je had 1 van je 1 antwoorden juist.');
  });

  it('gives no score without answers, or when the first ones are overwritten', async () => {
    const { board, cls, pupil } = await asked();
    await board.show();
    await board.end();
    expect(textOf(pupil)).toContain('Klaar!');
    expect(textOf(pupil)).not.toContain('Je had');
    await cls.board().publish(ROUND, { ...nousAllons, n: 41, phase: 'end' });
    expect(textOf(pupil)).toContain('Klaar!');
    expect(textOf(pupil)).not.toContain('Je had');
  });

  it('asks for a reload when the question cannot be shown', async () => {
    const { cls, pupil } = await asked();
    await cls.board().publish(ROUND, { v: 2 });
    expect(textOf(pupil)).toContain('Deze vraag kan niet getoond worden. Herlaad de pagina.');
  });

  it('keeps an answer that did not leave, instead of the cards', async () => {
    const { pupil } = await asked();
    const html = htmlOf(pupil, { unsent: 'nous allez' });
    expect(html).not.toContain('class="card"');
    expect(html).toMatch(/<button[^>]*>Stuur opnieuw<\/button>/);
    expect(read(html)).toMatch(/Jouw antwoord nous allez Je antwoord is niet verstuurd\./);
  });

  it('keeps it also when the board shows the right form', async () => {
    const { board, pupil } = await asked();
    await board.show();
    const text = textOf(pupil, { unsent: 'nous allez' });
    expect(text).toMatch(/Jouw antwoord nous allez Je antwoord is niet verstuurd\. Juist nous allons.*Stuur opnieuw/);
    expect(text).not.toContain('al besproken');
  });

  it('says what became of the last answer', async () => {
    const { board, pupil } = await asked();
    expect(textOf(pupil)).not.toContain('Je vorige antwoord');
    expect(textOf(pupil, { earlier: 'sending' })).toContain('Je vorige antwoord wordt nog verstuurd…');
    expect(textOf(pupil, { earlier: 'late' })).toContain('Je vorige antwoord kwam misschien te laat voor het bord.');
    expect(textOf(pupil, { earlier: 'lost' })).toContain('Je vorige antwoord is niet aangekomen.');
    await board.show();
    await board.end();
    expect(textOf(pupil)).not.toContain('Je laatste antwoord');
    expect(textOf(pupil, { earlier: 'sending' })).toContain('Je laatste antwoord wordt nog verstuurd…');
    expect(textOf(pupil, { earlier: 'late' })).toContain('Je laatste antwoord kwam misschien te laat voor het bord.');
    expect(textOf(pupil, { earlier: 'lost' })).toContain('Je laatste antwoord is niet aangekomen.');
  });
});

describe('the first moment of a question', () => {
  afterEach(() => void vi.useRealTimers());

  it('takes a choice after 400 ms', () => {
    vi.useFakeTimers();
    const draw = vi.fn();
    const gate = createGate(draw);
    gate.openSoon(1);
    vi.advanceTimersByTime(399);
    expect(gate.isOpen(1)).toBe(false);
    expect(draw).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(gate.isOpen(1)).toBe(true);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('starts again for each question', () => {
    vi.useFakeTimers();
    const gate = createGate(() => {});
    gate.openSoon(1);
    vi.advanceTimersByTime(400);
    expect(gate.isOpen(2)).toBe(false);
    const stop = gate.openSoon(2);
    vi.advanceTimersByTime(300);
    stop();
    gate.openSoon(3);
    vi.advanceTimersByTime(399);
    expect([1, 2, 3].filter(gate.isOpen)).toEqual([1]);
    vi.advanceTimersByTime(1);
    expect([1, 2, 3].filter(gate.isOpen)).toEqual([3]);
  });
});

describe('sending an answer', () => {
  async function sending() {
    const { cls, board, pupil } = await asked();
    const draw = vi.fn();
    const sender = createSender(pupil, cards, draw);
    const now = () => {
      const step = stepOf(pupil, cards);
      if (!('round' in step)) throw new Error(`no question: ${step.at}`);
      return step;
    };
    const send = (text: string): void => sender.send(now().round, now().question, text);
    const retry = (): void => sender.retry(now().round);
    const look = () => { const step = stepOf(pupil, cards); return { at: step.at, ...sender.look(step) }; };
    /** The write ends, and the screen hears of it. */
    const settled = async (end: () => void): Promise<void> => {
      const drawn = draw.mock.calls.length;
      end();
      await vi.waitFor(() => expect(draw.mock.calls.length).toBeGreaterThan(drawn));
    };
    return { cls, board, pupil, draw, sender, send, retry, look, settled };
  }

  it('sends the first choice only', async () => {
    const { cls, pupil, draw, send, look } = await sending();
    const before = cls.writes();
    send('nous allez');
    expect(draw).toHaveBeenCalledTimes(1);
    expect(look()).toEqual({ at: 'sent', sending: true, unsent: null, earlier: null });
    send('nous allons');
    await vi.waitFor(() => expect(look()).toEqual({ at: 'sent', sending: false, unsent: null, earlier: null }));
    expect(draw).toHaveBeenCalledTimes(2);
    expect(cls.writes()).toBe(before + 1);
    expect(stepOf(pupil, cards)).toMatchObject({ text: 'nous allez' });
  });

  it('sends nothing without a letter', async () => {
    const { cls, send, look } = await sending();
    const before = cls.writes();
    send('\u0301');
    expect(cls.writes()).toBe(before);
    expect(look()).toMatchObject({ at: 'ask', sending: false });
  });

  it('keeps an answer that fails, until the pupil sends it again', async () => {
    const { cls, sender, send, retry, look, settled } = await sending();
    const fails = cls.failNext('UNAVAILABLE');
    send('nous allez');
    expect(sender.isOpen()).toBe(true);
    await settled(fails);
    expect(sender.isOpen()).toBe(false);
    expect(look()).toEqual({ at: 'ask', sending: false, unsent: 'nous allez', earlier: null });
    retry();
    expect(look()).toEqual({ at: 'sent', sending: true, unsent: null, earlier: null });
    await vi.waitFor(() => expect(look()).toEqual({ at: 'sent', sending: false, unsent: null, earlier: null }));
  });

  it('keeps the first choice after a failure', async () => {
    const { cls, send, look, settled } = await sending();
    const fails = cls.failNext('UNAVAILABLE');
    send('nous allez');
    await settled(fails);
    send('nous allons');
    expect(look()).toMatchObject({ at: 'ask', unsent: 'nous allez' });
  });

  it('can still send it when the board shows the right form', async () => {
    const { cls, board, retry, send, look, settled } = await sending();
    const fails = cls.failNext('UNAVAILABLE');
    send('nous allez');
    await board.show();
    expect(look()).toEqual({ at: 'shown', sending: true, unsent: null, earlier: null });
    await settled(fails);
    expect(look()).toEqual({ at: 'missed', sending: false, unsent: 'nous allez', earlier: null });
    retry();
    await vi.waitFor(() => expect(look()).toMatchObject({ at: 'shown', sending: false }));
    expect(board.result()).toMatchObject({ given: 1 });
  });

  it('says that it is lost when the board asks the next question, until the pupil answers that', async () => {
    const { cls, board, retry, send, look, settled } = await sending();
    const fails = cls.failNext('UNAVAILABLE');
    send('nous allez');
    await board.show();
    await board.next('any');
    expect(look()).toEqual({ at: 'ask', sending: false, unsent: null, earlier: 'sending' });
    await settled(fails);
    expect(look()).toEqual({ at: 'ask', sending: false, unsent: null, earlier: 'lost' });
    const before = cls.writes();
    retry();
    expect(cls.writes()).toBe(before);
    send('nous allez');
    expect(look()).toEqual({ at: 'sent', sending: true, unsent: null, earlier: null });
  });

  it('says it also when the pupil answered the next question already', async () => {
    const { cls, board, sender, send, look, settled } = await sending();
    const fails = cls.failNext('UNAVAILABLE');
    send('nous allez');
    await board.show();
    await board.next('any');
    send('nous allez');
    await vi.waitFor(() => expect(look()).toMatchObject({ at: 'sent', sending: false }));
    expect(sender.isOpen()).toBe(true);
    await settled(fails);
    expect(sender.isOpen()).toBe(false);
    expect(look()).toEqual({ at: 'sent', sending: false, unsent: null, earlier: 'lost' });
  });

  it('says it at the end', async () => {
    const { cls, board, send, look, settled } = await sending();
    const fails = cls.failNext('UNAVAILABLE');
    send('nous allez');
    await board.show();
    await board.end();
    await settled(fails);
    expect(look()).toEqual({ at: 'end', sending: false, unsent: null, earlier: 'lost' });
  });

  it('says that an answer maybe came too late, until the pupil answers again', async () => {
    const { cls, board, send, look, settled } = await sending();
    const arrives = cls.holdNext();
    send('nous allez');
    await board.show();
    await board.next('any');
    expect(look()).toEqual({ at: 'ask', sending: false, unsent: null, earlier: 'sending' });
    await settled(arrives);
    expect(look()).toEqual({ at: 'ask', sending: false, unsent: null, earlier: 'late' });
    send('nous allez');
    expect(look()).toMatchObject({ at: 'sent', earlier: null });
  });

  it('says it at the end too', async () => {
    const { cls, board, send, look, settled } = await sending();
    const arrives = cls.holdNext();
    send('nous allez');
    await board.show();
    await board.end();
    expect(look()).toEqual({ at: 'end', sending: false, unsent: null, earlier: 'sending' });
    await settled(arrives);
    expect(look()).toEqual({ at: 'end', sending: false, unsent: null, earlier: 'late' });
  });

  it('says nothing of an answer that arrives while the board shows the question', async () => {
    const { cls, board, send, look, settled } = await sending();
    const arrives = cls.holdNext();
    send('nous allez');
    await board.show();
    await settled(arrives);
    expect(board.result()).toMatchObject({ given: 1 });
    await board.next('any');
    expect(look()).toEqual({ at: 'ask', sending: false, unsent: null, earlier: null });
  });

  it('believes the slot when a write arrived after all', async () => {
    const { cls, board, pupil, send, look, settled } = await sending();
    const fails = cls.failNext('UNAVAILABLE');
    send('nous allez');
    const kept = pupil.slot()['Vraag 1'];
    await settled(fails);
    cls.raw(0, 'Vraag 1', kept);
    expect(look()).toEqual({ at: 'sent', sending: false, unsent: null, earlier: null });
    await board.show();
    await board.next('any');
    expect(look()).toEqual({ at: 'ask', sending: false, unsent: null, earlier: null });
  });
});
