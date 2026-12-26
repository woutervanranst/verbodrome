import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createHost } from '../schoolwijs/host';
import type { Live, Session } from '../schoolwijs/sdk';
import { App } from '../src/App';
import { fakeClass } from './schoolwijs/fake-class';

// Node warns when the app looks for its storage.
vi.hoisted(() => Object.defineProperty(globalThis, 'localStorage', { value: undefined }));

const nothing = async (): Promise<void> => {};

const textIn = (live: Live | null): string => {
  const session: Session = {
    context: { mode: live?.role === 'host' ? 'classroom' : 'learner', variant: 'werkwoordstrainer-fr-lager', assignment: null, subject: null, settings: {} },
    live, ready: () => {}, progress: () => {}, on: () => () => {},
    storage: { get: async () => null, set: nothing },
    evidence: { answer: nothing, milestone: nothing },
    complete: nothing,
  };
  return renderToStaticMarkup(createElement(App, { host: createHost(session, null) })).replace(/<[^>]*>/g, ' ');
};

describe('the app in Schoolwijs', () => {
  it('opens the board, the pupil or the trainer', () => {
    const cls = fakeClass({ pupils: 1 });
    const board = textIn(cls.board()), pupil = textIn(cls.pupil(0)), alone = textIn(null);
    expect(board).toContain('Samen oefenen');
    expect(pupil).toContain('Wacht op je leerkracht');
    expect(alone).toContain('Wat wil je oefenen?');
    expect(alone).not.toContain('Samen oefenen');
  });
});
