import { zodResolver } from '@hookform/resolvers/zod';
import { ImagePlus, Loader2, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field } from '@/components/common/Field';
import { LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { useSavePooja, type Pooja } from '@/features/pooja/api';
import { toPaise } from '@/features/shop/api';
import { applyFieldErrors, errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';

const MAX_PLACES = 30;

const rupees = z
  .string()
  .trim()
  .refine(
    (v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) >= 100 && Number(v) <= 1_00_00_000,
    'pooja.editor.priceRule',
  );
const longText = z.string().max(4000, 'validation.messageLength');
const shortText = z.string().max(60, 'pooja.editor.durationRule');
const name = z.string().trim().min(2, 'validation.nameLength').max(200, 'validation.nameLength200');
const whole = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d{1,5}$/.test(v) && Number(v) >= min && Number(v) <= max, message);

const schema = z
  .object({
    nameEn: name,
    nameHi: name,
    descriptionEn: longText,
    descriptionHi: longText,
    benefitsEn: longText,
    benefitsHi: longText,
    durationEn: shortText,
    durationHi: shortText,
    priceRupees: rupees,
    advanceEnabled: z.boolean(),
    advancePercent: whole(10, 90, 'pooja.editor.advanceRule'),
    cancellationFeePercent: whole(0, 100, 'pooja.editor.feeRule'),
    maxParticipants: whole(1, 20, 'pooja.editor.participantsRule'),
    sortOrder: whole(0, 10_000, 'pooja.editor.sortRule'),
    isActive: z.boolean(),
    places: z
      .array(
        z.object({
          id: z.string().nullable(),
          nameEn: name,
          nameHi: name,
          priceRupees: z.union([z.literal(''), rupees]),
          isActive: z.boolean(),
        }),
      )
      .min(1, 'pooja.editor.placesRule')
      .max(MAX_PLACES, 'pooja.editor.placesRule'),
  })
  .refine((v) => v.places.some((p) => p.isActive), {
    path: ['places'],
    error: 'pooja.editor.activePlaceRule',
  });
type Values = z.infer<typeof schema>;

type PlaceKey = 'nameEn' | 'nameHi' | 'priceRupees' | 'isActive';

/** The form path of one place's field, e.g. places.2.nameEn. */
function placePath<K extends PlaceKey>(index: number, key: K) {
  return ['places', index, key].join('.') as `places.${number}.${K}`;
}

function toValues(p: Pooja | undefined): Values {
  return {
    nameEn: p?.nameEn ?? '',
    nameHi: p?.nameHi ?? '',
    descriptionEn: p?.descriptionEn ?? '',
    descriptionHi: p?.descriptionHi ?? '',
    benefitsEn: p?.benefitsEn ?? '',
    benefitsHi: p?.benefitsHi ?? '',
    durationEn: p?.durationEn ?? '',
    durationHi: p?.durationHi ?? '',
    priceRupees: p ? String(p.pricePaise / 100) : '',
    advanceEnabled: p?.advanceEnabled ?? false,
    advancePercent: String(p?.advancePercent ?? 50),
    cancellationFeePercent: String(p?.cancellationFeePercent ?? 20),
    maxParticipants: String(p?.maxParticipants ?? 5),
    sortOrder: String(p?.sortOrder ?? 0),
    isActive: p?.isActive ?? true,
    places: p?.places.map((pl) => ({
      id: pl.id,
      nameEn: pl.nameEn,
      nameHi: pl.nameHi,
      priceRupees: pl.pricePaise === null ? '' : String(pl.pricePaise / 100),
      isActive: pl.isActive,
    })) ?? [{ id: null, nameEn: '', nameHi: '', priceRupees: '', isActive: true }],
  };
}

/** Pooja editor in a side drawer: both languages, price, places (each with its own price), advance and cancellation rules. */
export function PoojaEditor({
  id,
  pooja,
  onClose,
  onCreated,
}: {
  /** Pooja id, 'new', or null when closed. */
  id: string | null;
  pooja: Pooja | undefined;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { t } = useTranslation();
  const isNew = id === 'new';

  return (
    <Sheet
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{isNew ? t('pooja.catalogue.add') : t('pooja.editor.edit')}</SheetTitle>
          <SheetDescription>{t('pooja.editor.text')}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {isNew ? (
            <PoojaForm key="new" onSaved={onCreated} />
          ) : pooja ? (
            <PoojaForm key={pooja.id} pooja={pooja} onSaved={() => undefined} />
          ) : (
            <LoadingBlock rows={8} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PoojaForm({ pooja, onSaved }: { pooja?: Pooja; onSaved: (id: string) => void }) {
  const { t } = useTranslation();
  const save = useSavePooja();
  const [imageUrl, setImageUrl] = useState<string | null>(pooja?.imageUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(pooja) });
  const { errors } = form.formState;
  const places = useFieldArray({ control: form.control, name: 'places' });
  const advanceEnabled = useWatch({ control: form.control, name: 'advanceEnabled' });
  const placeValues = useWatch({ control: form.control, name: 'places' });

  const onFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      setImageUrl((await uploadImage(file)).url);
    } catch (error) {
      toast.error(errorMessage(t, error));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const onSubmit = form.handleSubmit((v) => {
    const text = (value: string) => value.trim() || null;
    save.mutate(
      {
        id: pooja?.id ?? null,
        request: {
          nameEn: v.nameEn.trim(),
          nameHi: v.nameHi.trim(),
          descriptionEn: text(v.descriptionEn),
          descriptionHi: text(v.descriptionHi),
          benefitsEn: text(v.benefitsEn),
          benefitsHi: text(v.benefitsHi),
          imageUrl,
          durationEn: text(v.durationEn),
          durationHi: text(v.durationHi),
          pricePaise: toPaise(v.priceRupees),
          advanceEnabled: v.advanceEnabled,
          advancePercent: Number(v.advancePercent),
          cancellationFeePercent: Number(v.cancellationFeePercent),
          maxParticipants: Number(v.maxParticipants),
          sortOrder: Number(v.sortOrder),
          isActive: v.isActive,
          places: v.places.map((p) => ({
            id: p.id,
            nameEn: p.nameEn.trim(),
            nameHi: p.nameHi.trim(),
            pricePaise: p.priceRupees === '' ? null : toPaise(p.priceRupees),
            isActive: p.isActive,
          })),
        },
      },
      {
        onSuccess: (saved) => {
          toast.success(t('pooja.saved'));
          onSaved(saved.id);
        },
        onError: (error) => {
          applyFieldErrors(error, form.setError, ['nameEn', 'nameHi']);
          toast.error(errorMessage(t, error));
        },
      },
    );
  });

  const input = (
    field: Exclude<keyof Values, 'places' | 'advanceEnabled' | 'isActive'>,
    label: string,
    props: React.ComponentProps<'input'> = {},
    hint?: string,
  ) => (
    <Field id={`pooja-${field}`} label={label} hint={hint} error={fieldError(t, errors[field])}>
      <Input
        id={`pooja-${field}`}
        aria-invalid={!!errors[field]}
        {...props}
        {...form.register(field)}
      />
    </Field>
  );

  const area = (
    field: 'descriptionEn' | 'descriptionHi' | 'benefitsEn' | 'benefitsHi',
    label: string,
    lang?: string,
  ) => (
    <Field id={`pooja-${field}`} label={label} error={fieldError(t, errors[field])}>
      <Textarea id={`pooja-${field}`} lang={lang} rows={4} {...form.register(field)} />
    </Field>
  );

  const toggle = (field: 'advanceEnabled' | 'isActive', label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <Controller
        control={form.control}
        name={field}
        render={({ field: f }) => <Switch checked={f.value} onCheckedChange={f.onChange} />}
      />
      {label}
    </label>
  );

  const placesError = errors.places?.root ?? errors.places;

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {input('nameEn', t('pooja.editor.nameEn'))}
        {input('nameHi', t('pooja.editor.nameHi'), { lang: 'hi' })}
        {area('descriptionEn', t('pooja.editor.descriptionEn'))}
        {area('descriptionHi', t('pooja.editor.descriptionHi'), 'hi')}
        {area('benefitsEn', t('pooja.editor.benefitsEn'))}
        {area('benefitsHi', t('pooja.editor.benefitsHi'), 'hi')}
        {input('durationEn', t('pooja.editor.durationEn'), { placeholder: 'About 2 hours' })}
        {input('durationHi', t('pooja.editor.durationHi'), {
          lang: 'hi',
          placeholder: 'लगभग 2 घंटे',
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {input(
          'priceRupees',
          t('pooja.editor.priceRupees'),
          { inputMode: 'decimal' },
          t('pooja.editor.priceHint'),
        )}
        {input('maxParticipants', t('pooja.editor.maxParticipants'), { inputMode: 'numeric' })}
        {input(
          'cancellationFeePercent',
          t('pooja.editor.feePercent'),
          { inputMode: 'numeric' },
          t('pooja.editor.feeHint'),
        )}
        {input(
          'sortOrder',
          t('pooja.editor.sortOrder'),
          { inputMode: 'numeric' },
          t('pooja.editor.sortHint'),
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-md border p-3">
        {toggle('advanceEnabled', t('pooja.editor.advanceEnabled'))}
        <p className="text-xs text-muted-foreground">{t('pooja.editor.advanceHint')}</p>
        {advanceEnabled && (
          <div className="max-w-48">
            {input('advancePercent', t('pooja.editor.advancePercent'), { inputMode: 'numeric' })}
          </div>
        )}
      </div>

      <section aria-labelledby="pooja-places" className="flex flex-col gap-2">
        <h3 id="pooja-places" className="text-sm font-medium">
          {t('pooja.editor.places')}
        </h3>
        <p className="text-xs text-muted-foreground">{t('pooja.editor.placesHint')}</p>
        {places.fields.map((place, index) => {
          const placeErrors = errors.places?.[index];
          return (
            <div
              key={place.id}
              className="grid items-start gap-2 rounded-md border p-3 sm:grid-cols-[1fr_1fr_8rem_auto]"
            >
              <Field
                id={`place-${String(index)}-en`}
                label={t('pooja.editor.placeEn')}
                error={fieldError(t, placeErrors?.nameEn)}
              >
                <Input
                  id={`place-${String(index)}-en`}
                  {...form.register(placePath(index, 'nameEn'))}
                />
              </Field>
              <Field
                id={`place-${String(index)}-hi`}
                label={t('pooja.editor.placeHi')}
                error={fieldError(t, placeErrors?.nameHi)}
              >
                <Input
                  id={`place-${String(index)}-hi`}
                  lang="hi"
                  {...form.register(placePath(index, 'nameHi'))}
                />
              </Field>
              <Field
                id={`place-${String(index)}-price`}
                label={t('pooja.editor.placePrice')}
                error={fieldError(t, placeErrors?.priceRupees)}
              >
                <Input
                  id={`place-${String(index)}-price`}
                  inputMode="decimal"
                  placeholder={t('pooja.editor.placePricePlaceholder')}
                  {...form.register(placePath(index, 'priceRupees'))}
                />
              </Field>
              <div className="flex items-center gap-2 pt-6">
                <Controller
                  control={form.control}
                  name={placePath(index, 'isActive')}
                  render={({ field }) => (
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      aria-label={t('pooja.editor.placeActive')}
                    />
                  )}
                />
                {placeValues[index]?.id === null && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('pooja.editor.removePlace')}
                    disabled={places.fields.length === 1}
                    onClick={() => {
                      places.remove(index);
                    }}
                  >
                    <X />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
        {placesError?.message && (
          <p className="text-xs text-destructive">{fieldError(t, placesError)}</p>
        )}
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={places.fields.length >= MAX_PLACES}
            onClick={() => {
              places.append({ id: null, nameEn: '', nameHi: '', priceRupees: '', isActive: true });
            }}
          >
            <Plus />
            {t('pooja.editor.addPlace')}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t('pooja.editor.placeHideHint')}</p>
      </section>

      <div className="flex flex-col gap-2">
        <div className="text-sm font-medium">{t('pooja.editor.image')}</div>
        <div className="flex items-center gap-3">
          {imageUrl && (
            <img src={imageUrl} alt="" className="size-24 rounded-md border object-cover" />
          )}
          <Button
            type="button"
            variant="outline"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
          >
            {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
            {imageUrl ? t('pooja.editor.replaceImage') : t('pooja.editor.addImage')}
          </Button>
          {imageUrl && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setImageUrl(null);
              }}
            >
              {t('pooja.editor.removeImage')}
            </Button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(e) => void onFile(e.target.files)}
          />
        </div>
      </div>

      {toggle('isActive', t('pooja.editor.showInApp'))}

      <div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" />}
          {t('pooja.editor.save')}
        </Button>
      </div>
    </form>
  );
}
