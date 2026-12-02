import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-center">
      <p className="font-heading text-4xl font-semibold text-muted-foreground">404</p>
      <p className="text-sm text-muted-foreground">{t('notFound.description')}</p>
      <Button asChild variant="outline" size="sm">
        <Link to="/">{t('notFound.home')}</Link>
      </Button>
    </div>
  );
}
