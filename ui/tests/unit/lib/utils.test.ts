import { describe, expect, it } from 'vitest';

import { cn } from '~/lib/utils';

describe('cn', () => {
  it('merges classes and lets the last conflicting utility win', () => {
    expect(cn('px-2 text-sm', false, 'px-4')).toBe('text-sm px-4');
  });
});
