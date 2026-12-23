import type { Item, Round } from '../../schoolwijs/live';
import type { Live, LiveChoice, Participant } from '../../schoolwijs/sdk';

/**
 * A live session in memory, with the limits of Schoolwijs: the board and the pupils, each with their
 * own `Live`. All that goes in or out is a copy. The rate limits are not in it.
 * As in the SDK, only the writer sees a write that is still open, and a write that fails is taken back.
 */

const KB = 1024;

const bytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

function isJson(value: unknown): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJson);
  return typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype && Object.values(value).every(isJson);
}

const fail = (code: string): never => { throw Object.assign(new Error(code), { code }); };

function store<T>(map: Map<string, T>, key: string, value: T, limits: { each: number; keys: number; all?: number }): void {
  const copy = structuredClone(value);
  if (!isJson(copy)) fail('INVALID');
  if (bytes(copy) > limits.each) fail('QUOTA');
  if (!map.has(key) && map.size >= limits.keys) fail('QUOTA');
  const others = [...map].filter(([other]) => other !== key);
  const total = others.reduce((sum, [, kept]) => sum + bytes(kept), bytes(copy));
  if (limits.all !== undefined && total > limits.all) fail('QUOTA');
  map.set(key, copy);
}

const copyOf = <T>(map: ReadonlyMap<string, T>): Record<string, T> => structuredClone(Object.fromEntries(map));

export const nous: Item = { verb: 'aller', tense: 'indicative.present', slot: '1p' };

/** The first question of a session, "nous allons". */
export const roundOf = (over: Partial<Round> = {}): Round => ({
  v: 1, id: 'abcd1234', n: 1, item: nous, seed: 7, phase: 'ask',
  score: { all: [0, 0], groups: {} }, recent: ['aller|indicative.present|1p'], ...over,
});

/** What a pupil (leerling) or the class reads on a screen. */
export const read = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
  .replace(/ ([.,:)])/g, '$1').replace(/\( /g, '(');

export function fakeClass({ pupils, names = 'teacher', groups = 0 }: { pupils: number; names?: Live['names']; groups?: number }) {
  const state = new Map<string, unknown>();
  const members = Array.from({ length: pupils }, (_, at) => ({
    alias: names === 'public' ? `Alias ${at}` : null,
    group: groups ? at % groups + 1 : null,
    online: true,
    slot: new Map<string, LiveChoice>(),
  }));
  /** `code` is null for a write that arrives in the end. */
  let holding: { readonly code: string | null; release?: () => void } | null = null;
  let writes = 0;
  /** The writes that are open, by their writer: a pupil, or null for the board. */
  const open = new Set<{ readonly at: number | null; readonly apply: (map: Map<string, unknown>) => void }>();

  /** What a writer sees: what is stored, with the own open writes on top. */
  const seen = <T>(at: number | null, stored: Map<string, T>): Record<string, T> => {
    const view = new Map(stored);
    for (const write of open) if (write.at === at) write.apply(view as Map<string, unknown>);
    return copyOf(view);
  };

  const write = async (at: number | null, allowed: Live['role'], apply: (map: Map<string, unknown>) => void): Promise<void> => {
    if ((at === null ? 'host' : 'participant') !== allowed) fail('NOT_ALLOWED');
    const stored = (at === null ? state : members[at]!.slot) as Map<string, unknown>;
    const held = holding;
    holding = null;
    // A value that is refused is refused at once.
    apply(held ? new Map(stored) : stored);
    writes++;
    if (!held) return;
    const entry = { at, apply };
    open.add(entry);
    await new Promise<void>((resolve, reject) => {
      held.release = () => {
        open.delete(entry);
        if (held.code !== null) return reject(Object.assign(new Error(held.code), { code: held.code }));
        apply(stored);
        resolve();
      };
    });
  };

  /** The next write stays open, until the returned function ends it. */
  const hold = (code: string | null): (() => void) => {
    const next: NonNullable<typeof holding> = { code };
    holding = next;
    return () => {
      if (!next.release) throw new Error('No write is open.');
      next.release();
    };
  };

  const live = (at: number | null): Live => {
    const member = at === null ? null : members[at]!;
    return {
      role: member ? 'participant' : 'host',
      names,
      state: () => seen(at, state),
      slot: () => member ? seen(at, member.slot) : {},
      participants: (): Participant[] => member ? [] : members.map(one => ({ ...one, slot: copyOf(one.slot) })),
      publish: (key, value) => write(at, 'host', map => store(map, key, value, { each: 32 * KB, keys: 32 })),
      submit: (key, choice) => write(at, 'participant', map => {
        if (choice.summary.length < 1 || choice.summary.length > 200) fail('INVALID');
        store(map as Map<string, LiveChoice>, key, choice, { each: 8 * KB, keys: 40, all: 32 * KB });
      }),
    };
  };

  return {
    board: (): Live => live(null),
    pupil: (at: number): Live => live(at),
    leave: (at: number): void => { members[at]!.online = false; },
    failNext: (code: string) => hold(code),
    /** As `failNext`, but the write arrives in the end. */
    holdNext: () => hold(null),
    /** How many writes were accepted or are open. */
    writes: (): number => writes,
    /** Puts anything in a slot, past every check. */
    raw: (at: number, key: string, choice: unknown): void => { members[at]!.slot.set(key, structuredClone(choice) as LiveChoice); },
  };
}
