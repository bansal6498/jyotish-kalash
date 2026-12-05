import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  subtitle: string;
  /** Small gold link at the top right (e.g. "Type instead"). */
  action?: { label: string; onPress: () => void } | undefined;
  onClose: () => void;
  /** Cancel / confirm buttons pinned at the bottom. */
  confirmLabel: string;
  onConfirm: () => void;
  confirmDisabled?: boolean;
  children: ReactNode;
}

/** Ivory bottom sheet over a dimmed screen: serif title, content, Cancel + gold confirm button. */
export function BottomSheet({
  visible,
  title,
  subtitle,
  action,
  onClose,
  confirmLabel,
  onConfirm,
  confirmDisabled,
  children,
}: BottomSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      slide.setValue(0);
      Animated.spring(slide, {
        toValue: 1,
        useNativeDriver: true,
        damping: 22,
        stiffness: 220,
      }).start();
    }
  }, [visible, slide]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={styles.backdrop}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
          onPress={onClose}
        />
        <Animated.View
          style={[
            styles.sheet,
            { paddingBottom: insets.bottom + 16 },
            {
              transform: [
                { translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) },
              ],
            },
          ]}
        >
          <View style={styles.grabber} />
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            <View style={styles.titleRow}>
              <View style={styles.flex}>
                <SerifText size={24} accessibilityRole="header">
                  {title}
                </SerifText>
                <AppText variant="caption" color="inkMuted">
                  {subtitle}
                </AppText>
              </View>
              {action !== undefined && (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={10}
                  onPress={action.onPress}
                  style={({ pressed }) => [styles.action, pressed && styles.pressed]}
                >
                  <AppText variant="caption" weight="bold" color="goldDeep">
                    {action.label}
                  </AppText>
                </Pressable>
              )}
            </View>
            {children}
          </ScrollView>
          <View style={styles.buttons}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
            >
              <AppText weight="bold" color="ink">
                {t('common.cancel')}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: confirmDisabled === true }}
              disabled={confirmDisabled}
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.confirm,
                (pressed || confirmDisabled) && styles.pressed,
              ]}
            >
              <AppText weight="bold" color="night" numberOfLines={1}>
                {confirmLabel}
              </AppText>
            </Pressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(16,21,43,0.55)' },
  sheet: {
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
  },
  grabber: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E3D9C4',
    marginBottom: 8,
  },
  body: { paddingHorizontal: 20, paddingBottom: 16, gap: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  flex: { flex: 1 },
  action: { paddingTop: 8 },
  buttons: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 4 },
  cancel: {
    flex: 1,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  confirm: {
    flex: 2,
    height: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gold,
    boxShadow: '0 8px 18px rgba(214,174,104,0.35)',
  },
  pressed: { opacity: 0.7 },
});
