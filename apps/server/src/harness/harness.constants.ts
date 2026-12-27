import { tmpdir } from 'node:os';
import path from 'node:path';

import type { Effort, HarnessStatus, TokenUsage } from '@cortex/protocol';

/** The variable a harness's process has the pass of its session in, `McpAccess`: a command line is there for every program to read. */
export const MCP_PASS_VARIABLE = 'CORTEX_MCP_PASS';

/**
 * The variables the logins are in: the harnesses', the one for the MCP servers, and those the GitHub CLI takes. The server has them, and the commands an agent runs
 * must not.
 */
export const CREDENTIAL_VARIABLES = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'OPENAI_API_KEY',
  'CODEX_API_KEY',
  'GH_TOKEN',
  'GITHUB_TOKEN',
  'GH_ENTERPRISE_TOKEN',
  'GITHUB_ENTERPRISE_TOKEN',
  MCP_PASS_VARIABLE
] as const;

/** What programs need in order to work in a sandbox: every agent's commands have these. */
export const SANDBOX_VARIABLES = {
  // Its own is in the home folder, where commands cannot write.
  npm_config_cache: path.join(tmpdir(), 'cortex-npm-cache')
};

/**
 * Where programs, and what they need to run, are in the home folder, which is otherwise closed to agents: from there. None of it is
 * to have a login in it, so of a folder that has one only parts are here, as of `~/.cargo`. `READABLE_DIRS` adds to these.
 */
export const TOOL_FOLDERS = [
  // Not all of the folder: git can keep logins there.
  '.gitconfig',
  '.config/git/config',
  '.config/git/ignore',
  '.config/git/attributes',
  'bin',
  '.local/bin',
  '.local/lib',
  '.local/share/fnm',
  '.local/share/mise',
  '.local/share/pnpm',
  // Not all of the folder: it has the logins of `uv auth`.
  '.local/share/uv/python',
  '.local/share/uv/tools',
  // What fnm puts on the path are links here, or in the folders of caches.
  '.local/state/fnm_multishells',
  '.asdf',
  '.bun/bin',
  '.bun/install/cache',
  '.cache/go-build',
  '.cache/ms-playwright',
  '.cache/node',
  '.cache/pnpm',
  '.cache/uv',
  '.cargo/bin',
  '.cargo/env',
  '.cargo/git',
  '.cargo/registry',
  // Not all of the folder: it can have tokens.
  '.config/mise/config.toml',
  '.config/mise/conf.d',
  '.deno/bin',
  '.fnm',
  '.m2/repository',
  '.nodenv',
  '.nvm',
  '.proto',
  '.pyenv',
  '.rbenv',
  '.rustup',
  '.rvm',
  '.sdkman',
  '.volta',
  'go/bin',
  'go/pkg',
  'Library/Application Support/fnm',
  'Library/Caches/fnm_multishells',
  'Library/Caches/go-build',
  'Library/Caches/ms-playwright',
  'Library/Caches/pnpm',
  'Library/pnpm',
  'Library/Python',
  'anaconda3',
  'miniconda3',
  'miniforge3'
] as const;

/**
 * How long a session may sit between turns before it is closed; the next message continues it. Closing it ends what it left running,
 * such as a command in the background.
 */
export const IDLE_SESSION_MS = 30 * 60_000;

/**
 * How long one may at most, while such a command runs. Long enough for a long build or test run, and not without end, as a watcher that
 * was forgotten never ends itself.
 */
export const BUSY_SESSION_MS = 4 * 60 * 60_000;

/** How long a login may take to be tried before it counts as one that could not be. */
export const LOGIN_CHECK_TIMEOUT_MS = 15_000;

/** What the log says of a login once it was tried. */
export const LOGIN_LOG: Record<HarnessStatus, string> = {
  checking: 'the login is being tried',
  ready: 'the login works',
  unverified: 'the login could not be tried, and may work',
  refused: 'the login was refused',
  not_set_up: 'there is no login'
};

/** The effort a model is asked one question with, `Harness.ask`: each is a small task, and someone waits for what comes of it. */
export const QUESTION_EFFORT: Effort = 'low';

/** How often the server looks whether a harness was logged in or out since. */
export const LOGIN_WATCH_MS = 2000;

/** How long after a login did not work it is tried again unasked. */
export const LOGIN_RETRY_MS = 60_000;

/** A turn, or a session, that has used nothing yet. */
export const NO_TOKENS: TokenUsage = { inputTokens: 0, cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens: 0 };

/** What the clients are told of an agent whose session did not start, or did not take its message. */
export const START_FAILED_MESSAGE = 'The agent could not be started';

/** What the clients are told of an agent that ended unasked. The SDK's own message is for the log: it carries the process's raw stderr. */
export const AGENT_STOPPED_MESSAGE = 'The agent stopped unexpectedly. Your next message starts it again.';
