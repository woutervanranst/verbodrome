import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { languageDef } from '../config/languages';
import type { Lang } from '../config/languages';
import type { Option } from '../trainer/question';
import { usesKeyboard } from './keyboard';

interface TypeInProps {
  readonly language: Lang;
  /** The checked answer, once given; the field then shows it as right or wrong. */
  readonly answer: Option | null;
  readonly onSubmit: (text: string) => void;
  readonly submitLabel?: string;
  /** What Enter does. */
  readonly hint?: string;
  readonly maxLength?: number;
}

/** Typing the answer: one field, a button and buttons for accented letters. Enter does what the button does. */
export function TypeIn({
  language, answer, onSubmit, submitLabel = 'Controleer', hint = 'Enter om te controleren', maxLength,
}: TypeInProps) {
  const { name, accentKeys, typingHint } = languageDef(language);
  const [value, setValue] = useState('');
  const field = useRef<HTMLInputElement>(null);
  // Where the caret goes after an accent button changed the text.
  const caret = useRef<number | null>(null);
  const answered = answer !== null;

  useEffect(() => { if (usesKeyboard()) field.current?.focus({ preventScroll: true }); }, []);

  useLayoutEffect(() => {
    if (caret.current === null || !field.current) return;
    field.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const insert = (letter: string) => {
    const input = field.current;
    if (!input || answered) return;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    setValue(value.slice(0, start) + letter + value.slice(end));
    caret.current = start + letter.length;
    input.focus();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (answered || !value.trim()) return;
    onSubmit(value);
  };

  const state = !answered ? '' : ` is-answered ${answer.correct ? 'is-right' : 'is-wrong'}`;
  return (
    <form className={`typein${state}`} onSubmit={submit} autoComplete="off">
      <div className="typein__row">
        <input ref={field} className="typein__field" type="text" lang={language} value={value} readOnly={answered} maxLength={maxLength}
          onChange={event => setValue(event.target.value)} placeholder={`Typ het in het ${name}…`}
          aria-label={`Jouw antwoord in het ${name}`} autoComplete="off" autoCorrect="off"
          autoCapitalize="off" spellCheck={false} enterKeyHint="done" />
        <button type="submit" className="btn btn--go typein__check" disabled={!value.trim()}>{submitLabel}</button>
      </div>
      {accentKeys.length > 0 && (
        <div className="typein__keys" role="group" aria-label="Letters met accent">
          {accentKeys.map(letter => (
            // Pressing a key must not take the focus away from the field.
            <button key={letter} type="button" className="key glass" tabIndex={-1} aria-label={`voeg ${letter} in`}
              onMouseDown={event => event.preventDefault()} onClick={() => insert(letter)}>
              {letter}
            </button>
          ))}
        </div>
      )}
      <p className="typein__hint">{typingHint ? `${typingHint} ` : ''}{hint}</p>
    </form>
  );
}
