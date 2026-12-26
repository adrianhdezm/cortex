import path from 'node:path';

import { runCommand } from './run-command.ts';

const TIMEOUT_MS = 5000;
/** The settings of git that name a file it reads whatever it is asked, by their names in lower case, as git gives them. */
const NAMES_A_FILE = /^(?:include\.path|includeif\..+\.path|core\.excludesfile|core\.attributesfile)$/;

/**
 * The files git reads for every repository of a user, whose home folder is given: their settings, what those include, whatever the
 * condition, and what they ignore. Git ends when it is kept from one of the settings. None when there are none, or no git.
 */
export async function gitSettingsFiles(home: string): Promise<string[]> {
  const args = ['config', '--global', '--includes', '--show-origin', '--null', '--list'];
  const { stdout } = await runCommand('git', args, {
    env: { ...process.env, HOME: home },
    cwd: home,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  }).catch(() => ({ stdout: '' }));
  // Each setting as `file:<where it is>`, then `<name>\n<value>`.
  const parts = stdout.split('\0');
  const files = parts.flatMap((part, index) => {
    const origin = part.startsWith('file:') && index % 2 === 0 ? path.resolve(home, part.slice('file:'.length)) : undefined;
    if (origin === undefined) {
      return [];
    }
    const [name = '', ...value] = (parts[index + 1] ?? '').split('\n');
    const named = value.join('\n').replace(/^~(?=\/)/, home);
    return NAMES_A_FILE.test(name) && named !== '' ? [origin, path.resolve(path.dirname(origin), named)] : [origin];
  });
  return [...new Set(files)];
}
