import { useMemo, useState } from 'react';
import { explainForm } from '../trainer/explain';
import { formAt, verbForms } from '../trainer/forms';
import type { Form } from '../trainer/forms';
import type { Question } from '../trainer/question';
import { rule } from '../trainer/rules';
import { Rich } from './Rich';

interface HowProps {
  readonly question: Question;
  /** What the engine notes about the asked tense. */
  readonly tenseNotes: readonly string[];
  /** The steps and the notes wait behind a button. */
  readonly folded: boolean;
}

/** "Zo kom je eraan": the rule, and behind "Meer uitleg" the steps. */
export function How({ question, tenseNotes, folded }: HowProps) {
  const [moreOpen, setMoreOpen] = useState(!folded);
  const { language } = question.verb;
  const explanation = useMemo(() => rule(question.verb, question.tense, question.slot), [question]);
  const blocks = useMemo(() => {
    const target = formAt(verbForms(question.verb), question.tense.id, question.slot);
    return target ? explainForm(language, target.form) : [];
  }, [question, language]);
  return (
    <>
      <div className="how">
        <p className="how__title">Zo kom je eraan</p>
        <p className="how__text"><Rich text={explanation} lang={language} /></p>
        {folded && blocks.length + tenseNotes.length > 0 && (
          <button type="button" className="btn btn--link" onClick={() => setMoreOpen(open => !open)} aria-expanded={moreOpen}>
            {moreOpen ? 'Minder uitleg' : 'Meer uitleg'}
          </button>
        )}
        {moreOpen && blocks.length > 0 && (
          <div className="how__parts">
            {blocks.map((block, index) => (
              <div className="how__part" key={index}>
                {block.word ? <span className="how__word" lang={language}>{block.word}</span> : <span className="how__whole">De hele vorm</span>}
                <ol className="how__steps">
                  {block.steps.map((step, at) => (
                    <li key={at}>
                      <span className="how__say"><Rich text={step.text} lang={language} /></span>
                      {/* What the step turns into what, in columns of its own: down the steps it reads as a chain. */}
                      {step.after && (
                        <span className="how__arrow" lang={language}>
                          <span className="how__from">{step.before}</span>
                          <span aria-hidden="true">{step.before ? '→' : ''}</span>
                          <b>{step.after}</b>
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
      {moreOpen && tenseNotes.length > 0 && (
        <div className="how">
          <p className="how__title">Over {question.tense.article} <span lang={language}>{question.tense.label}</span></p>
          {tenseNotes.map(note => <p className="how__text" key={note}>{note}</p>)}
        </div>
      )}
    </>
  );
}

/** The tense laid out like a classic table: singular left, plural right. */
function tableRows(forms: readonly Form[]): (Form | null)[][] {
  const singular = forms.filter(form => form.slot[1] === 's'), plural = forms.filter(form => form.slot[1] === 'p');
  const rows = Array.from({ length: Math.max(singular.length, plural.length) }, (_, at) => [singular[at] ?? null, plural[at] ?? null]);
  return rows.length ? rows : forms.map(form => [form]);
}

/** All forms of the tense, with the asked one marked. */
export function Forms({ question }: { readonly question: Question }) {
  const { language } = question.verb;
  const rows = useMemo(() => tableRows(verbForms(question.verb).byTense.get(question.tense.id) ?? []), [question]);
  return (
    <div className="table">
      <div className="table__title">Alle vormen van {question.tense.article} <span lang={language}>{question.tense.label}</span></div>
      {rows.map((row, index) => (
        <div className="table__row" key={index} lang={language}>
          {row.map((cell, column) => (
            <span key={column} className={cell && cell.slot === question.slot ? 'is-asked' : ''}>{cell?.text ?? ''}</span>
          ))}
        </div>
      ))}
    </div>
  );
}
