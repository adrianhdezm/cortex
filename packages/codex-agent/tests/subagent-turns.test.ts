import { describe, expect, it } from 'vitest';

import type { ServerNotification } from '../src/generated/ServerNotification.ts';
import { SubagentTurns } from '../src/subagent-turns.ts';

const ROOT = 'root-thread';

const turn =
  (method: 'turn/started' | 'turn/completed') =>
  (threadId: string, id: string, rootTurnId: string | null): [string, unknown] => [method, { threadId, turn: { id, rootTurnId } }];
const began = turn('turn/started');
const ended = turn('turn/completed');
const activity =
  (kind: string, method = 'item/started') =>
  (threadId: string, turnId: string, agentThreadId: string): [string, unknown] => [
    method,
    { threadId, turnId, item: { type: 'subAgentActivity', kind, agentThreadId } }
  ];
const spawns = activity('started');
const writes = activity('interacted');

/** Reads notifications with only the fields it uses, in order. */
function after(...notifications: [string, unknown][]) {
  const turns = new SubagentTurns();
  turns.follow(ROOT);
  for (const [method, params] of notifications) {
    turns.observe({ method, params } as ServerNotification);
  }
  return { of: (rootTurnId: string) => turns.workingFor(rootTurnId).map(({ turnId }) => turnId), rootsOf: turns.rootsOf.bind(turns) };
}

/** Two subagents that the first turn left at work, with the second turn under way. */
const twoAtWork = [
  began(ROOT, 'r1', 'r1'),
  began('a', 'a1', 'r1'),
  began('b', 'b1', 'r1'),
  ended(ROOT, 'r1', 'r1'),
  began(ROOT, 'r2', 'r2')
];

describe('subagent-turns', () => {
  it('has every subagent, also one that another started, work for the turn Codex names, and no turn of the own thread', () => {
    const turns = after(began(ROOT, 'r1', 'r1'), began('a', 'a1', 'r1'), began('b', 'b1', 'r1'), ended('b', 'b1', 'r1'));

    expect(turns.of('r1')).toEqual(['a1', 'b1']);
    expect(turns.rootsOf('r1')).toEqual(['r1']);
  });

  it('has one that a later turn writes to work for both, from the start of the writing on, and none that it does not', () => {
    const turns = after(...twoAtWork, writes(ROOT, 'r2', 'a'));

    expect(turns.of('r1')).toEqual(['a1', 'b1']);
    expect(turns.of('r2')).toEqual(['a1']);
  });

  it('has each that a turn writes to work for it', () => {
    expect(after(...twoAtWork, writes(ROOT, 'r2', 'a'), writes(ROOT, 'r2', 'b')).of('r2')).toEqual(['a1', 'b1']);
  });

  it('has one that a subagent of the turn writes to work for the turn too', () => {
    expect(after(...twoAtWork, began('c', 'c1', 'r2'), writes('c', 'c1', 'a')).of('r2')).toEqual(['a1', 'c1']);
  });

  it.each(['completed', 'interrupted'])('takes a subagent said to have %s for one that nobody wrote to', (kind) => {
    expect(after(...twoAtWork, activity(kind)(ROOT, 'r2', 'a')).of('r2')).toEqual([]);
  });

  it('leaves out a turn that was over when a later one wrote to its subagent, and takes the turn that comes of it', () => {
    const turns = after(...twoAtWork, ended('a', 'a1', 'r1'), writes(ROOT, 'r2', 'a'), began('a', 'a2', 'r2'));

    expect(turns.of('r2')).toEqual(['a2']);
  });

  // Codex says that it is for the first turn, as the subagent that starts it.
  it.each([
    ['before it is said to begin', [spawns('a', 'a1', 'c'), began('c', 'c1', 'r1')]],
    ['after it began', [began('c', 'c1', 'r1'), spawns('a', 'a1', 'c')]]
  ])('has one that a subagent starts once a later turn wrote to that, named %s, work for the later turn', (_case, starts) => {
    expect(after(...twoAtWork, writes(ROOT, 'r2', 'a'), ...starts).of('r2')).toEqual(['a1', 'c1']);
  });

  it('has those that a subagent had started before a later turn wrote to it work for that turn too, however deep', () => {
    const deep = [spawns('a', 'a1', 'c'), began('c', 'c1', 'r1'), spawns('c', 'c1', 'd'), began('d', 'd1', 'r1')];

    expect(after(...twoAtWork, ...deep, writes(ROOT, 'r2', 'a')).of('r2')).toEqual(['a1', 'c1', 'd1']);
  });

  it('leaves another that a subagent had only written to before to the turn it was for', () => {
    expect(after(...twoAtWork, writes('a', 'a1', 'b'), writes(ROOT, 'r2', 'a')).of('r2')).toEqual(['a1']);
  });

  it('does not take a turn that a later turn starts for what an earlier one wrote and that began none', () => {
    const turns = after(
      ...twoAtWork,
      ended('a', 'a1', 'r1'),
      writes(ROOT, 'r2', 'a'),
      ended(ROOT, 'r2', 'r2'),
      began(ROOT, 'r3', 'r3'),
      began('a', 'a3', 'r3')
    );

    expect(turns.of('r2')).toEqual([]);
    expect(turns.of('r3')).toEqual(['a3']);
  });
});
