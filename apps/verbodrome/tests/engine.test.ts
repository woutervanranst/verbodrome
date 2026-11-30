import { describe, expect, it, vi } from 'vitest';

describe('language packs are loaded when a language is first practised', () => {
  it('starts with Dutch only and adds a language when it is asked for', async () => {
    // A fresh copy of the module: the shared one already has every language (see setup.ts).
    vi.resetModules();
    const engine = await import('../src/trainer/engine');
    expect(engine.isLoaded('nl')).toBe(true);
    expect(engine.isLoaded('de')).toBe(false);
    expect(() => engine.getCatalogue('de')).toThrow(/Language must be one of/);
    expect(engine.conjugate({ language: 'nl', infinitive: 'lopen', mood: 'indicative', tense: 'present', subject: '1sg' }).forms[0]?.text).toBe('ik loop');

    await engine.loadLanguage('de');
    expect(engine.isLoaded('de')).toBe(true);
    expect(engine.isLoaded('fr')).toBe(false);
    expect(engine.conjugate({ language: 'de', infinitive: 'machen', mood: 'indicative', tense: 'present', subject: '1sg' }).forms[0]?.text).toBe('ich mache');
    // Dutch and the Dutch explanations still work next to it.
    expect(engine.explain('de', engine.conjugate({ language: 'de', infinitive: 'machen', mood: 'indicative', tense: 'past', subject: '1sg' }).forms[0]!).sections.length).toBeGreaterThan(0);

    // Asking twice, or for two at once, is harmless.
    await Promise.all([engine.loadLanguage('de'), engine.loadLanguage('fr'), engine.loadLanguage('fr')]);
    expect(engine.getCatalogue('fr')).toHaveLength(25);
    expect(engine.getCatalogue('de')).toHaveLength(19);
  });
});
