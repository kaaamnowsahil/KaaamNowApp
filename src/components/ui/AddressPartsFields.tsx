import { useEffect, useRef, useState, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text } from 'react-native';

import MapPinIcon from '@/assets/figma/map-pin.svg';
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
  error?: string;
  onBlurStreet?: () => void;
};

export const AddressPartsFields: FC<AddressPartsFieldsProps> = ({
  parts,
  onPart,
  onLocate,
  onManual,
  locating,
  error,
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
    <>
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
      <Pressable onPress={onManual} style={styles.manual}>
        <Text style={[styles.manualText, { color: colors.primary }]}>
          {t('addressFields.manual')}
        </Text>
      </Pressable>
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
        placeholder={t('addressFields.streetPlaceholder')}
        value={parts.street}
        onChangeText={value => onPart('street', value)}
        autoComplete="street-address"
        textContentType="fullStreetAddress"
        action={{
          label: locating ? t('addressFields.locating') : t('addressFields.useCurrent'),
          onPress: locating ? undefined : onLocate,
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  manual: { alignSelf: 'flex-start', marginTop: -8 },
  manualText: { fontSize: 14, fontWeight: '600' },
});
