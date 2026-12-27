import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ClaudeHarness } from '../../../../src/harness/adapters/claude/claude-harness.ts';
import { CodexHarness } from '../../../../src/harness/adapters/codex/codex-harness.ts';
import type { Harness } from '../../../../src/harness/harness.interface.ts';
import { type ModelBehavior, startAnsweringModel } from '../../../utils/answering-model.ts';
import { stubClaudeEnv } from '../../../utils/real-harnesses.ts';

const claude = (home: string, url: string): Harness => {
  stubClaudeEnv(url, home);
  return new ClaudeHarness(home, { privatePaths: [] });
};
const codex = (home: string, url: string): Harness =>
  new CodexHarness(home, { apiKey: 'not-a-key', gateway: { baseUrl: `${url}/v1`, name: 'Test' } });

// The real Agent SDK and the Codex that is installed, against a stand-in for their models: what `Harness.ask` promises of both.
describe('harness question', { timeout: 30_000 }, () => {
  describe.each([
    { name: 'Claude', model: 'claude-haiku-5-5', transcripts: 'projects', tools: ['"Bash"', '"Write"'], harnessAt: claude },
    { name: 'Codex', model: 'gpt-6-luna', transcripts: 'sessions', tools: ['### `exec_command`'], harnessAt: codex }
  ] as const)('on $name', ({ model, transcripts, tools, harnessAt }) => {
    let home: string;
    let closeModel: (() => void) | undefined;

    /** Asks, with a model that does this. */
    const setUp = async (behavior: ModelBehavior) => {
      const { url, requests, close } = await startAnsweringModel(behavior);
      closeModel = close;
      const harness = harnessAt(home, url);
      const ask = (content: string, signal = new AbortController().signal) =>
        harness.ask({ model, instructions: 'Name the thread.', content }, signal);
      return { ask, requests };
    };

    beforeEach(() => {
      home = path.join(realpathSync(mkdtempSync(path.join(tmpdir(), 'harness-question-test-'))), 'home');
      mkdirSync(home);
    });
    afterEach(() => {
      vi.unstubAllEnvs();
      closeModel?.();
      // Claude can still be writing to its home as it ends.
      rmSync(path.dirname(home), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    });

    it('gives the answer of the model that was asked, which had no tool to run commands with, and keeps no transcript', async () => {
      const { ask, requests } = await setUp({ type: 'answers', text: 'Fix the login' });

      const answer = await ask('/clear the login is broken, see @package.json');

      expect(answer).toEqual({ type: 'answered', text: 'Fix the login' });
      expect(requests.map((request) => request.model)).toEqual([model]);
      const [{ body } = { body: '' }] = requests;
      expect(body).toContain('Name the thread.');
      expect(body).toContain('/clear the login is broken, see @package.json');
      expect(tools.filter((tool) => body.includes(tool))).toEqual([]);
      const kept = path.join(home, transcripts);
      expect(existsSync(kept) ? readdirSync(kept, { recursive: true }).filter((name) => String(name).endsWith('.jsonl')) : []).toEqual([]);
    });

    it('says that there is no such model', async () => {
      const { ask } = await setUp({ type: 'missing' });

      await expect(ask('hi')).resolves.toMatchObject({ type: 'model_missing' });
    });

    it('says why the model did not answer', async () => {
      const { ask } = await setUp({ type: 'refuses' });

      const answer = await ask('hi');

      expect(answer).toMatchObject({ type: 'failed' });
      expect(answer.type === 'failed' && answer.message).toContain('not today');
    });

    it('stops once nobody waits for the answer', async () => {
      const { ask, requests } = await setUp({ type: 'hangs' });
      const abort = new AbortController();
      const answer = expect(ask('hi', abort.signal)).rejects.toThrow();

      await vi.waitFor(
        () => {
          expect(requests).toHaveLength(1);
        },
        { timeout: 20_000 }
      );
      abort.abort();

      await answer;
    });
  });
});
