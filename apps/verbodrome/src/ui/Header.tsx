import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Lang } from '../config/languages';
import type { Theme } from '../storage/store';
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
  readonly theme: Theme;
  readonly onTheme: (theme: Theme) => void;
  readonly onOpenPicker: () => void;
  readonly onOpenReport: () => void;
}

const THEMES: readonly { readonly id: Theme; readonly label: string; readonly icon: ReactNode }[] = [
  { id: 'system', label: 'Systeem', icon: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></> },
  { id: 'light', label: 'Licht', icon: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> },
  { id: 'dark', label: 'Donker', icon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /> },
];

export function Header({ language, stats, gain, routeLabel, routeDetail, theme, onTheme, onOpenPicker, onOpenReport }: HeaderProps) {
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
        <div className="theme glass" role="group" aria-label="Thema">
          {THEMES.map(option => (
            <button key={option.id} type="button" className={theme === option.id ? 'is-on' : ''} aria-pressed={theme === option.id}
              aria-label={`Thema: ${option.label}`} title={option.label} onClick={() => onTheme(option.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{option.icon}</svg>
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
