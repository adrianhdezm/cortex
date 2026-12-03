import { RouterContextProvider } from 'react-router';
import { vi } from 'vitest';

import { appContext } from '~/context';
import type { ApiClient } from '~/lib/api.server';

/** A `vi.fn()` per ApiClient method, as loaders and actions call them. */
export function createStubApi() {
  return { health: vi.fn(), listFiles: vi.fn(), getFile: vi.fn(), uploadFile: vi.fn(), deleteFile: vi.fn(), downloadFile: vi.fn() };
}

export type StubApi = ReturnType<typeof createStubApi>;

/** The router context a loader or action reads, holding the stub API. */
export function createTestContext(api: StubApi, appName = 'Test App'): RouterContextProvider {
  const context = new RouterContextProvider();
  context.set(appContext, { env: { APP_NAME: appName }, api: api as unknown as ApiClient });
  return context;
}

export const FILE = {
  id: '7f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b',
  filename: 'notes.txt',
  contentType: 'text/plain',
  size: 1536,
  createdAt: '2026-01-02T12:00:00.000Z'
};
