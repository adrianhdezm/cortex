import { DEFAULT_TITLE, type HarnessId, type SentMessage } from '@cortex/protocol';

import type { CompanionQuestion, HarnessService } from '../harness/harness.service.ts';
import type { DbClient } from '../platform/database/client.ts';
import { titleFrom, titleFromAnswer, titleQuestion } from './helpers/thread-title.helper.ts';
import { type ThreadDaos, createThreadDaos } from './storage/thread-daos.factory.ts';
import type { CreateThreadMessageInput } from './storage/thread-message.schema.ts';
import { toTurnModel } from './storage/thread.mapper.ts';
import type { ThreadModel } from './storage/thread.schema.ts';
import { TITLE_INSTRUCTIONS } from './thread.constants.ts';

/** Something a companion has a model do for a thread: what is asked, and on which harness. */
export interface CompanionTask {
  readonly harness: HarnessId;
  readonly question: CompanionQuestion;
}

/**
 * The titles threads get by themselves: the start of the first message, then the companion's in its place. One the user gave, which
 * `ThreadService` saves, it leaves alone.
 */
export class ThreadTitleService {
  readonly #daos: ThreadDaos;
  readonly #harnessService: HarnessService;

  constructor(db: DbClient, harnessService: HarnessService) {
    this.#daos = createThreadDaos(db);
    this.#harnessService = harnessService;
  }

  /** Has a thread without a title take it from a message with these files, when that is the user's. */
  takeFrom({ threadId, role, content }: CreateThreadMessageInput, files: SentMessage['files']): void {
    if (role === 'user' && this.#find(threadId)?.titleSource === 'none') {
      this.#daos.threadDao.update({ id: threadId, title: titleFrom({ content, files }), titleSource: 'message' });
    }
  }

  /**
   * What a model is asked for a better title than the start of the first message. `null` for a thread that has another by now, and for
   * one whose first message is only files.
   */
  question(threadId: string): CompanionTask | null {
    const thread = this.#find(threadId);
    if (thread?.titleSource !== 'message') {
      return null;
    }
    const content = this.#daos.threadMessageDao.listByThread({ threadId }).find(({ role }) => role === 'user')?.content ?? '';
    if (content.trim() === '') {
      return null;
    }
    const agentModel = toTurnModel(thread, this.#harnessService.defaultModel(thread.harness));
    const isAnswer = (answer: string): boolean => titleFromAnswer(answer) !== null;
    return {
      harness: thread.harness,
      question: { instructions: TITLE_INSTRUCTIONS, content: titleQuestion(content), agentModel, isAnswer }
    };
  }

  /** Gives the thread the title in what a model answered, unless there is none in it, or the user gave one meanwhile. Whether it has. */
  improve(threadId: string, answer: string): boolean {
    const title = titleFromAnswer(answer);
    if (title === null || this.#find(threadId)?.titleSource !== 'message') {
      return false;
    }
    this.#daos.threadDao.update({ id: threadId, title, titleSource: 'companion' });
    return true;
  }

  /** Takes a title that is from the first message with that message, when that is the one that is taken out: the next first one gives another. */
  forgetFirst(
    { id, title, titleSource }: ThreadModel,
    { isFirst, ...message }: Pick<SentMessage, 'content' | 'files'> & { isFirst: boolean }
  ): void {
    // Of a thread from before the source was kept, what the message gave is known by its words.
    if (isFirst && (titleSource !== 'user' || title === titleFrom(message))) {
      this.#daos.threadDao.update({ id, title: DEFAULT_TITLE, titleSource: 'none' });
    }
  }

  #find(threadId: string): ThreadModel | null {
    return this.#daos.threadDao.get({ id: threadId });
  }
}
