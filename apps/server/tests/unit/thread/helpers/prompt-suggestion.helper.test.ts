import { describe, expect, it } from 'vitest';

import { suggestionFromAnswer, suggestionQuestion } from '../../../../src/thread/helpers/prompt-suggestion.helper.ts';

const REPLY = 'Porto it is. Which dates are you going?\n\nShall I start with the hotel?';

describe('prompt-suggestion.helper', () => {
  it.each([
    ['STEP: Add a test for it', 'Add a test for it'],
    [' STEP: "Add a test for it."\n', 'Add a test for it.'],
    ['OFFER: Yes, translate it', 'Yes, translate it'],
    ['STEP: Can you start with the museums?', 'Can you start with the museums?'],
    ['**CONFIRM:** Yes, do it', 'Yes, do it'],
    ['`STEP: Add a test`', 'Add a test'],
    ['STEP: Add a test for `useRecall`', 'Add a test for `useRecall`'],
    ['STEP: "Login" and "Logout"', '"Login" and "Logout"'],
    ['The agent wrote code.\n\nSTEP: Add a test for it', 'Add a test for it']
  ])('reads the prompt in %j', (answer, prompt) => {
    expect(suggestionFromAnswer(answer, REPLY)).toBe(prompt);
  });

  it.each([
    '',
    ' \n',
    'DONE',
    'ASKED',
    'ASKED: Which dates are you going?',
    'STEP:',
    'I can’t tell what you want from a greeting alone. NONE',
    'Nothing obvious follows: the agent gave a complete recipe with no step left to do.',
    'Add a test for it',
    'STEP: Which dates are you going? I’ll tell you my dates',
    'CONFIRM: shall I start with the hotel?',
    'OFFER: Nothing obvious follows, as the agent gave a complete recipe with no step left to do at all',
    `STEP: ${'long'.repeat(41)}`
  ])('finds no prompt in %j', (answer) => {
    expect(suggestionFromAnswer(answer, REPLY)).toBeNull();
  });

  it('asks with the start of a long message and the end of a long reply', () => {
    const question = suggestionQuestion(`Fix it. ${'x'.repeat(10_000)}`, `${'y'.repeat(10_000)} No test yet.`);

    expect(question).toContain('Fix it.');
    expect(question).toContain('No test yet.');
    expect(question.length).toBeLessThan(10_500);
  });
});
