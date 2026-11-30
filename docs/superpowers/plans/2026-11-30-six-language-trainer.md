# The Trainer in Six Languages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The trainer practises French, English, Latin, Spanish, Italian and German with Dutch prompts, own verbs, per-language results, a dark mode and a background picture per language.

**Architecture:** One trainer parameterised by language. A verb and a tense carry their language and a selection names it, so the trainer modules read the language from what they are given. Language-specific data lives in `src/config/`; the Dutch sentence is built from the engine's tense equivalence plus a few phrase builders keyed on the equivalence concept.

**Tech Stack:** TypeScript 7, React 19, Vite 8, Vitest 5; `conjugation-engine` (workspace package) with its `core`, `languages/*`, `locales/nl` and `equivalence` subpaths.

**Spec:** `docs/superpowers/specs/2026-11-30-six-language-trainer-design.md`

## Global Constraints

- All paths are relative to `apps/verbodrome/` unless they start with `packages/` or `docs/`.
- Every commit keeps `npm run typecheck`, `npm test -w conjugation-engine`, `npm test -w verbodrome` and `npm run build` green at the repository root.
- No conjugation tables in the app: every form, Dutch or foreign, comes from the engine.
- The interface text is Dutch. Verb lists are plain lists: infinitive, Dutch counterpart, level.
- French results stored under `verbodrome:v2:*` survive: same verbs, tense ids and slots (`1s` … `3p`, `-`).
- Stage files by name when committing. One feature or fix per commit, subject in the notation of `AGENTS.md`.

## Review Focus

1. **A verb whose Dutch counterpart the engine misreads.** A Dutch verb the engine conjugates as weak although it is strong would give a wrong prompt without failing. → Task 8 lists every Dutch counterpart that is not in the Dutch lexicon in the test output, and the lists avoid verbs in -uwen (the engine doubles the u).
2. **A tense with no Dutch sentence** (Latin gerundive, future participle, future infinitive, supine). Expected: listed in the picker, not selectable, never asked, never in a level quick-pick. → Task 3.
3. **Stored selections after a list change.** A stored verb or tense that no longer exists, or an own verb that was removed, must drop out of the selection without emptying it into a broken state. → Task 4.
4. **An own verb the learner types oddly** (capitals, spaces, "to dance", "se laver", "zich vergissen", an existing verb). Expected: normalised, the existing verb offered instead of a duplicate, a Dutch refusal for anything the engine cannot conjugate. → Task 6.
5. **Storage unavailable or damaged** (private window, garbage in a key). Expected: the app starts on its defaults in French. → Task 4.

---

### Task 1: Small picker changes

**Files:** Modify `src/ui/Picker.tsx`, `src/ui/Report.tsx`, `src/styles.css`, `src/config/verbs.ts`; Test `tests/trainer.test.ts`.

- [ ] Remove the `timeline__ends` paragraph from the picker and the report, and its two CSS rules.
- [ ] Add `v('compter', 'tellen', 'er', 'g1')` and a test that `compter` conjugates and prompts ("ik tel" for présent 1s).
- [ ] Gates; one commit each: `! F compter in the French verb list`, `@ F the time axis without its end labels`.

### Task 2: Languages, tenses and verbs carry their language

**Files:** Create `src/config/languages.ts`, `src/config/verbs/fr.ts`; Modify `src/config/tenses.ts`, `src/config/verbs.ts`, `src/config/app.ts`, `src/trainer/engine.ts`, `src/trainer/forms.ts`, `src/trainer/selection.ts`, `src/trainer/question.ts`, `src/trainer/coach.ts`, `src/trainer/report.ts`, `src/trainer/typed.ts`, `src/trainer/distractors.ts`, `src/trainer/rules.ts`, `src/trainer/prompt.ts` (types only), the UI components that read them; Test all four test files.

