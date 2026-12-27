import type { SentMessage } from '@cortex/protocol';

import { COMPANION_READS, MAX_COMPANION_TITLE, TITLE_LENGTH, TITLE_REMINDER } from '../thread.constants.ts';
import { withoutMarksAround } from './answer-marks.helper.ts';

/** What a model may put before the title, in the languages of the app: `Title: Fix the login`. */
const LABEL = /^\*{0,2}(?:title|título|titel)\*{0,2}:\*{0,2}\s*/i;

/** The title of a thread that was given none, from its first message: what it says, or the names of its files when it says nothing. */
export function titleFrom({ content, files }: Pick<SentMessage, 'content' | 'files'>): string {
  const title = content === '' ? files.map(({ filename }) => filename).join(', ') : content;
  return title.length > TITLE_LENGTH ? `${title.slice(0, TITLE_LENGTH)}...` : title;
}

/** What the companion is given to name a thread by: its first message, as far as it is read. */
export function titleQuestion(content: string): string {
  return `<first-message>\n${content.slice(0, COMPANION_READS)}\n</first-message>\n\n${TITLE_REMINDER}`;
}

/** The title in what the companion's model answered, without what models put around one; `null` for an answer that is none. */
export function titleFromAnswer(answer: string): string | null {
  const [line = ''] = answer.trim().split('\n');
  // The full stop is in the marks or after them.
  const marked = line.replace(/^#+\s+/, '').replace(/[.\s]+$/, '');
  const title = withoutMarksAround(withoutMarksAround(marked).replace(LABEL, '')).replace(/[.\s]+$/, '');
  return title === '' || title.length > MAX_COMPANION_TITLE ? null : title;
}
