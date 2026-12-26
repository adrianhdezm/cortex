import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CodexRpcError } from '../src/index.ts';
import { readLog, start } from './utils/fake-query.ts';

describe('query, interrupted', () => {
  let folder: string;
  let log: string;
  const entries = () => readLog(log);
  const requests = (method: string) => entries().filter((entry) => entry.method === method);

  beforeEach(() => {
    folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'codex-agent-test-')));
    log = path.join(folder, 'log.jsonl');
    vi.stubEnv('FAKE_CODEX_LOG', log);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true, force: true });
  });

  it('ends a turn it is asked to stop as interrupted, and goes on with the next message', async () => {
    // Arrange
    const { prompt, running, events, done, turnsEnded } = start(folder);
    prompt.push('hang');
    await vi.waitFor(() => {
      expect(events.map(({ method }) => method)).toContain('turn/started');
    });

    // Act
    await running.interrupt();
    await turnsEnded(1);
    prompt.push('next');
    await turnsEnded(2);
    prompt.close();
    await done;

    // Assert
    const statuses = events.flatMap((event) => (event.method === 'turn/completed' ? [event.params.turn.status] : []));
    expect(statuses).toEqual(['interrupted', 'completed']);
    expect(entries().filter(({ kind }) => kind === 'process')).toHaveLength(1);
  });

  it('stops nothing when there is no turn to stop, and answers the next message', async () => {
    const { prompt, running, events, done, turnsEnded } = start(folder);

    await running.interrupt();
    prompt.push('one');
    await turnsEnded(1);
    await running.interrupt();
    prompt.push('two');
    prompt.close();
    await done;

    const statuses = events.flatMap((event) => (event.method === 'turn/completed' ? [event.params.turn.status] : []));
    expect(statuses).toEqual(['completed', 'completed']);
    expect(requests('turn/interrupt')).toEqual([]);
  });

  // The harness machine holds such a stop back until the turn has begun: Codex refuses it before, as Claude's SDK drops it.
  it('stops nothing for a turn that was asked for and has not begun', async () => {
    // Arrange
    const { prompt, running, events, done } = start(folder);
    prompt.push('hang, slow start');
    await vi.waitFor(() => {
      expect(requests('turn/start')).toHaveLength(1);
    });

    // Act
    const interrupted = await running.interrupt();
    await vi.waitFor(() => {
      expect(events.map(({ method }) => method)).toContain('turn/started');
    });
    await running.close();
    await done;

    // Assert
    expect(interrupted).toEqual({ commandErrors: [] });
    expect(requests('turn/interrupt')).toEqual([]);
  });

  it('stops nothing once it is closed', async () => {
    const { prompt, running, done } = start(folder);
    prompt.push('hang');

    await running.close();

    await expect(running.interrupt()).resolves.toEqual({ commandErrors: [] });
    await done;
  });

  it('ends the command a stopped turn runs, and leaves one that an earlier turn left running', async () => {
    // Arrange
    const { prompt, running, events, done, turnsEnded } = start(folder);
    const commandsIn = (method: 'item/started' | 'item/completed') =>
      events.flatMap((event) => (event.method === method && event.params.item.type === 'commandExecution' ? [event.params.item.id] : []));
    prompt.push('leave sleep');
    await turnsEnded(1);
    prompt.push('hang on sleep');
    await vi.waitFor(() => {
      expect(commandsIn('item/started')).toHaveLength(2);
    });

    // Act
    const interrupted = await running.interrupt();
    await vi.waitFor(() => {
      expect(commandsIn('item/completed')).toHaveLength(1);
    });
    prompt.close();
    await done;

    // Assert
    expect(interrupted).toEqual({ commandErrors: [] });
    expect(commandsIn('item/completed')).toEqual(commandsIn('item/started').slice(1));
    expect(requests('thread/backgroundTerminals/terminate')).toHaveLength(1);
  });

  it('stops the subagent that works for the turn, with the command it runs', async () => {
    // Arrange
    const { prompt, running, events, done } = start(folder);
    prompt.push('hang with a busy helper');
    await vi.waitFor(() => {
      expect(events.map(({ method }) => method)).toContain('item/started');
    });

    // Act
    const interrupted = await running.interrupt();
    await vi.waitFor(() => {
      expect(events.filter(({ method }) => method === 'turn/completed')).toHaveLength(2);
      expect(events.filter(({ method }) => method === 'item/completed')).toHaveLength(1);
    });
    prompt.close();
    await done;

    // Assert
    const [root, helper] = events.flatMap((event) =>
      event.method === 'turn/started' ? [{ threadId: event.params.threadId, turnId: event.params.turn.id }] : []
    );
    expect(interrupted).toEqual({ commandErrors: [] });
    expect(requests('turn/interrupt').map(({ params }) => params)).toEqual([root, helper]);
    expect(requests('thread/backgroundTerminals/terminate')).toMatchObject([{ params: { threadId: helper?.threadId } }]);
  });

  it('ends a command that a subagent left running in the turn, and asks nothing of the subagent, which is done', async () => {
    const { prompt, running, done, turnsEnded } = start(folder);
    prompt.push('hang with a leaving helper');
    await turnsEnded(1);

    const interrupted = await running.interrupt();
    prompt.close();
    await done;

    expect(interrupted).toEqual({ commandErrors: [] });
    expect(requests('turn/interrupt')).toHaveLength(1);
    expect(requests('thread/backgroundTerminals/terminate')).toHaveLength(1);
  });

  it('stops a subagent that starts only once the turn was interrupted, with the command it runs', async () => {
    const { prompt, running, events, done, turnsEnded } = start(folder);
    prompt.push('hang with a tardy helper');
    await vi.waitFor(() => {
      expect(events.map(({ method }) => method)).toContain('turn/started');
    });

    await running.interrupt();
    await turnsEnded(2);
    await vi.waitFor(() => {
      expect(events.filter(({ method }) => method === 'item/completed')).toHaveLength(1);
    });
    prompt.close();
    await done;

    expect(events.filter(({ method }) => method === 'turn/started')).toHaveLength(2);
    // At once, and not only as it does something.
    const asked = entries().flatMap(({ method }) => (method === 'turn/interrupt' || method?.endsWith('/terminate') ? [method] : []));
    expect(asked).toEqual(['turn/interrupt', 'turn/interrupt', 'thread/backgroundTerminals/terminate']);
  });

  it.each([
    ['stops a subagent of an earlier turn that the turn wrote to', 'hang, write to it', 1],
    ['stops one that the turn was writing to as it was interrupted', 'hang, write to it late', 1],
    ['leaves one at work that it did not', 'hang', 0]
  ])('%s', async (_case, message, count) => {
    // Arrange
    const { prompt, running, events, done, turnsEnded } = start(folder);
    prompt.push('ask a busy helper');
    await turnsEnded(1);
    prompt.push(message);
    await vi.waitFor(() => {
      expect(events.filter(({ method }) => method === 'turn/started')).toHaveLength(3);
    });

    // Act
    await running.interrupt();
    await turnsEnded(2 + count);
    prompt.close();
    await done;

    // Assert
    expect(requests('turn/interrupt')).toHaveLength(1 + count);
    expect(requests('thread/backgroundTerminals/terminate')).toHaveLength(count);
  });

  it('stops every subagent that works for the turn, each once, also when it is asked to twice', async () => {
    // Arrange
    const { prompt, running, events, done, turnsEnded } = start(folder);
    prompt.push('hang with a busy helper twice');
    await vi.waitFor(() => {
      expect(events.filter(({ method }) => method === 'item/started')).toHaveLength(2);
    });

    // Act
    const interrupted = await running.interrupt();
    const again = await running.interrupt();
    await turnsEnded(3);
    prompt.close();
    await done;

    // Assert
    expect([interrupted, again]).toEqual([{ commandErrors: [] }, { commandErrors: [] }]);
    expect(requests('turn/interrupt')).toHaveLength(3);
    expect(requests('thread/backgroundTerminals/terminate')).toHaveLength(2);
  });

  it('has nothing to say of a subagent that ended just as it was to be stopped', async () => {
    const { prompt, running, events, done } = start(folder);
    prompt.push('hang with a fleeting helper');
    await vi.waitFor(() => {
      expect(events.map(({ method }) => method)).toContain('item/started');
    });

    const interrupted = await running.interrupt();
    prompt.close();
    await done;

    expect(interrupted).toEqual({ commandErrors: [] });
    expect(requests('turn/interrupt')).toHaveLength(2);
  });

  it('leaves the subagent of the next message at work, which comes as soon as the turn was stopped', async () => {
    // Arrange
    const { prompt, running, events, done, turnsEnded } = start(folder);
    prompt.push('hang with a busy helper');
    await vi.waitFor(() => {
      expect(events.map(({ method }) => method)).toContain('item/started');
    });

    // Act
    await running.interrupt();
    prompt.push('ask another busy helper');
    await turnsEnded(3);
    prompt.close();
    await done;

    // Assert
    expect(events.filter(({ method }) => method === 'turn/started')).toHaveLength(4);
    expect(requests('turn/interrupt')).toHaveLength(2);
    expect(requests('thread/backgroundTerminals/terminate')).toHaveLength(1);
  });

  it('says that it could not stop a subagent, and ends its command all the same', async () => {
    const { prompt, running, events, done } = start(folder);
    prompt.push('hang with a stuck helper');
    await vi.waitFor(() => {
      expect(events.map(({ method }) => method)).toContain('item/started');
    });

    const interrupted = await running.interrupt();
    prompt.close();
    await done;

    expect(interrupted.commandErrors).toMatchObject([{ method: 'turn/interrupt' }]);
    expect(requests('thread/backgroundTerminals/terminate')).toHaveLength(1);
  });

  it('says which commands of a stopped turn it could not end, and goes on', async () => {
    // Arrange
    const { prompt, running, events, done, turnsEnded } = start(folder);
    prompt.push('hang on stubborn sleep');
    await vi.waitFor(() => {
      expect(events.map(({ method }) => method)).toContain('item/started');
    });

    // Act
    const interrupted = await running.interrupt();
    prompt.push('next');
    await turnsEnded(2);
    prompt.close();
    await done;

    // Assert
    expect(interrupted.commandErrors).toMatchObject([{ method: 'thread/backgroundTerminals/terminate' }]);
    expect(interrupted.commandErrors[0]).toBeInstanceOf(CodexRpcError);
  });
});
