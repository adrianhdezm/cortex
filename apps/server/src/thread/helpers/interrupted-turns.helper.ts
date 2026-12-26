import { NO_TOKENS } from '../../harness/harness.constants.ts';
import type { ThreadDaos } from '../storage/thread-daos.factory.ts';

/**
 * Ends, as `interrupted`, each turn that was under way when the server stopped: no agent runs it any longer. The thread then has news
 * nobody has seen.
 */
export function endInterruptedTurns({ threadDao, threadTurnDao }: ThreadDaos): void {
  for (const { id } of threadDao.listWithActiveTurn()) {
    threadTurnDao.create({ threadId: id, outcome: 'interrupted', durationMs: 0, ...NO_TOKENS });
    threadDao.update({ id, lastFinishedAt: new Date() });
  }
}
