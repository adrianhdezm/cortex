import type { DbClient } from '../../src/db/client.js';
import { fileContents, files } from '../../src/db/schemas/file.schema.js';

/** A fixed UTC day in 2026, so tests control timestamps. */
export function day(n: number): Date {
  return new Date(Date.UTC(2026, 0, n, 12, 0, 0));
}

export interface SeedFile {
  readonly filename: string;
  readonly contentType?: string;
  readonly content?: string;
  readonly createdAt?: Date;
}

/** Insert files and their bytes directly, bypassing the DAO, so timestamps are the test's own. */
export async function seedFiles(db: DbClient, rows: readonly SeedFile[]) {
  if (rows.length === 0) {
    return [];
  }
  const contents = rows.map((row) => Buffer.from(row.content ?? `contents of ${row.filename}`));
  const inserted = await db
    .insert(files)
    .values(
      rows.map((row, i) => ({
        filename: row.filename,
        contentType: row.contentType ?? 'text/plain',
        size: contents[i]?.byteLength ?? 0,
        createdAt: row.createdAt
      }))
    )
    .returning();
  await db.insert(fileContents).values(inserted.map((row, i) => ({ fileId: row.id, content: contents[i] ?? Buffer.alloc(0) })));
  return inserted;
}

/** `alpha.txt` to `echo.txt` on consecutive days; `charlie.png` is an image, `delta.txt` the largest. */
export async function seedCanonical(db: DbClient) {
  return seedFiles(db, [
    { filename: 'alpha.txt', content: 'a', createdAt: day(1) },
    { filename: 'bravo.txt', content: 'bb', createdAt: day(2) },
    { filename: 'charlie.png', contentType: 'image/png', content: 'ccc', createdAt: day(3) },
    { filename: 'delta.txt', content: 'dddddddd', createdAt: day(4) },
    { filename: 'echo.txt', content: 'eeee', createdAt: day(5) }
  ]);
}

/** Remove every file; the cascade removes the bytes. */
export async function clearFiles(db: DbClient): Promise<void> {
  await db.delete(files);
}
