import createError from 'http-errors';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../../../src/middlewares/error.middleware.js';
import { mockLog, mockNext, mockRequest, mockResponse } from '../../utils/http-mocks.js';

describe('errorHandler', () => {
  it('answers an exposed 4xx with its message and logs it at warn', () => {
    // Arrange
    const log = mockLog();
    const { res, status, json } = mockResponse();
    const err = createError(404, 'File not found: x', { expose: true });

    // Act
    errorHandler(err, mockRequest({ log }), res, mockNext());

    // Assert
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({ status: 'error', message: 'File not found: x' });
    expect(log.warn).toHaveBeenCalledWith({ err }, 'File not found: x');
  });

  it('hides an unexpected error behind a 500 and logs it at error', () => {
    // Arrange
    const log = mockLog();
    const { res, status, json } = mockResponse();
    const err = new Error('secret detail');

    // Act
    errorHandler(err, mockRequest({ log }), res, mockNext());

    // Assert
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({ status: 'error', message: 'Internal Server Error' });
    expect(log.error).toHaveBeenCalledWith({ err }, 'Internal Server Error');
  });

  it('hides the message of an http error that is not exposed', () => {
    // Arrange
    const { res, json } = mockResponse();

    // Act
    errorHandler(createError(500, 'pool exhausted'), mockRequest(), res, mockNext());

    // Assert
    expect(json).toHaveBeenCalledWith({ status: 'error', message: 'Internal Server Error' });
  });

  it('hands the error on to Express when the headers already went out', () => {
    // Arrange
    const next = mockNext();
    const { res, status } = mockResponse(true);
    const err = new Error('late');

    // Act
    errorHandler(err, mockRequest(), res, next);

    // Assert
    expect(next).toHaveBeenCalledWith(err);
    expect(status).not.toHaveBeenCalled();
  });
});
