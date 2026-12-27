import { existsSync } from 'node:fs';
import path from 'node:path';

import { harnessIdSchema } from '@cortex/protocol';

import { githubLoginFolders, modelEnv, requireEnv, setEnv } from './config.utils.ts';
import type { HarnessConfig } from './harness/harness.config.ts';
import { resolveFolder } from './platform/lib/folder.ts';

const ROOT = path.resolve(import.meta.dirname, '../../..');

/** What the server is set up with, read from the environment once, as `main.ts` starts. What the harnesses take of it is theirs to say. */
export interface Config extends HarnessConfig {
  readonly root: string;
  readonly port: number;
  /** The built client to serve; in development Vite serves it instead. */
  readonly webRoot: string | undefined;
  readonly databaseFile: string;
  /** The folder in which each thread has one of its own, with all that is the thread's. */
  readonly threads: string;
  /** Where a repository on GitHub is cloned to when nobody says where. */
  readonly clones: string;
  /** Where the GitHub CLI keeps its login: a folder of its own, or on macOS the keychain. */
  readonly githubLogins: readonly string[];
  /** The folder with all that Cortex keeps, but for what `.env` puts elsewhere. */
  readonly cortexHome: string;
  /** The key that encrypts the access tokens. */
  readonly keyFile: string;
}

export function readConfig(): Config {
  const codexBaseUrl = setEnv('CODEX_BASE_URL');
  const defaultHarness = setEnv('DEFAULT_HARNESS');
  // The built client is served in production only; in development Vite serves it.
  const isProduction = process.env.NODE_ENV === 'production';
  const builtClient = path.join(ROOT, 'apps/web/dist');
  if (isProduction && !existsSync(builtClient)) {
    throw new Error('The web client is not built: run pnpm build first');
  }
  const cortexHome = resolveFolder(ROOT, setEnv('CORTEX_HOME') ?? '~/.cortex');
  /** A folder or file that has a setting of its own, or else its place in `cortexHome`. */
  const placeFrom = (name: string, place: string) => resolveFolder(ROOT, setEnv(name) ?? path.join(cortexHome, place));
  return {
    root: ROOT,
    port: Number(requireEnv('PORT')),
    webRoot: isProduction ? builtClient : undefined,
    databaseFile: placeFrom('DATABASE_URL', 'cortex.db'),
    harnessHome: {
      claude: placeFrom('CLAUDE_CONFIG_DIR', 'harnesses/claude'),
      codex: placeFrom('CODEX_HOME', 'harnesses/codex')
    },
    threads: placeFrom('THREADS_DIR', 'threads'),
    clones: placeFrom('REPOSITORIES_DIR', 'repositories'),
    githubLogins: githubLoginFolders(),
    cortexHome,
    keyFile: path.join(cortexHome, 'secret.key'),
    readableDirs: (setEnv('READABLE_DIRS') ?? '')
      .split(',')
      .map((folder) => folder.trim())
      .filter((folder) => folder !== '')
      .map((folder) => resolveFolder(ROOT, folder)),
    claude: {
      apiKey: setEnv('ANTHROPIC_API_KEY'),
      authToken: setEnv('ANTHROPIC_AUTH_TOKEN'),
      baseUrl: setEnv('ANTHROPIC_BASE_URL'),
      defaultModel: modelEnv('CLAUDE_MODEL', 'claude')
    },
    codex: {
      apiKey: setEnv('CODEX_API_KEY') ?? setEnv('OPENAI_API_KEY'),
      gateway:
        codexBaseUrl === undefined
          ? undefined
          : { baseUrl: codexBaseUrl, name: setEnv('CODEX_GATEWAY_NAME') ?? 'OpenAI-compatible gateway' },
      defaultModel: modelEnv('CODEX_MODEL', 'codex')
    },
    defaultHarness: defaultHarness === undefined ? undefined : harnessIdSchema.parse(defaultHarness)
  };
}
