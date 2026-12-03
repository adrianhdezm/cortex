import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import type { DbClient } from '../../src/db/client.js';
import { schema } from '../../src/db/schema.js';

const migrationsFolder = fileURLToPath(new URL('../../db/migrations', import.meta.url));

export interface TestDb {
  readonly db: DbClient;
  readonly stop: () => Promise<void>;
}

/**
 * Spin up a throwaway Postgres container, connect drizzle to it, and apply the
 * project's migrations with the drizzle migrator (same folder and __migrations__
 * table as drizzle.config.ts). DAO suites call this once in beforeAll and tear
 * it down in afterAll.
 */
export async function startTestDb(): Promise<TestDb> {
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer('postgres:17-alpine').start();
  const pool = new Pool({ connectionString: container.getConnectionUri() });
  const db = drizzle(pool, { schema });
  await migrate(db, { migrationsFolder, migrationsTable: '__migrations__', migrationsSchema: 'public' });
  return {
    db,
    stop: async () => {
      await pool.end();
      await container.stop();
    }
  };
}
