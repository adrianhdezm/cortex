import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { FileDao } from '../../src/daos/file.dao.js';
import { MAX_FILE_BYTES } from '../../src/db/schemas/file.schema.js';
import { startTestDb, type TestDb } from '../utils/pg-container.js';
import { clearFiles, seedCanonical } from '../utils/file-seed.js';
import { serve, type TestServer } from '../utils/test-server.js';

function uploadForm(content: Uint8Array | string, filename: string, type: string): FormData {
  const form = new FormData();
  form.append('file', new Blob([content], { type }), filename);
  return form;
}

describe('files API', () => {
  let testDb: TestDb;
  let server: TestServer;

  beforeAll(async () => {
    testDb = await startTestDb();
    server = await serve(createApp({ db: testDb.db, fileDao: new FileDao(testDb.db) }));
  });

  afterAll(async () => {
    await server.close();
    await testDb.stop();
  });

  beforeEach(async () => {
    await clearFiles(testDb.db);
  });

  it('answers the health probe with the database up', async () => {
    // Act
    const res = await fetch(`${server.baseUrl}/health`);

    // Assert
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok', db: 'up' });
  });

  it('lists from a real query string with the right totals', async () => {
    // Arrange
    await seedCanonical(testDb.db);
    const filter = encodeURIComponent(JSON.stringify({ filename: { contains: '.txt' } }));

    // Act
    const res = await fetch(`${server.baseUrl}/files?filter=${filter}&sortField=filename&sortDirection=ASC&page=1&pageSize=3`);

    // Assert
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: { filename: string }[]; total: number; totalPages: number };
    expect(body.items.map((file) => file.filename)).toEqual(['alpha.txt', 'bravo.txt', 'delta.txt']);
    expect(body).toMatchObject({ total: 4, totalPages: 2 });
  });

  it('round-trips an upload: create, read, download the same bytes, delete', async () => {
    // Arrange
    const bytes = new Uint8Array([0x68, 0xc3, 0xa9, 0x00, 0xff]);

    // Act: upload
    const created = await fetch(`${server.baseUrl}/files`, { method: 'POST', body: uploadForm(bytes, 'résumé.bin', 'application/x-test') });
    const file = (await created.json()) as { id: string; filename: string; size: number; contentType: string };

    // Assert: upload
    expect(created.status).toBe(201);
    expect(file).toMatchObject({ filename: 'résumé.bin', size: 5, contentType: 'application/x-test' });

    // Act + assert: read the metadata
    const read = await fetch(`${server.baseUrl}/files/${file.id}`);
    expect(await read.json()).toEqual(file);

    // Act + assert: download
    const download = await fetch(`${server.baseUrl}/files/${file.id}/content`);
    expect(download.status).toBe(200);
    expect(download.headers.get('content-type')).toBe('application/x-test');
    expect(download.headers.get('content-disposition')).toContain("filename*=UTF-8''r%C3%A9sum%C3%A9.bin");
    expect(download.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(bytes);

    // Act + assert: delete, then it is gone
    expect((await fetch(`${server.baseUrl}/files/${file.id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await fetch(`${server.baseUrl}/files/${file.id}`)).status).toBe(404);
    expect((await fetch(`${server.baseUrl}/files/${file.id}/content`)).status).toBe(404);
  });

  it('rejects an upload over the size limit with 413 and stores nothing', async () => {
    // Act
    const res = await fetch(`${server.baseUrl}/files`, {
      method: 'POST',
      body: uploadForm(new Uint8Array(MAX_FILE_BYTES + 1), 'big.bin', 'application/octet-stream')
    });

    // Assert
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ status: 'error', message: 'File is over the 10 MB limit' });
    expect(((await (await fetch(`${server.baseUrl}/files`)).json()) as { total: number }).total).toBe(0);
  });

  it('rejects a JSON body on the upload route with 400', async () => {
    // Act
    const res = await fetch(`${server.baseUrl}/files`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ filename: 'a.txt' })
    });

    // Assert
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ status: 'error', message: 'Invalid body: a multipart "file" field is required' });
  });

  it('rejects a second file in one upload with 400', async () => {
    // Arrange
    const form = uploadForm('a', 'a.txt', 'text/plain');
    form.append('file', new Blob(['b'], { type: 'text/plain' }), 'b.txt');

    // Act
    const res = await fetch(`${server.baseUrl}/files`, { method: 'POST', body: form });

    // Assert
    expect(res.status).toBe(400);
  });

  it('answers malformed JSON with 400 in the standard shape', async () => {
    // Act
    const res = await fetch(`${server.baseUrl}/files`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });

    // Assert
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ status: 'error' });
  });

  it('answers a JSON body over 100 kB with 413', async () => {
    // Act
    const res = await fetch(`${server.baseUrl}/files`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ padding: 'x'.repeat(101 * 1024) })
    });

    // Assert
    expect(res.status).toBe(413);
  });

  it('answers an unmatched path with 404 in the standard shape', async () => {
    // Act
    const res = await fetch(`${server.baseUrl}/nope`);

    // Assert
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ status: 'error', message: 'Not Found: GET /nope' });
  });
});
