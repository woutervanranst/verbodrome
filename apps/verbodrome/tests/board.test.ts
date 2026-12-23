import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { choiceOf, createBoard, ROUND, slotKey } from '../schoolwijs/live';
import type { Board, Practice, Round } from '../schoolwijs/live';
import { seeded } from '../src/trainer/seeded';
import { selectionForLevel } from '../src/trainer/selection';
import { BoardView } from '../src/ui/Board';
import { createActions } from '../src/ui/live';
import { fakeClass, read, roundOf } from './schoolwijs/fake-class';

const cards: Practice = {
  selection: { ...selectionForLevel('fr', 'lager'), tenses: ['indicative.present'] }, mode: 'cards', length: 10,
};
const typing: Practice = { ...cards, mode: 'typing' };

/** A class with the board on "nous allons", and what the pupils answered to it. */
async function asked(answers: readonly string[], { practice = cards, over = {}, ...options }: {
  practice?: Practice; over?: Partial<Round>; pupils?: number; names?: 'public' | 'teacher'; groups?: number;
} = {}) {
  const cls = fakeClass({ pupils: 4, ...options });
  const round = roundOf(over);
  await cls.board().publish(ROUND, round);
  const board = createBoard(cls.board(), practice, seeded(1));
  for (const [at, text] of answers.entries()) {
    await cls.pupil(at).submit(slotKey(round.n), choiceOf(round, board.question()!, text, practice));
  }
  return { cls, board };
}

const htmlOf = (board: Board, practice = cards, failed = false): string =>
  renderToStaticMarkup(createElement(BoardView, { board, practice, failed, onDo: () => {} }));
const textOf = (board: Board, practice = cards): string => read(htmlOf(board, practice));
const buttonsOf = (board: Board, practice = cards): string[] =>
  [...htmlOf(board, practice).matchAll(/<button[^>]*>([^<]*)</g)].map(match => match[1]!);

