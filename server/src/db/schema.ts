import { fileContents, files } from './schemas/file.schema.js';

/**
 * Every drizzle table, passed to the engine's `drizzle(…, { schema })` call.
 * Each table is defined with its zod inputs in `schemas/<resource>.schema.ts`;
 * register new tables here.
 */
export const schema = { files, fileContents };
