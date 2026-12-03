import { defineConfig } from 'drizzle-kit';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set');
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schemas/*.schema.ts',
  out: './db/migrations',
  dbCredentials: { url },
  migrations: { prefix: 'timestamp', table: '__migrations__', schema: 'public' }
});
