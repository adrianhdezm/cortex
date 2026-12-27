import { describe, expect, it, vi } from 'vitest';

import { type HarnessSettings, harnessesFrom } from '../../../../src/harness/adapters/harness.factory.ts';
import { TOOL_FOLDERS } from '../../../../src/harness/harness.constants.ts';
import { isWithin } from '../../../../src/platform/lib/is-within.ts';

const settings: HarnessSettings = {
  appFiles: ['/srv/cortex/.env'],
  threadFolders: ['/srv/cortex/data/threads'],
  gitFiles: [],
  harnessHome: { claude: '/srv/cortex/data/harnesses/claude', codex: '/srv/cortex/data/harnesses/codex' },
  readableDirs: [],
  claude: { apiKey: 'a-key', authToken: undefined, baseUrl: undefined, defaultModel: undefined },
  codex: { apiKey: undefined, gateway: undefined, defaultModel: undefined },
  defaultHarness: undefined
};

describe('harness.factory', () => {
  it.each([
    '.ssh/id_ed25519',
    '.git-credentials',
    '.netrc',
    '.npmrc',
    '.cargo/credentials.toml',
    '.config/gh/hosts.yml',
    '.config/git/credentials',
    '.config/mise/github_tokens.toml',
    '.config/pnpm/rc',
    '.local/share/uv/credentials/credentials.toml',
    '.m2/settings.xml'
  ])('has no login in what every agent reads of the home folder: %s', (login) => {
    expect(TOOL_FOLDERS.filter((folder) => isWithin(`/home/me/${login}`, [`/home/me/${folder}`]))).toEqual([]);
  });

  it.each([
    ['a folder with something of the app in it', '/srv', '/srv/cortex/.env'],
    ['a folder of another thread', '/srv/cortex/data/threads/a', '/srv/cortex/data/threads'],
    ['the transcripts', '/srv/cortex/data/harnesses/claude/projects', '/srv/cortex/data/harnesses/claude']
  ])('refuses to let agents read %s', (_case, folder, held) => {
    expect(() => harnessesFrom({ ...settings, readableDirs: [folder] })).toThrow(
      `READABLE_DIRS has ${folder}, which would let agents read what Cortex keeps in ${held}`
    );
  });

  it('takes a folder beside those', () => {
    // The harness of Claude sets it: this has it put back.
    vi.stubEnv('CLAUDE_CONFIG_DIR', '');

    expect(harnessesFrom({ ...settings, readableDirs: ['/srv/fonts'] }).harnesses.size).toBe(2);
    vi.unstubAllEnvs();
  });
});
