import type { QueuedMessage } from '@cortex/protocol';

import type { FilesOf } from './thread-file.mapper.ts';
import type { ThreadQueuedMessageModel } from './thread-queued-message.schema.ts';

/** A message that waits as the protocol has it. None was asked to go now: that is for a turn under way, and a server that starts has none. */
export function toQueuedMessage({ content, commandId }: ThreadQueuedMessageModel, filesOf: FilesOf): QueuedMessage {
  return { content, files: filesOf({ commandId }), commandId, isNext: false };
}
