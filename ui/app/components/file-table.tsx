import { Link } from 'react-router';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table';

import type { FileMeta } from '~/lib/api.server';
import { formatBytes, formatDateTime } from '~/lib/format';

/** The stored files as a table, each name linking to the file's page. */
export function FileTable({ files }: { files: readonly FileMeta[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Type</TableHead>
          <TableHead className="text-right">Size</TableHead>
          <TableHead>Uploaded</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {files.map((file) => (
          <TableRow key={file.id}>
            <TableCell>
              <Link to={`/files/${file.id}`} className="font-medium hover:underline">
                {file.filename}
              </Link>
            </TableCell>
            <TableCell className="text-muted-foreground">{file.contentType}</TableCell>
            <TableCell className="text-right tabular-nums">{formatBytes(file.size)}</TableCell>
            <TableCell className="text-muted-foreground">{formatDateTime(file.createdAt)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
