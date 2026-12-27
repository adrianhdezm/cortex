import { describe, expect, it } from 'vitest';

import { isSuggestionAnswer, suggestionFromAnswer, suggestionQuestion } from '../../../../src/thread/helpers/prompt-suggestion.helper.ts';

describe('prompt-suggestion.helper', () => {
  it.each([
    ['Add a test for it', 'Add a test for it'],
    [' "Add a test for it."\n', 'Add a test for it.'],
    ['Yes, do it', 'Yes, do it'],
    ['Add a test for `useRecall`', 'Add a test for `useRecall`'],
    ['"Login" and "Logout"', '"Login" and "Logout"'],
    ['Remove none of them', 'Remove none of them']
  ])('reads the prompt in %j', (answer, prompt) => {
    expect(suggestionFromAnswer(answer)).toBe(prompt);
  });

  it.each([
    '',
    ' \n',
    'NONE',
    'none.',
    'A greeting asks for nothing, so there is no clear next message. NONE',
    'One line\nand another',
    'long '.repeat(40)
  ])('finds no prompt in %j', (answer) => {
    expect(suggestionFromAnswer(answer)).toBeNull();
  });

  it.each([
    ['Add a test for it', true],
    ['NONE', true],
    ['"None."', true],
    ['A greeting asks for nothing, so there is no clear next message.\n\n**NONE**', true],
    ['', false],
    ['Lisbon is the capital.\n\nIt is on the coast.', false]
  ])('knows whether %j is what it was asked', (answer, isAnswer) => {
    expect(isSuggestionAnswer(answer)).toBe(isAnswer);
  });

  it('asks with the start of a long message and the end of a long reply', () => {
    const question = suggestionQuestion(`Fix it. ${'x'.repeat(10_000)}`, `${'y'.repeat(10_000)} No test yet.`);

    expect(question).toContain('Fix it.');
    expect(question).toContain('No test yet.');
    expect(question.length).toBeLessThan(10_400);
  });
});
