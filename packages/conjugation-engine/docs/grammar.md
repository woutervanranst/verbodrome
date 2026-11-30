# Grammar, defaults, and reference data

Every language runs on the staged core ([architecture.md](architecture.md)): forms are derived by recorded rules from a
lexicon, endings and spelling rules, compound tenses are recipes over auxiliaries, and every rule cites its source.
Each language has a grammar page with its rule inventory and sources, its defaults and assumptions for verbs it does
not know, its lexicon and how it was checked, its reference data and its limits:

- French: [grammar/fr.md](grammar/fr.md)
- Dutch: [grammar/nl.md](grammar/nl.md)
- English: [grammar/en.md](grammar/en.md)
- German: [grammar/de.md](grammar/de.md)
- Spanish: [grammar/es.md](grammar/es.md)
- Italian: [grammar/it.md](grammar/it.md)
- Latin: [grammar/la.md](grammar/la.md)

To add coverage, prefer a productive rule or a verified lexicon entry over a per-verb table; to add a language, follow
[pack-authoring.md](pack-authoring.md).

## Shared scope

The engine generates conjugated phrases, including the non-finite and compound constructions each catalogue lists;
Latin also has the passive voice, and Spanish and Italian the negative imperative. Other negation, questions, arbitrary
complements, attributive participles, general sentence generation, dialect inventories, distractor generation, exercise
persistence and UI are outside this package.

Omitted filters mean all supported grammatical targets and accepted variants under the declared context, not all
possible meanings of an infinitive. The analysis of a result exposes the classification and every assumption; hints
supply the lexical or pronunciation facts that spelling cannot show.

## Reference data

The engine is checked against reference data in `tests/corpus/data/`, one file per language (format
`verbodrome-corpus/1`, described by `tests/corpus/schema.json`). A file holds tables, one per verb or verb variant;
each cell names a target and exactly one expectation: the forms the engine must give, `absent` (the target has no
form), or `unmodelled` (the engine does not model what the cell shows; it is counted, never compared). Each table also
names the engine queries that answer its cells. The data is maintained outside this repository and cannot be
regenerated from it: a new version arrives as new files and is reviewed like code. The Spanish, Italian and Latin files
also hold a Wiktionary dataset, with its licence and attribution ([Sources and licences](../README.md#sources-and-licences)).
When a change makes a reference cell fail, see [When a reference cell fails](pack-authoring.md#when-a-reference-cell-fails).

The `reference` datasets per language (`tests/docs.test.ts` checks this table against each file's `counts`):

| Language | Tables | Cells | Targets | Cells with forms | Absent cells | Unmodelled cells | Expected forms | Corrected cells |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `fr` | 222 | 26,196 | 24,777 | 23,759 | 2,437 | 0 | 23,791 | 460 |
| `nl` | 207 | 10,764 | 10,764 | 10,646 | 118 | 0 | 10,994 | 406 |
| `en` | 145 | 18,270 | 18,270 | 18,270 | 0 | 0 | 19,005 | 480 |
| `de` | 139 | 12,788 | 12,788 | 12,704 | 84 | 0 | 14,031 | 416 |
| `es` | 89 | 11,036 | 9,879 | 10,791 | 245 | 0 | 10,791 | 116 |
| `it` | 20 | 1,920 | 1,900 | 1,888 | 12 | 20 | 1,917 | 67 |
| `la` | 18 | 3,330 | 3,330 | 2,226 | 1,086 | 18 | 2,234 | 254 |

Targets are distinct grammatical identities within each table, not the public catalogue count. Expected forms count
the accepted alternatives of the cells with forms. Corrected cells are cells whose expectation was corrected against a
cited grammar or dictionary before the data was published here; `tests/corpus/accounting.test.ts` pins these counts
for every language and dataset. Every cell is accounted for: with forms, absent or unmodelled, with no skips or
thresholds. The reference tables are not exhaustive inventories of modern variants, so goldens and invented-verb tests
check complete accepted sets separately. Italian and Latin also have authority cells, and Spanish, Italian and Latin a
Wiktionary dataset of 63 tables each (4,233, 3,361 and 6,678 cells) ([architecture.md](architecture.md#reference-data)).

### How a cell is compared

`tests/corpus/compare.ts` holds the comparison and `tests/corpus/reference.test.ts` runs it over every table. Each
named query of a table is run once; a cell takes the forms of its own query whose target is the cell's (mood, tense,
person, number, voice and subject slot; agreement compared by gender, number and case), narrowed further where the cell
says so (a named pattern or condition, a subject pronoun, region labels). A cell with forms needs every expected form
among them, an absent cell needs none, and where the dataset asks for it the engine must also declare the absent
target unavailable. A language with the extra-forms guard also fails any generated form beyond the expected ones that
has no variant tag (a pattern, a region, a usage other than standard, or an orthography other than `both`), unless its
settings excuse it (German: a form labelled with a condition, and 30 reviewed forms its tests pin); only forms in the
same resolved target (gender, agreement, voice and subject included) as a form that is expected are looked at, so the
other gender of a compound form is not an extra. French and Dutch do not opt in. Latin is compared exactly; a failing
Latin cell also reports whether it fails without vowel length.

Ordinary tests and CI use the checked-in reference data and never fetch anything.
