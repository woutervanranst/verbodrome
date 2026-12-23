import { describe, expect, it, vi } from 'vitest';
import {
  answerIn, choiceOf, cleanText, createBoard, judge, MAX_TEXT, mistakeText, parseRound, questionOf, ROUND, slotKey, SLOTS, stepOf,
} from '../../schoolwijs/live';
import type { Board, Item, Mistake, Practice, Round } from '../../schoolwijs/live';
import { VARIANTS, variantTaskLevels } from '../../schoolwijs/variants';
import { LANGS } from '../../src/config/languages';
import { verbBy } from '../../src/config/verbs';
import { askable } from '../../src/trainer/question';
import { pieces, plain } from '../../src/trainer/rich';
import { seeded } from '../../src/trainer/seeded';
import { selectionForLevel } from '../../src/trainer/selection';
import { fakeClass } from './fake-class';

const lager = selectionForLevel('fr', 'lager');
const cards: Practice = { selection: lager, mode: 'cards', length: 10 };
const typing: Practice = { ...cards, mode: 'typing' };
const nous: Item = { verb: 'aller', tense: 'indicative.present', slot: '1p' };

const roundOf = (over: Partial<Round> = {}): Round => ({
  v: 1, id: 'abcd1234', n: 1, item: nous, seed: 7, phase: 'ask',
  score: { all: [0, 0], groups: {} }, recent: ['aller|indicative.present|1p'], ...over,
});

const roundOn = (board: Board): Round => {
  const round = board.round();
  if (typeof round === 'string') throw new Error(`no round: ${round}`);
  return round;
};

/** A class with the board on a chosen question, and a way for a pupil to answer it. */
async function asking(practice: Practice = cards, options: Partial<Parameters<typeof fakeClass>[0]> = {}, over: Partial<Round> = {}) {
  const cls = fakeClass({ pupils: 4, ...options });
  await cls.board().publish(ROUND, roundOf(over));
  const board = createBoard(cls.board(), practice, seeded(1));
  const answer = (pupil: number, text: string): Promise<void> => {
    const round = roundOn(board);
    return cls.pupil(pupil).submit(slotKey(round.n), choiceOf(round, board.question()!, text, practice));
  };
  return { cls, board, answer };
}

describe('the same numbers from a seed', () => {
  it('starts as mulberry32 does', () => {
    const random = seeded(12345);
    expect(random()).toBe(0.9797282677609473);
    expect(random()).toBe(0.3067522644996643);
  });
});

describe('the question of a round', () => {
  it('makes the same question from the same round on every device', async () => {
    const asked = VARIANTS.flatMap(variant => {
      const selection = selectionForLevel(variant.language, variantTaskLevels(variant).at(-1)!);
      const tenses = new Set(selection.tenses);
      const items = selection.verbs.flatMap(lemma => askable(verbBy(variant.language, lemma)!, tenses)
        .map(form => ({ verb: lemma, tense: form.tense.id, slot: form.slot })));
      const practice: Practice = { selection, mode: 'cards', length: 10 };
      return items.filter((_, at) => at % 40 === 0).map((item, at) => ({ practice, item, seed: at * 7919 + variant.language.length }));
    });
    expect(VARIANTS).toHaveLength(6);
    const shown = (make: typeof questionOf, one: (typeof asked)[number]) => {
      const question = make(one, one.practice)!;
      return [question.prompt, question.options];
    };
    const first = asked.map(one => shown(questionOf, one));

    vi.resetModules();
    const engine = await import('../../src/trainer/engine');
    await Promise.all(LANGS.map(engine.loadLanguage));
    const { setOwnVerbs } = await import('../../src/config/verbs');
    for (const language of LANGS) setOwnVerbs(language, [{ lemma: 'zelfbedacht', nl: { infinitive: 'dansen' } }]);
    const other = await import('../../schoolwijs/live');
    expect(other.questionOf).not.toBe(questionOf);
    const second = [...asked].reverse().map(one => shown(other.questionOf, one)).reverse();

    expect(second).toEqual(first);
  }, 120_000);

  it('keeps the last question, because a screen asks for it on every draw', () => {
    expect(questionOf({ item: nous, seed: 3 }, cards)).toBe(questionOf({ item: { ...nous }, seed: 3 }, { ...cards }));
  });

  it('gives other cards for another seed', () => {
    const order = (seed: number) => questionOf({ item: nous, seed }, cards)!.options.map(option => option.text);
    expect(order(1)).not.toEqual(order(2));
  });

  it('is nothing for a form that the selection cannot ask', () => {
    expect(questionOf({ item: { ...nous, verb: 'zzz' }, seed: 1 }, cards)).toBeNull();
  });
});

