import type { ServerEvent } from '@cortex/protocol';

import type { HarnessService } from '../harness/harness.service.ts';
import type { DbClient } from '../platform/database/client.ts';
import { suggestionFromAnswer, suggestionQuestion } from './helpers/prompt-suggestion.helper.ts';
import { type ThreadDaos, createThreadDaos } from './storage/thread-daos.factory.ts';
import { toTurnModel } from './storage/thread.mapper.ts';
import type { CompanionTask } from './thread-title.service.ts';
import { SUGGESTION_INSTRUCTIONS } from './thread.constants.ts';

/** What the companion suggests the user says next in a thread. It is void with the next turn, `ThreadService.startTurn`, and with a rewind. */
export class PromptSuggestionService {
  readonly #daos: ThreadDaos;
  readonly #harnessService: HarnessService;

  constructor(db: DbClient, harnessService: HarnessService) {
    this.#daos = createThreadDaos(db);
    this.#harnessService = harnessService;
  }

  /** What a model is asked for a prompt that follows the last reply. `null` when nothing was said since the user's last message. */
  question(threadId: string): CompanionTask | null {
    const thread = this.#daos.threadDao.get({ id: threadId });
    const messages = this.#daos.threadMessageDao.listByThread({ threadId });
    const said = messages.findLast(({ role }) => role === 'user');
    const reply = messages.at(-1);
    if (!thread || !said || reply?.role !== 'assistant') {
      return null;
    }
    const content = suggestionQuestion(said.content, reply.content);
    const agentModel = toTurnModel(thread, this.#harnessService.defaultModel(thread.harness));
    // Whatever the small model says that is no prompt means that none follows: that is not worth asking the agent's model.
    const isAnswer = (answer: string): boolean => answer.trim() !== '';
    return {
      harness: thread.harness,
      question: { instructions: SUGGESTION_INSTRUCTIONS, content, agentModel, isAnswer }
    };
  }

  /** Keeps the prompt in what a model answered, for who opens the thread later, and gives the event that says it. `null` for none. */
  keep(threadId: string, answer: string): Extract<ServerEvent, { type: 'prompt_suggested' }> | null {
    const reply = this.#daos.threadMessageDao.listByThread({ threadId }).at(-1)?.content ?? '';
    const prompt = suggestionFromAnswer(answer, reply);
    if (prompt === null) {
      return null;
    }
    this.#daos.threadDao.update({ id: threadId, suggestedPrompt: prompt });
    return { type: 'prompt_suggested', threadId, prompt };
  }
}
