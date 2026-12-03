import { createApp } from './app.js';
import { FileDao } from './daos/file.dao.js';
import { createDbClient } from './db/client.js';
import { logger } from './logger.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is not set');
}
const port = Number(process.env.PORT);
if (!process.env.PORT || !Number.isInteger(port)) {
  throw new Error('PORT is not set');
}

const { pool, db } = createDbClient(databaseUrl);
const app = createApp({ db, fileDao: new FileDao(db) });

const server = app.listen(port, () => {
  logger.info({ port }, 'API listening');
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server.close(() => {
    pool.end().then(
      () => process.exit(0),
      (err: unknown) => {
        logger.error({ err }, 'Closing the database pool failed');
        process.exit(1);
      }
    );
  });
}

process.on('SIGINT', () => {
  shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});
