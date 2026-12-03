import type { FileDao } from '../daos/file.dao.js';
import type { DbClient } from '../db/client.js';

export interface AppContext {
  readonly db: DbClient;
  readonly fileDao: FileDao;
}
