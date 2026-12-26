import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';

import type { CommandsChanged } from '../../harness.interface.ts';

/**
 * What Claude left running in the background, from the SDK's messages: commands and subagents. It goes on after its turn until it ends,
 * or is stopped.
 */
export class BackgroundTasks {
  #running: readonly string[] = [];
  #fromEarlierTurns: ReadonlySet<string> = new Set();
  readonly #subagents = new Set<string>();

  /** Says whether some run, a subagent too, each time the SDK says that they changed. */
  read(message: SDKMessage): CommandsChanged[] {
    if (message.type !== 'system') {
      return [];
    }
    if (message.subtype === 'task_started' && message.task_type === 'local_agent') {
      this.#subagents.add(message.task_id);
    }
    if (message.subtype === 'init') {
      // The SDK sends it at the start of every turn.
      this.#fromEarlierTurns = new Set(this.#running);
    } else if (message.subtype === 'background_tasks_changed') {
      // All that run now, each time.
      this.#running = message.tasks.map(({ task_id: id }) => id);
      // One that is `ambient` is no work of the agent's, as the SDK says.
      return [{ type: 'commands_changed', areRunning: message.tasks.some(({ ambient }) => ambient !== true) }];
    }
    return [];
  }

  /**
   * The ids of the commands that the latest turn started and that still run, to be stopped with it. No subagent: an interrupt ends those
   * by itself, and Claude would start a turn of its own on hearing that one was stopped.
   */
  ofTurn(): string[] {
    return this.#running.filter((id) => !this.#fromEarlierTurns.has(id) && !this.#subagents.has(id));
  }
}
