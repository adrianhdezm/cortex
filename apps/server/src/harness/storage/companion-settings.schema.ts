import { integer, sqliteTable } from 'drizzle-orm/sqlite-core';
import { createSelectSchema } from 'drizzle-zod';
import type { z } from 'zod';

/** What was picked on the settings page for the companions of all threads, in one row: without it, they are on. */
export const companionSettings = sqliteTable('companion_settings', {
  id: integer('id').primaryKey(),
  isOn: integer('is_on', { mode: 'boolean' }).notNull()
});

export const selectCompanionSettingsSchema = createSelectSchema(companionSettings);

/** The settings of the companions, as they are saved. */
export type CompanionSettingsModel = z.infer<typeof selectCompanionSettingsSchema>;
export type SaveCompanionSettingsInput = Pick<CompanionSettingsModel, 'isOn'>;
