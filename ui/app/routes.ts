import { type RouteConfig, index, route } from '@react-router/dev/routes';

// React Router loads this file by convention and needs its default export
export default [
  index('routes/home.tsx'),
  route('files', 'routes/files.tsx'),
  route('files/:id', 'routes/file.tsx'),
  route('files/:id/download', 'routes/file-download.tsx')
] satisfies RouteConfig;
