import { describe, expect, it } from 'vitest';

import type { CodexEvent } from '@cortex/codex-agent';

import { CodexEventReader, type CodexResumeData, codexResumeDataSchema } from '../../../../../src/harness/adapters/codex/codex-reader.ts';
import type { HarnessEvent } from '../../../../../src/harness/harness.interface.ts';

/** Reads events with only the fields the helper uses, in order, with one reader. */
function read(resumed: CodexResumeData | undefined, ...events: [string, Record<string, unknown>][]): HarnessEvent[] {
  const reader = new CodexEventReader(resumed);
  return events.flatMap(([method, params]) => reader.read({ method, params } as unknown as CodexEvent));
}

const noTokens = { inputTokens: 0, cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens: 0 };

const started = (id: string, resumeError: unknown = null, forkedFromId: string | null = null): [string, Record<string, unknown>] => [
  'query/started',
  { thread: { id, forkedFromId }, resumeError }
];
const turnStarted: [string, Record<string, unknown>] = ['turn/started', { turn: { id: 'turn-1' } }];
const turnCompleted = (status = 'completed', error: unknown = null): [string, Record<string, unknown>] => [
  'turn/completed',
  { turn: { id: 'turn-1', status, error } }
];
const tokens = (
  inputTokens: number,
  cachedInputTokens: number,
  outputTokens: number,
  cacheWriteInputTokens = 0
): [string, Record<string, unknown>] => [
  'thread/tokenUsage/updated',
  { tokenUsage: { total: { inputTokens, cachedInputTokens, cacheWriteInputTokens, outputTokens } } }
];
const itemStarted = (item: Record<string, unknown>): [string, Record<string, unknown>] => ['item/started', { item }];
const itemCompleted = (item: Record<string, unknown>): [string, Record<string, unknown>] => ['item/completed', { item }];
const delta = (itemId: string, text: string): [string, Record<string, unknown>] => ['item/agentMessage/delta', { itemId, delta: text }];

/** What Codex says a subagent took: in all, and with its last request. */
const used = (total: number, last: number, threadId = 'sub'): [string, Record<string, unknown>] => {
  const [method, params] = tokens(total, 0, 0);
  const { tokenUsage } = params as { tokenUsage: Record<string, unknown> };
  return [method, { threadId, tokenUsage: { ...tokenUsage, last: { ...noTokens, inputTokens: last } } }];
};
const inputTokensOf = (events: readonly HarnessEvent[]) => events.flatMap((e) => (e.type === 'turn_ended' ? [e.turn.inputTokens] : []));
/** The last that a session said to save, as the next one reads it. */
function saved(events: readonly HarnessEvent[]): CodexResumeData | undefined {
  const last = events.findLast(({ type }) => type === 'session_resumable');
  return last?.type === 'session_resumable' ? codexResumeDataSchema.parse(JSON.parse(JSON.stringify(last.state.data))) : undefined;
}

