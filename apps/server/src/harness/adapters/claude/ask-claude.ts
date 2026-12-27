import { type SDKAssistantMessageError, query } from '@anthropic-ai/claude-agent-sdk';
import { tmpdir } from 'node:os';

import { effortOn } from '@cortex/protocol';

import { QUESTION_EFFORT } from '../../harness.constants.ts';
import type { ModelAnswer, ModelQuestion } from '../../harness.interface.ts';
import { CLAUDE_VARIABLES } from './claude.constants.ts';

/**
 * Asks Claude one question, in a process of the Agent SDK's that ends with the answer. Without tools it runs in no sandbox: there is
 * nothing for one to hold.
 */
export async function askClaude({ model, instructions, content }: ModelQuestion, signal: AbortSignal): Promise<ModelAnswer> {
  signal.throwIfAborted();
  const abortController = new AbortController();
  const abort = (): void => {
    abortController.abort();
  };
  signal.addEventListener('abort', abort, { once: true });
  const effort = effortOn(model, QUESTION_EFFORT);
  const asking = query({
    prompt: content,
    options: {
      abortController,
      // None of a thread's, and one that is always there.
      cwd: tmpdir(),
      model,
      ...(effort === null ? {} : { effort }),
      systemPrompt: instructions,
      // The question is made of what a user wrote: a `/` or an `@` in it is only text.
      verbatimPrompts: true,
      tools: [],
      skills: [],
      permissionMode: 'dontAsk',
      maxTurns: 1,
      persistSession: false,
      // As in a session: nothing of the machine's own Claude Code, nor the connectors of the account.
      settingSources: [],
      strictMcpConfig: true,
      env: { ...process.env, ...CLAUDE_VARIABLES }
    }
  });
  let error: SDKAssistantMessageError | undefined;
  try {
    for await (const message of asking) {
      if (message.type === 'assistant') {
        error = message.error;
      }
      if (message.type === 'result') {
        if (message.subtype === 'success' && !message.is_error) {
          return { type: 'answered', text: message.result };
        }
        const said = message.subtype === 'success' ? message.result : message.errors.join('\n');
        return { type: error === 'model_not_found' ? 'model_missing' : 'failed', message: said };
      }
    }
  } finally {
    signal.removeEventListener('abort', abort);
  }
  signal.throwIfAborted();
  return { type: 'failed', message: 'Claude ended without an answer' };
}
