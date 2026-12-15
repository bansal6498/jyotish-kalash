import { AlertTriangle, ArrowDown, ArrowUp, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatRupees } from '@/features/consultations/api';
import { ProductEditor } from '@/features/shop/ProductEditor';
import {
  SHOP_PAGE_SIZE,
  useCategories,
  useProducts,
  useReorderProducts,
} from '@/features/shop/api';
import { currentLocale } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

const ALL = 'all';

/** Products with stock warnings; filter by category to change their order. */
export function ProductsTable() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebouncedValue(search.trim());
  const categoryId = params.get('category') ?? '';
  const lowStock = params.get('low') === '1';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const selected = params.get('product');
  const locale = currentLocale();

  const categories = useCategories();
  const products = useProducts({ categoryId, search: debounced, lowStock, page });
  const reorder = useReorderProducts();
  const canReorder = categoryId !== '' && debounced === '' && !lowStock && page === 1;

  const update = (changes: Record<string, string | null>, resetPage = true) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (resetPage) next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  const move = (index: number, by: -1 | 1) => {
    if (!products.data) return;
    const ids = products.data.items.map((p) => p.id);
    const target = index + by;
    const [moved] = ids.splice(index, 1);
    if (!moved || target < 0 || target > ids.length) return;
    ids.splice(target, 0, moved);
    reorder.mutate(ids, { onError: (error) => toast.error(errorMessage(t, error)) });
  };

  const categoryName = (id: string) => {
    const category = categories.data?.find((c) => c.id === id);
    if (!category) return '—';
    return i18n.language === 'hi' ? category.nameHi : category.nameEn;
  };

  return (
    <Card>
      <CardContent>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-xs">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (params.get('page')) update({});
              }}
              placeholder={t('shop.products.searchPlaceholder')}
              aria-label={t('shop.products.searchPlaceholder')}
              className="pl-8"
              maxLength={100}
            />
          </div>
          <Select
            value={categoryId || ALL}
            onValueChange={(value) => {
              update({ category: value === ALL ? null : value });
            }}
          >
            <SelectTrigger className="w-48" aria-label={t('shop.products.category')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('shop.products.allCategories')}</SelectItem>
              {categories.data?.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {i18n.language === 'hi' ? c.nameHi : c.nameEn}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={lowStock}
              onCheckedChange={(checked) => {
                update({ low: checked ? '1' : null });
              }}
            />
            {t('shop.products.lowStockOnly')}
          </label>
          <Button
            className="ml-auto"
            onClick={() => {
              update({ product: 'new' }, false);
            }}
          >
            <Plus /> {t('shop.products.add')}
          </Button>
        </div>
        {!canReorder && (
          <p className="mb-2 text-xs text-muted-foreground">{t('shop.products.reorderHint')}</p>
        )}

        {products.isPending ? (
          <LoadingBlock rows={6} />
        ) : products.isError ? (
          <ErrorState error={products.error} onRetry={() => void products.refetch()} />
        ) : products.data.items.length === 0 ? (
          <EmptyState>{t('shop.products.empty')}</EmptyState>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('shop.products.name')}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {t('shop.products.category')}
                  </TableHead>
                  <TableHead className="text-right">{t('shop.products.price')}</TableHead>
                  <TableHead className="text-right">{t('shop.products.stock')}</TableHead>
                  <TableHead>{t('shop.categories.shown')}</TableHead>
                  {canReorder && <TableHead className="w-24" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.data.items.map((p, index) => (
                  <TableRow
                    key={p.id}
                    className="cursor-pointer"
                    tabIndex={0}
                    onClick={() => {
                      update({ product: p.id }, false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') update({ product: p.id }, false);
                    }}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {p.images[0] ? (
                          <img
                            src={p.images[0]}
                            alt=""
                            className="size-10 rounded-md object-cover"
                          />
                        ) : (
                          <div className="size-10 rounded-md bg-muted" />
                        )}
                        <div>
                          <div className="font-medium">
                            {i18n.language === 'hi' ? p.nameHi : p.nameEn}
                          </div>
                          <div className="font-mono text-xs text-muted-foreground">{p.sku}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {categoryName(p.categoryId)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatRupees(p.pricePaise, locale)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        {p.isLowStock && (
                          <AlertTriangle
                            className="size-4 text-amber-600"
                            aria-label={t('shop.products.lowStock')}
                          />
                        )}
                        {p.stock}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={p.isActive ? 'secondary' : 'outline'}>
                        {p.isActive ? t('shop.active') : t('shop.hidden')}
                      </Badge>
                    </TableCell>
                    {canReorder && (
                      <TableCell
                        className="flex justify-end gap-1"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('shop.moveUp')}
                          disabled={index === 0 || reorder.isPending}
                          onClick={() => {
                            move(index, -1);
                          }}
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('shop.moveDown')}
                          disabled={index === products.data.items.length - 1 || reorder.isPending}
                          onClick={() => {
                            move(index, 1);
                          }}
                        >
                          <ArrowDown />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={page}
              pageSize={SHOP_PAGE_SIZE}
              totalCount={products.data.totalCount}
              onPageChange={(next) => {
                update({ page: String(next) }, false);
              }}
            />
          </>
        )}
      </CardContent>
      <ProductEditor
        id={selected}
        defaultCategoryId={categoryId || (categories.data?.[0]?.id ?? '')}
        onClose={() => {
          update({ product: null }, false);
        }}
        onCreated={(id) => {
          update({ product: id }, false);
        }}
      />
    </Card>
  );
}
