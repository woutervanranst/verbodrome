import { useEffect, useState } from 'react';
import type { Lang } from '../config/languages';
import type { Stats } from '../trainer/score';
import { Flag } from './Flag';

interface HeaderProps {
  readonly language: Lang;
  /** Streak, record and XP of the language that is practised. */
  readonly stats: Stats;
  /** `+16` right after a correct answer; `key` changes to replay the animation. */
  readonly gain: { readonly amount: number; readonly key: number } | null;
  readonly routeLabel: string;
  readonly routeDetail: string;
  readonly onOpenPicker: () => void;
  readonly onOpenReport: () => void;
}

export function Header({ language, stats, gain, routeLabel, routeDetail, onOpenPicker, onOpenReport }: HeaderProps) {
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    if (!gain) return;
    setPulse(true);
    const timer = setTimeout(() => setPulse(false), 300);
    return () => clearTimeout(timer);
  }, [gain]);

  const hot = stats.streak >= 5;
  return (
    <header className="top">
      <button type="button" className="route glass" onClick={onOpenPicker} aria-label={`Taal en oefening wijzigen. Nu: ${routeLabel}, ${routeDetail}`}>
        <Flag language={language} width={36} />
        <span className="route__text">
          <span className="route__name">{routeLabel}</span>
          <span className="route__detail">{routeDetail}</span>
        </span>
        <span className="route__change" aria-hidden="true">wijzig</span>
      </button>

      <div className="board" role="status" aria-label={`Reeks ${stats.streak}, record ${stats.best}, ${stats.xp} XP`}>
        <div className={`board__streak glass${hot ? ' is-hot' : ''}${pulse ? ' is-pulse' : ''}`}>
          <span className="board__num">{stats.streak}</span>
          <span className="board__label">Reeks</span>
        </div>
        <div className="board__cell glass">
          <span className="board__num">{stats.best}</span>
          <span className="board__label">Record</span>
        </div>
        <div className="board__cell board__cell--xp glass">
          <span className="board__num">{stats.xp}</span>
          <span className="board__label">XP</span>
          {gain && <span key={gain.key} className="board__pop">+{gain.amount}</span>}
        </div>
        <button type="button" className="board__report glass" onClick={onOpenReport}>Resultaten</button>
      </div>
    </header>
  );
}
