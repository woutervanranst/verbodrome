# Sound-alike wrong answers ("klinkt hetzelfde")

## Intent

In multiple choice a pupil often picks a form that sounds like the right answer but is spelled differently: *je parles*
for *je parle*, *j'ai parler*, *io o parlato*, *ihr seit*. Such a pick says: the pupil knows the sound, not the
spelling. Today sound plays no part: `build()` in `apps/verbodrome/src/trainer/question.ts` draws its nine wrong cards
from other tenses (4), other persons (3) and made-up mistakes (2), and sound-alike cards only turn up by chance.

The trainer should:

1. put sound-alike wrong cards **forward**: a fixed share of the cards whenever they exist;
2. **recognise** them and **say so** in the feedback, with a tip to tell them apart;
3. show in the report **how many** mistakes of each kind sounded alike;
4. **make up more** of them: spellings that sound like the right form (*parlez → parlé*, *ho → o*, *seid → seit*).

"Sounds the same" is judged **by a Flemish ear**: true homophones of the language (*parle/parles/parlent*) and what
only merges for a Dutch speaker (French *-ai/-ais*, Italian single/double consonants, German *ä/e*).

## Goals, non-goals, anti-goals

- Goal: more sound-alike cards, named as such in the feedback and counted in the report, for French, Spanish, Italian,
  German and English.
- Non-goal: Latin (length marks already do not count); a pronunciation layer in conjugation-engine; validating the rules
  against Wiktionary IPA, Lexique or CMUdict (a good follow-up in the companion repository); a graded "almost the same"
  distance; learning frequent confusions from the answer log.
- Anti-goal: a false "klinkt hetzelfde". A missed homophone is harmless; a wrong claim teaches something false. When in
  doubt, no rule.

## Decisions

- **The grammar stays the category; "klinkt hetzelfde" is an extra line.** *je parles* stays *verkeerde persoon · vorm
  van tu*; under it the feedback says "Klinkt hetzelfde als *je parle*: …" with a tip. The report keeps its rows per
  grammatical category and says per row "waarvan N klinkt hetzelfde". The Schoolwijs `errorType` stays grammatical.
- **French é/è, narrow.** For the Flemish ear only *-ai ↔ -ais/-ait/-aient* merge (*je parlai/parlais*,
  *je parlerai/parlerais*). *-é/-er/-ez* and *-ais/-ait/-aient* stay separate groups: *parlé/parlais* does **not**
  sound alike.
- Sound-alikeness is **computed** from (language, picked text, right form) and never stored. Old answers in the log
  count at once; typed answers get it for free, a typed *spelfout* that sounds alike included.
- A third of the wrong cards (3 of 9) sound alike when such candidates exist: `APP.alikeShare = 1/3`; 0 turns it off.
- New mistake kinds are ASCII ids (Schoolwijs keys: `[a-z0-9_-]`, at most 40), e.g. `umlaut-e`, not `ä-e`.
- French first, then Spanish, Italian, German, English.

## Approaches

- **A. Sound rules in the app (chosen).** One table of *contrasts* per language: spellings that sound the same in a
  given position. Recognition, explanation and generation all come from that table. Small, explainable, testable with
  tables of pairs, and it works on made-up wrong forms, which only the app has.
- **B. Pronunciation as a layer in conjugation-engine.** More principled for true homophones, but every rule would need
  sources, corpus data and the companion repository; the engine never produces wrong forms, and the Flemish ear is about
  the learner, not the language. Possible later for the native contrasts.
- **Rejected: a library.** eSpeak NG compiled to WASM (`espeak-ng`, `phonemizer`) gives real grapheme-to-phoneme for all
  languages, but is GPL-3 against this repository's CC BY-NC 4.0, weighs megabytes, and still would not judge the
  Flemish ear. Talisman's Phonex/Sonnex and Kölner Phonetik are built for matching names: they drop vowels and endings
  and would call too much "the same".

## Design

### `apps/verbodrome/src/trainer/sound/`

`index.ts` with the shared types and functions, one file per language (`fr.ts`, `es.ts`, `it.ts`, `de.ts`, `en.ts`).
A **contrast** is a set of spellings that sound the same in a position (word end, word start, anywhere, whole word),
optionally only after or before given letters, only from some of its spellings in the right form, and only for some
right forms (French *-ent* is a silent ending only in the third person plural: *il ment*, *il vient* are not). Each has
an ear (`native` or `flemish`), the mistake kind a made-up respelling gets, a Dutch explanation and a Dutch tip.

