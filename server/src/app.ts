import cors from 'cors';
import express, { type Express } from 'express';
import { pinoHttp } from 'pino-http';
import { createFile, deleteFile, getFile, getFileContent, listFiles } from './controllers/file.controller.js';
import { getHealth } from './controllers/health.controller.js';
import { getHome } from './controllers/home.controller.js';
import { logger } from './logger.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { notFoundHandler } from './middlewares/not-found.middleware.js';
import { uploadFileHandler } from './middlewares/upload.middleware.js';
import type { AppContext } from './models/app-context.model.js';

export function createApp(context: AppContext): Express {
  const app = express();
  app.locals.context = context;

  app.use(pinoHttp({ logger }));
  app.use(cors());
  app.use(express.json());

  app.get('/', getHome);
  app.get('/health', getHealth);
  app.get('/files', listFiles);
  app.post('/files', uploadFileHandler, createFile);
  app.get('/files/:id', getFile);
  app.get('/files/:id/content', getFileContent);
  app.delete('/files/:id', deleteFile);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
