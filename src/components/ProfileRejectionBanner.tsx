import { useCallback, useEffect, useState, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { FONTS } from '@/constants/fonts';
import { ApiError } from '@/services/api/apiClient';
import { meApi } from '@/services/api/meApi';
import { useTheme } from '@/theme/ThemeProvider';

/** Shows the admin's reason when this worker or business profile was rejected. */
export const ProfileRejectionBanner: FC<{ role: 'worker' | 'business' }> = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [items, setItems] = useState<Array<{ key: string; title: string; note: string | null }>>([]);

  const refresh = useCallback(() => {
    meApi
      .profile()
      .then(profile => {
        const next = [
          profile.worker?.verification_status === 'rejected'
            ? {
                key: 'worker',
                title: t('verification.rejectedWorker'),
                note: profile.worker.verification_note ?? null,
              }
            : null,
          profile.business?.verification_status === 'rejected'
            ? {
                key: 'business',
                title: t('verification.rejectedBusiness'),
                note: profile.business.verification_note ?? null,
              }
            : null,
        ].filter(item => item !== null);
        setItems(next);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return;
        console.error('Could not refresh the profile.', error);
      });
  }, [t]);

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  if (items.length === 0) return null;

  return (
    <View style={styles.stack}>
      {items.map(item => (
        <View
          key={item.key}
          accessibilityRole="alert"
          style={[styles.card, { borderColor: colors.danger, backgroundColor: colors.fill }]}
        >
          <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
          <Text style={[styles.body, { color: colors.textMuted }]}>
            {item.note || t('verification.rejectedFallback')}
          </Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  stack: { gap: 8 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  title: { fontFamily: FONTS.semiBold, fontSize: 15 },
  body: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18 },
});
