import { describe, expect, it } from 'vitest';
import { normalizeQuery } from '../../../src/helpers/query-parser.helper.js';

describe('normalizeQuery', () => {
  it('keeps the first value of a repeated param', () => {
    expect(normalizeQuery({ page: ['2', '3'] })).toEqual({ page: '2' });
  });

  it('drops empty and missing values', () => {
    expect(normalizeQuery({ page: '', pageSize: undefined, sortField: 'name' })).toEqual({ sortField: 'name' });
  });

  it.each([null, undefined, 'page=1'])('answers an empty object for %s', (params) => {
    expect(normalizeQuery(params)).toEqual({});
  });
});
