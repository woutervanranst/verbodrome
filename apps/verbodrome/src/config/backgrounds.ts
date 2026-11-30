import descriptions from '../backgrounds/descriptions.json';
import type { Lang } from './languages';

/**
 * CONFIGURATION: the pictures behind the trainer. A picture is a file `src/backgrounds/<language>/<name>.webp`
 * and a line in `src/backgrounds/descriptions.json` that says, in Dutch, what is in it. Add both and the
 * picture joins the ones its language picks from (`npm run background` does it for you, see the README).
 */
export interface Background {
  /** `<language>/<name>`, as in `descriptions.json`. */
  readonly id: string;
  readonly url: string;
  /** What is in the picture, for the (i) button. */
  readonly description: string;
}

const files = import.meta.glob<string>('../backgrounds/*/*.webp', { eager: true, query: '?url', import: 'default' });
const texts: Readonly<Record<string, string>> = descriptions;

const all: readonly Background[] = Object.entries(files)
  .map(([path, url]) => {
    const id = path.replace(/^.*\/backgrounds\//, '').replace(/\.webp$/, '');
    return { id, url, description: texts[id] ?? '' };
  })
  .sort((a, b) => a.id.localeCompare(b.id));

export const backgroundsOf = (language: Lang): readonly Background[] => all.filter(background => background.id.startsWith(`${language}/`));

/** A picture of the language at random, and not the one shown last time when there is another. Null when the language has none. */
export function pickBackground(language: Lang, last: string | null, random: () => number = Math.random): Background | null {
  const pictures = backgroundsOf(language);
  const fresh = pictures.filter(picture => picture.id !== last);
  const pool = fresh.length ? fresh : pictures;
  return pool[Math.floor(random() * pool.length)] ?? null;
}
