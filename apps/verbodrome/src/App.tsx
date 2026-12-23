import { useCallback, useEffect, useRef, useState } from 'react';
import { sanitizeForVariant } from '../schoolwijs/assignment';
import { applyPreferences } from '../schoolwijs/host';
import type { ExploreTarget, Host } from '../schoolwijs/host';
import { skillKey } from '../schoolwijs/keys';
import { variantAllowedVerbs, variantSchoolTenses } from '../schoolwijs/variants';
import { APP } from './config/app';
import { pickBackground } from './config/backgrounds';
import type { Background } from './config/backgrounds';
import { languageDef } from './config/languages';
import type { Lang } from './config/languages';
import { levelDef } from './config/levels';
import { setOwnVerbs } from './config/verbs';
import type { OwnVerb } from './config/verbs';
import { EMPTY_HISTORY, nextQuestion, recall, record } from './trainer/coach';
import type { Asked, History, Recall } from './trainer/coach';
import { tipFor } from './trainer/notes';
import type { Option, Selection } from './trainer/question';
import type { Marked } from './trainer/rich';
import { applyAnswer } from './trainer/score';
import type { Stats } from './trainer/score';
import { defaultLevel, sanitize, selectionForLevel, selectionLevel, verbsForLevel } from './trainer/selection';
import { classify } from './trainer/typed';
import { createStore } from './storage/store';
import type { AnswerMode, Settings, Theme } from './storage/store';
import { Board } from './ui/Board';
import { Cards } from './ui/Cards';
import { Feedback } from './ui/Feedback';
import { Header } from './ui/Header';
import { Picker } from './ui/Picker';
import { Prompt } from './ui/Prompt';
import { Report } from './ui/Report';
import { Rich } from './ui/Rich';
import { Scene } from './ui/Scene';
import { SceneInfo } from './ui/SceneInfo';
import { applyTheme } from './ui/theme';
import { Together } from './ui/Together';
import { TypeIn } from './ui/TypeIn';

const CHEERS = ['Juist!', 'Knap!', 'Mooi zo!', 'Helemaal goed!', 'Sterk!', 'Raak!'];
const cheer = (): string => CHEERS[Math.floor(Math.random() * CHEERS.length)]!;

const store = createStore();

/** "1e graad secundair" when the selection is exactly a quick-pick, else "Eigen keuze". */
function routeName(selection: Selection): string {
  const level = selectionLevel(selection);
  return level === null ? 'Eigen keuze' : level === 'extra' ? 'Alles' : levelDef(level).name;
}

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** What a language starts from: what the learner chose there before, else its default level. */
const selectionOf = (settings: Settings, language: Lang, host: Host | null): Selection =>
  host
    ? sanitizeForVariant(host.variant, settings.selections[language]) ?? selectionForLevel(language, host.initialLevel)
    : sanitize(language, settings.selections[language]) ?? selectionForLevel(language, defaultLevel(language));

/** Builds a selection matching a Schoolwijs Verkennen target: one tense with the verbs of the level, or the whole level. */
function exploreSelection(host: Host, target: ExploreTarget, fallback: Selection): Selection {
  const { variant, language } = host;
  if (target.skill) {
    const tense = variantSchoolTenses(variant).find(item => skillKey(language, item.id) === target.skill);
    if (tense) {
      const level = target.level ?? (tense.level === 'extra' ? variant.defaultLevel : tense.level);
      const byLevel: Selection = { language, tenses: [tense.id], verbs: verbsForLevel(language, level) };
      return nextQuestion(EMPTY_HISTORY, byLevel, null, Math.random, APP.optionCount)
        ? byLevel
        : { language, tenses: [tense.id], verbs: variantAllowedVerbs(variant).map(verb => verb.lemma) };
    }
  }
  return target.level ? selectionForLevel(language, target.level) : fallback;
}

/** `host` is the Schoolwijs player around the app; null on the website. */
export function App({ host }: { readonly host: Host | null }) {
  useEffect(() => host?.onPreferences(applyPreferences), [host]);
  if (!host?.live) return <Alone host={host} />;
  return host.live.role === 'host' ? <Board host={host} live={host.live} /> : <Together host={host} live={host.live} />;
}

