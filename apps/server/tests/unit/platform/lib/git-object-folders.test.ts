import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { gitObjectFolders } from '../../../../src/platform/lib/git-object-folders.ts';

describe('git-object-folders', () => {
  let root: string;
  const at = (...steps: string[]) => path.join(root, ...steps);
  beforeEach(() => {
    root = realpathSync(mkdtempSync(path.join(tmpdir(), 'git-object-folders-test-')));
    execFileSync('git', ['init', '--quiet', at('one')]);
    execFileSync('git', ['clone', '--quiet', '--shared', at('one'), at('two')], { stdio: 'ignore' });
    execFileSync('git', ['clone', '--quiet', '--shared', at('two'), at('three')], { stdio: 'ignore' });
  });
  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it('finds what a repository borrows from, and what that borrows from', () => {
    expect(gitObjectFolders(at('three/.git')).sort()).toEqual([at('one/.git/objects'), at('two/.git/objects')]);
    expect(gitObjectFolders(at('one/.git'))).toEqual([]);
  });

  it('ends when two borrow from each other', () => {
    writeFileSync(at('one/.git/objects/info/alternates'), `${at('two/.git/objects')}\n`);

    expect(gitObjectFolders(at('two/.git')).sort()).toEqual([at('one/.git/objects'), at('two/.git/objects')]);
  });
});