**Interfaces (produces):**
- `type Lang = 'fr' | 'en' | 'la' | 'es' | 'it' | 'de'`; `LANGS`; `languageDef(lang): LanguageDef` with `name`, `native`, `exampleVerb`, `accentKeys`, `typingHint`, `startLevel`, `tenseLevels`, `models`, `auxiliaries`, `lowercaseLabels`.
- `TenseDef { id, language, mood, tense, voice, label, finite, level, era }`; `tensesOf(lang)`; `tenseById(lang, id)`. The id is `mood.tense`, plus `@passive` for a passive entry.
- `VerbDef { language, lemma, nl, level, exclude?, own? }`; `verbsOf(lang)`; `verbBy(lang, lemma)`; `setOwnVerbs(lang, verbs: readonly OwnVerb[])`; `OwnVerb { lemma, nl }`.
- `engine.ts`: one engine over all seven packs with the Dutch catalog; `conjugate`, `getCatalogue`, `getSubjects`, `renderParts`, `explain`, `normalizeForComparison`, `equivalentTenses`, `noteText(key)`.
- `forms.ts`: `Form` (was `FrForm`), `verbForms(verb: { language, lemma })`, `slotOf(form)`, `tenseKey(target)`, `exampleOf(lang, lemma, tenseId)`, `formAt`.
- `Selection { language, verbs, tenses }`; `tensesForLevel(lang, level)`, `verbsForLevel(lang, level)`, `selectionForLevel(lang, level)`, `levelsOf(lang)`, `sanitize(lang, value)`.

- [ ] Rename and thread the language through; French behaviour and every existing French expectation stay the same (tests change only in names and in passing `'fr'`).
- [ ] Slot of a form: person and number as today; a qualifier from the engine's subject id when it is not masculine (`3sg.f` → `3s.f`). A form is a feminine twin (accepted, not asked) when `target.gender` is feminine and its subject id does not say so itself.
- [ ] Gates; no commit of its own: it lands with the feature it exists for (Task 5).

### Task 3: The Dutch sentence from the tense equivalence

**Files:** Modify `src/trainer/prompt.ts`, `src/trainer/question.ts`, `src/trainer/selection.ts`, `packages/conjugation-engine/tests/equivalence/fr-nl.test.ts`; Create `tests/prompt.test.ts`.

**Interfaces (produces):** `dutchPrompt(verb, tense, slot): string | null`; `tenseNote(tense): string | null`; `canPrompt(tense): boolean`; `Question.note`.

- [ ] Tests first, with these expectations: fr `manger` imparfait 1p "wij aten"; fr `parler` futur proche 1s "ik ga spreken", passé récent "ik heb net gesproken", subjonctif présent "…dat ik spreek"; en `write` past continuous 3s "hij schreef"; de `fahren` Präteritum 1p "wij reden"; es `pedir` presente 1s "ik vraag"; es `hablar` imperativo negativo 2s "spreek niet! (jij)"; it `andare` passato prossimo 1p "wij zijn gegaan"; la `amare` praesens passief 1s "ik word bemind", perfectum passief "ik ben bemind", futurum passief "ik zal bemind worden"; la gerundivum → `null` and `canPrompt` false; `tenseNote` of en past continuous is a Dutch sentence, of fr imparfait `null`.
- [ ] Implement: pick the first standard match (else the first), conjugate the Dutch verb, and arrange by the source concept (`equivalentTenses(lang, lang, tense).matches[0].via[0]`): `NEAR_FUTURE`, `RECENT_PAST`, `IMP_PRESENT`/`IMP_FUTURE`/`IMP_NEGATIVE`/`IMP_PERFECT`, `SUBJ_*` (a "…dat" clause unless the Dutch tense is a conditional), `INF_*`, `PART_*`, `GERUND*`, and the passive voice.
- [ ] Remove `DIRECT` and `SUBJUNCTIVE`; in the engine's `fr-nl.test.ts` replace the reading of `prompt.ts` by the same two tables as constants.
- [ ] `tensesForLevel` leaves out tenses with `canPrompt` false.
- [ ] Gates; no commit of its own (Task 5).

