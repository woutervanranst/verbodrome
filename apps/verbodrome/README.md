# verbodrome (trainer app)

A static single-page trainer for Dutch-speaking pupils drilling the conjugations of the language they are learning, at the pace of their school level. A Dutch prompt is shown large over a picture of where the language is spoken; the learner picks the right form from ten answer cards (multiple choice) or types it (see [Typing](#typing)), then gets a comparison with their answer, how the right form is built, the formation rule and the full conjugation.

All forms, Dutch and foreign, come from [`conjugation-engine`](../../packages/conjugation-engine/README.md) at runtime, and so do the Dutch tense a form is prompted in and the step-by-step explanation. There is no backend.

## Configuration

Everything a teacher or maintainer would want to change lives in `src/config/`:

| File | Controls |
|---|---|
| `languages.ts` | The languages a learner can practise: name, the verb that illustrates the tenses, the accent buttons under the answer field, the level a first visit starts from, the level at which each tense is introduced, and the regular model verbs. |
| `verbs/<language>.ts` | The verb list of a language: infinitive, Dutch counterpart and school level. Adding a verb is one line. |
| `tenses.ts` | Nothing to edit: the tenses come from the engine's catalogue, and their place on the time axis from their Dutch equivalent (French has its order in `languages.ts`). |
| `levels.ts` | The school levels (Lager onderwijs, 1e/2e/3e graad secundair, Extra). Levels are cumulative. |
| `backgrounds.ts` | Nothing to edit: the pictures are the files in `src/backgrounds/` (see below). |
| `app.ts` | Number of answer cards, auto-advance, XP bonus for typed answers, the share of wrong cards that sound like the right answer (`alikeShare`, 0 turns it off). |

The Dutch counterparts in the verb lists and the levels of the five languages added after French are a first pass and should be reviewed by a teacher. Per verb you can set:

- engine hints for a Dutch verb the engine cannot classify on its own (`separablePrefix`, `inseparablePrefix`, `auxiliary`, `stems`, …);
- `complement`: a fixed word before the verb, as in *geboren worden* for `naître`;
- `tail`: a fixed word after the verb, as in *houden van* for `aimer`;
- `exclude`: tense ids never asked for that verb, e.g. `{ exclude: ['indicative.near_future'] }` on `aller` to avoid *hij gaat gaan*, and the continuous tenses on English verbs that say a state (*be*, *know*, *see*) to avoid *ik ben aan het zijn*.

`tests/languages.test.ts` conjugates every verb of every list and its Dutch counterpart. It cannot tell a wrong translation from a right one, and a Dutch verb the engine does not know is conjugated as a weak verb, so read the Dutch forms of a verb you add (the picker shows them when the verb is added there as an own verb). The engine currently doubles the u of Dutch verbs in *-uwen* (*ik waarschuuw*, [issue 22](https://github.com/woutervanranst/verbodrome/issues/22)); until that is fixed the lists avoid those verbs and the test refuses them.

A tense id is `mood.tense` in the engine's identifiers, with `@passive` for the Latin passive voice, which is a tense of its own in the picker. Picking **Extra** selects everything that can be asked. A tense Dutch has no sentence for (the Latin gerundive, supine, future participle and future infinitive) is listed but cannot be selected.

### Background pictures

Each language has pictures in `src/backgrounds/<language>/`, one of which is shown at random at each launch (never the one shown last). `src/backgrounds/descriptions.json` holds one Dutch sentence per picture, shown by the (i) button at the bottom of the screen. A test checks that every picture has a description and stays under 600 kB.

The Schoolwijs variant for primary school (`werkwoordstrainer-fr-lager`) shows the SVG drawings in `src/backgrounds/fr-lager/` instead. A variant names its own folder with `backgrounds` in `schoolwijs/variants.ts`. A drawing is added by hand: the file and its line in `descriptions.json`.

To add one (needs [`cwebp`](https://developers.google.com/speed/webp/docs/cwebp)):

```sh
npm run background -w verbodrome -- ~/Downloads/sevilla.png es seville-cathedral "De kathedraal van Sevilla met de Giralda, gezien vanaf een dakterras."
```

The Latin flag is `src/assets/flags/la.svg`, with its attribution next to it.

## How it works

`src/trainer/` is plain TypeScript without UI. A verb and a tense carry their language and a selection names it, so one set of modules serves every language:

- `engine.ts`: the one engine, with Dutch for the prompts and the Dutch catalog for explanations. The pack of a practised language is fetched when that language is first practised (`loadLanguage`), so a learner of French does not download the Latin lexicon; everything else assumes the language it is asked about was loaded.
- `forms.ts`: the forms of a verb from one wildcard engine query (preferred variant per slot; all accepted variants are remembered so they are never offered as wrong answers). A slot is the person and number (`1s` … `3p`, `-` for non-finite forms); Italian *lei* is `3s.f` next to *lui*.
- `prompt.ts`: the Dutch prompt. The Dutch tense is the engine's equivalent of the form's tense (`equivalentTenses`), and the Dutch verb forms come from the engine; this arranges them where Dutch has no one-to-one form (a near future, a recent past, a continuous tense as *aan het … zijn*, a subjunctive as a *dat*-clause, imperatives, the Latin passive with *worden* or *zijn*, non-finite forms). What the engine notes about the correspondence is kept for the feedback.
- `distractors.ts`: plausible wrong answers, made by recombining or editing the engine's grammatical parts. French has its own (wrong auxiliary, regularised stem, indicative after *que*, ending slips); the other languages get the other auxiliary, the verb conjugated like the regular model verb (*wir fahrten*, *he writed*), a mark left off a letter, for German a prefix left attached or a participle without *ge-*, and for Latin the endings of a neighbouring conjugation. Every language with a table in `sound/` also gets respellings of the verb that sound like the right form (*vous parlé*, *io o parlato*, *er fehrt*, *he past*); the language's own mistake keeps its kind when both make the same text. The engine itself never produces wrong forms.
- `question.ts`: picks verb, tense and person from the selection and assembles the options. The tense name is shown with the prompt only when another selected tense gives the same Dutch prompt (*ik sprak* for the Italian imperfetto and passato remoto); the feedback then says which tense that is.
- `question.ts` also puts sound-alike cards forward: when there are such answers, a third of the wrong cards (`APP.alikeShare`) sound like the right one, taken first from real forms of the selected tenses, then from made-up respellings, then from other tenses up to the highest school level of the selection.
- `question.ts` also keeps the subject fixed: wrong answers taken from other persons are said with the asked subject (*je partent*), so the pronoun never gives the answer away.
- `typed.ts`: checks a typed answer and turns it into the same option a card would be, so the log, repeats, feedback and report treat both ways of answering alike (see [Typing](#typing)). Latin answers count without their length marks.
- `own.ts`: checks a verb the learner adds: the infinitive and its Dutch translation (one verb, optionally with fixed words: *houden van*, *geboren worden*, *zich vergissen*). The picker offers it when a search finds nothing, and shows three forms with their Dutch sentence before the verb is added.
- `explain.ts`: how the right form is built, in the engine's own Dutch steps, shown after the last wrong answer to a question.
- `coach.ts`: decides what to ask next from the answer log, and schedules missed questions to come back. Its `COACH` constant holds the tuning (see below).
- `sound/`: which wrong answers sound like the right one. Each language has a table of contrasts in its own file (`fr.ts`, `es.ts`, `it.ts`, `de.ts`, `en.ts`): spellings that sound the same in a given place of a word, such as French *-e*, *-es*, *-ent* after a consonant or Spanish *b* and *v*. A contrast says whether the language itself does not tell them apart (*native*) or only a Flemish ear does not (*flemish*: French *-ai* and *-ais*, an Italian double consonant, German *ä* and *e*), and carries the kind of a made-up respelling, a Dutch explanation and a tip. From the table come `soundsAlike` (every word that differs is explained by contrasts, at most two per word), `respell` (the made-up cards) and `soundNote` (the line in the feedback: "Klinkt hetzelfde als …" or "Klinkt voor ons oor hetzelfde als …", what is not heard, and the tip). A contrast is only listed when every pair it joins sounds the same: a missed sound-alike does no harm, a false one teaches something wrong. A language without a table (Latin) has no sound-alikes.
- `report.ts`: the numbers behind "Mijn resultaten", per language. Each kind of mistake, and each pair of mixed-up tenses, also says how many of its answers sounded like the right one; that is worked out again from the log, so older answers count too.
- `kinds.ts`: the kinds of mistake, each with a stable id and its Dutch name. The answer log keeps the id (`auxiliary`, `regularised`, `person`, `tense:<tense id>`), so a name can be reworded and results can be counted per kind across verbs, languages and learners.
- `rules.ts`, `diff.ts`, `score.ts`, `selection.ts`: the rule sentence (hand-written for French, read from the engine's forms for the others), highlight, XP/streak, quick-picks.

`src/ui/` holds the React components; `src/styles.css` the look, with every colour as a token that has a light and a dark value. The theme follows the device unless the learner chooses light or dark in the header.

### Typing

The first section of the picker, **Antwoorden**, switches between *Multiple choice* and *Typen*. In typing mode the learner types the whole phrase (*j'ai parlé*, *que nous soyons*, *parle !*) into one field; buttons under it insert the letters of the language a Dutch keyboard lacks (é è ç œ for French, ä ö ü ß for German, á é í ó ú ü ñ for Spanish) at the caret. Enter checks the answer, Enter or Space goes on.

A typed answer is checked in this order:

1. **Right** when it matches the form or one of its accepted spellings. Capitals, extra spaces, the kind of apostrophe and a closing `!` do not count.
2. **A wrong answer a card could have shown** — another person, another tense, a made-up trap — gets exactly that card's label (*verward met imparfait*, *vorm van een andere persoon*, *verkeerd hulpwerkwoord*, …). Other persons count with their own subject too (*nous partons* for *je pars*).
3. **Accents:** the right letters with accents left out is *accent vergeten* (the same category as the card trap); a different accent is *verkeerd accent*. Both are wrong answers.
4. **The same with an accent off:** a card's wrong answer typed without its accents is named after the bigger mistake.
5. Anything else is a **spelfout**.

A typed answer that sounds like the right one gets the same "klinkt hetzelfde" line in the feedback as a card, whatever its category, a *spelfout* included.

A right typed answer earns `typedXpFactor` (1.5×) the XP. A typed *spelfout* that comes back as a repeat is not shown as a card if the learner switches back to multiple choice.

### The coach

- **A tip first.** A new question answered wrong gets a tip and a second try. The tip says whose form or which tense the answer is, or names the mistake, and never gives the right answer (`tipFor` in `notes.ts`). The wrong card is struck out; a typed answer stays in the field. The explanation follows a second wrong answer. Only the first try counts for the log, the score and the repeats; on Schoolwijs the second try goes along with `hints: 1`. A repeat gets the explanation at once.
- **Repeats.** A missed question returns after 4–8 other questions, with the card that was wrongly picked among the options again. Answered right, it returns once more 15 questions later and is then cleared; missed again, it starts over. At most one question in three is a repeat. The feedback says whether it was the exact same mistake, the same kind, a different one, or right this time.
- **What needs work.** Every tense and every verb has a skill between 0 and 1 that follows recent answers. Weak tenses and verbs are drawn about three times as often as strong ones; tenses answered fewer than twice get a bonus so they are tried early.
- **Easy ones.** After two misses in a row, the next two questions take the strongest tense and a verb that goes well. They are not announced.

### Storage

Everything is kept in the browser's `localStorage`, on the learner's own device, through `src/storage/store.ts`:

| Key | Contents |
|---|---|
| `verbodrome:v3:settings` | the language, the theme, answer mode (`cards` or `typing`), first-visit flag, and per language the chosen verbs and tenses, the learner's own verbs and the picture shown last |
| `verbodrome:v3:progress` | XP and record streak, per language |
| `verbodrome:v3:history:<language>` | answer log (last 5000 answers, typed ones marked `typed`, each wrong one with the id of its kind of mistake) and the questions waiting to be repeated, per language |

Each document is validated when read, so damaged or outdated data falls back to defaults. What the French-only versions kept (`verbodrome:v2:*`, and before that `fr-conj-v1`, `verbodrome-traject-v1`, `verbodrome-welkom-v1`) is carried over once, as French.

## Schoolwijs

`schoolwijs/` holds everything that makes the trainer a `schemaVersion: 2` bundle (`werkwoordstrainer`, title *Werkwoordstrainer*) on [Schoolwijs](https://www.schoolwijs.be/llms.txt), with six variants aligned to the official Flemish primary and secondary goals (French primary, French secondary, English, German, Latin, Spanish — Italian remains on the standalone website only). The website and the Schoolwijs bundle are the same build: `index.html` loads the Schoolwijs SDK only inside the player, and without it the page is the website. For local testing of a variant outside Schoolwijs, open the page with `?variant=werkwoordstrainer-fr-lager` (or another variant id). `.github/workflows/schoolwijs.yml` validates the built bundle with `check.mjs` on every push and releases the zip on pushes to the default branch.

| File | What |
|---|---|
| `variants.ts` | Single source of truth for the six Schoolwijs variants, their Flemish goal codes, allowed levels and covers. |
| `assignment.ts` | Turns what a teacher chose in the task form into a selection within the variant. |
| `host.ts` | The round of a pupil: answers, progress, milestones, `preferences`, `explore`, classroom mode and results go to Schoolwijs. |
| `live.ts` | What the board and a pupil agree on when a class practises together: the round, the answer in a slot, the score and the most common mistake. No screen, so all of it is tested without one. |
| `milestones.ts` | Which milestones a pupil reached for the active variant. |
| `manifest.ts` | `schoolwijs.json` (`schemaVersion: 2`), generated from `src/config/` and `variants.ts`, with the fields of the task form. |
| `vite-plugin.ts` | Adds `schoolwijs.json` to the build. |
| `public/` | Bundle cover (`cover.svg`) and one custom 960×540 cover per variant (`covers/*.svg`). |

A teacher chooses in the task form (*Geef een taak*) of Schoolwijs. The form always asks the number of questions and the way to answer. In the French primary variant it lists the tenses and the verbs. A list in that form holds at most 50 options, too few for the verbs of a secondary variant. There the teacher chooses a graad, and the description of the variant names the tenses of each graad. A pupil without a task uses the picker of the app, with own verbs and *Extra*.

On Schoolwijs the question and the feedback fit on one screen, from a phone to a digibord. That layout and the Schoolwijs reading/reduced-motion preference rules are at the end of `src/styles.css`.

### Practising together

A teacher can start the app as a live session (*live sessie*). The board (*digibord*) asks a question, every pupil answers once on the own screen, and the board shows how many are right and which mistake occurs most. The teacher sets the pace: *Start*, *Toon*, then *Volgende* (any tense, verb and person) or *Nog zo een* (the same tense). After the last question *Naar het einde* shows the score, and *Nog een vraag* goes on.

`App.tsx` chooses the screen: `src/ui/Board.tsx` for the board, `src/ui/Together.tsx` for a pupil. `src/ui/live.ts` holds what they need around a write: a double click, an answer that is slow or fails, and the first 400 ms of a question, in which the cards take no choice.

**The round.** The board publishes one key, `round`: the verb, tense and person that are asked, a seed, the phase (`ask`, `shown`, `end`) and the score so far. Every device builds the same question and the same cards from it with `questionFor`. A board that reloads finds everything in the round and in the slots.

**The slots.** A pupil sends the text of the answer, with the item, the seed and whether it is right, in the slot `Vraag 1` to `Vraag 40`. Question 41 uses the first slot again; the number of the question is in the value. The board judges the text itself: the pupil's own end score is the only thing that uses the last field. Schoolwijs shows the summary of each slot to the teacher.

**The log and the evidence.** The device of the pupil writes both when the board shows the answer, not when the pupil sends it: a reward would give the result away before the discussion. A mistake then comes back when the pupil practises alone. The marker `verbodrome:v3:together`, in the storage of Schoolwijs, says up to which question that is done. It is saved first, so an answer is reported at most once. A report that fails is not sent again, because Schoolwijs would count it twice if only its reply was lost.

**The names.** The app never shows a name. The manifest offers two choices to the teacher:

| `names` | Groups on the board | Log, evidence and marker |
|---|---|---|
| `teacher` | yes, when the class works in groups | written |
| `anonymous` | no | nothing is written |

A group with fewer than three answers shows "–" instead of a percentage, because one answer would say what one pupil gave.

## Scripts

```sh
npm run dev -w verbodrome      # dev server (builds the engine first)
npm test -w verbodrome         # trainer logic tests
npm run build -w verbodrome    # static site in dist/
npm run preview -w verbodrome  # serve the built site
```
