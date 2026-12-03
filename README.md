# cortex

A pnpm workspace with two packages:

- `ui/`: a server-rendered React Router app (Vite, Tailwind, shadcn/ui), served by Express. Its loaders and actions call the API.
- `server/`: an Express REST API over Postgres through Drizzle. Uploaded files are stored in Postgres (`files` holds the metadata, `file_contents` the bytes).

Postgres runs in Docker Compose; the two apps run on the host. How code is written here is in [coding-conventions.md](coding-conventions.md).

## Setup

Needs Node 24+, pnpm 11+ and Docker.

```sh
pnpm install
cp .env.example .env               # then set DB_PASSWORD, and the same password in DATABASE_URL
pnpm --filter ui exec playwright install chromium   # once, for the UI tests
pnpm compose:up                    # Postgres, healthy, on DB_PORT (5432)
pnpm db:migrate                    # apply server/db/migrations
pnpm dev                           # API on PORT (3000), UI on UI_PORT (3001)
```

Open http://localhost:3001.

## Commands

| Command                                     | Does                                                                |
| ------------------------------------------- | ------------------------------------------------------------------- |
| `pnpm dev`                                  | both apps in watch mode; `dev:server` / `dev:ui` for one            |
| `pnpm check`                                | format check, lint, typecheck, unit tests, build: run before a push |
| `pnpm test`                                 | the fast tier: server unit tests, UI tests in headless Chromium     |
| `pnpm test:integration`                     | server DAO and API tests on throwaway Postgres containers (Docker)  |
| `pnpm format`                               | Prettier over both packages                                         |
| `pnpm db:generate --name <n>`               | write a migration from the schema files                             |
| `pnpm db:migrate`                           | apply pending migrations                                            |
| `pnpm compose:up` / `pnpm compose:down`     | start / stop Postgres                                               |

Reset the database with `pnpm compose:down && rm -rf server/db/data && pnpm compose:up && pnpm db:migrate`.

## API

| Route                     | Answers                                                                        |
| ------------------------- | ------------------------------------------------------------------------------ |
| `GET /health`             | `{ status: 'ok', db: 'up', latencyMs, timestamp }`, or 503                     |
| `GET /files`              | the list format: `?filter=<json>&sortField=&sortDirection=&page=&pageSize=`    |
| `POST /files`             | `multipart/form-data` with one `file` field, up to 10 MB (413 above); 201      |
| `GET /files/:id`          | the file's metadata                                                            |
| `GET /files/:id/content`  | the bytes, as an attachment with the stored content type                       |
| `DELETE /files/:id`       | 204                                                                            |

Every error is `{ status: 'error', message }`.
