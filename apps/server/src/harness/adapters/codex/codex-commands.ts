import type { CodexEvent } from '@cortex/codex-agent';

import type { CommandsChanged } from '../../harness.interface.ts';

/**
 * Which commands Codex runs, from the events of one session, for whether some were left running once a turn has ended. Codex says when
 * one ends, also after its turn.
 */
export class CodexCommands {
  /** Those that run, by their turn: Codex uses the id of an item again in a later one. */
  readonly #running = new Map<string, Set<string>>();
  #isTurnUnderWay = false;
  #areLeft = false;

  /** Says so when commands are left running that were not, or no longer are. Nothing while a turn is under way, which runs its own. */
  read(event: CodexEvent): CommandsChanged[] {
    switch (event.method) {
      case 'turn/started':
        this.#isTurnUnderWay = true;
        break;
      case 'item/started': {
        const { item, turnId } = event.params;
        if (item.type === 'commandExecution' && item.processId !== null) {
          this.#running.set(turnId, (this.#running.get(turnId) ?? new Set()).add(item.id));
        }
        break;
      }
      case 'item/completed':
        this.#remove(event.params.turnId, event.params.item.id);
        break;
      case 'turn/completed':
        this.#isTurnUnderWay = false;
        if (event.params.turn.status === 'interrupted') {
          // Its commands are ended with it, and Codex may not say so of each.
          this.#running.delete(event.params.turn.id);
        }
        break;
      default:
        return [];
    }
    const areLeft = this.#running.size > 0;
    if (this.#isTurnUnderWay || areLeft === this.#areLeft) {
      return [];
    }
    this.#areLeft = areLeft;
    return [{ type: 'commands_changed', areRunning: areLeft }];
  }

  #remove(turnId: string, itemId: string): void {
    const ofTurn = this.#running.get(turnId);
    ofTurn?.delete(itemId);
    if (ofTurn?.size === 0) {
      this.#running.delete(turnId);
    }
  }
}
