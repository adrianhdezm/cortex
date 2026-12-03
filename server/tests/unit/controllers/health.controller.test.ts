import { describe, expect, it } from 'vitest';
import { getHealth } from '../../../src/controllers/health.controller.js';
import { createStubContext, httpError, mockNext, mockRequest, mockResponse } from '../../utils/http-mocks.js';

describe('health.controller', () => {
  it('answers ok when the database answers', async () => {
    // Arrange
    const stub = createStubContext();
    stub.execute.mockResolvedValue({ rows: [] });
    const { res, status, json } = mockResponse();

    // Act
    await getHealth(mockRequest({ context: stub.context }), res, mockNext());

    // Assert
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ status: 'ok', db: 'up' }));
  });

  it('forwards a 503 carrying the database error as its cause', async () => {
    // Arrange
    const stub = createStubContext();
    const cause = new Error('connection refused');
    stub.execute.mockRejectedValue(cause);
    const next = mockNext();

    // Act
    await getHealth(mockRequest({ context: stub.context }), mockResponse().res, next);

    // Assert
    expect(next).toHaveBeenCalledWith(httpError(503, 'Database connection failed'));
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ cause }));
  });
});
