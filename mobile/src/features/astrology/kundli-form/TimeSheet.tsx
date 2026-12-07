import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/features/astrology/kundli-form/BottomSheet';
import { TypeBox } from '@/features/astrology/kundli-form/TypeBox';
import {
  WheelColumn,
  WheelFrame,
  type WheelOption,
} from '@/features/astrology/kundli-form/WheelPicker';
import { colors } from '@/theme';

type Period = 'am' | 'pm';
interface Time12 {
  hour: number; // 1–12
  minute: number;
  period: Period;
}

const pad = (n: number) => String(n).padStart(2, '0');

function parse(value: string | null): Time12 {
  const [h = 12, minute = 0] = (value ?? '12:00').split(':').map(Number);
  return { hour: h % 12 === 0 ? 12 : h % 12, minute, period: h >= 12 ? 'pm' : 'am' };
}

function toIso({ hour, minute, period }: Time12): string {
  const h24 = (hour % 12) + (period === 'pm' ? 12 : 0);
  return `${pad(h24)}:${pad(minute)}:00`;
}

// Approximate times: the middle of each part of the day.
const PRESETS: {
  key: 'earlyMorning' | 'daytime' | 'evening' | 'night';
  icon: ComponentProps<typeof Ionicons>['name'];
  color: string;
  time: string;
}[] = [
  { key: 'earlyMorning', icon: 'partly-sunny-outline', color: '#D9822B', time: '06:00:00' },
  { key: 'daytime', icon: 'sunny-outline', color: colors.gold, time: '12:00:00' },
  { key: 'evening', icon: 'cloudy-night-outline', color: '#C0504D', time: '18:00:00' },
  { key: 'night', icon: 'moon-outline', color: colors.nightRaised, time: '00:00:00' },
];

const HOURS: WheelOption<number>[] = Array.from({ length: 12 }, (_, i) => ({
  value: i + 1,
  label: pad(i + 1),
}));
const MINUTES: WheelOption<number>[] = Array.from({ length: 60 }, (_, i) => ({
  value: i,
  label: pad(i),
}));

interface TimeSheetProps {
  visible: boolean;
  /** HH:mm:ss */
  value: string | null;
  onClose: () => void;
  onSave: (value: string) => void;
}

