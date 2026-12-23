import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Host } from '../../schoolwijs/host';
import { createBoard, mistakeText } from '../../schoolwijs/live';
import type { Board as BoardModel, Practice, Result, Round, Standing } from '../../schoolwijs/live';
import type { Live } from '../../schoolwijs/sdk';
import { pickBackground } from '../config/backgrounds';
import { tenseById } from '../config/tenses';
import type { Question } from '../trainer/question';
import { Forms, How } from './Explanation';
import { createActions, useLive } from './live';
import { Prompt } from './Prompt';
import { Rich } from './Rich';
import { Scene } from './Scene';

/** The screen of the board (digibord) in a live session. The teacher (leerkracht) sets the pace. */
export function Board({ host, live }: { readonly host: Host; readonly live: Live }) {
  const draw = useLive(host);
  const [practice] = useState(host.practice);
  const [board] = useState(() => createBoard(live, practice));
  const [actions] = useState(() => createActions(draw));
  const [background] = useState(() => pickBackground(host.variant.backgrounds ?? host.language, null));
  return (
    <div className="app is-hosted digiboard">
      <Scene background={background} />
      <BoardView board={board} practice={practice} failed={actions.failed()} onDo={actions.run} />
    </div>
  );
}

interface BoardViewProps {
  readonly board: BoardModel;
  readonly practice: Practice;
  /** The last action did not get through. */
  readonly failed: boolean;
  readonly onDo: (write: () => Promise<void>) => void;
}

export function BoardView({ board, practice, failed, onDo }: BoardViewProps) {
  const round = board.round();
  const question = board.question();
  const button = (look: 'go' | 'plain') => (write: () => Promise<void>, text: string) =>
    <button type="button" className={`btn btn--${look} btn--big`} onClick={() => onDo(write)}>{text}</button>;
  const go = button('go'), plain = button('plain');
  const foot = (left: ReactNode, buttons: ReactNode) => (
    <footer className="digiboard__foot">
      {failed && <p className="digiboard__failed" role="alert">Dat lukte niet. Probeer het opnieuw.</p>}
      {left}
      <div className="digiboard__buttons">{buttons}</div>
    </footer>
  );

  if (round === 'none') {
    return (
      <>
        <main className="stage"><Start practice={practice} pupils={board.ready().of} /></main>
        {foot(null, go(board.start, 'Start'))}
      </>
    );
  }
  if (round === 'broken' || !question) {
    return <main className="stage"><p className="digiboard__panel">Deze vraag kan niet getoond worden. Herlaad de pagina.</p></main>;
  }
  if (round.phase === 'end') {
    return (
      <>
        <main className="stage"><End score={board.score()} standings={board.standings()} /></main>
        {foot(null, plain(() => board.next('any'), 'Nog een vraag'))}
      </>
    );
  }

  const result = board.result();
  const prompt = <Prompt prompt={question.prompt} verb={question.showVerb ? question.verb.lemma : null}
    tense={question.showTense ? question.tense.label : null} language={practice.selection.language} compact={result !== null} />;
  if (!result) {
    const { done, of } = board.ready();
    return (
      <>
        <header className="digiboard__head"><Count round={round} length={practice.length} /></header>
        <main className="stage" key={round.n}>{prompt}</main>
        {foot(<p className="digiboard__ready glass">{done} van {of} klaar</p>, go(board.show, 'Toon'))}
      </>
    );
  }
  return (
    <>
      <header className="digiboard__head"><Count round={round} length={practice.length} />{prompt}</header>
      <main className="digiboard__talk" key={round.n}>
        <Outcome result={result} practice={practice} standings={board.standings()} />
        <Answer question={question} />
      </main>
      {foot(null, (
        <>
          {plain(() => board.next('similar'), 'Nog zo een')}
          {round.n >= practice.length ? go(board.end, 'Naar het einde') : go(() => board.next('any'), 'Volgende')}
        </>
      ))}
    </>
  );
}

