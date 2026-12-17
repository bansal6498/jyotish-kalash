import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, PackagePlus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field } from '@/components/common/Field';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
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
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { uploadImage } from '@/features/astrologer/api';
import {
  toPaise,
  useSetStock,
  useCategories,
  useProduct,
  useSaveProduct,
  type ShopProduct,
} from '@/features/shop/api';
import { applyFieldErrors, errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';

const MAX_IMAGES = 10;

const rupees = z
  .string()
  .trim()
  .refine(
    (v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) >= 1 && Number(v) <= 10_00_000,
    'validation.rupees',
  );
const longText = z.string().max(4000, 'validation.messageLength');

const schema = z
  .object({
    categoryId: z.string().min(1, 'validation.required'),
    nameEn: z.string().trim().min(2, 'validation.nameLength').max(200, 'validation.nameLength200'),
    nameHi: z.string().trim().min(2, 'validation.nameLength').max(200, 'validation.nameLength200'),
    descriptionEn: longText,
    descriptionHi: longText,
    benefitsEn: longText,
    benefitsHi: longText,
    sku: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/, 'shop.products.skuRule')
      .max(40, 'shop.products.skuRule'),
    priceRupees: rupees,
    mrpRupees: rupees,
    gstRatePercent: z
      .string()
      .trim()
      .refine((v) => /^\d{1,2}(\.\d{1,2})?$/.test(v) && Number(v) <= 28, 'shop.products.gstRule'),
    hsnCode: z.union([
      z.literal(''),
      z
        .string()
        .trim()
        .regex(/^\d{4,8}$/, 'shop.products.hsnRule'),
    ]),
    weightGrams: z
      .string()
      .trim()
      .regex(/^\d{1,6}$/, 'shop.products.weightRule'),
    isCertified: z.boolean(),
    certificateInfo: z.string().max(1000, 'validation.messageLength'),
    isFeatured: z.boolean(),
    isActive: z.boolean(),
    initialStock: z
      .string()
      .trim()
      .regex(/^\d{1,6}$/, 'shop.products.stockRule'),
  })
  .refine((v) => toPaise(v.mrpRupees) >= toPaise(v.priceRupees), {
    path: ['mrpRupees'],
    error: 'shop.products.mrpRule',
  });
type Values = z.infer<typeof schema>;

function toValues(p: ShopProduct | undefined, categoryId: string): Values {
  return {
    categoryId: p?.categoryId ?? categoryId,
    nameEn: p?.nameEn ?? '',
    nameHi: p?.nameHi ?? '',
    descriptionEn: p?.descriptionEn ?? '',
    descriptionHi: p?.descriptionHi ?? '',
    benefitsEn: p?.benefitsEn ?? '',
    benefitsHi: p?.benefitsHi ?? '',
    sku: p?.sku ?? '',
    priceRupees: p ? String(p.pricePaise / 100) : '',
    mrpRupees: p ? String(p.mrpPaise / 100) : '',
    gstRatePercent: p ? String(p.gstRatePercent) : '',
    hsnCode: p?.hsnCode ?? '',
    weightGrams: p ? String(p.weightGrams) : '0',
    isCertified: p?.isCertified ?? false,
    certificateInfo: p?.certificateInfo ?? '',
    isFeatured: p?.isFeatured ?? false,
    isActive: p?.isActive ?? true,
    initialStock: '0',
  };
}

