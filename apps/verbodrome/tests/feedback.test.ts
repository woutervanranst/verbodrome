import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { questionFor } from '../src/trainer/question';
import type { Option } from '../src/trainer/question';
import { selectionForLevel } from '../src/trainer/selection';
import { classify } from '../src/trainer/typed';
import { Feedback } from '../src/ui/Feedback';

const selection = selectionForLevel('fr', 'lager');
const question = questionFor(selection, { verb: 'aller', tense: 'indicative.present', slot: '1p' }, () => 0.5)!;

/** What a learner reads in Schoolwijs, with the table open. */
const textAfter = (picked: Option): string => renderToStaticMarkup(createElement(Feedback, {
  question, picked, recall: null, cheer: 'Knap!', tableOpen: true, advancing: false, hosted: true, last: false,
  onToggleTable: () => {}, onNext: () => {},
})).replace(/<[^>]*>/g, '');

describe('the feedback after an answer', () => {
  it('names the mistake, how to get to the right form, and all forms', () => {
    const text = textAfter(classify(question, 'nous allez', selection.tenses));
    for (const part of [
      'Nog niet', 'verkeerde persoon', 'vorm van vous', 'nous allons', 'Zo kom je eraan', 'Meer uitleg',
      'Alle vormen van de présent', 'vous allez',
    ]) expect(text).toContain(part);
  });

  it('explains nothing after a right answer', () => {
    const text = textAfter(classify(question, 'nous allons', selection.tenses));
    expect(text).toContain('Knap!');
    expect(text).toContain('Alle vormen van de présent');
    expect(text).not.toContain('Zo kom je eraan');
  });
});
