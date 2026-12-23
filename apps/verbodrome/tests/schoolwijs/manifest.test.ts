import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { errorTypeOf, milestoneKey, skillKey } from '../../schoolwijs/keys';
import { buildManifest } from '../../schoolwijs/manifest';
import { SCHOOLWIJS_LANGS, VARIANTS, variantMasteryTenses, variantSchoolTenses } from '../../schoolwijs/variants';
import { tenseById, tensesOf } from '../../src/config/tenses';
import { MISTAKES } from '../../src/trainer/kinds';
import { selectionForLevel, tensesForLevel } from '../../src/trainer/selection';

const manifest = buildManifest();
const PUBLIC_DIR = resolve(import.meta.dirname, '../../schoolwijs/public');

describe('the Schoolwijs v2 bundle manifest', () => {
  it('uses schemaVersion 2 with the werkwoordstrainer bundle id and six variants', () => {
    expect(manifest.schemaVersion).toBe(2);
    expect(manifest.id).toBe('werkwoordstrainer');
    expect(manifest.variants.map(v => v.id)).toEqual([
      'werkwoordstrainer-fr-lager',
      'werkwoordstrainer-fr-secundair',
      'werkwoordstrainer-en',
      'werkwoordstrainer-de',
      'werkwoordstrainer-la',
      'werkwoordstrainer-es',
    ]);
  });

  it('lets every variant play together', () => {
    expect(manifest.modes).toEqual(['learner', 'classroom', 'live']);
    expect(manifest.live).toEqual({ names: ['teacher', 'anonymous'], groups: { min: 3, max: 6 } });
    // Schoolwijs asks this of an app where only the teacher (leerkracht) sees the names.
    expect(manifest.live.groups.max).toBeGreaterThanOrEqual(5);
    for (const variant of manifest.variants) {
      expect(variant).not.toHaveProperty('modes');
      expect(variant).not.toHaveProperty('live');
      expect(variant.description, variant.id).toContain('Je kan ook samen oefenen met je klas');
    }
  });

  it('excludes Italian from the Schoolwijs bundle and every variant', () => {
    expect(manifest.subjects).not.toContain('italiaans');
    expect(manifest.subjects).toEqual(['frans', 'engels', 'duits', 'latijn', 'spaans']);
    for (const variant of manifest.variants) {
      expect(variant.subjects).not.toContain('italiaans');
      expect(Object.keys(variant.skills).every(key => !key.startsWith('it-'))).toBe(true);
    }
  });

  it('covers primary grades 5-6 and all secondary grades across the bundle', () => {
    expect(manifest.grades).toEqual(['5', '6', 's1', 's2', 's3', 's4', 's5', 's6']);
    expect(manifest.variants[0]!.grades).toEqual(['5', '6']);
    expect(manifest.variants[1]!.grades).toEqual(['s1', 's2', 's3', 's4', 's5', 's6']);
  });

  // The limits of the upload check: a key or label outside them makes Schoolwijs refuse the ZIP.
  it('keeps every key, label, title and summary within what Schoolwijs accepts', () => {
    expect(manifest.title.length).toBeLessThanOrEqual(60);
    expect(manifest.summary.length).toBeLessThanOrEqual(160);
    for (const [key, label] of Object.entries(manifest.errorTypes)) {
      expect(key).toMatch(/^[a-z0-9][a-z0-9_-]{0,39}$/);
      expect(label.length, label).toBeLessThanOrEqual(80);
    }
    for (const variant of manifest.variants) {
      expect(variant.id.startsWith(`${manifest.id}-`)).toBe(true);
      expect(variant.title.length).toBeLessThanOrEqual(60);
      expect(variant.summary.length).toBeLessThanOrEqual(160);
      const labels = {
        ...variant.milestones,
        ...Object.fromEntries(Object.entries(variant.skills).map(([key, skill]) => [key, skill.label])),
      };
      for (const [key, label] of Object.entries(labels)) {
        expect(key).toMatch(/^[a-z0-9][a-z0-9_-]{0,39}$/);
        expect(label.length, label).toBeLessThanOrEqual(80);
      }
    }
  });

  it('gives every variant its own existing cover file, distinct across variants', () => {
    expect(existsSync(resolve(PUBLIC_DIR, manifest.cover))).toBe(true);
    const covers = manifest.variants.map(v => v.cover);
    expect(new Set(covers).size).toBe(covers.length);
    for (const cover of covers) expect(existsSync(resolve(PUBLIC_DIR, cover)), cover).toBe(true);
  });

  it('gives every skill in every variant at least one official Flemish goal code', () => {
    for (const def of VARIANTS) {
      const variant = manifest.variants.find(v => v.id === def.id)!;
      for (const tense of variantSchoolTenses(def)) {
        const key = skillKey(def.language, tense.id);
        const skill = variant.skills[key];
        expect(skill, `${def.id} ${tense.id}`).toBeDefined();
        expect(skill!.goals.length, `${def.id} ${key}`).toBeGreaterThan(0);
        for (const goal of skill!.goals) expect(goal).toMatch(/^(lo|so1|so2|so3):[a-z0-9-]+$/);
      }
    }
    expect(manifest.variants[0]!.skills['fr-indicative-perfect']!.goals).toContain('lo:l6-10-3-6');
    expect(manifest.variants[0]!.skills).not.toHaveProperty('fr-indicative-imperfect');
    expect(manifest.variants[1]!.skills['fr-indicative-imperfect']!.goals).toContain('so1:a-stroom-03-07');
  });

  it('never gives two tenses the same key', () => {
    const keys = SCHOOLWIJS_LANGS.flatMap(language => tensesOf(language).map(tense => skillKey(language, tense.id)));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('names every kind of mistake', () => {
    for (const kind of [...Object.keys(MISTAKES), 'person', 'tense:indicative.present']) expect(manifest.errorTypes, kind).toHaveProperty(errorTypeOf(kind));
  });

  it('gives each variant its own language milestones and mastery milestones for its starting level', () => {
    for (const def of VARIANTS) {
      const variant = manifest.variants.find(v => v.id === def.id)!;
      for (const name of ['start', 'fixed', 'flawless'] as const) expect(variant.milestones).toHaveProperty(milestoneKey(def.language, name));
      for (const id of variantMasteryTenses(def)) expect(variant.milestones).toHaveProperty(skillKey(def.language, id));
    }
  });
});

describe('what a teacher is asked in the task form', () => {
  const settingsOf = (id: string) => manifest.variants.find(variant => variant.id === id)!.settings;

  it('is the tenses and the verbs in the lager onderwijs', () => {
    const settings = settingsOf('werkwoordstrainer-fr-lager');
    const lager = selectionForLevel('fr', 'lager');
    expect(Object.keys(settings)).toEqual(['count', 'tenses', 'verbs', 'mode']);
    expect(settings.tenses).toMatchObject({ type: 'multi', default: lager.tenses, minItems: 1 });
    expect(settings.tenses!.options.map(option => typeof option === 'object' && option.label).sort()).toEqual(['futur proche', 'passé composé', 'présent']);
    expect(settings.verbs).toMatchObject({ type: 'multi', default: lager.verbs, minItems: 1 });
    expect(settings.verbs!.options.map(option => typeof option === 'object' && option.value)).toEqual(lager.verbs);
  });

  it('is a graad in the secundair, never extra', () => {
    expect(Object.keys(settingsOf('werkwoordstrainer-fr-secundair'))).toEqual(['count', 'level', 'mode']);
    expect(settingsOf('werkwoordstrainer-fr-secundair').level).toMatchObject({
      type: 'choice',
      default: 'g1',
      options: [{ value: 'g1', label: '1e graad secundair' }, { value: 'g2', label: '2e graad secundair' }, { value: 'g3', label: '3e graad secundair' }],
    });
    expect(settingsOf('werkwoordstrainer-de').level).toMatchObject({ default: 'g2', options: [{ value: 'g2' }, { value: 'g3' }] });
  });

  it('asks no graad when a variant has only one', () => {
    expect(Object.keys(settingsOf('werkwoordstrainer-es'))).toEqual(['count', 'mode']);
  });

  it('always asks the number of questions and the way to answer', () => {
    for (const variant of manifest.variants) {
      expect(variant.settings.count, variant.id).toMatchObject({ type: 'choice', default: 20, options: [10, 20, 30, 40] });
      expect(variant.settings.mode, variant.id).toMatchObject({ type: 'choice', default: 'cards', options: [{ value: 'cards' }, { value: 'typing' }] });
    }
  });

  // The limits of the upload check: a field outside them makes Schoolwijs refuse the ZIP.
  it('keeps every field within what Schoolwijs accepts', () => {
    for (const variant of manifest.variants) {
      for (const [key, field] of Object.entries(variant.settings)) {
        const where = `${variant.id} ${key}`;
        expect(key, where).toMatch(/^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/);
        expect(field.label.length, where).toBeLessThanOrEqual(80);
        expect(field.options.length, where).toBeGreaterThan(0);
        expect(field.options.length, where).toBeLessThanOrEqual(50);
        const values = field.options.map(option => typeof option === 'object' ? option.value : option);
        for (const value of values) if (typeof value === 'string') expect(value.length, where).toBeLessThanOrEqual(60);
        expect(new Set(values).size, where).toBe(values.length);
        const defaults: unknown[] = Array.isArray(field.default) ? field.default : [field.default];
        for (const value of defaults) expect(values, where).toContain(value);
      }
    }
  });
});

describe('the description of a variant', () => {
  const descriptionOf = (id: string) => manifest.variants.find(variant => variant.id === id)!.description;

  it('names every tense a task of a graad practises', () => {
    for (const def of VARIANTS.filter(variant => variant.taskForm === 'level')) {
      const description = descriptionOf(def.id);
      expect(description.length, def.id).toBeLessThanOrEqual(4000);
      for (const id of tensesForLevel(def.language, def.maxSchoolLevel)) expect(description, `${def.id} ${id}`).toContain(tenseById(def.language, id)!.label);
    }
  });

  it('says what each graad adds to the one before', () => {
    expect(descriptionOf('werkwoordstrainer-fr-secundair')).toContain(
      'Bij een taak kies je de graad. Een graad oefent ook de tijden van de graden ervoor. 1e graad secundair: imparfait, passé composé, passé récent, présent, impératif présent, futur proche. 2e graad secundair: daarbij plus-que-parfait, conditionnel présent, futur simple. 3e graad secundair: daarbij ');
  });

  it('names no tense that only Extra has', () => {
    const description = descriptionOf('werkwoordstrainer-fr-secundair');
    for (const tense of tensesOf('fr').filter(item => item.level === 'extra')) expect(description, tense.id).not.toContain(tense.label);
  });

  it('names the tenses without a choice when a variant has one graad', () => {
    expect(descriptionOf('werkwoordstrainer-es')).toMatch(/ Een taak oefent deze tijden: [^.]*presente[^.]*\.$/);
    expect(descriptionOf('werkwoordstrainer-es')).not.toContain('kies je de graad');
  });

  it('stays as it is in the lager onderwijs, where the task form lists the tenses', () => {
    expect(descriptionOf('werkwoordstrainer-fr-lager')).toBe(VARIANTS[0]!.description);
  });
});
