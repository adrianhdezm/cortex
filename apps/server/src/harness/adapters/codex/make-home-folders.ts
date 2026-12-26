import { lstatSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

import { OWN_FOLDERS, SESSIONS_FOLDER } from './codex.constants.ts';

/**
 * Makes the folders of Codex's home that its permissions name, before Codex runs. Where commands can write, as in `/tmp`, Codex's
 * sandbox for Linux holds the place of one that is not there yet with an empty file, for as long as it runs. Meanwhile no thread is
 * saved or resumed, and another sandbox may not start. An empty file that is there already is from a sandbox that was killed, and goes.
 */
export function makeHomeFolders(home: string): void {
  for (const name of [...OWN_FOLDERS, SESSIONS_FOLDER]) {
    const folder = path.join(home, name);
    const found = lstatSync(folder, { throwIfNoEntry: false });
    if (found?.isFile() === true && found.size === 0) {
      rmSync(folder, { force: true });
    }
    mkdirSync(folder, { recursive: true });
  }
}
