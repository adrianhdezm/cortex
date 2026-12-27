import type { ActorRef, Snapshot } from 'xstate';

import type { ThreadContext } from './thread.context.ts';

/** What a companion tells the thread it is started by: a model named the thread, in words that are still to be read as a title. */
export interface CompanionReport {
  readonly type: 'title_found';
  readonly answer: string;
}

/** The actor a companion reports to: whatever takes what it tells, as its thread does. */
export type CompanionParent = ActorRef<Snapshot<unknown>, CompanionReport>;

/** What the machine of a companion is started with, and all it holds: its thread, and the actor it reports to. */
export interface CompanionInput extends Pick<ThreadContext, 'threadId'> {
  readonly parent: CompanionParent;
}

/** What a companion is asked by its thread: a better title, when the thread has none but the start of its first message. */
export interface CompanionCommand {
  readonly type: 'name';
}
