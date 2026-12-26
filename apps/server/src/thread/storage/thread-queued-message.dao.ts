import { asc, eq } from 'drizzle-orm';

import type { DbClient } from '../../platform/database/client.ts';
import {
  type ReplaceThreadQueuedMessagesInput,
  type ThreadQueuedMessageModel,
  threadQueuedMessage
} from './thread-queued-message.schema.ts';

export class ThreadQueuedMessageDao {
  readonly #db: DbClient;

  constructor(db: DbClient) {
    this.#db = db;
  }

  /** The messages that wait in the thread, in the order they go. */
  listByThread({ threadId }: Pick<ThreadQueuedMessageModel, 'threadId'>): ThreadQueuedMessageModel[] {
    return this.#db
      .select()
      .from(threadQueuedMessage)
      .where(eq(threadQueuedMessage.threadId, threadId))
      .orderBy(asc(threadQueuedMessage.position))
      .all();
  }

  /** Has these wait in the thread, in this order, in place of those that did, all or none. One that is said leaves with `ThreadMessageDao.create`. */
  replace({ threadId, messages }: ReplaceThreadQueuedMessagesInput): void {
    this.#db.transaction((tx) => {
      tx.delete(threadQueuedMessage).where(eq(threadQueuedMessage.threadId, threadId)).run();
      if (messages.length > 0) {
        tx.insert(threadQueuedMessage)
          .values(messages.map(({ content, commandId }, position) => ({ threadId, position, content, commandId })))
          .run();
      }
    });
  }
}
