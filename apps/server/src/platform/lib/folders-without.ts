import { readdirSync } from 'node:fs';
import path from 'node:path';

import { isWithin } from './is-within.ts';

/** A folder without some that are in it: itself when none is, and else what is beside them, at each step of the way. Nothing when it is one of them, or in one. */
export function foldersWithout(folder: string, left: readonly string[]): string[] {
  if (isWithin(folder, left)) {
    return [];
  }
  if (!left.some((place) => isWithin(place, [folder]))) {
    return [folder];
  }
  return readdirSync(folder).flatMap((name) => foldersWithout(path.join(folder, name), left));
}
