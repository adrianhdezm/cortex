import { Form, Link, data, redirect, useNavigation } from 'react-router';

import { FileTable } from '~/components/file-table';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';

import { appContext } from '~/context';
import { ApiError } from '~/lib/api.server';
import { FILES_PAGE_SIZE, MAX_UPLOAD_BYTES, MULTIPART_OVERHEAD_BYTES } from '~/lib/files';
import { parsePage } from '~/lib/format';

import type { Route } from './+types/files';

const TOO_LARGE = 'File is over the 10 MB limit';

export function meta() {
  return [{ title: 'Files' }];
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const page = parsePage(new URL(request.url).searchParams.get('page'));
  return context.get(appContext).api.listFiles({ page, pageSize: FILES_PAGE_SIZE });
}

export async function action({ request, context }: Route.ActionArgs) {
  // Refuse an oversized body before buffering it in memory
  if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES) {
    return data({ error: TOO_LARGE }, { status: 413 });
  }
  const file = (await request.formData()).get('file');
  // An empty file input still submits a nameless, empty File
  if (!(file instanceof File) || file.name === '') {
    return data({ error: 'Choose a file to upload' }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return data({ error: TOO_LARGE }, { status: 413 });
  }
  try {
    const created = await context.get(appContext).api.uploadFile(file);
    return redirect(`/files/${created.id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) {
      return data({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

// React Router renders a route module's default export
export default function Files({ loaderData, actionData }: Route.ComponentProps) {
  const { items, page, totalPages, total } = loaderData;
  const uploading = useNavigation().formMethod === 'POST';

  return (
    <section className="space-y-8">
      <h1 className="text-3xl font-semibold tracking-tight">Files</h1>

      <Form method="post" encType="multipart/form-data" className="flex flex-wrap items-end gap-3">
        <div className="grid gap-2">
          <Label htmlFor="file">File</Label>
          <Input id="file" name="file" type="file" required aria-describedby="file-hint" className="w-80" />
          <p id="file-hint" className="text-xs text-muted-foreground">
            Up to 10 MB.
          </p>
        </div>
        <Button type="submit" disabled={uploading} className="mb-6">
          {uploading ? 'Uploading…' : 'Upload'}
        </Button>
      </Form>
      {actionData?.error && (
        <p role="alert" className="text-sm text-destructive">
          {actionData.error}
        </p>
      )}

      {items.length === 0 ? <p className="text-muted-foreground">No files yet. Upload one to get started.</p> : <FileTable files={items} />}

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-4 text-sm">
          {page > 1 && <Link to={`?page=${String(page - 1)}`}>Previous</Link>}
          <span className="text-muted-foreground">
            Page {page} of {totalPages} ({total} files)
          </span>
          {page < totalPages && <Link to={`?page=${String(page + 1)}`}>Next</Link>}
        </nav>
      )}
    </section>
  );
}
