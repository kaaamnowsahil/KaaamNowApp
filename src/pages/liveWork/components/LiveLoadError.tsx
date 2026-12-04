import type { FC } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import TriangleAlertIcon from '@/assets/icons/triangle-alert.svg';
import { PrimaryButton } from '@/components/ui';
import { FONTS } from '@/constants/fonts';
import { PopIn } from '@/components/ui/motion';
import { LIVE_TEXT as S } from '@/services/liveWork/liveWorkStrings';
import { useTheme } from '@/theme/ThemeProvider';

type LiveLoadErrorProps = {
  /** Server said this booking no longer exists. */
  missing: boolean;
  message: string;
  onRetry: () => void;
  onLeave: () => void;
  leaveLabel?: string;
  testID?: string;
};

/** Centered recovery UI when a Live Work screen can't load its booking. */
export const LiveLoadError: FC<LiveLoadErrorProps> = ({
  missing,
  message,
  onRetry,
  onLeave,
  leaveLabel = S.backToDashboard,
  testID = 'live-load-error',
}) => {
  const { colors } = useTheme();
  return (
    <View style={styles.root} testID={testID}>
      <PopIn style={[styles.tile, { backgroundColor: colors.primarySoft }]}>
        <TriangleAlertIcon width={26} height={26} color={colors.primary} />
      </PopIn>
      <Text style={[styles.title, { color: colors.text }]}>
        {missing ? S.notFoundTitle : S.loadErrorTitle}
      </Text>
      <Text style={[styles.body, { color: colors.textSubtle }]}>
        {missing ? S.notFoundBody : message || S.errorGeneric}
      </Text>
      <View style={styles.action}>
        <PrimaryButton
          label={missing ? leaveLabel : S.retry}
          onPress={missing ? onLeave : onRetry}
          testID={missing ? `${testID}-leave` : `${testID}-retry`}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    lineHeight: 23.8,
    textAlign: 'center',
  },
  body: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 18.2,
    textAlign: 'center',
    marginBottom: 8,
  },
  action: { alignSelf: 'stretch', marginTop: 8 },
});
