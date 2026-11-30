import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { APP } from '../config/app';
import { diff, subjectLength } from '../trainer/diff';
import { tenseById } from '../config/tenses';
import { explainForm } from '../trainer/explain';
import { formAt, verbForms } from '../trainer/forms';
import type { Form } from '../trainer/forms';
import type { Recall } from '../trainer/coach';
import { TENSE } from '../trainer/kinds';
import { tenseNote } from '../trainer/prompt';
import { categoryOf } from '../trainer/question';
import type { Option, Question } from '../trainer/question';
import { rule } from '../trainer/rules';

interface FeedbackProps {
  readonly question: Question;
  readonly picked: Option;
  /** Set when this question was asked before: how this answer compares with the earlier one. */
  readonly recall: Recall | null;
  readonly cheer: string;
  readonly tableOpen: boolean;
  readonly advancing: boolean;
  readonly onToggleTable: () => void;
  readonly onNext: () => void;
}

function Marked({ parts, className }: { parts: [string, string, string]; className: string }) {
  return <>{parts[0]}{parts[1] && <mark className={className}>{parts[1]}</mark>}{parts[2]}</>;
}

/** The tense laid out like a classic table: singular left, plural right. */
function tableRows(forms: readonly Form[]): (Form | null)[][] {
  const singular = forms.filter(form => form.slot[1] === 's'), plural = forms.filter(form => form.slot[1] === 'p');
  const rows = Array.from({ length: Math.max(singular.length, plural.length) }, (_, at) => [singular[at] ?? null, plural[at] ?? null]);
  return rows.length ? rows : forms.map(form => [form]);
}

export function Feedback({ question, picked, recall, cheer, tableOpen, advancing, onToggleTable, onNext }: FeedbackProps) {
  const wrong = !picked.correct;
  const { language } = question.verb;
  // Named exactly as in the results report.
  const category = categoryOf(picked.kind);
  // Only where a phrase starts with its subject can the highlight skip it: French, as before.
  const hasSubject = language === 'fr' && question.slot !== '-' && question.tense.mood !== 'imperative';
  const correctParts = diff(question.correct, wrong ? picked.text : null, subjectLength(question.correct, hasSubject));
  const pickedParts = diff(picked.text, question.correct, subjectLength(picked.text, hasSubject));
  const explanation = useMemo(() => rule(question.verb, question.tense), [question]);
  // How the right form is built: only worth reading after a miss.
  const blocks = useMemo(() => {
    const target = wrong ? formAt(verbForms(question.verb), question.tense.id, question.slot) : undefined;
    return target ? explainForm(language, target.form) : [];
  }, [question, wrong, language]);
  // What makes this tense what it is: which other tense shares the Dutch sentence, and what the engine
  // notes about the asked tense, those twins and the tense that was answered instead.
  const notes = useMemo(() => {
    if (!wrong) return [];
    const answered = picked.kind.startsWith(TENSE) ? tenseById(language, picked.kind.slice(TENSE.length)) : undefined;
    const shared = question.twins.map(twin => `„${question.prompt}” is ook de vertaling van de ${twin.label} (${twin.text}). Daarom staat de tijd bij de vraag.`);
    return [...new Set([...shared, question.note, ...question.twins.map(twin => twin.note), answered ? tenseNote(answered) : null]
      .filter((note): note is string => !!note))];
  }, [question, picked, wrong, language]);
  const rows = useMemo(
    () => tableRows(verbForms(question.verb).byTense.get(question.tense.id) ?? []),
    [question],
  );

  return (
    <section className={`sheet${wrong ? ' is-wrong' : ' is-right'}`} aria-live="polite">
      <div className="sheet__paper">
        <div className={`sheet__bar${advancing ? ' is-running' : ''}`}
          style={{ '--ms': `${APP.autoAdvanceMs}ms` } as CSSProperties} />
        <div className="sheet__head">
          <p className="sheet__verdict">{wrong ? 'Net niet' : cheer}</p>
          <button type="button" className="btn btn--go" onClick={onNext}>Volgende</button>
        </div>

        {recall && (
          <p className={`sheet__recall is-${recall.tone}`}>
            <span className="sheet__badge">Herhaling</span>{recall.text}
          </p>
        )}

        <div className="compare">
          {wrong && (
            <div className="compare__row compare__row--you">
              <span className="compare__tag">Jij</span>
              <span className="compare__form" lang={language}><Marked parts={pickedParts} className="mark--bad" /></span>
              <span className="compare__meta">{picked.nl ? `= ${picked.nl} · ` : ''}{picked.label}{category !== picked.label && <> · <strong>{category}</strong></>}</span>
            </div>
          )}
          <div className="compare__row compare__row--right">
            <span className="compare__tag">Juist</span>
            <span className="compare__form" lang={language}><Marked parts={correctParts} className="mark--good" /></span>
            <span className="compare__meta">
              = {question.prompt} · <span lang={language}>{question.verb.lemma}</span>{wrong && <> · <span lang={language}>{question.tense.label}</span></>}
            </span>
          </div>
        </div>

        {blocks.length > 0 && (
          <div className="how">
            <p className="how__title">Zo kom je eraan</p>
            {blocks.map((block, index) => (
              <div className="how__part" key={index}>
                {block.word ? <span className="how__word" lang={language}>{block.word}</span> : <span className="how__whole">De hele vorm</span>}
                <ol className="how__steps">
                  {block.steps.map((step, at) => (
                    <li key={at}>
                      <span>
                        {step.text}
                        {step.after && (
                          <span className="how__arrow" lang={language}>{step.before && <>{step.before} →</>} <b>{step.after}</b></span>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
        {notes.map(note => <p className="sheet__note" key={note}>{note}</p>)}

        <p className="sheet__rule">{explanation}</p>

        <button type="button" className="btn btn--link" onClick={onToggleTable} aria-expanded={tableOpen}>
          {tableOpen ? 'Verberg vervoeging' : 'Toon alle vormen'}
        </button>
        {tableOpen && (
          <div className="table" lang={language}>
            <div className="table__title">{question.verb.lemma} · {question.tense.label}</div>
            {rows.map((row, index) => (
              <div className="table__row" key={index}>
                {row.map((cell, column) => (
                  <span key={column} className={cell && cell.slot === question.slot ? 'is-asked' : ''}>{cell?.text ?? ''}</span>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
