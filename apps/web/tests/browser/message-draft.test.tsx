import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';

import { ThreadPage } from '~/pages/thread.page';

import { PageFrame } from '../utils/page-frame';
import { bothHarnesses } from '../utils/stub-api';
import { type OpenThreadStub, StubContexts } from '../utils/stub-contexts';

function Screen(open: Partial<OpenThreadStub>) {
  return (
    <StubContexts open={{ threadId: 'a', ...open }}>
      <PageFrame>
        <ThreadPage />
      </PageFrame>
    </StubContexts>
  );
}

describe('message-draft', () => {
  it('has the draft of each thread back when the thread is opened again, until it is sent', async () => {
    // Arrange
    const screen = await render(<Screen />);
    const input = page.getByRole('textbox', { name: 'Message' });
    await input.fill('half a thought');

    // Act and assert
    await screen.rerender(<Screen threadId="b" />);
    await expect.element(input).toHaveValue('');
    await input.fill('another');
    await screen.rerender(<Screen threadId="a" />);
    await expect.element(input).toHaveValue('half a thought');

    await userEvent.keyboard('!{Enter}');
    await screen.unmount();
    await render(<Screen threadId="a" />);
    await expect.element(input).toHaveValue('');
  });

  it('brings back what was sent with the arrows, until it is changed', async () => {
    // Arrange
    await render(
      <Screen
        entries={[
          { role: 'user', content: 'list files' },
          { role: 'user', content: 'list files' },
          { role: 'user', content: 'first\nsecond' }
        ]}
      />
    );
    const input = page.getByRole('textbox', { name: 'Message' });
    await expect.element(input).toHaveFocus();

    // Act and assert
    await userEvent.keyboard('{ArrowUp}');
    await expect.element(input).toHaveValue('first\nsecond');
    await userEvent.keyboard('{ArrowUp}');
    await expect.element(input).toHaveValue('list files');
    await userEvent.keyboard('{ArrowUp}');
    await expect.element(input).toHaveValue('list files');
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(input).toHaveValue('first\nsecond');
    await userEvent.keyboard('!{ArrowUp}');
    await expect.element(input).toHaveValue('first\nsecond!');
    await input.clear();
    await userEvent.keyboard('{ArrowUp}{ArrowDown}');
    await expect.element(input).toHaveValue('');
  });

  it('shows what is suggested in the empty box, and Tab puts it in without sending it', async () => {
    // Arrange
    const send = vi.fn();
    await render(<Screen suggestedPrompt="Add a test" send={send} />);
    const input = page.getByRole('textbox', { name: 'Message' });
    await expect.element(input).toHaveAttribute('placeholder', 'Add a test  (Tab)');
    await expect.element(input).toHaveFocus();

    // Act
    await userEvent.keyboard('{Tab}');
    await userEvent.keyboard(' for it');

    // Assert
    await expect.element(input).toHaveValue('Add a test for it');
    expect(send).not.toHaveBeenCalled();
  });

  it('leaves Tab as it is once something is typed, and Enter sends no suggestion', async () => {
    const send = vi.fn();
    await render(<Screen suggestedPrompt="Add a test" send={send} />);
    const input = page.getByRole('textbox', { name: 'Message' });
    await expect.element(input).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('no{Tab}');

    expect(send).not.toHaveBeenCalled();
    await expect.element(input).toHaveValue('no');
    await expect.element(input).not.toHaveFocus();
  });

  it.each<[string, Partial<OpenThreadStub>, boolean]>([
    ['the agent works', { status: 'working' }, true],
    ['there is no connection', { isConnected: false }, true],
    ['the companion is turned off', {}, false]
  ])('suggests nothing while %s', async (_case, open, isCompanionOn) => {
    await render(
      <StubContexts
        open={{ threadId: 'a', suggestedPrompt: 'Add a test', ...open }}
        agents={{ harnesses: { ...bothHarnesses, isCompanionOn } }}
      >
        <PageFrame>
          <ThreadPage />
        </PageFrame>
      </StubContexts>
    );

    const input = page.getByRole('textbox', { name: 'Message' });
    await expect.element(input).toBeInTheDocument();
    await expect.element(input).not.toHaveAttribute('placeholder', expect.stringContaining('Add a test') as unknown as string);
  });
});
