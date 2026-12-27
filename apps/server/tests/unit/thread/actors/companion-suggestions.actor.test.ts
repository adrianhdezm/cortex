import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TurnOutcome } from '@cortex/protocol';

import type { ModelAnswer } from '../../../../src/harness/harness.interface.ts';
import { turnEnded } from '../../../utils/fake-harness.ts';
import { closeTestDbs, opened, setUp } from '../../../utils/thread-setup.ts';

const answered = (text: string): ModelAnswer => ({ type: 'answered', text });

// Through the thread it is the companion of, on a fake Claude. The thread has a title, so that only suggestions are asked for.
describe('companion.actor, suggestions', () => {
  afterEach(closeTestDbs);

  /** A thread whose companion's model gives this answer. */
  function suggested(answer: () => Promise<ModelAnswer> = () => Promise.resolve(answered('STEP: "Add a test for it"'))) {
    const thread = setUp({ title: 'Plans' });
    const { agents, daos, events, liveThread, model, threadId } = thread;
    model.answer = answer;
    const endTurn = (outcome: TurnOutcome = 'completed') =>
      agents[0]?.emit({ type: 'text', text: 'It is fixed. I have not added a test yet.' }, turnEnded(outcome));
    return {
      ...thread,
      endTurn,
      saved: () => daos.threadDao.get({ id: threadId })?.suggestedPrompt,
      turn: (content: string, outcome?: TurnOutcome) => {
        liveThread.send(content);
        endTurn(outcome);
      },
      ended: (count = 1) =>
        vi.waitFor(() => {
          expect(events.filter(({ type }) => type === 'turn_ended')).toHaveLength(count);
        })
    };
  }

  it('suggests what to say next after a turn, by the last message and the reply, also to who opens the thread later', async () => {
    const { lastEventIs, events, liveThread, model, threadId, turn } = suggested();

    turn('fix the login');
    await lastEventIs('prompt_suggested');

    expect(events.at(-1)).toEqual({ type: 'prompt_suggested', threadId, prompt: 'Add a test for it' });
    expect(opened(liveThread)).toMatchObject({ suggestedPrompt: 'Add a test for it' });
    expect(model.questions).toHaveLength(1);
    expect(model.questions[0]?.content).toMatch(/fix the login.*I have not added a test yet/s);
  });

  it('still names the thread when the turn ends, and the suggestion is asked for, before the name is there', async () => {
    // Arrange
    const { promise, resolve } = Promise.withResolvers<ModelAnswer>();
    const { agents, daos, lastEventIs, liveThread, model, threadId } = setUp();
    model.answer = ({ content }) =>
      content.startsWith('<first-message>') ? promise : Promise.resolve(answered('STEP: Add a test for it'));

    // Act
    liveThread.send('hi');
    agents[0]?.emit({ type: 'text', text: 'Hi! How can I help?' }, turnEnded('completed'));
    await lastEventIs('prompt_suggested');
    resolve(answered('Greeting'));

    // Assert
    await vi.waitFor(() => {
      expect(daos.threadDao.get({ id: threadId })?.title).toBe('Greeting');
    });
    expect(model.questions).toHaveLength(2);
  });

  it('takes the suggestion back as the next turn starts', async () => {
    const { lastEventIs, liveThread, saved, turn } = suggested();
    turn('fix the login');
    await lastEventIs('prompt_suggested');

    liveThread.send('something else');

    expect(saved()).toBeNull();
    expect(opened(liveThread)).toMatchObject({ suggestedPrompt: null });
  });

  it('takes it back as the thread is rewound', async () => {
    const { lastEventIs, liveThread, messagesOf, saved, threadId, turn } = suggested();
    turn('fix the login');
    await lastEventIs('prompt_suggested');

    liveThread.rewind(messagesOf(threadId)[0]?.id ?? '');

    expect(saved()).toBeNull();
  });

  it('ends its question as the next turn starts, and an answer that still comes is not taken', async () => {
    // Arrange
    const { promise, resolve } = Promise.withResolvers<ModelAnswer>();
    const signals: AbortSignal[] = [];
    const thread = suggested();
    thread.model.answer = (_question, signal) => {
      signals.push(signal);
      return promise;
    };
    thread.turn('fix the login');
    await vi.waitFor(() => {
      expect(signals).toHaveLength(1);
    });

    // Act
    thread.liveThread.send('something else');
    resolve(answered('STEP: Add a test for it'));
    await new Promise(setImmediate);

    // Assert
    expect(signals[0]?.aborted).toBe(true);
    expect(thread.saved()).toBeNull();
    expect(thread.events.some(({ type }) => type === 'prompt_suggested')).toBe(false);
  });

  it.each(['stopped', 'failed'] as const)('asks nothing after a turn that was %s', async (outcome) => {
    const { ended, model, turn } = suggested();

    turn('fix the login', outcome);
    await ended();
    await new Promise(setImmediate);

    expect(model.questions).toHaveLength(0);
  });

  it('asks only once no message waits for its turn', async () => {
    const { ended, endTurn, lastEventIs, liveThread, model } = suggested();
    liveThread.send('one');
    liveThread.send('two');

    endTurn();
    await ended(1);
    const whileWaiting = model.questions.length;
    endTurn();
    await lastEventIs('prompt_suggested');

    expect(whileWaiting).toBe(0);
    expect(model.questions).toHaveLength(1);
    expect(model.questions[0]?.content).toContain('two');
  });

  it('suggests nothing when nothing follows', async () => {
    const { events, model, saved, turn } = suggested(() => Promise.resolve(answered('DONE')));

    turn('fix the login');
    await vi.waitFor(() => {
      expect(model.questions).toHaveLength(1);
    });
    await new Promise(setImmediate);

    expect(saved()).toBeNull();
    expect(events.at(-1)?.type).toBe('turn_ended');
  });

  it('asks nothing while it is turned off, also when that was during the turn', async () => {
    const { ended, endTurn, harnesses, liveThread, model } = suggested();
    liveThread.send('fix the login');

    harnesses.changeCompanion({ isCompanionOn: false });
    endTurn();
    await ended();
    await new Promise(setImmediate);

    expect(model.questions).toHaveLength(0);
  });
});
