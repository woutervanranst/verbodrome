const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta']);

let keyboard = false;

/**
 * The learner works with the keyboard: the last input was a key, not a tap or a click. Only then does
 * the app put the cursor in a field itself. On a phone or a tablet the keyboard would cover the question.
 */
export const usesKeyboard = (): boolean => keyboard;

export function watchKeyboard(target: EventTarget): void {
  target.addEventListener('keydown', event => { if (!MODIFIERS.has((event as KeyboardEvent).key)) keyboard = true; }, true);
  target.addEventListener('pointerdown', () => { keyboard = false; }, true);
}
