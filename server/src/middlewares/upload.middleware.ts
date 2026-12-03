import type { RequestHandler } from 'express';
import createError from 'http-errors';
import multer from 'multer';
import { MAX_FILE_BYTES } from '../db/schemas/file.schema.js';

const parseSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  // Browsers send UTF-8 filenames; busboy's default reads them as latin1
  defParamCharset: 'utf8'
}).single('file');

/**
 * Parses a `multipart/form-data` body with one `file` field into `req.file`, held in memory up to the size limit.
 * Every parse failure is the client's body: over the limit is a 413, anything else a 400.
 */
export const uploadFileHandler: RequestHandler = (req, res, next) => {
  parseSingleFile(req, res, (err: unknown) => {
    if (err === undefined) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      next(createError(413, `File is over the ${String(MAX_FILE_BYTES / 1024 / 1024)} MB limit`, { expose: true, cause: err }));
      return;
    }
    const reason = err instanceof Error ? err.message : 'malformed body';
    next(createError(400, `Invalid upload: ${reason}`, { expose: true, cause: err }));
  });
};