describe('the round in the state', () => {
  it('reads only a whole round of this version', () => {
    expect(parseRound(roundOf())).toEqual(roundOf());
    for (const bad of [
      null, 7, 'round', {}, { ...roundOf(), v: 2 }, { ...roundOf(), id: 'short' }, { ...roundOf(), n: 0 },
      { ...roundOf(), item: { verb: 'aller' } }, { ...roundOf(), seed: -1 }, { ...roundOf(), seed: 2 ** 32 },
      { ...roundOf(), phase: 'other' }, { ...roundOf(), score: { all: [0], groups: {} } },
      { ...roundOf(), score: { all: [0, 0], groups: { '1': 'x' } } }, { ...roundOf(), recent: [1] },
    ]) expect(parseRound(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe('a text of a pupil', () => {
  it('has no control characters or lone surrogates and at most 60 characters', () => {
    expect(cleanText('  nous\u0000 all\u0007ons\n ')).toBe('nous allons');
    expect(cleanText('a\uD800b\uDC00c')).toBe('abc');
    expect(cleanText(`alle\u0301 a\u0307\u0307`)).toBe('all\u00E9 \u0227');
    expect(cleanText('x'.repeat(100))).toHaveLength(MAX_TEXT);
    expect(cleanText(`${'x'.repeat(59)}😀`)).toBe('x'.repeat(59));
  });
});

describe('the board', () => {
  it('starts once, with a new id for each session', async () => {
    const cls = fakeClass({ pupils: 4 });
    const board = createBoard(cls.board(), cards, seeded(1));
    expect(board.round()).toBe('none');
    expect(board.question()).toBeNull();
    expect(board.ready()).toEqual({ done: 0, of: 4 });
    await board.start();
    const round = roundOn(board);
    expect(round).toMatchObject({ v: 1, n: 1, phase: 'ask', score: { all: [0, 0], groups: {} } });
    expect(round.id).toHaveLength(8);
    expect(round.recent).toEqual([`${round.item.verb}|${round.item.tense}|${round.item.slot}`]);
    expect(board.question()!.slot).toBe(round.item.slot);

    const other = createBoard(fakeClass({ pupils: 1 }).board(), cards, seeded(2));
    await other.start();
    expect(roundOn(other).id).not.toBe(round.id);
  });

  it('writes nothing for a second start, or a show after the answer is shown', async () => {
    const { cls, board } = await asking();
    let before = cls.writes();
    await board.start();
    expect(cls.writes()).toBe(before);
    await board.show();
    before = cls.writes();
    await board.show();
    await board.start();
    expect(cls.writes()).toBe(before);
    expect(roundOn(board)).toMatchObject({ n: 1, phase: 'shown' });
  });

  it('counts who is ready without judging', async () => {
    const { board, answer } = await asking();
    await answer(0, 'nous allons');
    await answer(1, 'nous allez');
    expect(board.ready()).toEqual({ done: 2, of: 4 });
    expect(board.result()).toBeNull();
  });

  it('leaves an offline pupil out, unless the answer is there', async () => {
    const { cls, board, answer } = await asking();
    await answer(0, 'nous allons');
    cls.leave(0);
    cls.leave(1);
    expect(board.ready()).toEqual({ done: 1, of: 3 });
  });

  it('names the most common mistake by its kind', async () => {
    const { board, answer } = await asking();
    for (const [at, text] of ['nous allons', 'nous allez', 'nous allez', 'nous vont'].entries()) await answer(at, text);
    await board.show();
    const result = board.result()!;
    expect(result).toMatchObject({ right: 1, given: 4, mistake: { kind: 'person', count: 3, exampleCount: 2 } });
    expect(result.mistake!.example!.text).toBe('nous allez');
  });

  const mostCommonOf = async (...texts: string[]) => {
    const { board, answer } = await asking(typing);
    for (const [at, text] of texts.entries()) await answer(at, text);
    await board.show();
    const { kind, count, example, exampleCount } = board.result()!.mistake!;
    return { kind, count, example: example!.text, exampleCount };
  };

  // In code-point order: `person`, `tense:indicative.near_future`, `tense:indicative.perfect`.
  it('takes of two kinds with as many answers the one with the most equal answers', async () => {
    expect(await mostCommonOf('nous allez', 'vous allez', 'nous allons aller', 'nous allons aller'))
      .toEqual({ kind: 'tense:indicative.near_future', count: 2, example: 'nous allons aller', exampleCount: 2 });
  });

  it('takes of two equal kinds the first in code-point order', async () => {
    expect(await mostCommonOf('nous sommes allés', 'nous sommes allés', 'nous allons aller', 'nous allons aller'))
      .toMatchObject({ kind: 'tense:indicative.near_future', example: 'nous allons aller' });
  });

  it('quotes of two answers given as often the first in code-point order', async () => {
    expect(await mostCommonOf('vous allez', 'nous allez'))
      .toEqual({ kind: 'person', count: 2, example: 'nous allez', exampleCount: 1 });
  });

  it('judges each text once for a question', async () => {
    const { board, answer } = await asking(typing);
    await answer(0, 'nous allez');
    await board.show();
    expect(board.result()!.mistake!.example).toBe(board.result()!.mistake!.example);
  });

  it('accepts the feminine form on the board', async () => {
    const { board, answer } = await asking(typing, {}, { item: { ...nous, tense: 'indicative.perfect' } });
    await answer(0, 'nous sommes allées');
    await board.show();
    expect(board.result()).toEqual({ right: 1, given: 1, mistake: null });
  });

  it('never quotes a spelling mistake', async () => {
    const { board, answer } = await asking(typing);
    await answer(0, '<b>dikke worst</b>');
    await answer(1, '<b>dikke worst</b>');
    await board.show();
    expect(board.result()).toEqual({ right: 0, given: 2, mistake: { kind: 'spelling', count: 2, example: null, exampleCount: 0 } });
    expect(JSON.stringify(board.result())).not.toContain('worst');
  });

  it('quotes no stack of marks from a slot', async () => {
    const { cls, board } = await asking(typing);
    const text = `nous allo${'\u0307'.repeat(10)}ns`;
    cls.raw(0, slotKey(1), { summary: 'x', data: { v: 1, id: 'abcd1234', n: 1, item: nous, seed: 7, text } });
    await board.show();
    // NFC keeps the one mark that makes a letter with the o.
    expect(board.result()!.mistake!.example!.text).toBe('nous all\u022Fns');
  });

  it('reads an answer that arrives with loose accents', async () => {
    const { cls, board } = await asking(typing, {}, { item: { ...nous, tense: 'indicative.perfect' } });
    const text = 'nous sommes alle\u0301s';
    cls.raw(0, slotKey(1), { summary: 'x', data: { v: 1, id: 'abcd1234', n: 1, item: { ...nous, tense: 'indicative.perfect' }, seed: 7, text } });
    await board.show();
    expect(board.result()).toEqual({ right: 1, given: 1, mistake: null });
  });

  it('ignores a slot that is no answer', async () => {
    const data = { v: 1, id: 'abcd1234', n: 1, item: nous, seed: 7, text: 'nous allons' };
    const garbage: unknown[] = [
      null,
      5,
      { summary: 'x' },
      { summary: 'x', data: '<img src=x onerror=alert(1)>' },
      { summary: 'x', data: { ...data, id: 'zzzz9999' } },
      { summary: 'x', data: { ...data, n: 41 } },
      { summary: 'x', data: { ...data, text: 'x'.repeat(8000) } },
      { summary: 'x', data: { ...data, text: '' } },
      { summary: 'x', data: { ...data, v: 2 } },
      { summary: 'x', data: { ...data, item: null } },
      { summary: 'x', data: { ...data, seed: 'x' } },
    ];
    for (const choice of garbage) {
      const { cls, board } = await asking();
      cls.raw(0, slotKey(1), choice);
      expect(board.ready(), JSON.stringify(choice)).toEqual({ done: 0, of: 4 });
      await board.show();
      expect(board.result()).toEqual({ right: 0, given: 0, mistake: null });
      expect(stepOf(cls.pupil(0), cards).at).toBe('missed');
    }
    expect(answerIn({ [slotKey(1)]: { summary: 'x', data } }, { id: 'abcd1234', n: 1 })).toEqual(data);
  });

  it('shows the same after a reload', async () => {
    const { cls, board, answer } = await asking(cards, { groups: 2 });
    const seen = (one: Board) => [one.round(), one.ready(), one.result(), one.score(), one.standings()];
    const reloaded = () => seen(createBoard(cls.board(), cards, seeded(9)));
    await answer(0, 'nous allons');
    await answer(1, 'nous allez');
    await answer(2, 'nous allons');
    expect(reloaded()).toEqual(seen(board));
    await board.show();
    expect(board.result()).not.toBeNull();
    expect(reloaded()).toEqual(seen(board));
    await board.end();
    expect(roundOn(board).phase).toBe('end');
    expect(reloaded()).toEqual(seen(board));
  });

  it('adds a question to the score once', async () => {
    const { board, answer } = await asking(cards, { groups: 2 });
    for (const [at, text] of ['nous allons', 'nous allons', 'nous allez', 'nous allons'].entries()) await answer(at, text);
    await board.show();
    expect(board.score()).toEqual([3, 4]);
    await board.end();
    await board.end();
    expect(board.score()).toEqual([3, 4]);
    await board.next('any');
    expect(roundOn(board)).toMatchObject({ n: 2, phase: 'ask', score: { all: [3, 4], groups: { '1': [1, 2], '2': [2, 2] } } });
    expect(board.score()).toEqual([3, 4]);
  });

  it('does not leave a question before its answer is shown', async () => {
    const { cls, board, answer } = await asking();
    await answer(0, 'nous allons');
    const before = cls.writes();
    await board.next('any');
    await board.next('similar');
    await board.end();
    expect(cls.writes()).toBe(before);
    expect(roundOn(board)).toMatchObject({ n: 1, phase: 'ask' });
  });

  it('keeps the tense and changes the verb for one more of the same', async () => {
    const { cls } = await asking();
    const random = seeded(3);
    for (let i = 0; i < 50; i++) {
      await cls.board().publish(ROUND, roundOf());
      const board = createBoard(cls.board(), cards, random);
      await board.show();
      await board.next('similar');
      expect(roundOn(board).item.tense).toBe(nous.tense);
      expect(roundOn(board).item.verb).not.toBe(nous.verb);
    }
  });

  it('asks another person when there is only one verb', async () => {
    const one: Practice = { ...cards, selection: { ...lager, verbs: ['aller'] } };
    const { board } = await asking(one);
    for (let i = 0; i < 20; i++) {
      const before = roundOn(board).item;
      await board.show();
      await board.next('similar');
      expect(roundOn(board).item).toMatchObject({ verb: 'aller', tense: before.tense });
      expect(roundOn(board).item.slot).not.toBe(before.slot);
    }
  });

  it('does not ask the last 40 again while something else is left', async () => {
    const { board } = await asking();
    for (let i = 0; i < 90; i++) {
      const before = roundOn(board).recent;
      await board.show();
      await board.next(i % 2 ? 'similar' : 'any');
      const { item, recent } = roundOn(board);
      expect(before).not.toContain(`${item.verb}|${item.tense}|${item.slot}`);
      expect(recent).toEqual([...before, `${item.verb}|${item.tense}|${item.slot}`].slice(-40));
    }
  });

  it('repeats an older question, not the last one, when nothing else is left', async () => {
    const tiny: Practice = { ...cards, selection: { ...lager, verbs: ['aller'], tenses: ['indicative.present'] } };
    const { board } = await asking(tiny);
    for (let i = 0; i < 20; i++) {
      const before = roundOn(board).item.slot;
      await board.show();
      await board.next('any');
      expect(roundOn(board).item.slot).not.toBe(before);
    }
  });

  it('goes on after 40 questions in 40 keys', async () => {
    const { cls, board, answer } = await asking();
    for (let n = 1; n <= 45; n++) {
      expect(roundOn(board).n).toBe(n);
      await answer(0, '€'.repeat(MAX_TEXT));
      expect(board.ready().done).toBe(1);
      await board.show();
      await board.next('any');
    }
    const slot = cls.pupil(0).slot();
    expect(Object.keys(slot)).toHaveLength(SLOTS);
    expect(Math.max(...Object.values(slot).map(choice => new TextEncoder().encode(JSON.stringify(choice)).length))).toBeLessThanOrEqual(620);
  });

  it('gives a group a percentage from 3 answers', async () => {
    const { board, answer } = await asking(cards, { pupils: 5, groups: 2 });
    // Group 1 is pupils 0, 2 and 4; group 2 is pupils 1 and 3.
    for (const [at, text] of ['nous allons', 'nous allons', 'nous allons', 'nous allons', 'nous allez'].entries()) await answer(at, text);
    expect(board.standings()).toEqual([{ group: 1, percent: null }, { group: 2, percent: null }]);
    await board.show();
    expect(board.standings()).toEqual([{ group: 1, percent: 67 }, { group: 2, percent: null }]);
  });

  it('orders the groups by number while playing and by percentage at the end', async () => {
    const score = { all: [6, 12] as const, groups: { '1': [1, 4] as const, '2': [1, 1] as const, '3': [3, 4] as const, '4': [1, 4] as const } };
    const { board } = await asking(cards, { pupils: 0 }, { score });
    expect(board.standings().map(one => one.group)).toEqual([1, 2, 3, 4]);
    await board.show();
    await board.end();
    expect(board.standings()).toEqual([
      { group: 3, percent: 75 }, { group: 1, percent: 25 }, { group: 4, percent: 25 }, { group: 2, percent: null },
    ]);
  });

  it('shows its own write at once, and keeps the round when the write fails', async () => {
    const { cls, board } = await asking();
    const fails = cls.failNext('UNAVAILABLE');
    const shown = board.show();
    expect(roundOn(board).phase).toBe('shown');
    expect(stepOf(cls.pupil(0), cards).at).toBe('ask');
    fails();
    await expect(shown).rejects.toThrow('UNAVAILABLE');
    expect(roundOn(board).phase).toBe('ask');
  });

  it('keeps an answer only when the write succeeds', async () => {
    const { cls, board, answer } = await asking();
    const fails = cls.failNext('UNAVAILABLE');
    const sent = answer(0, 'nous allons');
    expect(stepOf(cls.pupil(0), cards).at).toBe('sent');
    expect(board.ready().done).toBe(0);
    fails();
    await expect(sent).rejects.toThrow('UNAVAILABLE');
    expect(stepOf(cls.pupil(0), cards).at).toBe('ask');
  });

  it('says that a round it cannot show is broken, and writes nothing', async () => {
    for (const round of [{ ...roundOf(), v: 2 }, roundOf({ item: { ...nous, verb: 'zzz' } })]) {
      const cls = fakeClass({ pupils: 1 });
      await cls.board().publish(ROUND, round);
      const board = createBoard(cls.board(), cards);
      expect(board.round()).toBe('broken');
      const before = cls.writes();
      await board.start();
      await board.show();
      await board.next('any');
      await board.end();
      expect(cls.writes()).toBe(before);
      expect(stepOf(cls.pupil(0), cards)).toEqual({ at: 'broken' });
    }
  });
});

describe('what a pupil sees', () => {
  const pick = (cls: ReturnType<typeof fakeClass>) => stepOf(cls.pupil(0), cards);

  it('follows the board', async () => {
    const cls = fakeClass({ pupils: 2 });
    const board = createBoard(cls.board(), cards, seeded(4));
    expect(pick(cls)).toEqual({ at: 'waiting' });
    await board.start();
    const step = pick(cls);
    expect(step).toMatchObject({ at: 'ask', round: { n: 1 } });
    const question = board.question()!;
    await cls.pupil(0).submit(slotKey(1), choiceOf(roundOn(board), question, question.correct, cards));
    expect(pick(cls)).toMatchObject({ at: 'sent', text: question.correct, option: { correct: true } });
    await board.show();
    expect(pick(cls)).toMatchObject({ at: 'shown', text: question.correct, option: { correct: true } });
    await board.next('any');
    expect(pick(cls)).toMatchObject({ at: 'ask', round: { n: 2 } });
    await board.show();
    expect(pick(cls)).toMatchObject({ at: 'missed', round: { n: 2 } });
    await board.end();
    expect(pick(cls)).toEqual({ at: 'end', score: [1, 1] });
  });

  it('keeps the own end score until an answer changes', async () => {
    const cls = fakeClass({ pupils: 1 });
    await cls.board().publish(ROUND, roundOf({ phase: 'end' }));
    const send = (text: string) => cls.pupil(0).submit(slotKey(1), choiceOf(roundOf(), questionOf(roundOf(), cards)!, text, cards));
    const score = () => (pick(cls) as { score: unknown }).score;
    await send('nous allons');
    expect(score()).toEqual([1, 1]);
    expect(score()).toBe(score());
    await send('nous allez');
    expect(score()).toEqual([0, 1]);
  });

  it('counts the own end score without building the cards', async () => {
    const cls = fakeClass({ pupils: 1 });
    await cls.board().publish(ROUND, roundOf({ n: 2, phase: 'end' }));
    for (const [n, text] of [[1, 'nous allons'], [2, 'blabla']] as const) {
      const round = roundOf({ n, seed: n });
      await cls.pupil(0).submit(slotKey(n), choiceOf(round, questionOf(round, cards)!, text, cards));
    }
    const kept = questionOf({ item: nous, seed: 99 }, cards);
    expect(pick(cls)).toEqual({ at: 'end', score: [1, 2] });
    expect(questionOf({ item: nous, seed: 99 }, cards)).toBe(kept);
  });

  it('counts a wrong card as wrong where only its length marks differ from the right form', async () => {
    const selection = selectionForLevel('la', 'g3');
    const item: Item = { verb: 'tegere', tense: 'indicative.present', slot: '2s' };
    const round = roundOf({ item, seed: 1 });
    expect(questionOf(round, { ...cards, selection })!.options.find(option => option.text === 'tegīs')?.correct).toBe(false);
    for (const [mode, score] of [['cards', [0, 1]], ['typing', [1, 1]]] as const) {
      const practice: Practice = { selection, mode, length: 10 };
      const cls = fakeClass({ pupils: 1 });
      await cls.board().publish(ROUND, { ...round, phase: 'end' });
      await cls.pupil(0).submit(slotKey(1), choiceOf(round, questionOf(round, practice)!, 'tegīs', practice));
      expect(stepOf(cls.pupil(0), practice)).toEqual({ at: 'end', score });
    }
  });

  it('counts no own score after question 40, because the first answers are overwritten', async () => {
    const cls = fakeClass({ pupils: 1 });
    await cls.board().publish(ROUND, roundOf({ n: 41, phase: 'end' }));
    expect(pick(cls)).toEqual({ at: 'end', score: null });
  });
});

describe('the texts', () => {
  const question = questionOf({ item: nous, seed: 7 }, cards)!;
  const option = question.options.find(one => one.text === 'nous allez')!;
  const mistake = (count: number, exampleCount: number): Mistake => ({ kind: 'person', count, example: option, exampleCount });
  const spelling = (count: number): Mistake => ({ kind: 'spelling', count, example: null, exampleCount: 0 });

  it('says the most common mistake', () => {
    const text = (one: Mistake, mode: Practice['mode'] = 'cards') => plain(mistakeText(one, mode, 'fr'));
    expect(text(mistake(7, 7))).toBe('7 leerlingen kozen nous allez: verkeerde persoon, vorm van vous.');
    expect(text(mistake(1, 1))).toBe('1 leerling koos nous allez: verkeerde persoon, vorm van vous.');
    expect(text(mistake(7, 7), 'typing')).toBe('7 leerlingen typten nous allez: verkeerde persoon, vorm van vous.');
    expect(text(mistake(1, 1), 'typing')).toBe('1 leerling typte nous allez: verkeerde persoon, vorm van vous.');
    expect(text(mistake(7, 4))).toBe('7 leerlingen: verkeerde persoon. Het vaakst: nous allez (4).');
    expect(text(mistake(3, 1))).toBe('3 leerlingen: verkeerde persoon. Bijvoorbeeld: nous allez.');
    expect(text(spelling(7), 'typing')).toBe('7 leerlingen maakten een spelfout.');
    expect(text(spelling(1), 'typing')).toBe('1 leerling maakte een spelfout.');
  });

  // Latin has no pronoun for a person, so its name is Dutch and no form.
  it('names a person without a pronoun in Dutch', () => {
    const practice: Practice = { selection: selectionForLevel('la', 'g3'), mode: 'typing', length: 10 };
    const asked = questionOf({ item: { verb: 'tegere', tense: 'indicative.present', slot: '1s' }, seed: 1 }, practice)!;
    const example = judge(asked, 'tegis', practice);
    const text = mistakeText({ kind: 'person', count: 1, example, exampleCount: 1 }, 'typing', 'la');
    expect(plain(text)).toBe('1 leerling typte tegis: verkeerde persoon, vorm van de 2e persoon enkelvoud.');
    expect(pieces(text).filter(piece => piece.form).map(piece => piece.text)).toEqual(['tegis']);
  });

  it('sums up an answer for the teacher', () => {
    const round = roundOf();
    expect(choiceOf(round, question, 'nous allez', cards)).toEqual({
      summary: 'wij gaan: nous allez · verkeerde persoon',
      data: { v: 1, id: 'abcd1234', n: 1, item: nous, seed: 7, text: 'nous allez' },
    });
    expect(choiceOf(round, question, 'nous allons', cards).summary).toBe('wij gaan: nous allons · juist');
  });
});
