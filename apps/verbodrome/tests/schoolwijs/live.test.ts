import { describe, expect, it } from 'vitest';
import { seeded } from '../../src/trainer/seeded';

describe('the same numbers from a seed', () => {
  it('starts as mulberry32 does', () => {
    const random = seeded(12345);
    expect(random()).toBe(0.9797282677609473);
    expect(random()).toBe(0.3067522644996643);
  });
});
