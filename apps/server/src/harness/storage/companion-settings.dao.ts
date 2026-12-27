import { eq } from 'drizzle-orm';

import type { DbClient } from '../../platform/database/client.ts';
import { type CompanionSettingsModel, type SaveCompanionSettingsInput, companionSettings } from './companion-settings.schema.ts';

/** The one row there is. */
const ROW = 1;

/** What was picked for the companions of all threads. */
export class CompanionSettingsDao {
  readonly #db: DbClient;

  constructor(db: DbClient) {
    this.#db = db;
  }

  /** `null` until something was picked. */
  get(): CompanionSettingsModel | null {
    return this.#db.select().from(companionSettings).where(eq(companionSettings.id, ROW)).get() ?? null;
  }

  save({ isOn }: SaveCompanionSettingsInput): void {
    this.#db.insert(companionSettings).values({ id: ROW, isOn }).onConflictDoUpdate({ target: companionSettings.id, set: { isOn } }).run();
  }
}
