import type { ServerNotification } from './generated/ServerNotification.ts';

/** A turn of a subagent, in the thread it has of its own. */
export interface SubagentTurn {
  readonly threadId: string;
  readonly turnId: string;
  readonly isOver: boolean;
}

/**
 * The turns of the subagents, from the app server's notifications, and which turns of the query's own thread each works for: the one
 * it was started for, and any later one that writes to the subagent while it is still on it, which Codex adds to that same turn.
 *
 * Codex names only the first, and gives it on: what a subagent of an earlier turn starts is said to be for that one, whoever wrote to
 * it since. So this follows who wrote to whom.
 */
export class SubagentTurns {
  #ownThreadId: string | undefined;
  readonly #turns = new Map<string, SubagentTurn>();
  /** The turns of the query's own thread that each turn of a subagent works for, by that one's id. The first is the one Codex names. */
  readonly #roots = new Map<string, Set<string>>();
  /** The threads of the subagents that each subagent started, by its thread. */
  readonly #started = new Map<string, Set<string>>();
  /** The turns that wrote to a subagent that was on none, by its thread: its next turn is what comes of it. */
  readonly #writers = new Map<string, Set<string>>();

  /** Says which thread is the query's own, once it is open: no subagent has begun by then. */
  follow(ownThreadId: string): void {
    this.#ownThreadId = ownThreadId;
  }

  observe(notification: ServerNotification): void {
    if (notification.method === 'turn/started' || notification.method === 'turn/completed') {
      const { threadId, turn } = notification.params;
      if (threadId !== this.#ownThreadId) {
        this.#turns.set(turn.id, { threadId, turnId: turn.id, isOver: notification.method === 'turn/completed' });
        this.#addRoots(turn.id, turn.rootTurnId === null ? [] : [turn.rootTurnId]);
        this.#takeWriters(threadId, turn.id, turn.rootTurnId);
      }
    } else if (notification.method === 'item/started' || notification.method === 'item/completed') {
      // From its start on: one that a stop cuts off is not said to complete, and the subagent has the message all the same.
      const { item, threadId, turnId } = notification.params;
      if (item.type === 'subAgentActivity' && (item.kind === 'started' || item.kind === 'interacted')) {
        if (item.kind === 'started') {
          this.#started.set(threadId, new Set([...(this.#started.get(threadId) ?? []), item.agentThreadId]));
        }
        this.#putToWork(item.agentThreadId, turnId);
      }
    }
  }

  /** The turns of the query's own thread that a turn works for: only itself, unless it is a subagent's. */
  rootsOf(turnId: string): readonly string[] {
    return [...(this.#roots.get(turnId) ?? [turnId])];
  }

  /** Those that work for a turn of the query's own thread, also the ones that are over: a command can go on after its turn. */
  workingFor(rootTurnId: string): SubagentTurn[] {
    return [...this.#turns.values()].filter(({ turnId }) => this.#roots.get(turnId)?.has(rootTurnId) === true);
  }

  isOver(turnId: string): boolean {
    return this.#turns.get(turnId)?.isOver === true;
  }

  #addRoots(turnId: string, roots: readonly string[]): void {
    this.#roots.set(turnId, new Set([...(this.#roots.get(turnId) ?? []), ...roots]));
  }

  /** Has what a subagent is on work for what the writer works for too, with the subagents it started: they work for it alone. */
  #putToWork(threadId: string, writerTurnId: string): void {
    const underWay = [...this.#turns.values()].filter((turn) => turn.threadId === threadId && !turn.isOver);
    if (underWay.length === 0) {
      this.#writers.set(threadId, new Set([...(this.#writers.get(threadId) ?? []), writerTurnId]));
      return;
    }
    for (const { turnId } of underWay) {
      this.#addRoots(turnId, this.rootsOf(writerTurnId));
    }
    for (const started of this.#started.get(threadId) ?? []) {
      this.#putToWork(started, writerTurnId);
    }
  }

  /** The turn that begins is what the writers asked for only when Codex names the same turn for both: a message alone begins none. */
  #takeWriters(threadId: string, turnId: string, rootTurnId: string | null): void {
    for (const writer of this.#writers.get(threadId) ?? []) {
      const roots = this.rootsOf(writer);
      if (roots[0] === rootTurnId) {
        this.#addRoots(turnId, roots);
      }
    }
    this.#writers.delete(threadId);
  }
}
