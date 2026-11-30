import type { Background } from '../config/backgrounds';

/** The picture behind the trainer, under a veil that follows the theme: light keeps it bright, dark dims it. */
export function Scene({ background }: { background: Background | null }) {
  return (
    <div className="scene" aria-hidden="true">
      {background && <div className="scene__photo" key={background.id} style={{ backgroundImage: `url(${background.url})` }} />}
      <div className="scene__veil" />
    </div>
  );
}
