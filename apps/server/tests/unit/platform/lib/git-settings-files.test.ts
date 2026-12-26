import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { gitSettingsFiles } from '../../../../src/platform/lib/git-settings-files.ts';

describe('git-settings-files', () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(path.join(tmpdir(), 'git-settings-files-test-'));
    // Those of whoever runs the tests are elsewhere.
    vi.stubEnv('GIT_CONFIG_GLOBAL', undefined);
    vi.stubEnv('XDG_CONFIG_HOME', undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true });
  });

  it('finds the settings, what they include, also on a condition, and the files they name', async () => {
    mkdirSync(path.join(home, 'dotfiles'));
    writeFileSync(
      path.join(home, '.gitconfig'),
      '[include]\n\tpath = dotfiles/git\n[includeIf "gitdir:~/work/"]\n\tpath = ~/.gitconfig-work\n[user]\n\tname = file:Someone\n'
    );
    writeFileSync(path.join(home, 'dotfiles/git'), '[core]\n\texcludesFile = ~/.gitignore_global\n');

    const files = await gitSettingsFiles(home);

    expect(files.sort()).toEqual(
      ['.gitconfig', '.gitconfig-work', '.gitignore_global', 'dotfiles/git'].map((file) => path.join(home, file))
    );
  });

  it('finds none where there are no settings', async () => {
    expect(await gitSettingsFiles(home)).toEqual([]);
  });
});
