import { Link } from 'react-router';

import { buttonVariants } from '~/components/ui/button';

import { appContext } from '~/context';

import type { Route } from './+types/home';

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: loaderData.message }];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { env, api } = context.get(appContext);
  const apiStatus = await api.health().then(
    () => 'up' as const,
    () => 'down' as const
  );
  return { message: `Welcome to ${env.APP_NAME}`, apiStatus };
}

// React Router renders a route module's default export
export default function Home({ loaderData }: Route.ComponentProps) {
  const { message, apiStatus } = loaderData;
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">{message}</h1>
      <p className="text-muted-foreground">A React Router app over an Express API, storing files in Postgres.</p>
      <p className="text-sm">
        API and database: <span className={apiStatus === 'up' ? 'text-foreground' : 'text-destructive'}>{apiStatus}</span>
      </p>
      <Link to="/files" className={buttonVariants({ variant: 'outline' })}>
        Browse files
      </Link>
    </section>
  );
}
