/** What a stand-in for a model answers: a text, in the pieces it is written in, a command for the agent to run, a file for it to read, or a tool of an MCP server to use. */
export type Answer =
  | { readonly type: 'text'; readonly pieces: readonly string[]; readonly pauseMs: number }
  | { readonly type: 'command'; readonly command: string; readonly isLeftRunning: boolean }
  | { readonly type: 'read'; readonly file: string }
  | { readonly type: 'call'; readonly server: string; readonly tool: string; readonly input: string };

/** The reply to a message with `slowly`, long enough to do something else meanwhile. */
export const SLOW_WORDS = Array.from({ length: 40 }, (_, index) => `word${String(index + 1)}`);

/**
 * What a request asks a model for: which one, and with what effort, when it names one; the skills it tells the model of; those
 * it gives the model what they say of, as a message called them; and the MCP servers whose tools it offers.
 */
export interface Asked {
  readonly model: string;
  readonly effort: string | undefined;
  readonly skills: readonly string[];
  readonly called: readonly string[];
  readonly servers: readonly string[];
}

const COMMAND = /^(run|leave running): (.+)$/;
/** A file that goes with a message, as the agent is told of it. */
const FILE = /^- (\/.+) \(.+, \d+ bytes\)$/gm;
const READ = /^read: (\/.+)$/;
const CALL = /^call: (\S+) (\S+)(?: (\{.*\}))?$/;

/** What a message that says one of these words is answered with. */
const FACTS: Readonly<Record<string, (asked: Asked) => string>> = {
  'which model': ({ model }) => model,
  'which effort': ({ effort }) => effort ?? 'none',
  'which skills': ({ skills }) => skills.join(' ') || 'none',
  'which call': ({ called }) => called.join(' ') || 'none',
  'which servers': ({ servers }) => servers.join(' ') || 'none'
};

/** What the last message asks the agent to do: to run a command, or to use a tool. */
function toolFor(last: string): Answer | undefined {
  const [, how, command] = COMMAND.exec(last) ?? [];
  if (command !== undefined) {
    return { type: 'command', command, isLeftRunning: how === 'leave running' };
  }
  if (last.startsWith('read the files')) {
    const files = [...last.matchAll(FILE)].map(([, file = '']) => `"${file}"`);
    return { type: 'command', command: `cat ${files.join(' ')} > read.txt`, isLeftRunning: false };
  }
  const [, file] = READ.exec(last) ?? [];
  if (file !== undefined) {
    return { type: 'read', file };
  }
  const [, server, tool, input = '{"text":"hello"}'] = CALL.exec(last) ?? [];
  return server === undefined || tool === undefined ? undefined : { type: 'call', server, tool, input };
}

/** Whether this is what the companion of a thread asks, for a title or for what to say next: it gives what was said in tags. */
export function isCompanionQuestion(text: string): boolean {
  return text.startsWith('<first-message>') || text.startsWith('<user-message>');
}

/**
 * The title for a first message that says `call this thread <title>`, and the prompt to go on with for one that says
 * `then suggest <prompt>`; for any other, an answer with neither in it.
 */
function companionAnswer(question: string): string {
  if (question.startsWith('<first-message>')) {
    return /call this thread (.+)/.exec(question)?.[1] ?? '.';
  }
  const prompt = /then suggest (.+)/.exec(question)?.[1];
  return prompt === undefined ? 'DONE' : `STEP: ${prompt}`;
}

/**
 * The answer to the last of the messages the model is given. `run: <command>` has the agent run it and wait for it, and
 * `leave running: <command>` go on while it runs; one that also says `slowly` has it write slowly after. `call: <server> <tool>`
 * has it use a tool of an MCP server, with the input that may follow as JSON. `read the files` has it put what is in the files that
 * go with the message, one after the other, in `read.txt`. `read: <file>` has it read a file with the tool it has for that, and say what
 * the tool gave. Any other is said back with its number, which tells whether the agent
 * still knows the ones before; one that says `which model` is answered with the name of the model that was asked, one that says
 * `which effort` with the effort it was asked for, or `none`, one that says `which skills` with the names of the skills it was told
 * of, or `none`, one that says `which call` with the names of the skills it was given to follow, and one that says `which servers`
 * with those of the MCP servers it was offered.
 * What a thread's companion asks is answered with the title or the prompt that the message says, if any.
 * `given` is what the tool gave that the last message had it use, once it did.
 */
export function answerTo(messages: readonly string[], given: string | undefined, asked: Asked): Answer {
  const last = messages.at(-1) ?? '';
  if (isCompanionQuestion(last)) {
    return { type: 'text', pieces: [companionAnswer(last)], pauseMs: 0 };
  }
  const tool = given === undefined ? toolFor(last) : undefined;
  if (tool !== undefined) {
    return tool;
  }
  if (last.includes('slowly')) {
    return { type: 'text', pieces: SLOW_WORDS.map((word) => `${word} `), pauseMs: 75 };
  }
  if (given !== undefined && READ.test(last)) {
    return { type: 'text', pieces: [`It gave: ${given}`], pauseMs: 0 };
  }
  if (given !== undefined) {
    return { type: 'text', pieces: ['The command ', 'is done.'], pauseMs: 0 };
  }
  const said = Object.entries(FACTS).flatMap(([words, fact]) => (last.includes(words) ? [fact(asked)] : []));
  return { type: 'text', pieces: [`Answer ${String(messages.length)}: `, said.length === 0 ? last : said.join(' ')], pauseMs: 0 };
}
