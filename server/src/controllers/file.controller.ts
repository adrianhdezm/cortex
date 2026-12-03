import type { NextFunction, Request, Response } from 'express';
import createError from 'http-errors';
import { z } from 'zod';
import { createFileInputSchema, DEFAULT_CONTENT_TYPE, fileIdInputSchema, listFileInputSchema } from '../db/schemas/file.schema.js';
import { normalizeQuery } from '../helpers/query-parser.helper.js';
import { NotFoundError } from '../models/error.model.js';

const LIST_QUERY_PARAMS: ReadonlySet<string> = new Set(['filter', 'sortField', 'sortDirection', 'page', 'pageSize']);

// Query values are strings; NaN is left for the schema to reject
function toNumber(value: unknown): number | undefined {
  return value === undefined ? undefined : Number(value);
}

export async function listFiles(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = normalizeQuery(req.query);
    const unknown = Object.keys(query).filter((key) => !LIST_QUERY_PARAMS.has(key));
    if (unknown.length > 0) {
      throw createError(400, `Unknown query params: ${unknown.join(', ')}`, { expose: true });
    }

    let filter: unknown;
    if (typeof query.filter === 'string') {
      try {
        filter = JSON.parse(query.filter);
      } catch (cause) {
        throw createError(400, 'filter must be valid JSON', { expose: true, cause });
      }
    }
    const sortField = query.sortField;
    const sortDirection = query.sortDirection;
    const sort =
      sortField === undefined && sortDirection === undefined ? undefined : { field: sortField, direction: sortDirection ?? 'ASC' };

    const parsed = listFileInputSchema.safeParse({
      filter,
      sort,
      page: toNumber(query.page),
      pageSize: toNumber(query.pageSize)
    });
    if (!parsed.success) {
      throw createError(400, 'Invalid query', { expose: true, cause: z.flattenError(parsed.error) });
    }

    res.status(200).json(await req.app.locals.context.fileDao.list(parsed.data));
  } catch (err) {
    next(err);
  }
}

export async function getFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const params = fileIdInputSchema.safeParse(req.params);
    if (!params.success) {
      throw createError(400, 'Invalid id', { expose: true, cause: z.flattenError(params.error) });
    }
    const row = await req.app.locals.context.fileDao.get(params.data);
    if (!row) {
      throw createError(404, `File not found: ${params.data.id}`, { expose: true });
    }
    res.status(200).json(row);
  } catch (err) {
    next(err);
  }
}

export async function getFileContent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const params = fileIdInputSchema.safeParse(req.params);
    if (!params.success) {
      throw createError(400, 'Invalid id', { expose: true, cause: z.flattenError(params.error) });
    }
    const stored = await req.app.locals.context.fileDao.getContent(params.data);
    if (!stored) {
      throw createError(404, `File not found: ${params.data.id}`, { expose: true });
    }
    // An attachment, never rendered inline: the bytes are whatever was uploaded
    res.attachment(stored.file.filename);
    res.type(stored.file.contentType);
    res.set('X-Content-Type-Options', 'nosniff');
    res.status(200).send(stored.content);
  } catch (err) {
    next(err);
  }
}

export async function createFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.file) {
      throw createError(400, 'Invalid body: a multipart "file" field is required', { expose: true });
    }
    const fields = Object.keys((req.body ?? {}) as object);
    if (fields.length > 0) {
      throw createError(400, `Invalid body: unknown fields ${fields.join(', ')}`, { expose: true });
    }
    const body = createFileInputSchema.safeParse({
      filename: req.file.originalname,
      contentType: req.file.mimetype || DEFAULT_CONTENT_TYPE,
      content: req.file.buffer
    });
    if (!body.success) {
      throw createError(400, 'Invalid body', { expose: true, cause: z.flattenError(body.error) });
    }
    res.status(201).json(await req.app.locals.context.fileDao.create(body.data));
  } catch (err) {
    next(err);
  }
}

export async function deleteFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const params = fileIdInputSchema.safeParse(req.params);
    if (!params.success) {
      throw createError(400, 'Invalid id', { expose: true, cause: z.flattenError(params.error) });
    }
    try {
      await req.app.locals.context.fileDao.delete(params.data);
    } catch (err) {
      throw err instanceof NotFoundError ? createError(404, err.message, { expose: true, cause: err }) : err;
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
