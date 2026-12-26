import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type TestDb, createTestDb, seedThread } from '../../../utils/test-db.ts';

const [ONE, TWO] = ['0b6f6a2e-3c1d-4f5e-8a9b-1c2d3e4f5a01', '0b6f6a2e-3c1d-4f5e-8a9b-1c2d3e4f5a02'];

describe('thread-queued-message.dao', () => {
  let daos: TestDb;
  beforeEach(() => {
    daos = createTestDb();
  });
  afterEach(() => {
    daos.close();
  });

  const waitingIn = (threadId: string) => daos.threadQueuedMessageDao.listByThread({ threadId }).map(({ content }) => content);
  const one = { content: 'one', commandId: ONE };
  const two = { content: 'two', commandId: TWO };

  it('has the messages it is given wait in place of those that did, in their order, in their own thread', () => {
    const [threadId, other] = [seedThread(daos).id, seedThread(daos).id];
    daos.threadQueuedMessageDao.replace({ threadId: other, messages: [one] });
    daos.threadQueuedMessageDao.replace({ threadId, messages: [one, two] });

    daos.threadQueuedMessageDao.replace({ threadId, messages: [two, one] });

    expect(waitingIn(threadId)).toEqual(['two', 'one']);
    expect(waitingIn(other)).toEqual(['one']);
    daos.threadQueuedMessageDao.replace({ threadId, messages: [] });
    expect(waitingIn(threadId)).toEqual([]);
  });

  it('has one wait no longer once it is said, and none once the thread is deleted', () => {
    const { id: threadId } = seedThread(daos);
    daos.threadQueuedMessageDao.replace({ threadId, messages: [one, two] });

    daos.threadMessageDao.create({ threadId, role: 'user', content: 'one', commandId: ONE, model: null, effort: null });

    expect(waitingIn(threadId)).toEqual(['two']);
    daos.threadDao.delete({ id: threadId });
    expect(waitingIn(threadId)).toEqual([]);
  });
});
