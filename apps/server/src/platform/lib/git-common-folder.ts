import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * The folder git keeps a repository in, which all of its worktrees share: `.git`, or where that leads for a worktree or a submodule.
 * Nothing for a folder that is no repository, or is not there.
 */
export function gitCommonFolder(repository: string): string | undefined {
  const place = path.join(repository, '.git');
  if (!existsSync(place)) {
    return undefined;
  }
  if (statSync(place).isDirectory()) {
    return place;
  }
  const [, written = ''] = /^gitdir: (.+)$/m.exec(readFileSync(place, 'utf8')) ?? [];
  const own = path.resolve(repository, written);
  const common = path.join(own, 'commondir');
  return existsSync(common) ? path.resolve(own, readFileSync(common, 'utf8').trim()) : own;
}
