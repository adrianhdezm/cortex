import { describe, expect, it } from 'vitest';
import { createFileInputSchema, fileSortInputSchema, listFileInputSchema, MAX_FILE_BYTES } from '../../../../src/db/schemas/file.schema.js';

describe('file.schema', () => {
  describe('createFileInputSchema', () => {
    it('accepts a file up to the size limit', () => {
      expect(
        createFileInputSchema.safeParse({ filename: 'a.txt', contentType: 'text/plain', content: Buffer.alloc(MAX_FILE_BYTES) }).success
      ).toBe(true);
    });

    it.each([
      ['content over the size limit', { filename: 'a.txt', contentType: 'text/plain', content: Buffer.alloc(MAX_FILE_BYTES + 1) }],
      ['an empty filename', { filename: '', contentType: 'text/plain', content: Buffer.from('a') }],
      ['content that is not bytes', { filename: 'a.txt', contentType: 'text/plain', content: 'a' }],
      ['a size the client chose', { filename: 'a.txt', contentType: 'text/plain', content: Buffer.from('a'), size: 1 }]
    ])('rejects %s', (_name, input) => {
      expect(createFileInputSchema.safeParse(input).success).toBe(false);
    });
  });

  describe('listFileInputSchema', () => {
    it('filters on every metadata column and coerces dates', () => {
      // Arrange
      const filter = {
        filename: { contains: 'a' },
        contentType: { eq: 'text/plain' },
        size: { le: 10 },
        createdAt: { ge: '2026-01-01T00:00:00.000Z' }
      };

      // Act
      const parsed = listFileInputSchema.parse({ filter });

      // Assert
      expect(parsed.filter?.createdAt?.ge).toEqual(new Date('2026-01-01T00:00:00.000Z'));
    });

    it('does not filter on the bytes', () => {
      expect(listFileInputSchema.safeParse({ filter: { content: { eq: 'a' } } }).success).toBe(false);
    });
  });

  describe('fileSortInputSchema', () => {
    it.each(['filename', 'size', 'createdAt'])('sorts by %s', (field) => {
      expect(fileSortInputSchema.safeParse({ field, direction: 'ASC' }).success).toBe(true);
    });

    it('does not sort by content type', () => {
      expect(fileSortInputSchema.safeParse({ field: 'contentType', direction: 'ASC' }).success).toBe(false);
    });
  });
});
