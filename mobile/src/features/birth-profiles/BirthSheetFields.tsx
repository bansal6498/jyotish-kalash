import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { PressableField } from '@/components/PressableField';
import { DateSheet } from '@/features/astrology/kundli-form/DateSheet';
import { PlaceSearchModal } from '@/features/astrology/kundli-form/PlaceSearchModal';
import { PlaceBox } from '@/features/astrology/kundli-form/parts';
import { TimeSheet } from '@/features/astrology/kundli-form/TimeSheet';
import type { SelectedPlace } from '@/features/places/PlaceField';
import { formatDisplayDate, formatDisplayTime } from '@/lib/dates';
import { spacing } from '@/theme';

interface SheetFieldProps<T> {
  label: string;
  value: T | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string | undefined;
}

/** Date of birth field that opens the same wheel sheet as the Kundli form. */
export function BirthDateField({ label, value, onChange, error }: SheetFieldProps<string>) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PressableField
        label={label}
        value={value ? formatDisplayDate(value, i18n.language) : undefined}
        placeholder={t('birthProfile.selectDate')}
        icon="calendar-outline"
        error={error}
        onPress={() => setOpen(true)}
      />
      {/* Mounted only while open so the sheet starts from the current value. */}
      {open && (
        <DateSheet
          visible
          value={value}
          onClose={() => setOpen(false)}
          onSave={(date) => {
            onChange(date);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

/** Time of birth field that opens the same wheel sheet as the Kundli form. */
export function BirthTimeField({
  label,
  value,
  onChange,
  disabled,
  error,
}: SheetFieldProps<string>) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PressableField
        label={label}
        value={value ? formatDisplayTime(value, i18n.language) : undefined}
        placeholder={t('birthProfile.selectTime')}
        icon="time-outline"
        error={error}
        disabled={disabled}
        onPress={() => setOpen(true)}
      />
      {open && (
        <TimeSheet
          visible
          value={value}
          onClose={() => setOpen(false)}
          onSave={(time) => {
            onChange(time);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

interface BirthPlaceFieldProps {
  label: string;
  value: SelectedPlace | null;
  onChange: (place: SelectedPlace | null) => void;
  error?: string | undefined;
}

/** Place of birth field that opens the same full-screen search as the Kundli form. */
export function BirthPlaceField({ label, value, onChange, error }: BirthPlaceFieldProps) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.container}>
      <AppText variant="label">{label}</AppText>
      <PlaceBox
        label={label}
        place={value}
        error={error !== undefined}
        onPress={() => setOpen(true)}
      />
      {error !== undefined && (
        <AppText variant="caption" color="error" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
      {open && (
        <PlaceSearchModal
          visible
          onClose={() => setOpen(false)}
          onSelect={(place) => {
            onChange(place);
            setOpen(false);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
});
