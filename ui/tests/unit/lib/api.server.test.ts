import { describe, expect, it, vi } from 'vitest';

import { ApiClient, ApiError } from '~/lib/api.server';

import { FILE } from '../../utils/context';

function respond(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('ApiClient', () => {
  it('lists files with the page in the query string', async () => {
    // Arrange
    const fetchFn = vi.fn().mockResolvedValue(respond(200, { items: [FILE], total: 1, page: 2, pageSize: 5, totalPages: 1 }));
    const api = new ApiClient('http://api.test/', fetchFn);

    // Act
    const list = await api.listFiles({ page: 2, pageSize: 5 });

    // Assert
    expect(fetchFn).toHaveBeenCalledWith('http://api.test/files?page=2&pageSize=5');
    expect(list.items).toEqual([FILE]);
  });

  it.each([404, 400])('answers null for a file the API answers %i for', async (status) => {
    // Arrange
    const api = new ApiClient('http://api.test', vi.fn().mockResolvedValue(respond(status, { status: 'error', message: 'nope' })));

    // Act + Assert
    expect(await api.getFile(FILE.id)).toBeNull();
    expect(await api.downloadFile(FILE.id)).toBeNull();
  });

  it('throws an ApiError carrying the message the API chose to show', async () => {
    // Arrange
    const api = new ApiClient(
      'http://api.test',
      vi.fn().mockResolvedValue(respond(413, { status: 'error', message: 'File is over the 10 MB limit' }))
    );

    // Act
    const upload = api.uploadFile(new File(['a'], 'a.txt', { type: 'text/plain' }));

    // Assert
    await expect(upload).rejects.toEqual(new ApiError(413, 'File is over the 10 MB limit'));
  });

  it('falls back to the status when the error body is not the API shape', async () => {
    // Arrange
    const api = new ApiClient('http://api.test', vi.fn().mockResolvedValue(new Response('Bad gateway', { status: 502 })));

    // Act + Assert
    await expect(api.deleteFile(FILE.id)).rejects.toMatchObject({ status: 502, message: 'API answered 502' });
  });

  it('rejects a response that does not match the file shape', async () => {
    // Arrange
    const api = new ApiClient('http://api.test', vi.fn().mockResolvedValue(respond(200, { ...FILE, size: '1536' })));

    // Act + Assert
    await expect(api.getFile(FILE.id)).rejects.toThrow();
  });

  it('posts the upload as multipart with the file under "file"', async () => {
    // Arrange
    const fetchFn = vi.fn().mockResolvedValue(respond(201, FILE));
    const api = new ApiClient('http://api.test', fetchFn);

    // Act
    await api.uploadFile(new File(['hello'], 'notes.txt', { type: 'text/plain' }));

    // Assert
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://api.test/files');
    expect(init.method).toBe('POST');
    expect((init.body as FormData).get('file')).toBeInstanceOf(File);
  });
});
