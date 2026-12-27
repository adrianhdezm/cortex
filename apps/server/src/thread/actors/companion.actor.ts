import { sendTo, setup } from 'xstate';

import type { HarnessService } from '../../harness/harness.service.ts';
import { machineTypes } from '../../platform/lib/machine-types.ts';
import { logger } from '../../platform/logger.ts';
import type { ThreadTitleService } from '../thread-title.service.ts';
import { COMPANION_TIMEOUT_MS } from '../thread.constants.ts';
import type { CompanionCommand, CompanionInput } from './companion.context.ts';
import { namingWith } from './companion.utils.ts';

/** What a companion machine is given when it is made. */
export interface CompanionMachineOptions {
  readonly titles: ThreadTitleService;
  readonly harnesses: HarnessService;
}

export type CompanionMachine = ReturnType<typeof createCompanionMachine>;

/**
 * The companion of one thread, which does small things beside its agent, with a small model: it names the thread by its first message.
 * It never talks to the agent and saves nothing, only tells the thread what it found. One question is asked at a time, and one that is
 * not answered, or not in time, is let go: the thread goes on as it is, and asks again with its next turn.
 */
export function createCompanionMachine({ titles, harnesses }: CompanionMachineOptions) {
  return setup({
    types: machineTypes<{ input: CompanionInput; context: CompanionInput; events: CompanionCommand }>(),
    actors: { naming: namingWith(titles, harnesses) },
    guards: { hasAnswer: (_, { answer }: { readonly answer: string }) => answer.trim() !== '' },
    delays: { ANSWER_TIMEOUT: COMPANION_TIMEOUT_MS },
    actions: {
      sendTitle: sendTo(
        ({ context }) => context.parent,
        (_, { answer }: { readonly answer: string }) => ({ type: 'title_found' as const, answer })
      ),
      logFailure: ({ context }, { error }: { readonly error: unknown }) => {
        logger.warn({ err: error, threadId: context.threadId }, 'thread not named');
      },
      logTimeout: ({ context }) => {
        logger.warn({ threadId: context.threadId }, 'thread not named in time');
      }
    }
  }).createMachine({
    id: 'companion',
    context: ({ input }) => input,
    initial: 'idle',
    states: {
      idle: { on: { name: 'naming' } },
      // Leaving the state ends the question, and the process that asks it.
      naming: {
        invoke: {
          src: 'naming',
          input: ({ context }) => ({ threadId: context.threadId }),
          onDone: [
            {
              guard: { type: 'hasAnswer', params: ({ event }) => ({ answer: event.output }) },
              target: 'idle',
              actions: { type: 'sendTitle', params: ({ event }) => ({ answer: event.output }) }
            },
            { target: 'idle' }
          ],
          onError: { target: 'idle', actions: { type: 'logFailure', params: ({ event }) => ({ error: event.error }) } }
        },
        after: { ANSWER_TIMEOUT: { target: 'idle', actions: 'logTimeout' } }
      }
    }
  });
}
