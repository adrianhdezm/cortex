import {
  type CompanionChanges,
  HARNESS_NAME,
  type HarnessChanges,
  type HarnessId,
  type HarnessStatus,
  type Harnesses,
  MODELS,
  type ModelId,
  SMALL_MODEL,
  harnessIdSchema,
  isModelOf,
  needsSetup
} from '@cortex/protocol';

import type { DbClient } from '../platform/database/client.ts';
import { ConflictError } from '../platform/errors/conflict.error.ts';
import { Emitter } from '../platform/lib/emitter.ts';
import { PendingWork } from '../platform/lib/pending-work.ts';
import { logger } from '../platform/logger.ts';
import { type HarnessMachine, createHarnessMachine } from './actors/harness.actor.ts';
import { sessionFor } from './actors/harness.utils.ts';
import { type HarnessSet, type HarnessSettings, harnessesFrom } from './adapters/harness.factory.ts';
import { LOGIN_CHECK_TIMEOUT_MS, LOGIN_LOG, LOGIN_RETRY_MS, LOGIN_WATCH_MS } from './harness.constants.ts';
import type { Harness, ModelQuestion, OpenMcpAccess } from './harness.interface.ts';
import { CompanionSettingsDao } from './storage/companion-settings.dao.ts';
import { HarnessSettingsDao } from './storage/harness-settings.dao.ts';

/**
 * A question of the app's own, about a thread: `agentModel` is what the agent of that thread runs on, and `isAnswer` tells an answer
 * from what a small model may say instead, such as a reply to the message it is asked about.
 */
export interface CompanionQuestion extends Omit<ModelQuestion, 'model'> {
  readonly agentModel: ModelId;
  readonly isAnswer: (text: string) => boolean;
}

/**
 * The harnesses, how the login of each stands, what runs their sessions, and what was picked for them, which goes before what `.env`
 * says. Who else needs a harness names it by its id.
 *
 * A harness can be logged in and out while the server runs, so none is left out: the service watches whether each has a login, tries
 * the ones there are, and says when that changes what can run.
 */
export class HarnessService {
  readonly #harnesses: ReadonlyMap<HarnessId, Harness>;
  readonly #statuses = new Map<HarnessId, HarnessStatus>();
  /** The check of each harness that is under way. */
  readonly #checks = new Map<HarnessId, Promise<void>>();
  /** When the login of each was last tried. */
  readonly #checkedAt = new Map<HarnessId, number>();
  /** The companion models a login turned out not to have, until one is picked again or the server restarts. */
  readonly #missingModels = new Set<ModelId>();
  /** Ends the companions' questions that are under way as they are turned off. */
  #companionOff = new AbortController();
  readonly #defaultModels: Readonly<Record<HarnessId, ModelId>>;
  readonly #defaultHarness: HarnessId | undefined;
  readonly #settingsDao: HarnessSettingsDao;
  readonly #companionSettingsDao: CompanionSettingsDao;
  readonly #closing = new PendingWork();
  readonly #stopping = new AbortController();
  readonly #changes = new Emitter();
  #watch: NodeJS.Timeout | undefined;
  /** The machine of one session, for a thread to start. */
  readonly machine: HarnessMachine;

