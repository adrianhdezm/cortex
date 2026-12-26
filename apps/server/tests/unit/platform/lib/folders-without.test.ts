import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { foldersWithout } from '../../../../src/platform/lib/folders-without.ts';

describe('folders-without', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'folders-without-test-'));
    for (const folder of ['tools', 'app/data', 'app/src']) {
      mkdirSync(path.join(root, folder), { recursive: true });
    }
  });
  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it.each([
    ['the folder when nothing of it is left out', ['../elsewhere'], ['.']],
    ['what is beside the one that is left out, at each step', ['app/data'], ['app/src', 'tools']],
    ['nothing when all of it is left out', ['..'], []]
  ])('gives %s', (_case, left, expected) => {
    const given = foldersWithout(
      root,
      left.map((folder) => path.join(root, folder))
    );

    expect(given.sort()).toEqual(expected.map((folder) => path.join(root, folder)));
  });

  it('follows no link that leads back up, and keeps one that leads elsewhere', () => {
    symlinkSync(root, path.join(root, 'app/current'));
    symlinkSync('.', path.join(root, 'app/self'));
    symlinkSync(path.join(root, 'tools'), path.join(root, 'app/tools'));

    const given = foldersWithout(root, [path.join(root, 'app/data')]);

    expect(given.sort()).toEqual(['app/src', 'app/tools', 'tools'].map((folder) => path.join(root, folder)));
  });
});