### Task 4: Storage version 3

**Files:** Modify `src/storage/store.ts`; Test `tests/coach.test.ts` (storage section) or a new `tests/store.test.ts`.

**Interfaces (produces):** `Settings { language, theme: 'system' | 'light' | 'dark', mode, welcomed, selections, own, lastBackground }`; `Store { loadSettings, saveSettings, loadProgress(lang), saveProgress(lang, progress), loadHistory(lang), saveHistory(lang, history), clearResults(lang) }`; keys `verbodrome:v3:settings`, `verbodrome:v3:progress`, `verbodrome:v3:history:<lang>`.

- [ ] Tests: v2 settings, progress and history land under `fr` and the v2 keys are removed; v1 still migrates; garbage in any key gives the defaults (`language: 'fr'`, `theme: 'system'`, `mode: 'cards'`, `welcomed: false`); a stored selection with an unknown verb keeps the known ones; progress of one language does not touch another; `clearResults('fr')` leaves `es`.
- [ ] Implement with a `migrateV2` next to `migrateV1`.
- [ ] Gates; no commit of its own (Task 5).

### Task 5: Language choice, level sections and theme in the interface

**Files:** Create `src/ui/Flag.tsx`, `src/ui/theme.ts`, `src/assets/flags/la.svg`, `src/assets/flags/ATTRIBUTION.md`; Modify `src/App.tsx`, `src/ui/Picker.tsx`, `src/ui/Header.tsx`, `src/ui/Prompt.tsx`, `src/ui/Cards.tsx`, `src/ui/TypeIn.tsx`, `src/ui/Report.tsx`, `src/ui/Feedback.tsx`, `src/styles.css`, `index.html`.

- [ ] Picker: section "Taal" (six tiles: flag, name, XP); verbs per level with alle / geen; tenses that cannot be prompted are disabled. Switching language swaps to that language's stored or default selection.
- [ ] Header: one button with flag, language and level; the scoreboard of the current language; the theme switch (Systeem / Licht / Donker).
- [ ] Colour tokens: light on `:root`, dark under `prefers-color-scheme: dark` guarded by `:root:not([data-theme="light"])` and under `:root[data-theme="dark"]`. `index.html` sets `data-theme` before first paint and has a language-neutral title and description.
- [ ] `lang` attributes, placeholder ("Typ het in het Spaans…") and accent keys from the language.
- [ ] Gates; `npm run dev` and click through both themes at desktop and phone width; commit `! F practise French, English, Latin, Spanish, Italian or German`, then `@ F dark mode, following the device or the learner's choice`.

### Task 6: A verb of your own

**Files:** Create `src/trainer/own.ts`, `src/ui/OwnVerb.tsx`, `tests/own.test.ts`; Modify `src/ui/Picker.tsx`, `src/App.tsx`.

**Interfaces (produces):** `parseDutch(text): DutchCounterpart | null`; `checkOwnVerb(lang, lemma, dutch): OwnCheck` with `status: 'ok' | 'choose' | 'refused'`.

- [ ] Tests: `parseDutch('houden van')` → `{ infinitive: 'houden', tail: 'van' }`; `'geboren worden'` → `{ infinitive: 'worden', complement: 'geboren' }`; `'zich vergissen'` → reflexive; `''` → `null`. `checkOwnVerb('fr', 'Danser ', 'dansen')` → ok, regular, lemma `danser`, a preview of three rows starting `['je danse', 'ik dans']`; `('fr', 'résoudre', 'oplossen')` → ok, lexicon; `('fr', 'empêcher', 'voorkomen')` → choose with "ik kom voor" and "ik voorkom"; `('fr', 'dansé', 'dansen')`, `('es', 'bailando', 'dansen')`, `('fr', 'danser', 'xyz')` → refused with a Dutch message; `('fr', 'parler', 'spreken')` → refused as already in the list; `('en', 'to dance', 'dansen')` → lemma `dance`.
- [ ] Picker: an empty search result shows "Werkwoord toevoegen", then the translation field, the result and "Voeg toe"; own verbs appear under "Eigen werkwoorden" with a remove button and are stored with the settings.
- [ ] Gates; commit `! F add a verb of your own from the search`.

