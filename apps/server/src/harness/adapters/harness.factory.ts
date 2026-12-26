import { homedir } from 'node:os';
import path from 'node:path';

import type { HarnessId, ModelId } from '@cortex/protocol';

import { isWithin } from '../../platform/lib/is-within.ts';
import { logger } from '../../platform/logger.ts';
import type { HarnessConfig } from '../harness.config.ts';
import { TOOL_FOLDERS } from '../harness.constants.ts';
import type { Harness } from '../harness.interface.ts';
import { ClaudeHarness } from './claude/claude-harness.ts';
import { DEFAULT_MODEL as CLAUDE_DEFAULT_MODEL } from './claude/claude.constants.ts';
import { CodexHarness } from './codex/codex-harness.ts';
import { DEFAULT_MODEL as CODEX_DEFAULT_MODEL, SESSIONS_FOLDER } from './codex/codex.constants.ts';

/** What the harnesses are built from: their config, and what `main.ts` knows besides. */
export interface HarnessSettings extends HarnessConfig {
  /** The files of the app that no agent may read. */
  readonly appFiles: readonly string[];
  /** The folders with what the threads have, of which an agent may read only what its session is given. */
  readonly threadFolders: readonly string[];
  /** The files git reads for every repository, wherever they are: agents run it. */
  readonly gitFiles: readonly string[];
}

/** The harnesses there are, whether or not they are logged in, and what they start with unless something else is picked. */
export interface HarnessSet {
  readonly harnesses: ReadonlyMap<HarnessId, Harness>;
  /** The one whose built-in agent a new thread is with, when `.env` names one. */
  readonly defaultHarness: HarnessId | undefined;
  /** The model of an agent that names none, for every harness: one that is not logged in has agents to show too. */
  readonly defaultModels: Readonly<Record<HarnessId, ModelId>>;
}

/**
 * Builds every harness. The SDKs read their credentials themselves; what is given here is for a harness to say how its login stands.
 * Throws when a folder agents are to read has something of the app's in it, which they would then read too.
 */
export function harnessesFrom(settings: HarnessSettings): HarnessSet {
  const { appFiles, threadFolders, gitFiles, harnessHome, readableDirs, claude, codex, defaultHarness } = settings;
  const ofApp = [...appFiles, ...threadFolders, harnessHome.claude, harnessHome.codex];
  for (const folder of readableDirs) {
    const held = ofApp.find((place) => isWithin(place, [folder]) || isWithin(folder, [place]));
    if (held !== undefined) {
      throw new Error(
        `READABLE_DIRS has ${folder}, which would let agents read what Cortex keeps in ${held}. Name the folders beside that instead.`
      );
    }
  }
  const home = homedir();
  const readPaths = [...TOOL_FOLDERS.map((folder) => path.join(home, folder)), ...gitFiles, ...readableDirs];
  // What agents are kept from reading: the files of the app, and what the other harness keeps. Of its own folder Codex needs some
  // to run commands, so only the login and the transcripts in it are private.
  const kept: Record<HarnessId, string[]> = {
    claude: [...appFiles, harnessHome.codex],
    codex: [...appFiles, harnessHome.claude, path.join(harnessHome.codex, 'auth.json'), path.join(harnessHome.codex, SESSIONS_FOLDER)]
  };
  if (codex.gateway !== undefined && codex.apiKey === undefined) {
    logger.warn('Codex is not set up: CODEX_BASE_URL needs a key for the gateway, in OPENAI_API_KEY or CODEX_API_KEY');
  }
  return {
    harnesses: new Map<HarnessId, Harness>([
      [
        'claude',
        new ClaudeHarness(harnessHome.claude, {
          privatePaths: kept.claude,
          closedFolders: [...threadFolders, harnessHome.claude],
          readPaths,
          login: claude
        })
      ],
      [
        'codex',
        new CodexHarness(harnessHome.codex, {
          privatePaths: kept.codex,
          closedFolders: [home, ...ofApp],
          readPaths,
          apiKey: codex.apiKey,
          gateway: codex.gateway
        })
      ]
    ]),
    defaultHarness,
    defaultModels: {
      claude: claude.defaultModel ?? CLAUDE_DEFAULT_MODEL,
      codex: codex.defaultModel ?? CODEX_DEFAULT_MODEL
    }
  };
}
