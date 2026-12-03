import { beforeEach, describe, expect, it } from 'vitest';
import { createFile, deleteFile, getFile, getFileContent, listFiles } from '../../../src/controllers/file.controller.js';
import { NotFoundError } from '../../../src/models/error.model.js';
import { createStubContext, httpError, mockNext, mockRequest, mockResponse, type StubContext } from '../../utils/http-mocks.js';

const ID = '7f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b';
const FILE = { id: ID, filename: 'a.txt', contentType: 'text/plain', size: 1, createdAt: new Date('2026-01-01T00:00:00.000Z') };

describe('file.controller', () => {
  let stub: StubContext;

  beforeEach(() => {
    stub = createStubContext();
  });

  describe('listFiles', () => {
    it('decodes the query string into the DAO list input', async () => {
      // Arrange
      const page = { items: [FILE], total: 1, page: 2, pageSize: 5, totalPages: 1 };
      stub.fileDao.list.mockResolvedValue(page);
      const req = mockRequest({
        context: stub.context,
        query: { filter: '{"filename":{"contains":"a"}}', sortField: 'size', page: '2', pageSize: '5' }
      });
      const { res, status, json } = mockResponse();

      // Act
      await listFiles(req, res, mockNext());

      // Assert
      expect(stub.fileDao.list).toHaveBeenCalledWith({
        filter: { filename: { contains: 'a' } },
        sort: { field: 'size', direction: 'ASC' },
        page: 2,
        pageSize: 5
      });
      expect(status).toHaveBeenCalledWith(200);
      expect(json).toHaveBeenCalledWith(page);
    });

    it.each([
      ['an unknown param', { limit: '5' }, 'Unknown query params: limit'],
      ['a filter that is not JSON', { filter: '{' }, 'filter must be valid JSON'],
      ['a sort field outside the allowlist', { sortField: 'contentType' }, 'Invalid query'],
      ['a page that is not a number', { page: 'two' }, 'Invalid query']
    ])('forwards a 400 for %s without reaching the DAO', async (_name, query, message) => {
      // Arrange
      const next = mockNext();

      // Act
      await listFiles(mockRequest({ context: stub.context, query }), mockResponse().res, next);

      // Assert
      expect(next).toHaveBeenCalledWith(httpError(400, message));
      expect(stub.fileDao.list).not.toHaveBeenCalled();
    });
  });

  describe('getFile', () => {
    it('answers the row', async () => {
      // Arrange
      stub.fileDao.get.mockResolvedValue(FILE);
      const { res, json } = mockResponse();

      // Act
      await getFile(mockRequest({ context: stub.context, params: { id: ID } }), res, mockNext());

      // Assert
      expect(json).toHaveBeenCalledWith(FILE);
    });

    it('forwards a 400 for an id that is not a UUID without reaching the DAO', async () => {
      // Arrange
      const next = mockNext();

      // Act
      await getFile(mockRequest({ context: stub.context, params: { id: 'nope' } }), mockResponse().res, next);

      // Assert
      expect(next).toHaveBeenCalledWith(httpError(400, 'Invalid id'));
      expect(stub.fileDao.get).not.toHaveBeenCalled();
    });

    it('forwards a 404 when the file does not exist', async () => {
      // Arrange
      stub.fileDao.get.mockResolvedValue(null);
      const next = mockNext();

      // Act
      await getFile(mockRequest({ context: stub.context, params: { id: ID } }), mockResponse().res, next);

      // Assert
      expect(next).toHaveBeenCalledWith(httpError(404, `File not found: ${ID}`));
    });
  });

  describe('getFileContent', () => {
    it('sends the bytes as an attachment with the stored content type', async () => {
      // Arrange
      const content = Buffer.from('a');
      stub.fileDao.getContent.mockResolvedValue({ file: FILE, content });
      const { res, attachment, type, set, send } = mockResponse();

      // Act
      await getFileContent(mockRequest({ context: stub.context, params: { id: ID } }), res, mockNext());

      // Assert
      expect(attachment).toHaveBeenCalledWith('a.txt');
      expect(type).toHaveBeenCalledWith('text/plain');
      expect(set).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
      expect(send).toHaveBeenCalledWith(content);
    });

    it('forwards a 404 when the file does not exist', async () => {
      // Arrange
      stub.fileDao.getContent.mockResolvedValue(null);
      const next = mockNext();

      // Act
      await getFileContent(mockRequest({ context: stub.context, params: { id: ID } }), mockResponse().res, next);

      // Assert
      expect(next).toHaveBeenCalledWith(httpError(404, `File not found: ${ID}`));
    });
  });

  describe('createFile', () => {
    it('stores the uploaded file and answers 201 with its row', async () => {
      // Arrange
      stub.fileDao.create.mockResolvedValue(FILE);
      const buffer = Buffer.from('a');
      const req = mockRequest({ context: stub.context, body: {}, file: { originalname: 'a.txt', mimetype: 'text/plain', buffer } });
      const { res, status, json } = mockResponse();

      // Act
      await createFile(req, res, mockNext());

      // Assert
      expect(stub.fileDao.create).toHaveBeenCalledWith({ filename: 'a.txt', contentType: 'text/plain', content: buffer });
      expect(status).toHaveBeenCalledWith(201);
      expect(json).toHaveBeenCalledWith(FILE);
    });

    it('stores a file with no content type as application/octet-stream', async () => {
      // Arrange
      stub.fileDao.create.mockResolvedValue(FILE);
      const req = mockRequest({ context: stub.context, file: { originalname: 'a.bin', mimetype: '', buffer: Buffer.from('a') } });

      // Act
      await createFile(req, mockResponse().res, mockNext());

      // Assert
      expect(stub.fileDao.create).toHaveBeenCalledWith(expect.objectContaining({ contentType: 'application/octet-stream' }));
    });

    it.each([
      ['no file', { body: {} }, 'Invalid body: a multipart "file" field is required'],
      [
        'an unknown field beside the file',
        { body: { owner: 'me' }, file: { originalname: 'a.txt', mimetype: 'text/plain', buffer: Buffer.from('a') } },
        'Invalid body: unknown fields owner'
      ],
      ['an empty filename', { body: {}, file: { originalname: '', mimetype: 'text/plain', buffer: Buffer.from('a') } }, 'Invalid body']
    ])('forwards a 400 for %s without reaching the DAO', async (_name, input, message) => {
      // Arrange
      const next = mockNext();

      // Act
      await createFile(mockRequest({ context: stub.context, ...input }), mockResponse().res, next);

      // Assert
      expect(next).toHaveBeenCalledWith(httpError(400, message));
      expect(stub.fileDao.create).not.toHaveBeenCalled();
    });

    it('forwards an unexpected DAO error as it is', async () => {
      // Arrange
      const error = new Error('boom');
      stub.fileDao.create.mockRejectedValue(error);
      const next = mockNext();
      const req = mockRequest({ context: stub.context, file: { originalname: 'a.txt', mimetype: 'text/plain', buffer: Buffer.from('a') } });

      // Act
      await createFile(req, mockResponse().res, next);

      // Assert
      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe('deleteFile', () => {
    it('answers 204 with no body', async () => {
      // Arrange
      stub.fileDao.delete.mockResolvedValue(undefined);
      const { res, status, end } = mockResponse();

      // Act
      await deleteFile(mockRequest({ context: stub.context, params: { id: ID } }), res, mockNext());

      // Assert
      expect(stub.fileDao.delete).toHaveBeenCalledWith({ id: ID });
      expect(status).toHaveBeenCalledWith(204);
      expect(end).toHaveBeenCalled();
    });

    it('maps a NotFoundError to a 404', async () => {
      // Arrange
      stub.fileDao.delete.mockRejectedValue(new NotFoundError('File', ID));
      const next = mockNext();

      // Act
      await deleteFile(mockRequest({ context: stub.context, params: { id: ID } }), mockResponse().res, next);

      // Assert
      expect(next).toHaveBeenCalledWith(httpError(404, `File not found: ${ID}`));
    });
  });
});
