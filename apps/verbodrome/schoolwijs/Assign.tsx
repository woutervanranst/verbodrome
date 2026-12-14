import { useCallback, useEffect, useState } from 'react';
import { pickBackground } from '../src/config/backgrounds';
import type { Lang } from '../src/config/languages';
import { setOwnVerbs } from '../src/config/verbs';
import type { OwnVerb } from '../src/config/verbs';
import type { AnswerMode } from '../src/storage/store';
import type { Selection } from '../src/trainer/question';
import { Picker } from '../src/ui/Picker';
import { Scene } from '../src/ui/Scene';
import { choiceOf, defaultSelectionForVariant, earlierChoice } from './assignment';
import { applyPreferences } from './host';
import type { Session } from './sdk';
import type { VariantDef } from './variants';

/** A teacher assigns a variant on Schoolwijs: the picker alone, which tells Schoolwijs what is chosen. */
export function Assign({ session, variant }: { readonly session: Session; readonly variant: VariantDef }) {
  const { language } = variant;
  const [earlier] = useState(() => earlierChoice(session.context, variant));
  const [own, setOwn] = useState<Partial<Record<Lang, readonly OwnVerb[]>>>(earlier ? { [language]: earlier.own } : {});
  const [background] = useState(() => pickBackground(language, null));
  const startOf = useCallback(() => defaultSelectionForVariant(variant, session.context), [variant, session.context]);

  useEffect(() => session.on('preferences', applyPreferences), [session]);

  const onChange = useCallback((selection: Selection, mode: AnswerMode, playable: boolean) => {
    session.choose(playable ? choiceOf(selection, mode, own[selection.language] ?? []) : null)
      .catch((error: unknown) => console.warn('Schoolwijs:', error));
  }, [session, own]);

  return (
    <div className="app is-hosted">
      <Scene background={background} />
      <Picker compact lockedLanguage allowedLevels={variant.levels} version={session.context.app?.version ?? null}
        title="Wat moet je klas oefenen?" initial={earlier?.selection ?? startOf()} initialMode={earlier?.mode ?? 'cards'}
        selectionOf={startOf} progressOf={() => ({ xp: 0 })} own={own} onChange={onChange}
        onOwnChange={(lang, verbs) => { setOwnVerbs(lang, verbs); setOwn({ ...own, [lang]: verbs }); }} />
    </div>
  );
}
