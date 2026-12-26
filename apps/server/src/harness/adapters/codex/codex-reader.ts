import { z } from 'zod';

import type { CodexEvent, Thread, Turn } from '@cortex/codex-agent';
import { type TokenUsage, tokenUsageSchema } from '@cortex/protocol';

import { NO_TOKENS } from '../../harness.constants.ts';
import type { HarnessEvent } from '../../harness.interface.ts';
import { sumTokens } from '../../helpers/token-sum.helper.ts';
import { type SavedTokens, savedTokensSchema, tokensSince } from '../../helpers/token-usage.helper.ts';
import { CodexItemReader } from './codex-item-reader.ts';
import { OUTCOME } from './codex.constants.ts';

/**
 * What a Codex session leaves to continue it: the id of its Codex thread, and the tokens the thread took so far, which Codex goes on
 * counting from. `lastTurnId` is where it was when its last turn ended, Codex's id of that turn: a later session can go back to there.
 * `skillsNote` is what the thread was told last of its agent's skills, when it was told of some: a later session tells it again only
 * when that has changed. `subagentTokens` is what subagents took since its last turn ended, for the next end of one to count, and
 * `subagentTotals` what each took in all, by its thread.
 */
export const codexResumeDataSchema = z.object({
  threadId: z.string().min(1),
  tokensSoFar: savedTokensSchema,
  lastTurnId: z.string().min(1).optional(),
  skillsNote: z.string().min(1).optional(),
  subagentTokens: tokenUsageSchema.optional(),
  subagentTotals: z.record(z.string(), tokenUsageSchema).optional()
});
export type CodexResumeData = z.infer<typeof codexResumeDataSchema>;

/**
 * Reads the events of one Codex session, across its turns, each reduced to what a thread shows of it. `resumed` is the thread the
 * session asked to continue: one with another id is a fork of it, which goes on from one of its turns with the tokens it had by then,
 * or has started in its place, as Codex no longer had it. Codex gives the tokens of the thread so far as it goes, and each turn is
 * given what it added, however it ended.
 *
 * A subagent runs in a thread of its own, whose events come among these. None of what it says and does is the thread's, as with
 * Claude, but for the tokens it takes, which Codex's count of the thread leaves out: they are added to the turn under way, or to the
 * next one when Codex says of them only once that has ended, as with a subagent that goes on after it or was stopped with it.
 *
 * `skillsNote` is what the session tells its thread of the agent's skills, which what continues it says from then on.
 */
export class CodexEventReader {
  readonly #skillsNote: string;
  #threadId: string | undefined;
  #lastTurnId: string | undefined;
  #tokensSoFar: SavedTokens;
  #latestTotal: SavedTokens;
  /** What subagents took since the last turn ended. */
  #subagentTokens: TokenUsage;
  /** What Codex last said that each subagent took so far, by its thread. */
  readonly #subagentTotals = new Map<string, TokenUsage>();
  /** The same, as the session before this one left it. */
  readonly #earlierTotals: Readonly<Record<string, TokenUsage>>;
  #turnStartedAt = Date.now();
  #items = new CodexItemReader();
  /** The turns that are over. Codex still says when a command that one left running ends, which is part of no turn by then. */
  readonly #endedTurns = new Set<string>();

  constructor(resumed?: CodexResumeData, skillsNote = '') {
    this.#skillsNote = skillsNote;
    this.#threadId = resumed?.threadId;
    this.#lastTurnId = resumed?.lastTurnId;
    this.#tokensSoFar = resumed?.tokensSoFar ?? NO_TOKENS;
    this.#latestTotal = this.#tokensSoFar;
    this.#subagentTokens = resumed?.subagentTokens ?? NO_TOKENS;
    this.#earlierTotals = resumed?.subagentTotals ?? {};
  }

  read(event: CodexEvent): HarnessEvent[] {
    if ('threadId' in event.params && event.params.threadId !== this.#threadId) {
      return this.#readSubagent(event);
    }
    switch (event.method) {
      case 'query/started':
        return this.#readThreadStarted(event.params.thread, event.params.resumeError !== null);
      case 'turn/started':
        this.#turnStartedAt = Date.now();
        // A stopped turn leaves items that never completed.
        this.#items = new CodexItemReader();
        return [{ type: 'turn_started' }];
      case 'item/started':
        return this.#endedTurns.has(event.params.turnId) ? [] : this.#items.started(event.params.item);
      case 'item/agentMessage/delta':
        return this.#endedTurns.has(event.params.turnId) ? [] : this.#items.delta(event.params.itemId, event.params.delta);
      case 'item/completed':
        return this.#endedTurns.has(event.params.turnId) ? [] : this.#items.completed(event.params.item);
      case 'thread/tokenUsage/updated': {
        // The tokens of the thread so far; the input counts the parts read from the cache and written to it too, as ours does.
        this.#latestTotal = tokenUsageSchema.parse(event.params.tokenUsage.total);
        return [];
      }
      case 'turn/completed':
        this.#endedTurns.add(event.params.turn.id);
        this.#lastTurnId = event.params.turn.id;
        return this.#readTurnCompleted(event.params.turn);
      case 'error':
        // Codex says so each time it tries again; the last failure ends the turn, which says why.
        return event.params.willRetry ? [{ type: 'trouble', message: event.params.error.message }] : [];
      default:
        return [];
    }
  }

