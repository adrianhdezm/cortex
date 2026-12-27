import { defineConfig } from 'drizzle-kit';
import path from 'node:path';

import { setEnv } from './src/config.utils.ts';
import { resolveFolder } from './src/platform/lib/folder.ts';

// From the repository root, as the server reads it in `config.ts`; drizzle-kit runs in this package's folder.
const cortexHome = resolveFolder(path.resolve('../..'), setEnv('CORTEX_HOME') ?? '~/.cortex');

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/**/*.schema.ts',
  out: './db/migrations',
  dbCredentials: { url: path.join(cortexHome, 'cortex.db') },
  migrations: { prefix: 'timestamp', table: '__migrations__' }
});
