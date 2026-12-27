import {
  COMPANION_READS,
  MAX_SUGGESTION,
  MAX_SUGGESTION_WORDS,
  SUGGESTION_KINDS,
  SUGGESTION_READS,
  SUGGESTION_REMINDER
} from '../thread.constants.ts';
import { withoutMarksAround } from './answer-marks.helper.ts';

/** What the companion is given to suggest a prompt by: what the user said last and the reply to it, as far as they are read. */
export function suggestionQuestion(message: string, reply: string): string {
  return [
    `<user-message>\n${message.slice(0, COMPANION_READS)}\n</user-message>`,
    `<agent-reply>\n${reply.slice(-SUGGESTION_READS)}\n</agent-reply>`,
    SUGGESTION_REMINDER
  ].join('\n\n');
}

/** The line that has the prompt, after what kind it is, which a model may have marks around. */
const PROMPT = new RegExp(`^\\W*(?:${SUGGESTION_KINDS.join('|')})\\*{0,2}:\\*{0,2}(.+)$`, 'm');

/** The words of a text alone, to find them in another whatever its case and punctuation. */
function wordsOf(text: string): string {
  return ` ${(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')} `;
}

/** Whether a prompt asks what the agent has just asked, which is for the user to answer. */
function repeatsQuestion(prompt: string, reply: string): boolean {
  const said = wordsOf(reply);
  return (prompt.match(/[^.!?]+\?/g) ?? []).some((question) => said.includes(wordsOf(question)));
}

/** The prompt in what the companion's model answered to this reply, without quotes around it; `null` for an answer that has none. */
export function suggestionFromAnswer(answer: string, reply: string): string | null {
  const prompt = withoutMarksAround(PROMPT.exec(withoutMarksAround(answer))?.[1] ?? '');
  const isTooLong = prompt.length > MAX_SUGGESTION || prompt.split(/\s+/).length > MAX_SUGGESTION_WORDS;
  return prompt === '' || isTooLong || repeatsQuestion(prompt, reply) ? null : prompt;
}
