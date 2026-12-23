import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { APP } from '../config/app';
import { diff, subjectLength } from '../trainer/diff';
import { formAt, PRO_DROP, verbForms, withoutSubject } from '../trainer/forms';
import type { Recall } from '../trainer/coach';
import { feedbackNotes, mistakeLine } from '../trainer/notes';
import type { FeedbackNotes } from '../trainer/notes';
import type { Option, Question } from '../trainer/question';
import { Forms, How } from './Explanation';
import { Rich } from './Rich';

interface FeedbackProps {
  readonly question: Question;
  readonly picked: Option;
  /** Set when this question was asked before: how this answer compares with the earlier one. */
  readonly recall: Recall | null;
  readonly cheer: string;
  readonly tableOpen: boolean;
  readonly advancing: boolean;
  /** Inside Schoolwijs everything fits on one screen, so the steps and the notes about the tense are folded. */
  readonly hosted: boolean;
  /** The last question of a round. */
  readonly last: boolean;
  readonly onToggleTable: () => void;
  readonly onNext: () => void;
}

function Marked({ parts, className }: { parts: [string, string, string]; className: string }) {
  return <>{parts[0]}{parts[1] && <mark className={className}>{parts[1]}</mark>}{parts[2]}</>;
}

const NO_NOTES: FeedbackNotes = { ambiguity: [], tense: [], answered: null, alike: null };

export function Feedback({ question, picked, recall, cheer, tableOpen, advancing, hosted, last, onToggleTable, onNext }: FeedbackProps) {
  const wrong = !picked.correct;
  const { language } = question.verb;
  // The kind of mistake, named exactly as in the results report, and whose form it is.
  const mistake = mistakeLine(picked);
  const target = useMemo(() => formAt(verbForms(question.verb), question.tense.id, question.slot), [question]);
  const bareCorrect = target ? withoutSubject(language, target.form) : null;
  const pickedHasSubject = useMemo(() => {
    if (!PRO_DROP.has(language)) return false;
    const low = picked.text.toLowerCase();
    return verbForms(question.verb).all.some(form => form.subject && low.startsWith(`${form.subject.toLowerCase()} `));
  }, [language, picked.text, question.verb]);
  // Only where a phrase starts with its subject can the highlight skip it.
  const hasSubject = (language === 'fr' || (PRO_DROP.has(language) && pickedHasSubject))
    && question.slot !== '-' && question.tense.mood !== 'imperative';
  const droppedSubjectPrefix = wrong && PRO_DROP.has(language) && !pickedHasSubject && bareCorrect
    && question.correct.endsWith(bareCorrect)
    ? question.correct.slice(0, question.correct.length - bareCorrect.length)
    : null;
  const correctParts: [string, string, string] = droppedSubjectPrefix && bareCorrect
    ? (([a, b, c]) => [droppedSubjectPrefix + a, b, c])(diff(bareCorrect, picked.text, 0))
    : diff(question.correct, wrong ? picked.text : null, subjectLength(question.correct, hasSubject));
  const pickedParts = droppedSubjectPrefix && bareCorrect
    ? diff(picked.text, bareCorrect, 0)
    : diff(picked.text, question.correct, subjectLength(picked.text, hasSubject));
  // Why the tense was named with the question, what the engine notes about the asked tense, and about the tense answered instead.
  const notes = useMemo(() => wrong ? feedbackNotes(question, picked) : NO_NOTES, [question, picked, wrong]);

  return (
    <section className={`sheet${wrong ? ' is-wrong' : ' is-right'}`} aria-live="polite">
      <div className="sheet__paper">
        <div className={`sheet__bar${advancing ? ' is-running' : ''}`}
          style={{ '--ms': `${APP.autoAdvanceMs}ms` } as CSSProperties} />
        <div className="sheet__head">
          <p className="sheet__verdict">{wrong ? 'Nog niet' : cheer}</p>
          <button type="button" className="btn btn--go" onClick={onNext}>{last ? 'Bekijk je resultaat' : 'Volgende'}</button>
        </div>

        {recall && (
          <p className={`sheet__recall is-${recall.tone}`}>
            <span className="sheet__badge">Herhaling</span><span><Rich text={recall.text} lang={language} /></span>
          </p>
        )}

        <div className="compare">
          {wrong && (
            <div className="compare__row compare__row--you">
              <span className="compare__tag">Jij</span>
              {/* Only what is wrong is struck through; when no single part can be pointed at, the whole answer is. */}
              <span className={`compare__form${pickedParts[1] ? '' : ' is-whole'}`} lang={language}><Marked parts={pickedParts} className="mark--bad" /></span>
              <span className="compare__meta">{picked.nl ? `= ${picked.nl} · ` : ''}<strong>{mistake.category}</strong>{mistake.detail && <> · {mistake.detail}</>}</span>
              {/* That the answer sounds like the right one: what is not heard, and how to tell them apart. */}
              {notes.alike && <span className="compare__sound"><span><Rich text={notes.alike} lang={language} /></span></span>}
              {/* Which other tense the answer is a form of, and what there is to know about it: under the answer it belongs to. */}
              {notes.answered && <span className="compare__note">{notes.answered}</span>}
            </div>
          )}
          <div className="compare__row compare__row--right">
            <span className="compare__tag">Juist</span>
            <span className="compare__form" lang={language}><Marked parts={correctParts} className="mark--good" /></span>
            <span className="compare__meta">
              = {question.prompt} · <span className="form" lang={language}>{question.verb.lemma}</span>{wrong && <> · <span lang={language}>{question.tense.label}</span></>}
            </span>
          </div>
        </div>

        {notes.ambiguity.length > 0 && (
          <div className="how">
            <p className="how__title">Dubbelzinnige vertaling</p>
            {notes.ambiguity.map(note => <p className="how__text" key={note}><Rich text={note} lang={language} /></p>)}
          </div>
        )}
        {/* Only worth reading after a miss. */}
        {wrong && <How question={question} tenseNotes={notes.tense} folded={hosted} />}

        <button type="button" className="btn btn--link" onClick={onToggleTable} aria-expanded={tableOpen}>
          {tableOpen ? 'Verberg vervoeging' : 'Toon alle vormen'}
        </button>
        {tableOpen && <Forms question={question} />}
      </div>
    </section>
  );
}
