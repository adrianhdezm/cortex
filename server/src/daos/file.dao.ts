import { count, eq } from 'drizzle-orm';
import type { DbClient } from '../db/client.js';
import { type CreateFileInput, type File, fileContents, fileDefaultSort, files, type ListFileInput } from '../db/schemas/file.schema.js';
import { filterToSql, sortToSql, toPaginatedResult } from '../helpers/dao.helper.js';
import type { IdInput, PaginatedResult } from '../models/dao.model.js';
import { NotFoundError } from '../models/error.model.js';

/** A stored file's metadata with its bytes. */
export interface FileWithContent {
  readonly file: File;
  readonly content: Buffer;
}

/**
 * The `files` table and its `file_contents` bytes. Metadata reads never touch the bytes; a file and its bytes are
 * written in one transaction and removed together through the cascade. Files are immutable, so there is no update.
 */
export class FileDao {
  private readonly db: DbClient;

  constructor(db: DbClient) {
    this.db = db;
  }

  async get({ id }: IdInput): Promise<File | null> {
    const [row] = await this.db.select().from(files).where(eq(files.id, id)).limit(1);
    return row ?? null;
  }

  async list({ filter, sort = fileDefaultSort, page, pageSize }: ListFileInput): Promise<PaginatedResult<File>> {
    const where = filter && filterToSql(filter, files);
    const orderBy = sortToSql(sort, files);

    const items = await this.db
      .select()
      .from(files)
      .where(where)
      .orderBy(...orderBy)
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const [counted] = await this.db.select({ total: count() }).from(files).where(where);
    return toPaginatedResult(items, counted?.total ?? 0, { page, pageSize });
  }

  async create({ filename, contentType, content }: CreateFileInput): Promise<File> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(files).values({ filename, contentType, size: content.byteLength }).returning();
      if (!row) {
        throw new Error('File insert did not return a row');
      }
      await tx.insert(fileContents).values({ fileId: row.id, content });
      return row;
    });
  }

  async getContent({ id }: IdInput): Promise<FileWithContent | null> {
    const [row] = await this.db
      .select({ file: files, content: fileContents.content })
      .from(files)
      .innerJoin(fileContents, eq(fileContents.fileId, files.id))
      .where(eq(files.id, id))
      .limit(1);
    return row ?? null;
  }

  async delete({ id }: IdInput): Promise<void> {
    const [row] = await this.db.delete(files).where(eq(files.id, id)).returning({ id: files.id });
    if (!row) {
      throw new NotFoundError('File', id);
    }
  }
}
