import path from 'node:path';

/** What the commands Codex runs can read, and are kept from, besides what its sandbox always keeps them from. */
export interface CodexPermissions {
  /**
   * Files and folders they can read, besides the folder they start in, the temporary ones and what programs need of the system to run.
   * Unless set, they read everything.
   */
  readonly readPaths?: readonly string[];
  /** Files and folders they cannot read, also in one of those. */
  readonly privatePaths: readonly string[];
}

const PROFILE = 'cortex';

/** A table on one line. As a setting like the others, the dots in a name would be taken for steps of the path to one. */
function toToml(entries: readonly (readonly [string, string])[]): string {
  return `{${entries.map(([key, value]) => `${JSON.stringify(key)}=${value}`).join(',')}}`;
}

/**
 * The permissions as `-c` overrides, for a profile of Codex's own sandbox. Commands write in the folder they start in and the temporary
 * ones. They have no network, and do not reach this machine's ports either.
 *
 * What they can read is listed, not taken out of everything: in the sandbox for Linux, a folder that can be read is still out of reach
 * within one that cannot. Codex starts itself again in there, so where it is installed is on the list too: `executablePath`, in a `bin`.
 */
export function permissionOverrides({ readPaths, privatePaths }: CodexPermissions, executablePath: string): string[] {
  const readable = readPaths === undefined ? [':root'] : [':minimal', path.dirname(path.dirname(executablePath)), ...readPaths];
  const files = toToml([
    // A name that is there twice is an error.
    ...[...new Set(readable)].map((place) => [place, '"read"'] as const),
    [':tmpdir', '"write"'],
    [':slash_tmp', '"write"'],
    [':project_roots', toToml([['.', '"write"']])],
    ...privatePaths.map((place) => [place, '"none"'] as const)
  ]);
  return [`default_permissions="${PROFILE}"`, `permissions.${PROFILE}.filesystem=${files}`, `permissions.${PROFILE}.network.enabled=false`];
}
