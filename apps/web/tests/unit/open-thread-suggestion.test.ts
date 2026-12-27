import { describe, expect, it } from 'vitest';

import { type OpenThreadState, noOpenThread, openThreadReducer } from '~/state/open-thread/open-thread.reducer';

const open: OpenThreadState = { ...noOpenThread, threadId: 'a' };
const suggested = openThreadReducer(open, {
  type: 'received',
  event: { type: 'prompt_suggested', threadId: 'a', prompt: 'Add a test' }
});

describe('open-thread, suggestions', () => {
  it('holds what is suggested to say next', () => {
    expect(suggested.suggestedPrompt).toBe('Add a test');
  });

  it('drops it as a message is sent', () => {
    const sent = openThreadReducer(suggested, {
      type: 'sent',
      content: 'hi',
      files: [],
      commandId: 'send-hi',
      model: null,
      effort: null,
      isAside: false
    });

    expect(sent.suggestedPrompt).toBeNull();
  });

  it('drops it as a turn starts, also one of another page', () => {
    const started = openThreadReducer(suggested, { type: 'received', event: { type: 'turn_started', threadId: 'a' } });

    expect(started.suggestedPrompt).toBeNull();
  });
});
