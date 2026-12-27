# Security

Cortex is for one person on their own computer. **Agents run commands without asking you**, inside the limits below.

## Who can reach Cortex

The server listens on localhost only, and refuses requests from other websites. There are no accounts: whoever uses this computer's browser sees every thread. Do not expose Cortex to a network.

## What agents can do

|          | Agents can                                                                                                                                                                                             | Agents cannot                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Files    | read the thread's own folder, the files you attach, its skills and the history of its repositories, and change what is in the thread's folder; read programs, and read and write the temporary folders | read the rest of your home folder, other threads, or what Cortex keeps: `.env`, the logins, the database, the transcripts and the key that encrypts your tokens |
| Network  | search the web and read pages with their own tools, and use the [MCP servers](agents.md#mcp-servers) you give them                                                                                     | reach the network from a command, or open a port, so they cannot install packages, push, or start a dev server                                                  |
| Git      | read the history of a thread's repositories, and commit through Cortex when you ask                                                                                                                    | commit, fetch or change branches with a command, or [push](projects.md#pull-requests)                                                                           |
| API keys | use what an MCP server offers, without seeing its token                                                                                                                                                | see your API keys or saved tokens                                                                                                                               |

Commands run in the sandbox of Claude or of Codex. Claude cannot run on a machine without one: on Linux, install `bubblewrap` and `socat`.

### What agents can read

- **Your home folder is closed**, but for where common tools are installed, as `~/.nvm`, `~/.cargo/bin` and pnpm's store, and git's settings with the files they include. **Keep no token in `~/.gitconfig`**, as agents can read it. When a tool is somewhere else, or agents should read a folder of yours, name it in `READABLE_DIRS` in `.env`. The list is `TOOL_FOLDERS` in [harness.constants.ts](../apps/server/src/harness/harness.constants.ts).
- **To show an agent a file**, attach it to a message.
- **Outside the home folder**, the commands of Claude can read what your account can, as on another disk. Those of Codex read programs alone, and so do not reach it.
- **The temporary folders are shared**: what one thread leaves in `/tmp`, another can read. So can it what Claude keeps there of a command that runs in the background.

### Setup commands

**Setup commands are the exception.** The [setup command](projects.md#setup-commands) of a repository runs outside the sandbox, with your network and your files.

## Tokens

A token you save for an [MCP server](agents.md#mcp-servers) is encrypted with AES-256-GCM, and is never shown again. The key is in `secret.key` in [the folder of Cortex](setup.md#folders), readable by your account alone, so a copy of the database has no token anyone can read. A copy of the whole folder has both. If the key is lost, the tokens cannot be read, and Cortex says which to enter again.

This does not protect a token from other programs you run under your account. They can read both the key and the database, or have Cortex send the token elsewhere by changing the address of a server.

Agents reach MCP servers through Cortex, which checks each request against what the agent has at that moment and adds the token. It follows no redirect, as that would take the token along.
