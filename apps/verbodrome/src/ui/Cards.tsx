import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Lang } from '../config/languages';
import type { Option } from '../trainer/question';

const GAP = 12;
const MIN_WIDTH = 150;

/** Even rows where the option count allows it (10 → 5×2 wide, 2×5 narrow). */
export function columnsFor(count: number, width: number): number {
  const max = Math.max(1, Math.floor((width + GAP) / (MIN_WIDTH + GAP)));
  let cols = 1;
  for (let c = Math.min(max, count); c >= 1; c--) if (count % c === 0) { cols = c; break; }
  if (cols === 1 && count > 1) cols = Math.min(max, count);
  return cols;
}

interface CardsProps {
  readonly language: Lang;
  readonly options: readonly Option[];
  readonly picked: number | null;
  /** The card of a first wrong try, during the second try after the tip. */
  readonly tried: number | null;
  /** The cards take no choice yet, and look like it. */
  readonly early?: boolean;
  readonly onPick: (index: number) => void;
}

/** The answer cards. Keys 1–9 and 0 pick a card; see App. */
export function Cards({ language, options, picked, tried, early = false, onPick }: CardsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1040);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => setWidth(entries[0]?.contentRect.width ?? 1040));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const cols = columnsFor(options.length, width);
  const answered = picked !== null;
  return (
    <div ref={ref} className={`cards${answered ? ' is-answered' : ''}`} lang={language}
      style={{ '--cols': cols } as CSSProperties}>
      {options.map((option, index) => {
        const before = index === tried;
        const state = !answered ? (before ? ' is-tried' : early ? ' is-early' : '') : option.correct ? ' is-correct' : index === picked ? ' is-wrong' : ' is-dim';
        return (
          <button key={option.text} type="button" className={`card${state}`} disabled={answered || before || early}
            aria-label={before ? `${option.text}: je vorige keuze, niet juist` : undefined}
            onClick={() => onPick(index)} style={{ '--i': index } as CSSProperties}>
            {before && <span aria-hidden="true">✗ </span>}{option.text}
          </button>
        );
      })}
    </div>
  );
}
