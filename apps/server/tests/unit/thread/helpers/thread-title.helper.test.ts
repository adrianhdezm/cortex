import { describe, expect, it } from 'vitest';

import { titleFromAnswer, titleQuestion } from '../../../../src/thread/helpers/thread-title.helper.ts';

describe('thread-title.helper', () => {
  it.each([
    ['Fix the login page', 'Fix the login page'],
    ['  "Fix the login page."\n', 'Fix the login page'],
    ['# **Fix the login page**\n\nIt says what is wanted.', 'Fix the login page'],
    ['„Anmeldeseite reparieren“', 'Anmeldeseite reparieren'],
    ['"Fix the login page".', 'Fix the login page'],
    ['"Login" page fix', '"Login" page fix'],
    ['Rename `useRecall`', 'Rename `useRecall`'],
    ['Title: Reply with OK', 'Reply with OK'],
    ['**Title:** "Reply with OK"', 'Reply with OK'],
    ['**Título: Responder con OK**', 'Responder con OK'],
    ['Fix page title: too long', 'Fix page title: too long'],
    ['Explain async/await in Node.js', 'Explain async/await in Node.js']
  ])('reads the title in %j', (answer, title) => {
    expect(titleFromAnswer(answer)).toBe(title);
  });

  it.each([
    ['nothing', ' \n'],
    ['only marks', '"."'],
    ['only a full stop', '.'],
    ['only a label', 'Title:'],
    ['an answer to the message', 'Sure, I can help you with that. '.repeat(4)]
  ])('finds no title in %s', (_case, answer) => {
    expect(titleFromAnswer(answer)).toBeNull();
  });

  it('asks with the start of a long message', () => {
    const question = titleQuestion(`Fix it. ${'x'.repeat(10_000)}`);

    expect(question).toMatch(/^<first-message>\nFix it\. x+\n<\/first-message>\n\nWrite the title .+$/);
    expect(question.length).toBeLessThan(4300);
  });
});