/** The trainer for one learner. */
function Alone({ host }: { readonly host: Host | null }) {
  const [settings, setSettings] = useState<Settings>(() => {
    const stored = store.loadSettings();
    // Free practice on Schoolwijs starts with the active variant's language.
    return host && !host.assignment() ? { ...stored, language: host.language } : stored;
  });
  // What a teacher assigned goes before the learner's own choices, and never replaces them.
  const [assignment] = useState(() => host?.assignment() ?? null);
  const [exploreMode, setExploreMode] = useState<AnswerMode | null>(null);
  const language = assignment?.selection.language ?? settings.language;
  const mode = exploreMode ?? assignment?.mode ?? settings.mode;
  const { theme } = settings;
  const [selection, setSelection] = useState<Selection>(() => assignment?.selection ?? selectionOf(settings, language, host));
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const [history, setHistory] = useState<History>(() => store.loadHistory(language));
  // The auto-advance timer outlives a render, so it reads the latest history from a ref.
  const historyRef = useRef(history);
  const [asked, setAsked] = useState<Asked | null>(() => nextQuestion(history, selection, null, Math.random, APP.optionCount));
  const [round, setRound] = useState(0);
  /** The answer given to the current question: a card, or a typed answer checked into the same shape. */
  const [answer, setAnswer] = useState<Option | null>(null);
  const [note, setNote] = useState<Recall | null>(null);
  /** A first wrong answer to a new question: the learner reads the tip and tries the same question again. */
  const [tip, setTip] = useState<{ readonly picked: Option; readonly text: Marked } | null>(null);
  const [stats, setStats] = useState<Stats>(() => ({ streak: 0, ...store.loadProgress(language) }));
  const [gain, setGain] = useState<{ amount: number; key: number } | null>(null);
  const [verdict, setVerdict] = useState(cheer);
  const [tableOpen, setTableOpen] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(!assignment && (host !== null || !settings.welcomed));
  /** The round on Schoolwijs is over: its result is on the screen. */
  const [finished, setFinished] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const question = asked?.question ?? null;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Schoolwijs is light, and so is the app there.
  useEffect(() => { if (!host) applyTheme(theme); }, [host, theme]);

  // One picture per language per launch, picked at random, and not the one shown last time.
  const pictures = useRef<Partial<Record<Lang, Background | null>>>({});
  if (pictures.current[language] === undefined) pictures.current[language] = pickBackground(host?.variant.backgrounds ?? language, settings.lastBackground[language] ?? null);
  const background = pictures.current[language] ?? null;
  useEffect(() => {
    if (!background) return;
    setSettings(current => {
      if (current.lastBackground[language] === background.id) return current;
      const updated = { ...current, lastBackground: { ...current.lastBackground, [language]: background.id } };
      store.saveSettings(updated);
      return updated;
    });
  }, [language, background]);

  const save = useCallback((next: Settings) => { setSettings(next); store.saveSettings(next); }, []);

  const stopAdvance = useCallback(() => {
    clearTimeout(timer.current);
    setAdvancing(false);
  }, []);

  useEffect(() => host?.offerExplore(selection), [host, selection]);

  useEffect(() => {
    if (!host) return;
    return host.onExplore(target => {
      stopAdvance();
      const nextSelection = exploreSelection(host, target, selectionRef.current);
      if (nextSelection !== selectionRef.current) {
        selectionRef.current = nextSelection;
        setSelection(nextSelection);
      }
      setTip(null);
      if (target.state === 'picker') {
        setFinished(false);
        setAnswer(null);
        setTableOpen(false);
        setPickerOpen(true);
        return;
      }
      if (target.state === 'done') {
        setPickerOpen(false);
        setAnswer(null);
        setTableOpen(false);
        setFinished(true);
        return;
      }
      if (target.state === 'cards' || target.state === 'typing') setExploreMode(target.state);
      const nextAsked = nextQuestion(historyRef.current, nextSelection, null, Math.random, APP.optionCount);
      setAsked(nextAsked);
      setRound(value => value + 1);
      setFinished(false);
      setPickerOpen(false);
      setTableOpen(false);
      const wrong = nextAsked?.question.options.find(option => !option.correct) ?? null;
      setNote(null);
      setAnswer(target.state === 'wrong' ? wrong : null);
      if (target.state === 'tip' && nextAsked && wrong) setTip({ picked: wrong, text: tipFor(nextAsked.question, wrong) });
    });
  }, [host, stopAdvance]);

  const next = useCallback(() => {
    stopAdvance();
    if (host?.isOver()) {
      setFinished(true);
      setAnswer(null);
      void host.finish();
      return;
    }
    setAsked(previous => nextQuestion(historyRef.current, selection, previous?.question ?? null, Math.random, APP.optionCount));
    setRound(value => value + 1);
    setAnswer(null);
    setTip(null);
    setTableOpen(false);
  }, [host, selection, stopAdvance]);

  const answerWith = useCallback((option: Option, typed: boolean) => {
    if (!asked || answer !== null) return;
    if (tip) {
      // The second try. The first try is already in the log, the score and the progress.
      host?.answered(asked, option, 1);
      setTip(null);
      setAnswer(option);
      setVerdict(cheer());
      return;
    }
    const updated = record(historyRef.current, asked, option, Math.random, Date.now(), typed);
    historyRef.current = updated;
    setHistory(updated);
    store.saveHistory(language, updated);
    host?.answered(asked, option);
    setNote(recall(language, asked.review, option));
    const result = applyAnswer(stats, option.correct, typed ? APP.typedXpFactor : 1);
    setStats({ streak: result.streak, best: result.best, xp: result.xp });
    store.saveProgress(language, result);
    setGain(result.gain ? { amount: result.gain, key: Date.now() } : null);
    // A new question gets a tip and a second try first. A repeat gets the explanation at once.
    if (!option.correct && !asked.review) {
      setTip({ picked: option, text: tipFor(asked.question, option) });
      return;
    }
    setAnswer(option);
    setVerdict(cheer());
    // A repeat is never rushed, and on the interactive whiteboard (`classroom`) the teacher always controls the pace.
    if (option.correct && APP.autoAdvance && (host?.autoAdvance ?? true) && !asked.review) {
      setAdvancing(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(next, APP.autoAdvanceMs);
    }
  }, [asked, answer, tip, stats, next, language, host]);

  const pick = useCallback((index: number) => {
    const option = asked?.question.options[index];
    if (option && option !== tip?.picked) answerWith(option, false);
  }, [asked, tip, answerWith]);

  const submit = useCallback((text: string) => {
    if (asked) answerWith(classify(asked.question, text, selection.tenses), true);
  }, [asked, answerWith, selection]);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (pickerOpen || reportOpen || finished) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || !question) return;
      if (answer === null) {
        // While typing, digits are just typed and the form handles Enter itself.
        if (mode !== 'cards') return;
        const index = '1234567890'.indexOf(event.key);
        if (index >= 0 && index < question.options.length) pick(index);
      } else if (event.key === 'Enter' || event.key === ' ') {
        // Let a focused button handle its own activation.
        if (event.target instanceof HTMLButtonElement && event.target.classList.contains('btn--link')) return;
        event.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickerOpen, reportOpen, finished, question, answer, mode, pick, next]);

  /** The learner's own verbs of a language changed in the picker: they are kept at once, also if the picker is closed without starting. */
  const changeOwn = useCallback((lang: Lang, verbs: readonly OwnVerb[]) => {
    setOwnVerbs(lang, verbs);
    setSettings(current => {
      const updated = { ...current, own: { ...current.own, [lang]: verbs } };
      store.saveSettings(updated);
      return updated;
    });
  }, []);

  const confirmSelection = (chosen: Selection, chosenMode: AnswerMode) => {
    stopAdvance();
    setExploreMode(null);
    const switched = chosen.language !== language;
    // Results are kept per language: another language brings its own log and score.
    const log = switched ? store.loadHistory(chosen.language) : historyRef.current;
    if (switched) {
      historyRef.current = log;
      setHistory(log);
      setStats({ streak: 0, ...store.loadProgress(chosen.language) });
      setGain(null);
    }
    setSelection(chosen);
    save({ ...settings, language: chosen.language, welcomed: true, mode: chosenMode, selections: { ...settings.selections, [chosen.language]: chosen } });
    setAsked(nextQuestion(log, chosen, null, Math.random, APP.optionCount));
    setRound(value => value + 1);
    setAnswer(null);
    setTip(null);
    setTableOpen(false);
    setPickerOpen(false);
  };

  const openPicker = () => { stopAdvance(); setPickerOpen(true); };
  const openReport = () => { stopAdvance(); setReportOpen(true); };
  const closeReport = useCallback(() => setReportOpen(false), []);
  const setTheme = (chosen: Theme) => save({ ...settings, theme: chosen });
  const resetResults = () => {
    store.clearResults(language);
    historyRef.current = EMPTY_HISTORY;
    setHistory(EMPTY_HISTORY);
    setStats({ streak: 0, xp: 0, best: 0 });
    setGain(null);
  };
  const overlay = pickerOpen || reportOpen;
  const answered = answer !== null && question !== null;

  return (
    <div className={`app${answered ? ' is-answered' : ''}${host ? ' is-hosted' : ''}`}>
      <Scene background={background} />
      {/* Schoolwijs has the title, the progress, the XP and the results. */}
      {!host && <Header language={language} stats={stats} gain={gain} theme={theme} onTheme={setTheme}
        onOpenPicker={openPicker} onOpenReport={openReport}
        routeLabel={`${languageDef(language).name} · ${routeName(selection)}`}
        routeDetail={`${plural(selection.verbs.length, 'werkwoord', 'werkwoorden')} · ${plural(selection.tenses.length, 'tijd', 'tijden')}${mode === 'typing' ? ' · typen' : ''}`} />}

      <main className="stage" inert={overlay}>
        {finished && host ? (
          <div className="stage__empty"><p>{host.score().right} van de {host.score().total} juist</p></div>
        ) : question ? (
          <div className="stage__round" key={round}>
            <Prompt prompt={question.prompt} verb={question.showVerb ? question.verb.lemma : null}
              tense={question.showTense ? question.tense.label : null} language={language} compact={answered} />
            {tip && (
              <p className="tipbox" role="status">
                <strong>Nog niet.</strong> <Rich text={tip.text} lang={language} /> Probeer nog eens.
              </p>
            )}
            {/* On Schoolwijs everything fits on one screen: the feedback takes the place of the answers. */}
            {host && answered ? null : mode === 'typing'
              ? <TypeIn language={language} answer={answer} onSubmit={submit} />
              : <Cards language={language} options={question.options} picked={answer ? question.options.indexOf(answer) : null}
                tried={tip ? question.options.indexOf(tip.picked) : null} onPick={pick} />}
          </div>
        ) : (
          <div className="stage__empty">
            <p>Met deze keuze valt er niets te vervoegen.</p>
            {!assignment && <button type="button" className="btn btn--go" onClick={openPicker}>Kies iets anders</button>}
          </div>
        )}
      </main>

      {answered && !overlay && (
        <Feedback question={question} picked={answer} recall={note} cheer={verdict} tableOpen={tableOpen} advancing={advancing}
          hosted={host !== null} last={host?.isOver() ?? false}
          onToggleTable={() => { stopAdvance(); setTableOpen(open => !open); }} onNext={next} />
      )}

      {background && !overlay && <SceneInfo background={background} />}

      {host?.version && !overlay && (
        <span className="sw-version" aria-hidden="true">{host.version.startsWith('v') ? host.version : `v${host.version}`}</span>
      )}

      {reportOpen && (
        <Report history={history} selection={selection} stats={stats} onClose={closeReport} onReset={resetResults} />
      )}

      {pickerOpen && (
        <Picker initial={selection} initialMode={mode} compact={host !== null}
          lockedLanguage={host !== null} allowedLevels={host?.variant.levels} version={host?.version}
          selectionOf={lang => lang === language ? selection : selectionOf(settings, lang, host)}
          progressOf={lang => lang === language ? stats : store.loadProgress(lang)}
          own={settings.own} onOwnChange={changeOwn}
          onConfirm={confirmSelection} onCancel={settings.welcomed && !host ? () => setPickerOpen(false) : undefined} />
      )}
    </div>
  );
}
