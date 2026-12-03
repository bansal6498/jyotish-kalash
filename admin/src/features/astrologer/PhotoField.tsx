import { ImageUp, Loader2, Trash2, UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { MAX_UPLOAD_BYTES, UPLOAD_TYPES, uploadImage } from '@/features/astrologer/api';
import { errorMessage } from '@/lib/errors';

/** Photo picker: checks type/size in the browser, uploads right away, and reports the stored URL. */
export function PhotoField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!(UPLOAD_TYPES as readonly string[]).includes(file.type)) {
      setError(t('errors.uploadType'));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(t('errors.uploadTooLarge'));
      return;
    }
    setUploading(true);
    try {
      const result = await uploadImage(file);
      onChange(result.url);
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted">
          {value ? (
            <img src={value} alt={t('astrologer.photoAlt')} className="size-full object-cover" />
          ) : (
            <UserRound className="size-10 text-muted-foreground" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            id="photo"
            type="file"
            accept={UPLOAD_TYPES.join(',')}
            className="sr-only"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            disabled={uploading}
            onClick={() => input.current?.click()}
          >
            {uploading ? <Loader2 className="animate-spin" /> : <ImageUp />}
            {uploading
              ? t('astrologer.uploading')
              : value
                ? t('astrologer.changePhoto')
                : t('astrologer.uploadPhoto')}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              disabled={uploading}
              onClick={() => {
                onChange(null);
              }}
            >
              <Trash2 />
              {t('astrologer.removePhoto')}
            </Button>
          )}
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{t('astrologer.photoHint')}</p>
      )}
    </div>
  );
}
