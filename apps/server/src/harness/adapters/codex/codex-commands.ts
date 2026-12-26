import type { CodexEvent } from '@cortex/codex-agent';

import type { CommandsChanged } from '../../harness.interface.ts';

/**
 * Whether commands run, from the events of one Codex session, those of its subagents among them. One can go on after its turn, however
 * that ended, and Codex says when it does end: also when it was ended with a turn that was stopped.
 */
export class CodexCommands {
  /** Those that run, each by its turn too: Codex uses the id of an item again in a later one. */
  readonly #running = new Set<string>();

  /** Says so as the first starts and as the last has ended. */
  read(event: CodexEvent): CommandsChanged[] {
    if (event.method !== 'item/started' && event.method !== 'item/completed') {
      return [];
    }
    const { item, turnId } = event.params;
    const command = `${turnId}/${item.id}`;
    const wereRunning = this.#running.size > 0;
    if (event.method === 'item/completed') {
      this.#running.delete(command);
    } else if (item.type === 'commandExecution' && item.processId !== null) {
      this.#running.add(command);
    }
    const areRunning = this.#running.size > 0;
    return areRunning === wereRunning ? [] : [{ type: 'commands_changed', areRunning }];
  }
}