- `soundsAlike(language, wrong, right: Form)`: word by word (same number of words; a pro-drop answer may lack the
  subject), every differing word explained by at most two non-overlapping substitutions within contrasts. Returns the
  contrasts, or null.
- `respell(language, word, right: Form)`: every single substitution within a contrast in one word of the right form.
- `soundNote(language, wrong, right: Form)`: the feedback sentence, "Klinkt hetzelfde als «…»: …" or "Klinkt voor ons
  oor hetzelfde als «…»: …", then the tip.

### Contrasts (starting set)

| language | contrasts |
|---|---|
| fr | silent word-final *e/es/ent* after a consonant; *∅/e/s/es/t/ent* after i or u (*fini/finis/finit*, *crie/crient*); *s/t/d/ds* after a nasal (*prends/prend*, *viens/vient*); *s/t/x* after eu or au (*peux/peut*); /e/ *é/ée/és/ées/er/ez/ai*; /ɛ/ *ais/ait/aient*; Flemish *ai/ais/ait/aient*; circumflex *â/a, î/i, û/u* |
| es | *h/∅* at word start (*ha/a*, *hecho/echo*); *b/v*; *ll/y*; *g/j* before e/i (*dije/dige*); *c/z* before e/i (*hice/hize*); accent on a one-syllable word (*tú/tu*, *él/el*, *dé/de*). Stress accents (*habló/hablo*) are not alike |
| it | *h/∅* at word start (*ho/o*, *hanno/anno*); Flemish single/double consonant (*andammo/andamo*); silent *i* (*mangerò/mangierò*, *sogniamo/sognamo*); Flemish *è/e* |
| de | word-final *d/t/dt*, *b/p*, *g/k* (*seid/seit*, *lädt/lät*, *gibt/gipt*); Flemish *ä/e*; *äu/eu*; *ss/ß* after a short vowel or a marked long one (*muss/muß*, *hieß/hiess*; not *aß/ass*); Flemish silent *h* (*fährt/färt*) |
| en | *-ed/-t* after a voiceless sound (*passed/passt*); a short list of real words that sound the same (*passed/past*, *read/red*, *threw/through*, *knew/new*, *won/one*, *ate/eight*, *rode/road*, …) |

Pitfalls the tests pin (no false claim): *il ment, il sent, il vient, il tient*; *parle/parlé*; *parlé/parlais*;
*j'ai parlé/j'ai parlait*; *j'ai parlé/je parlais*; *il aime/ils aiment*; *habló/hablo*; *fährt/fahrt*; *aß/ass*;
*liest/list*.

### Cards forward (`question.ts`)

After the earlier card and before the balanced draw, take up to `floor(alikeShare × (optionCount − 1))` sound-alike
candidates, tier by tier, shuffled within a tier: (1) real forms of the selected tenses (other persons said with the
asked subject, other tenses); (2) made-up mistakes; (3) real forms of other tenses at or below the highest level of the
selected ones. The existing rule stays: a real form with the same Dutch sentence is skipped unless the tense is shown, so
*je parlai* next to *je parlais* only appears when both tenses are selected, or when typed.

### Made-up sound-alikes (`distractors.ts`)

`mistakes()` appends respellings of the verb words (never the subject), kept only when they sound alike and are not
accepted. Existing, more specific kinds win on the same text. `wrongAnswers()` and typed answers get them too: a typed
*io o parlato* is `h-missing`, no longer *spelfout*. The new kinds join `kinds.ts` and, through it, the Schoolwijs
manifest.

### Feedback (`notes.ts`, `Feedback.tsx`)

`FeedbackNotes.alike` holds the sentence; the feedback shows it in the pupil's row, also inside Schoolwijs.

```
Jij    je parles   = jij spreekt · verkeerde persoon · vorm van tu
       Klinkt hetzelfde als je parle: -e, -es en -ent achteraan hoor je niet. Je en il → -e, tu → -es, ils → -ent.
Juist  je parle    = ik spreek · parler
```

### Report (`report.ts`, `Report.tsx`)

Each example knows whether it sounded alike; each category and each tense pair counts them. The row says "waarvan N
klinkt hetzelfde" and the examples carry a tag. An answer whose verb or tense no longer exists counts as not alike.

## Left to the builder

The exact Dutch explanations and tips beyond French, the exact contexts of each contrast (within the precision rule),
styling.