function Count({ round: { n }, length }: { readonly round: Round; readonly length: number }) {
  return <p className="digiboard__count glass">Vraag {n}{n <= length && ` van ${length}`}</p>;
}

/** A level of Latin has 30 tenses. */
const MAX_TENSES = 8;

const pupilsText = (count: number): string =>
  count === 0 ? 'Nog niemand doet mee' : count === 1 ? '1 leerling doet mee' : `${count} leerlingen doen mee`;

function Start({ practice: { selection: { language, tenses }, mode, length }, pupils }: { readonly practice: Practice; readonly pupils: number }) {
  const named = tenses.length > MAX_TENSES ? tenses.slice(0, MAX_TENSES - 1) : tenses;
  return (
    <div className="digiboard__panel">
      <h1 className="digiboard__title">Samen oefenen</h1>
      <ul className="digiboard__tenses" lang={language}>
        {named.map(id => <li key={id}>{tenseById(language, id)?.label}</li>)}
        {named.length < tenses.length && <li lang="nl">en nog {tenses.length - named.length}</li>}
      </ul>
      <p>{length} vragen · {mode === 'typing' ? 'typen' : 'kiezen'}</p>
      <p className="digiboard__pupils">{pupilsText(pupils)}</p>
    </div>
  );
}

function Outcome({ result: { right, given, mistake }, practice, standings }: {
  readonly result: Result; readonly practice: Practice; readonly standings: readonly Standing[];
}) {
  const { language } = practice.selection;
  return (
    <section className="digiboard__card digiboard__card--result">
      <h2 className="digiboard__result">{given ? `${right} van ${given} juist` : 'Niemand antwoordde.'}</h2>
      {given > 0 && (
        <div className="digiboard__bar" aria-hidden="true">
          <div style={{ width: `${100 * right / given}%` }} />
        </div>
      )}
      {given > 0 && (
        <p className="digiboard__mistake">
          {mistake ? <Rich text={mistakeText(mistake, practice.mode, language)} lang={language} /> : 'Iedereen had het juist!'}
        </p>
      )}
      <Groups standings={standings} />
    </section>
  );
}

function Answer({ question }: { readonly question: Question }) {
  return (
    <section className="digiboard__card">
      <p className="digiboard__answer" lang={question.verb.language}>{question.correct}</p>
      <How question={question} tenseNotes={question.note ? [question.note] : []} folded />
      <Forms question={question} />
    </section>
  );
}

const percentText = (percent: number | null): string => percent === null ? '–' : `${percent}%`;

/** With more groups than this, only the numbers fit next to the percentages. */
const MANY_GROUPS = 6;
/** A class of 60 can have 20 groups. */
const crowded = (standings: readonly Standing[]): string => standings.length > 10 ? ' is-crowded' : '';

function Groups({ standings }: { readonly standings: readonly Standing[] }) {
  if (!standings.length) return null;
  const many = standings.length > MANY_GROUPS;
  return (
    <div className={`digiboard__groups${many ? ' is-many' : ''}${crowded(standings)}`}>
      {many && <p>Groepen</p>}
      <ul>
        {standings.map(({ group, percent }) => (
          <li key={group}><span>{many ? group : `Groep ${group}`}</span> <strong>{percentText(percent)}</strong></li>
        ))}
      </ul>
    </div>
  );
}

function End({ score: [right, given], standings }: { readonly score: readonly [number, number]; readonly standings: readonly Standing[] }) {
  return (
    <div className="digiboard__panel">
      <h1 className="digiboard__title">Klaar!</h1>
      <p>{given ? `${Math.round(100 * right / given)}% van de antwoorden was juist.` : 'Niemand antwoordde.'}</p>
      {standings.length > 0 && (
        <ol className={`digiboard__ranks${crowded(standings)}`}>
          {standings.map(({ group, percent }) => (
            <li key={group}>
              {/* Equal percentages share a place. */}
              <span className="digiboard__place">{percent !== null && `${standings.findIndex(other => other.percent === percent) + 1}.`}</span>
              <span>Groep {group}</span>
              <strong>{percentText(percent)}</strong>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
