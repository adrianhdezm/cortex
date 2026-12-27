import { COMPANION_READS, MAX_SUGGESTION, NO_SUGGESTION, SUGGESTION_READS, SUGGESTION_REMINDER } from '../thread.constants.ts';
import { withoutMarksAround } from './answer-marks.helper.ts';

/** What the companion is given to suggest a prompt by: what the user said last and the reply to it, as far as they are read. */
export function suggestionQuestion(message: string, reply: string): string {
  return [
    `<user-message>\n${message.slice(0, COMPANION_READS)}\n</user-message>`,
    `<agent-reply>\n${reply.slice(-SUGGESTION_READS)}\n</agent-reply>`,
    SUGGESTION_REMINDER
  ].join('\n\n');
}

/** The word for no suggestion, also where a small model explains it first: in capitals, as it was asked for. */
const NONE_SAID = new RegExp(`\\b${NO_SUGGESTION}\\b`);

/** Whether the companion's model answered that nothing follows. */
function isNone(answer: string): boolean {
  return NONE_SAID.test(answer) || withoutMarksAround(answer).replace(/\.$/, '').toUpperCase() === NO_SUGGESTION;
}

/** The prompt in what the companion's model answered, without quotes around it; `null` for an answer that has none. */
export function suggestionFromAnswer(answer: string): string | null {
  const prompt = withoutMarksAround(answer);
  return prompt === '' || isNone(answer) || prompt.includes('\n') || prompt.length > MAX_SUGGESTION ? null : prompt;
}

/** Whether the model answered what it was asked: with a prompt, or that there is none. */
export function isSuggestionAnswer(answer: string): boolean {
  return isNone(answer) || suggestionFromAnswer(answer) !== null;
}
