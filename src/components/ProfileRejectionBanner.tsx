import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useState, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { BRAND } from '@/constants/brand';
import { FONTS } from '@/constants/fonts';
import { ROUTES } from '@/constants/routes';
import { ApiError } from '@/services/api/apiClient';
import { meApi } from '@/services/api/meApi';
import { whatsappUrl } from '@/utils/links';
import { useTheme } from '@/theme/ThemeProvider';
import type { TabAppNavigation } from '@/types/navigation';

/** Shows why a profile was rejected and what the person should do next. Login stays open. */
export const ProfileRejectionBanner: FC<{ role: 'worker' | 'business' }> = ({ role }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation<TabAppNavigation>();
  const [item, setItem] = useState<{
    title: string;
    note: string | null;
    editRoute: typeof ROUTES.editProfile | typeof ROUTES.businessEditProfile;
    editLabel: string;
  } | null>(null);

  const refresh = useCallback(() => {
    meApi
      .profile()
      .then(profile => {
        if (role === 'worker' && profile.worker?.verification_status === 'rejected') {
          setItem({
            title: t('verification.rejectedWorker'),
            note: profile.worker.verification_note ?? null,
            editRoute: ROUTES.editProfile,
            editLabel: t('editProfile.title'),
          });
          return;
        }
        if (role === 'business' && profile.business?.verification_status === 'rejected') {
          setItem({
            title: t('verification.rejectedBusiness'),
            note: profile.business.verification_note ?? null,
            editRoute: ROUTES.businessEditProfile,
            editLabel: t('businessProfile.editBusinessProfile'),
          });
          return;
        }
        setItem(null);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return;
        console.error('Could not refresh the profile.', error);
      });
  }, [role, t]);

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  if (!item) return null;

  return (
    <View
      accessibilityRole="alert"
      style={[styles.card, { borderColor: colors.danger, backgroundColor: colors.fill }]}
    >
      <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
      <Text style={[styles.body, { color: colors.textMuted }]}>
        <Text style={[styles.label, { color: colors.text }]}>
          {t('verification.rejectedReasonLabel')}
        </Text>
        {item.note?.trim() || t('verification.rejectedFallback')}
      </Text>
      <Text style={[styles.body, { color: colors.textMuted }]}>
        {t('verification.rejectedNextStep')}
      </Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate(item.editRoute)}>
          <Text style={[styles.link, { color: colors.primary }]}>{item.editLabel}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          onPress={() => Linking.openURL(whatsappUrl(BRAND.SUPPORT_WHATSAPP))}
        >
          <Text style={[styles.link, { color: colors.primary }]}>
            {t('workerHome.contactSupport')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
  title: { fontFamily: FONTS.semiBold, fontSize: 15 },
  label: { fontFamily: FONTS.semiBold, fontSize: 13 },
  body: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 },
  link: { fontFamily: FONTS.semiBold, fontSize: 13 },
});
