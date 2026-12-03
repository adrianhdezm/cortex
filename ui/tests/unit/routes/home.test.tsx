import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';

import Home, { loader } from '~/routes/home';

import { createStubApi, createTestContext } from '../../utils/context';

describe('home', () => {
  it('shows the welcome message the loader returns', async () => {
    // Arrange
    const Stub = createRoutesStub([{ path: '/', Component: Home, loader: () => ({ message: 'Welcome to Test App', apiStatus: 'up' }) }]);

    // Act
    await render(<Stub initialEntries={['/']} />);

    // Assert
    await expect.element(page.getByRole('heading', { name: 'Welcome to Test App' })).toBeInTheDocument();
    await expect.element(page.getByRole('link', { name: 'Browse files' })).toHaveAttribute('href', '/files');
  });

  it('reports the API as down when the health probe fails', async () => {
    // Arrange
    const api = createStubApi();
    api.health.mockRejectedValue(new Error('connection refused'));

    // Act
    const result = await loader({ context: createTestContext(api) } as never);

    // Assert
    expect(result).toEqual({ message: 'Welcome to Test App', apiStatus: 'down' });
  });
});
