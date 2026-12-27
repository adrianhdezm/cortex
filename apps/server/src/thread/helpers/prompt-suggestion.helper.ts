import { COMPANION_READS, MAX_SUGGESTION, NO_SUGGESTION, SUGGESTION_READS } from '../thread.constants.ts';
import { withoutMarksAround } from './answer-marks.helper.ts';

/** What the companion is given to suggest a prompt by: what the user said last and the reply to it, as far as they are read. */
export function suggestionQuestion(message: string, reply: string): string {
  return [
    `<user-message>\n${message.slice(0, COMPANION_READS)}\n</user-message>`,
    `<agent-reply>\n${reply.slice(-SUGGESTION_READS)}\n</agent-reply>`
  ].join('\n\n');
}

/** The prompt in what the companion's model answered, without quotes around it; `null` for an answer that has none. */
export function suggestionFromAnswer(answer: string): string | null {
  const prompt = withoutMarksAround(answer);
  const isNone = prompt.replace(/\.$/, '').toUpperCase() === NO_SUGGESTION;
  return prompt === '' || isNone || prompt.includes('\n') || prompt.length > MAX_SUGGESTION ? null : prompt;
}
