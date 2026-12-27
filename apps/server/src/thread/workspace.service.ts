import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';

import { toSkillFolder } from './helpers/skill-folder.helper.ts';
import type { ThreadSkillModel } from './storage/thread-skill.schema.ts';
import { FILES_FOLDER, SKILLS_FOLDER, SKILLS_PLUGIN, THREAD_ID_PATTERN, WORKSPACE_FOLDER } from './thread.constants.ts';

/**
 * What each thread has on the disk, in one folder named for its id: `workspace/`, which its agent works in, and beside it `files/` and
 * `skills/`, which the agent reads and cannot change.
 */
export interface Workspace {
  /** The folder a thread works in, made when it is not there yet. It never changes: an agent is kept by where it worked. */
  open(threadId: string): string;
  /**
   * Lays out the skills of a thread in a folder of their own, in place of what was there, and says where: each in
   * `skills/<name>/`, with its `SKILL.md` and its files. Nothing when the thread has no skills.
   */
  putSkills(threadId: string, skills: readonly ThreadSkillModel[]): string | undefined;
  /** Where the files are that the user gave a thread, whether or not there are any. */
  filesFolder(threadId: string): string;
  /** The same, made when it is not there yet: a sandbox is told of it before the first file comes. */
  openFiles(threadId: string): string;
  /** The ids of the threads that such a folder is there of, also of ones that are gone. */
  threadsWithFiles(): string[];
  /** Removes all a thread has on the disk, if it has anything. */
  remove(threadId: string): Promise<void>;
}

/** The threads' folders on this machine, in `root`. */
export class WorkspaceService implements Workspace {
  readonly #root: string;

  constructor(root: string) {
    this.#root = root;
  }

  open(threadId: string): string {
    const folder = path.join(this.#folderOf(threadId), WORKSPACE_FOLDER);
    mkdirSync(folder, { recursive: true });
    return folder;
  }

  putSkills(threadId: string, skills: readonly ThreadSkillModel[]): string | undefined {
    const folder = path.join(this.#folderOf(threadId), SKILLS_FOLDER, SKILLS_PLUGIN);
    // Written anew each time: the database has the thread's skills, and this is only how its agent reads them.
    rmSync(folder, { recursive: true, force: true });
    if (skills.length === 0) {
      return undefined;
    }
    const files = toSkillFolder(skills);
    for (const { path: filePath, content } of files) {
      const file = path.join(folder, filePath);
      // What is saved was checked as it came in; a path that leads out all the same is not followed.
      if (!file.startsWith(`${folder}${path.sep}`)) {
        throw new Error(`${filePath} is not in the folder of the thread's skills`);
      }
      mkdirSync(path.dirname(file), { recursive: true });
      // A script says what runs it in its first line, and is then run by its name.
      writeFileSync(file, content, { mode: content.startsWith('#!') ? 0o755 : 0o644 });
    }
    return folder;
  }

  filesFolder(threadId: string): string {
    return path.join(this.#folderOf(threadId), FILES_FOLDER);
  }

  openFiles(threadId: string): string {
    const folder = this.filesFolder(threadId);
    mkdirSync(folder, { recursive: true });
    return folder;
  }

  threadsWithFiles(): string[] {
    const threadIds = existsSync(this.#root) ? readdirSync(this.#root).filter((name) => THREAD_ID_PATTERN.test(name)) : [];
    return threadIds.filter((threadId) => existsSync(this.filesFolder(threadId)));
  }

  async remove(threadId: string): Promise<void> {
    const folder = this.#folderOf(threadId);
    if (!existsSync(folder)) {
      return;
    }
    if (realpathSync(folder) !== path.join(realpathSync(this.#root), threadId)) {
      throw new Error(`${folder} is no thread's folder`);
    }
    // An agent that has just been stopped can still write a last file. A link it made is removed, and not what it leads to.
    await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }

  #folderOf(threadId: string): string {
    if (!THREAD_ID_PATTERN.test(threadId)) {
      throw new Error(`${threadId} is no thread's id`);
    }
    return path.join(this.#root, threadId);
  }
}
