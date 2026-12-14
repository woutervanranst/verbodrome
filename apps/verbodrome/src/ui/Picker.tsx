import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { LANGS, languageDef } from '../config/languages';
import type { Lang } from '../config/languages';
import { LEVELS, levelDef, levelIncludes } from '../config/levels';
import type { Level } from '../config/levels';
import { ERAS, tensesOf } from '../config/tenses';
import { listedVerbs, ownVerbs, verbBy, verbsOf } from '../config/verbs';
import type { DutchCounterpart, OwnVerb as OwnVerbDef, VerbDef } from '../config/verbs';
import { loadLanguage } from '../trainer/engine';
import { exampleForm } from '../trainer/forms';
import { canPrompt, dutchPrompt } from '../trainer/prompt';
import { askable } from '../trainer/question';
import type { Selection } from '../trainer/question';
import { levelsOf, matchingLevel, selectionForLevel, selectionLevel, tensesForLevel, toggle, verbsForLevel } from '../trainer/selection';
import type { AnswerMode } from '../storage/store';
import { Flag } from './Flag';
import { OwnVerb } from './OwnVerb';

interface PickerProps {
  readonly initial: Selection;
  readonly initialMode: AnswerMode;
  /** Without it there is nothing to go back to, so no close button. */
  readonly onCancel?: (() => void) | undefined;
  /** What a language starts from when the learner switches to it here. */
  readonly selectionOf: (language: Lang) => Selection;
  /** XP per language, shown with its flag. */
  readonly progressOf: (language: Lang) => { readonly xp: number };
  /** The verbs the learner added, per language. */
  readonly own: Readonly<Partial<Record<Lang, readonly OwnVerbDef[]>>>;
  readonly onOwnChange: (language: Lang, verbs: readonly OwnVerbDef[]) => void;
  /** The start button. A teacher who assigns on Schoolwijs has none. */
  readonly onConfirm?: (selection: Selection, mode: AnswerMode) => void;
  /** Every change, and whether it can be practised. */
  readonly onChange?: (selection: Selection, mode: AnswerMode, playable: boolean) => void;
  readonly title?: string;
  /** On Schoolwijs a language and a graad are enough: the tenses and the verbs are folded. */
  readonly compact?: boolean;
  /** Hide the language switcher when a Schoolwijs variant already fixes the language. */
  readonly lockedLanguage?: boolean;
  /** Restrict levels, tenses and verbs to what the active Schoolwijs variant teaches. */
  readonly allowedLevels?: readonly Level[] | undefined;
  /** Optional app version shown subtly in the header corner inside Schoolwijs. */
  readonly version?: string | null | undefined;
}

const MODES: readonly { readonly id: AnswerMode; readonly label: string }[] = [
  { id: 'cards', label: 'Multiple choice' },
  { id: 'typing', label: 'Typen' },
];

