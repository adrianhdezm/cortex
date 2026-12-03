import { Form, Link, data, redirect, useNavigation } from 'react-router';

import { Button, buttonVariants } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '~/components/ui/card';

import { appContext } from '~/context';
import { ApiError } from '~/lib/api.server';
import { formatBytes, formatDateTime } from '~/lib/format';

import type { Route } from './+types/file';

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: loaderData.filename }];
}

export async function loader({ params, context }: Route.LoaderArgs) {
  const file = await context.get(appContext).api.getFile(params.id);
  if (!file) {
    throw data('File not found', { status: 404 });
  }
  return file;
}

export async function action({ params, context }: Route.ActionArgs) {
  try {
    await context.get(appContext).api.deleteFile(params.id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw data('File not found', { status: 404 });
    }
    throw error;
  }
  return redirect('/files');
}

// React Router renders a route module's default export
export default function FilePage({ loaderData: file }: Route.ComponentProps) {
  const deleting = useNavigation().formMethod === 'POST';

  return (
    <section className="space-y-6">
      <Link to="/files" className="text-sm text-muted-foreground hover:text-foreground">
        ← All files
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-xl font-semibold break-all">{file.filename}</h1>
          </CardTitle>
          <CardDescription>{file.contentType}</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Size</dt>
            <dd className="tabular-nums">{formatBytes(file.size)}</dd>
            <dt className="text-muted-foreground">Uploaded</dt>
            <dd>{formatDateTime(file.createdAt)}</dd>
          </dl>
        </CardContent>
        <CardFooter className="gap-3">
          {/* A document request, not a client navigation: the browser saves the attachment */}
          <a href={`/files/${file.id}/download`} className={buttonVariants({ variant: 'outline' })}>
            Download
          </a>
          <Form method="post">
            <Button type="submit" variant="destructive" disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete'}
            </Button>
          </Form>
        </CardFooter>
      </Card>
    </section>
  );
}
