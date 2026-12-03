import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';

import FilePage, { action, loader } from '~/routes/file';

import { ApiError } from '~/lib/api.server';

import { FILE, createStubApi, createTestContext } from '../../utils/context';

describe('file', () => {
  it('shows the file with a download link and a delete button', async () => {
    // Arrange
    const Stub = createRoutesStub([{ path: '/files/:id', Component: FilePage, loader: () => FILE }]);

    // Act
    await render(<Stub initialEntries={[`/files/${FILE.id}`]} />);

    // Assert
    await expect.element(page.getByRole('heading', { name: 'notes.txt' })).toBeInTheDocument();
    await expect.element(page.getByText('1.5 KB')).toBeInTheDocument();
    await expect.element(page.getByRole('link', { name: 'Download' })).toHaveAttribute('href', `/files/${FILE.id}/download`);
    await expect.element(page.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('answers 404 for a file the API does not have', async () => {
    // Arrange
    const api = createStubApi();
    api.getFile.mockResolvedValue(null);

    // Act
    const loading = loader({ params: { id: FILE.id }, context: createTestContext(api) } as never);

    // Assert
    await expect(loading).rejects.toMatchObject({ init: { status: 404 } });
  });

  it('deletes the file and redirects to the list', async () => {
    // Arrange
    const api = createStubApi();
    api.deleteFile.mockResolvedValue(undefined);

    // Act
    const result = await action({ params: { id: FILE.id }, context: createTestContext(api) } as never);

    // Assert
    expect(api.deleteFile).toHaveBeenCalledWith(FILE.id);
    expect(result.headers.get('Location')).toBe('/files');
  });

  it('answers 404 when the file to delete is already gone', async () => {
    // Arrange
    const api = createStubApi();
    api.deleteFile.mockRejectedValue(new ApiError(404, `File not found: ${FILE.id}`));

    // Act
    const deleting = action({ params: { id: FILE.id }, context: createTestContext(api) } as never);

    // Assert
    await expect(deleting).rejects.toMatchObject({ init: { status: 404 } });
  });
});
