import { createContext } from 'react-router';

import type { ApiClient } from '~/lib/api.server';

/** Everything loaders and actions read from the server, built once by `ssr/app.ts`. */
export interface AppContext {
  readonly env: { readonly APP_NAME: string };
  readonly api: ApiClient;
}

export const appContext = createContext<AppContext>();
