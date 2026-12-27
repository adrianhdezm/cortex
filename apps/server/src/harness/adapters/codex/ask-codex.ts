import { type QueryOptions, query } from '@cortex/codex-agent';
import { effortOn } from '@cortex/protocol';

import { QUESTION_EFFORT } from '../../harness.constants.ts';
import type { ModelAnswer, ModelQuestion } from '../../harness.interface.ts';
import { codexEnvironment } from './codex-environment.ts';
import { QUESTION_CONFIG } from './codex.constants.ts';

/** Where Codex keeps its login, and what it logs in with when that is not there. */
export interface AskCodexOptions extends Pick<QueryOptions, 'apiKey' | 'gateway' | 'codexPath'> {
  readonly home: string;
}

/** Asks a model of Codex's one question, in a thread that Codex keeps nothing of, and with none of its tools that run or change something. */
export async function askCodex(
  { model, instructions, content }: ModelQuestion,
  { home, ...login }: AskCodexOptions,
  signal: AbortSignal
): Promise<ModelAnswer> {
  signal.throwIfAborted();
  const effort = effortOn(model, QUESTION_EFFORT);
  const prompt = (async function* () {
    yield await Promise.resolve(content);
  })();
  const asking = query({
    prompt,
    options: {
      ...login,
      cwd: home,
      model,
      baseInstructions: instructions,
      ephemeral: true,
      sandbox: 'read-only',
      config: { ...QUESTION_CONFIG, ...(effort === null ? {} : { model_reasoning_effort: effort }) },
      env: codexEnvironment(home)
    }
  });
  const abort = (): void => {
    void asking.close();
  };
  signal.addEventListener('abort', abort, { once: true });
  let text = '';
  try {
    for await (const event of asking) {
      // The last one is the answer: a model can say what it is about to do first.
      if (event.method === 'item/completed' && event.params.item.type === 'agentMessage') {
        text = event.params.item.text;
      }
      if (event.method === 'turn/completed') {
        const { error, status } = event.params.turn;
        if (status === 'completed') {
          return { type: 'answered', text };
        }
        const isMissing = error?.codexErrorInfo === 'modelNotFound';
        return { type: isMissing ? 'model_missing' : 'failed', message: error?.message ?? 'Codex ended the turn' };
      }
    }
  } finally {
    signal.removeEventListener('abort', abort);
  }
  signal.throwIfAborted();
  return { type: 'failed', message: 'Codex ended without an answer' };
}
