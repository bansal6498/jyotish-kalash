import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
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
import {
  formatRupees,
  useConsultationTypes,
  useDeleteConsultationType,
  useSaveConsultationType,
  type ConsultationType,
} from '@/features/consultations/api';
import { currentLocale } from '@/i18n';
import { applyFieldErrors, errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';

const schema = z.object({
  nameEn: z.string().trim().min(2, 'validation.nameLength').max(100, 'validation.nameLength'),
  nameHi: z.string().trim().min(2, 'validation.nameLength').max(100, 'validation.nameLength'),
  durationMinutes: z.coerce
    .number<string | number>()
    .int('consultations.types.durationRule')
    .min(10, 'consultations.types.durationRule')
    .max(240, 'consultations.types.durationRule')
    .refine((v) => v % 5 === 0, 'consultations.types.durationRule'),
  mode: z.enum(['audio', 'video']),
  priceRupees: z.coerce
    .number<string | number>()
    .min(1, 'consultations.types.priceRule')
    .max(100000, 'consultations.types.priceRule')
    .refine((v) => Number.isInteger(v * 100), 'consultations.types.priceRule'),
  isActive: z.boolean(),
  sortOrder: z.coerce.number<string | number>().int().min(0).max(1000),
});
type Values = z.input<typeof schema>;
type Parsed = z.output<typeof schema>;

export function TypesEditor() {
  const { t, i18n } = useTranslation();
  const types = useConsultationTypes();
  const remove = useDeleteConsultationType();
  const [editing, setEditing] = useState<ConsultationType | 'new' | null>(null);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>{t('consultations.types.title')}</CardTitle>
          <CardDescription>{t('consultations.types.description')}</CardDescription>
        </div>
        <Button
          onClick={() => {
            setEditing('new');
          }}
        >
          <Plus /> {t('consultations.types.add')}
        </Button>
      </CardHeader>
      <CardContent>
        {types.isPending ? (
          <LoadingBlock rows={3} />
        ) : types.isError ? (
          <ErrorState error={types.error} onRetry={() => void types.refetch()} />
        ) : types.data.length === 0 ? (
          <EmptyState>{t('consultations.types.empty')}</EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('consultations.types.name')}</TableHead>
                <TableHead>{t('consultations.types.duration')}</TableHead>
                <TableHead>{t('consultations.types.mode')}</TableHead>
                <TableHead>{t('consultations.types.price')}</TableHead>
                <TableHead>{t('consultations.types.shown')}</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {types.data.map((type) => (
                <TableRow key={type.id}>
                  <TableCell className="font-medium">
                    {i18n.language === 'hi' ? type.nameHi : type.nameEn}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {t('consultations.minutes', { count: type.durationMinutes })}
                  </TableCell>
                  <TableCell>{t(`consultations.mode.${type.mode}`)}</TableCell>
                  <TableCell className="tabular-nums">
                    {formatRupees(type.pricePaise, currentLocale())}
                  </TableCell>
                  <TableCell>
                    <Badge variant={type.isActive ? 'secondary' : 'outline'}>
                      {type.isActive
                        ? t('consultations.types.active')
                        : t('consultations.types.hidden')}
                    </Badge>
                  </TableCell>
                  <TableCell className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('consultations.types.edit')}
                      onClick={() => {
                        setEditing(type);
                      }}
                    >
                      <Pencil />
                    </Button>
                    <ConfirmDialog
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('consultations.types.remove')}
                        >
                          <Trash2 />
                        </Button>
                      }
                      title={t('consultations.types.removeTitle')}
                      description={t('consultations.types.removeText')}
                      confirmLabel={t('consultations.types.remove')}
                      destructive
                      onConfirm={() => {
                        remove.mutate(type.id, {
                          onSuccess: () => toast.success(t('consultations.types.removed')),
                          onError: (error) => toast.error(errorMessage(t, error)),
                        });
                      }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      {editing !== null && (
        <TypeDialog
          type={editing === 'new' ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

function TypeDialog({ type, onClose }: { type: ConsultationType | null; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveConsultationType();
  const form = useForm<Values, unknown, Parsed>({
    resolver: zodResolver(schema),
    defaultValues: type
      ? {
          nameEn: type.nameEn,
          nameHi: type.nameHi,
          durationMinutes: type.durationMinutes,
          mode: type.mode,
          priceRupees: type.pricePaise / 100,
          isActive: type.isActive,
          sortOrder: type.sortOrder,
        }
      : {
          nameEn: '',
          nameHi: '',
          durationMinutes: 30,
          mode: 'video',
          priceRupees: 2100,
          isActive: true,
          sortOrder: 0,
        },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(({ priceRupees, ...values }) => {
    save.mutate(
      {
        ...values,
        id: type?.id,
        nameEn: values.nameEn.trim(),
        nameHi: values.nameHi.trim(),
        pricePaise: Math.round(priceRupees * 100),
      },
      {
        onSuccess: () => {
          toast.success(t('consultations.types.saved'));
          onClose();
        },
        onError: (error) => {
          applyFieldErrors(error, form.setError, ['nameEn', 'nameHi', 'durationMinutes', 'mode']);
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
            {type ? t('consultations.types.edit') : t('consultations.types.add')}
          </DialogTitle>
          <DialogDescription>{t('consultations.types.dialogText')}</DialogDescription>
        </DialogHeader>
        <form
          id="type-form"
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => void onSubmit(e)}
        >
          <Field
            id="type-name-en"
            label={t('consultations.types.nameEn')}
            error={fieldError(t, errors.nameEn)}
          >
            <Input id="type-name-en" {...form.register('nameEn')} aria-invalid={!!errors.nameEn} />
          </Field>
          <Field
            id="type-name-hi"
            label={t('consultations.types.nameHi')}
            error={fieldError(t, errors.nameHi)}
          >
            <Input
              id="type-name-hi"
              lang="hi"
              {...form.register('nameHi')}
              aria-invalid={!!errors.nameHi}
            />
          </Field>
          <Field
            id="type-duration"
            label={t('consultations.types.durationMinutes')}
            error={fieldError(t, errors.durationMinutes)}
          >
            <Input
              id="type-duration"
              type="number"
              step={5}
              min={10}
              max={240}
              {...form.register('durationMinutes')}
              aria-invalid={!!errors.durationMinutes}
            />
          </Field>
          <Field id="type-mode" label={t('consultations.types.mode')}>
            <Controller
              control={form.control}
              name="mode"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="type-mode" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="audio">{t('consultations.mode.audio')}</SelectItem>
                    <SelectItem value="video">{t('consultations.mode.video')}</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field
            id="type-price"
            label={t('consultations.types.priceRupees')}
            error={fieldError(t, errors.priceRupees)}
          >
            <Input
              id="type-price"
              type="number"
              step="0.01"
              min={1}
              {...form.register('priceRupees')}
              aria-invalid={!!errors.priceRupees}
            />
          </Field>
          <Field
            id="type-order"
            label={t('consultations.types.sortOrder')}
            hint={t('consultations.types.sortHint')}
          >
            <Input
              id="type-order"
              type="number"
              min={0}
              max={1000}
              {...form.register('sortOrder')}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Controller
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              )}
            />
            {t('consultations.types.showInApp')}
          </label>
          {type && (
            <p className="text-xs text-muted-foreground sm:col-span-2">
              {t('consultations.types.priceNote')}
            </p>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="type-form" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" />}
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
