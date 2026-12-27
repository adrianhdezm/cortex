import type { ActorRef, Snapshot } from 'xstate';

import type { PromptSuggestionService } from '../prompt-suggestion.service.ts';
import type { ThreadTitleService } from '../thread-title.service.ts';
import type { ThreadContext } from './thread.context.ts';

/** What says what a companion asks a model, and reads and saves what came of it: one for each thing it does. */
export interface CompanionServices {
  readonly titles: ThreadTitleService;
  readonly suggestions: PromptSuggestionService;
}

/**
 * What a companion tells the thread it is started by: what a model answered when it was asked for a title, or for what the user may
 * say next. It is still to be read as one.
 */
export type CompanionReport =
  { readonly type: 'title_found'; readonly answer: string } | { readonly type: 'prompt_found'; readonly answer: string };

/** The actor a companion reports to: whatever takes what it tells, as its thread does. */
export type CompanionParent = ActorRef<Snapshot<unknown>, CompanionReport>;

/** What the machine of a companion is started with, and all it holds: its thread, and the actor it reports to. */
export interface CompanionInput extends Pick<ThreadContext, 'threadId'> {
  readonly parent: CompanionParent;
}

/**
 * What a companion is told by its thread: to look for a better title, when the thread has none but the start of its first message; to
 * suggest what the user may say next; and that this is void, as another turn has begun.
 */
export interface CompanionCommand {
  readonly type: 'name' | 'suggest' | 'forget_suggestion';
}