  /** Reads an event of another thread than the session's: only the tokens it took are for that one. */
  #readSubagent(event: CodexEvent): HarnessEvent[] {
    if (event.method !== 'thread/tokenUsage/updated') {
      return [];
    }
    const { threadId, tokenUsage } = event.params;
    const total = tokenUsageSchema.parse(tokenUsage.total);
    // By its total: Codex says the same again as it compacts a thread, and `last` twice then.
    const before = this.#subagentTotals.get(threadId) ?? this.#totalBefore(threadId, total, tokenUsage.last);
    this.#subagentTotals.set(threadId, total);
    this.#subagentTokens = sumTokens(this.#subagentTokens, tokensSince(before, total));
    // Kept at once: they may come after the turn, and one that is cut off by a crash says no more of them.
    return this.#threadId === undefined ? [] : [this.#resumableFrom(this.#threadId)];
  }

  /**
   * What a subagent had taken before the first that this session hears of it. When that says just what the session before left, it is
   * said again, and nothing was taken. It is not counted from there else: the turns between can have been taken back.
   */
  #totalBefore(threadId: string, total: TokenUsage, last: TokenUsage): TokenUsage {
    const earlier = this.#earlierTotals[threadId];
    const isSaidAgain = earlier?.inputTokens === total.inputTokens && earlier.outputTokens === total.outputTokens;
    return isSaidAgain ? total : tokensSince(last, total);
  }

  #resumableFrom(id: string): HarnessEvent {
    const lastTurnId = this.#lastTurnId;
    const subagentTotals = { ...this.#earlierTotals, ...Object.fromEntries(this.#subagentTotals) };
    const data = {
      threadId: id,
      tokensSoFar: this.#tokensSoFar,
      ...(lastTurnId === undefined ? {} : { lastTurnId }),
      ...(this.#skillsNote === '' ? {} : { skillsNote: this.#skillsNote }),
      ...(this.#subagentTokens === NO_TOKENS ? {} : { subagentTokens: this.#subagentTokens }),
      ...(Object.keys(subagentTotals).length === 0 ? {} : { subagentTotals })
    };
    return { type: 'session_resumable', state: { harness: 'codex', data } };
  }

  #readThreadStarted({ id, forkedFromId }: Pick<Thread, 'id' | 'forkedFromId'>, wasLost: boolean): HarnessEvent[] {
    if (id === this.#threadId && !wasLost) {
      return [];
    }
    // A fork of the thread to continue goes on where that one was, and counts from there; any other thread begins.
    const isFork = !wasLost && this.#threadId !== undefined && forkedFromId === this.#threadId;
    this.#threadId = id;
    if (!isFork) {
      this.#lastTurnId = undefined;
      this.#tokensSoFar = NO_TOKENS;
      this.#latestTotal = NO_TOKENS;
    }
    const resumable = this.#resumableFrom(id);
    return wasLost ? [{ type: 'session_reset' }, resumable] : [resumable];
  }

  /** Why a turn failed comes as the last thing said, as Claude gives it: so it is kept with the thread. */
  #readTurnCompleted({ status, error }: Turn): HarnessEvent[] {
    const tokens = sumTokens(tokensSince(this.#tokensSoFar, this.#latestTotal), this.#subagentTokens);
    this.#tokensSoFar = this.#latestTotal;
    this.#subagentTokens = NO_TOKENS;
    const outcome = status === 'inProgress' ? 'completed' : OUTCOME[status];
    const reason: HarnessEvent[] =
      outcome === 'failed' && error && error.message.trim() !== '' ? [{ type: 'text', text: error.message }] : [];
    const resumable = this.#threadId === undefined ? [] : [this.#resumableFrom(this.#threadId)];
    const ended: HarnessEvent = {
      type: 'turn_ended',
      turn: { outcome, durationMs: Date.now() - this.#turnStartedAt, ...tokens }
    };
    return [...this.#items.unfinished(), ...reason, ...resumable, ended];
  }
}
