import { useEffect, useState } from 'react';
import type { Background } from '../config/backgrounds';

/** The (i) at the bottom of the screen: what is in the picture. It shows on hover and on focus; a tap keeps it open. */
export function SceneInfo({ background }: { background: Background }) {
  const noun = background.drawn ? 'tekening' : 'foto';
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !(event.target instanceof Element && event.target.closest('.info'))) setOpen(false);
    };
    window.addEventListener('keydown', close);
    window.addEventListener('pointerdown', close);
    return () => { window.removeEventListener('keydown', close); window.removeEventListener('pointerdown', close); };
  }, [open]);

  return (
    <div className={`info${open ? ' is-open' : ''}`}>
      <button type="button" className="info__btn glass" aria-label={`Wat staat er op de ${noun}?`} aria-expanded={open}
        aria-describedby="scene-info" onClick={() => setOpen(value => !value)}>i</button>
      <p className="info__tip" id="scene-info" role="tooltip">
        <span className="info__label">Op de {noun}</span>
        {background.description}
      </p>
    </div>
  );
}
