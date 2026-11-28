import { useEffect, useRef, type FC } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BellIcon from '@/assets/figma/bell.svg';
import { FONTS } from '@/constants/fonts';
import { useTheme } from '@/theme/ThemeProvider';

const VISIBLE_MS = 5000;

type Props = {
  title: string;
  body: string;
  onClose: () => void;
  onView: () => void;
};

/** Toast for a push that arrives while the app is open. Tap opens it. */
export const ForegroundPushDialog: FC<Props> = ({
  title,
  body,
  onClose,
  onView,
}) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const timer = setTimeout(() => closeRef.current(), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [title, body]);

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible
    >
      <View pointerEvents="box-none" style={styles.layer}>
        <Pressable
          accessibilityRole="button"
          onPress={onView}
          style={[
            styles.toast,
            {
              marginTop: insets.top + 12,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderLeftColor: colors.primary,
            },
          ]}
          testID="foreground-push-toast"
        >
          <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
            <BellIcon width={18} height={18} color={colors.primary} />
          </View>
          <View style={styles.copy}>
            <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>
              {title}
            </Text>
            {body ? (
              <Text numberOfLines={2} style={[styles.body, { color: colors.textMuted }]}>
                {body}
              </Text>
            ) : null}
          </View>
        </Pressable>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  layer: {
    flex: 1,
    alignItems: 'center',
  },
  toast: {
    width: '92%',
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    elevation: 8,
    shadowColor: '#0B1020',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 2 },
  title: { fontFamily: FONTS.semiBold, fontSize: 14, lineHeight: 20 },
  body: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18 },
});
