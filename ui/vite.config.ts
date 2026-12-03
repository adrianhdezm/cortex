import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// Vite loads this file by convention and needs its default export
export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  resolve: { tsconfigPaths: true },
  // HMR_PORT, when set, moves Vite's live-reload socket off its default 24678.
  server: { ws: { port: process.env.HMR_PORT ? Number(process.env.HMR_PORT) : undefined } },
  environments: {
    ssr: {
      // Vite resolves react-router with the `development` condition, Node without it: bundling the adapter keeps one
      // react-router, so the RouterContextProvider ssr/app.ts builds passes react-router's instanceof check
      resolve: { noExternal: ['@react-router/express'] },
      build: {
        // The server build is the Express app server.ts mounts in production
        rolldownOptions: { input: './ssr/app.ts' }
      }
    }
  }
});
