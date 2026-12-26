import { afterEach, describe, expect, it, vi } from 'vitest';

import { BUSY_SESSION_MS, IDLE_SESSION_MS } from '../../../../src/harness/harness.constants.ts';
import { turnEnded } from '../../../utils/fake-harness.ts';
import { closeTestDbs, setUp } from '../../../utils/thread-setup.ts';

describe('thread.actor, with a command that its agent left running', () => {
  afterEach(() => {
    vi.useRealTimers();
    closeTestDbs();
  });

  it('keeps its session open while a command runs in the background, and closes once it has sat idle after that', async () => {
    // Arrange
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { agents, events, lastEventIs, liveThread } = setUp();
    liveThread.send('one');
    agents[0]?.emit({ type: 'commands_changed', areRunning: true }, turnEnded());
    await lastEventIs('turn_ended');
    const eventCount = events.length;

    // Act
    vi.advanceTimersByTime(IDLE_SESSION_MS * 2);
    const whileRunning = agents[0]?.isClosed;
    agents[0]?.emit({ type: 'commands_changed', areRunning: false });
    await new Promise((resolve) => setImmediate(resolve));
    vi.advanceTimersByTime(IDLE_SESSION_MS - 1);
    const beforeIdle = agents[0]?.isClosed;
    vi.advanceTimersByTime(1);

    // Assert
    expect([whileRunning, beforeIdle, agents[0]?.isClosed]).toEqual([false, false, true]);
    // Nothing of it is the thread's to show.
    expect(events).toHaveLength(eventCount);
  });

  it('has its session closed in the end though the command still runs, counted from the last turn', async () => {
    // Arrange: `vi.waitFor` moves the time on a little.
    const nearly = BUSY_SESSION_MS - 60_000;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { agents, lastEventIs, liveThread } = setUp();
    liveThread.send('one');
    agents[0]?.emit({ type: 'commands_changed', areRunning: true }, turnEnded());
    await lastEventIs('turn_ended');
    vi.advanceTimersByTime(nearly);
    liveThread.send('two');
    agents[0]?.emit(turnEnded());
    await lastEventIs('turn_ended');

    // Act
    vi.advanceTimersByTime(nearly);
    const before = agents[0]?.isClosed;
    vi.advanceTimersByTime(60_000);

    // Assert
    expect([before, agents[0]?.isClosed]).toEqual([false, true]);
  });

  it('has its session closed by then also when commands start and end meanwhile', async () => {
    // Arrange
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { agents, lastEventIs, liveThread } = setUp();
    liveThread.send('one');
    agents[0]?.emit(turnEnded());
    await lastEventIs('turn_ended');

    // Act
    for (const _ of Array.from({ length: BUSY_SESSION_MS / IDLE_SESSION_MS })) {
      agents[0]?.emit({ type: 'commands_changed', areRunning: false }, { type: 'commands_changed', areRunning: true });
      await new Promise((resolve) => setImmediate(resolve));
      vi.advanceTimersByTime(IDLE_SESSION_MS);
    }

    // Assert
    expect(agents[0]?.isClosed).toBe(true);
  });
});
