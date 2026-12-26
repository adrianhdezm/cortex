import type { ServerNotification } from './generated/ServerNotification.ts';

/** A turn of a subagent, in the thread it has of its own. */
export interface SubagentTurn {
  readonly threadId: string;
  readonly turnId: string;
  /** The turn of the query's own thread it was started for, also when another subagent started it. */
  readonly rootTurnId: string | null;
  readonly isOver: boolean;
}

/**
 * The turns of the subagents, from the app server's notifications, and which turn of the query's own thread each works for: the one it
 * was started for, and any later one that writes to the subagent while it is still on it, which Codex adds to that same turn.
 */
export class SubagentTurns {
  #ownThreadId: string | undefined;
  readonly #turns = new Map<string, SubagentTurn>();
  /** The turns that a later turn of the query's own thread wrote to, by that one's id. */
  readonly #writtenTo = new Map<string, Set<string>>();

  /** Says which thread is the query's own, once it is open: no subagent has begun by then. */
  follow(ownThreadId: string): void {
    this.#ownThreadId = ownThreadId;
  }

  observe(notification: ServerNotification): void {
    if (notification.method === 'turn/started' || notification.method === 'turn/completed') {
      const { threadId, turn } = notification.params;
      if (threadId !== this.#ownThreadId) {
        const isOver = notification.method === 'turn/completed';
        this.#turns.set(turn.id, { threadId, turnId: turn.id, rootTurnId: turn.rootTurnId, isOver });
      }
    } else if (notification.method === 'item/completed') {
      const { item, turnId } = notification.params;
      if (item.type === 'subAgentActivity' && item.kind === 'interacted') {
        this.#addWrittenTo(this.rootOf(turnId), item.agentThreadId);
      }
    }
  }

  /** The turn of the query's own thread that a turn belongs to: itself, unless it is a subagent's. */
  rootOf(turnId: string): string {
    return this.#turns.get(turnId)?.rootTurnId ?? turnId;
  }

  /** Those that work for a turn of the query's own thread, also the ones that are over: a command can go on after its turn. */
  workingFor(rootTurnId: string): SubagentTurn[] {
    const writtenTo = this.#writtenTo.get(rootTurnId);
    return [...this.#turns.values()].filter((turn) => turn.rootTurnId === rootTurnId || writtenTo?.has(turn.turnId) === true);
  }

  isOver(turnId: string): boolean {
    return this.#turns.get(turnId)?.isOver === true;
  }

  #addWrittenTo(rootTurnId: string, threadId: string): void {
    const underWay = [...this.#turns.values()].filter((turn) => turn.threadId === threadId && !turn.isOver);
    const known = this.#writtenTo.get(rootTurnId) ?? [];
    this.#writtenTo.set(rootTurnId, new Set([...known, ...underWay.map(({ turnId }) => turnId)]));
  }
}
