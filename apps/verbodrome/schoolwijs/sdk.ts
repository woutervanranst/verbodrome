/** The part of the Schoolwijs SDK the app uses, from https://www.schoolwijs.be/llms.txt. */

export interface Preferences {
  readonly reading?: 'default' | 'large' | 'dyslexia';
  readonly reducedMotion?: boolean;
}

export interface Context {
  readonly mode: 'learner' | 'classroom' | 'preview' | 'assign' | 'guest' | 'print' | 'standalone';
  readonly app?: { readonly id?: string; readonly version?: string } | null;
  /** Which variant of the bundle was opened, when the manifest declares variants. */
  readonly variant?: string | null;
  /** The class the app was opened in, when known (used to pick a fitting starting level). */
  readonly class?: { readonly id?: string; readonly name?: string; readonly grade?: string | null } | null;
  /** Reading and motion preferences chosen by the learner or teacher. */
  readonly preferences?: Preferences | null;
  /** Null when nobody assigned this: the pupil practises freely. */
  readonly assignment: { readonly id: string } | null;
  /** The subject under which the app was opened. */
  readonly subject: string | null;
  /** What the teacher chose, or the defaults of the manifest. */
  readonly settings: Readonly<Record<string, unknown>>;
}

export interface AnswerInput {
  readonly item: string;
  readonly skills?: readonly string[];
  readonly correct: boolean;
  readonly response?: string;
  readonly expected?: string;
  readonly errorType?: string;
  /** The tips before this attempt. Schoolwijs counts an answer after one tip for half. */
  readonly hints?: number;
}

export interface ExploreOption {
  readonly value: string | number;
  readonly label: string;
}

/** One choice in Verkennen. `value` is what the app shows now. */
export interface ExploreDimension {
  readonly id: string;
  readonly label: string;
  readonly options: readonly ExploreOption[];
  readonly value?: string | number;
}

export interface ExploreOffer {
  readonly dimensions: readonly ExploreDimension[];
  readonly again?: string;
}

/** What a teacher chose in Verkennen: a value for each dimension. `again` asks for a new question with the same values. */
export interface ExploreEvent {
  readonly values: Readonly<Record<string, string | number>>;
  readonly again: boolean;
}

export interface Session {
  readonly context: Context;
  ready(): void;
  progress(done: number, total: number): void;
  on(event: 'preferences', handler: (preferences: Preferences) => void): () => void;
  on(event: 'explore', handler: (event: ExploreEvent) => void): () => void;
  readonly explore?: {
    offer(what: ExploreOffer): void;
  };
  readonly evidence: {
    answer(input: AnswerInput): Promise<unknown>;
    milestone(id: string): Promise<unknown>;
    complete(result: { score: number; max: number }): Promise<unknown>;
  };
}

declare global {
  interface Window {
    /** Set by the SDK script, which only the Schoolwijs build loads. */
    Schoolwijs?: { connect(): Promise<Session> };
  }
}
