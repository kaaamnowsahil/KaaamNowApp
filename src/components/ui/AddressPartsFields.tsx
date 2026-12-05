import { useEffect, useRef, useState, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import MapPinIcon from '@/assets/figma/map-pin.svg';
import { FONTS } from '@/constants/fonts';
import type { AddressParts } from '@/services/maps/addressParts';
import { lookupPin } from '@/services/maps/pinLookup';
import { useTheme } from '@/theme/ThemeProvider';

import { IconField } from './IconField';

type AddressPartsFieldsProps = {
  parts: AddressParts;
  onPart: (key: keyof AddressParts, value: string) => void;
  onLocate: () => void;
  onManual: () => void;
  locating: boolean;
  /** PIN / place validation only — not GPS failures. */
  error?: string;
  /** GPS failure message; shown under actions, must not paint PIN invalid. */
  locateError?: string;
  /** When location permission is denied, show Open Settings (no Alert / full-screen loop). */
  onOpenSettings?: () => void;
  onBlurStreet?: () => void;
};

/** Same layout as web AddressDetailsFields: locate + manual actions, then PIN → street. */
export const AddressPartsFields: FC<AddressPartsFieldsProps> = ({
  parts,
  onPart,
  onLocate,
  onManual,
  locating,
  error,
  locateError,
  onOpenSettings,
  onBlurStreet,
}) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const onPartRef = useRef(onPart);
  const partsRef = useRef(parts);
  const previousPin = useRef<string | null>(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  onPartRef.current = onPart;
  partsRef.current = parts;

  useEffect(() => {
    const code = parts.pinCode.replace(/\D/g, '');
    const previous = previousPin.current;
    previousPin.current = code;
    if (code.length !== 6) {
      setLookupFailed(false);
      if (previous !== null && previous !== code) {
        if (partsRef.current.city) onPartRef.current('city', '');
        if (partsRef.current.state) onPartRef.current('state', '');
      }
      return;
    }
    const current = partsRef.current;
    const pinChanged = previous !== null && previous !== code;
    const missing = !current.city.trim() || !current.state.trim();
    if (!pinChanged && !missing) return;
    const controller = new AbortController();
    setLookupFailed(false);
    lookupPin(code, controller.signal)
      .then(place => {
        if (!place) {
          setLookupFailed(true);
          onPartRef.current('city', '');
          onPartRef.current('state', '');
          return;
        }
        onPartRef.current('city', place.city);
        onPartRef.current('state', place.state);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [parts.pinCode]);

  const pinMessage = error || (lookupFailed ? t('addressFields.pinLookup') : '');

  return (
    <View style={styles.root}>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={locating}
          hitSlop={8}
          onPress={locating ? undefined : onLocate}
        >
          <Text
            style={[
              styles.locate,
              { color: locating ? colors.textSubtle : colors.primary },
            ]}
          >
            {locating
              ? t('addressFields.locating')
              : t('addressFields.useCurrent')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onManual}
          style={[styles.manual, { borderColor: colors.border }]}
        >
          <Text style={[styles.manualText, { color: colors.text }]}>
            {t('addressFields.manual')}
          </Text>
        </Pressable>
        {onOpenSettings ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={onOpenSettings}
          >
            <Text style={[styles.locate, { color: colors.primary }]}>
              {t('common.openSettings')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {locateError ? (
        <Text style={[styles.locateError, { color: colors.danger }]}>
          {locateError}
        </Text>
      ) : null}
      <IconField
        label={t('addressFields.pin')}
        icon={MapPinIcon}
        value={parts.pinCode}
        onChangeText={value => onPart('pinCode', value)}
        keyboardType="number-pad"
        maxLength={6}
        onBlur={onBlurStreet}
        error={pinMessage || undefined}
      />
      <IconField
        label={t('addressFields.state')}
        icon={MapPinIcon}
        value={parts.state}
        editable={false}
        placeholder={t('addressFields.filledFromPin')}
      />
      <IconField
        label={t('addressFields.city')}
        icon={MapPinIcon}
        value={parts.city}
        editable={false}
        placeholder={t('addressFields.filledFromPin')}
      />
      <IconField
        label={t('addressFields.locality')}
        icon={MapPinIcon}
        value={parts.locality}
        onChangeText={value => onPart('locality', value)}
      />
      <IconField
        label={t('addressFields.street')}
        icon={MapPinIcon}
        placeholder={
          locating
            ? t('addressFields.locating')
            : t('addressFields.streetPlaceholder')
        }
        value={parts.street}
        onChangeText={value => onPart('street', value)}
        autoComplete="street-address"
        textContentType="fullStreetAddress"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { width: '100%', gap: 12 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  locate: { fontFamily: FONTS.semiBold, fontSize: 12, lineHeight: 18 },
  manual: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 10,
    justifyContent: 'center',
  },
  manualText: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18 },
  locateError: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17 },
});
