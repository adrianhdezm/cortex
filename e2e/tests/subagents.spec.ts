import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'playwright/test';

import { expect, main, openRow, queued, say, startThread, test, unique } from './utils/test.ts';

/** Has Claude start a subagent with a message of its own: the stand-in for its model does so for this message. */
async function askClaude(page: Page, prompt: string, { isWaitedFor = false, description = 'Help out' } = {}): Promise<void> {
  const input = { description, prompt, subagent_type: 'general-purpose', run_in_background: !isWaitedFor };
  await say(page, `call: claude Agent ${JSON.stringify(input)}`);
}

const tickTo = (file: string) => `for i in $(seq 150); do echo tick >> ${file}; sleep 0.2; done`;

test.describe('subagents of Claude', () => {
  test('shows that one was started and nothing it said, and has Claude go on by itself once it is done', async ({ app, page }) => {
    const file = unique('helped');
    await startThread(page, 'Claude');
    await askClaude(page, `run: sleep 2; echo helped > ${file}`);
    await expect(main(page)).toContainText('The command is done');
    await expect(openRow(page)).toHaveAttribute('title', 'Waiting for you');
    expect(app.readFromThread(file)).toBe('');

    // The subagent says the same as Claude, whose own second turn it is that adds one.
    await expect.poll(() => app.readFromThread(file)).toContain('helped');
    await expect(main(page).getByText('The command is done')).toHaveCount(2);
    await sleep(500);

    await expect(main(page).getByText('The command is done')).toHaveCount(2);
    await expect(main(page)).toContainText('Subagent');
    await expect(main(page)).not.toContainText('Bash');
    await expect(openRow(page)).toHaveAttribute('title', 'Waiting for you');
  });

  test('ends one that works in the background as the turn is stopped, and starts no other turn', async ({ app, page }) => {
    const file = unique('ticks');
    await startThread(page, 'Claude');
    await askClaude(page, `run: ${tickTo(file)}`, { description: 'Tick slowly' });
    await expect(main(page)).toContainText('word3 ');
    await expect.poll(() => app.readFromThread(file)).toContain('tick');

    await page.getByRole('button', { name: 'Stop' }).click();
    await expect(main(page)).toContainText('Stopped');

    const ticks = app.readFromThread(file);
    await sleep(1000);
    expect(app.readFromThread(file)).toBe(ticks);
    await expect(openRow(page)).toHaveAttribute('title', 'Waiting for you');
    // Claude would answer to a subagent that was stopped, in a turn of its own.
    await expect(main(page)).not.toContainText('Answer');
    await say(page, 'apples');
    await expect(main(page)).toContainText(/Answer \d: apples/);
  });

  test('gives Claude a message that is to go now while it waits for one', async ({ page }) => {
    await startThread(page, 'Claude');
    await askClaude(page, 'run: sleep 6', { isWaitedFor: true });
    await expect(main(page)).toContainText('Subagent');
    await say(page, 'apples');
    await queued(page).getByRole('button', { name: 'Send now' }).click();

    await expect(queued(page)).toHaveCount(0);
    await expect(main(page)).toContainText(/Answer 2: .*apples/s);
    await expect(main(page).getByText('Stopped')).toHaveCount(0);
  });
});
