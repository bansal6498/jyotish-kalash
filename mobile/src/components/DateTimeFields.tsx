import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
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
  return (
    <PressableField
      label={label}
      value={value ? formatDisplayDate(value, i18n.language) : undefined}
      placeholder={t('birthProfile.selectDate')}
      icon="calendar-outline"
      error={error}
      onPress={() =>
        DateTimePickerAndroid.open({
          mode: 'date',
          value: value ? fromIsoDate(value) : new Date(1990, 0, 1),
          minimumDate: new Date(1900, 0, 1),
          ...(maximumDate ? { maximumDate } : {}),
          onValueChange: (_event, date) => onChange(toIsoDate(date)),
        })
      }
    />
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
  return (
    <PressableField
      label={label}
      value={value ? formatDisplayTime(value, i18n.language) : undefined}
      placeholder={t('birthProfile.selectTime')}
      icon="time-outline"
      error={error}
      disabled={disabled}
      onPress={() =>
        DateTimePickerAndroid.open({
          mode: 'time',
          value: value ? fromIsoTime(value) : new Date(2000, 0, 1, 12, 0),
          is24Hour: false,
          onValueChange: (_event, date) => onChange(toIsoTime(date)),
        })
      }
    />
  );
}
