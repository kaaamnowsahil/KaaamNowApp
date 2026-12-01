import { useEffect, useState, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import MapPinIcon from '@/assets/figma/map-pin.svg';
import RefreshIcon from '@/assets/figma/refresh-cw.svg';
import { FONTS } from '@/constants/fonts';
import { useCurrentAddress } from '@/shared/hooks/useCurrentAddress';
import { useTheme } from '@/theme/ThemeProvider';

/** Current device address; tap to look it up again. The saved address stays until that lookup returns. */
export const BusinessLocation: FC<{ savedAddress?: string }> = ({ savedAddress = '' }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [address, setAddress] = useState(savedAddress);
  const { locate, isLocating, locateError } = useCurrentAddress(picked =>
    setAddress(picked.address),
  );

  useEffect(() => {
    if (savedAddress) setAddress(current => current || savedAddress);
  }, [savedAddress]);

  useEffect(() => {
    if (!savedAddress) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const label = address || locateError || (isLocating ? t('common.loading') : '');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('businessDashboard.changeLocation', { location: label })}
      accessibilityState={{ busy: isLocating, disabled: isLocating }}
      disabled={isLocating}
      onPress={locate}
      style={styles.root}
      testID="business-device-location"
    >
      <MapPinIcon width={22} height={22} color={colors.primary} />
      <Text
        numberOfLines={2}
          style={[
          styles.label,
          { color: !address && locateError ? colors.danger : colors.textMuted },
        ]}
      >
        {label}
      </Text>
      <View style={styles.refresh}>
        <RefreshIcon width={18} height={18} color={colors.textMuted} />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  label: { flex: 1, fontFamily: FONTS.regular, fontSize: 14, lineHeight: 20 },
  refresh: { width: 18, height: 18, flexShrink: 0 },
});
