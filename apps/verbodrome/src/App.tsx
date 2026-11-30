import { useCallback, useEffect, useRef, useState } from 'react';
import { APP } from './config/app';
import { pickBackground } from './config/backgrounds';
import type { Background } from './config/backgrounds';
import { languageDef } from './config/languages';
import type { Lang } from './config/languages';
import { levelDef } from './config/levels';
import { listedVerbs, setOwnVerbs } from './config/verbs';
import type { OwnVerb } from './config/verbs';
import { EMPTY_HISTORY, nextQuestion, recall, record } from './trainer/coach';
import type { Asked, History, Recall } from './trainer/coach';
import type { Option, Selection } from './trainer/question';
import { applyAnswer } from './trainer/score';
import type { Stats } from './trainer/score';
import { defaultLevel, matchingLevel, sanitize, selectionForLevel, tensesForLevel, verbsForLevel } from './trainer/selection';
import { classify } from './trainer/typed';
import { createStore } from './storage/store';
import type { AnswerMode, Settings, Theme } from './storage/store';
import { Cards } from './ui/Cards';
import { Feedback } from './ui/Feedback';
import { Header } from './ui/Header';
import { Picker } from './ui/Picker';
import { Prompt } from './ui/Prompt';
import { Report } from './ui/Report';
import { Scene } from './ui/Scene';
import { SceneInfo } from './ui/SceneInfo';
import { applyTheme } from './ui/theme';
import { TypeIn } from './ui/TypeIn';

const CHEERS = ['Juist!', 'Knap!', 'Mooi zo!', 'Helemaal goed!', 'Sterk!', 'Raak!'];
const cheer = (): string => CHEERS[Math.floor(Math.random() * CHEERS.length)]!;

const store = createStore();

/** "1e graad secundair" when the selection is exactly a quick-pick, else "Eigen keuze". A learner's own verbs on top of a level leave it that level. */
function routeName(selection: Selection): string {
  const { language } = selection;
  const listed = new Set(listedVerbs(language).map(verb => verb.lemma));
  const tenses = matchingLevel(language, selection.tenses, tensesForLevel);
  const verbs = matchingLevel(language, selection.verbs.filter(lemma => listed.has(lemma)), verbsForLevel);
  if (!tenses || tenses !== verbs) return 'Eigen keuze';
  return tenses === 'extra' ? 'Alles' : levelDef(tenses).name;
}

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** What a language starts from: what the learner chose there before, else its default level. */
const selectionOf = (settings: Settings, language: Lang): Selection =>
  sanitize(language, settings.selections[language]) ?? selectionForLevel(language, defaultLevel(language));