describe('the screen of the board (digibord)', () => {
  it('shows the start', () => {
    const board = createBoard(fakeClass({ pupils: 4 }).board(), cards);
    const text = textOf(board);
    for (const part of ['Samen oefenen', 'présent', '10 vragen · kiezen', '4 leerlingen doen mee']) expect(text).toContain(part);
    expect(textOf(board, typing)).toContain('10 vragen · typen');
    expect(buttonsOf(board)).toEqual(['Start']);
  });

  it('counts the pupils (leerlingen) that take part', () => {
    const cls = fakeClass({ pupils: 2 });
    cls.leave(0);
    expect(textOf(createBoard(cls.board(), cards))).toContain('1 leerling doet mee');
    cls.leave(1);
    expect(textOf(createBoard(cls.board(), cards))).toContain('Nog niemand doet mee');
  });

  it('shows who is ready and not the answer', async () => {
    const { board } = await asked(['nous allons', 'nous allez']);
    const text = textOf(board);
    expect(text).toContain('wij gaan');
    expect(text).toContain('Vraag 1 van 10');
    expect(text).toContain('2 van 4 klaar');
    expect(text).not.toContain('nous allons');
    expect(text).not.toContain('juist');
    expect(buttonsOf(board)).toEqual(['Toon']);
  });

  it('shows the result', async () => {
    const { board } = await asked(['nous allons', 'nous allez', 'nous allez', 'nous vont']);
    await board.show();
    const text = textOf(board);
    for (const part of [
      '1 van 4 juist', '3 leerlingen: verkeerde persoon. Het vaakst: nous allez (2).', 'nous allons', 'Zo kom je eraan', 'vous allez',
    ]) expect(text).toContain(part);
    expect(buttonsOf(board)).toEqual(['Meer uitleg', 'Nog zo een', 'Volgende']);
  });

  it('explains the form when nobody answered', async () => {
    const { board } = await asked([]);
    await board.show();
    const text = textOf(board);
    expect(text).toContain('Niemand antwoordde.');
    expect(text).toContain('Zo kom je eraan');
    expect(text).not.toContain('Iedereen');
  });

  it('says that everybody was right', async () => {
    const { board } = await asked(['nous allons', 'nous allons']);
    await board.show();
    expect(textOf(board)).toContain('Iedereen had het juist!');
  });

  it('offers the end after the last question', async () => {
    const { board } = await asked([]);
    await board.show();
    expect(buttonsOf(board, { ...cards, length: 1 })).toEqual(['Meer uitleg', 'Nog zo een', 'Naar het einde']);
  });

  it('counts on after the last question', async () => {
    const { board } = await asked([], { over: { n: 11 } });
    expect(textOf(board)).toMatch(/Vraag 11 (?!van)/);
  });

  it('shows the groups in the card with the result, by number only when there are many', async () => {
    const cardOf = async (groups: number): Promise<string> => {
      const { board } = await asked([], { pupils: groups, groups, over: { score: { all: [1, 4], groups: { 1: [1, 4] } } } });
      await board.show();
      return read(htmlOf(board).match(/<section class="digiboard__card.*?<\/section>/)![0]);
    };
    expect(await cardOf(6)).toMatch(/Niemand antwoordde\. Groep 1 25% Groep 2 – .*Groep 6 –/);
    const many = await cardOf(10);
    expect(many).toMatch(/Groepen 1 25% 2 – .*10 –/);
    expect(many).not.toContain('Groep 1 ');
  });

  it('orders the groups at the end', async () => {
    const { board } = await asked([], {
      groups: 4, over: { phase: 'end', score: { all: [11, 14], groups: { 1: [1, 4], 2: [4, 4], 3: [1, 2], 4: [4, 4] } } },
    });
    const text = textOf(board);
    expect(text).toContain('Klaar!');
    expect(text).toContain('79% van de antwoorden was juist.');
    // Equal percentages share a place, and a group with too few answers has none.
    expect(text).toMatch(/1\. Groep 2 100% 1\. Groep 4 100% 3\. Groep 1 25% Groep 3 –/);
    // Not green: the teacher (leerkracht) who wants to stop does not have to click.
    expect(htmlOf(board)).toMatch(/<button[^>]*class="btn btn--plain btn--big"[^>]*>Nog een vraag</);
    expect(buttonsOf(board)).toEqual(['Nog een vraag']);
  });

  it('has an end without answers', async () => {
    const { board } = await asked([], { over: { phase: 'end' } });
    expect(textOf(board)).toContain('Niemand antwoordde.');
    expect(textOf(board)).not.toContain('%');
  });

  it('never shows a name or a spelling mistake', async () => {
    const { board } = await asked(['<b>dikke worst</b>', '<b>dikke worst</b>'], { practice: typing, names: 'public', groups: 2 });
    const look = (): void => {
      const html = htmlOf(board, typing);
      expect(html).not.toContain('Alias');
      expect(html).not.toContain('worst');
    };
    look();
    await board.show();
    expect(textOf(board, typing)).toContain('2 leerlingen maakten een spelfout.');
    look();
    await board.end();
    look();
  });

  it('says that a write failed', async () => {
    const { board } = await asked([]);
    expect(htmlOf(board)).not.toContain('role="alert"');
    expect(htmlOf(board, cards, true)).toMatch(/role="alert"[^>]*>Dat lukte niet\. Probeer het opnieuw\.</);
  });

  it('asks for a reload when the question cannot be shown', async () => {
    const cls = fakeClass({ pupils: 1 });
    await cls.board().publish(ROUND, { v: 2 });
    expect(textOf(createBoard(cls.board(), cards))).toContain('Deze vraag kan niet getoond worden. Herlaad de pagina.');
  });
});

describe('a click on the board', () => {
  async function clicking() {
    const { cls, board } = await asked([]);
    let now = 0;
    const draw = vi.fn();
    return { cls, board, draw, actions: createActions(draw, () => now), wait: (ms: number): void => { now += ms; } };
  }

  it('does not skip the discussion after a double click', async () => {
    const { board, actions, wait } = await clicking();
    actions.run(board.show);
    wait(499);
    actions.run(() => board.next('any'));
    expect(board.round()).toMatchObject({ n: 1, phase: 'shown' });
    wait(1);
    actions.run(() => board.next('any'));
    expect(board.round()).toMatchObject({ n: 2, phase: 'ask' });
  });

  it('draws at once, and says that it failed until the next click', async () => {
    const { cls, board, draw, actions, wait } = await clicking();
    const fails = cls.failNext('UNAVAILABLE');
    actions.run(board.show);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(board.round()).toMatchObject({ phase: 'shown' });
    expect(actions.failed()).toBe(false);

    fails();
    await vi.waitFor(() => expect(draw).toHaveBeenCalledTimes(2));
    expect(actions.failed()).toBe(true);
    expect(board.round()).toMatchObject({ phase: 'ask' });

    wait(1000);
    actions.run(board.show);
    expect(actions.failed()).toBe(false);
    expect(board.round()).toMatchObject({ phase: 'shown' });
  });

  it('says nothing about an old write when a later one went through', async () => {
    const { cls, board, draw, actions, wait } = await clicking();
    const fails = cls.failNext('UNAVAILABLE');
    actions.run(board.show);
    wait(1000);
    actions.run(() => board.next('any'));
    fails();
    await new Promise(resolve => setTimeout(resolve));
    expect(draw).toHaveBeenCalled();
    expect(actions.failed()).toBe(false);
    expect(board.round()).toMatchObject({ n: 2, phase: 'ask' });
  });
});

// No test has a layout engine, so this one reads the rules that make it.
describe('the groups (groepen) on the board', () => {
  const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
  const rule = (selector: string): string => css.split('\n').find(line => line.startsWith(`${selector} {`)) ?? '';

  it('go below each other when two do not fit next to each other', () => {
    expect(rule('.digiboard__groups > ul')).toContain('flex-wrap: wrap');
    expect(rule('.digiboard__groups li')).toContain('flex: 0 0 calc(50% - 14px)');
    expect(rule('.digiboard__groups.is-many > ul')).toContain('display: grid');
  });
});
