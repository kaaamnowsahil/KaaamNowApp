import type { FC } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { FONTS } from '@/constants/fonts';
import { useTheme } from '@/theme/ThemeProvider';

import { PrimaryButton, SecondaryButton } from './primitives';

type Props = {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Same as web ConfirmDialog busy — spinner + Please wait on confirm. */
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Asks before this sign-in replaces the account already open on another device. */
export const ConfirmDialog: FC<Props> = ({
  title,
  body,
  confirmLabel,
  cancelLabel,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Modal
      animationType="fade"
      onRequestClose={busy ? undefined : onCancel}
      statusBarTranslucent
      transparent
      visible
    >
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={busy ? undefined : onCancel}
        style={[styles.backdrop, { backgroundColor: colors.backdrop }]}
      >
        <Pressable
          onPress={() => undefined}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.body, { color: colors.textMuted }]}>{body}</Text>
          <PrimaryButton
            label={busy ? t('auth.working') : confirmLabel}
            loading={busy}
            disabled={busy}
            onPress={onConfirm}
          />
          <SecondaryButton
            label={cancelLabel}
            disabled={busy}
            onPress={onCancel}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
  },
  title: { fontFamily: FONTS.bold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: FONTS.regular, fontSize: 15, lineHeight: 22 },
});
