import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CodexHarness } from '../../../../../src/harness/adapters/codex/codex-harness.ts';

const FAKE_CODEX = fileURLToPath(import.meta.resolve('@cortex/codex-agent/fake-codex'));

/** Those the permissions of a session name, which Codex's sandbox would hold the place of with empty files. */
const FOLDERS = ['sessions', 'shell_snapshots', 'tmp'];

describe('make-home-folders', () => {
  let folder: string;
  let home: string;
  /** Starts a session, and says which of the folders are there by then. */
  const foldersOnceStarted = async () => {
    const profile = { model: 'gpt-6.1-sol', effort: null, instructions: '', skills: [], mcpServers: [] } as const;
    const session = new CodexHarness(home, { codexPath: FAKE_CODEX }).start({ cwd: folder, profile });
    const found = FOLDERS.filter((name) => statSync(path.join(home, name), { throwIfNoEntry: false })?.isDirectory());
    await session.close();
    return found;
  };

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'codex-home-test-'));
    home = path.join(folder, 'codex-home');
    mkdirSync(home);
  });
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('makes them in a new home before Codex runs', async () => {
    expect(await foldersOnceStarted()).toEqual(FOLDERS);
  });

  it('makes them in place of the empty files that a killed sandbox left', async () => {
    for (const name of FOLDERS) {
      writeFileSync(path.join(home, name), '');
    }

    expect(await foldersOnceStarted()).toEqual(FOLDERS);
  });

  it('keeps what is in them', async () => {
    mkdirSync(path.join(home, 'sessions'));
    writeFileSync(path.join(home, 'sessions', 'transcript'), 'said');

    await foldersOnceStarted();

    expect(statSync(path.join(home, 'sessions', 'transcript')).size).toBe(4);
  });
});
