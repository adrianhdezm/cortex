import { statSync } from 'node:fs';
import path from 'node:path';

import type { CodexGateway } from './gateway.ts';

/** What a query logs in with. */
export interface CodexCredentials {
  readonly apiKey?: string | undefined;
  readonly gateway?: CodexGateway | undefined;
}

/**
 * Whether Codex has what it needs to log in: a key, or what `codex login` kept in `home`, its `CODEX_HOME`. That login is for OpenAI
 * only: with a gateway, Codex would send its tokens there. An empty file is no login: Codex's sandbox for Linux can leave one in its
 * place when it is killed.
 */
export function hasCredentials(home: string, { apiKey, gateway }: CodexCredentials): boolean {
  return (
    apiKey !== undefined || (gateway === undefined && (statSync(path.join(home, 'auth.json'), { throwIfNoEntry: false })?.size ?? 0) > 0)
  );
}

/** Throws rather than have Codex send a saved login to a gateway. */
export function requireGatewayKey({ apiKey, gateway }: CodexCredentials): void {
  if (gateway !== undefined && apiKey === undefined) {
    throw new Error('A gateway needs an apiKey: without one, Codex would send it the login saved in CODEX_HOME');
  }
}
