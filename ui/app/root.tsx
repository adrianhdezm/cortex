import type { ReactNode } from 'react';
import { Link, Links, Meta, NavLink, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse } from 'react-router';

import { cn } from '~/lib/utils';

import type { Route } from './+types/root';
import './app.css';

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="min-h-screen antialiased">
        <header className="border-b">
          <nav aria-label="Main" className="mx-auto flex max-w-4xl items-center gap-6 px-6 py-3 text-sm">
            <Link to="/" className="font-semibold">
              Cortex
            </Link>
            <NavLink
              to="/files"
              className={({ isActive }) => cn('text-muted-foreground hover:text-foreground', isActive && 'text-foreground')}
            >
              Files
            </NavLink>
          </nav>
        </header>
        <main className="mx-auto max-w-4xl px-6 py-10">{children}</main>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

// React Router renders the root route's default export inside Layout
export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = 'Something went wrong';
  let details = 'An unexpected error occurred.';
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    title = error.status === 404 ? 'Not found' : `Error ${String(error.status)}`;
    details = error.status === 404 ? 'The page you asked for does not exist.' : error.statusText || details;
  } else if (import.meta.env.DEV && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-muted-foreground">{details}</p>
      {stack && (
        <pre className="overflow-x-auto rounded-lg bg-code p-4 text-xs text-code-foreground">
          <code>{stack}</code>
        </pre>
      )}
    </section>
  );
}
