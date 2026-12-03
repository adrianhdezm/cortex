import { describe, expect, it } from 'vitest';
import {
  createFilterInputSchema,
  createListInputSchema,
  createSortInputSchema,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE
} from '../../../src/helpers/list-input.helper.js';
import { numberFilterInputSchema, stringFilterInputSchema } from '../../../src/models/list-input.model.js';

const filterSchema = createFilterInputSchema({ name: stringFilterInputSchema, size: numberFilterInputSchema });
const sortSchema = createSortInputSchema(['name', 'size']);
const listSchema = createListInputSchema({ filter: filterSchema, sort: sortSchema });

describe('list-input.helper', () => {
  describe('createFilterInputSchema', () => {
    it('accepts fields and nested logical branches', () => {
      expect(filterSchema.safeParse({ name: { eq: 'a' }, or: [{ size: { gt: 1 } }, { not: { name: { contains: 'b' } } }] }).success).toBe(
        true
      );
    });

    it.each([
      ['an unknown field', { colour: { eq: 'red' } }],
      ['an operator the kind does not support', { size: { contains: '1' } }],
      ['a value of the wrong kind', { size: { eq: '1' } }],
      ['more than 100 in values', { size: { in: Array.from({ length: 101 }, (_, i) => i) } }],
      ['more than 20 or branches', { or: Array.from({ length: 21 }, () => ({ size: { eq: 1 } })) }]
    ])('rejects %s', (_name, filter) => {
      expect(filterSchema.safeParse(filter).success).toBe(false);
    });
  });

  describe('createSortInputSchema', () => {
    it('accepts an allowed field and direction', () => {
      expect(sortSchema.safeParse({ field: 'size', direction: 'DESC' }).success).toBe(true);
    });

    it.each([
      ['a field outside the allowlist', { field: 'id', direction: 'ASC' }],
      ['an unknown direction', { field: 'name', direction: 'UP' }]
    ])('rejects %s', (_name, sort) => {
      expect(sortSchema.safeParse(sort).success).toBe(false);
    });
  });

  describe('createListInputSchema', () => {
    it('defaults the page and page size', () => {
      expect(listSchema.parse({})).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
    });

    it.each([
      ['page 0', { page: 0 }],
      ['a fractional page', { page: 1.5 }],
      ['a page size over the maximum', { pageSize: MAX_PAGE_SIZE + 1 }],
      ['an unknown key', { limit: 10 }]
    ])('rejects %s', (_name, input) => {
      expect(listSchema.safeParse(input).success).toBe(false);
    });
  });
});
