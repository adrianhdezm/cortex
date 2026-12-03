import { describe, expect, it } from 'vitest';

import { formatBytes, formatDateTime, parsePage } from '~/lib/format';

describe('format', () => {
  describe('formatBytes', () => {
    it.each([
      [0, '0 B'],
      [512, '512 B'],
      [1536, '1.5 KB'],
      [10 * 1024 * 1024, '10 MB'],
      [5 * 1024 ** 4, '5120 GB']
    ])('shows %i bytes as %s', (bytes, expected) => {
      expect(formatBytes(bytes)).toBe(expected);
    });
  });

  describe('formatDateTime', () => {
    it('shows the time in UTC whatever the local zone', () => {
      expect(formatDateTime('2026-01-02T23:30:00.000Z')).toBe('Jan 2, 2026, 11:30 PM UTC');
    });
  });

  describe('parsePage', () => {
    it.each([
      ['3', 3],
      [null, 1],
      ['0', 1],
      ['-2', 1],
      ['1.5', 1],
      ['two', 1]
    ])('reads %s as page %i', (value, page) => {
      expect(parsePage(value)).toBe(page);
    });
  });
});
