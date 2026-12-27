import type { Workspace } from '../../src/thread/workspace.service.ts';

/** A workspace without a disk. `removed` are the folders it was told to remove. The skills of a thread are where it says, unwritten. */
export function fakeWorkspace(removed: string[] = []): Workspace {
  const folderOf = (threadId: string): string => `/threads/${threadId}/workspace`;
  return {
    open: folderOf,
    putSkills: (threadId, skills) => (skills.length === 0 ? undefined : `/threads/${threadId}/skills/cortex`),
    filesFolder: (threadId) => `/threads/${threadId}/files`,
    openFiles: (threadId) => `/threads/${threadId}/files`,
    threadsWithFiles: () => [],
    remove(threadId) {
      removed.push(folderOf(threadId));
      return Promise.resolve();
    }
  };
}