/** Time of birth as hour / minute / AM-PM wheels (or typed), with approximate-time shortcuts. */
export function TimeSheet({ visible, value, onClose, onSave }: TimeSheetProps) {
  const { t } = useTranslation();
  const [time, setTime] = useState(() => parse(value));
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState({ hour: '', minute: '' });

  const periods = useMemo<WheelOption<Period>[]>(
    () => [
      { value: 'am', label: t('kundliForm.timeSheet.am') },
      { value: 'pm', label: t('kundliForm.timeSheet.pm') },
    ],
    [t],
  );

  const typedTime: Time12 | null = (() => {
    const hour = Number(typed.hour);
    const minute = Number(typed.minute);
    if (!typed.hour || !typed.minute || hour < 1 || hour > 12 || minute > 59) return null;
    return { hour, minute, period: time.period };
  })();

  const current = typing ? typedTime : time;
  const iso = current ? toIso(current) : null;
  const activePreset = PRESETS.find((p) => p.time === iso)?.key;

  const periodToggle = (
    <View style={styles.periodRow}>
      {periods.map((p) => {
        const selected = time.period === p.value;
        return (
          <Pressable
            key={p.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => setTime((v) => ({ ...v, period: p.value }))}
            style={[styles.periodPill, selected && styles.periodSelected]}
          >
            <AppText weight="bold" color={selected ? 'gold' : 'inkMuted'}>
              {p.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <BottomSheet
      visible={visible}
      title={t('kundliForm.timeSheet.title')}
      subtitle={t('kundliForm.timeSheet.subtitle')}
      action={{
        label: t(typing ? 'kundliForm.useWheel' : 'kundliForm.typeInstead'),
        onPress: () => {
          if (typing && typedTime) setTime(typedTime);
          if (!typing) setTyped({ hour: pad(time.hour), minute: pad(time.minute) });
          setTyping(!typing);
        },
      }}
      onClose={onClose}
      confirmLabel={t('kundliForm.timeSheet.save')}
      confirmDisabled={iso === null}
      onConfirm={() => {
        if (iso) onSave(iso);
      }}
    >
      {typing ? (
        <View style={styles.typeArea}>
          <View style={styles.typeRow}>
            <TypeBox
              label={t('kundliForm.timeSheet.hour')}
              placeholder="HH"
              maxLength={2}
              value={typed.hour}
              onChangeText={(hour) => setTyped((v) => ({ ...v, hour }))}
              autoFocus
            />
            <TypeBox
              label={t('kundliForm.timeSheet.minute')}
              placeholder="MM"
              maxLength={2}
              value={typed.minute}
              onChangeText={(minute) => setTyped((v) => ({ ...v, minute }))}
            />
          </View>
          {periodToggle}
        </View>
      ) : (
        <WheelFrame
          headings={[
            t('kundliForm.timeSheet.hour'),
            t('kundliForm.timeSheet.minute'),
            t('kundliForm.timeSheet.period'),
          ]}
        >
          <WheelColumn
            options={HOURS}
            value={time.hour}
            loop
            onChange={(hour) => setTime((v) => ({ ...v, hour }))}
            accessibilityLabel={t('kundliForm.timeSheet.hour')}
          />
          <WheelColumn
            options={MINUTES}
            value={time.minute}
            loop
            onChange={(minute) => setTime((v) => ({ ...v, minute }))}
            accessibilityLabel={t('kundliForm.timeSheet.minute')}
          />
          <WheelColumn
            options={periods}
            value={time.period}
            onChange={(period) => setTime((v) => ({ ...v, period }))}
            accessibilityLabel={t('kundliForm.timeSheet.period')}
          />
        </WheelFrame>
      )}

      <AppText variant="caption" color="inkMuted" align="center" accessibilityLiveRegion="polite">
        {current ? (
          <>
            {t('kundliForm.selected')}{' '}
            <AppText variant="caption" weight="bold" color="ink">
              {`${pad(current.hour)}:${pad(current.minute)} ${t(`kundliForm.timeSheet.${current.period}`)}`}
            </AppText>
          </>
        ) : (
          t('kundliForm.timeSheet.invalid')
        )}
      </AppText>

      <View style={styles.approx}>
        <AppText weight="bold" color="ink">
          {t('kundliForm.timeSheet.notSure')}
        </AppText>
        <AppText variant="caption" color="inkMuted">
          {t('kundliForm.timeSheet.notSureBody')}
        </AppText>
        <View style={styles.grid}>
          {PRESETS.map((p) => {
            const selected = activePreset === p.key;
            return (
              <Pressable
                key={p.key}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  const v = parse(p.time);
                  setTime(v);
                  setTyped({ hour: pad(v.hour), minute: pad(v.minute) });
                }}
                style={({ pressed }) => [
                  styles.preset,
                  selected && styles.presetSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name={p.icon} size={18} color={p.color} />
                <View style={styles.flex}>
                  <AppText variant="caption" weight="bold" color="ink" numberOfLines={1}>
                    {t(`kundliForm.timeSheet.presets.${p.key}`)}
                  </AppText>
                  <AppText variant="caption" color="inkMuted" numberOfLines={1}>
                    {t(`kundliForm.timeSheet.presets.${p.key}Range`)}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  typeArea: { gap: 12 },
  typeRow: { flexDirection: 'row', gap: 10 },
  periodRow: { flexDirection: 'row', gap: 10 },
  periodPill: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  periodSelected: { backgroundColor: colors.night, borderColor: colors.night },
  approx: {
    gap: 4,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#F4F0E6',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  preset: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  presetSelected: { borderColor: colors.gold, borderWidth: 1.5, backgroundColor: '#FFFBF2' },
  pressed: { opacity: 0.75 },
});
