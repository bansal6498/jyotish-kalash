import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  CONTENT_TEXT_SECTIONS,
  type HoroscopeContent,
  type HoroscopePeriod,
} from '@/features/horoscopes/api';
import {
  CONTENT_LANGUAGES,
  type ContentLanguage,
  type ContentPair,
} from '@/features/horoscopes/content';
import { formatLocalDateLong } from '@/lib/format';

const QUARTERS = [
  'horoscopes.section.quarter1',
  'horoscopes.section.quarter2',
  'horoscopes.section.quarter3',
  'horoscopes.section.quarter4',
] as const;

/** Turns a number field's text into a number, or null when empty or not a number. */
function toNumber(value: string): number | null {
  const n = Number.parseInt(value, 10);
  return Number.isNaN(n) ? null : n;
}

/** Section-by-section editor of one sign, English and Hindi (one language shown at a time). */
export function ContentEditor({
  id,
  period,
  value,
  onChange,
}: {
  id: string;
  period: HoroscopePeriod;
  value: ContentPair;
  onChange: (value: ContentPair) => void;
}) {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<ContentLanguage>('en');
  const content = value[language];
  const set = (patch: Partial<HoroscopeContent>) => {
    onChange({ ...value, [language]: { ...content, ...patch } });
  };
  const field = (name: string) => `${id}-${language}-${name}`;

  return (
    <div className="flex flex-col gap-3">
      <div
        role="tablist"
        aria-label={t('horoscopes.language')}
        className="inline-flex w-fit gap-1 rounded-md border p-0.5"
      >
        {CONTENT_LANGUAGES.map((l) => (
          <Button
            key={l}
            role="tab"
            aria-selected={l === language}
            size="sm"
            variant={l === language ? 'secondary' : 'ghost'}
            onClick={() => {
              setLanguage(l);
            }}
          >
            {t(l === 'en' ? 'horoscopes.textEn' : 'horoscopes.textHi')}
          </Button>
        ))}
      </div>

      {CONTENT_TEXT_SECTIONS.map((section) => (
        <div key={section} className="flex flex-col gap-1.5">
          <Label htmlFor={field(section)}>{t(`horoscopes.section.${section}`)}</Label>
          <Textarea
            id={field(section)}
            lang={language}
            rows={section === 'overview' ? 4 : 2}
            value={content[section]}
            onChange={(event) => {
              set({ [section]: event.target.value });
            }}
          />
        </div>
      ))}

      {period !== 'yearly' && (
        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={field('number')}>{t('horoscopes.section.luckyNumber')}</Label>
            <Input
              id={field('number')}
              type="number"
              min={1}
              max={99}
              value={content.luckyNumber ?? ''}
              onChange={(event) => {
                set({ luckyNumber: toNumber(event.target.value) });
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={field('colour')}>{t('horoscopes.section.luckyColour')}</Label>
            <Input
              id={field('colour')}
              lang={language}
              maxLength={40}
              value={content.luckyColour ?? ''}
              onChange={(event) => {
                set({ luckyColour: event.target.value || null });
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={field('rating')}>{t('horoscopes.section.rating')}</Label>
            <Input
              id={field('rating')}
              type="number"
              min={1}
              max={5}
              value={content.rating ?? ''}
              onChange={(event) => {
                set({ rating: toNumber(event.target.value) });
              }}
            />
          </div>
        </div>
      )}

      {content.keyDates && content.keyDates.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t('horoscopes.section.keyDates')}</legend>
          {content.keyDates.map((keyDate, i) => (
            <div key={`${keyDate.date}-${String(i)}`} className="flex flex-col gap-1.5">
              <Label htmlFor={field(`date-${String(i)}`)} className="text-muted-foreground">
                {formatLocalDateLong(keyDate.date)}
              </Label>
              <Textarea
                id={field(`date-${String(i)}`)}
                lang={language}
                rows={2}
                value={keyDate.note}
                onChange={(event) => {
                  const keyDates = (content.keyDates ?? []).map((k, j) =>
                    j === i ? { ...k, note: event.target.value } : k,
                  );
                  set({ keyDates });
                }}
              />
            </div>
          ))}
        </fieldset>
      )}

      {content.quarterHighlights && content.quarterHighlights.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">
            {t('horoscopes.section.quarterHighlights')}
          </legend>
          {content.quarterHighlights.map((text, i) => (
            <div key={QUARTERS[i] ?? String(i)} className="flex flex-col gap-1.5">
              <Label htmlFor={field(`quarter-${String(i)}`)} className="text-muted-foreground">
                {QUARTERS[i] ? t(QUARTERS[i]) : String(i + 1)}
              </Label>
              <Textarea
                id={field(`quarter-${String(i)}`)}
                lang={language}
                rows={3}
                value={text}
                onChange={(event) => {
                  const quarterHighlights = (content.quarterHighlights ?? []).map((q, j) =>
                    j === i ? event.target.value : q,
                  );
                  set({ quarterHighlights });
                }}
              />
            </div>
          ))}
        </fieldset>
      )}
    </div>
  );
}