describe('codex-reader', () => {
  it('gives the thread to continue when it starts', () => {
    const events = read(undefined, started('t1'));

    expect(events).toEqual([{ type: 'session_resumable', state: { harness: 'codex', data: { threadId: 't1', tokensSoFar: noTokens } } }]);
  });

  it('says nothing more when the thread it resumed goes on', () => {
    expect(read({ threadId: 't1', tokensSoFar: noTokens }, started('t1'))).toEqual([]);
  });

  it('says the session was reset when a new thread started as the one to resume could not be, and counts its tokens from zero', () => {
    const events = read(
      { threadId: 'gone', tokensSoFar: { inputTokens: 1000, cachedInputTokens: 800, cacheWriteInputTokens: 0, outputTokens: 20 } },
      started('t2', new Error('no rollout found for thread id gone')),
      turnStarted,
      tokens(1200, 900, 30),
      turnCompleted()
    );

    expect(events).toMatchObject([
      { type: 'session_reset' },
      { type: 'session_resumable', state: { harness: 'codex', data: { threadId: 't2', tokensSoFar: noTokens } } },
      { type: 'turn_started' },
      { type: 'session_resumable' },
      { type: 'turn_ended', turn: { inputTokens: 1200, cachedInputTokens: 900, cacheWriteInputTokens: 0, outputTokens: 30 } }
    ]);
  });

  it('goes on in a fork of the thread it resumed, from the turn and with the tokens that one had by then', () => {
    const events = read(
      {
        threadId: 't1',
        tokensSoFar: { inputTokens: 1000, cachedInputTokens: 800, cacheWriteInputTokens: 0, outputTokens: 20 },
        lastTurnId: 'turn-0'
      },
      started('t2', null, 't1'),
      turnStarted,
      tokens(1200, 900, 30),
      turnCompleted()
    );

    expect(events).toMatchObject([
      { type: 'session_resumable', state: { data: { threadId: 't2', tokensSoFar: { inputTokens: 1000 }, lastTurnId: 'turn-0' } } },
      { type: 'turn_started' },
      { type: 'session_resumable', state: { data: { threadId: 't2', tokensSoFar: { inputTokens: 1200 }, lastTurnId: 'turn-1' } } },
      { type: 'turn_ended', turn: { inputTokens: 200, cachedInputTokens: 100, cacheWriteInputTokens: 0, outputTokens: 10 } }
    ]);
  });

  it('gives a turn of a resumed thread its own tokens, and the new total to continue from', () => {
    const events = read(
      { threadId: 't1', tokensSoFar: { inputTokens: 1000, cachedInputTokens: 800, cacheWriteInputTokens: 50, outputTokens: 20 } },
      started('t1'),
      // Codex says what the thread had so far as it resumes it.
      tokens(1000, 800, 20, 50),
      turnStarted,
      tokens(1200, 900, 30, 120),
      turnCompleted()
    );

    expect(events).toMatchObject([
      { type: 'turn_started' },
      {
        type: 'session_resumable',
        state: {
          data: { threadId: 't1', tokensSoFar: { inputTokens: 1200, cachedInputTokens: 900, cacheWriteInputTokens: 120, outputTokens: 30 } }
        }
      },
      {
        type: 'turn_ended',
        turn: { outcome: 'completed', inputTokens: 200, cachedInputTokens: 100, cacheWriteInputTokens: 70, outputTokens: 10 }
      }
    ]);
  });

  it('counts what a subagent took once, by its total, and keeps what comes after the turn for the next one, also in another session', () => {
    // Act: it had 500 before this session, and Codex says its 1500 twice.
    const events = read(
      undefined,
      started('t1'),
      turnStarted,
      used(1500, 1000),
      used(1500, 1000),
      tokens(100, 0, 0),
      turnCompleted(),
      used(1700, 200)
    );
    const kept = saved(events);
    const next = read(kept, started('t1'), turnStarted, tokens(150, 0, 0), turnCompleted());

    // Assert
    expect(events.find(({ type }) => type === 'turn_ended')).toMatchObject({ turn: { inputTokens: 1100 } });
    expect(kept).toMatchObject({ threadId: 't1', tokensSoFar: { inputTokens: 100 }, subagentTokens: { inputTokens: 200 } });
    expect(next).toMatchObject([
      { type: 'turn_started' },
      { type: 'session_resumable', state: { data: { tokensSoFar: { inputTokens: 150 } } } },
      { type: 'turn_ended', turn: { inputTokens: 250 } }
    ]);
    expect(next[1]).not.toHaveProperty('state.data.subagentTokens');
  });

  it('counts each of several subagents by its own total', () => {
    const events = read(
      undefined,
      started('t1'),
      turnStarted,
      used(1000, 1000, 'a'),
      used(300, 300, 'b'),
      used(1500, 500, 'a'),
      turnCompleted()
    );

    expect(inputTokensOf(events)).toEqual([1800]);
  });

  it('counts nothing for what Codex only says again of a subagent in the next session, as when it compacts it first', () => {
    const first = read(undefined, started('t1'), turnStarted, used(1000, 1000), turnCompleted());

    const next = read(saved(first), started('t1'), turnStarted, used(1000, 1000), used(2000, 1000), turnCompleted());

    expect(inputTokensOf(next)).toEqual([1000]);
    // Kept for the session after, though this one heard nothing of it.
    const idle = read(saved(next), started('t1'), turnStarted, turnCompleted());
    expect(saved(idle)?.subagentTotals).toMatchObject({ sub: { inputTokens: 2000 } });
  });

  it('counts for a turn only what its subagent took, though the turns before were taken back and it took more in those', () => {
    const first = read(undefined, started('t1'), turnStarted, used(1000, 1000), turnCompleted());

    // The one between took 5000.
    const events = read(saved(first), started('t2', null, 't1'), turnStarted, used(6200, 200), turnCompleted());

    expect(inputTokensOf(events)).toEqual([200]);
  });

  it('counts what a subagent took in a turn that a crash cut off with the next one', () => {
    const cutOff = read(undefined, started('t1'), turnStarted, tokens(100, 0, 0), used(1000, 1000));

    const next = read(saved(cutOff), started('t1'), turnStarted, tokens(150, 0, 0), turnCompleted());

    expect(inputTokensOf(next)).toEqual([1150]);
  });

  it.each([
    ['a fork of the thread', started('t2', null, 't1'), 200],
    ['a new thread in place of one that was lost', started('t2', new Error('gone')), 300]
  ])('keeps what subagents took after the last turn for the next one in %s', (_case, begins, expected) => {
    const resumed = { threadId: 't1', tokensSoFar: { ...noTokens, inputTokens: 100 }, subagentTokens: { ...noTokens, inputTokens: 100 } };

    const events = read(resumed, begins, turnStarted, tokens(200, 0, 0), turnCompleted());

    expect(inputTokensOf(events)).toEqual([expected]);
  });

  it('reads a wait for subagents that failed as a failed tool, and one that a stop cut off as one that never finished', () => {
    const wait = { type: 'collabAgentToolCall', tool: 'wait' };

    const events = read(
      undefined,
      turnStarted,
      itemStarted({ ...wait, id: 'w1', status: 'inProgress' }),
      itemCompleted({ ...wait, id: 'w1', status: 'failed' }),
      itemStarted({ ...wait, id: 'w2', status: 'inProgress' }),
      turnCompleted('interrupted')
    );

    expect(events.filter(({ type }) => type.startsWith('tool'))).toMatchObject([
      { type: 'tool_started', toolUseId: 'w1' },
      { type: 'tool_finished', toolUseId: 'w1', isError: true },
      { type: 'tool_started', toolUseId: 'w2' }
    ]);
  });

  it('reads the wait for subagents as a tool that runs meanwhile, and none of their other tools', () => {
    const wait = { id: 'w1', type: 'collabAgentToolCall', tool: 'wait' };

    const events = read(
      undefined,
      turnStarted,
      itemStarted({ ...wait, id: 'l1', tool: 'listAgents', status: 'inProgress' }),
      itemStarted({ ...wait, status: 'inProgress' }),
      itemCompleted({ ...wait, status: 'completed' })
    );

    expect(events.slice(1)).toEqual([
      { type: 'tool_started', toolUseId: 'w1', toolName: 'wait_agent', nativeToolName: 'collabAgentToolCall', toolInput: {} },
      { type: 'tool_finished', toolUseId: 'w1', isError: false }
    ]);
  });

  it('reads a turn: its tools by their common names, its reply as it is written and whole, and its tokens', () => {
    // Arrange
    const command = { id: 'c1', type: 'commandExecution', command: 'ls' };

    // Act
    const events = read(
      undefined,
      turnStarted,
      itemStarted({ ...command, status: 'inProgress' }),
      itemCompleted({ ...command, status: 'failed' }),
      itemStarted({ id: 'r1', type: 'reasoning' }),
      itemCompleted({ id: 'w1', type: 'webSearch', query: 'codex' }),
      itemStarted({ id: 'm1', type: 'agentMessage', text: '' }),
      delta('m1', 'Do'),
      delta('m1', 'ne.'),
      itemCompleted({ id: 'm1', type: 'agentMessage', text: 'Done.' }),
      tokens(1200, 900, 30),
      turnCompleted()
    );

    // Assert
    expect(events).toMatchObject([
      { type: 'turn_started' },
      { type: 'tool_started', toolUseId: 'c1', toolName: 'bash', nativeToolName: 'commandExecution', toolInput: { command: 'ls' } },
      { type: 'tool_finished', toolUseId: 'c1', isError: true },
      { type: 'tool_started', toolUseId: 'w1', toolName: 'webSearch', nativeToolName: 'webSearch', toolInput: { query: 'codex' } },
      { type: 'tool_finished', toolUseId: 'w1', isError: false },
      { type: 'text_delta', text: 'Do' },
      { type: 'text_delta', text: 'ne.' },
      { type: 'text', text: 'Done.' },
      {
        type: 'turn_ended',
        turn: { outcome: 'completed', inputTokens: 1200, cachedInputTokens: 900, cacheWriteInputTokens: 0, outputTokens: 30 }
      }
    ]);
  });

  it('counts a command that was declined as failed', () => {
    const events = read(undefined, itemCompleted({ id: 'c1', type: 'commandExecution', command: 'rm a', status: 'declined' }));

    expect(events.at(-1)).toEqual({ type: 'tool_finished', toolUseId: 'c1', isError: true });
  });

  it('ends a stopped turn as stopped, with its tokens, and keeps the reply it had begun', () => {
    const events = read(
      undefined,
      turnStarted,
      itemStarted({ id: 'm1', type: 'agentMessage', text: '' }),
      delta('m1', 'Half of'),
      tokens(100, 0, 3),
      turnCompleted('interrupted')
    );

    expect(events).toMatchObject([
      { type: 'turn_started' },
      { type: 'text_delta', text: 'Half of' },
      { type: 'text', text: 'Half of' },
      { type: 'turn_ended', turn: { outcome: 'stopped', inputTokens: 100, outputTokens: 3 } }
    ]);
  });

  it('keeps the reply Codex left for a message given to its turn, before what it says next', () => {
    const events = read(
      undefined,
      turnStarted,
      itemStarted({ id: 'u1', type: 'userMessage', content: [] }),
      itemStarted({ id: 'm1', type: 'agentMessage', text: '' }),
      delta('m1', 'Half of'),
      itemStarted({ id: 'u2', type: 'userMessage', content: [] }),
      itemStarted({ id: 'm2', type: 'agentMessage', text: '' }),
      delta('m2', 'Sure.'),
      itemCompleted({ id: 'm2', type: 'agentMessage', text: 'Sure.' }),
      turnCompleted()
    );

    expect(events).toMatchObject([
      { type: 'turn_started' },
      { type: 'text_delta', text: 'Half of' },
      { type: 'text', text: 'Half of' },
      { type: 'text_delta', text: 'Sure.' },
      { type: 'text', text: 'Sure.' },
      { type: 'turn_ended' }
    ]);
  });

  it.each(['completed', 'interrupted'])(
    'leaves out what is said of a turn that is over, as a command it left running ends: %s',
    (status) => {
      const sleep = { id: 'c1', type: 'commandExecution', command: 'sleep 60', status: 'inProgress' };
      const inTurn = ([method, params]: [string, Record<string, unknown>], turnId: string): [string, Record<string, unknown>] => [
        method,
        { ...params, turnId }
      ];
      const ended = inTurn(itemCompleted({ ...sleep, status: 'failed' }), 'turn-1');

      const events = read(
        undefined,
        turnStarted,
        inTurn(itemStarted(sleep), 'turn-1'),
        turnCompleted(status),
        ended,
        ['turn/started', { turn: { id: 'turn-2' } }],
        ended,
        inTurn(delta('m2', 'Hi'), 'turn-2')
      );

      expect(events.map(({ type }) => type)).toEqual(['turn_started', 'tool_started', 'turn_ended', 'turn_started', 'text_delta']);
    }
  );

  it('shows a tool of a turn whose id a stopped turn had used', () => {
    const command = (text: string) => ({ id: 'item_1', type: 'commandExecution', command: text, status: 'inProgress' });

    const events = read(undefined, turnStarted, itemStarted(command('sleep 60')), turnStarted, itemStarted(command('pwd')));

    expect(events.filter(({ type }) => type === 'tool_started')).toMatchObject([
      { toolInput: { command: 'sleep 60' } },
      { toolInput: { command: 'pwd' } }
    ]);
  });

  it('shows a web search once Codex says what it is for, which is when it is done', () => {
    const search = (query: string) => ({ id: 'w1', type: 'webSearch', query });

    const events = read(undefined, itemStarted(search('')), itemCompleted(search('node lts')));

    expect(events).toMatchObject([
      { type: 'tool_started', toolUseId: 'w1', toolInput: { query: 'node lts' } },
      { type: 'tool_finished', toolUseId: 'w1' }
    ]);
  });

  it('shows files Codex changed as a fileChange, in the protocol’s words', () => {
    const changes = [
      { path: 'a.ts', kind: { type: 'update', move_path: null }, diff: '' },
      { path: 'b.ts', kind: { type: 'add' }, diff: '' }
    ];

    const events = read(undefined, itemCompleted({ id: 'f1', type: 'fileChange', changes, status: 'completed' }));

    expect(events).toEqual([
      {
        type: 'tool_started',
        toolUseId: 'f1',
        toolName: 'fileChange',
        nativeToolName: 'fileChange',
        toolInput: {
          changes: [
            { path: 'a.ts', kind: 'updated' },
            { path: 'b.ts', kind: 'added' }
          ]
        }
      },
      { type: 'tool_finished', toolUseId: 'f1', isError: false }
    ]);
  });

  it('gives an MCP tool by its server and name, with what it was given', () => {
    const item = { id: 't1', type: 'mcpToolCall', server: 'docs', tool: 'search', arguments: { q: 'x' }, status: 'inProgress' };

    expect(read(undefined, itemStarted(item))).toMatchObject([{ type: 'tool_started', toolName: 'docs: search', toolInput: { q: 'x' } }]);
  });

  it('gives a command without the shell Codex runs it in', () => {
    const item = { id: 'c1', type: 'commandExecution', command: "/bin/zsh -lc 'ls -A1p'", status: 'inProgress' };

    expect(read(undefined, itemStarted(item))).toMatchObject([{ type: 'tool_started', toolInput: { command: 'ls -A1p' } }]);
  });

  it('gives why a turn failed as the last thing said in it, as Claude does, after the retries before it', () => {
    const message = "The 'gpt-x' model is not supported.";
    const retry = 'Reconnecting... 1/5';

    const events = read(
      undefined,
      turnStarted,
      ['error', { willRetry: true, error: { message: retry } }],
      ['error', { willRetry: false, error: { message } }],
      turnCompleted('failed', { message })
    );

    expect(events).toMatchObject([
      { type: 'turn_started' },
      { type: 'trouble', message: retry },
      { type: 'text', text: message },
      { type: 'turn_ended', turn: { outcome: 'failed', inputTokens: 0 } }
    ]);
  });

  it('goes on with a turn in which Codex lost its connection and got it back', () => {
    const message = 'Reconnecting... 1/5 (stream disconnected before completion)';

    const events = read(
      undefined,
      turnStarted,
      ['error', { willRetry: true, error: { message } }],
      itemCompleted({ id: 'm1', type: 'agentMessage', text: 'Done.' }),
      turnCompleted()
    );

    expect(events).toMatchObject([
      { type: 'turn_started' },
      { type: 'trouble', message },
      { type: 'text', text: 'Done.' },
      { type: 'turn_ended', turn: { outcome: 'completed' } }
    ]);
  });

  it('leaves out a blank reply', () => {
    expect(read(undefined, itemCompleted({ id: 'm1', type: 'agentMessage', text: '\n' }))).toEqual([]);
  });

  it('keeps what the session tells its thread of skills with what continues it, from the thread’s start and after each turn', () => {
    const reader = new CodexEventReader(undefined, 'the skills');
    const events = [started('t1'), turnStarted, turnCompleted()].flatMap(([method, params]) =>
      reader.read({ method, params } as unknown as CodexEvent)
    );

    const kept = events.flatMap((event) => (event.type === 'session_resumable' ? [event.state.data] : []));

    expect(kept).toHaveLength(2);
    expect(kept).toEqual([expect.objectContaining({ skillsNote: 'the skills' }), expect.objectContaining({ skillsNote: 'the skills' })]);
  });

  it('keeps nothing of skills for a session that tells its thread of none', () => {
    const [resumable] = read(undefined, started('t1'));

    expect(resumable).toEqual({ type: 'session_resumable', state: { harness: 'codex', data: { threadId: 't1', tokensSoFar: noTokens } } });
  });
});
