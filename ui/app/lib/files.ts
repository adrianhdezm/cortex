/** The API's per-file limit (MAX_FILE_BYTES in server/src/db/schemas/file.schema.ts), checked here before forwarding. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Room for the multipart boundaries and part headers around the file itself. */
export const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export const FILES_PAGE_SIZE = 20;
