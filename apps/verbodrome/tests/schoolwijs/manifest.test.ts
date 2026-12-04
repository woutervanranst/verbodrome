import { describe, expect, it } from 'vitest';
import { errorTypeOf, milestoneKey, skillKey } from '../../schoolwijs/keys';
import { buildManifest } from '../../schoolwijs/manifest';
import { LANGS } from '../../src/config/languages';
import { tensesOf } from '../../src/config/tenses';
import { MISTAKES } from '../../src/trainer/kinds';
import { defaultLevel, tensesForLevel } from '../../src/trainer/selection';

const manifest = buildManifest();

describe('the Schoolwijs manifest', () => {
  it('lists the app under the subject of every language', () => {
    expect(manifest.subjects).toEqual(['frans', 'engels', 'latijn', 'spaans', 'italiaans', 'duits']);
  });

  // The limits of the upload check: a key or label outside them makes Schoolwijs refuse the ZIP.
  it('keeps every key and label within what Schoolwijs accepts', () => {
    const labels = { ...manifest.errorTypes, ...manifest.milestones, ...Object.fromEntries(Object.entries(manifest.skills).map(([key, skill]) => [key, skill.label])) };
    for (const [key, label] of Object.entries(labels)) {
      expect(key).toMatch(/^[a-z0-9][a-z0-9_-]{0,39}$/);
      expect(label.length, label).toBeLessThanOrEqual(80);
    }
    expect(manifest.title.length).toBeLessThanOrEqual(60);
    expect(manifest.summary.length).toBeLessThanOrEqual(160);
  });

  it('has a skill for every tense that is taught at school and can be asked', () => {
    expect(manifest.skills['fr-indicative-perfect']).toEqual({ label: 'Frans: passé composé', goals: [] });
    for (const language of LANGS) {
      for (const id of tensesForLevel(language, 'g3')) expect(manifest.skills, `${language} ${id}`).toHaveProperty(skillKey(language, id));
    }
  });

  it('never gives two tenses the same key', () => {
    const keys = LANGS.flatMap(language => tensesOf(language).map(tense => skillKey(language, tense.id)));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('names every kind of mistake', () => {
    for (const kind of [...Object.keys(MISTAKES), 'person', 'tense:indicative.present']) expect(manifest.errorTypes, kind).toHaveProperty(errorTypeOf(kind));
  });

  it('has the milestones of every language, with one per tense of its starting level', () => {
    for (const language of LANGS) {
      for (const name of ['start', 'fixed', 'flawless'] as const) expect(manifest.milestones).toHaveProperty(milestoneKey(language, name));
      for (const id of tensesForLevel(language, defaultLevel(language))) expect(manifest.milestones).toHaveProperty(skillKey(language, id));
    }
  });
});

describe('the assignment form', () => {
  const { settings } = manifest;

  it('has at most the 20 fields and 50 options Schoolwijs allows', () => {
    expect(Object.keys(settings).length).toBeLessThanOrEqual(20);
    for (const field of Object.values(settings)) if ('options' in field) expect(field.options.length).toBeLessThanOrEqual(50);
  });

  it('offers the tenses of the chosen language only, starting from its starting level', () => {
    for (const language of LANGS) {
      const field = settings[`tenses-${language}`];
      if (field?.type !== 'multi') throw new Error(`no tenses for ${language}`);
      expect(field.showIf).toEqual({ language });
      expect(field.default).toEqual(tensesForLevel(language, defaultLevel(language)));
      expect(field.options.map(option => option.value)).toEqual(expect.arrayContaining([...field.default]));
    }
  });

  it('asks for a verb level only where a language has more than one', () => {
    expect(settings['level-fr']).toMatchObject({ type: 'choice', default: 'g1', showIf: { language: 'fr' } });
    expect(settings).not.toHaveProperty('level-it');
  });
});
