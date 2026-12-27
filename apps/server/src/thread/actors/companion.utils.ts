import { fromPromise } from 'xstate';

import type { HarnessService } from '../../harness/harness.service.ts';
import type { CompanionTask } from '../thread-title.service.ts';
import type { CompanionInput } from './companion.context.ts';

/**
 * Has a model do something for the thread, which `taskOf` says as it starts: the answer is empty when there is nothing to do, or no
 * model answered. Stopping it ends the model's process.
 */
export function askingFor(taskOf: (threadId: string) => CompanionTask | null, harnesses: HarnessService) {
  return fromPromise(async ({ input, signal }: { readonly input: Pick<CompanionInput, 'threadId'>; readonly signal: AbortSignal }) => {
    const task = taskOf(input.threadId);
    return task === null ? '' : harnesses.ask(task.harness, task.question, signal);
  });
}
