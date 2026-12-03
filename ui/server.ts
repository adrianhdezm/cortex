import express, { type RequestHandler } from 'express';

const DEV = process.env.NODE_ENV === 'development';
const port = Number(process.env.UI_PORT);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error('UI_PORT is required');
}

/** Narrows a loaded module to one exporting the Express app `ssr/app.ts` builds. */
function isAppModule(mod: unknown): mod is { app: RequestHandler } {
  return typeof mod === 'object' && mod !== null && 'app' in mod && typeof mod.app === 'function';
}

async function startDev(server: express.Express): Promise<void> {
  // Vite in middleware mode serves the client and reloads ssr/app.ts on every request, so edits apply at once.
  const vite = await import('vite');
  const viteServer = await vite.createServer({ server: { middlewareMode: true } });
  server.use(viteServer.middlewares);
  server.use((req, res, next) => {
    viteServer
      .ssrLoadModule('./ssr/app.ts')
      .then((mod) => {
        if (!isAppModule(mod)) {
          throw new Error('ssr/app.ts does not export app');
        }
        mod.app(req, res, next);
      })
      .catch((error: unknown) => {
        if (error instanceof Error) {
          viteServer.ssrFixStacktrace(error);
        }
        next(error);
      });
  });
}

async function startProduction(server: express.Express): Promise<void> {
  // A variable, not a literal: build/ does not exist before the first build, and tsc must not try to resolve it.
  const buildPath = './build/server/index.js';
  const mod: unknown = await import(buildPath);
  if (!isAppModule(mod)) {
    throw new Error(`${buildPath} does not export app`);
  }
  // Fingerprinted assets never change; everything else in build/client may.
  server.use('/assets', express.static('build/client/assets', { immutable: true, maxAge: '1y' }));
  server.use(express.static('build/client', { maxAge: '1h' }));
  server.use(mod.app);
}

const server = express();
server.disable('x-powered-by');
await (DEV ? startDev(server) : startProduction(server));
server.listen(port, () => {
  console.log(`${DEV ? 'Dev server' : 'Server'} at http://localhost:${String(port)}`);
});
