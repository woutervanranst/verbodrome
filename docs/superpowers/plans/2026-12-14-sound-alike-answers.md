# Sound-alike wrong answers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Recognise, explain, count and deliberately offer wrong answers that sound like the right one to a Flemish ear.

**Architecture:** A new module `apps/verbodrome/src/trainer/sound/` holds one table of *contrasts* (spellings that
sound the same in a position) per language. From it come `soundsAlike` (recognition), `respell` (generation) and
`soundNote` (the feedback sentence). `distractors.ts` adds respellings to the made-up mistakes, `question.ts` puts a
share of sound-alike cards forward, `notes.ts`/`Feedback.tsx` say it, `report.ts`/`Report.tsx` count it.

**Tech Stack:** TypeScript, React 19, Vitest; no new dependency.

**Spec:** `docs/superpowers/specs/2026-12-14-sound-alike-answers-design.md`

## Global Constraints

- No runtime or dev dependency is added.
- The grammatical kind stays the category everywhere (feedback, report, Schoolwijs `errorType`); sound-alikeness is an extra line and an extra count, computed, never stored.
- Precision over recall: a contrast joins only spellings that sound the same natively (`ear: 'native'`) or to a Flemish ear (`ear: 'flemish'`). When in doubt, leave it out.
- French é/è is narrow: only `-ai ↔ -ais/-ait/-aient` is `flemish`; `parlé`/`parlais` must not sound alike.
- New mistake-kind ids match `/^[a-z0-9_-]{1,40}$/` (Schoolwijs keys).
- Pupil-facing text is Dutch; code, comments and docs are English, in the style of the surrounding code.
- `APP.alikeShare = 1 / 3`.
- Latin gets no contrasts.
- Every commit: one feature, Arlo notation (`AGENTS.md`), gates green from the repository root: `npm run typecheck`, `npm test -w conjugation-engine`, `npm test -w verbodrome`, `npm run build`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Single test files run with `cd apps/verbodrome && npx vitest run tests/<file>` (the engine's `dist` must be built: `npm run build -w conjugation-engine`).

## Review Focus

1. Typed answers with capitals, curly apostrophes or double spaces (`J’ai  Parler`) are judged like the card text. Test in Task 1.
2. Imperatives with and without the closing ` !` (`parlé !`, `parlé` against `parlez !`). Test in Task 1.
3. A pro-drop answer without its subject (`a` for `él ha`, `o` for `io ho`). Tests in Tasks 6 and 7.
4. A report over answers whose verb or tense no longer exists (a removed own verb) neither throws nor counts them as alike. Test in Task 4.
5. A language without contrasts (Latin) and a small card count (4 cards) still build normally. Tests in Tasks 1 and 3.

---

### Task 0: Commit the design and this plan

- [ ] **Step 1:** `git add docs/superpowers/specs/2026-12-14-sound-alike-answers-design.md && git commit -m ". d Design sound-alike wrong answers"` (with the trailer).
- [ ] **Step 2:** `git add docs/superpowers/plans/2026-12-14-sound-alike-answers.md && git commit -m ". d Plan sound-alike wrong answers"` (with the trailer).

### Task 1: Recognise French sound-alikes and say so in the feedback notes

**Files:**
- Create: `apps/verbodrome/src/trainer/text.ts` (move `normalize` out of `typed.ts`; `typed.ts` imports it from there and re-exports it, so `sound/` can use it without an import cycle `sound → typed → question → sound`)
- Create: `apps/verbodrome/src/trainer/sound/index.ts`, `apps/verbodrome/src/trainer/sound/fr.ts`
- Modify: `apps/verbodrome/src/trainer/notes.ts`, `apps/verbodrome/src/ui/Feedback.tsx` (only `NO_NOTES` gets `alike: null`)
- Test: `apps/verbodrome/tests/sound.test.ts`, `apps/verbodrome/tests/languages.test.ts` (notes)

**Interfaces:**
- Produces, in `sound/index.ts`:

```ts
export type Ear = 'native' | 'flemish';
/** Where in a word the spelling sits: at its end, at its start, anywhere, or as the whole word. */
export type Where = 'end' | 'start' | 'any' | 'word';
export type VerbForm = NonNullable<ConjugationPart['features']['verbForm']>;
export interface Contrast {
  readonly id: string;                      // 'fr.silent-e', 'es.h', …; one id may cover several entries
  readonly spellings: readonly string[];    // '' means "no letters"
  readonly where: Where;
  readonly before?: RegExp;                 // tested on the right word before the spelling (author anchors it with $)
  readonly after?: RegExp;                  // tested on what follows the spelling, in both words (anchored with ^)
  readonly from?: readonly string[];        // spellings the right word may have here; default: all
  readonly applies?: (right: Form) => boolean;
  readonly respells?: readonly VerbForm[];  // word parts respell() may change; default ['finite', 'pastParticiple']
  readonly ear: Ear;
  readonly kind: MistakeKind;               // the kind a made-up respelling gets
  readonly explain: Marked;                 // no closing full stop
  readonly tip: Marked | null;              // a full sentence
}
export interface Alike { readonly contrasts: readonly Contrast[]; readonly ear: Ear }  // ear: 'flemish' if any contrast is
export function soundsAlike(language: Lang, wrong: string, right: Form): Alike | null;
export function respell(language: Lang, word: string, right: Form, verbForm: VerbForm): readonly { readonly text: string; readonly contrast: Contrast }[];
export function soundNote(language: Lang, wrong: string, right: Form): Marked | null;
```

- Produces, in `notes.ts`: `FeedbackNotes.alike: Marked | null`.
- Language tables: `sound/fr.ts` exports `FRENCH: readonly Contrast[]`; `index.ts` keeps `CONTRASTS: Readonly<Partial<Record<Lang, readonly Contrast[]>>>`. Tasks 5–8 add `es`, `it`, `de`, `en` the same way.

- [ ] **Step 1: Move `normalize` to `text.ts`**, run `npm test -w verbodrome`, expect PASS, commit `- r Move answer normalisation to its own module`.

- [ ] **Step 2: Write the failing tests** in `tests/sound.test.ts`:

```ts
const at = (lemma: string, tense: string, slot: string) => formAt(verbForms({ language: 'fr', lemma }), tense, slot)!;
const ear = (lemma: string, tense: string, slot: string, wrong: string) => soundsAlike('fr', wrong, at(lemma, tense, slot))?.ear ?? null;

it('hears silent endings and the é sound as the same', () => {
  expect(ear('parler', 'indicative.present', '1s', 'je parles')).toBe('native');
  expect(ear('parler', 'indicative.present', '1s', 'je parlent')).toBe('native');
  expect(ear('parler', 'indicative.present', '3p', 'ils parle')).toBe('native');
  expect(ear('parler', 'indicative.present', '2p', 'vous parlé')).toBe('native');
  expect(ear('parler', 'indicative.present', '2p', 'vous parler')).toBe('native');
  expect(ear('parler', 'indicative.perfect', '1s', "j'ai parlez")).toBe('native');
  expect(ear('parler', 'indicative.perfect', '1s', "j'ai parlée")).toBe('native');
  expect(ear('finir', 'indicative.present', '3s', 'il finis')).toBe('native');
  expect(ear('finir', 'indicative.present', '3s', 'il fini')).toBe('native');
  expect(ear('prendre', 'indicative.present', '3s', 'il prends')).toBe('native');
  expect(ear('venir', 'indicative.present', '1s', 'je vient')).toBe('native');
  expect(ear('pouvoir', 'indicative.present', '1s', 'je peut')).toBe('native');
  expect(ear('parler', 'indicative.imperfect', '1s', 'je parlait')).toBe('native');
  expect(ear('parler', 'indicative.imperfect', '1s', 'je parlaient')).toBe('native');
  expect(ear('parler', 'subjunctive.imperfect', '3s', "qu'il parlat")).toBe('native');
});

it('hears -ai and -ais as the same only with a Flemish ear', () => {
  expect(ear('parler', 'indicative.imperfect', '1s', 'je parlai')).toBe('flemish');
  expect(ear('parler', 'indicative.future', '1s', 'je parlerais')).toBe('flemish');
  expect(ear('parler', 'conditional.present', '1s', 'je parlerai')).toBe('flemish');
});

it('never claims a false sound-alike', () => {
  expect(ear('sentir', 'indicative.present', '3s', 'il se')).toBeNull();
  expect(ear('sentir', 'indicative.present', '3s', 'il ses')).toBeNull();
  expect(ear('venir', 'indicative.present', '3s', 'il vie')).toBeNull();
  expect(ear('tenir', 'indicative.present', '3s', 'il tie')).toBeNull();
  expect(ear('parler', 'indicative.present', '1s', 'je parlé')).toBeNull();
  expect(ear('parler', 'participle.past', '-', 'parlais')).toBeNull();
  expect(ear('parler', 'indicative.imperfect', '1s', 'je parlé')).toBeNull();      // é and ais do not chain through ai
  expect(ear('parler', 'indicative.perfect', '1s', "j'ai parlait")).toBeNull();
  expect(ear('parler', 'indicative.perfect', '1s', 'je parlais')).toBeNull();
  expect(ear('aimer', 'indicative.present', '3s', 'ils aiment')).toBeNull();
  expect(ear('parler', 'indicative.present', '1s', 'je parle')).toBeNull();        // the right answer itself
});

it('reads typed text and imperatives the way the cards are written', () => {
  expect(ear('parler', 'indicative.perfect', '1s', 'J’ai  Parler')).toBe('native');
  expect(ear('parler', 'imperative.present', '2p', 'parlé !')).toBe('native');
  expect(ear('parler', 'imperative.present', '2p', 'parlé')).toBe('native');
});

it('knows no sound-alikes in Latin', () => {
  const amare = verbForms({ language: 'la', lemma: 'amare' });
  expect(soundsAlike('la', 'amas', amare.all[0]!)).toBeNull();
});

it('says what is not heard, and the tip', () => {
  expect(plain(soundNote('fr', 'je parles', at('parler', 'indicative.present', '1s'))!))
    .toBe('Klinkt hetzelfde als je parle: -e, -es en -ent achteraan hoor je niet. Je en il krijgen -e, tu -es, ils -ent.');
  expect(plain(soundNote('fr', 'je parlai', at('parler', 'indicative.imperfect', '1s'))!)).toMatch(/^Klinkt voor ons oor hetzelfde als je parlais: /);
  expect(soundNote('fr', 'je parlons', at('parler', 'indicative.present', '1s'))).toBeNull();
});
```

  In `tests/languages.test.ts`, next to the existing `feedbackNotes` test: for `questionFor({ language: 'fr', verbs: ['parler'], tenses: ['indicative.present'] }, { verb: 'parler', tense: 'indicative.present', slot: '1s' })` and the option `{ text: 'je parles', kind: 'person', … }`, `plain(feedbackNotes(question, option).alike!)` starts with `Klinkt hetzelfde als je parle`; for `je parlons` it is `null`.

- [ ] **Step 3: Run** `cd apps/verbodrome && npx vitest run tests/sound.test.ts tests/languages.test.ts`. Expected: FAIL (module `../src/trainer/sound` not found).

- [ ] **Step 4: Implement `sound/index.ts`.** `soundsAlike` normalises both texts with `normalize` (text.ts), splits into words on spaces, and compares against `right.text`, and, for `PRO_DROP` languages, also against `withoutSubject(language, right.form)` when the word counts differ. Equal word counts are required; every differing word pair must be explained; no contrast at all (identical texts) is `null`. Contrasts are tried in table order and the first explanation wins, so a native contrast listed first beats a Flemish one. Explaining one word pair (the algorithm the signature leaves open; substitutions never overlap, so `é → ai → ais` cannot chain):

```ts
// w and r are explained up to iw and ir; returns the contrasts used for the rest, or null.
function explainWord(w: string, r: string, iw: number, ir: number, right: Form, table: readonly Contrast[], depth = 2): Contrast[] | null {
  if (w.slice(iw) === r.slice(ir)) return [];
  if (depth === 0) return null;
  let same = 0;
  while (w[iw + same] !== undefined && w[iw + same] === r[ir + same]) same++;
  for (const contrast of table) {
    if (contrast.applies && !contrast.applies(right)) continue;
    for (const b of contrast.from ?? contrast.spellings) for (const a of contrast.spellings) {
      if (a === b) continue;
      for (let k = 0; k <= same; k++) {
        const sr = ir + k, sw = iw + k;
        if (!r.startsWith(b, sr) || !w.startsWith(a, sw)) continue;
        if (!fits(contrast, r, sr, b) || !fits(contrast, w, sw, a, r.slice(0, sr))) continue;
        const rest = explainWord(w, r, sw + a.length, sr + b.length, right, table, depth - 1);
        if (rest) return [contrast, ...rest];
      }
    }
  }
  return null;
}
// fits(): 'end' → the spelling ends the word; 'start' → it starts it; 'word' → both; `before` is tested on the right
// word's prefix, `after` on what follows the spelling in the word given.
```

  `respell` yields, for every contrast that applies to `right`, lists `verbForm` in `respells`, and has a `from` spelling `b` at a fitting place in `word`, every other spelling `a` that fits there, as `{ text, contrast }`, without duplicate texts. `soundNote` reads `soundsAlike`: `"Klinkt hetzelfde als "` (or `"Klinkt voor ons oor hetzelfde als "` for a Flemish one) `+ mark(right.text) + ': ' + explains (unique by id, joined '; ') + '.' + (tips, unique, each after a space)`.

- [ ] **Step 5: Write `sound/fr.ts`**, in this order (consonant = `/[bcdfghjklmnpqrstvwxzç]$/`; all `kind: 'ending'` but the circumflex):

| id | spellings | where | context | ear | explain / tip (Dutch, exact) |
|---|---|---|---|---|---|
| `fr.silent-e` | `e es ent` | end | before consonant; entry 1 `from: ['e','es']`; entry 2 `from: ['ent']`, `applies: right => right.slot.startsWith('3p')` | native | `{-e}, {-es} en {-ent} achteraan hoor je niet` / `Je en il krijgen {-e}, tu {-es}, ils {-ent}.` |
| `fr.silent-vowel` | `'' e s es t ent` | end | before `/(?<![ae])[iu]$/`; split `from` like `fr.silent-e` (the `ent` entry only for 3p) | native | `na een i of u hoor je {-e}, {-s}, {-t} en {-ent} achteraan niet` / `Je en tu krijgen {-s}, il {-t}; een voltooid deelwoord eindigt op de klinker (fini, vu).` |
| `fr.silent-nasal` | `s t d ds` | end | before `/[aei]n$/` (not `on`: no `nous parlond`) | native | `na een neusklank hoor je {-s}, {-t}, {-d} en {-ds} achteraan niet` / `Je en tu krijgen {-s} (je prends), il {-t}, of {-d} bij werkwoorden op -dre (il prend).` |
| `fr.silent-x` | `s t x` | end | before `/[ae]u$/` | native | `na eu en au hoor je {-s}, {-t} en {-x} achteraan niet` / `Je en tu krijgen {-x} (je peux, je veux), il {-t}.` |
| `fr.e-sound` | `é ée és ées er ez ai` | end | before consonant; `respells: ['finite','pastParticiple','infinitive']` | native | `{-é}, {-er}, {-ez} en {-ai} klinken allemaal als é` / `Vervang het door vendre: hoor je vendu, dan schrijf je {-é}; hoor je vendre, dan {-er}; na vous {-ez}.` |
| `fr.ais-sound` | `ais ait aient` | end | before consonant | native | `{-ais}, {-ait} en {-aient} klinken hetzelfde` / `Je en tu krijgen {-ais}, il {-ait}, ils {-aient}.` |
| `fr.ai-ais` | `ai ais ait aient` | end | before consonant | flemish | `{-ai} klinkt als é en {-ais} als è: een Franstalige hoort dat verschil, wij meestal niet` / `Zet het in de nous-vorm: nous parlerons of nous parlâmes → {-ai}; nous parlerions of nous parlions → {-ais}.` |
| `fr.circumflex` | `â a`, `î i`, `û u` (three entries, `from` the accented letter) | any | — | native, `kind: 'accent-missing'` | `het accent circonflexe op â, î en û hoor je niet` / `Het staat in nous en vous van de passé simple (nous parlâmes) en bij il in de subjonctif imparfait (qu'il parlât, qu'il fût).` |

  `{-e}` stands for `mark('-e')`. Register `fr: FRENCH` in `CONTRASTS`.

- [ ] **Step 6: Add `alike` to `FeedbackNotes`** in `notes.ts`: `soundNote(language, picked.text, target)` where `target = formAt(verbForms(question.verb), question.tense.id, question.slot)` (null when there is no target). Add `alike: null` to `NO_NOTES` in `Feedback.tsx`.

- [ ] **Step 7: Run** the two test files, then all gates. Expected: PASS.

- [ ] **Step 8: Commit** `! F Note when a French answer sounds like the right one` (text.ts excluded: already committed).

### Task 2: Show the sound-alike note in the feedback

**Files:** Modify `apps/verbodrome/src/ui/Feedback.tsx`, `apps/verbodrome/src/styles.css`.

**Interfaces:** Consumes `FeedbackNotes.alike` (Task 1).

- [ ] **Step 1:** In the "Jij" row, right after `compare__meta` and before `notes.answered`, render `{notes.alike && <span className="compare__sound"><Rich text={notes.alike} lang={language} /></span>}`. Style `.compare__sound` like `.compare__note` (same indent, also `padding-left: 0` in the narrow layout) but set apart: a tinted background in the theme's accent, `border-radius`, 2px 8px padding, `font-weight: 600`. It is never folded away when `hosted`.
- [ ] **Step 2:** Run `npm run dev`, French, `parler`, présent; pick `je parles` (or type it) for `ik spreek`: the line reads `Klinkt hetzelfde als je parle: …` with the forms set in the language's face. Check light and dark theme and a 375px-wide window.
- [ ] **Step 3:** Gates, then commit `@ F Show the sound-alike note in the feedback`.

### Task 3: Make up French sound-alikes and put sound-alike cards forward

Two commits, in this order: generation first, so that the selection test has enough candidates.

**Files:**
- Modify: `apps/verbodrome/src/trainer/distractors.ts`, `apps/verbodrome/src/trainer/question.ts`, `apps/verbodrome/src/config/app.ts`
- Test: `apps/verbodrome/tests/trainer.test.ts`, `apps/verbodrome/tests/typed.test.ts`

**Interfaces:**
- Consumes: `respell`, `soundsAlike` (Task 1).
- Produces: `APP.alikeShare: number` (`1 / 3`); `mistakes()` now also returns respellings with `kind = contrast.kind`.

- [ ] **Step 1: Failing tests for generation** (trainer.test.ts, `describe('sound-alike mistakes')`):

```ts
const made = (lemma: string, tense: string, slot: string) => { const f = verbForms(lemma); return mistakes(f, formAt(f, tense, slot)!); };
expect(made('parler', 'indicative.present', '2p')).toEqual(expect.arrayContaining([{ text: 'vous parler', kind: 'ending' }]));
expect(made('parler', 'indicative.perfect', '1s')).toEqual(expect.arrayContaining([{ text: "j'ai parlez", kind: 'ending' }, { text: "j'ai parler", kind: 'infinitive-for-participle' }]));
expect(made('sentir', 'indicative.present', '3s').map(m => m.text)).not.toEqual(expect.arrayContaining(['il se']));
expect(made('venir', 'indicative.present', '3s').map(m => m.text).filter(t => /^il vies?$/.test(t))).toEqual([]);
```

  And in typed.test.ts: `check(ask('aller', 'indicative.perfect', '1s'), 'je suis allez')` matches `{ correct: false, kind: 'ending' }`.

- [ ] **Step 2:** Run them. Expected: FAIL (`vous parler` missing, `je suis allez` is `spelling`).
- [ ] **Step 3: Implement `soundAlikes(forms: VerbForms, target: Form): Mistake[]`** in `distractors.ts`: for each part with role `lexicalVerb` or `auxiliary` and a `verbForm`, for each `respell(language, part.text, target, verbForm)`, replace that part's text (French through `swap`, which recomputes the onset for elision; other languages `{ ...part, text }`), render as `french`/`general` do, and keep it when `soundsAlike(language, text, target)` is not null. In `mistakes()`, append them after the language's own mistakes, before the existing de-duplication, so an earlier, more specific kind keeps the text.
- [ ] **Step 4:** Run the tests and the gates. Expected: PASS (the existing "never proposes an accepted spelling" test covers the new mistakes too). Commit `! F Make up French misspellings that sound like the right form`.
- [ ] **Step 5: Failing tests for the cards** (trainer.test.ts, `describe('sound-alike cards')`), with `const sel = { verbs: ['parler'], tenses: ['indicative.present', 'indicative.imperfect', 'indicative.perfect'] }` and seeds 1–20:
  - `puts three sound-alike cards forward when there are enough`: for `vous parlez`, at least 3 wrong options have `soundsAlike('fr', option.text, target) !== null`.
  - `offers every sound-alike real form when there are fewer`: for `je parle`, the options contain `je parles` and `je parlent`.
  - `never adds a hidden tense with the same Dutch sentence`: for `je parlais`, no option is `je parlai`.
  - `stays within the pupil's level`: with `selectionForLevel('lager')`, parler présent 1s, no option label matches `/passé simple|subjonctif/`.
  - `still builds a small set of cards`: `questions.questionFor({ language: 'fr', ...sel }, { verb: 'parler', tense: 'indicative.present', slot: '2p' }, seeded(1), 4)` has 4 unique options, one correct.
- [ ] **Step 6:** Run. Expected: FAIL on the first (today ~1 sound-alike card).
- [ ] **Step 7: Implement in `build()`.** `take(pool, count)` returns how many it took. After the `earlier` card and before the balanced draw:

```ts
const alike = (candidate: Candidate): boolean => soundsAlike(verb.language, candidate.text, target) !== null;
const top = Math.max(...[...selected].map(id => LEVEL_RANK.indexOf(tenseById(verb.language, id)?.level ?? 'extra')));
const tiers = [
  recast(forms, target, forms.all.filter(form => form !== target && selected.has(form.tense.id))),
  errors,
  recast(forms, target, forms.all.filter(form => !selected.has(form.tense.id) && LEVEL_RANK.indexOf(form.tense.level) <= top)),
];
let left = Math.floor(APP.alikeShare * (optionCount - 1));
for (const tier of tiers) left -= take(tier.filter(alike), left);
```

  Add `alikeShare: 1 / 3` to `APP` with the comment "Share of the wrong cards that sound like the right answer, when there are such forms; 0 turns it off."
- [ ] **Step 8:** Run the tests and the gates. Expected: PASS, including the existing selection tests. Commit `! F Put sound-alike cards forward among the options`.

### Task 4: Count sound-alike mistakes in the report

**Files:** Modify `apps/verbodrome/src/trainer/report.ts`, `apps/verbodrome/src/ui/Report.tsx`, `apps/verbodrome/src/styles.css`. Test: `apps/verbodrome/tests/coach.test.ts`.

**Interfaces:**
- Consumes: `soundsAlike` (Task 1).
- Produces: `MistakeExample.alike: boolean`, `MistakeScore.alike: number`, `MistakeGroup.alike: number`.

- [ ] **Step 1: Failing test** in `describe('report')`, `it('counts how many mistakes of each kind sounded alike')`: a `History` of four wrong answers at `selectionForLevel('fr', 'g1')`:
  `parler/indicative.present/1s` pick `je parles` kind `person`; same with pick `je parlons`; `parler/indicative.imperfect/1s` pick `je parlai` kind `tense:indicative.simple_past`; `gone/indicative.present/1s` (no such verb) pick `x` want `y` kind `person`. Expect: the `verkeerde persoon` score has `count` 3 and `alike` 1, its example for `je parles` has `alike: true`, the others `false`; the `verkeerde tijd` score has `alike` 1 and its one group `alike` 1; nothing throws.
- [ ] **Step 2:** Run. Expected: FAIL (`alike` undefined).
- [ ] **Step 3:** In `buildReport`, per wrong answer: `const target = verbBy(language, answer.verb); const form = target ? formAt(verbForms(target), answer.tense, answer.slot) : undefined;` (inside `try`, since an own verb may fail to conjugate), `alike = !!form && !!answer.pick && soundsAlike(language, answer.pick, form) !== null`. The bucket counts `alike`; the example carries it.
- [ ] **Step 4:** Run the tests and the gates. Expected: PASS. Commit `! F Count sound-alike mistakes in the report`.
- [ ] **Step 5: UI.** In `Report.tsx`, under the category name in the row: `{mistake.alike > 0 && <span className="rows__sub">waarvan {mistake.alike} klinkt hetzelfde</span>}`; next to a group's count the same for `group.alike`; in `Examples`, a small tag `klinkt hetzelfde` after an example with `alike`. Check it in `npm run dev` after a few sound-alike mistakes, light and dark, 375px wide. Gates, then commit `@ F Show sound-alike counts in the report`.

### Tasks 5–8: One language each (es, it, de, en)

Each task: create `apps/verbodrome/src/trainer/sound/<lang>.ts`, register it in `CONTRASTS`, add its new kinds to `MISTAKES` in `kinds.ts` (Dutch names below), tests in `tests/sound.test.ts` (pairs) and `tests/languages.test.ts` (made-up mistakes), then gates and one commit `! F Add <Spanish|Italian|German|English> sound-alike answers`. Explanations and tips are Dutch, in the style of the French ones; the contexts below are the minimum precision.

**Task 5, Spanish (`es.ts`).** Kinds: `h-missing` "h vergeten", `b-v` "b en v verward", `ll-y` "ll en y verward", `g-j` "g en j verward", `c-z` "c en z verward". Contrasts: `es.h` `['h','']` start, `from: ['h']`, kind `h-missing`; `es.b-v` `['b','v']` any; `es.ll-y` `['ll','y']` any; `es.g-j` `['g','j']` any, after `/^[eiéí]/`; `es.c-z` `['c','z']` any, after `/^[eiéí]/`, `from: ['c']`; `es.mono-accent` `['é','e']`, `['ú','u']`, `['í','i']`, `['á','a']`, `['ó','o']` any, before `/^[^aeiouáéíóú]*$/`, after `/^[^aeiouáéíóú]*$/` (one-syllable words), from the accented one, kind `accent-missing`. All native.
- alike: `él ha`/`él a`; `él ha`/`a` (no subject); `yo iba`/`yo iva` (ir imperfect 1s); `yo tuve`/`yo tube`; `yo dije`/`yo dige`; `yo hice`/`yo hize`; `él cayó`/`él calló`; `tú has`/`tu has`; `yo empecé`/`yo empezé`.
- not alike: `él habló`/`él hablo`; `yo empecé`/`yo empeze`.
- made up: haber présent 3s contains `{ text: 'él a', kind: 'h-missing' }`; ir imperfect 1s contains `{ text: 'yo iva', kind: 'b-v' }`. Typed: `classify(questionFor(esSel, { verb: 'haber', tense: 'indicative.present', slot: '3s' })!, 'a', esSel.tenses)` has `kind: 'h-missing'`.

**Task 6, Italian (`it.ts`).** Kinds: `double-consonant` "enkele en dubbele medeklinker verward", `silent-i` "stomme i verkeerd". Contrasts: `it.h` `['h','']` start, `from: ['h']`, native, `h-missing`; `it.double` one entry per consonant `b c d f g l m n p r s t v z` as `[cc, c]`, any, before `/[aeiouàèéìòù]$/`, after `/^[aeiouàèéìòù]/`, `from` the double, flemish; `it.double-mo` `['mmo','mo']` end, flemish (both directions: *parliamo/parliammo*); `it.silent-i` `['ci','c']`, `['gi','g']`, `['sci','sc']` any, after `/^e/`, and `['gni','gn']` any, after `/^a/`, native; `it.e-grave` `['è','e']` word, `from: ['è']`, flemish, `accent-missing`.
- alike: `io ho`/`io o` and `o`; `loro hanno`/`loro anno`; `noi andammo`/`noi andamo` (flemish); `lui parlerebbe`/`lui parlerebe` (flemish); `io mangerò`/`io mangierò`; `noi sogniamo`/`noi sognamo`; `lui è`/`lui e` (flemish).
- not alike: `io parlo`/`io parlò`.
- made up: avere présent 1s contains `{ text: 'io o', kind: 'h-missing' }`; parlare conditional 3s contains `{ text: 'lui parlerebe', kind: 'double-consonant' }`.

**Task 7, German (`de.ts`).** Kinds: `final-devoicing` "d/t, b/p of g/k achteraan verward", `umlaut-e` "ä en e verward", `umlaut-eu` "äu en eu verward", `ss-sz` "ss en ß verward", `silent-h` "stomme h vergeten". Contrasts: `de.final-dt` `['d','t','dt']` end, before `/[aeiouäöüyhlnr]$/`, native; `de.final-bp` `['b','p']` any, after `/^(?:s?t)?$/`, before vowel, native; `de.final-gk` `['g','k']` end, before `/(?:[aeouäöüh]|ie)$/`, native (all three `final-devoicing`); `de.umlaut-e` `['ä','e']` any, after `/^[^u]/`, `from: ['ä']`, flemish; `de.umlaut-eu` `['äu','eu']` any, `from: ['äu']`, native; `de.ss-sz` `['ss','ß']` any with `from: ['ss']` before `/[aeiouäöü]$/`, and `['ß','ss']` with `from: ['ß']` before `/(?:ie|ei|au|eu|äu)$/`, native; `de.silent-h` `['h','']` any, before `/[aeiouäöü]$/`, after `/^[lmnr]/`, `from: ['h']`, flemish.
- alike: `ihr seid`/`ihr seit`; `er lädt`/`er lät`; `er gibt`/`er gipt`; `er läuft`/`er leuft`; `ich muss`/`ich muß`; `ich hieß`/`ich hiess`; `er lag`/`er lak`; `er fährt`/`er fehrt` and `er färt` (flemish).
- not alike: `er fährt`/`er fahrt`; `ich aß`/`ich ass`; `er liest`/`er list`.
- made up: sein présent 2p contains `{ text: 'ihr seit', kind: 'final-devoicing' }`; fahren présent 3s contains `{ text: 'er fehrt', kind: 'umlaut-e' }`.

**Task 8, English (`en.ts`).** Kinds: `ed-t` "-ed als -t geschreven", `sound-word` "ander woord, zelfde klank". Contrasts: `en.ed-t` `['ed','t']` end, before `/(?:[pkfsx]|sh|ch|ck)$/`, `from: ['ed']`, native; `en.words` one entry per group, `where: 'word'`, native, `sound-word`: `passed past`, `threw through`, `knew new`, `won one`, `ate eight`, `rode road rowed`, `blew blue`, `flew flu`, `heard herd`, `sent scent cent`, `seen scene`, `made maid`, `paid payed`, `sold soled`, `told tolled`, `wrote rote`, `rose rows`, `tied tide`, `guessed guest`, `allowed aloud`, `missed mist`, `bred bread`, and `read red` with `applies: right => right.tense.tense === 'past' || right.form.parts.some(part => part.role === 'lexicalVerb' && part.features.verbForm === 'pastParticiple')`.
- alike: `he passed`/`he past` and `he passt`; `I read` (past)/`I red`; `I threw`/`I through`; `I knew`/`I new`; `I won`/`I one`; `I worked`/`I workt`.
- not alike: `I read` (present)/`I red`.
- made up: pass past 3s contains `{ text: 'he past', kind: 'sound-word' }` and `{ text: 'he passt', kind: 'ed-t' }`.

### Task 9: Document it

**Files:** Modify `apps/verbodrome/README.md`.

- [ ] **Step 1:** Add `sound/` to the module list (what a contrast is, the three functions, where a language's table goes), extend the `distractors.ts` and `question.ts` lines (respellings; a third of the cards sound alike, `APP.alikeShare`), the Typing section (a typed answer that sounds alike gets the note too) and the feedback/report description. Add `alikeShare` to the `app.ts` row of the configuration table.
- [ ] **Step 2:** Commit `. d Document sound-alike answers`.

## End-to-end check (after Task 9)

`npm run dev`; French with `parler` and présent/imparfait/passé composé: about three sound-alike cards per question; a sound-alike pick shows the note and the tip; "Mijn resultaten" shows "waarvan N klinkt hetzelfde". The same round for Spanish (`haber`), Italian (`avere`, `andare`), German (`sein`, `fahren`) and English (`pass`), and once in typing mode.
