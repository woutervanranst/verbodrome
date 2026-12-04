/** The part of the Schoolwijs SDK the app uses, from https://www.schoolwijs.be/llms.txt. */

export interface Context {
  readonly mode: 'learner' | 'classroom' | 'preview' | 'assign' | 'guest' | 'standalone';
  /** Null when nobody assigned this: the pupil practises freely. */
  readonly assignment: { readonly id: string } | null;
  /** The subject under which the app was opened. */
  readonly subject: string | null;
  /** What the teacher chose, or the defaults of the manifest. */
  readonly settings: Readonly<Record<string, unknown>>;
}

/** What a teacher chose in the app: a text for pupils, and data that only the app reads. */
export interface Choice {
  readonly summary: string;
  readonly data: unknown;
}

export interface AnswerInput {
  readonly item: string;
  readonly skills?: readonly string[];
  readonly correct: boolean;
  readonly response?: string;
  readonly expected?: string;
  readonly errorType?: string;
}

export interface Session {
  readonly context: Context;
  ready(): void;
  progress(done: number, total: number): void;
  /** Null as long as the choice cannot be practised. */
  choose(choice: Choice | null): Promise<void>;
  on(event: 'pause', handler: () => void): () => void;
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
