import { integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { createInsertSchema, createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { createFilterInputSchema, createListInputSchema, createSortInputSchema } from '../../helpers/list-input.helper.js';
import {
  dateFilterInputSchema,
  idFilterInputSchema,
  numberFilterInputSchema,
  stringFilterInputSchema
} from '../../models/list-input.model.js';
import { bytea } from '../columns.js';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const DEFAULT_CONTENT_TYPE = 'application/octet-stream';

export const files = pgTable('files', {
  id: uuid('id').primaryKey().defaultRandom(),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull(),
  size: integer('size').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

export const fileContents = pgTable('file_contents', {
  fileId: uuid('file_id')
    .primaryKey()
    .references(() => files.id, { onDelete: 'cascade' }),
  content: bytea('content').notNull()
});

export const selectFileSchema = createSelectSchema(files);

export const fileIdInputSchema = z.object({
  id: z.uuid('id must be a valid UUID')
});

export const createFileInputSchema = createInsertSchema(files, {
  filename: (schema) => schema.min(1, 'filename is required').max(255),
  contentType: (schema) => schema.min(1).max(255)
})
  .pick({ filename: true, contentType: true })
  .extend({
    content: z.instanceof(Buffer).refine((content) => content.byteLength <= MAX_FILE_BYTES, 'content is over the size limit')
  })
  .strict();

export const fileFilterInputSchema = createFilterInputSchema({
  id: idFilterInputSchema,
  filename: stringFilterInputSchema,
  contentType: stringFilterInputSchema,
  size: numberFilterInputSchema,
  createdAt: dateFilterInputSchema
});

export const fileSortInputSchema = createSortInputSchema(['filename', 'size', 'createdAt']);

export const listFileInputSchema = createListInputSchema({
  filter: fileFilterInputSchema,
  sort: fileSortInputSchema
});

export const fileDefaultSort: FileSortInput = { field: 'createdAt', direction: 'DESC' };

export type File = z.infer<typeof selectFileSchema>;
export type FileIdInput = z.infer<typeof fileIdInputSchema>;
export type CreateFileInput = z.infer<typeof createFileInputSchema>;
export type FileFilterInput = z.infer<typeof fileFilterInputSchema>;
export type FileSortInput = z.infer<typeof fileSortInputSchema>;
export type FileSortField = FileSortInput['field'];
export type ListFileInput = z.infer<typeof listFileInputSchema>;
