import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Host } from '../../schoolwijs/host';
import { MAX_TEXT, stepOf } from '../../schoolwijs/live';
import type { Step } from '../../schoolwijs/live';
import type { Live } from '../../schoolwijs/sdk';
import { pickBackground } from '../config/backgrounds';
import type { Lang } from '../config/languages';
import type { AnswerMode } from '../storage/store';
import { mistakeLine } from '../trainer/notes';
import type { Option } from '../trainer/question';
import { Cards } from './Cards';
import { createGate, createSender, useLive } from './live';
import type { Delivery } from './live';
import { Prompt } from './Prompt';
import { Scene } from './Scene';
import { TypeIn } from './TypeIn';

/** The screen of a pupil (leerling) in a live session. The board (digibord) sets the pace. */
export function Together({ host, live }: { readonly host: Host; readonly live: Live }) {
  const draw = useLive(host);
  const [practice] = useState(host.practice);
  const [sender] = useState(() => createSender(live, practice, draw));
  const [gate] = useState(() => createGate(draw));
  const [background] = useState(() => pickBackground(host.variant.backgrounds ?? host.language, null));
  const step = stepOf(live, practice);
  const asked = step.at === 'ask' ? step.round.n : null;
  useEffect(() => asked === null ? undefined : gate.openSoon(asked), [gate, asked]);

  const settle = (): void => void host.settle(sender.isOpen);
  useEffect(settle);
  useEffect(() => {
    // Nothing else repeats a save that failed.
    window.addEventListener('online', settle);
    return () => window.removeEventListener('online', settle);
  }, [host, sender]);

  return (
    <div className="app is-hosted together">
      <Scene background={background} />
      <main className="stage">
        <TogetherView step={step} mode={practice.mode} language={host.language}
          ready={asked !== null && gate.isOpen(asked)} {...sender.look(step)}
          onAnswer={text => { if (step.at === 'ask') sender.send(step.round, step.question, text); }}
          onRetry={() => { if ('round' in step) sender.retry(step.round); }} />
      </main>
    </div>
  );
}

interface TogetherViewProps extends Delivery {
  readonly step: Step;
  readonly mode: AnswerMode;
  readonly language: Lang;
  /** The cards take a choice. A field needs no wait: it starts empty. */
  readonly ready: boolean;
  readonly onAnswer: (text: string) => void;
  readonly onRetry: () => void;
}

export function TogetherView({ step, mode, language, ready, sending, unsent, earlier, onAnswer, onRetry }: TogetherViewProps) {
  if (step.at === 'waiting') {
    return <Sheet title="Wacht op je leerkracht"><p role="status">Straks verschijnt hier een zin.</p></Sheet>;
  }
  if (step.at === 'broken') {
    return <Sheet><p role="status">Deze vraag kan niet getoond worden. Herlaad de pagina.</p></Sheet>;
  }
  if (step.at === 'end') {
    return (
      <Sheet title="Klaar!">
        {step.score && step.score[1] > 0 && <p role="status">Je had {step.score[0]} van je {step.score[1]} antwoorden juist.</p>}
        <Earlier which="laatste" became={earlier} />
      </Sheet>
    );
  }

  const { round, question } = step;
  const asking = step.at === 'ask' && unsent === null;
  const right = <Row tag="Juist" text={question.correct} language={language} />;
  const status = <p role="status">{sending ? 'Je antwoord wordt verstuurd…' : 'Verstuurd. Kijk naar het bord.'}</p>;

  return (
    <div className="stage__round" key={round.n}>
      <Earlier which="vorige" became={earlier} />
      <Prompt prompt={question.prompt} verb={question.showVerb ? question.verb.lemma : null}
        tense={question.showTense ? question.tense.label : null} language={language} compact={!asking} />
      {asking && mode === 'typing' && (
        <TypeIn language={language} answer={null} onSubmit={onAnswer} submitLabel="Stuur" hint="Enter om te sturen" maxLength={MAX_TEXT} />
      )}
      {asking && mode === 'cards' && (
        <>
          <Cards language={language} options={question.options} picked={null} tried={null} early={!ready}
            onPick={index => onAnswer(question.options[index]!.text)} />
          <p className="typein__hint">Je kan maar één keer kiezen.</p>
        </>
      )}
      {unsent !== null && (
        <Sheet>
          <Own text={unsent} language={language} />
          <p className="together__note is-bad" role="alert">Je antwoord is niet verstuurd.</p>
          {step.at === 'missed' && <div className="compare">{right}</div>}
          <button type="button" className="btn btn--go btn--big" onClick={onRetry}>Stuur opnieuw</button>
        </Sheet>
      )}
      {step.at === 'sent' && <Sheet><Own text={step.text} language={language} />{status}</Sheet>}
      {step.at === 'shown' && (
        <Sheet tone={step.option.correct ? 'right' : 'wrong'} title={step.option.correct ? 'Juist!' : 'Nog niet'}>
          <div className="compare">
            {step.option.correct
              ? <Row tag="Juist" text={step.text} language={language} />
              : <><Row tag="Jij" text={step.text} language={language} option={step.option} />{right}</>}
          </div>
          {sending ? status : <p role="status">Kijk naar het bord.</p>}
        </Sheet>
      )}
      {step.at === 'missed' && unsent === null && (
        <Sheet title="Deze vraag is al besproken.">
          <div className="compare">{right}</div>
          <p role="status">Straks komt er een nieuwe.</p>
        </Sheet>
      )}
    </div>
  );
}

function Sheet({ title, tone, children }: { readonly title?: string; readonly tone?: 'right' | 'wrong'; readonly children: ReactNode }) {
  return (
    <section className={`sheet${tone ? ` is-${tone}` : ''}`}>
      <div className="sheet__paper">
        {title && <h2 className="sheet__verdict">{title}</h2>}
        {children}
      </div>
    </section>
  );
}

const EARLIER = { open: 'wordt nog verstuurd…', late: 'kwam misschien te laat voor het bord.', failed: 'is niet aangekomen.' };

function Earlier({ which, became }: { readonly which: 'vorige' | 'laatste'; readonly became: Delivery['earlier'] }) {
  if (!became) return null;
  const bad = became === 'failed';
  return <p className={`together__note${bad ? ' is-bad' : ''}`} role={bad ? 'alert' : 'status'}>Je {which} antwoord {EARLIER[became]}</p>;
}

function Own({ text, language }: { readonly text: string; readonly language: Lang }) {
  return (
    <div className="together__own">
      <p>Jouw antwoord</p>
      <div className="compare__form" lang={language}>{text}</div>
    </div>
  );
}

function Row({ tag, text, language, option }: {
  readonly tag: 'Jij' | 'Juist'; readonly text: string; readonly language: Lang; readonly option?: Option;
}) {
  const mistake = option && mistakeLine(option);
  return (
    <div className={`compare__row compare__row--${tag === 'Jij' ? 'you' : 'right'}`}>
      <span className="compare__tag">{tag}</span>
      <span className={`compare__form${mistake ? ' is-whole' : ''}`} lang={language}>{text}</span>
      {mistake && <span className="compare__meta"><strong>{mistake.category}</strong>{mistake.detail && ` · ${mistake.detail}`}</span>}
    </div>
  );
}
