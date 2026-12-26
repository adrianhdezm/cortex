import { existsSync, realpathSync } from 'node:fs';

/** Where files and folders really are, wherever links lead; one that is not there as it is. None is there twice. */
export function realPaths(paths: readonly string[]): string[] {
  return [...new Set(paths.map((place) => (existsSync(place) ? realpathSync.native(place) : place)))];
}
