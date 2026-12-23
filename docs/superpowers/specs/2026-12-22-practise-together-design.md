# Practise together: design

## Intent

A class on Schoolwijs practises verbs together, in a live session. The board (digibord) asks a question. Every pupil
answers once, on the own screen. The board shows how many are right and which mistake occurs most, with the rule and all
forms next to it. The teacher discusses that and asks the next question. A mistake comes back later, when the pupil
practises alone.

## Goals

- The class talks about the mistake. That is why the board names one mistake, and not a list of answers.
- Everybody answers, also the pupil who never raises a hand, and the board names nobody.
- The teacher sets the pace. There is no clock, and speed is not measured.
- It works on bad Wi-Fi, after a reload, and for a pupil who comes late.
- Practising alone, on the website and on Schoolwijs, does not change.

## Approach

The board publishes one small document, the *round*: the form that is asked, a seed and a phase. Every device builds the
same question from it. A pupil submits a text. The board judges that text with its own question, and no code runs on a
server.

- `schoolwijs/live.ts` holds the agreements as functions without a screen: `createBoard` for the board, `stepOf` for a
  pupil.
- `src/ui/live.ts` holds what the screens need around a write: a double click, a slow or failed answer, the first moment
  of a question.
- `src/ui/Board.tsx` and `src/ui/Together.tsx` draw it. `App.tsx` chooses between alone, board and pupil.
- `settle` in `schoolwijs/host.ts` writes the log and the evidence.

## State and slots

| Where | Key | Value | Written |
|---|---|---|---|
| state | `round` | `Round`, at most about 4 KB | by the board, once per click on a button |
| slot | `Vraag 1` … `Vraag 40` | `{ summary, data: Sent }`, at most 620 bytes | by the pupil, once per question |

- **One key for the state.** Question, phase and score change in one write, so a reload never finds half a step. The
  state does not grow: `recent` keeps 40 items.
- **40 slot keys that go round.** Question 41 has the key of question 1. `data.id` and `data.n` say which session and
  which question an answer belongs to, so an old answer in a key counts for nothing.
- **The key and the `summary` are Dutch**, because Schoolwijs shows them to the teacher. The board never reads the
  summary.
- **The text travels, not the number of a card.** `right` travels with it, for the pupil's own end score only: the
  device then does not have to judge 40 answers again. The board ignores `right` and judges the text. A pupil who
  tampers with `right` changes only the own end score.
- **A slot can hold anything.** The board checks the shape, and takes the item and the seed from the round. A text has
  at most 60 characters, without control characters, lone surrogates or a stack of accents.
- The right answer is not in the state. Who can read code can derive it from the verb, tense and person. We accept that.

## The same question everywhere

- The seed goes through `seeded` (mulberry32), which gives the same numbers in every browser. Nothing on the way to the
  question uses `Math.random`, `localeCompare`, `Intl` or the date.
- The selection comes only from the settings of the session, never from what a pupil chose or added on the device.
  Without a usable setting, every device takes the default level of the variant. It does not take the level of the
  class: the board and a pupil can have another `context.class`.
- A round has `v: 1`. Another version, or an item that cannot be asked, gives a clear message and no other question.
- If the cards did differ, the result would still be right: the verb, tense and person decide what is right, and the
  board judges a text.

## Who decides what

| Event | What happens |
|---|---|
| The board opens | The start screen. Nothing is asked before "Start", so pupils have time to come in. |
| The board reloads | It takes the round from the state and counts the slots again. Same question, phase and numbers. |
| The teacher wants to go on in the phase `ask` | Not possible: `next` and `end` do nothing until "Toon". The log and the scores rely on that. |
| A second click within 500 ms | Ignored. "Volgende" stands where "Toon" was, and a double click would skip the discussion. |
| A pupil taps in the first 400 ms of a question | Ignored: the tap was meant for the screen before. A field for typing has no wait. |
| A pupil answers | The first answer is final. The verdict waits for "Toon". |
| A pupil comes late | In `ask` the pupil answers. In `shown` the screen says "Deze vraag is al besproken." and gives the right form. |
| A pupil goes offline | "x van 24" no longer counts the pupil, unless the answer is there. |
| "Toon" without answers | Allowed. The board says "Niemand antwoordde." and explains the form. |
| An answer comes after "Toon" | It counts. After "Volgende" it no longer counts on the board, but it does for the pupil. |
| The last question is done | The main button becomes "Naar het einde". On the end screen, "Nog een vraag" goes on. |