/** Product editor in a side drawer: both languages, price and GST, images (upload, order, remove) and stock. */
export function ProductEditor({
  id,
  defaultCategoryId,
  onClose,
  onCreated,
}: {
  /** Product id, 'new', or null when closed. */
  id: string | null;
  defaultCategoryId: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { t } = useTranslation();
  const isNew = id === 'new';
  const product = useProduct(id);

  return (
    <Sheet
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{isNew ? t('shop.products.add') : t('shop.products.edit')}</SheetTitle>
          <SheetDescription>{t('shop.products.editorText')}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {isNew ? (
            <ProductForm key="new" defaultCategoryId={defaultCategoryId} onSaved={onCreated} />
          ) : product.isPending ? (
            <LoadingBlock rows={8} />
          ) : product.isError ? (
            <ErrorState error={product.error} onRetry={() => void product.refetch()} />
          ) : (
            <>
              <StockPanel product={product.data} />
              <Separator className="my-4" />
              <ProductForm
                key={product.data.id}
                product={product.data}
                defaultCategoryId={defaultCategoryId}
                onSaved={() => undefined}
              />
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ProductForm({
  product,
  defaultCategoryId,
  onSaved,
}: {
  product?: ShopProduct;
  defaultCategoryId: string;
  onSaved: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const categories = useCategories();
  const save = useSaveProduct();
  const [images, setImages] = useState<string[]>(product?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: toValues(product, defaultCategoryId),
  });
  const { errors } = form.formState;
  const certified = useWatch({ control: form.control, name: 'isCertified' });

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    setUploading(true);
    try {
      for (const file of Array.from(files).slice(0, MAX_IMAGES - images.length)) {
        const result = await uploadImage(file);
        setImages((current) => [...current, result.url]);
      }
    } catch (error) {
      toast.error(errorMessage(t, error));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const moveImage = (index: number, by: -1 | 1) => {
    setImages((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(index + by, 0, moved);
      return next;
    });
  };

  const onSubmit = form.handleSubmit((v) => {
    const text = (value: string) => value.trim() || null;
    save.mutate(
      {
        id: product?.id ?? null,
        request: {
          categoryId: v.categoryId,
          nameEn: v.nameEn.trim(),
          nameHi: v.nameHi.trim(),
          descriptionEn: text(v.descriptionEn),
          descriptionHi: text(v.descriptionHi),
          benefitsEn: text(v.benefitsEn),
          benefitsHi: text(v.benefitsHi),
          sku: v.sku.trim().toUpperCase(),
          pricePaise: toPaise(v.priceRupees),
          mrpPaise: toPaise(v.mrpRupees),
          gstRatePercent: Number(v.gstRatePercent),
          hsnCode: text(v.hsnCode),
          weightGrams: Number(v.weightGrams),
          isCertified: v.isCertified,
          certificateInfo: v.isCertified ? text(v.certificateInfo) : null,
          isFeatured: v.isFeatured,
          isActive: v.isActive,
          images,
          initialStock: Number(v.initialStock),
        },
      },
      {
        onSuccess: (saved) => {
          toast.success(t('shop.saved'));
          onSaved(saved.id);
        },
        onError: (error) => {
          applyFieldErrors(error, form.setError, ['nameEn', 'nameHi', 'sku', 'categoryId']);
          toast.error(errorMessage(t, error));
        },
      },
    );
  });

  const input = (name: keyof Values, label: string, props: React.ComponentProps<'input'> = {}) => (
    <Field id={`product-${name}`} label={label} error={fieldError(t, errors[name])}>
      <Input
        id={`product-${name}`}
        aria-invalid={!!errors[name]}
        {...props}
        {...form.register(name)}
      />
    </Field>
  );

  const area = (name: keyof Values, label: string, lang?: string) => (
    <Field id={`product-${name}`} label={label} error={fieldError(t, errors[name])}>
      <Textarea id={`product-${name}`} lang={lang} rows={4} {...form.register(name)} />
    </Field>
  );

  const toggle = (name: 'isCertified' | 'isFeatured' | 'isActive', label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <Controller
        control={form.control}
        name={name}
        render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
      />
      {label}
    </label>
  );

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          id="product-category"
          label={t('shop.products.category')}
          error={fieldError(t, errors.categoryId)}
        >
          <Controller
            control={form.control}
            name="categoryId"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="product-category" className="w-full">
                  <SelectValue placeholder={t('shop.products.chooseCategory')} />
                </SelectTrigger>
                <SelectContent>
                  {categories.data?.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {i18n.language === 'hi' ? c.nameHi : c.nameEn}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        {input('sku', t('shop.products.sku'))}
        {input('nameEn', t('shop.nameEn'))}
        {input('nameHi', t('shop.nameHi'), { lang: 'hi' })}
        {area('descriptionEn', t('shop.products.descriptionEn'))}
        {area('descriptionHi', t('shop.products.descriptionHi'), 'hi')}
        {area('benefitsEn', t('shop.products.benefitsEn'))}
        {area('benefitsHi', t('shop.products.benefitsHi'), 'hi')}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {input('priceRupees', t('shop.products.priceRupees'), { inputMode: 'decimal' })}
        {input('mrpRupees', t('shop.products.mrpRupees'), { inputMode: 'decimal' })}
        {input('gstRatePercent', t('shop.products.gstRatePercent'), { inputMode: 'decimal' })}
        {input('hsnCode', t('shop.products.hsnCode'), { inputMode: 'numeric' })}
        {input('weightGrams', t('shop.products.weightGrams'), { inputMode: 'numeric' })}
        {!product &&
          input('initialStock', t('shop.products.initialStock'), { inputMode: 'numeric' })}
      </div>
      <p className="text-xs text-muted-foreground">{t('shop.products.gstNote')}</p>

      <div className="flex flex-col gap-3">
        {toggle('isCertified', t('shop.products.isCertified'))}
        {certified && area('certificateInfo', t('shop.products.certificateInfo'))}
        {toggle('isFeatured', t('shop.products.isFeatured'))}
        {toggle('isActive', t('shop.showInApp'))}
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-sm font-medium">{t('shop.products.images')}</div>
        <div className="flex flex-wrap gap-3">
          {images.map((url, index) => (
            <div key={url} className="flex flex-col items-center gap-1">
              <img src={url} alt="" className="size-24 rounded-md border object-cover" />
              <div className="flex gap-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('shop.moveUp')}
                  disabled={index === 0}
                  onClick={() => {
                    moveImage(index, -1);
                  }}
                >
                  <ArrowLeft />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('shop.products.removeImage')}
                  onClick={() => {
                    setImages((current) => current.filter((u) => u !== url));
                  }}
                >
                  <X />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('shop.moveDown')}
                  disabled={index === images.length - 1}
                  onClick={() => {
                    moveImage(index, 1);
                  }}
                >
                  <ArrowRight />
                </Button>
              </div>
            </div>
          ))}
          {images.length < MAX_IMAGES && (
            <Button
              type="button"
              variant="outline"
              className="size-24 flex-col"
              disabled={uploading}
              onClick={() => fileInput.current?.click()}
            >
              {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
              <span className="text-xs">{t('shop.products.addImage')}</span>
            </Button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            onChange={(e) => void onFiles(e.target.files)}
          />
        </div>
        <p className="text-xs text-muted-foreground">{t('shop.products.imagesHint')}</p>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending || uploading}>
          {save.isPending && <Loader2 className="animate-spin" />}
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}

const stockSchema = z.object({
  quantity: z
    .string()
    .trim()
    .regex(/^\d{1,6}$/, 'shop.stock.quantityRule'),
  reason: z.string().trim().max(200, 'validation.nameLength200'),
});
type StockValues = z.infer<typeof stockSchema>;

function StockPanel({ product }: { product: ShopProduct }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const setStock = useSetStock(product.id);
  const form = useForm<StockValues>({
    resolver: zodResolver(stockSchema),
    defaultValues: { quantity: String(product.stock), reason: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((v) => {
    setStock.mutate(
      { quantity: Number(v.quantity), reason: v.reason.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(t('shop.stock.saved'));
          setOpen(false);
        },
        onError: (error) => toast.error(errorMessage(t, error)),
      },
    );
  });

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
      <div>
        <div className="text-sm text-muted-foreground">{t('shop.stock.onHand')}</div>
        <div className="text-2xl font-semibold tabular-nums">{product.stock}</div>
        {product.isLowStock && (
          <div className="text-xs text-amber-700">{t('shop.products.lowStock')}</div>
        )}
      </div>
      <Button
        variant="outline"
        onClick={() => {
          form.reset({ quantity: String(product.stock), reason: '' });
          setOpen(true);
        }}
      >
        <PackagePlus /> {t('shop.stock.adjust')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('shop.stock.adjust')}</DialogTitle>
            <DialogDescription>{t('shop.stock.dialogText')}</DialogDescription>
          </DialogHeader>
          <form id="stock-form" className="grid gap-3" onSubmit={(e) => void onSubmit(e)}>
            <Field
              id="stock-quantity"
              label={t('shop.stock.quantity')}
              hint={t('shop.stock.quantityHint')}
              error={fieldError(t, errors.quantity)}
            >
              <Input
                id="stock-quantity"
                inputMode="numeric"
                {...form.register('quantity')}
                aria-invalid={!!errors.quantity}
              />
            </Field>
            <Field
              id="stock-reason"
              label={t('shop.stock.reason')}
              error={fieldError(t, errors.reason)}
            >
              <Input
                id="stock-reason"
                {...form.register('reason')}
                aria-invalid={!!errors.reason}
              />
            </Field>
          </form>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setOpen(false);
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="stock-form" disabled={setStock.isPending}>
              {setStock.isPending && <Loader2 className="animate-spin" />}
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
