import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { createInsertSchema, createSelectSchema } from 'drizzle-zod';
import type { z } from 'zod';

import { thread } from './thread.schema.ts';

export const threadQueuedMessage = sqliteTable(
  'thread_queued_messages',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    threadId: text('thread_id')
      .notNull()
      .references(() => thread.id, { onDelete: 'cascade' }),
    // Its place among those of the thread that wait.
    position: integer('position').notNull(),
    content: text('content').notNull(),
    // The client's id for the `send` that said it, which its files have too.
    commandId: text('command_id').notNull()
  },
  (table) => [uniqueIndex('thread_queued_messages_thread_id_position_idx').on(table.threadId, table.position)]
);

export const selectThreadQueuedMessageSchema = createSelectSchema(threadQueuedMessage);
export const createThreadQueuedMessageInputSchema = createInsertSchema(threadQueuedMessage)
  .pick({ content: true, commandId: true })
  .strict();

/** A message that waits for its turn, as it is saved. */
export type ThreadQueuedMessageModel = z.infer<typeof selectThreadQueuedMessageSchema>;
/** One for a thread to keep, without the thread and its place. */
export type CreateThreadQueuedMessageInput = z.infer<typeof createThreadQueuedMessageInputSchema>;

/** The messages that wait in a thread from now on, in order, in place of those that did. */
export interface ReplaceThreadQueuedMessagesInput {
  readonly threadId: string;
  readonly messages: readonly CreateThreadQueuedMessageInput[];
}
