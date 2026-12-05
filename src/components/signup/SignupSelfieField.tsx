import type { FC } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import CameraIcon from '@/assets/icons/camera.svg';
import { FONTS } from '@/constants/fonts';
import { useTheme } from '@/theme/ThemeProvider';

type SignupSelfieFieldProps = {
  uri?: string | null;
  label: string;
  actionLabel: string;
  hint: string;
  error?: string;
  onPress: () => void;
  testID?: string;
};

/** Front-camera selfie required on worker / business signup (parity with web). */
export const SignupSelfieField: FC<SignupSelfieFieldProps> = ({
  uri,
  label,
  actionLabel,
  hint,
  error,
  onPress,
  testID = 'signup-selfie',
}) => {
  const { colors } = useTheme();
  return (
    <View style={styles.root} testID={testID}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={onPress}
        style={[
          styles.picker,
          {
            borderColor: error ? colors.danger : colors.border,
            backgroundColor: colors.surface,
          },
        ]}
        testID={`${testID}-button`}
      >
        <View
          style={[styles.avatar, { backgroundColor: colors.primarySoft }]}
        >
          {uri ? (
            <Image source={{ uri }} style={styles.image} />
          ) : (
            <CameraIcon width={28} height={28} color={colors.primary} />
          )}
        </View>
        <View style={styles.copy}>
          <Text style={[styles.action, { color: colors.primary }]}>
            {actionLabel}
          </Text>
          <Text style={[styles.hint, { color: colors.textSubtle }]}>{hint}</Text>
        </View>
      </Pressable>
      {error ? (
        <Text style={[styles.error, { color: colors.danger }]}>{error}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 6 },
  label: { fontFamily: FONTS.semiBold, fontSize: 13, lineHeight: 18 },
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: 72, height: 72 },
  copy: { flex: 1, gap: 4 },
  action: { fontFamily: FONTS.semiBold, fontSize: 14, lineHeight: 20 },
  hint: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 16.8 },
  error: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 16.8 },
});
