import { fromPromise } from 'xstate';

import type { HarnessService } from '../../harness/harness.service.ts';
import type { ThreadTitleService } from '../thread-title.service.ts';
import type { CompanionInput } from './companion.context.ts';

/** Asks a model for a title of the thread: empty when it needs none, or no model answered. Stopping it ends the model's process. */
export function namingWith(titles: ThreadTitleService, harnesses: HarnessService) {
  return fromPromise(async ({ input, signal }: { readonly input: Pick<CompanionInput, 'threadId'>; readonly signal: AbortSignal }) => {
    const asked = titles.question(input.threadId);
    return asked === null ? '' : harnesses.ask(asked.harness, asked.question, signal);
  });
}
