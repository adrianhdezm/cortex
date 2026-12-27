import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { type Page, test as base, expect } from 'playwright/test';

import { startFakeModels } from './fake-models.ts';
import { RunningApp } from './running-app.ts';

/** What the agents run on, as the app names it. The built-in agent of each is it with "Agent" after it. */
export const AGENTS = ['Claude', 'Codex'] as const;

/** Playwright's `test`, with the app running: one for each worker, on a port and with data of its own. */
export const test = base.extend<{ serverLog: undefined }, { app: RunningApp }>({
  app: [
    // Playwright reads which fixtures this one needs from the pattern, and takes no other parameter.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, { project }) => {
      // Not in a temporary folder, which agents can read all of, as the data of a real one is not.
      mkdirSync(project.outputDir, { recursive: true });
      const folder = mkdtempSync(path.join(project.outputDir, 'app-'));
      const models = await startFakeModels();
      const app = await RunningApp.create(folder, models.url);
      await use(app);
      await app.stop();
      models.close();
      // An agent can still be writing to its home as it ends.
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
    { scope: 'worker' }
  ],
  baseURL: async ({ app }, use) => {
    await use(app.url);
  },
  serverLog: [
    async ({ app }, use, testInfo) => {
      await use(undefined);
      if (testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach('server.log', { body: app.log, contentType: 'text/plain' });
      }
    },
    { auto: true }
  ]
});

export { expect };

/** A name no other test has used: those of one worker share a server, and what it keeps. */
export const unique = (name: string) => `${name}-${randomUUID().slice(0, 8)}`;

/** The page beside the sidebar: the open thread, or whichever page is open. */
export const main = (page: Page) => page.getByRole('main');

/** Opens the app and starts a thread with a built-in agent. */
export async function startThread(page: Page, agent: (typeof AGENTS)[number]): Promise<void> {
  await page.goto('/');
  await page.getByLabel('New Thread', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Agent' }).click();
  await page.getByRole('option', { name: `${agent} Agent`, exact: true }).click();
}

/** The button of the message box that shows the model and the effort of the next message, and opens the menu they are picked in. */
export const runPicker = (page: Page) => page.getByRole('button', { name: 'Model and effort' });

/** Picks the latest model of a family for the next message, by its name. */
export async function pickModel(page: Page, model: string): Promise<void> {
  await runPicker(page).click();
  await page.getByRole('menuitemradio', { name: model, exact: true }).click();
  // The menu stays open, for the effort.
  await page.keyboard.press('Escape');
}

export async function say(page: Page, message: string): Promise<void> {
  const box = page.getByRole('textbox', { name: 'Message' });
  await box.fill(message);
  await box.press('Enter');
}

/** Has Codex start a subagent with a message of its own, then write slowly: the stand-in for its model does so for this message. */
export async function askSubagent(page: Page, message: string): Promise<void> {
  await say(page, `call: collaboration spawn_agent ${JSON.stringify({ task_name: 'slowly', message, fork_turns: 'none' })}`);
}

/** The row of the open thread in the sidebar, whose title says what its agent is at. */
export const openRow = (page: Page) => page.getByRole('navigation', { name: 'Threads' }).locator('[aria-current=true]');

export const queued = (page: Page) => page.getByRole('list', { name: 'Queued messages' }).getByRole('listitem');
