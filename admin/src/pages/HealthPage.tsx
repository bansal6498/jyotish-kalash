import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useHealth } from '@/features/health/health';
import { env } from '@/lib/env';
import { strings } from '@/strings';

const istFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'Asia/Kolkata',
});

export function HealthPage() {
  const { data, error, isPending, isFetching, refetch } = useHealth();

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{strings.appName}</CardTitle>
          <CardDescription>
            {strings.healthTitle} · {strings.healthDescription}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isPending && <p className="text-muted-foreground">{strings.loading}</p>}

          {error && (
            <div className="space-y-2">
              <p className="text-destructive">{strings.error}</p>
              <p className="text-sm text-muted-foreground">{error.message}</p>
            </div>
          )}

          {data && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{strings.status}</dt>
              <dd>
                <Badge>{data.status}</Badge>
              </dd>
              <dt className="text-muted-foreground">{strings.version}</dt>
              <dd className="font-mono">{data.version}</dd>
              <dt className="text-muted-foreground">{strings.serverTime}</dt>
              <dd>{istFormatter.format(new Date(data.time))}</dd>
              <dt className="text-muted-foreground">{strings.environment}</dt>
              <dd>{env.appEnv}</dd>
            </dl>
          )}

          <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
            {strings.retry}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
