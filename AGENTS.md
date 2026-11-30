# Notes for coding agents

## Layout

- `packages/conjugation-engine`: the rule-first conjugation engine (fr, nl, en, de, es, it, la). Start with
  `docs/architecture.md` and `docs/pack-authoring.md` in that package.
- `apps/verbodrome`: the trainer app, in six languages. Its README says where a verb, a language's levels or a
  background picture is added.
- Gates, from the repository root: `npm run typecheck`, `npm test -w conjugation-engine`, `npm test -w verbodrome`,
  `npm run build`.

## Commits

One feature or one fix per commit. A commit that needs "and" to describe what it does is two commits: split it, also when
the pieces were written together. Every commit leaves the gates green.

The subject line is in Arlo's git notation, `<risk> <intention> <description>`
([source](https://github.com/lexler/conversation-router-kata/blob/main/docs/commit-notation.md)):

| code | intention |
|---|---|
| `F` | feature |
| `B` | bugfix |
| `r` | refactoring |
| `t` | test-only |
| `e` | development environment |
| `d` | documentation |

| code | risk |
|---|---|
| `.` | We are completely certain that it can't break production |
| `-` | The whole system is verified with comprehensive (unit) testing, before and after this change |
| `!` | This behavior change is verified with automated tests |
| `@` | No verification |

`***` marks a probably-broken checkpoint. An `e` change is always `.`.

```
. d Update TODO
. t Add test for such-and-such
- r extract function
! F add custom date format scrubbers
```

Choose the risk by what was actually verified: a change to the interface that no automated test exercises is `@`, however
carefully it was clicked through.

## Reference data and the companion repository

`packages/conjugation-engine/tests/corpus/data/<lang>.json` is generated. Never edit it by hand: each file carries the
hash of its own bytes and the loader refuses a file that does not match.

The files are produced by a private companion repository,
[`woutervanranst/verbodrome-validation-corpus`](https://github.com/woutervanranst/verbodrome-validation-corpus). It holds
the parsers, the correction ledgers, the export and the design notes that the `GD §` / `design §` tags in the source
refer to. Its own `AGENTS.md` and `README.md` describe it.

**Without access to it**, follow "When a reference cell fails" in `packages/conjugation-engine/docs/pack-authoring.md`.

**With access to it** (usually checked out next to this repository, as `../verbodrome-validation-corpus`), read and
reason over both, and change both in one go. Nothing links the two repositories in code: the contract is
`tests/corpus/schema.json`, `tests/corpus/vocabulary.json` and the data files. Keeping the two consistent is your job.

1. Make the change: the engine here, or the parsers and ledgers there, or both.
2. If the engine's vocabulary changed (moods, tenses, subject slots, option names), regenerate it here with
   `npx vitest run tests/corpus/vocabulary.test.ts -u` (in `packages/conjugation-engine`), read the diff, then in the
   companion run `npm run vocabulary:sync -- --from <this checkout>`.
3. In the companion, `npm run check -- --engine <this checkout>` lists every cell the engine and the data disagree on,
   with the evidence for each. Decide cell by cell against the grammar authority the pack cites: an engine defect is
   fixed here; a data defect is fixed in the companion's ledger, with its authority.
4. In the companion, `npm run export -- --to <this checkout>` rewrites the data files, and `npm run export:pin` records
   their hashes.
5. Verify: the gates here; in the companion `npm test`, `npm run export -- --to <this checkout> --check` (must report no
   difference) and `npm run audit-public -- --checkout <this checkout>` (must report nothing).
6. Commit in both repositories as a pair. The companion's commit names the commit of this repository it matches.

Rules for this repository, which is public:

- Never copy parsers, ledgers, source pages or design notes from the companion into this repository.