- "Nog zo een" asks the same tense with another verb, or with another person when there is one verb. "Volgende" takes
  any tense, verb and person. Both avoid the last 40 items while something else is left.
- A write shows at once on the screen of the writer. When a write of the board fails, the board returns to the old phase
  and says so.

### An answer that is slow or fails

- The pupil sees that the answer is on its way. When it fails, the text stays and "Stuur opnieuw" sends it. The app does
  not send it again by itself.
- When the board has gone on, the next question says what became of the last answer: still on its way, not arrived, or
  "kwam misschien te laat voor het bord". *Misschien*, because the app cannot see the difference between an answer that
  came late and a confirmation that came late.

## The most common mistake

- Mistakes are counted per kind. The largest kind wins; then the one with the most equal answers; then the first in
  code-point order. All boards with the same answers show the same mistake.
- The most given answer of that kind is quoted: "Het vaakst: *nous allez* (4)", or "Bijvoorbeeld: *nous allez*" when
  each answer was given once.
- **A typed spelling mistake is counted and never quoted.** It can be any text, and the board is large. Every other kind
  is a form that the trainer knows, or the same letters with other accents.

## Groups

- The percentage is right answers divided by given answers, over the whole session. A pupil who does not answer does not
  pull the group down, and a small group does not lose by its size.
- A group with fewer than 3 answers shows "–": one answer would say what one pupil gave.
- While playing, the groups stand in the order of their number. At the end they stand by percentage, and equal
  percentages share a place.

## Evidence, the log and names

- **Written when the board shows the answer, not when the pupil sends it.** A reward would give the result away before
  the discussion.
- The pupil's own device writes the log, `evidence.answer` and the milestones, from its own slot. A pupil who missed the
  moment catches up at the next change, or after a reload. While an answer is on its way, nothing is written yet.
- `settle` returns a promise, and its calls wait for each other. A call during an open save cannot take the same
  answers.
- The marker `verbodrome:v3:together` = `{ id, n }` says up to which question this is done. It is in `sw.storage`,
  because that says when a save has arrived; `localStorage` does not. `storedSize` does not count it, but leaves room
  for it.
- The marker is saved first, so an answer is reported at most once. A tab that closes in between loses a report. That is
  better than counting an answer twice. For the same reason a report that fails is not sent again.
- `progress` and `evidence.complete` are not called: the class ends together, not the pupil.

| `names` | On every screen | Log, evidence, marker |
|---|---|---|
| `teacher` | no names; groups, when the class has them | written |
| `anonymous` | no names, no groups | nothing is written |

The manifest offers these two. `public` is left out because Schoolwijs would tell the class that everybody sees the
names, and the app never shows one. The code treats `public` as `teacher`. No name goes into the state, a slot or the
log.

## Limits

- Schoolwijs allows 32 KB per key of the state, and 8 KB per slot key, 40 slot keys and 32 KB per pupil. A key that was
  removed still counts, so the keys go round.
- A pupil's own end score is not shown after question 40: the first answers are overwritten.
- The manifest asks for groups of 3 to 6 pupils, and does not require groups. The board has room for 20 groups; above 6
  it shows only their number.
- The board fits in 1280 x 550 without scrolling, except an opened "Meer uitleg". A narrower window gets the same
  layout, smaller.
- The screen of a pupil works in Safari 15.4. The build target keeps the media queries in a form that it reads.
- Two tabs of one pupil can report an answer twice.

## Left out on purpose

- A clock, points for speed, and a ranking of pupils.
- A tip and a second try: the discussion takes their place.
- The picker, own verbs and Verkennen in a session.
- The cards on the board: the pupils have them, and the sentence stays large.
- A list of all given answers on the board.
