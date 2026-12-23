import descriptions from '../backgrounds/descriptions.json';
import type { Lang } from './languages';

/** A folder of pictures: the one of a language, or the drawings for primary school. */
export type BackgroundSet = Lang | 'fr-lager';

/**
 * CONFIGURATION: the pictures behind the trainer. A picture is a file `src/backgrounds/<language>/<name>.webp`
 * and a line in `src/backgrounds/descriptions.json` that says, in Dutch, what is in it. Add both and the
 * picture joins the ones its language picks from (`npm run background` does it for you, see the README).
 * `src/backgrounds/fr-lager/` holds SVG drawings, for the Schoolwijs variant of primary school (lager onderwijs).
 */
export interface Background {
  /** `<set>/<name>`, as in `descriptions.json`. */
  readonly id: string;
  readonly url: string;
  /** What is in the picture, for the (i) button. */
  readonly description: string;
  /** An SVG drawing, not a photo. */
  readonly drawn: boolean;
}

const files = import.meta.glob<string>('../backgrounds/*/*.{webp,svg}', { eager: true, query: '?url', import: 'default' });
const texts: Readonly<Record<string, string>> = descriptions;

const all: readonly Background[] = Object.entries(files)
  .map(([path, url]) => {
    const id = path.replace(/^.*\/backgrounds\//, '').replace(/\.(webp|svg)$/, '');
    return { id, url, description: texts[id] ?? '', drawn: path.endsWith('.svg') };
  })
  .sort((a, b) => a.id.localeCompare(b.id));

export const backgroundsOf = (set: BackgroundSet): readonly Background[] => all.filter(background => background.id.startsWith(`${set}/`));

/** A picture of the set at random, and not the one shown last time when there is another. Null when the set has none. */
export function pickBackground(set: BackgroundSet, last: string | null, random: () => number = Math.random): Background | null {
  const pictures = backgroundsOf(set);
  const fresh = pictures.filter(picture => picture.id !== last);
  const pool = fresh.length ? fresh : pictures;
  return pool[Math.floor(random() * pool.length)] ?? null;
}
