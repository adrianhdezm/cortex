import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';

import Files, { action } from '~/routes/files';

import { ApiError } from '~/lib/api.server';
import { MAX_UPLOAD_BYTES } from '~/lib/files';

import { FILE, createStubApi, createTestContext } from '../../utils/context';

const EMPTY = { items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 };

function uploadRequest(file: File | null): Request {
  const form = new FormData();
  if (file) {
    form.append('file', file);
  }
  return new Request('http://ui.test/files', { method: 'POST', body: form });
}

async function runAction(request: Request, api = createStubApi()) {
  // A thrown or returned value: data() and redirect() are both answers here
  return (await action({ request, context: createTestContext(api), params: {} } as never)) as unknown;
}

describe('files', () => {
  describe('page', () => {
    it('lists the files the loader returns, each linking to its page', async () => {
      // Arrange
      const Stub = createRoutesStub([
        { path: '/files', Component: Files, loader: () => ({ items: [FILE], total: 1, page: 1, pageSize: 20, totalPages: 1 }) }
      ]);

      // Act
      await render(<Stub initialEntries={['/files']} />);

      // Assert
      await expect.element(page.getByRole('link', { name: 'notes.txt' })).toHaveAttribute('href', `/files/${FILE.id}`);
      await expect.element(page.getByRole('cell', { name: '1.5 KB' })).toBeInTheDocument();
    });

    it('shows the empty state and a labelled upload field', async () => {
      // Arrange
      const Stub = createRoutesStub([{ path: '/files', Component: Files, loader: () => EMPTY }]);

      // Act
      await render(<Stub initialEntries={['/files']} />);

      // Assert
      await expect.element(page.getByText('No files yet. Upload one to get started.')).toBeInTheDocument();
      await expect.element(page.getByLabelText('File')).toHaveAttribute('name', 'file');
      await expect.element(page.getByRole('button', { name: 'Upload' })).toBeInTheDocument();
    });

    it('shows the action error as an alert', async () => {
      // Arrange
      const Stub = createRoutesStub([{ path: '/files', Component: Files, loader: () => EMPTY }]);

      // Act
      await render(
        <Stub
          initialEntries={['/files']}
          hydrationData={{ loaderData: { 0: EMPTY }, actionData: { 0: { error: 'File is over the 10 MB limit' } } }}
        />
      );

      // Assert
      await expect.element(page.getByRole('alert')).toHaveTextContent('File is over the 10 MB limit');
    });

    it('offers the next page when there is one', async () => {
      // Arrange
      const Stub = createRoutesStub([
        { path: '/files', Component: Files, loader: () => ({ items: [FILE], total: 21, page: 1, pageSize: 20, totalPages: 2 }) }
      ]);

      // Act
      await render(<Stub initialEntries={['/files']} />);

      // Assert
      await expect.element(page.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/files?page=2');
      await expect.element(page.getByRole('link', { name: 'Previous' })).not.toBeInTheDocument();
    });
  });

  describe('action', () => {
    it('uploads the file and redirects to its page', async () => {
      // Arrange
      const api = createStubApi();
      api.uploadFile.mockResolvedValue(FILE);

      // Act
      const result = await runAction(uploadRequest(new File(['hello'], 'notes.txt', { type: 'text/plain' })), api);

      // Assert
      expect(api.uploadFile).toHaveBeenCalledWith(expect.any(File));
      expect(result).toBeInstanceOf(Response);
      expect((result as Response).headers.get('Location')).toBe(`/files/${FILE.id}`);
    });

    it('asks for a file when none was chosen, without calling the API', async () => {
      // Arrange
      const api = createStubApi();

      // Act
      const result = await runAction(uploadRequest(null), api);

      // Assert
      expect(result).toMatchObject({ data: { error: 'Choose a file to upload' }, init: { status: 400 } });
      expect(api.uploadFile).not.toHaveBeenCalled();
    });

    it('refuses a file over the limit without calling the API', async () => {
      // Arrange
      const api = createStubApi();

      // Act
      const result = await runAction(uploadRequest(new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'big.bin')), api);

      // Assert
      expect(result).toMatchObject({ data: { error: 'File is over the 10 MB limit' }, init: { status: 413 } });
      expect(api.uploadFile).not.toHaveBeenCalled();
    });

    it('shows the message of an API client error', async () => {
      // Arrange
      const api = createStubApi();
      api.uploadFile.mockRejectedValue(new ApiError(400, 'Invalid upload: Unexpected field'));

      // Act
      const result = await runAction(uploadRequest(new File(['a'], 'a.txt')), api);

      // Assert
      expect(result).toMatchObject({ data: { error: 'Invalid upload: Unexpected field' }, init: { status: 400 } });
    });

    it('lets an API server error reach the error boundary', async () => {
      // Arrange
      const api = createStubApi();
      api.uploadFile.mockRejectedValue(new ApiError(500, 'Internal Server Error'));

      // Act + Assert
      await expect(runAction(uploadRequest(new File(['a'], 'a.txt')), api)).rejects.toBeInstanceOf(ApiError);
    });
  });
});
