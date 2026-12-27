import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';

import { ThreadPage } from '~/pages/thread.page';
import { noOpenThread } from '~/state/open-thread/open-thread.reducer';

import { PageFrame } from '../utils/page-frame';
import type { OpenThreadStub } from '../utils/stub-contexts';
import { StubContexts } from '../utils/stub-contexts';

function Screen(open: Partial<OpenThreadStub>) {
  return (
    <StubContexts open={{ ...noOpenThread, threadId: 'a', entries: [{ role: 'user', content: 'list files' }], status: 'working', ...open }}>
      <PageFrame>
        <ThreadPage />
      </PageFrame>
    </StubContexts>
  );
}

describe('message-composer, with a message taken out of the queue to be edited', () => {
  const editedMessage = { content: 'And the plan?', files: [], commandId: crypto.randomUUID() };

  it('edits it in the message box, and has the draft back once it is sent', async () => {
    // Arrange
    const send = vi.fn();
    const screen = await render(<Screen send={send} />);
    const input = page.getByRole('textbox', { name: 'Message' });
    await input.fill('my draft');

    // Act
    await screen.rerender(<Screen send={send} editedMessage={editedMessage} />);
    await expect.element(input).toHaveValue('And the plan?');
    await expect.element(input).toHaveAccessibleDescription(/Editing a queued message\. Your draft comes back once it is sent\./);
    await userEvent.keyboard(' And when?{Enter}');
    await screen.rerender(<Screen send={send} />);

    // Assert
    expect(send).toHaveBeenCalledExactlyOnceWith('And the plan? And when?', { files: [] });
    await expect.element(input).toHaveValue('my draft');
    expect(page.getByText('Editing a queued message', { exact: false }).query()).toBeNull();
  });

  it('takes nothing typed until it is there, which would go to the draft', async () => {
    // Arrange
    const editRequest = editedMessage.commandId;
    const send = vi.fn();
    const screen = await render(<Screen send={send} />);
    const input = page.getByRole('textbox', { name: 'Message' });
    await input.fill('my draft');

    // Act
    await screen.rerender(<Screen send={send} editRequest={editRequest} />);
    await userEvent.keyboard(' too soon{Enter}');
    expect(send).not.toHaveBeenCalled();
    await expect.element(input).toHaveValue('my draft');
    await screen.rerender(<Screen send={send} editedMessage={editedMessage} />);
    await userEvent.keyboard(' And when?{Enter}');

    // Assert
    expect(send).toHaveBeenCalledExactlyOnceWith('And the plan? And when?', { files: [] });
    await expect.element(input).toHaveValue('my draft');
  });

  it('can be typed in meanwhile without a connection, as the message may be long in coming', async () => {
    await render(<Screen editRequest={editedMessage.commandId} isConnected={false} />);
    const input = page.getByRole('textbox', { name: 'Message' });

    await input.fill('my draft');

    await expect.element(input).toHaveValue('my draft');
  });

  it('says it again as it was when the edit is cancelled', async () => {
    // Arrange
    const send = vi.fn();
    await render(<Screen send={send} editedMessage={editedMessage} />);
    const input = page.getByRole('textbox', { name: 'Message' });
    await input.fill('Never mind');

    // Act
    await page.getByRole('button', { name: 'Cancel edit' }).click();

    // Assert
    expect(send).toHaveBeenCalledExactlyOnceWith('And the plan?', { files: [] });
    await expect.element(input).toHaveValue('');
  });

  it('keeps it while the server cannot be reached, which could not take it back', async () => {
    const send = vi.fn();
    await render(<Screen send={send} editedMessage={editedMessage} isConnected={false} />);

    await page.getByRole('button', { name: 'Cancel edit' }).click({ force: true });

    expect(send).not.toHaveBeenCalled();
    await expect.element(page.getByRole('textbox', { name: 'Message' })).toHaveValue('And the plan?');
  });
});
