import type { Lang } from '../config/languages';

interface PromptProps {
  readonly prompt: string;
  /** Verb infinitive, shown when another selected verb shares this Dutch prompt. */
  readonly verb: string | null;
  /** Tense name, shown only when the prompt alone is ambiguous. */
  readonly tense: string | null;
  readonly language: Lang;
  readonly compact: boolean;
}

/** The Dutch prompt, large and centred. */
export function Prompt({ prompt, verb, tense, language, compact }: PromptProps) {
  return (
    <div className={`prompt${compact ? ' is-compact' : ''}`}>
      <h1 className="prompt__text" lang="nl">{prompt}</h1>
      {(verb || tense) && (
        <p className="prompt__tense" lang={language}>
          {verb && <span className="prompt__verb">{verb}</span>}
          {verb && tense && <span aria-hidden="true"> · </span>}
          {tense}
        </p>
      )}
    </div>
  );
}