  /** `openMcpAccess` is how a session reaches the MCP servers of its agent. */
  constructor(db: DbClient, { harnesses, defaultHarness, defaultModels }: HarnessSet, openMcpAccess: OpenMcpAccess) {
    this.#settingsDao = new HarnessSettingsDao(db);
    this.#companionSettingsDao = new CompanionSettingsDao(db);
    this.#harnesses = harnesses;
    for (const harness of harnesses.values()) {
      this.#statuses.set(harness.id, harness.hasCredentials() ? 'checking' : 'not_set_up');
    }
    this.#defaultModels = defaultModels;
    this.#defaultHarness = defaultHarness;
    const onFailure = (id: HarnessId): void => void this.#check(id);
    this.machine = createHarnessMachine({ session: sessionFor({ harnesses, closing: this.#closing, openMcpAccess, onFailure }) });
  }

  /** With every harness there is. */
  static fromSettings(db: DbClient, settings: HarnessSettings, openMcpAccess: OpenMcpAccess): HarnessService {
    return new HarnessService(db, harnessesFrom(settings), openMcpAccess);
  }

  /** Tries each login, and goes on looking for those that come, go or start to work, until `close`. */
  start(): void {
    void this.check();
    this.#watch = setInterval(() => {
      for (const id of this.#harnesses.keys()) {
        if (this.#isDue(id)) {
          void this.#check(id);
        }
      }
    }, LOGIN_WATCH_MS);
  }

  /** Stops looking, and ends the checks under way. `settled` waits for them. */
  close(): void {
    clearInterval(this.#watch);
    this.#stopping.abort();
  }

  /** Calls the listener when what `describe` says of a harness changes: how its login stands, or what is picked for it. */
  onHarnessesChange(listener: () => void): void {
    this.#changes.on(listener);
  }

  /** Tries every login again, and settles once each was. */
  async check(): Promise<void> {
    await Promise.all([...this.#harnesses.keys()].map((id) => this.#check(id)));
  }

  /**
   * The harness whose built-in agent a new thread is with: the one that was picked, or else the one `.env` names, for as long as it
   * can run, or else the first that can. With none that can, it is the one it would be if all could.
   */
  get defaultHarness(): HarnessId {
    const inOrder = [this.#settingsDao.getDefault()?.harness, this.#defaultHarness, ...harnessIdSchema.options].filter(
      (id) => id !== undefined
    );
    return inOrder.find((id) => this.has(id)) ?? inOrder[0] ?? 'claude';
  }

  /** Every harness as the clients get it, also one that is not logged in. */
  describe(): Harnesses {
    const harnesses = [...this.#harnesses.values()].map(({ id, home }) => ({
      id,
      status: this.#statusOf(id),
      defaultModel: this.defaultModel(id),
      companionModel: this.#companionModel(id),
      home
    }));
    return { harnesses, defaultHarness: this.defaultHarness, isCompanionOn: this.isCompanionOn };
  }

  /** Picks a default. Throws `ConflictError` for a model of another harness, and for new threads on one that is not set up. */
  change(id: HarnessId, { defaultModel, companionModel, isDefault }: HarnessChanges): Harnesses {
    // Not `isModelOf`: with every harness it could be, the guard leaves no model to name in the refusal.
    const models: readonly string[] = MODELS[id];
    const other = [defaultModel, companionModel].find((model) => model !== undefined && !models.includes(model));
    if (other !== undefined) {
      throw new ConflictError(`${other} is not a model of ${HARNESS_NAME[id]}. Pick one of its own.`);
    }
    if (isDefault === true && !this.has(id)) {
      throw new ConflictError(`${HARNESS_NAME[id]} is not set up on this server.`);
    }
    this.#settingsDao.save({ harness: id, defaultModel, companionModel, isDefault });
    if (companionModel !== undefined) {
      this.#missingModels.delete(companionModel);
    }
    this.#changes.emit();
    return this.describe();
  }

  /** Whether threads have a companion: they do until it is turned off. */
  get isCompanionOn(): boolean {
    return this.#companionSettingsDao.get()?.isOn ?? true;
  }

  /** Turns the companion of every thread on or off. Off, no model is asked anything for one, and what was being asked ends at once. */
  changeCompanion({ isCompanionOn }: CompanionChanges): Harnesses {
    this.#companionSettingsDao.save({ isOn: isCompanionOn });
    if (!isCompanionOn) {
      this.#companionOff.abort();
      this.#companionOff = new AbortController();
    }
    this.#changes.emit();
    return this.describe();
  }

  /** Whether the harness can run, as far as is known: it has a login, which was not refused. */
  has(id: HarnessId): boolean {
    return !needsSetup(this.#statusOf(id));
  }

  /**
   * The model of an agent on the harness that names none, also for a harness that is not set up: the one that was picked, for as
   * long as there is such a model.
   */
  defaultModel(id: HarnessId): ModelId {
    const picked = this.#settingsDao.get({ harness: id })?.defaultModel ?? null;
    return picked !== null && isModelOf(id, picked) ? picked : this.#defaultModels[id];
  }

  /**
   * Asks the companion model of the harness, and once more the model of the agent when that one does not answer, or not what it was asked. One the login does not
   * have is not asked again. Empty when neither answers, on a harness that is not set up, and while the companion is off; rejects once the signal aborts, or
   * the companion is turned off.
   */
  ask(id: HarnessId, question: CompanionQuestion, signal: AbortSignal): Promise<string> {
    const answer = this.#askInTurn(id, question, AbortSignal.any([signal, this.#companionOff.signal]));
    // The server waits for its process before it stops, whatever comes of it.
    this.#closing.add(Promise.allSettled([answer]));
    return answer;
  }

  /** Settles once the process of each session that was closed so far has ended, and each check and question under way. */
  settled(): Promise<void> {
    return this.#closing.settled();
  }

  /** What the companion of the harness's threads runs on: the one that was picked, for as long as there is such a model. */
  #companionModel(id: HarnessId): ModelId {
    const picked = this.#settingsDao.get({ harness: id })?.companionModel ?? null;
    return picked !== null && isModelOf(id, picked) ? picked : SMALL_MODEL[id];
  }

  async #askInTurn(id: HarnessId, { agentModel, isAnswer, ...question }: CompanionQuestion, signal: AbortSignal): Promise<string> {
    const harness = this.#harnesses.get(id);
    if (!harness || !this.has(id) || !this.isCompanionOn) {
      return '';
    }
    const companionModel = this.#companionModel(id);
    const models = new Set(this.#missingModels.has(companionModel) ? [agentModel] : [companionModel, agentModel]);
    for (const model of models) {
      const answer = await harness.ask({ ...question, model }, signal);
      if (answer.type === 'answered' && isAnswer(answer.text)) {
        return answer.text;
      }
      // Not what it said, which is of a thread: only how long it was.
      const reason = answer.type === 'answered' ? `it said something else, ${String(answer.text.length)} characters long` : answer.message;
      logger.warn({ harness: id, model, reason }, 'companion model did not answer');
      if (answer.type === 'model_missing') {
        this.#missingModels.add(model);
      }
    }
    return '';
  }

  #statusOf(id: HarnessId): HarnessStatus {
    return this.#statuses.get(id) ?? 'not_set_up';
  }

  /** Whether a harness got a login or lost it since it was last tried, or has one that did not work then and may by now. */
  #isDue(id: HarnessId): boolean {
    const status = this.#statusOf(id);
    if (this.#harnesses.get(id)?.hasCredentials() !== (status !== 'not_set_up')) {
      return true;
    }
    const isRetried = status === 'unverified' || status === 'refused';
    return isRetried && Date.now() - (this.#checkedAt.get(id) ?? 0) >= LOGIN_RETRY_MS;
  }

  /** Tries the login of a harness, unless that is under way, and says when it stands otherwise by now. */
  #check(id: HarnessId): Promise<void> {
    const underWay = this.#checks.get(id);
    if (underWay) {
      return underWay;
    }
    if (this.#stopping.signal.aborted) {
      return Promise.resolve();
    }
    const check = this.#tryLogin(id).finally(() => {
      this.#checks.delete(id);
    });
    this.#checks.set(id, check);
    this.#closing.add(check);
    return check;
  }

  async #tryLogin(id: HarnessId): Promise<void> {
    const harness = this.#harnesses.get(id);
    if (!harness) {
      return;
    }
    const signal = AbortSignal.any([this.#stopping.signal, AbortSignal.timeout(LOGIN_CHECK_TIMEOUT_MS)]);
    let found: HarnessStatus = 'not_set_up';
    try {
      found = harness.hasCredentials() ? await harness.checkLogin(signal) : 'not_set_up';
    } catch (err) {
      logger.error({ err, harness: id }, 'login not checked');
      found = 'unverified';
    }
    // One that was logged out meanwhile has nothing left that could work.
    const status = harness.hasCredentials() ? found : 'not_set_up';
    this.#checkedAt.set(id, Date.now());
    if (this.#stopping.signal.aborted || status === this.#statusOf(id)) {
      return;
    }
    this.#statuses.set(id, status);
    logger.info(`${HARNESS_NAME[id]}: ${LOGIN_LOG[status]}`);
    this.#changes.emit();
  }
}
