import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Lang } from '../config/languages';
import type { DutchCounterpart, OwnVerb as OwnVerbDef } from '../config/verbs';
import { checkOwnVerb, lemmaOf } from '../trainer/own';
import type { OwnCheck } from '../trainer/own';

interface OwnVerbProps {
  readonly language: Lang;
  /** What the learner searched for and did not find. */
  readonly query: string;
  readonly onAdd: (verb: OwnVerbDef) => void;
}

/**
 * Shown when a search finds no verb: add it yourself. The learner gives the Dutch translation,
 * sees how the verb is conjugated, and adds it. Give it a `key` of language and query so it
 * starts over when either changes.
 */
export function OwnVerb({ language, query, onAdd }: OwnVerbProps) {
  const lemma = lemmaOf(language, query);
  const [asking, setAsking] = useState(false);
  const [dutch, setDutch] = useState('');
  const [check, setCheck] = useState<OwnCheck | null>(null);

  const start = () => {
    // Refuse what is not a verb before asking what it means.
    const first = checkOwnVerb(language, lemma, 'zijn');
    if (first.status === 'refused') setCheck(first); else setAsking(true);
  };
  const run = (event: FormEvent) => {
    event.preventDefault();
    if (dutch.trim()) setCheck(checkOwnVerb(language, lemma, dutch));
  };
  const choose = (nl: DutchCounterpart) => setCheck(checkOwnVerb(language, lemma, nl));

  if (!asking) {
    return (
      <div className="add">
        {check?.status === 'refused'
          ? <p className="result result--bad">{check.message}</p>
          : <>
            <p className="add__title">Geen werkwoord gevonden voor „{query.trim()}”.</p>
            <div><button type="button" className="btn btn--go" onClick={start}>Werkwoord toevoegen</button></div>
          </>}
      </div>
    );
  }

  return (
    <div className="add">
      <form className="add__ask" onSubmit={run}>
        <label className="add__title" htmlFor="own-dutch">Wat betekent „<span lang={language}>{lemma}</span>” in het Nederlands?</label>
        <div className="add__row">
          <input id="own-dutch" className="field" lang="nl" value={dutch} autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false}
            placeholder="Nederlandse vertaling, zoals dansen of houden van"
            onChange={event => { setDutch(event.target.value); setCheck(null); }} />
          <button type="submit" className="btn btn--plain" disabled={!dutch.trim()}>Controleer</button>
        </div>
      </form>

      {check?.status === 'refused' && <p className="result result--bad">{check.message}</p>}

      {check?.status === 'choose' && (
        <div className="result">
          <p className="result__head">„{dutch.trim()}” kan twee dingen betekenen. Welke bedoel je?</p>
          <div className="choice">
            {check.readings.map(reading => (
              <button key={reading.label} type="button" onClick={() => choose(reading.nl)}>
                <i>{reading.sample}</i><span>{reading.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {check?.status === 'ok' && (
        <div className={`result ${check.source === 'lexicon' ? 'result--ok' : 'result--guess'}`}>
          <p className="result__head">
            {check.source === 'lexicon' ? 'Onregelmatig werkwoord uit de woordenlijst. Zo wordt het vervoegd:' : 'Vervoegd als een regelmatig werkwoord.'}
          </p>
          {check.source === 'regular' && <p>Kijk de vormen na: een onregelmatig werkwoord dat niet in de woordenlijst staat, wordt niet herkend.</p>}
          <div className="preview">
            {check.preview.map(([form, meaning]) => <div key={form}><i lang={language}>{form}</i><span>{meaning}</span></div>)}
          </div>
          <div><button type="button" className="btn btn--go" onClick={() => onAdd(check.verb)}>Voeg toe</button></div>
        </div>
      )}
    </div>
  );
}
