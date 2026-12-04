import { describe, expect, it } from 'vitest';
import { errorTypeOf, milestoneKey, skillKey } from '../../schoolwijs/keys';
import { buildManifest } from '../../schoolwijs/manifest';
import { LANGS } from '../../src/config/languages';
import { tensesOf } from '../../src/config/tenses';
import { MISTAKES } from '../../src/trainer/kinds';
import { defaultLevel, tensesForLevel } from '../../src/trainer/selection';

const manifest = buildManifest();

describe('the Schoolwijs manifest', () => {
  it('is for the last years of primary school and all of secondary school', () => {
    expect(manifest.grades).toEqual(['5', '6', 's1', 's2', 's3', 's4', 's5', 's6']);
  });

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

describe('what a teacher is asked', () => {
  it('is what to practise, in the app itself, and the number of questions', () => {
    expect(Object.entries(manifest.settings).map(([key, field]) => [key, field.type])).toEqual([['practice', 'app'], ['count', 'choice']]);
    expect(manifest.settings.count).toMatchObject({ default: 20, options: [10, 20, 30, 40].map(value => ({ value, label: `${value} vragen` })) });
  });
});