export function App() {
  const [settings, setSettings] = useState<Settings>(() => store.loadSettings());
  const { language, mode, theme } = settings;
  const [selection, setSelection] = useState<Selection>(() => selectionOf(settings, language));
  const [history, setHistory] = useState<History>(() => store.loadHistory(language));
  // The auto-advance timer outlives a render, so it reads the latest history from a ref.
  const historyRef = useRef(history);
  const [asked, setAsked] = useState<Asked | null>(() => nextQuestion(history, selection, null, Math.random, APP.optionCount));
  const [round, setRound] = useState(0);
  /** The answer given to the current question: a card, or a typed answer checked into the same shape. */
  const [answer, setAnswer] = useState<Option | null>(null);
  const [note, setNote] = useState<Recall | null>(null);
  const [stats, setStats] = useState<Stats>(() => ({ streak: 0, ...store.loadProgress(language) }));
  const [gain, setGain] = useState<{ amount: number; key: number } | null>(null);
  const [verdict, setVerdict] = useState(cheer);
  const [tableOpen, setTableOpen] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(!settings.welcomed);
  const [reportOpen, setReportOpen] = useState(false);
  const question = asked?.question ?? null;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => applyTheme(theme), [theme]);

  // One picture per language per launch, picked at random, and not the one shown last time.
  const pictures = useRef<Partial<Record<Lang, Background | null>>>({});
  if (pictures.current[language] === undefined) pictures.current[language] = pickBackground(language, settings.lastBackground[language] ?? null);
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

  const next = useCallback(() => {
    stopAdvance();
    setAsked(previous => nextQuestion(historyRef.current, selection, previous?.question ?? null, Math.random, APP.optionCount));
    setRound(value => value + 1);
    setAnswer(null);
    setTableOpen(false);
  }, [selection, stopAdvance]);

  const answerWith = useCallback((option: Option, typed: boolean) => {
    if (!asked || answer !== null) return;
    const updated = record(historyRef.current, asked, option, Math.random, Date.now(), typed);
    historyRef.current = updated;
    setHistory(updated);
    store.saveHistory(language, updated);
    setNote(recall(language, asked.review, option));
    const result = applyAnswer(stats, option.correct, typed ? APP.typedXpFactor : 1);
    setAnswer(option);
    setStats({ streak: result.streak, best: result.best, xp: result.xp });
    store.saveProgress(language, result);
    setVerdict(cheer());
    setGain(result.gain ? { amount: result.gain, key: Date.now() } : null);
    // A repeat is never rushed: the learner reads the comparison and moves on when ready.
    if (option.correct && APP.autoAdvance && !asked.review) {
      setAdvancing(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(next, APP.autoAdvanceMs);
    }
  }, [asked, answer, stats, next, language]);

  const pick = useCallback((index: number) => {
    const option = asked?.question.options[index];
    if (option) answerWith(option, false);
  }, [asked, answerWith]);

  const submit = useCallback((text: string) => {
    if (asked) answerWith(classify(asked.question, text, selection.tenses), true);
  }, [asked, answerWith, selection]);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (pickerOpen || reportOpen) return;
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
  }, [pickerOpen, reportOpen, question, answer, mode, pick, next]);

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
    <div className={`app${answered ? ' is-answered' : ''}`}>
      <Scene background={background} />
      <Header language={language} stats={stats} gain={gain} theme={theme} onTheme={setTheme}
        onOpenPicker={openPicker} onOpenReport={openReport}
        routeLabel={`${languageDef(language).name} · ${routeName(selection)}`}
        routeDetail={`${plural(selection.verbs.length, 'werkwoord', 'werkwoorden')} · ${plural(selection.tenses.length, 'tijd', 'tijden')}${mode === 'typing' ? ' · typen' : ''}`} />

      <main className="stage" inert={overlay}>
        {question ? (
          <div className="stage__round" key={round}>
            <Prompt prompt={question.prompt} verb={question.showVerb ? question.verb.lemma : null}
              tense={question.showTense ? question.tense.label : null} language={language} compact={answered} />
            {mode === 'typing'
              ? <TypeIn language={language} answer={answer} onSubmit={submit} />
              : <Cards language={language} options={question.options} picked={answer ? question.options.indexOf(answer) : null} onPick={pick} />}
          </div>
        ) : (
          <div className="stage__empty">
            <p>Met deze keuze valt er niets te vervoegen.</p>
            <button type="button" className="btn btn--go" onClick={openPicker}>Kies iets anders</button>
          </div>
        )}
      </main>

      {answered && !overlay && (
        <Feedback question={question} picked={answer} recall={note} cheer={verdict} tableOpen={tableOpen} advancing={advancing}
          onToggleTable={() => { stopAdvance(); setTableOpen(open => !open); }} onNext={next} />
      )}

      {background && !overlay && <SceneInfo background={background} />}

      {reportOpen && (
        <Report history={history} selection={selection} stats={stats} onClose={closeReport} onReset={resetResults} />
      )}

      {pickerOpen && (
        <Picker initial={selection} initialMode={mode} canCancel={settings.welcomed}
          selectionOf={lang => lang === language ? selection : selectionOf(settings, lang)}
          progressOf={lang => lang === language ? stats : store.loadProgress(lang)}
          own={settings.own} onOwnChange={changeOwn}
          onConfirm={confirmSelection} onCancel={() => setPickerOpen(false)} />
      )}
    </div>
  );
}
