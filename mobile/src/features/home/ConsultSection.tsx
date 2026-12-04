import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Gradient, SectionTitle, SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

function ModeChip({ icon, label }: { icon: 'call-outline' | 'videocam-outline'; label: string }) {
  return (
    <View style={styles.mode}>
      <Ionicons name={icon} size={14} color={colors.gold} />
      <AppText variant="caption" color="ivory">
        {label}
      </AppText>
    </View>
  );
}

/** Book a slot with the astrologer (audio or video on Google Meet). */
export function ConsultSection() {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <SectionTitle>{t('home.consultTitle')}</SectionTitle>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.art}>
            <Gradient colors={[colors.violet, colors.nightRaised]} angle={160} />
            <Image
              source={require('../../../assets/brand/logo-emblem-gold.png')}
              style={styles.emblem}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
          </View>
          <View style={styles.body}>
            <AppText variant="caption" color="gold" style={styles.eyebrow}>
              {t('home.consultEyebrow')}
            </AppText>
            <AppText variant="caption" color="lavender" style={styles.text}>
              {t('home.consultBody')}
            </AppText>
            <View style={styles.modes}>
              <ModeChip icon="call-outline" label={t('home.consultAudio')} />
              <ModeChip icon="videocam-outline" label={t('home.consultVideo')} />
            </View>
            <AppText variant="caption" color="lavenderMuted" style={styles.meet}>
              {t('home.consultMeet')}
            </AppText>
          </View>
        </View>
        <View style={styles.ctaWrap}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/consult')}
            style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
          >
            <SerifText size={17} color="night">
              {t('home.consultCta')}
            </SerifText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 26, marginHorizontal: 20 },
  card: {
    marginTop: 12,
    borderRadius: 26,
    overflow: 'hidden',
    backgroundColor: colors.night,
    boxShadow: '0 14px 34px rgba(16,21,43,0.18)',
  },
  row: { flexDirection: 'row' },
  art: {
    width: '34%',
    maxWidth: 140,
    minHeight: 150,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblem: { width: '78%', height: undefined, aspectRatio: 614 / 679, opacity: 0.9 },
  body: { flex: 1, minWidth: 0, padding: 14 },
  eyebrow: { fontSize: 12, letterSpacing: 1 },
  text: { marginTop: 4, fontSize: 13 },
  modes: { flexDirection: 'row', gap: 6, marginTop: 10 },
  mode: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(248,246,240,0.25)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  meet: { marginTop: 6, fontSize: 12 },
  ctaWrap: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14 },
  cta: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
});
