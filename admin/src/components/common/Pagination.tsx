import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export function Pagination({
  page,
  pageSize,
  totalCount,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  const pages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="flex items-center justify-between gap-3 pt-4 text-sm text-muted-foreground">
      <span>{t('pagination.total', { count: totalCount })}</span>
      <div className="flex items-center gap-2">
        <span>{t('pagination.page', { page, pages })}</span>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t('pagination.previous')}
          disabled={page <= 1}
          onClick={() => {
            onPageChange(page - 1);
          }}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t('pagination.next')}
          disabled={page >= pages}
          onClick={() => {
            onPageChange(page + 1);
          }}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
