import { useTranslation } from 'react-i18next';
import { useDateTimePicker } from '@/components/DateTimePickerSheet';
import { PressableField } from '@/components/PressableField';
import {
  formatDisplayDate,
  formatDisplayTime,
  fromIsoDate,
  fromIsoTime,
  toIsoDate,
  toIsoTime,
} from '@/lib/dates';

interface DateFieldProps {
  label: string;
  /** YYYY-MM-DD */
  value: string | null;
  onChange: (value: string) => void;
  maximumDate?: Date;
  error?: string | undefined;
}

export function DateField({ label, value, onChange, maximumDate, error }: DateFieldProps) {
  const { t, i18n } = useTranslation();
  const picker = useDateTimePicker();
  return (
    <>
      <PressableField
        label={label}
        value={value ? formatDisplayDate(value, i18n.language) : undefined}
        placeholder={t('birthProfile.selectDate')}
        icon="calendar-outline"
        error={error}
        onPress={() =>
          picker.open({
            mode: 'date',
            value: value ? fromIsoDate(value) : new Date(1990, 0, 1),
            minimumDate: new Date(1900, 0, 1),
            ...(maximumDate ? { maximumDate } : {}),
            onPick: (date) => onChange(toIsoDate(date)),
          })
        }
      />
      {picker.sheet}
    </>
  );
}

interface TimeFieldProps {
  label: string;
  /** HH:mm:ss */
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string | undefined;
}

export function TimeField({ label, value, onChange, disabled, error }: TimeFieldProps) {
  const { t, i18n } = useTranslation();
  const picker = useDateTimePicker();
  return (
    <>
      <PressableField
        label={label}
        value={value ? formatDisplayTime(value, i18n.language) : undefined}
        placeholder={t('birthProfile.selectTime')}
        icon="time-outline"
        error={error}
        disabled={disabled}
        onPress={() =>
          picker.open({
            mode: 'time',
            value: value ? fromIsoTime(value) : new Date(2000, 0, 1, 12, 0),
            onPick: (date) => onChange(toIsoTime(date)),
          })
        }
      />
      {picker.sheet}
    </>
  );
}
