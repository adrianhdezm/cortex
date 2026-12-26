import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The folders that a repository borrows what it keeps from, by the folder git keeps it in, and those that these borrow from: one made
 * with `git clone --shared` or `--reference` has only what is new. None for any other. `known` are those that were found already.
 */
export function gitObjectFolders(gitFolder: string, known: readonly string[] = []): string[] {
  const objects = path.join(gitFolder, 'objects');
  const list = path.join(objects, 'info/alternates');
  if (!existsSync(list)) {
    return [];
  }
  const lines = readFileSync(list, 'utf8').split('\n');
  const named = lines.filter((line) => line !== '' && !line.startsWith('#')).map((line) => path.resolve(objects, line));
  return named.reduce<string[]>((found, folder) => {
    if ([...known, ...found].includes(folder)) {
      return found;
    }
    return [...found, folder, ...gitObjectFolders(path.dirname(folder), [...known, ...found, folder])];
  }, []);
}
