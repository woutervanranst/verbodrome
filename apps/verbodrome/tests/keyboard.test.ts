import { describe, expect, it } from 'vitest';
import { usesKeyboard, watchKeyboard } from '../src/ui/keyboard';

const key = (name: string): Event => Object.assign(new Event('keydown'), { key: name });

describe('the keyboard', () => {
  it('is in use after a key, and no longer after a tap or a click', () => {
    const page = new EventTarget();
    watchKeyboard(page);
    expect(usesKeyboard()).toBe(false);
    page.dispatchEvent(key('Shift'));
    expect(usesKeyboard()).toBe(false);
    page.dispatchEvent(key('Enter'));
    expect(usesKeyboard()).toBe(true);
    page.dispatchEvent(new Event('pointerdown'));
    expect(usesKeyboard()).toBe(false);
  });
});
