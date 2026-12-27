import type { CodexConfigObject, ResumeFailure, SavedLogin, Turn } from '@cortex/codex-agent';
import type { ModelId, TurnOutcome } from '@cortex/protocol';

import { CREDENTIAL_VARIABLES } from '../../harness.constants.ts';
import type { LoginCheck } from '../../harness.interface.ts';

/** The model of an agent that names none, when `.env` does not either. */
export const DEFAULT_MODEL: ModelId<'codex'> = 'gpt-6.1-sol';

/** Where Codex takes its key, when `.env` names no gateway. */
export const OPENAI_URL = 'https://api.openai.com/v1';

/** What Codex says of a login it has saved, as a harness says it. */
export const LOGIN_CHECK: Record<SavedLogin, LoginCheck> = { accepted: 'ready', refused: 'refused', unknown: 'unverified' };

/**
 * Why a thread cannot be resumed and goes on in a new one: Codex no longer has it, or the turn it was rewound to, it is from before
 * the gateway was set or after it was removed, or its gateway is set no longer. Anything else ends the session.
 */
export const START_NEW_IF_RESUME_FAILS: readonly ResumeFailure[] = ['threadNotFound', 'turnNotFound', 'providerChanged', 'providerGone'];

/** Where Codex keeps the transcripts of its threads, in its home. */
export const SESSIONS_FOLDER = 'sessions';

/**
 * What commands can read of the system besides what Codex always lets them: where programs are installed, on macOS and on Linux. The
 * rest of the machine is out of their reach.
 */
export const SYSTEM_FOLDERS = [
  '/opt',
  '/usr/local',
  '/snap',
  '/home/linuxbrew/.linuxbrew',
  // Where fnm puts its links on Linux.
  `/run/user/${String(process.getuid?.() ?? 0)}/fnm_multishells`,
  '/Library',
  '/Applications',
  '/private/var/db',
  '/private/var/select'
] as const;

/** What of Codex's own home its commands need to run. */
export const OWN_FOLDERS = ['shell_snapshots', 'tmp'] as const;

/** Settings the app gives every thread, on top of those of its sandbox. */
export const CONFIG: CodexConfigObject = {
  // Through Codex itself, not its sandbox.
  web_search: 'live',
  // Codex has its own key in its environment when it is given one there, which its commands would get too.
  shell_environment_policy: { exclude: [...CREDENTIAL_VARIABLES] },
  // What its home does not cover: the connectors and plugins of a ChatGPT account, and the skills in `~/.agents`. Codex would tell
  // its model of those with the agent's own, so `codex-skills-note.ts` tells it of the agent's instead.
  features: { apps: false, plugins: false },
  skills: { include_instructions: false }
};

/**
 * Settings of a thread that only answers one question: those of a session, without the web and the tools that run commands or go on by
 * themselves. Codex has no way to give its model none, so its sandbox lets those that are left change nothing.
 */
export const QUESTION_CONFIG: CodexConfigObject = {
  ...CONFIG,
  web_search: 'disabled',
  features: {
    apps: false,
    plugins: false,
    shell_tool: false,
    unified_exec: false,
    multi_agent: false,
    goals: false,
    image_generation: false,
    view_image: false,
    hooks: false
  }
};

/**
 * What Codex's model is told of leaving a command running, which its own instructions say nothing of. Its sandbox ends what a command
 * started with the shell of that command, and the tool has said by then that it went well: the model would say that it runs.
 */
export const LEFT_RUNNING_TEXT = `To leave a command running, also after your turn, run it by itself with \`exec_command\` and a short \`yield_time_ms\`. When the answer has a \`session_id\`, it goes on running, and you need not wait for it.
Do not detach a command, as with \`&\`, \`nohup\`, \`setsid\` or \`disown\`: it is ended as soon as its shell is, without a word. Only say that a command is running when you were given its \`session_id\`.`;

/**
 * What a thread is told before the list of the skills its agent has, after what Codex tells its own model of skills. Each line of the
 * list then has a name, the description that says when to use the skill, its version and its file. A thread can be told more than
 * once, as its skills can change, so it says which list counts.
 */
export const SKILLS_TEXT = `## Skills
A skill is a set of instructions for a kind of task, stored in a \`SKILL.md\` file. Below are the skills you have now: this list takes the place of any list of skills before it. When a task matches the description of one, read its file first, and follow it. Read it again when its version is not the one you read. The files it names are in the same folder.`;

/** What a thread that was told of skills is told once its agent has none to take up itself. */
export const NO_SKILLS_TEXT = `## Skills
You have no skills now: any list of skills before this no longer holds.`;

/** How a change to a file is shown, by Codex's own name for it. */
export const CHANGE_KIND = { add: 'added', update: 'updated', delete: 'deleted' } as const;

/** How a turn that has ended is shown: the app server's `interrupted` is a turn someone stopped. */
export const OUTCOME: Record<Exclude<Turn['status'], 'inProgress'>, TurnOutcome> = {
  completed: 'completed',
  interrupted: 'stopped',
  failed: 'failed'
};

/** What Codex's model calls the tool it waits for its subagents with. */
export const WAIT_TOOL = 'wait_agent';
