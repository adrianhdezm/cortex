import { sendTo, setup } from 'xstate';

import type { HarnessService } from '../../harness/harness.service.ts';
import { machineTypes } from '../../platform/lib/machine-types.ts';
import { logger } from '../../platform/logger.ts';
import { COMPANION_TIMEOUT_MS } from '../thread.constants.ts';
import type { CompanionCommand, CompanionInput, CompanionReport, CompanionServices } from './companion.context.ts';
import { askingFor } from './companion.utils.ts';

/** What a companion machine is given when it is made. */
export interface CompanionMachineOptions extends CompanionServices {
  readonly harnesses: HarnessService;
}

export type CompanionMachine = ReturnType<typeof createCompanionMachine>;

/**
 * The companion of one thread, which does small things beside its agent, with a small model: it names the thread by its first message,
 * and suggests what the user may say after a turn. Each goes on by itself, so that a slow title holds up no suggestion.
 *
 * It never talks to the agent and saves nothing, only tells the thread what it found. A question that is not answered, or not in time,
 * is let go: the thread goes on as it is, and asks again with a later turn.
 */
export function createCompanionMachine({ titles, suggestions, harnesses }: CompanionMachineOptions) {
  return setup({
    types: machineTypes<{ input: CompanionInput; context: CompanionInput; events: CompanionCommand }>(),
    actors: {
      naming: askingFor((threadId) => titles.question(threadId), harnesses),
      suggesting: askingFor((threadId) => suggestions.question(threadId), harnesses)
    },
    guards: { hasAnswer: (_, { answer }: { readonly answer: string }) => answer.trim() !== '' },
    delays: { ANSWER_TIMEOUT: COMPANION_TIMEOUT_MS },
    actions: {
      sendReport: sendTo(
        ({ context }) => context.parent,
        (_, report: CompanionReport) => report
      ),
      logFailure: ({ context }, { error }: { readonly error: unknown }) => {
        logger.warn({ err: error, threadId: context.threadId }, 'companion got no answer');
      },
      logTimeout: ({ context }) => {
        logger.warn({ threadId: context.threadId }, 'companion got no answer in time');
      }
    }
  }).createMachine({
    id: 'companion',
    context: ({ input }) => input,
    type: 'parallel',
    states: {
      naming: {
        initial: 'idle',
        states: {
          idle: { on: { name: 'asking' } },
          // Leaving the state ends the question, and the process that asks it.
          asking: {
            invoke: {
              src: 'naming',
              input: ({ context }) => ({ threadId: context.threadId }),
              onDone: [
                {
                  guard: { type: 'hasAnswer', params: ({ event }) => ({ answer: event.output }) },
                  target: 'idle',
                  actions: { type: 'sendReport', params: ({ event }) => ({ type: 'title_found' as const, answer: event.output }) }
                },
                { target: 'idle' }
              ],
              onError: { target: 'idle', actions: { type: 'logFailure', params: ({ event }) => ({ error: event.error }) } }
            },
            after: { ANSWER_TIMEOUT: { target: 'idle', actions: 'logTimeout' } }
          }
        }
      },
      suggesting: {
        // For the turn that ended last, whatever is asked now. Never with `reenter`: from here it starts both regions anew, and ends the
        // question for a name.
        on: { suggest: '.asking', forget_suggestion: '.idle' },
        initial: 'idle',
        states: {
          idle: {},
          // Leaving the state ends the question, and the process that asks it.
          asking: {
            invoke: {
              src: 'suggesting',
              input: ({ context }) => ({ threadId: context.threadId }),
              onDone: [
                {
                  guard: { type: 'hasAnswer', params: ({ event }) => ({ answer: event.output }) },
                  target: 'idle',
                  actions: { type: 'sendReport', params: ({ event }) => ({ type: 'prompt_found' as const, answer: event.output }) }
                },
                { target: 'idle' }
              ],
              onError: { target: 'idle', actions: { type: 'logFailure', params: ({ event }) => ({ error: event.error }) } }
            },
            after: { ANSWER_TIMEOUT: { target: 'idle', actions: 'logTimeout' } }
          }
        }
      }
    }
  });
}
