import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';

import type { CodexConfigObject, QueryOptions } from '@cortex/codex-agent';
import { effortOn } from '@cortex/protocol';

import { foldersWithout } from '../../../platform/lib/folders-without.ts';
import { realPaths } from '../../../platform/lib/real-paths.ts';
import { MCP_PASS_VARIABLE, SANDBOX_VARIABLES } from '../../harness.constants.ts';
import type { AgentProfile, McpAccess } from '../../harness.interface.ts';
import { codexEnvironment } from './codex-environment.ts';
import { CONFIG, LEFT_RUNNING_TEXT, OWN_FOLDERS, START_NEW_IF_RESUME_FAILS, SYSTEM_FOLDERS } from './codex.constants.ts';

/** What Codex logs in with and where, and the `codex` to run in place of the one `@openai/codex` installed, as tests do. */
export interface CodexHarnessOptions extends Pick<QueryOptions, 'apiKey' | 'gateway' | 'codexPath'> {
  /** What commands cannot read. */
  readonly privatePaths?: readonly string[];
  /** Folders of which they can read only what a session is given, or what is in `readPaths`. */
  readonly closedFolders?: readonly string[];
  /** What the commands of every session can read there. */
  readonly readPaths?: readonly string[];
}

/** Where a session works, what else it reads of its thread, and where it finds the skills and the MCP servers of its agent, when the agent has some. */
export interface CodexPlaces {
  readonly cwd: string;
  readonly readPaths?: readonly string[] | undefined;
  readonly skillsFolder?: string | undefined;
  readonly mcp?: McpAccess | undefined;
}

/**
 * Where a session runs and what it can do: the same for a session that continues another. `home` is where Codex keeps everything.
 *
 * Codex is given the folder of the skills, so that a message can name one. What the agent is told of them is not here: a thread
 * keeps the instructions it began with, and its skills can change, so `CodexSession` tells it apart.
 */
export function codexOptionsIn(
  { cwd, readPaths = [], skillsFolder, mcp }: CodexPlaces,
  { home, apiKey, gateway, codexPath, ...reads }: CodexHarnessOptions & { readonly home: string },
  { model, effort, instructions, skills }: AgentProfile
): QueryOptions {
  const { privatePaths = [], closedFolders = [], readPaths: readByAll = [] } = reads;
  const system = SYSTEM_FOLDERS.filter((folder) => existsSync(folder)).flatMap((folder) => foldersWithout(folder, closedFolders));
  const own = OWN_FOLDERS.map((folder) => path.join(home, folder));
  const given = skillsFolder !== undefined && skills.length > 0 ? path.join(skillsFolder, 'skills') : undefined;
  // As Codex knows it: it finds a skill by where its file really is, whatever link leads there, and takes one that a message
  // calls only by that path.
  const skillsRoot = given !== undefined && existsSync(given) ? realpathSync(given) : given;
  // Said each time, as a setting of the session, so that what the thread shows is what the model is asked.
  const asked = effortOn(model, effort);
  // The settings go on Codex's command line, so each names the variable that has the pass, and not the pass. Nobody can answer a
  // question about a tool, as about a command.
  const servers = mcp?.servers.map(({ name, url }): [string, CodexConfigObject] => [
    name,
    { url, bearer_token_env_var: MCP_PASS_VARIABLE, default_tools_approval_mode: 'approve' }
  ]);
  return {
    cwd,
    model,
    developerInstructions: `${instructions}\n\n${LEFT_RUNNING_TEXT}`,
    ...(skillsRoot === undefined ? {} : { skillRoots: [skillsRoot] }),
    // Nobody can answer a question about a command, as with Claude's `dontAsk`.
    approvalPolicy: 'never',
    startNewIfResumeFails: START_NEW_IF_RESUME_FAILS,
    apiKey,
    gateway,
    // By where they really are: with a link on the way to one, its sandbox does not start on Linux.
    permissions: {
      readPaths: realPaths([...system, ...own, ...readPaths, ...(skillsFolder === undefined ? [] : [skillsFolder]), ...readByAll]),
      privatePaths: realPaths(privatePaths)
    },
    config: {
      ...CONFIG,
      ...(asked === null ? {} : { model_reasoning_effort: asked }),
      ...(servers === undefined ? {} : { mcp_servers: Object.fromEntries(servers) })
    },
    env: { ...codexEnvironment(home), ...SANDBOX_VARIABLES, ...(mcp === undefined ? {} : { [MCP_PASS_VARIABLE]: mcp.pass }) },
    codexPath
  };
}