/** Two-way switch whose thumb slides to the chosen way of answering. */
function ModeSwitch({ mode, onChange }: { mode: AnswerMode; onChange: (mode: AnswerMode) => void }) {
  return (
    <div className={`mode${mode === 'typing' ? ' is-typing' : ''}`} role="group" aria-labelledby="picker-answers">
      <span className="mode__thumb" aria-hidden="true" />
      {MODES.map(option => (
        <button key={option.id} type="button" className={`mode__opt${mode === option.id ? ' is-on' : ''}`}
          aria-pressed={mode === option.id} onClick={() => onChange(option.id)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

const gloss = (nl: DutchCounterpart): string =>
  [nl.complement, nl.reflexive ? 'zich' : '', nl.infinitive, nl.tail].filter(Boolean).join(' ');

/** Every tense illustrated with the language's example verb: the form and its Dutch meaning. */
function tenseExamples(language: Lang): Map<string, { text: string; nl: string | null }> {
  const lemma = languageDef(language).exampleVerb;
  const verb = verbBy(language, lemma);
  const examples = new Map<string, { text: string; nl: string | null }>();
  for (const tense of tensesOf(language)) {
    const form = exampleForm(language, lemma, tense.id);
    if (form) examples.set(tense.id, { text: form.text, nl: verb ? dutchPrompt(verb, tense, form.slot) : null });
  }
  return examples;
}

function LevelChips({ language, levels, label, active, onPick }: { language: Lang; levels?: readonly Level[] | undefined; label: string; active: Level | null; onPick: (level: Level) => void }) {
  const shown = levels ?? levelsOf(language);
  return (
    <div className="levels" role="group" aria-label={label}>
      {shown.map(id => {
        const level = levelDef(id);
        return (
          <button key={id} type="button" className={`chip${active === id ? ' is-active' : ''}`}
            aria-pressed={active === id} title={level.detail} onClick={() => onPick(id)}>
            {level.name}
          </button>
        );
      })}
    </div>
  );
}

type Draft = Pick<Selection, 'verbs' | 'tenses'>;

/**
 * Pick what to practise: the language, how to answer, tenses on a time axis and verbs per school
 * level, both with quick-picks. A verb that is not in the list can be added from the search.
 */
export function Picker({ initial, initialMode, selectionOf, progressOf, own, onOwnChange, onConfirm, onCancel, onChange, title = 'Wat wil je oefenen?', compact = false, lockedLanguage = false, allowedLevels, version }: PickerProps) {
  const [mode, setMode] = useState<AnswerMode>(initialMode);
  const [language, setLanguage] = useState<Lang>(initial.language);
  // What was chosen per language while the picker is open, so looking at another language loses nothing.
  const [drafts, setDrafts] = useState<Partial<Record<Lang, Draft>>>({ [initial.language]: initial });
  const [search, setSearch] = useState('');
  // The language being fetched after a tap on its flag, and the one that could not be.
  const [loading, setLoading] = useState<Lang | null>(null);
  const [failed, setFailed] = useState<Lang | null>(null);
  const { tenses, verbs } = drafts[language] ?? selectionOf(language);
  const setTenses = (next: readonly string[]) => setDrafts({ ...drafts, [language]: { verbs, tenses: next } });
  const setVerbs = (next: readonly string[]) => setDrafts({ ...drafts, [language]: { tenses, verbs: next } });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCancel?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const availableLevels = allowedLevels ?? levelsOf(language);
  const allowExtra = !allowedLevels || allowedLevels.includes('extra');
  const maxSchool = allowedLevels ? allowedLevels.filter(level => level !== 'extra').at(-1) : undefined;
  const withinScope = (level: Level): boolean => allowExtra || (maxSchool !== undefined && levelIncludes(maxSchool, level));

  const all = tensesOf(language).filter(tense => withinScope(tense.level));
  const examples = useMemo(() => tenseExamples(language), [language]);
  const eras = ERAS.filter(era => all.some(tense => tense.era === era.id));
  const levelOrder = LEVELS.map(level => level.id);
  const mine = own[language] ?? [];
  const listed = listedVerbs(language).filter(verb => withinScope(verb.level));
  const listedIds = new Set(listed.map(verb => verb.lemma));
  const visibleVerbs = [...ownVerbs(language), ...listed];
  const tenseLevel = matchingLevel(language, tenses, tensesForLevel);
  const verbLevel = matchingLevel(language, verbs.filter(lemma => listedIds.has(lemma)), verbsForLevel);

  const needle = search.trim().toLowerCase();
  const matches = (verb: VerbDef): boolean =>
    !needle || verb.lemma.toLowerCase().includes(needle) || gloss(verb.nl).toLowerCase().includes(needle);
  const anyMatch = visibleVerbs.some(matches);

  // The selection must yield at least one question before the learner can leave.
  const playable = useMemo(() => {
    const set = new Set(tenses);
    return verbsOf(language).some(verb => verbs.includes(verb.lemma) && askable(verb, set).length > 0);
    // `mine` is part of it: an own verb that was just added can be asked.
  }, [language, tenses, verbs, mine]);
  const problem = !verbs.length ? 'Kies minstens één werkwoord.'
    : !tenses.length ? 'Kies minstens één tijd.'
    : !playable ? 'Deze werkwoorden hebben geen vormen in de gekozen tijden.' : null;

  const ready = problem === null;
  useEffect(() => onChange?.({ language, verbs, tenses }, mode, ready), [onChange, language, verbs, tenses, mode, ready]);

  /** Another language: its tenses and verbs can only be shown once its pack is here. */
  const switchTo = (id: Lang) => {
    setFailed(null);
    setLoading(id);
    loadLanguage(id)
      .then(() => { setLanguage(id); setSearch(''); })
      .catch(() => setFailed(id))
      .finally(() => setLoading(null));
  };

  const setMany = (lemmas: readonly string[], on: boolean) =>
    setVerbs(on ? [...new Set([...verbs, ...lemmas])] : verbs.filter(lemma => !lemmas.includes(lemma)));

  const addOwn = (verb: OwnVerbDef) => {
    onOwnChange(language, [...mine, verb]);
    setVerbs([...verbs, verb.lemma]);
    setSearch('');
  };
  const removeOwn = (lemma: string) => {
    onOwnChange(language, mine.filter(verb => verb.lemma !== lemma));
    setVerbs(verbs.filter(item => item !== lemma));
  };

  const group = (key: string, title: string, members: readonly VerbDef[], removable: boolean) => {
    const shown = members.filter(matches);
    if (!shown.length) return null;
    const allOn = shown.every(verb => verbs.includes(verb.lemma));
    return (
      <div className="verbs__group" key={key}>
        <div className="verbs__group-head">
          <h4>{title}</h4>
          <span>{shown.length}</span>
          <button type="button" className="btn btn--tiny" onClick={() => setMany(shown.map(verb => verb.lemma), !allOn)}>
            {allOn ? 'geen' : 'alle'}
          </button>
        </div>
        <div className="verbs">
          {shown.map(verb => {
            const on = verbs.includes(verb.lemma);
            const button = (
              <button key={verb.lemma} type="button" className={`verb${on ? ' is-on' : ''}`} aria-pressed={on}
                onClick={() => setVerbs(toggle(verbs, verb.lemma))}>
                <span className="verb__lemma" lang={language}>{verb.lemma}</span>
                <span className="verb__nl">{gloss(verb.nl)}</span>
              </button>
            );
            return removable ? (
              <div className="own" key={verb.lemma}>
                {button}
                <button type="button" className="own__x" onClick={() => removeOwn(verb.lemma)} aria-label={`${verb.lemma} verwijderen`}>×</button>
              </div>
            ) : button;
          })}
        </div>
      </div>
    );
  };

  const tiles = (
    <div className="tiles" role="group" aria-label="Taal">
      {LANGS.map(id => {
        const xp = progressOf(id).xp;
        return (
          <button key={id} type="button" className={`tile${id === language ? ' is-current' : ''}`} aria-pressed={id === language}
            disabled={loading !== null} onClick={() => switchTo(id)}>
            <Flag language={id} width={48} />
            <span className="tile__text">
              <span className="tile__name">{languageDef(id).name}</span>
              <span className="tile__stat">{id === loading ? 'laden…' : id === failed ? 'laden mislukt, probeer opnieuw' : compact ? '' : xp ? `${xp} XP` : 'nieuw'}</span>
            </span>
          </button>
        );
      })}
    </div>
  );

  const timeline = (
    <div className="timeline" style={{ '--eras': eras.length } as CSSProperties}>
      {eras.map(era => {
        // Within an era the tenses taught first come first.
        const members = all.filter(tense => tense.era === era.id)
          .map((tense, at) => ({ tense, at }))
          .sort((a, b) => levelOrder.indexOf(a.tense.level) - levelOrder.indexOf(b.tense.level) || a.at - b.at)
          .map(item => item.tense);
        return (
          <section className={`era${era.id === 'nu' ? ' is-now' : ''}`} key={era.id} aria-label={era.label}>
            <h4 className="era__head"><span className="era__dot" aria-hidden="true" />{era.label}</h4>
            <ul className="era__box">
              {members.map(tense => {
                const on = tenses.includes(tense.id);
                const example = examples.get(tense.id);
                const askable = canPrompt(tense);
                return (
                  <li key={tense.id}>
                    <button type="button" className={`tense${on ? ' is-on' : ''}`} aria-pressed={on} disabled={!askable}
                      title={levelDef(tense.level).name}
                      onClick={() => setTenses(toggle(tenses, tense.id))}>
                      <span className="tense__check" aria-hidden="true" />
                      <span className="tense__text">
                        <span className="tense__name" lang={language}>{tense.label}</span>
                        {example && <span className="tense__example" lang={language}>{example.text}</span>}
                        <span className="tense__nl">{askable ? example?.nl : 'geen Nederlandse zin: wordt niet gevraagd'}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );

  const verbList = (levels: boolean) => (
    <>
      <div className="verbs__tools">
        {levels && <LevelChips language={language} label="Werkwoorden per graad" active={verbLevel}
          onPick={id => setVerbs([...verbsForLevel(language, id), ...verbs.filter(lemma => !listedIds.has(lemma))])} />}
        <input className="field verbs__search" type="search" value={search} placeholder="Zoek een werkwoord…"
          aria-label="Zoek een werkwoord" onChange={event => setSearch(event.target.value)} />
      </div>

      {needle && !anyMatch && <OwnVerb key={`${language}|${needle}`} language={language} query={search} onAdd={addOwn} />}
      {group('own', 'Eigen werkwoorden', ownVerbs(language), true)}
      {LEVELS.map(level => group(level.id, level.name, listed.filter(verb => verb.level === level.id), false))}
    </>
  );

  const short = (
    <>
      {!lockedLanguage && <section className="picker__section">{tiles}</section>}
      <section className="picker__section" aria-labelledby="picker-level">
        <h3 id="picker-level">{availableLevels.length > 1 ? 'Tot en met welke graad?' : levelDef(availableLevels[0]!).name}</h3>
        {availableLevels.length > 1 && (
          <LevelChips language={language} levels={availableLevels} label="Graad" active={selectionLevel({ language, tenses, verbs })}
            onPick={id => setDrafts({ ...drafts, [language]: selectionForLevel(language, id) })} />
        )}
        <p className="picker__now" lang={language}>{all.filter(tense => tenses.includes(tense.id)).map(tense => tense.label).join(', ')}</p>
        <details><summary>Kies de tijden apart ({tenses.length} gekozen)</summary>{timeline}</details>
        <details><summary>Kies de werkwoorden apart ({verbs.length} gekozen)</summary>{verbList(false)}</details>
      </section>
      <section className="picker__section" aria-labelledby="picker-answers">
        <h3 id="picker-answers">Antwoorden</h3>
        <ModeSwitch mode={mode} onChange={setMode} />
      </section>
    </>
  );

  return (
    <div className="picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
      <div className="picker__panel">
        <header className="picker__head">
          <div>
            <h2 id="picker-title" className="picker__title">{title}</h2>
          </div>
          {version && <span className="picker__version">{version.startsWith('v') ? version : `v${version}`}</span>}
          {onCancel && <button type="button" className="picker__close" onClick={onCancel} aria-label="Sluiten zonder wijzigen">×</button>}
        </header>

        {compact ? <div className="picker__body">{short}</div> : <div className="picker__body">
          <section className="picker__section" aria-labelledby="picker-language">
            <div className="picker__section-head">
              <h3 id="picker-language">Taal</h3>
              <p>Elke taal heeft haar eigen tijden, werkwoorden en score.</p>
            </div>
            {tiles}
          </section>

          <section className="picker__section" aria-labelledby="picker-answers">
            <div className="picker__section-head">
              <h3 id="picker-answers">Antwoorden</h3>
              <p>Kies hoe je je antwoorden wil geven: multiple choice of zelf typen.</p>
            </div>
            <ModeSwitch mode={mode} onChange={setMode} />
          </section>

          <section className="picker__section" aria-labelledby="picker-tenses">
            <div className="picker__section-head">
              <h3 id="picker-tenses">Tijden</h3>
              <p>Kies een graad om alles tot en met die graad te nemen, of zet tijden apart aan en uit op de tijdlijn.</p>
            </div>
            <LevelChips language={language} label="Tijden per graad" active={tenseLevel} onPick={id => setTenses(tensesForLevel(language, id))} />
            {timeline}
          </section>

          <section className="picker__section" aria-labelledby="picker-verbs">
            <div className="picker__section-head">
              <h3 id="picker-verbs">Werkwoorden</h3>
              <p>Neem de werkwoorden van een graad of stel zelf een lijst samen. Staat je werkwoord er niet bij? Zoek het en voeg het toe.</p>
            </div>
            {verbList(true)}
          </section>
        </div>}

        {/* A teacher who assigns reads the choice in Schoolwijs, next to the picker. */}
        {(onConfirm || problem) && (
          <footer className="picker__foot">
            <p className="picker__count" aria-live="polite">
              {problem ?? <><strong>{verbs.length}</strong> {verbs.length === 1 ? 'werkwoord' : 'werkwoorden'} · <strong>{tenses.length}</strong> {tenses.length === 1 ? 'tijd' : 'tijden'}</>}
            </p>
            {onConfirm && (
              <button type="button" className="btn btn--go btn--big" disabled={problem !== null}
                onClick={() => onConfirm({ language, verbs, tenses }, mode)}>
                Start
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
