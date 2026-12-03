# Coding Conventions

How this project is built and how to change it: a pnpm monorepo: React Router UI (SSR on Express) + Express REST API over Postgres in Docker Compose, files stored in Postgres project, following the
`consult-stack-knowledge` docs it was built from. It is the working guide for everyone who changes the code, people and agents
alike. The code follows every rule here; a change that breaks one changes this file in the same commit.

## Contents

- [Code style](#code-style)
- [pnpm](#pnpm)
- [TypeScript](#typescript)
- [Database](#database)
- [Data access](#data-access)
- [REST API](#rest-api)
- [Resource operations](#resource-operations)
- [UI components](#ui-components)
- [Testing](#testing)
- [Node](#node)
- [Node + TypeScript](#node--typescript)
- [Docker Compose](#docker-compose)
- [React Router](#react-router)
- [Express](#express)
- [Postgres](#postgres)
- [Postgres + Docker Compose](#postgres--docker-compose)
- [Tailwind](#tailwind)
- [React Router + Tailwind](#react-router--tailwind)
- [shadcn](#shadcn)
- [React Router + shadcn/ui](#react-router--shadcnui)
- [Pino](#pino)
- [Express + Pino](#express--pino)
- [Drizzle](#drizzle)
- [Express + Drizzle](#express--drizzle)
- [Drizzle + Postgres](#drizzle--postgres)
- [ESLint](#eslint)
- [TypeScript + ESLint](#typescript--eslint)
- [React Router + ESLint](#react-router--eslint)
- [Prettier](#prettier)
- [ESLint + Prettier](#eslint--prettier)
- [React Router + Prettier](#react-router--prettier)
- [Vitest](#vitest)
- [React Router + Vitest](#react-router--vitest)
- [Vite](#vite)
- [React Router + Vite](#react-router--vite)

## Code style

- **Comments explain why, and only where the code cannot**; doc comments on exports say what the thing is or does; never
  restate the code.
- **Named exports only**, except where a tool requires a default export (a file a tool loads by convention, as its
  technology doc says).
- **Split a function or file when a size limit fires**; never raise the limit.
- **Every suppression says why**, next to where it applies, as narrowly as possible.
- **Handle absence; never assert it away.**
- **Narrow with checks instead of casting**; tests may assert.
- **Closed sets are literal values**, never a separate runtime construct.
- **An intentionally unused name starts with `_`.**
- **`Promise.all` for independent async work**; `for … of` with `await` only where order matters.

## pnpm

- **pnpm only**: `pnpm add`, `pnpm exec`, `pnpm dlx`; never npm, npx or yarn. The version is the root
  `packageManager` field.
- **Approve install scripts in `pnpm-workspace.yaml`'s `allowBuilds`** when a new dependency asks: `true` if it must be
  built, `false` if it may be skipped.
- **In a workspace, the catalog holds only what two or more packages share at the same range**; everything else is a
  direct dependency of the package that uses it.
- **Held-back versions stay held until their reason goes**, each where its own doc says why.
- **Script names are the same everywhere**: `dev`, `build`, `typecheck`, `lint`, `test`, `format`, `format:check`.
  Never name a script after a pnpm command (`up`, `update`, `add`, `install`, `deploy`).

## TypeScript

- **`pnpm typecheck` is the type check**: `tsc -b` over every project, after generating the types the code imports.
- **TypeScript is pinned exactly** on 6.0.x; move it only when every tool that reads it accepts the new version.
- **Each runtime is its own project.** A new config file goes into `tsconfig.node.json`'s `include`; a new folder of
  sources goes into the project of the runtime that runs it.
- **`array[0]` is `T | undefined`**; handle it, and never silence it with a non-null assertion (`!`).
- **Type guards over type assertions** (`as`) in sources; tests may assert.
- **`import type` for types**, so nothing type-only reaches the output.
- **No `enum`, `namespace`, parameter properties or `import x = require()`**: use `as const` objects and unions.
- **Never write a type that mirrors a generated file**: infer it.

## Database

- **The same engine in every environment**, the one the runtime calls for.
- **UUID primary keys; created and updated times in UTC on every table.**
- **snake_case columns, camelCase fields**, mapped in the schema files.
- **Every foreign key has an explicit `on delete` and an index.**
- **`not null` unless absence means something.**
- **Schema changes are generated migrations, committed with the schema change**; nothing pushes a schema, and no
  migration carries seed data.
- **The connection setting is required**: a missing one fails at start.
- **Each environment has its own database**; local data is git-ignored and safe to delete.
- **Database tests run on the real engine, migrated by the project's migrations.**

## Data access

- **Only the data layer touches the database**: DAOs, and read-only queries where the project has them. Routes,
  controllers, stores and pages never build a query or import a table.
- **One DAO per table**, created by the server entry and reached through the app's context; nothing else opens a
  connection.
- **Types are inferred from the schemas**, never written to mirror them.
- **The data layer throws domain errors** (`NotFoundError`) and never an HTTP error; the HTTP layer maps them.
- **Every DAO implements the one contract**: `get`, `list`, `create`, `update`, `delete`, each taking one input object;
  every filtered read goes through `list` with the typed filter, never a custom finder such as `findBySlug`.
- **A read across tables is a read-only query** offering the same `get` and `list`.
- **Every list has a default sort, an `id` tie-breaker and a maximum page size.**
- **A write across tables is a service method in one atomic unit** (a transaction, or the engine's batch where it has no
  transactions); a batch over many rows is one statement.
- **DAOs, queries and services are tested against the real database**, seeded through the data layer or a seed helper.

## REST API

- **Resources are plural nouns and methods carry the verb**: `GET` list and read, `POST` create (201), `PATCH` partial
  update, `DELETE` (204, no body).
- **Every error answers `{ status: 'error', message }`** from one error handler; a client error's message is shown, an
  unexpected one's hidden and logged.
- **Every input is validated at the edge against a strict schema**; anything unknown is a 400.
- **Handlers validate, call the data layer and shape the answer**; a missing resource is a 404.
- **Every list speaks one format**: `?filter=<json>&sortField=…&sortDirection=ASC|DESC&page=…&pageSize=…` in,
  `{ items, total, page, pageSize, totalPages }` out.
- **Dates travel as ISO-8601 strings, ids are UUIDs, absence is `null`.**
- **A change to the API's types changes its clients' types in the same commit.**
- **A new route gets a handler test and a case in its resource's API test.**

## Resource operations

- **Every resource offers the five operations in one shape**: `list`, `get`, `create`, `update`, `delete` in the data
  layer, `GET`, `GET :id`, `POST`, `PATCH :id`, `DELETE :id` on the API, and a list page, a detail page and one form.
- **One list-params helper per resource** writes and parses the list contract for the page URL and the request; parsing
  a URL never throws.
- **Every list control navigates and never fetches**; changing the filter, sort or page size goes to page 1; a page past
  the end steps back, replacing the history entry.
- **An empty list says whether it is loading, filtered to nothing or empty**; an error shows as an error.
- **One form page for create and edit**, sending trimmed values and `null` for an empty optional field, its save
  disabled while busy.
- **Delete is confirmed by name and stays busy until the refetched list arrives.**
- **A new resource copies the first, layer by layer, with its tests**, as the stack's blueprint lists.

## UI components

- **Two tiers**: design-system primitives in `components/ui/`, generic and free of app wording; app components in
  `components/`, in the app's words. A piece named for a resource or a flow is an app component.
- **A new need is a new app component over the same primitive**, never a new input on the primitive.
- **Pages use primitives for generic controls and app components for app pieces**, and repeat no primitive's markup.
- **Imports go one way**: pages → app components → primitives.
- **Add a primitive when the app first needs it**; a native element that needs only styling stays native.
- **Styles come from the theme's tokens**, never raw values; no per-component stylesheets.
- **Every screen has its empty, loading and error states.**
- **Every input, select and textarea has a `name` and a label**; free-text inputs that are not personal data set
  `autocomplete="off"`; a custom control is labelled through `aria-labelledby`.
- **Accessible names are a test contract**; renaming one changes its tests.
- **Each behaviour is tested where it lives**: primitive, app component or page.

## Testing

- **Test a behaviour once, at the cheapest tier that can see it**; a higher tier covers only what the lower one cannot
  see.
- **No test for wiring without logic, or for what the compiler enforces**; a caller tests its own branches, not its
  callee's rules.
- **One top-level group per file, named for the module; each case a present-tense behaviour sentence; one behaviour per
  case**, cases that differ only in data table-driven.
- **Arrange, act, assert**, marked once a phase has more than one line.
- **Fakes are small and hand-written; shared ones live in the test utilities.**
- **Each test owns its data**: cleared before each test, seeded with fixed timestamps; end to end on its own database
  and ports, through the real API, with unique names.
- **Integration tests run on the production engine.**
- **UI tests query by role and accessible name.**
- **`test` runs the fast tier only**; run the slower tier that covers a change before merging it.

## Node

- **Node 24 or newer.** ([Node.js release schedule](https://github.com/nodejs/release#release-schedule))
- **The environment comes from the root `.env`** (git-ignored; `.env.example` is committed and lists every variable).
  A missing `.env` or a missing required variable fails at start; there are no fallback values for configuration.
- **The entry point is the only file with side effects**; everything else exports, and is tested through its exports.

## Node + TypeScript

- **Code Node runs as TypeScript imports with the `.ts` extension**, keeps type imports in their own `import type`
  statement, and avoids syntax Node cannot strip.
- **Code compiled by `tsc` for Node imports with the `.js` extension.**

## Docker Compose

- **Images are two-stage**: build with everything, run with production dependencies and the build output only.
- **Base images are pinned to a tag; installs use the lockfile and Corepack.**
- **No secret is baked into an image**; configuration arrives at run time.
- **The runtime stage runs one process, as a non-root user where the base image has one, in exec form.**
- **`pnpm compose:up` runs the production images** (`docker compose up --build -d --wait`) next to the services they
  need; `pnpm compose:down` stops them. Development runs the apps on the host against the same services.
- **One root `.env`** (git-ignored) feeds Compose and the apps; `.env.example` is committed and lists every variable.
- **Inside Compose, a service is reached by its service name**; on the host, at `localhost` and its published port.
- **Data is bind-mounted and git-ignored**; reset a service by deleting its folder.

## React Router

### Routes

- **A route module's filename describes its role, not its URL syntax**; the URL lives in `app/routes.ts`.
- **Loaders read, actions write.** Every mutation goes through an action; a loader never changes state.
- **Middleware only for cross-cutting request work** (auth, logging, headers), not for one route's data.
- **Types come from `./+types/<route>`** (`Route.LoaderArgs`, `Route.ActionArgs`, `Route.ComponentProps`); they are
  generated, never written by hand.
- **Redirects and HTTP errors are thrown** (`throw redirect(…)`, `throw data(…, { status: 404 })`).
- **Every screen has its empty, loading and error states**: an `ErrorBoundary` where the root one says too little, and
  pending UI from `useNavigation` or `useFetcher` for slow actions.
- **Forms are `<Form>` posting to the route's action**; validation happens in the action and its errors come back
  through `actionData`.
- **Imports inside `app/` use `~/`.**

### Testing

| Location                 | Kind | Tests                                            |
| ------------------------ | ---- | ------------------------------------------------ |
| `tests/unit/lib/`        | unit | pure functions                                   |
| `tests/unit/components/` | unit | a component's render and interaction             |
| `tests/unit/routes/`     | unit | a route component with stubbed loader and action |

- **Route components render through `createRoutesStub`** with `loader` and `action` stubs. To show an action's result
  without submitting (a file input, say), pass `hydrationData={{ actionData: … }}`.
- **Do not test** React Router itself, or primitives a registry provides.

## Express

### Architecture

```
request ─► request log ─► cors ─► express.json() ─► route ─► controller
errors:  next(err) ─► notFoundHandler ─► errorHandler ─► { status: 'error', message }
```

- **`server.ts` is the composition root**: it builds the context, starts the listener and shuts down cleanly.
- **`app.ts` is a pure factory**: the context goes on `app.locals.context` once, handlers mount directly on the app
  (no routers), and nothing in it reads the environment.

### Building blocks

| Block      | Lives in                                       | Is                                              | Must not                                                   |
| ---------- | ---------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------- |
| controller | `controllers/<resource>.controller.ts`         | one exported `async (req, res, next)` per route | reach a dependency except through `req.app.locals.context` |
| middleware | `middlewares/<name>.middleware.ts`             | `errorHandler` (terminal) and `notFoundHandler` | call a DAO                                                 |
| context    | `models/app-context.model.ts` + `express.d.ts` | `AppContext` and its typing on `Express.Locals` | —                                                          |
| helper     | `helpers/<name>.helper.ts`                     | transport-agnostic functions                    | take an Express `Request`                                  |
| model      | `models/<name>.model.ts`                       | types and error classes                         | contain logic                                              |

### Controllers and errors

- **Every handler has one shape**: `async (req, res, next): Promise<void>` with `try { … } catch (err) { next(err) }`.
- **Every input is validated inline with `safeParse`**; a failure throws `createError(400, …, { expose: true, cause })`.
  There are no shared validation helpers, so each handler shows every error it can produce.
- **Errors leave a handler only through `next(err)`**; `errorHandler` writes `{ status: 'error', message }`, the message
  only when the error is exposed.
- **Naming**: handlers are verb + resource (`listEntities`, `getEntity`), never `entityController`; middlewares end in
  `Handler`. Folders are plural, files keep the singular suffix (`controllers/entity.controller.ts`).

### Testing the API

- **Unit tests call handlers and middlewares as functions**, with a mock request (a stub context on
  `req.app.locals.context`), a spy response and a spy next from the test utilities. They assert the response or the
  error passed to `next`, and what the DAO received; every 400 also asserts the DAO was never called. No app, no
  server.
- **API tests serve the real app on an ephemeral port**, on the real DAO and a real database, and drive it over
  `fetch`: every route's happy path, the errors only the real stack produces, and what `app.ts` adds
  (malformed JSON → 400, over 100 kB → 413, an unmatched path → 404 in the standard shape).

## Postgres

- **One pool per process**, built at module scope, with an `error` listener, closed on shutdown.
- **`DATABASE_URL` is required**, with no fallback.
- **Ids are `uuid` with a database default; times are `timestamp with time zone`.**
- **Independent queries run concurrently; atomic writes are one transaction.**

## Postgres + Docker Compose

- **Postgres runs as the Compose `db` service**, `postgres:17-alpine`, healthchecked; app services wait for it to be
  healthy.
- **Its data is bind-mounted under `db/data/`** (reset it with `rm -rf` on that folder); `db/scripts/init.sql` creates
  the `app` database on first start.
- **Inside Compose, apps reach Postgres at host `db`**; on the host, at `localhost:${DB_PORT}` (5432 by default).

## Tailwind

- **Tailwind utilities only**: no per-component `.css` or `.scss` files; the global stylesheet is the only one.
- **The theme's tokens are CSS variables in the global stylesheet**; utilities read them, components never set raw
  colours.

## React Router + Tailwind

- **Tailwind is wired through `@tailwindcss/vite`**, `tailwindcss()` before `reactRouter()`; `app/app.css` is the one
  global stylesheet, imported by `app/root.tsx`.
- **Browser tests import `app/app.css`** through the unit project's setup file.

## shadcn

- **Primitives from a registry come through `pnpm dlx shadcn@4 add`**, never copied by hand, `npx` or a local binary.
- **The root `tsconfig.json` keeps the `paths` the CLI reads.**
- **After every `add`, the files are under `components/ui/`**; a stray `~` or `@` folder is a bug.
- **Whether an added primitive may be edited is the registry's integration's call.**

## React Router + shadcn/ui

- **Primitives come through the shadcn CLI** (`pnpm dlx shadcn@4 add …`) into `app/components/ui/`. They are the
  project's code once added: edit them in place, and do not re-add one that has been edited.
- **Colours are shadcn's theme tokens** from `app/app.css`, never raw palette classes, so dark mode follows.

## Pino

- **One logger in `src/logger.ts`**, writing JSON to stdout; nothing else creates one.
- **The level comes from `LOG_LEVEL`**: `debug` by default, `info` in production, `silent` in tests.
- **Errors are logged as `{ err }`** with a short message.
- **Pretty output is a pipe in the `dev` script only**, never an import or a transport.

## Express + Pino

- **Every request is logged by `pino-http`**, the first middleware, on the one logger.
- **Errors are logged once, by `errorHandler`, through `req.log`**: 5xx at `error`, 4xx at `warn`.

## Drizzle

### The DAO layer

| Layer        | File                              | Holds                                                                                           |
| ------------ | --------------------------------- | ----------------------------------------------------------------------------------------------- |
| contract     | `models/dao.model.ts`             | `Dao<T, ListInput, CreateInput, UpdateInput>`, `PaginatedResult`, `IdInput`; no zod, no ORM     |
| vocabulary   | `models/list-input.model.ts`      | the scalar filter inputs, `sortDirectionSchema`, the derived types                              |
| builders     | `helpers/list-input.helper.ts`    | `createFilterInputSchema`, `createSortInputSchema`, `createListInputSchema`, page limits        |
| translation  | `helpers/dao.helper.ts`           | `filterToSql`, `sortToSql`, `toPaginatedResult`, `escapeLike` (the engine's integration's code) |
| HTTP parsing | `helpers/query-parser.helper.ts`  | `normalizeQuery`                                                                                |
| resource     | `db/schemas/<resource>.schema.ts` | the table, every input schema and type of one resource, its default sort                        |
| registry     | `db/schema.ts`                    | `export const schema = { entity, … }`                                                           |
| DAO          | `daos/<resource>.dao.ts`          | one class `implements Dao<…>`; queries only                                                     |

- **The contract is `Dao<…>` in `dao.model.ts`**; row-input schemas end in `.strict()`; `sortToSql` is the one place the
  tie-breaker is added.
- **Resource schema files carry no comments and follow one order**: the table; the schemas (`select<Resource>Schema`,
  `<resource>IdInputSchema`, `create…`, `update…`, `<resource>FilterInputSchema`, `<resource>SortInputSchema`,
  `list<Resource>InputSchema`); `<resource>DefaultSort`; then the inferred types in the same order.
- **Naming**: inputs are `<Operation><Resource>Input` with schemas `<operation><Resource>InputSchema`; per-resource list
  pieces are `<resource><Kind>`; builders are `create<Thing>Schema`; the class is `<Resource>Dao`.

### List queries

- **Fields are named after the table's columns**; the compiler rejects a field with no column.
- **Extending**: a filterable column is one line in the resource's filter schema, a sortable one one entry in its sort
  allowlist; a new operator is one line in its scalar schema plus one branch in `dao.helper.ts`.

### Migrations

- **`db:generate --name <name>` writes a migration** from the schema files and `db:migrate` applies it; there is no
  `db:push`.
- **A new table** is a new `db/schemas/<resource>.schema.ts`, registered in `db/schema.ts`.

### Testing data access

- **The translator and builders are unit tests**, with no database: the translator through the SQL the engine's
  dialect renders, the builders against an ad-hoc field config, a resource's schema test covering only its own columns
  and sort fields.
- **Each DAO has a suite against the real database**, in the stack's integration-test folder: one database per suite,
  rows cleared before each test and seeded through a `<resource>-seed` helper; every method's happy path and edge
  cases, and `list` for what only real rows show (pagination, sort with the tie-breaker, filters whose result depends on
  the engine, `and` / `or` / `not`, LIKE metacharacters and hostile input treated as data).
- **A new operator** gets a translator case and a builder rejection case; a DAO case only when its result depends on
  the engine.

## Express + Drizzle

- **The composition root builds the DAOs once**: `server.ts` creates the database client and one `<Resource>Dao` per
  table, puts them on `AppContext`, and closes the client on shutdown. Adding a resource adds its DAO there and to
  `AppContext`.
- **Controllers reach data only through the context's DAOs**; they import no table or DAO class, and only the health
  probe imports from the ORM, for its `SELECT 1`.
- **A DAO's `NotFoundError` becomes a 404** in the handler, as does a `null` from `get`.
- **The list query on the wire** (the REST API concept's format) is decoded by the controller in plain sight:
  `normalizeQuery`, reject unknown params, `JSON.parse` the filter, build `sort` with `ASC` when only the field is given,
  numbers for the page; then `list<Resource>InputSchema` validates the structured input.
- **Request bodies are validated against the resource's `drizzle-zod` schemas** with `safeParse`; an update merges the
  path id into the body before validating.

## Drizzle + Postgres

- **The Drizzle client wraps the one pool**; it is typed `DbClient` and built by the composition root.
- **drizzle-kit runs under `node --env-file`** with the `postgresql` dialect.
- **Each DAO suite gets its own Testcontainers Postgres**, migrated by the Drizzle migrator; the end-to-end suite its
  own database in the Compose service.
- **Three renders the translator's tests meet**: `PgDialect.sqlToQuery` returns `{ sql, params, typings }`, each nested
  `and` / `or` is parenthesised on its own, and an empty `not` renders as `false`.

## ESLint

- **`pnpm lint` reports code problems**; formatting is not its job.
- **Always braces** (`curly`), even around a one-line body.
- **Size guardrails warn** (complexity 10, depth 4, 75 lines per function, 20 statements, 4 parameters, 400 lines per
  file, 3 nested callbacks): split rather than raise the limit.
- **An override is per folder or file pattern, with a comment saying why**, never a blanket `eslint-disable` at the top
  of a file. A single-line disable names the rule and carries its reason.
- **Generated and vendored code is ignored**, never patched with overrides.
- **A deprecated import is forbidden with `no-restricted-imports`**, its `message` naming the replacement.

## TypeScript + ESLint

- **Lint runs with type information.** A new file must belong to a TypeScript project, or ESLint reports it.
- **TypeScript moves only when typescript-eslint's peer range accepts the new version.**
- **No non-null assertions, type-only imports marked `type`, unused names prefixed `_`**: the shared typed rules enforce
  them.

## React Router + ESLint

- **Loaders and actions may throw `Response`s**: `only-throw-error` is off for `app/routes/` only.
- **ESLint stays on major 9** until the React plugins accept 10.
- **The top-level `@conform-to/zod` and `@vitest/browser/context` are lint errors**, each naming its replacement.

## Prettier

- **Prettier formats everything**: run `pnpm format` before committing; `pnpm format:check` fails on anything it would
  change. Single quotes, 140 columns, no trailing commas.
- **Never format by hand** or reformat a file you are not changing.
- **Generated and vendored files are ignored**, never reformatted.

## ESLint + Prettier

- **Formatting problems never reach `pnpm lint`**: `eslint-config-prettier` sits between the presets and the shared
  rules.

## React Router + Prettier

- **Imports and classes are ordered by `pnpm format`**, never by hand.

## Vitest

### Writing a test

- **One top-level `describe` per file, named for the module under test** (`describe('entity.controller')`,
  `describe('cn')`); nested `describe`s group functions or behaviours, and hooks sit inside the top-level one.
- **`it` takes the behaviour sentence**: `it('forwards a 400 for an unknown param without reaching the DAO')`.
- **`// Arrange`, `// Act`, `// Assert` comments** once a phase has more than one line.
- **Import from `vitest`** (`describe`, `it`, `expect`, `vi`); no globals.
- **`vi.fn()` only where a call or its arguments matter**; cases that differ only in data are one `it.each`.

## React Router + Vitest

- **Unit tests run in Chromium** through Vitest browser mode, in `tests/unit/` mirroring `app/`.
- **Query with `page` from `vitest/browser`** (`getByRole`, `getByLabelText` with `exact: true` where one label is a
  prefix of another, `getByText`); locators are strict, so pick one with `.first()` only on purpose.
- **Assert with `await expect.element(…)`**, which retries until the DOM settles; every test is `async`.

## Vite

- **One `vite.config.ts` for the app**; tools with their own config never load it as it is.
- **Aliases live in the `tsconfig` `paths`** and reach Vite through `resolve.tsconfigPaths`.
- **Plugin order is deliberate**: the runtime's first, the framework's last.

## React Router + Vite

- **`reactRouter()` is the last Vite plugin**; the `~/` alias reaches Vite through `resolve.tsconfigPaths`.
- **`app/env.d.ts` declares the virtual server build**, so a fresh clone type-checks before its first build.
