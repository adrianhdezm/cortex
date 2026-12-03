import { createRequestHandler } from '@react-router/express';
import express from 'express';
import { RouterContextProvider } from 'react-router';

import { appContext } from '~/context';
import { ApiClient } from '~/lib/api.server';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

// Read once at start: a missing setting fails the server, not the first request
const env = { APP_NAME: required('APP_NAME') };
const api = new ApiClient(required('API_URL'));

/** The Express app that hands every request to React Router, with `appContext` set. `server.ts` mounts it. */
export const app = express();

app.use(
  createRequestHandler({
    build: () => import('virtual:react-router/server-build'),
    mode: import.meta.env.MODE,
    getLoadContext() {
      const context = new RouterContextProvider();
      context.set(appContext, { env, api });
      return context;
    }
  })
);
