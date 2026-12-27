# Threads

A thread is a conversation with one agent, which works in a folder of its own, `~/.cortex/threads/<thread id>/workspace/`. Agents never change each other's files.

**Deleting a thread deletes its files**, those you gave it too, and its [branches](projects.md#worktrees). To keep a file, copy it out of the folder first. The transcripts of Claude and Codex stay in [their folders](setup.md#folders).

## Agent and model

- You choose the agent before the first message, and the thread stays with it. It keeps the agent as it was then: changing the agent later is for new threads, but for its MCP servers.
- You can change the model, to another of the same harness, and the effort at any time. The next message runs with them, and the agent still knows what was said.

## Names

A thread is named by the start of its first message, and a moment later its **companion** gives it a short name of what that message is about. The companion is a model of its own beside the agent: for a name it reads the first message, or its first 4000 characters, and nothing else. It has no tools that run or change anything, and never talks to the agent.

- A name you give a thread stays: the companion does not change it.
- If the companion's model does not answer, or answers the message instead of naming it, the model of the thread's agent is asked once.
- If no model answers, the thread keeps the start of its message as its name, and the companion tries again with your next message.
- **Settings → General → Thread companion** turns it off for all threads. No model is then asked for any of it. Threads that got no name from it while it was off get one with their next message once it is on again.
- While it is on, you pick its model there for Claude and for Codex. It starts with a small one. If yours is not available with your login, the model of the thread's agent does it instead.

Each name costs one request to the model, which is not in the tokens the thread shows.

## Suggested prompts

When a turn is done and no message waits, the companion suggests what you may say next, such as a step the agent said is left. It reads your last message and the end of the agent's reply, and writes in your language.

- It is in the empty message box, in grey. **Tab** puts it in, or **Use** on a touch screen, and you change or send it there. It is never sent by itself.
- Often there is none. The companion suggests nothing when nothing obvious follows, or when the agent asks something only you can answer, and it is not asked after a turn that was stopped or failed.
- A suggestion is gone with your next message, and when you go back to an earlier one.
- The switch for the companion turns suggestions off too.

This costs one more small request to the companion's model after each finished turn, which is not in the tokens the thread shows either.

## Files

- A message can have up to 10 files, of at most 25 MB each.
- The agent can read them and cannot change them. To work on one, it copies it into its folder.
- Files are uploaded as you add them. One you never send stays in the thread, unseen, until the thread is deleted.

## Drafts

What you type and do not send is kept in the browser you typed it in, also after a reload. It does not reach the server, but for the files with it.

## Messages sent while the agent works

A message sent during a turn waits for its end. **Send now** gives it to the agent in the turn under way:

- The agent reads it once the tool it is using is done, or with the next tool it uses. If the turn ends first, the message starts the next one.
- That turn goes on with the model it started with, also when the message named another.

When the server stops or crashes during the turn, or the agent does, the messages go on waiting and **none is sent by itself**. Send one now, and the others follow it as usual. They also follow the next message you write, and a **Retry**. You can edit or remove them as before.

## Stop, rewind, edit and retry

- **Stop** ends the turn, the commands it started and the subagents that work for it. What an earlier turn left running goes on, but for a subagent this one wrote to, and those that subagent started.
- **Rewind** takes a message and everything after it out of the thread for good. The agent goes on as if it was never said.
- **Edit** does the same, and sends the new wording in its place.
- **Retry**, after a turn that failed or was cut off, sends the message that began it again.

**None of these undoes what the agent did to files.** What it changed stays as it is.

Rewinding to a message that was sent into a turn with **Send now** has the agent start without what was said before.

## Subagents of Claude

Claude can have subagents do a part of its work, with the same tools and limits as its own.

- The thread shows that one was started, and not what it says or does. Its tokens count for the thread.
- Claude often goes on without waiting. If the turn ends first, Claude starts another by itself once the subagent is done.
- **Stop** ends every subagent at work, also one that an earlier turn started. Between turns there is no Stop: send a message first.
- One at work keeps the agent's process up, as a command does, and ends with it.

## What keeps running

- A thread's agent goes on when you close the page. Its process ends after 30 minutes without a turn, and the next message starts it again where it left off.
- A command left running in the background keeps that process up, for at most 4 hours after the last turn. Then it ends with it. It also ends when you change the model or the effort, update the skills, rewind the thread, or change which MCP servers the agent has.
- Codex cannot leave a command running that it detaches, as with `nohup … &`: its sandbox ends it at once. It is told so when a thread begins, so in a thread from before that, ask it to keep the command in its own session.
- When the server stops during a turn, the turn ends as interrupted. What the agent had written by then is kept.
- A subagent of Codex that goes on after the turn ends with the agent's process too. The thread does not show that one is at work.
- Cortex keeps what the agent gave each tool and whether it failed, not what the tool answered.
