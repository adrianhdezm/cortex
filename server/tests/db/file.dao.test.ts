import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FileDao } from '../../src/daos/file.dao.js';
import { type FileFilterInput, fileContents } from '../../src/db/schemas/file.schema.js';
import { NotFoundError } from '../../src/models/error.model.js';
import { startTestDb, type TestDb } from '../utils/pg-container.js';
import { clearFiles, day, seedCanonical, seedFiles } from '../utils/file-seed.js';

const MISSING_ID = '7f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b';

describe('FileDao', () => {
  let testDb: TestDb;
  let dao: FileDao;

  beforeAll(async () => {
    testDb = await startTestDb();
    dao = new FileDao(testDb.db);
  });

  afterAll(async () => {
    await testDb.stop();
  });

  beforeEach(async () => {
    await clearFiles(testDb.db);
  });

  describe('create', () => {
    it('stores the metadata and the bytes, with the size taken from the bytes', async () => {
      // Arrange
      const content = Buffer.from([0, 1, 2, 255]);

      // Act
      const file = await dao.create({ filename: 'raw.bin', contentType: 'application/octet-stream', content });

      // Assert
      expect(file).toMatchObject({ filename: 'raw.bin', contentType: 'application/octet-stream', size: 4 });
      expect((await dao.getContent({ id: file.id }))?.content).toEqual(content);
    });

    it('writes nothing when the bytes cannot be stored', async () => {
      // Arrange: a null byte array violates file_contents.content NOT NULL inside the transaction
      const content = null as unknown as Buffer;

      // Act
      const created = dao.create({ filename: 'broken.bin', contentType: 'application/octet-stream', content });

      // Assert
      await expect(created).rejects.toThrow();
      expect((await dao.list({ page: 1, pageSize: 20 })).total).toBe(0);
    });
  });

  describe('get', () => {
    it('answers the row without its bytes', async () => {
      // Arrange
      const [seeded] = await seedFiles(testDb.db, [{ filename: 'a.txt', createdAt: day(1) }]);

      // Act
      const file = await dao.get({ id: seeded?.id ?? '' });

      // Assert
      expect(file).toEqual(seeded);
      expect(file).not.toHaveProperty('content');
    });

    it('answers null for a missing id', async () => {
      expect(await dao.get({ id: MISSING_ID })).toBeNull();
    });
  });

  describe('getContent', () => {
    it('answers null for a missing id', async () => {
      expect(await dao.getContent({ id: MISSING_ID })).toBeNull();
    });
  });

  describe('list', () => {
    it('pages newest first by default, with the totals', async () => {
      // Arrange
      await seedCanonical(testDb.db);

      // Act
      const result = await dao.list({ page: 2, pageSize: 2 });

      // Assert
      expect(result.items.map((file) => file.filename)).toEqual(['charlie.png', 'bravo.txt']);
      expect(result).toMatchObject({ total: 5, page: 2, pageSize: 2, totalPages: 3 });
    });

    it('sorts by size and breaks ties by id', async () => {
      // Arrange
      await seedCanonical(testDb.db);
      await seedFiles(testDb.db, [{ filename: 'foxtrot.txt', content: 'f', createdAt: day(6) }]);

      // Act
      const result = await dao.list({ sort: { field: 'size', direction: 'ASC' }, page: 1, pageSize: 3 });

      // Assert
      const firstTwo = result.items.slice(0, 2);
      expect(firstTwo.map((file) => file.size)).toEqual([1, 1]);
      expect(firstTwo.map((file) => file.id)).toEqual([...firstTwo.map((file) => file.id)].sort());
      expect(result.items[2]?.filename).toBe('bravo.txt');
    });

    it.each([
      ['a case-insensitive contains', { filename: { contains: 'ALPHA' } }, ['alpha.txt']],
      ['an exact content type', { contentType: { eq: 'image/png' } }, ['charlie.png']],
      ['a size range', { size: { between: [2, 4] } }, ['echo.txt', 'charlie.png', 'bravo.txt']],
      ['a date bound', { createdAt: { ge: day(4) } }, ['echo.txt', 'delta.txt']],
      ['or', { or: [{ filename: { beginsWith: 'a' } }, { filename: { beginsWith: 'e' } }] }, ['echo.txt', 'alpha.txt']],
      ['not', { not: { filename: { contains: '.txt' } } }, ['charlie.png']]
    ] satisfies [string, FileFilterInput, string[]][])('filters with %s', async (_name, filter, expected) => {
      // Arrange
      await seedCanonical(testDb.db);

      // Act
      const result = await dao.list({ filter, page: 1, pageSize: 20 });

      // Assert
      expect(result.items.map((file) => file.filename)).toEqual(expected);
      expect(result.total).toBe(expected.length);
    });

    it('matches LIKE metacharacters literally', async () => {
      // Arrange
      await seedFiles(testDb.db, [
        { filename: '100%_done.txt', createdAt: day(1) },
        { filename: '100 done.txt', createdAt: day(2) }
      ]);

      // Act
      const result = await dao.list({ filter: { filename: { contains: '%_' } }, page: 1, pageSize: 20 });

      // Assert
      expect(result.items.map((file) => file.filename)).toEqual(['100%_done.txt']);
    });

    it('treats hostile input as data', async () => {
      // Arrange
      await seedCanonical(testDb.db);

      // Act
      const result = await dao.list({ filter: { filename: { eq: "'; drop table files; --" } }, page: 1, pageSize: 20 });

      // Assert
      expect(result.total).toBe(0);
      expect((await dao.list({ page: 1, pageSize: 20 })).total).toBe(5);
    });
  });

  describe('delete', () => {
    it('removes the file and its bytes', async () => {
      // Arrange
      const [seeded] = await seedFiles(testDb.db, [{ filename: 'a.txt', createdAt: day(1) }]);
      const id = seeded?.id ?? '';

      // Act
      await dao.delete({ id });

      // Assert
      expect(await dao.get({ id })).toBeNull();
      expect(await testDb.db.select().from(fileContents).where(eq(fileContents.fileId, id))).toEqual([]);
    });

    it('throws NotFoundError for a missing id', async () => {
      await expect(dao.delete({ id: MISSING_ID })).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
