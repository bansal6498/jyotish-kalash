import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { SerifText } from '@/features/home/ui';
import { useKundliIntent } from '@/stores/kundliIntent';
import { colors } from '@/theme';

/** "Know your Mangal Dosh": opens the Kundli details form; the result opens on the Dosha tab. */
export function DoshaCta() {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('home.doshaCta.title')}. ${t('home.doshaCta.body')}`}
      onPress={() => {
        useKundliIntent.getState().set('dosha');
        router.navigate('/kundli');
      }}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Ionicons name="planet-outline" size={22} color={colors.gold} />
      </View>
      <View style={styles.text}>
        <SerifText size={17} color="ivory" numberOfLines={1} adjustsFontSizeToFit>
          {t('home.doshaCta.title')}
        </SerifText>
        <AppText color="lavenderMuted" numberOfLines={2} style={styles.body}>
          {t('home.doshaCta.body')}
        </AppText>
      </View>
      <Ionicons name="arrow-forward" size={18} color={colors.gold} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 18,
    marginHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.35)',
    backgroundColor: colors.nightBar,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0 },
  body: { fontSize: 12, lineHeight: 17 },
  pressed: { opacity: 0.85 },
});
