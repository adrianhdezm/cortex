import type { ServerNotification } from './generated/ServerNotification.ts';

interface Waiter {
  readonly isMet: () => boolean;
  readonly wake: () => void;
}

/** A turn of a thread that a subagent runs in. */
export interface SubagentTurn {
  readonly threadId: string;
  readonly turnId: string;
  /** The turn of the query's own thread it works for, also when another subagent started it. */
  readonly rootTurnId: string | null;
  readonly isOver: boolean;
}

/**
 * Which turn of the thread is under way, from the app server's notifications, and ways to wait for one to begin and for none to be
 * there. A turn can also start unasked, as when a command Codex left running ends.
 *
 * Each subagent has a thread of its own, whose turns the app server tells of too, on the same connection. They are no turns of the
 * query's thread, and can go on after the one they work for.
 */
export class TurnTracker {
  #threadId: string | undefined;
  #active: string | undefined;
  #subagentTurns: readonly SubagentTurn[] = [];
  #isStarting = false;
  /** The last turn that ended, whose `turn/start` can be answered after it has. */
  #lastEnded: string | undefined;
  #waiters: Waiter[] = [];

  /** The turn under way. Codex can interrupt it from its `turn/started` on, and refuses to before. */
  get active(): string | undefined {
    return this.#active;
  }

  /** Says which thread is the query's own, once it is open: none of its turns has begun by then. */
  follow(threadId: string): void {
    this.#threadId = threadId;
  }

  observe(notification: ServerNotification): void {
    if (notification.method !== 'turn/started' && notification.method !== 'turn/completed') {
      return;
    }
    const { threadId, turn } = notification.params;
    const isStart = notification.method === 'turn/started';
    if (threadId !== this.#threadId) {
      this.#subagentTurns = [
        ...this.#subagentTurns.filter(({ turnId }) => turnId !== turn.id),
        { threadId, turnId: turn.id, rootTurnId: turn.rootTurnId, isOver: !isStart }
      ];
      return;
    }
    if (isStart) {
      this.#active = turn.id;
    } else {
      this.#lastEnded = turn.id;
      if (this.#active === turn.id) {
        this.#active = undefined;
      }
    }
    this.#settle();
  }

  /** The turns of the subagents that a turn had work for it, also those that are over: a command can go on after one. */
  subagentTurnsOf(rootTurnId: string): readonly SubagentTurn[] {
    return this.#subagentTurns.filter((turn) => turn.rootTurnId === rootTurnId);
  }

  /** Whether a turn of a subagent has ended. */
  isOver(subagentTurnId: string): boolean {
    return this.#subagentTurns.some(({ turnId, isOver }) => turnId === subagentTurnId && isOver);
  }

  beginStart(): void {
    this.#isStarting = true;
  }

  /** Called once the turn has begun, or cannot. */
  endStart(): void {
    this.#isStarting = false;
    this.#settle();
  }

  /** Settles once the turn has begun, which it also has when it is over. */
  begun(turnId: string): Promise<void> {
    return this.#until(() => this.#active === turnId || this.#lastEnded === turnId);
  }

  /** Settles once no turn is under way or starting. */
  idle(): Promise<void> {
    return this.#until(() => this.#active === undefined && !this.#isStarting);
  }

  #until(isMet: () => boolean): Promise<void> {
    if (isMet()) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.#waiters.push({ isMet, wake: resolve });
    });
  }

  #settle(): void {
    const met = this.#waiters.filter(({ isMet }) => isMet());
    this.#waiters = this.#waiters.filter((waiter) => !met.includes(waiter));
    for (const { wake } of met) {
      wake();
    }
  }
}
