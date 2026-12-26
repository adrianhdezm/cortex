import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { gitCommonFolder } from '../../../../src/platform/lib/git-common-folder.ts';

describe('git-common-folder', () => {
  let root: string;
  beforeEach(() => {
    root = realpathSync(mkdtempSync(path.join(tmpdir(), 'git-common-folder-test-')));
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-C', path.join(root, 'api'), ...args]);
    execFileSync('git', ['init', '--quiet', path.join(root, 'api')]);
    git('commit', '--quiet', '--allow-empty', '-m', 'Begin');
    git('worktree', 'add', '--quiet', path.join(root, 'other'));
  });
  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it.each([
    ['of a repository', 'api', 'api/.git'],
    ['of a worktree, which is that of its repository', 'other', 'api/.git'],
    ['of a folder that is none, which has none', '.', undefined]
  ])('finds the one %s', (_case, folder, expected) => {
    expect(gitCommonFolder(path.join(root, folder))).toBe(expected && path.join(root, expected));
  });
});
