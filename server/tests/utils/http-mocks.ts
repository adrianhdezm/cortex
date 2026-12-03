import type { Request, Response } from 'express';
import { expect, type Mock, vi } from 'vitest';
import type { AppContext } from '../../src/models/app-context.model.js';

export interface StubContext {
  readonly context: AppContext;
  readonly fileDao: { get: Mock; list: Mock; create: Mock; getContent: Mock; delete: Mock };
  readonly execute: Mock;
}

export function createStubContext(): StubContext {
  const fileDao = { get: vi.fn(), list: vi.fn(), create: vi.fn(), getContent: vi.fn(), delete: vi.fn() };
  const execute = vi.fn();
  return { context: { db: { execute }, fileDao } as unknown as AppContext, fileDao, execute };
}

export interface MockLog {
  readonly warn: Mock;
  readonly error: Mock;
}

export function mockLog(): MockLog {
  return { warn: vi.fn(), error: vi.fn() };
}

interface MockRequestOptions {
  context?: AppContext;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: unknown;
  file?: Partial<Express.Multer.File>;
  log?: MockLog;
  method?: string;
  path?: string;
}

export function mockRequest({
  context,
  params = {},
  query = {},
  body,
  file,
  log = mockLog(),
  method = 'GET',
  path = '/'
}: MockRequestOptions = {}): Request {
  return { app: { locals: { context } }, params, query, body, file, log, method, path } as unknown as Request;
}

export interface MockResponse {
  readonly res: Response;
  readonly status: Mock;
  readonly json: Mock;
  readonly end: Mock;
  readonly send: Mock;
  readonly attachment: Mock;
  readonly type: Mock;
  readonly set: Mock;
}

export function mockResponse(headersSent = false): MockResponse {
  const spies = { status: vi.fn(), json: vi.fn(), end: vi.fn(), send: vi.fn(), attachment: vi.fn(), type: vi.fn(), set: vi.fn() };
  const res = { ...spies, headersSent } as unknown as Response;
  for (const spy of Object.values(spies)) {
    spy.mockReturnValue(res);
  }
  return { res, ...spies };
}

export function mockNext(): Mock {
  return vi.fn();
}

export function httpError(status: number, message?: string): unknown {
  return expect.objectContaining({ status, ...(message === undefined ? {} : { message }) });
}
