import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LOGIN_RETRY_MS, LOGIN_WATCH_MS } from '../../../src/harness/harness.constants.ts';
import type { ModelQuestion } from '../../../src/harness/harness.interface.ts';
import { HarnessService } from '../../../src/harness/harness.service.ts';
import { HarnessSettingsDao } from '../../../src/harness/storage/harness-settings.dao.ts';
import { ConflictError } from '../../../src/platform/errors/conflict.error.ts';
import { DEFAULT_MODELS, fakeHarness, fakeHarnesses, noMcpAccess } from '../../utils/fake-harness.ts';
import { type TestDb, createTestDb } from '../../utils/test-db.ts';

describe('harness.service', () => {
  let daos: TestDb;
  beforeEach(() => {
    daos = createTestDb();
  });
  afterEach(() => {
    daos.close();
  });

  /** A server that is logged in to Claude alone. */
  const onlyClaude = () => {
    const { harness: codex, login } = fakeHarness('codex');
    login.hasCredentials = false;
    const harnesses = new Map([
      ['claude', fakeHarness().harness],
      ['codex', codex]
    ] as const);
    return new HarnessService(daos.db, { harnesses, defaultHarness: 'claude', defaultModels: DEFAULT_MODELS }, noMcpAccess);
  };

  const statusesOf = (harnesses: HarnessService) => harnesses.describe().harnesses.map(({ status }) => status);

  it('keeps the defaults that were picked through a restart, each apart from the others, and says that they changed', () => {
    // Arrange
    const { harnesses } = fakeHarnesses(daos.db);
    const onChange = vi.fn();
    harnesses.onHarnessesChange(onChange);

    // Act
    harnesses.change('codex', { defaultModel: 'gpt-6-luna' });
    harnesses.change('codex', { companionModel: 'gpt-5.6-luna' });
    harnesses.changeCompanion({ isCompanionOn: false });
    harnesses.change('claude', { isDefault: true });
    harnesses.change('codex', { isDefault: true });

    // Assert
    expect(onChange).toHaveBeenCalledTimes(5);
    const { harnesses: restarted } = fakeHarnesses(daos.db);
    expect(restarted.describe()).toEqual({
      harnesses: [
        { id: 'claude', status: 'checking', defaultModel: DEFAULT_MODELS.claude, companionModel: 'claude-haiku-5-5', home: '/data/claude' },
        { id: 'codex', status: 'checking', defaultModel: 'gpt-6-luna', companionModel: 'gpt-5.6-luna', home: '/data/codex' }
      ],
      defaultHarness: 'codex',
      isCompanionOn: false
    });
  });

  it('goes back to its own defaults once those picked are no longer there', () => {
    const settingsDao = new HarnessSettingsDao(daos.db);
    settingsDao.save({ harness: 'codex', isDefault: true });
    settingsDao.save({ harness: 'claude', defaultModel: 'claude-x' });

    const harnesses = onlyClaude();

    expect(harnesses.defaultHarness).toBe('claude');
    expect(harnesses.defaultModel('claude')).toBe(DEFAULT_MODELS.claude);
  });

  it.each([
    ['a model of another harness', { defaultModel: 'claude-opus-5-6' }, 'claude-opus-5-6 is not a model of Codex. Pick one of its own.'],
    ['new threads on a harness it cannot run', { isDefault: true }, 'Codex is not set up on this server.']
  ] as const)('refuses %s, and changes nothing', (_case, changes, message) => {
    const harnesses = onlyClaude();
    const before = harnesses.describe();

    expect(() => harnesses.change('codex', changes)).toThrow(new ConflictError(message));
    expect(harnesses.describe()).toEqual(before);
  });

  describe('a question for the companion', () => {
    const isAnswer = (text: string) => text !== '' && text !== 'Hi! How can I help?';
    const question = { instructions: 'Name it.', content: 'hi', agentModel: 'claude-opus-5-5' as const, isAnswer };
    const setUp = async () => {
      const { harnesses, models } = fakeHarnesses(daos.db);
      await harnesses.check();
      const ask = (signal = new AbortController().signal) => harnesses.ask('claude', question, signal);
      return { harnesses, model: models.claude, ask, asked: () => models.claude.questions.map(({ model }) => model) };
    };
    const onlyFrom = (id: string) => (asked: ModelQuestion) =>
      Promise.resolve(
        asked.model === id ? { type: 'answered' as const, text: `By ${id}` } : { type: 'model_missing' as const, message: 'There is none' }
      );

    it('goes to the small model of the harness, and to another once it is picked', async () => {
      const { harnesses, model, ask } = await setUp();
      model.answer = ({ model }) => Promise.resolve({ type: 'answered', text: model });

      const answers = [await ask()];
      harnesses.change('claude', { companionModel: 'claude-sonnet-5-6' });
      answers.push(await ask());

      expect(answers).toEqual(['claude-haiku-5-5', 'claude-sonnet-5-6']);
    });

    it('goes to the model of the agent when the login has no such model, which is asked again only once it is picked again', async () => {
      // Arrange
      const { harnesses, model, ask, asked } = await setUp();
      model.answer = onlyFrom('claude-opus-5-5');

      // Act
      const answers = [await ask(), await ask()];
      harnesses.change('claude', { companionModel: 'claude-haiku-5-5' });
      answers.push(await ask());

      // Assert
      expect(answers).toEqual(Array.from({ length: 3 }, () => 'By claude-opus-5-5'));
      expect(asked()).toEqual(['claude-haiku-5-5', 'claude-opus-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-opus-5-5']);
    });

    it('goes to the model of the agent too when the companion’s could not answer, and to its own the next time', async () => {
      const { model, ask, asked } = await setUp();
      model.answer = () => Promise.resolve({ type: 'failed', message: 'Too many requests' });

      const answers = [await ask(), await ask()];

      expect(answers).toEqual(['', '']);
      expect(asked()).toEqual(['claude-haiku-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-opus-5-5']);
    });

    it('goes to the model of the agent too when the companion’s says something else than it was asked', async () => {
      const { model, ask, asked } = await setUp();
      model.answer = ({ model }) =>
        Promise.resolve({ type: 'answered', text: model === 'claude-opus-5-5' ? 'Greeting' : 'Hi! How can I help?' });

      await expect(ask()).resolves.toBe('Greeting');

      expect(asked()).toEqual(['claude-haiku-5-5', 'claude-opus-5-5']);
    });

    it('goes to no model while the companion is off, and one under way ends as it is turned off', async () => {
      // Arrange
      const { harnesses, model, ask, asked } = await setUp();
      model.answer = (_question, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(new Error('stopped'));
          });
        });
      const underWay = expect(ask()).rejects.toThrow('stopped');

      // Act
      harnesses.changeCompanion({ isCompanionOn: false });

      // Assert
      await underWay;
      await harnesses.settled();
      await expect(ask()).resolves.toBe('');
      expect(asked()).toHaveLength(1);
    });

    it('goes to no model of a harness that is not set up', async () => {
      const harnesses = onlyClaude();

      await expect(harnesses.ask('codex', question, new AbortController().signal)).resolves.toBe('');
    });
  });

  describe('the logins', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('says how each stands once it was tried, and that this changed', async () => {
      // Arrange
      const { harnesses, logins } = fakeHarnesses(daos.db);
      logins.codex.check = 'refused';
      const onChange = vi.fn();
      harnesses.onHarnessesChange(onChange);
      expect(statusesOf(harnesses)).toEqual(['checking', 'checking']);

      // Act
      await harnesses.check();
      await harnesses.check();

      // Assert
      expect(statusesOf(harnesses)).toEqual(['ready', 'refused']);
      expect([harnesses.has('claude'), harnesses.has('codex')]).toEqual([true, false]);
      expect(onChange).toHaveBeenCalledTimes(2);
    });

    it('notices by itself that a harness is logged in, and out again, until it is closed', async () => {
      // Arrange
      const { harnesses, logins } = fakeHarnesses(daos.db);
      logins.codex.hasCredentials = false;
      harnesses.start();
      await vi.advanceTimersByTimeAsync(0);
      expect(statusesOf(harnesses)).toEqual(['ready', 'not_set_up']);

      // Act and assert
      logins.codex.hasCredentials = true;
      await vi.advanceTimersByTimeAsync(LOGIN_WATCH_MS);
      expect(statusesOf(harnesses)).toEqual(['ready', 'ready']);
      logins.codex.hasCredentials = false;
      await vi.advanceTimersByTimeAsync(LOGIN_WATCH_MS);
      expect(statusesOf(harnesses)).toEqual(['ready', 'not_set_up']);
      harnesses.close();
      logins.codex.hasCredentials = true;
      await vi.advanceTimersByTimeAsync(LOGIN_WATCH_MS);
      expect(statusesOf(harnesses)).toEqual(['ready', 'not_set_up']);
    });

    it('tries one that did not work again after a while, and leaves one that works alone', async () => {
      // Arrange
      const { harnesses, logins } = fakeHarnesses(daos.db);
      logins.codex.check = 'unverified';
      harnesses.start();
      await vi.advanceTimersByTimeAsync(LOGIN_WATCH_MS);
      expect(harnesses.has('codex')).toBe(true);

      // Act
      logins.codex.check = 'ready';
      await vi.advanceTimersByTimeAsync(LOGIN_RETRY_MS);

      // Assert
      expect(statusesOf(harnesses)).toEqual(['ready', 'ready']);
      expect([logins.claude.checks, logins.codex.checks]).toEqual([1, 2]);
      harnesses.close();
    });

    it('takes a check that throws for a login that could not be tried', async () => {
      const { harness } = fakeHarness();
      const broken = { ...harness, checkLogin: () => Promise.reject(new Error('no such program')) };
      const available = { harnesses: new Map([['claude', broken]] as const), defaultHarness: undefined, defaultModels: DEFAULT_MODELS };
      const harnesses = new HarnessService(daos.db, available, noMcpAccess);

      await harnesses.check();

      expect(statusesOf(harnesses)).toEqual(['unverified']);
    });

    it('has new threads on a harness that can run, and on the one that was picked once it can', async () => {
      // Arrange
      const { harnesses, logins } = fakeHarnesses(daos.db);
      harnesses.change('claude', { isDefault: true });
      logins.claude.check = 'refused';

      // Act and assert
      await harnesses.check();
      expect(harnesses.defaultHarness).toBe('codex');
      logins.codex.hasCredentials = false;
      await harnesses.check();
      expect(harnesses.defaultHarness).toBe('claude');
      logins.codex.hasCredentials = true;
      logins.claude.check = 'ready';
      await harnesses.check();
      expect(harnesses.defaultHarness).toBe('claude');
    });
  });
});
