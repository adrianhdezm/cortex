import { defineConfig } from 'drizzle-kit';
import path from 'node:path';

import { setEnv } from './src/config.utils.ts';
import { resolveFolder } from './src/platform/lib/folder.ts';

// From the repository root, as the server reads them in `config.ts`; drizzle-kit runs in this package's folder.
const ROOT = path.resolve('../..');
const cortexHome = resolveFolder(ROOT, setEnv('CORTEX_HOME') ?? '~/.cortex');
const databaseFile = resolveFolder(ROOT, setEnv('DATABASE_URL') ?? path.join(cortexHome, 'cortex.db'));

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/**/*.schema.ts',
  out: './db/migrations',
  dbCredentials: { url: databaseFile },
  migrations: { prefix: 'timestamp', table: '__migrations__' }
});
