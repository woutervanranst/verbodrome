import { Fragment } from 'react';
import { pieces } from '../trainer/rich';
import type { Marked } from '../trainer/rich';

/** A sentence for the learner: Dutch in the face of the interface, every form, stem and ending of the practised language in its own. */
export function Rich({ text, lang }: { readonly text: Marked; readonly lang: string }) {
  return (
    <>
      {pieces(text).map((piece, at) => piece.form
        ? <span key={at} className={piece.asked ? 'form is-asked' : 'form'} lang={lang}>{piece.text}</span>
        : <Fragment key={at}>{piece.text}</Fragment>)}
    </>
  );
}
