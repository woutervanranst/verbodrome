# The trainer in six languages: design

## Intent

Verbodrome drills French conjugations for Dutch-speaking pupils: a Dutch sentence is shown ("wij aten") and the learner
gives the French form. The conjugation engine now conjugates French, Dutch, English, German, Spanish, Italian and Latin,
explains every form step by step in Dutch, and maps the tenses of one language to those of another. This change lets a
learner practise any of the six foreign languages in the same way, and tidies the screen where they choose what to
practise.

## Goals

- Practise French, English, Latin, Spanish, Italian or German. The language is chosen in "Wat wil je oefenen?", as its
  first section, with a flag per language.
- Every question stays a Dutch sentence. Each verb has a Dutch counterpart in the app's own verb lists; the Dutch tense
  comes from the engine's tense equivalence.
- School levels (lager, 1e, 2e, 3e graad, extra) apply in every language, to tenses and to verbs. Verbs are listed per
  level.
- A learner can add a verb of their own: search for it, and when nothing is found, add it with its Dutch translation.
- After a wrong answer the feedback also shows how the right form is built, in the engine's own steps, and the engine's
  note about the tense where there is one.
- Selection, results, XP and record are kept per language.
- A dark mode, following the system by default, with a switch.
- A background picture per language, picked at random at each launch, with an (i) button that says what is in it.
- `compter` joins the French list. The "← verleden / toekomst →" line under the time axis goes.

## Non-goals

- The interface stays Dutch. No translation layer.
- Formal address (Sie, usted, Lei) is not asked. The engine returns those persons only on request; they can be added per
  language later.
- English continuous tenses are prompted with the plain Dutch tense, as the engine's equivalence gives it. The tense name
  shown with an ambiguous prompt tells them apart.

## Anti-goals

- Conjugation tables in the app. Every form, Dutch or foreign, still comes from the engine.
- A question whose Dutch sentence the app cannot build. Such a form is not asked.

## Constraints

- The repository is public. The verb lists are plain lists of infinitives with a Dutch counterpart and a level.
- Results already on a device (French) must survive the change.
- Gates: `npm run typecheck`, `npm test -w conjugation-engine`, `npm test -w verbodrome`, `npm run build`.

## Approaches

1. **One trainer, parameterised by language (chosen).** Verbs and tenses carry their language; a selection names its
   language; the trainer modules read the language from what they are given. French keeps its hand-written extras
   (rule sentences, typical slips) behind the same interfaces, and the other languages get generic ones built from the
   engine's forms.
2. A trainer per language behind a common interface. More freedom per language, but six copies of the question, coach
   and report logic to keep in step.
3. A separate app per language. Simplest per app; loses the shared picker, results and look.

The first keeps one code path for the parts that do not depend on the language (coach, report, typing, scoring) and
confines the language-specific parts to data and two small modules.

## Design

### Languages, tenses and verbs

- `config/languages.ts` lists the six languages: Dutch name, native name, the verb that illustrates the tenses, the
  letters offered under the answer field, the regular model verbs, and the level at which each tense is introduced.
- Tenses come from `getCatalogue(language)`. A tense id is `mood.tense`, with `@passive` for the Latin passive voice,
  which is listed as its own entry ("praesens · passief"). Its place on the time axis follows from its Dutch
  equivalent, with the near future as "straks".
- `config/verbs/<language>.ts` holds one line per verb: the infinitive, the Dutch counterpart (with the same optional
  hints as today: fixed words before or after, prefix, auxiliary, stems) and the level. Verbs a learner added are kept
  with the settings and join the list under "Eigen werkwoorden".
- A slot is the person and number (`1s` … `3p`, `-` for non-finite forms) and, where a language has a second default
  subject for it, a qualifier (`3s.f` for Italian lei). Stored French answers keep their meaning.

### The Dutch sentence

For a form of language L in tense T:

1. `equivalentTenses(L, 'nl', T, { voice })` gives the Dutch tenses, best first. Literary and dated matches are left out
   unless nothing else remains. No match: the form is not asked.
2. The Dutch verb is conjugated in that tense for the same person.
3. Where Dutch has no one-to-one form, the app arranges the engine's Dutch words. The arrangement depends on the
   language-neutral concept of the source tense, so it serves every language: near future (gaan + infinitive), recent
   past (net), imperatives (also negative), subjunctives as a "…dat" clause, infinitives, participles, gerunds, and the
   Latin passive (worden or zijn + participle).
4. The note the engine attaches to the match, if any, is kept with the question and shown in the feedback.

The two French tables in `trainer/prompt.ts` that the engine's acceptance test reads go; that test keeps the same
expectations as constants.

### Wrong answers

Real forms of the same verb (other tenses, other persons said with the asked subject) work in every language as they do
today. Invented mistakes are recipes over the engine's parts:

- all languages: accents left out; an irregular form rebuilt on the regular model verb ("regelmatig vervoegd");
- French, German, Italian: the other auxiliary;
- French: the existing ending slips and the indicative after *que*;
- German: the separable prefix left attached, *ge-* left out of the participle;
- Latin: the endings of a neighbouring conjugation.

### Feedback

Unchanged: "Net niet" / the cheer, the Jij and Juist rows, the rule sentence, "Toon alle vormen". New after a wrong
answer: "Zo kom je eraan", from `explain(language, form, 'nl')`: a block per word, then "De hele vorm" for the steps
about the whole phrase. Steps that only say where the subject goes are left out, and the block with them when nothing
else remains. The engine's note about the tense follows.

The rule sentence stays hand-written for French. For the other languages it is derived from the engine's forms: stem and
endings for a regular verb, auxiliary and participle for a compound tense, and "leer deze rij uit het hoofd" for an
irregular verb.

### A verb of your own

Searching the verb list with no result offers "Werkwoord toevoegen". The learner then gives the Dutch translation (one
verb, optionally with fixed words: "houden van", "geboren worden", "zich vergissen"). The app conjugates both and shows
three forms with their Dutch sentence before the verb is added:

- found in the engine's lexicon: "Onregelmatig werkwoord uit de woordenlijst";
- conjugated by the regular rule: "Vervoegd als een regelmatig werkwoord. Kijk de vormen na";
- a Dutch verb with two readings (voorkomen): the learner picks the sentence that fits;
- not an infinitive, or not classifiable: refused, in Dutch.

### Storage

Version 3: settings (language, theme, way of answering, per language the selection and the learner's own verbs),
progress per language, and a history per language. Version 2 data moves under French, once.

The log keeps the kind of each mistake as a stable id (`auxiliary`, `regularised`, `person`, `tense:<tense id>`),
not its Dutch name, so that results can be counted per kind across verbs, languages and learners. A log written
with names is read as ids.

### Look

- Colours are tokens with a light and a dark value. Light: the picture with a light veil, the prompt on a frosted
  plate. Dark: the picture dimmed, white text.
- Backgrounds live in `src/backgrounds/<language>/` with one Dutch description each in `descriptions.json`; a small
  script adds a picture.
- Flags are drawn inline, except the Latin one, an SVG file with its own attribution.

## Left to the builder

Names of functions and components, the exact wording of new interface text, and how the tests are split.
