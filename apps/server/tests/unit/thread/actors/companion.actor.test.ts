import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ModelAnswer } from '../../../../src/harness/harness.interface.ts';
import { COMPANION_TIMEOUT_MS } from '../../../../src/thread/thread.constants.ts';
import { turnEnded } from '../../../utils/fake-harness.ts';
import { closeTestDbs, setUp } from '../../../utils/thread-setup.ts';

const answered = (text: string): ModelAnswer => ({ type: 'answered', text });

// Through the thread it is the companion of, on a fake Claude.
describe('companion.actor', () => {
  afterEach(() => {
    vi.useRealTimers();
    closeTestDbs();
  });

  /** A thread whose companion's model gives these answers, one each time it is asked, and the last again after that. */
  function named(...answers: (() => Promise<ModelAnswer>)[]) {
    const thread = setUp();
    const { agents, daos, lastEventIs, liveThread, model, threadId } = thread;
    model.answer = () => (answers[model.questions.length - 1] ?? answers.at(-1) ?? (() => Promise.resolve(answered(''))))();
    const title = () => daos.threadDao.get({ id: threadId })?.title;
    return {
      ...thread,
      title,
      titleIs: (expected: string) =>
        vi.waitFor(() => {
          expect(title()).toBe(expected);
        }),
      /** Sends a message, and has the agent end its turn. */
      turn: async (content: string) => {
        liveThread.send(content);
        agents[0]?.emit(turnEnded());
        await lastEventIs('turn_ended');
      }
    };
  }

  it('names a thread by its first message while its agent works, says that the list changed, and asks no more', async () => {
    // Arrange
    const { agents, lastEventIs, liveThread, model, statuses, title, titleIs, turn } = named(() =>
      Promise.resolve(answered('"Fix the login page."'))
    );

    // Act
    liveThread.send('hey, so the login page is broken on my phone, can you look?');
    const before = { title: title(), changes: statuses.length };
    await titleIs('Fix the login page');
    const changes = statuses.length;
    agents[0]?.emit(turnEnded());
    await lastEventIs('turn_ended');
    await turn('thanks');

    // Assert
    expect(before.title).toBe('hey, so the login page is broken on my phone, can ...');
    expect(changes).toBeGreaterThan(before.changes);
    expect(model.questions).toMatchObject([
      { model: 'claude-haiku-5-5', content: expect.stringContaining('the login page is broken on my phone') as unknown }
    ]);
  });

  it('leaves a name the user gave, also one given while the model is asked', async () => {
    // Arrange
    const { promise, resolve } = Promise.withResolvers<ModelAnswer>();
    const { liveThread, model, threads, threadId, title } = named(() => promise);
    liveThread.send('hi');
    expect(model.questions).toHaveLength(1);

    // Act
    threads.rename(threadId, 'Plans');
    resolve(answered('Say hello'));
    await promise;
    await new Promise(setImmediate);

    // Assert
    expect(title()).toBe('Plans');
  });

  it('asks nothing for a thread that was named as it was made', () => {
    const { liveThread, model } = setUp({ title: 'Plans' });

    liveThread.send('hi');

    expect(model.questions).toHaveLength(0);
  });

  it('asks again with the next turn when no model answered, still for the first message', async () => {
    const { model, titleIs, turn } = named(
      () => Promise.reject(new Error('no process')),
      () => Promise.resolve(answered('Say hello'))
    );

    await turn('hello there');
    await turn('second');

    await titleIs('Say hello');
    expect(model.questions.at(-1)?.content).toContain('hello there');
  });

  it('ends a question that takes too long', async () => {
    vi.useFakeTimers();
    const { liveThread, model, title } = setUpHanging();
    liveThread.send('hi');
    expect(model.signals[0]?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(COMPANION_TIMEOUT_MS);

    expect(model.signals[0]?.aborted).toBe(true);
    expect(title()).toBe('hi');
  });

  it('ends its question as the thread is rewound to before the message it names it by, and names it by the next first one', async () => {
    // Arrange
    const { agents, lastEventIs, liveThread, messagesOf, model, threadId, title } = setUpHanging();
    liveThread.send('one');
    agents[0]?.emit(turnEnded());
    await lastEventIs('turn_ended');

    // Act
    liveThread.send('two', { rewindTo: messagesOf(threadId)[0]?.id ?? '' });

    // Assert
    expect(model.signals.map(({ aborted }) => aborted)).toEqual([true, false]);
    expect(model.questions.at(-1)?.content).toContain('two');
    expect(title()).toBe('two');
  });

  it('takes the name of the companion with the first message as that is taken out', async () => {
    const { liveThread, messagesOf, threadId, title, titleIs, turn } = named(() => Promise.resolve(answered('Say hello')));
    await turn('hi');
    await titleIs('Say hello');

    liveThread.rewind(messagesOf(threadId)[0]?.id ?? '');

    expect(title()).toBe('New Thread');
  });

  it('does not run while it is turned off, and names the thread with the next turn once it is on', async () => {
    // Arrange
    const { harnesses, model, title, titleIs, turn } = named(() => Promise.resolve(answered('Say hello')));
    harnesses.changeCompanion({ isCompanionOn: false });

    // Act
    await turn('hi');
    const whileOff = { questions: model.questions.length, title: title() };
    harnesses.changeCompanion({ isCompanionOn: true });
    await turn('second');

    // Assert
    expect(whileOff).toEqual({ questions: 0, title: 'hi' });
    await titleIs('Say hello');
  });

  it('leaves the thread as it is when it crashes, and is started no more after the third time', async () => {
    // An answer that is no text has it throw where nothing catches it.
    const { harnesses, liveThread, title, turn } = named();
    const ask = vi.spyOn(harnesses, 'ask').mockResolvedValue(undefined as unknown as string);

    for (const content of ['one', 'two', 'three', 'four', 'five']) {
      await turn(content);
      await new Promise(setImmediate);
    }

    expect(ask).toHaveBeenCalledTimes(3);
    expect(title()).toBe('one');
    expect(liveThread.status).toBe('waiting');
  });

  /** A thread whose companion's model never answers, with the signal of each question. */
  function setUpHanging() {
    const thread = setUp();
    const { daos, model, threadId } = thread;
    const signals: AbortSignal[] = [];
    model.answer = (_question, signal) => {
      signals.push(signal);
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(new Error('stopped'));
        });
      });
    };
    return { ...thread, model: Object.assign(model, { signals }), title: () => daos.threadDao.get({ id: threadId })?.title };
  }
});
