import type { FC } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { BRAND } from '@/constants/brand';
import { FONTS } from '@/constants/fonts';
import { ApiError } from '@/services/api/apiClient';
import { meApi } from '@/services/api/meApi';
import { useTheme } from '@/theme/ThemeProvider';
import { whatsappUrl } from '@/utils/links';

/** Shows the reason saved when an admin put this business account on hold. */
export const BusinessAccountHoldBanner: FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [hold, setHold] = useState<{ held: boolean; reason: string } | null>(null);

  const refresh = useCallback(() => {
    meApi
      .profile()
      .then(profile => {
        const business = profile.business;
        const reason = business?.hold_reason?.trim() ?? '';
        setHold(business?.held_at || reason ? { held: true, reason } : null);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return;
        console.error('Could not refresh the profile.', error);
      });
  }, []);

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  if (!hold) return null;

  return (
    <View
      accessibilityRole="alert"
      testID="business-account-hold"
      style={[styles.card, { borderColor: colors.danger, backgroundColor: colors.fill }]}
    >
      <Text style={[styles.title, { color: colors.text }]}>{t('workerHome.accountHoldTitle')}</Text>
      <Text style={[styles.body, { color: colors.textMuted }]}>
        {hold.reason || t('workerHome.accountHoldBody')}
      </Text>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(whatsappUrl(BRAND.SUPPORT_WHATSAPP))}>
        <Text style={[styles.link, { color: colors.primary }]}>{t('workerHome.contactSupport')}</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  title: { fontFamily: FONTS.semiBold, fontSize: 15 },
  body: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18 },
  link: { fontFamily: FONTS.semiBold, fontSize: 13, marginTop: 6 },
});
