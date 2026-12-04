# Verbodrome on Schoolwijs: design

## Intent

Schoolwijs is a practice platform for schools in Flanders. Teachers assign apps to pupils there, and see who masters what.
Verbodrome becomes one of those apps, from the same code as the website. The rules for an app are in
[llms.txt](https://www.schoolwijs.be/llms.txt).

## Goals

- One ZIP that Schoolwijs accepts, built on every push.
- A teacher assigns a language, tenses, a verb level, an answer mode and a number of questions.
- A pupil can also practise without an assignment, and then uses the app's own picker.
- Schoolwijs gets every answer, with the tense as the skill and the kind of mistake as the error type.

## Non-goals

- A change in how the website works.
- Publishing to Schoolwijs from CI. The ZIP is uploaded by hand until Schoolwijs can receive it.

## Anti-goals

- A branch or a copy that has to be kept in step with `main`.
- A manifest that is kept by hand next to the language configuration.

## Constraints

- The app runs in a sandbox: nothing from other websites, and 64 KB of saved data per pupil.
- Schoolwijs gives the XP, so the app shows none there.
- The question, the answers, the verdict and the next button fit on one screen, from a phone to a digibord.
- The ZIP also works when someone opens `index.html` from disk.

## Approaches

1. **One `main`, two builds, one app with six languages (chosen).** Everything for Schoolwijs is in
   `apps/verbodrome/schoolwijs/`. The teacher chooses in the app's own picker, which Schoolwijs gets a setting type for.
2. One app per language. It needs less from Schoolwijs, but every update means six uploads.
3. A form that Schoolwijs draws from the manifest. With six languages that is long rows of buttons, and the pupil reads a
   list of settings.
4. A Schoolwijs branch, or a copy of the repository in the Schoolwijs organisation. Both must be synchronised again and again.

## Design

- **Host.** The app connects to the Schoolwijs player when it starts. Without a player it is the website.
- **Picker.** The same for the teacher who assigns and the pupil who practises freely: a language and a graad, with separate
  tenses and verbs folded. Schoolwijs asks for the number of questions, for whom, and by when.
- **Round.** A round has 20 questions, or as many as the teacher chose. Then Schoolwijs shows the result. Another choice in
  the picker starts a new round.
- **Milestones**, per language: five different verbs right, a missed question put right, a round without mistakes, and each
  tense of the starting level once 9 of its last 10 answers are right.
- **Saved data.** The coach needs recent answers only. The languages share the space, and the oldest answers go first.
- **Manifest.** `schoolwijs.json` is generated during the build from the same configuration the app uses.
