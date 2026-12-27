import { SLOW_WORDS } from './utils/model-script.ts';
import { AGENTS, askSubagent, expect, main, openRow, queued, say, startThread, test, unique } from './utils/test.ts';

const WHOLE_REPLY = SLOW_WORDS.join(' ');

test.describe('threads', () => {
  for (const agent of AGENTS) {
    test(`shows a reply as ${agent} writes it, also after leaving the thread, and keeps it`, async ({ page }) => {
      const message = unique('Write slowly');
      await startThread(page, agent);
      await say(page, message);
      await expect(main(page)).toContainText('word3 ');

      await page.getByRole('link', { name: 'Agents' }).click();
      await expect(page.getByRole('heading', { name: 'Agents' })).toBeVisible();
      await expect(page.getByRole('button', { name: message, exact: true })).toHaveAttribute('title', 'The agent is working');
      await page.goBack();

      await expect(main(page)).toContainText('word1 word2 word3');
      await expect(main(page).getByText('word1 ')).not.toContainText('word40');
      await expect(main(page).getByText(WHOLE_REPLY)).toHaveCount(1);
      await page.reload();
      await expect(main(page).getByText(WHOLE_REPLY)).toHaveCount(1);
    });

    test(`names a thread with ${agent} by what its first message is about, and keeps that name`, async ({ page }) => {
      const title = unique('Fix the login');
      await startThread(page, agent);

      await say(page, `Can you have a look at the login page? You can call this thread ${title}`);

      await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible();
      await expect(main(page)).toContainText('Answer 1: Can you have a look');
      await page.reload();
      await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible();
    });

    test(`suggests what to say to ${agent} next, also after a reload, and sends it only when asked to`, async ({ page }) => {
      const box = page.getByRole('textbox', { name: 'Message' });
      await startThread(page, agent);
      await say(page, 'Fix the login, then suggest Add a test');
      await expect(box).toHaveAttribute('placeholder', /^Add a test/);
      await page.reload();
      await expect(box).toHaveAttribute('placeholder', /^Add a test/);

      await box.press('Tab');
      await expect(box).toHaveValue('Add a test');
      await expect(main(page)).not.toContainText('Answer 2');
      await box.press('Enter');

      await expect(main(page)).toContainText('Answer 2: Add a test');
      await expect(box).not.toHaveAttribute('placeholder', /^Add a test/);
    });

    test(`has ${agent} answer messages that waited one by one, in order, also after a reload`, async ({ page }) => {
      await startThread(page, agent);
      await say(page, 'run: sleep 3');
      await expect(main(page)).toContainText('Bash');

      await say(page, 'apples');
      await say(page, 'pears');
      await expect(queued(page)).toHaveText([/apples/, /pears/]);
      await page.reload();
      await expect(queued(page)).toHaveText([/apples/, /pears/]);

      await expect(main(page)).toContainText(/The command is done.*Answer 2: apples.*Answer 3: pears/s);
      await expect(queued(page)).toHaveCount(0);
    });
  }

  test('goes on with the turn of Codex once a subagent is done, and shows nothing it said', async ({ page }) => {
    await startThread(page, 'Codex');
    await askSubagent(page, 'pears');

    await expect(main(page).getByText(WHOLE_REPLY).first()).toBeVisible();
    await expect(openRow(page)).toHaveAttribute('title', 'Waiting for you');
    await page.reload();
    await expect(main(page).getByText(WHOLE_REPLY).first()).toBeVisible();
    await expect(main(page)).not.toContainText('Answer 1: pears');
  });

  test('gives Codex a message that is to go now while it waits for a subagent', async ({ page }) => {
    await startThread(page, 'Codex');
    await askSubagent(page, 'run: sleep 25');
    await expect(main(page).getByText(WHOLE_REPLY).first()).toBeVisible();
    await say(page, 'call: collaboration wait_agent {"timeout_ms":60000}');
    await expect(main(page)).toContainText('Wait for subagents');

    await say(page, 'apples');
    await queued(page).getByRole('button', { name: 'Send now' }).click();

    await expect(main(page)).toContainText('Answer 3: apples');
    await expect(queued(page)).toHaveCount(0);
  });
});
