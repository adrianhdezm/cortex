import { readdirSync } from 'node:fs';
import path from 'node:path';

import { isWithin } from './is-within.ts';

/** A folder without some that are in it: itself when none is, and else what is beside them, at each step of the way. Nothing when it is one of them, or in one. A link that leads to one is left out, and not followed: it can lead back up. */
export function foldersWithout(folder: string, left: readonly string[]): string[] {
  if (isWithin(folder, left)) {
    return [];
  }
  if (!left.some((place) => isWithin(place, [folder]))) {
    return [folder];
  }
  try {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
      const place = path.join(folder, entry.name);
      const isWayBack = entry.isSymbolicLink() && left.some((other) => isWithin(other, [place]));
      return isWayBack ? [] : foldersWithout(place, left);
    });
  } catch {
    // What the server cannot look into, an agent cannot either.
    return [];
  }
}
