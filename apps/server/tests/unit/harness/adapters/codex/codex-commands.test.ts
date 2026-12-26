import { beforeEach, describe, expect, it } from 'vitest';

import type { CodexEvent } from '@cortex/codex-agent';

import { CodexCommands } from '../../../../../src/harness/adapters/codex/codex-commands.ts';
import type { CommandsChanged } from '../../../../../src/harness/harness.interface.ts';

const event = (method: string, params: Record<string, unknown>) => ({ method, params }) as unknown as CodexEvent;
const turnStarts = (id: string) => event('turn/started', { turn: { id } });
const turnEnds = (id: string, status = 'completed') => event('turn/completed', { turn: { id, status } });
const commandStarts = (turnId: string, id: string) =>
  event('item/started', { turnId, item: { id, type: 'commandExecution', processId: `p-${id}` } });
const commandEnds = (turnId: string, id: string) => event('item/completed', { turnId, item: { id, type: 'commandExecution' } });

const running: CommandsChanged = { type: 'commands_changed', areRunning: true };
const over: CommandsChanged = { type: 'commands_changed', areRunning: false };

describe('codex-commands', () => {
  let commands: CodexCommands;
  const read = (...events: CodexEvent[]) => events.flatMap((each) => commands.read(each));

  beforeEach(() => {
    commands = new CodexCommands();
  });

  it('says that one runs, and that none does once the last of them has ended, also after their turn', () => {
    expect(read(turnStarts('t1'), commandStarts('t1', 'c1'))).toEqual([running]);
    expect(read(commandStarts('t1', 'c2'), turnEnds('t1'), commandEnds('t1', 'c1'))).toEqual([]);
    expect(read(commandEnds('t1', 'c2'))).toEqual([over]);
  });

  it('tells one an earlier turn left running from one of a later turn with the same id', () => {
    read(turnStarts('t1'), commandStarts('t1', 'c1'), turnEnds('t1'));

    expect(read(turnStarts('t2'), commandStarts('t2', 'c1'), commandEnds('t2', 'c1'), turnEnds('t2'))).toEqual([]);
    expect(read(commandEnds('t1', 'c1'))).toEqual([over]);
  });

  it('keeps one of a turn that was stopped, as of a subagent, until Codex says that it has ended', () => {
    read(turnStarts('t1'), turnStarts('of-subagent'), commandStarts('of-subagent', 'c1'));

    expect(read(turnEnds('of-subagent', 'interrupted'), turnEnds('t1'))).toEqual([]);
    expect(read(commandEnds('of-subagent', 'c1'))).toEqual([over]);
  });

  it('leaves out what is no command', () => {
    expect(read(event('item/started', { turnId: 't1', item: { id: 'm1', type: 'agentMessage' } }))).toEqual([]);
  });
});
