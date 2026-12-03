import { z } from 'zod';

/** A stored file's metadata as the API answers it; mirrors `File` in server/src/db/schemas/file.schema.ts. */
export const fileMetaSchema = z.object({
  id: z.uuid(),
  filename: z.string(),
  contentType: z.string(),
  size: z.number().int(),
  createdAt: z.string()
});

export const fileListSchema = z.object({
  items: z.array(fileMetaSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  totalPages: z.number().int()
});

const healthSchema = z.object({ status: z.literal('ok'), db: z.literal('up'), latencyMs: z.number(), timestamp: z.string() });

const errorBodySchema = z.object({ status: z.literal('error'), message: z.string() });

export type FileMeta = z.infer<typeof fileMetaSchema>;
export type FileList = z.infer<typeof fileListSchema>;
export type ApiHealth = z.infer<typeof healthSchema>;

/** An error answer from the API: its status, and the message the API chose to show. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

async function toApiError(res: Response): Promise<ApiError> {
  const body = errorBodySchema.safeParse(await res.json().catch(() => undefined));
  return new ApiError(res.status, body.success ? body.data.message : `API answered ${String(res.status)}`);
}

/** The REST API this app's loaders and actions call; built once by the server entry and reached through `appContext`. */
export class ApiClient {
  private readonly baseUrl: string;
  private readonly fetch: Fetch;

  constructor(baseUrl: string, fetchFn: Fetch = (input, init) => fetch(input, init)) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.fetch = fetchFn;
  }

  async health(): Promise<ApiHealth> {
    const res = await this.fetch(`${this.baseUrl}/health`);
    if (!res.ok) {
      throw await toApiError(res);
    }
    return healthSchema.parse(await res.json());
  }

  async listFiles({ page, pageSize }: { page: number; pageSize: number }): Promise<FileList> {
    const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    const res = await this.fetch(`${this.baseUrl}/files?${query.toString()}`);
    if (!res.ok) {
      throw await toApiError(res);
    }
    return fileListSchema.parse(await res.json());
  }

  /** The file's metadata, or null when there is no file with that id. */
  async getFile(id: string): Promise<FileMeta | null> {
    const res = await this.fetch(`${this.baseUrl}/files/${encodeURIComponent(id)}`);
    if (isNotFound(res)) {
      return null;
    }
    if (!res.ok) {
      throw await toApiError(res);
    }
    return fileMetaSchema.parse(await res.json());
  }

  async uploadFile(file: File): Promise<FileMeta> {
    const form = new FormData();
    form.append('file', file, file.name);
    const res = await this.fetch(`${this.baseUrl}/files`, { method: 'POST', body: form });
    if (!res.ok) {
      throw await toApiError(res);
    }
    return fileMetaSchema.parse(await res.json());
  }

  async deleteFile(id: string): Promise<void> {
    const res = await this.fetch(`${this.baseUrl}/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      throw await toApiError(res);
    }
  }

  /** The API's download response, streamed as it is, or null when there is no file with that id. */
  async downloadFile(id: string): Promise<Response | null> {
    const res = await this.fetch(`${this.baseUrl}/files/${encodeURIComponent(id)}/content`);
    if (isNotFound(res)) {
      return null;
    }
    if (!res.ok) {
      throw await toApiError(res);
    }
    return res;
  }
}

// An id that is not a UUID is a 400 from the API, but to a reader of this app it is simply a file that does not exist
function isNotFound(res: Response): boolean {
  return res.status === 404 || res.status === 400;
}
