import { data } from 'react-router';

import { appContext } from '~/context';

import type { Route } from './+types/file-download';

const PASSED_HEADERS = ['content-type', 'content-length', 'content-disposition', 'x-content-type-options'] as const;

/** A resource route: streams the API's download through, with the headers that make the browser save it. */
export async function loader({ params, context }: Route.LoaderArgs) {
  const download = await context.get(appContext).api.downloadFile(params.id);
  if (!download) {
    throw data('File not found', { status: 404 });
  }
  const headers = new Headers();
  for (const name of PASSED_HEADERS) {
    const value = download.headers.get(name);
    if (value !== null) {
      headers.set(name, value);
    }
  }
  return new Response(download.body, { status: 200, headers });
}
