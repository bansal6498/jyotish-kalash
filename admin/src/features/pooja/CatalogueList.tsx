import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatRupees } from '@/features/consultations/api';
import { PoojaEditor } from '@/features/pooja/PoojaEditor';
import { usePoojas } from '@/features/pooja/api';
import { currentLocale } from '@/i18n';

/** The poojas users can book, with their places, prices and payment rules. */
export function CatalogueList() {
  const { t, i18n } = useTranslation();
  const locale = currentLocale();
  const [params, setParams] = useSearchParams();
  const editing = params.get('pooja');
  const poojas = usePoojas();

  const open = (id: string | null) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set('pooja', id);
        else next.delete('pooja');
        return next;
      },
      { replace: true },
    );
  };

  return (
    <Card>
      <CardContent>
        <div className="mb-4 flex items-center gap-3">
          <p className="text-sm text-muted-foreground">{t('pooja.catalogue.hint')}</p>
          <Button
            className="ml-auto"
            onClick={() => {
              open('new');
            }}
          >
            <Plus />
            {t('pooja.catalogue.add')}
          </Button>
        </div>
        {poojas.isPending ? (
          <LoadingBlock rows={4} />
        ) : poojas.isError ? (
          <ErrorState error={poojas.error} onRetry={() => void poojas.refetch()} />
        ) : poojas.data.length === 0 ? (
          <EmptyState>{t('pooja.catalogue.empty')}</EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('pooja.catalogue.name')}</TableHead>
                <TableHead className="text-right">{t('pooja.catalogue.price')}</TableHead>
                <TableHead className="hidden md:table-cell">
                  {t('pooja.catalogue.places')}
                </TableHead>
                <TableHead className="hidden md:table-cell">
                  {t('pooja.catalogue.payment')}
                </TableHead>
                <TableHead className="hidden lg:table-cell text-right">
                  {t('pooja.catalogue.openBookings')}
                </TableHead>
                <TableHead>{t('pooja.catalogue.visibility')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {poojas.data.map((p) => {
                const activePlaces = p.places.filter((pl) => pl.isActive);
                return (
                  <TableRow
                    key={p.id}
                    className="cursor-pointer"
                    tabIndex={0}
                    onClick={() => {
                      open(p.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') open(p.id);
                    }}
                  >
                    <TableCell>
                      <div className="font-medium">
                        {i18n.language === 'hi' ? p.nameHi : p.nameEn}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t('pooja.catalogue.feeShort', { percent: p.cancellationFeePercent })}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatRupees(p.pricePaise, locale)}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {activePlaces
                        .map((pl) => (i18n.language === 'hi' ? pl.nameHi : pl.nameEn))
                        .join(', ')}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {p.advanceEnabled
                        ? t('pooja.catalogue.advanceShort', { percent: p.advancePercent })
                        : t('pooja.catalogue.fullOnly')}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-right tabular-nums">
                      {p.openBookings}
                    </TableCell>
                    <TableCell>
                      <Badge variant={p.isActive ? 'secondary' : 'outline'}>
                        {p.isActive ? t('pooja.catalogue.active') : t('pooja.catalogue.hidden')}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <PoojaEditor
        id={editing}
        pooja={poojas.data?.find((p) => p.id === editing)}
        onClose={() => {
          open(null);
        }}
        onCreated={(id) => {
          open(id);
        }}
      />
    </Card>
  );
}
