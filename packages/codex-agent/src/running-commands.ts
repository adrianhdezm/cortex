import type { ServerNotification } from './generated/ServerNotification.ts';

/** A process that a command runs in, by the thread it belongs to: a subagent has one of its own. */
export interface CommandProcess {
  readonly threadId: string;
  readonly processId: string;
}

/** The commands Codex runs, from the app server's notifications. One goes on after its turn until it ends, or is terminated. */
export class RunningCommands {
  readonly #commands = new Map<string, CommandProcess & { readonly turnId: string }>();

  observe(notification: ServerNotification): void {
    if (notification.method === 'item/started') {
      const { item, threadId, turnId } = notification.params;
      if (item.type === 'commandExecution' && item.processId !== null) {
        this.#commands.set(item.id, { threadId, turnId, processId: item.processId });
      }
    } else if (notification.method === 'item/completed') {
      this.#commands.delete(notification.params.item.id);
    }
  }

  /** The processes of those that one of the turns started and that have not ended. */
  processesOf(turnIds: readonly string[]): CommandProcess[] {
    return [...this.#commands.values()]
      .filter(({ turnId }) => turnIds.includes(turnId))
      .map(({ threadId, processId }) => ({ threadId, processId }));
  }
}