### Task 7: Explanation, note and rule sentence in the feedback

**Files:** Create `src/trainer/explain.ts`, `tests/explain.test.ts`; Modify `src/trainer/rules.ts`, `src/ui/Feedback.tsx`, `src/styles.css`.

**Interfaces (produces):** `explainForm(lang, form): readonly ExplainBlock[]` with `ExplainBlock { word: string | null, steps: readonly { text, before, after }[] }`.

- [ ] Tests: fr `nous mangions` has one block (the word, two steps) and no whole-form block; it `noi siamo andati` has blocks for `siamo`, `andati` and the whole form (two steps, none about the subject); `rule` for es `hablar` presente names the stem `habl-` and six endings, for de `fahren` Präteritum says to learn the row by heart, for it `andare` passato prossimo names `essere` and `andato`.
- [ ] Feedback after a wrong answer: "Zo kom je eraan", then the tense note; the rule sentence and "Toon alle vormen" stay.
- [ ] Gates; commit `! F the feedback explains how the right form is built`.

### Task 8: Verb lists and invented mistakes for the five new languages

**Files:** Create `src/config/verbs/{en,de,es,it,la}.ts`, `tests/languages.test.ts`; Modify `src/config/verbs.ts`, `src/trainer/distractors.ts`.

- [ ] Tests, for every language: lemmas unique; every verb conjugates; its Dutch counterpart conjugates and its present is free of "uuw"; the default selection yields a question with at least six options, all different, exactly one right; no option equals an accepted answer. Recipes: de `fahren` Präteritum 1p offers "wir fahrten" (regelmatig vervoegd); de `gehen` Perfekt offers "haben" for "sein"; it `andare` passato prossimo offers "abbiamo"; es `pedir` presente 1s offers "yo pedo"; en `write` past 3s offers "he writed"; la `monere` imperfectum 3p offers a form with the endings of another conjugation.
- [ ] Lists with levels; recipes `regularised`, `auxiliary`, German `particle` and `ge-`, Latin neighbouring conjugation.
- [ ] Gates; the lists land with Task 5; commit `! F typical mistakes in English, German, Spanish, Italian and Latin`.

### Task 9: Backgrounds

**Files:** Create `src/backgrounds/<lang>/*.webp`, `src/backgrounds/descriptions.json`, `src/config/backgrounds.ts`, `src/ui/SceneInfo.tsx`, `scripts/add-background.mjs`, `tests/backgrounds.test.ts`; Modify `src/ui/Scene.tsx`, `src/App.tsx`, `src/styles.css`, `package.json`; Delete `public/assets/paris.jpg` (it becomes `fr/paris-dusk`).

**Interfaces (produces):** `backgroundsOf(lang): readonly Background[]` (`{ id, url, description }`); `pickBackground(lang, last, random): Background`.

- [ ] Tests: every picture has a description and every description a picture; every language has at least one; no file over 600 kB; `pickBackground` never returns `last` when there is another.
- [ ] Scene shows the picked picture under a veil that follows the theme; the (i) button at the bottom shows the description on hover, focus and tap.
- [ ] Gates; commit `@ F a picture per language, with what is in it`.

### Task 10: Documentation

- [ ] `apps/verbodrome/README.md`, the root `README.md` and `AGENTS.md` (one line) describe the six languages, the configuration files, how to add a verb, a language's levels and a picture.
- [ ] Gates; commit `. d the trainer in six languages`.
