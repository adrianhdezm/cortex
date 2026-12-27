# Setup

Cortex runs Claude, Codex or both, whichever have a login that works. Without one it still starts, and its first page says how to set one up.

## Logins

Keys go in `.env`, which is read when Cortex starts. After a change, `pnpm dev` restarts by itself; restart `pnpm start` yourself.

| For                                                     | Set                                                                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude, through the Anthropic API                       | `ANTHROPIC_API_KEY`, a key from the [Claude Console](https://platform.claude.com/settings/keys)                                                   |
| Claude, through a gateway or a tool that speaks its API | `ANTHROPIC_BASE_URL`, and `ANTHROPIC_AUTH_TOKEN`, which is sent as a bearer token                                                                 |
| Codex, through the OpenAI API                           | `OPENAI_API_KEY` or `CODEX_API_KEY`                                                                                                               |
| Codex, through a gateway that speaks the Responses API  | `CODEX_BASE_URL`, and `OPENAI_API_KEY` or `CODEX_API_KEY` for that gateway; optionally `CODEX_GATEWAY_NAME`, the name Codex uses for it in errors |
| Codex, on a ChatGPT plan                                | nothing: [log in once](#codex-on-a-chatgpt-plan)                                                                                                  |

- With both a key and a token set for Claude, the token is used.
- A gateway has to offer the model an agent runs on.
- With `CODEX_BASE_URL` set and no key, Codex is not set up: the login of a ChatGPT plan is never sent to a gateway.
- Codex cannot take a thread from OpenAI to a gateway, or back. After `CODEX_BASE_URL` is set or removed, earlier Codex threads go on without what was said before, and say so.

### Codex on a ChatGPT plan

Log in from the repository root, after `pnpm install`:

```sh
mkdir -p ~/.cortex/harnesses/codex
CODEX_HOME="$HOME/.cortex/harnesses/codex" pnpm --filter @cortex/codex-agent exec codex login
```

This uses the `codex` that `pnpm install` brought, so Codex need not be installed on the machine. Cortex notices the login within a few seconds. If `.env` sets `CORTEX_HOME`, log in to `harnesses/codex` in that folder instead, and if it sets `CODEX_HOME`, to that one.

### Login status

**Settings → Agent runners** shows how each login stands:

- **Connected**: the login was tried, and works.
- **Login refused**: there is one, and it is not accepted.
- **Not checked**: there is one, and it could not be tried, for example without a network. It can be used, and may work.
- **Not set up**: there is none.

A login is tried when Cortex starts, when one comes or goes, and after a turn that failed. One that did not work is tried again each minute. Trying it costs nothing. While Claude or Codex is refused or not set up, its agents cannot be picked and their threads take no message.

## Default agent and model

`DEFAULT_HARNESS`, `CLAUDE_MODEL` and `CODEX_MODEL` in `.env` name the agent and the models used when nothing else is picked. What is picked in the settings goes before them. The default model is for the built-in agents and any other without a model of its own, also in threads that have begun, unless you switched the thread to another. The models there are to choose from are in [model.ts](../packages/protocol/src/model.ts).

## Folders

Everything Cortex keeps is in one folder, `~/.cortex`. `CORTEX_HOME` in `.env` names another; relative paths there start at the repository root. Keep it outside the repository: in it, `pnpm` in a thread takes Cortex for its workspace.

| In the folder       | Holds                                                                                                    | To have it elsewhere, set |
| ------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------- |
| `cortex.db`         | threads, projects, agents, skills, MCP servers and tokens, in SQLite                                     | `DATABASE_URL`            |
| `threads/`          | a folder for each thread: `workspace/`, where its agent works, `files/`, what you gave it, and `skills/` | `THREADS_DIR`             |
| `repositories/`     | repositories cloned from GitHub, unless you choose another folder                                        | `REPOSITORIES_DIR`        |
| `harnesses/claude/` | Claude's settings and transcripts                                                                        | `CLAUDE_CONFIG_DIR`       |
| `harnesses/codex/`  | Codex's settings and transcripts, and its login                                                          | `CODEX_HOME`              |
| `secret.key`        | the key that encrypts your tokens                                                                        |                           |

- To move the folder, stop Cortex, move it whole and set `CORTEX_HOME`. Threads from before cannot be continued then, as Claude and git know them by their path.
- **A copy of the whole folder has your tokens and the key that opens them**, so keep it as safe as a password.
- Claude and Codex have folders of their own here so that the settings, MCP servers and skills of the Claude Code and the Codex you already use stay out of the threads.
- A thread can only be continued from the `CLAUDE_CONFIG_DIR` or `CODEX_HOME` it was made in. With another `THREADS_DIR`, Claude's threads start over too.

Agents read none of these folders but what is their own thread's. On Linux, do not put them under `/usr`: Codex lets its commands read all of that. `READABLE_DIRS` names more folders for them to read, separated by commas: [Security](security.md#what-agents-can-read) says what they read without it.

The other variables are in [.env.example](../.env.example).
