import type { Live, LiveChoice, Participant } from '../../schoolwijs/sdk';

/**
 * A live session in memory, with the limits of Schoolwijs: the board and the pupils, each with their
 * own `Live`. All that goes in or out is a copy. The rate limits are not in it.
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

/** A removed key stays, as `undefined`: it still counts. */
function store<T>(map: Map<string, T | undefined>, key: string, value: T | null, limits: { each: number; keys: number; all?: number }): void {
  const copy = value === null ? undefined : structuredClone(value);
  if (copy !== undefined && !isJson(copy)) fail('INVALID');
  if (copy !== undefined && bytes(copy) > limits.each) fail('QUOTA');
  if (!map.has(key) && map.size >= limits.keys) fail('QUOTA');
  const others = [...map].filter(([other, kept]) => other !== key && kept !== undefined);
  const total = others.reduce((sum, [, kept]) => sum + bytes(kept), copy === undefined ? 0 : bytes(copy));
  if (limits.all !== undefined && total > limits.all) fail('QUOTA');
  map.set(key, copy);
}

const copyOf = <T>(map: ReadonlyMap<string, T | undefined>): Record<string, T> =>
  structuredClone(Object.fromEntries([...map].filter((entry): entry is [string, T] => entry[1] !== undefined)));

export function fakeClass({ pupils, names = 'teacher', groups = 0 }: { pupils: number; names?: Live['names']; groups?: number }) {
  const state = new Map<string, unknown>();
  const members = Array.from({ length: pupils }, (_, at) => ({
    id: `p${at}`,
    alias: names === 'public' ? `Alias ${at}` : null,
    group: groups ? at % groups + 1 : null,
    online: true,
    slot: new Map<string, LiveChoice | undefined>(),
  }));
  let failure: string | null = null;

  const write = async (role: Live['role'], allowed: Live['role'], act: () => void): Promise<void> => {
    if (failure !== null) {
      const code = failure;
      failure = null;
      fail(code);
    }
    if (role !== allowed) fail('NOT_ALLOWED');
    act();
  };

  const live = (at: number | null): Live => {
    const role = at === null ? 'host' : 'participant';
    const member = at === null ? null : members[at]!;
    return {
      role,
      names,
      group: member?.group ?? null,
      state: () => copyOf(state),
      slot: () => member ? copyOf(member.slot) : {},
      participants: (): Participant[] => member ? [] : members.map(one => ({ ...one, slot: copyOf(one.slot) })),
      publish: (key, value) => write(role, 'host', () => store(state, key, value, { each: 32 * KB, keys: 32 })),
      submit: (key, choice) => write(role, 'participant', () => {
        if (choice && (choice.summary.length < 1 || choice.summary.length > 200)) fail('INVALID');
        store(member!.slot, key, choice, { each: 8 * KB, keys: 40, all: 32 * KB });
      }),
    };
  };

  return {
    board: (): Live => live(null),
    pupil: (at: number): Live => live(at),
    leave: (at: number): void => { members[at]!.online = false; },
    /** The next write rejects and changes nothing. */
    failNext: (code: string): void => { failure = code; },
    /** Puts anything in a slot, past every check. */
    raw: (at: number, key: string, choice: unknown): void => { members[at]!.slot.set(key, structuredClone(choice) as LiveChoice); },
  };
}
