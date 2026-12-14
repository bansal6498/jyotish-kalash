import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field } from '@/components/common/Field';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useCategories,
  useReorderCategories,
  useSaveCategory,
  type ShopCategory,
} from '@/features/shop/api';
import { applyFieldErrors, errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';

const schema = z.object({
  nameEn: z.string().trim().min(2, 'validation.nameLength').max(100, 'validation.nameLength'),
  nameHi: z.string().trim().min(2, 'validation.nameLength').max(100, 'validation.nameLength'),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'shop.categories.slugRule')
    .max(60, 'shop.categories.slugRule'),
  isActive: z.boolean(),
});
type Values = z.infer<typeof schema>;

/** Categories with names in both languages, shown/hidden, in display order. */
export function CategoriesEditor() {
  const { t, i18n } = useTranslation();
  const categories = useCategories();
  const reorder = useReorderCategories();
  const [editing, setEditing] = useState<ShopCategory | 'new' | null>(null);

  const move = (index: number, by: -1 | 1) => {
    if (!categories.data) return;
    const ids = categories.data.map((c) => c.id);
    const target = index + by;
    const [moved] = ids.splice(index, 1);
    if (!moved || target < 0 || target > ids.length) return;
    ids.splice(target, 0, moved);
    reorder.mutate(ids, { onError: (error) => toast.error(errorMessage(t, error)) });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>{t('shop.categories.title')}</CardTitle>
          <CardDescription>{t('shop.categories.description')}</CardDescription>
        </div>
        <Button
          onClick={() => {
            setEditing('new');
          }}
        >
          <Plus /> {t('shop.categories.add')}
        </Button>
      </CardHeader>
      <CardContent>
        {categories.isPending ? (
          <LoadingBlock rows={4} />
        ) : categories.isError ? (
          <ErrorState error={categories.error} onRetry={() => void categories.refetch()} />
        ) : categories.data.length === 0 ? (
          <EmptyState>{t('shop.categories.empty')}</EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('shop.categories.name')}</TableHead>
                <TableHead className="hidden md:table-cell">{t('shop.categories.slug')}</TableHead>
                <TableHead>{t('shop.categories.products')}</TableHead>
                <TableHead>{t('shop.categories.shown')}</TableHead>
                <TableHead className="w-32" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.data.map((category, index) => (
                <TableRow key={category.id}>
                  <TableCell className="font-medium">
                    {i18n.language === 'hi' ? category.nameHi : category.nameEn}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs md:table-cell">
                    {category.slug}
                  </TableCell>
                  <TableCell className="tabular-nums">{category.productCount}</TableCell>
                  <TableCell>
                    <Badge variant={category.isActive ? 'secondary' : 'outline'}>
                      {category.isActive ? t('shop.active') : t('shop.hidden')}
                    </Badge>
                  </TableCell>
                  <TableCell className="flex justify-end gap-1">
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
                      disabled={index === categories.data.length - 1 || reorder.isPending}
                      onClick={() => {
                        move(index, 1);
                      }}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('shop.categories.edit')}
                      onClick={() => {
                        setEditing(category);
                      }}
                    >
                      <Pencil />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      {editing !== null && (
        <CategoryDialog
          category={editing === 'new' ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

function CategoryDialog({
  category,
  onClose,
}: {
  category: ShopCategory | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveCategory();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      nameEn: category?.nameEn ?? '',
      nameHi: category?.nameHi ?? '',
      slug: category?.slug ?? '',
      isActive: category?.isActive ?? true,
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    save.mutate(
      {
        id: category?.id ?? null,
        request: { ...values, imageUrl: category?.imageUrl ?? null },
      },
      {
        onSuccess: () => {
          toast.success(t('shop.saved'));
          onClose();
        },
        onError: (error) => {
          applyFieldErrors(error, form.setError, ['nameEn', 'nameHi', 'slug']);
          toast.error(errorMessage(t, error));
        },
      },
    );
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {category ? t('shop.categories.edit') : t('shop.categories.add')}
          </DialogTitle>
          <DialogDescription>{t('shop.categories.dialogText')}</DialogDescription>
        </DialogHeader>
        <form
          id="category-form"
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => void onSubmit(e)}
        >
          <Field
            id="category-name-en"
            label={t('shop.nameEn')}
            error={fieldError(t, errors.nameEn)}
          >
            <Input
              id="category-name-en"
              {...form.register('nameEn')}
              aria-invalid={!!errors.nameEn}
            />
          </Field>
          <Field
            id="category-name-hi"
            label={t('shop.nameHi')}
            error={fieldError(t, errors.nameHi)}
          >
            <Input
              id="category-name-hi"
              lang="hi"
              {...form.register('nameHi')}
              aria-invalid={!!errors.nameHi}
            />
          </Field>
          <Field
            id="category-slug"
            label={t('shop.categories.slug')}
            hint={t('shop.categories.slugHint')}
            error={fieldError(t, errors.slug)}
          >
            <Input id="category-slug" {...form.register('slug')} aria-invalid={!!errors.slug} />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <Controller
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              )}
            />
            {t('shop.showInApp')}
          </label>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="category-form" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" />}
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
