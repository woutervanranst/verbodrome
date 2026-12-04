import { useCallback, useState } from 'react';
import { pickBackground } from '../src/config/backgrounds';
import type { Lang } from '../src/config/languages';
import { setOwnVerbs } from '../src/config/verbs';
import type { OwnVerb } from '../src/config/verbs';
import type { AnswerMode } from '../src/storage/store';
import type { Selection } from '../src/trainer/question';
import { defaultLevel, selectionForLevel } from '../src/trainer/selection';
import { Picker } from '../src/ui/Picker';
import { Scene } from '../src/ui/Scene';
import { choiceOf, earlierChoice } from './assignment';
import type { Session } from './sdk';

const startOf = (language: Lang): Selection => selectionForLevel(language, defaultLevel(language));

/** A teacher assigns the app on Schoolwijs: the picker alone, which tells Schoolwijs what is chosen. */
export function Assign({ session, language }: { readonly session: Session; readonly language: Lang }) {
  const [earlier] = useState(() => earlierChoice(session.context));
  const [own, setOwn] = useState<Partial<Record<Lang, readonly OwnVerb[]>>>(earlier ? { [language]: earlier.own } : {});
  const [shown, setShown] = useState(language);
  const [backgrounds] = useState(() => new Map<Lang, ReturnType<typeof pickBackground>>());
  if (!backgrounds.has(shown)) backgrounds.set(shown, pickBackground(shown, null));

  const onChange = useCallback((selection: Selection, mode: AnswerMode, playable: boolean) => {
    setShown(selection.language);
    session.choose(playable ? choiceOf(selection, mode, own[selection.language] ?? []) : null)
      .catch((error: unknown) => console.warn('Schoolwijs:', error));
  }, [session, own]);

  return (
    <div className="app is-hosted">
      <Scene background={backgrounds.get(shown) ?? null} />
      <Picker compact title="Wat moet je klas oefenen?" initial={earlier?.selection ?? startOf(language)} initialMode={earlier?.mode ?? 'cards'} selectionOf={startOf}
        progressOf={() => ({ xp: 0 })} own={own} onChange={onChange}
        onOwnChange={(lang, verbs) => { setOwnVerbs(lang, verbs); setOwn({ ...own, [lang]: verbs }); }} />
    </div>
  );
}
