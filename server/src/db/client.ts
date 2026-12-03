import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { logger } from '../logger.js';
import { schema } from './schema.js';

export type DbClient = NodePgDatabase<typeof schema>;

/** The one pool of the process and the Drizzle client on it. An idle client's error is logged, not fatal. */
export function createDbClient(connectionString: string): { pool: Pool; db: DbClient } {
  const pool = new Pool({ connectionString });
  pool.on('error', (err) => {
    logger.error({ err }, 'Idle database client error');
  });
  return { pool, db: drizzle(pool, { schema }) };
}
