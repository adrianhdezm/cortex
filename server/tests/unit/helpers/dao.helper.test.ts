import { type SQL } from 'drizzle-orm';
import { boolean, integer, PgDialect, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { escapeLike, filterToSql, sortToSql, toPaginatedResult } from '../../../src/helpers/dao.helper.js';
import { createFilterInputSchema } from '../../../src/helpers/list-input.helper.js';
import {
  booleanFilterInputSchema,
  dateFilterInputSchema,
  idFilterInputSchema,
  numberFilterInputSchema,
  stringFilterInputSchema
} from '../../../src/models/list-input.model.js';

const things = pgTable('things', {
  id: uuid('id').primaryKey(),
  name: text('name'),
  size: integer('size'),
  createdAt: timestamp('created_at', { withTimezone: true }),
  active: boolean('active')
});

const thingFilterInputSchema = createFilterInputSchema({
  id: idFilterInputSchema,
  name: stringFilterInputSchema,
  size: numberFilterInputSchema,
  createdAt: dateFilterInputSchema,
  active: booleanFilterInputSchema
});
type ThingFilter = z.infer<typeof thingFilterInputSchema>;

const dialect = new PgDialect();

function render(filter: ThingFilter): { sql: string; params: unknown[] } | undefined {
  // Parsing first proves each case is a filter the API would accept
  const condition: SQL | undefined = filterToSql(thingFilterInputSchema.parse(filter), things);
  if (!condition) {
    return undefined;
  }
  const { sql, params } = dialect.sqlToQuery(condition);
  return { sql, params };
}

const ID = '7f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b';

describe('dao.helper', () => {
  describe('filterToSql', () => {
    it('renders nothing for an empty filter', () => {
      expect(render({})).toBeUndefined();
    });

    it.each([
      ['eq', { name: { eq: 'a' } }, '"things"."name" = $1', ['a']],
      ['ne', { name: { ne: 'a' } }, '"things"."name" <> $1', ['a']],
      ['lt', { size: { lt: 3 } }, '"things"."size" < $1', [3]],
      ['le', { size: { le: 3 } }, '"things"."size" <= $1', [3]],
      ['gt', { size: { gt: 3 } }, '"things"."size" > $1', [3]],
      ['ge', { size: { ge: 3 } }, '"things"."size" >= $1', [3]],
      ['between', { size: { between: [1, 9] } }, '"things"."size" between $1 and $2', [1, 9]],
      ['in', { id: { in: [ID] } }, '"things"."id" in ($1)', [ID]],
      ['contains', { name: { contains: 'x' } }, '"things"."name" ilike $1', ['%x%']],
      ['notContains', { name: { notContains: 'x' } }, '"things"."name" not ilike $1', ['%x%']],
      ['beginsWith', { name: { beginsWith: 'x' } }, '"things"."name" ilike $1', ['x%']],
      ['a boolean eq', { active: { eq: true } }, '"things"."active" = $1', [true]]
    ] satisfies [string, ThingFilter, string, unknown[]][])('renders %s', (_name, filter, sql, params) => {
      expect(render(filter)).toEqual({ sql, params });
    });

    it('renders a date bound as the date it was given', () => {
      // Arrange
      const date = new Date('2026-01-02T00:00:00.000Z');

      // Act
      const rendered = render({ createdAt: { ge: date } });

      // Assert
      expect(rendered?.sql).toBe('"things"."created_at" >= $1');
      expect(rendered?.params).toHaveLength(1);
    });

    it('escapes LIKE metacharacters so they match literally', () => {
      expect(render({ name: { contains: '50%_off\\' } })?.params).toEqual(['%50\\%\\_off\\\\%']);
    });

    it('matches nothing for an empty in list', () => {
      expect(render({ id: { in: [] } })).toEqual({ sql: 'false', params: [] });
    });

    it("joins several fields and operators with and, operators in the translator's order", () => {
      expect(render({ name: { eq: 'a' }, size: { gt: 1, lt: 5 } })).toEqual({
        sql: '("things"."name" = $1 and ("things"."size" < $2 and "things"."size" > $3))',
        params: ['a', 5, 1]
      });
    });

    it('nests and, or and not', () => {
      // Arrange
      const filter: ThingFilter = {
        or: [{ name: { eq: 'a' } }, { and: [{ size: { gt: 1 } }, { not: { active: { eq: false } } }] }]
      };

      // Act
      const rendered = render(filter);

      // Assert
      expect(rendered).toEqual({
        sql: '("things"."name" = $1 or ("things"."size" > $2 and not "things"."active" = $3))',
        params: ['a', 1, false]
      });
    });

    it('drops an or whose branch is empty, since that branch matches everything', () => {
      expect(render({ or: [{ name: { eq: 'a' } }, {}] })).toBeUndefined();
    });

    it('matches nothing for not of an empty filter', () => {
      expect(render({ not: {} })).toEqual({ sql: 'false', params: [] });
    });
  });

  describe('sortToSql', () => {
    it('orders by the field and then by id as a tie-breaker', () => {
      // Arrange
      const orderBy = sortToSql({ field: 'name', direction: 'DESC' }, things);

      // Act
      const rendered = orderBy.map((part) => dialect.sqlToQuery(part).sql);

      // Assert
      expect(rendered).toEqual(['"things"."name" desc', '"things"."id" asc']);
    });

    it('orders ascending when asked', () => {
      // Act
      const [first] = sortToSql({ field: 'size', direction: 'ASC' }, things);

      // Assert
      expect(first && dialect.sqlToQuery(first).sql).toBe('"things"."size" asc');
    });
  });

  describe('toPaginatedResult', () => {
    it.each([
      [0, 20, 0],
      [20, 20, 1],
      [21, 20, 2]
    ])('counts %i rows at %i a page as %i pages', (total, pageSize, totalPages) => {
      expect(toPaginatedResult([], total, { page: 1, pageSize })).toEqual({ items: [], total, page: 1, pageSize, totalPages });
    });
  });

  describe('escapeLike', () => {
    it('escapes the backslash, percent and underscore', () => {
      expect(escapeLike('a\\b%c_d')).toBe('a\\\\b\\%c\\_d');
    });
  });
});
