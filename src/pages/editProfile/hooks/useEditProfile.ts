import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { meApi } from '@/services/api/meApi';
import {
  composeAddress,
  EMPTY_ADDRESS_PARTS,
  partsFromSaved,
  withAddressPart,
  withPickedAddress,
  type AddressParts,
} from '@/services/maps/addressParts';
import { pinPlaceIssue } from '@/services/maps/pinLookup';
import { useProfilePhoto } from '@/services/media/useProfilePhoto';
import { useShiftAction } from '@/services/shifts/useShiftFlow';
import { useApiQuery } from '@/shared/hooks/useApiQuery';
import { useCurrentAddress } from '@/shared/hooks/useCurrentAddress';
import { initialsOf } from '@/utils/format';
import { toLocalDigits } from '@/utils/phone';

import { createEditProfileSchema, type EditProfileForm } from '../schema';

type FormState = EditProfileForm & AddressParts;

const EMPTY_FORM: FormState = {
  fullName: '',
  address: '',
  ...EMPTY_ADDRESS_PARTS,
  workTypes: [],
};

export const useEditProfile = (onSaved: () => void) => {
  const { t, i18n } = useTranslation();
  const editProfileSchema = createEditProfileSchema(t);
  const query = useApiQuery(
    () => Promise.all([meApi.profile(), meApi.workCategories()]),
    [i18n.language],
  );
  const profile = query.data?.[0];
  const worker = profile?.worker;
  const [initial, setInitial] = useState<FormState | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const { busy, run } = useShiftAction();
  const photo = useProfilePhoto(
    worker?.photo_url ?? profile?.account.photo_url,
    next => next.worker?.photo_url ?? next.account.photo_url,
    'camera',
  );

  useEffect(() => {
    if (!worker || initial) return;
    const parts = partsFromSaved(worker.address_text || worker.locality, worker);
    const loaded = {
      fullName: worker.full_name,
      ...parts,
      address: composeAddress(parts) || worker.address_text || worker.locality || '',
      workTypes: worker.category_slugs,
    };
    setInitial(loaded);
    setForm(loaded);
  }, [worker, initial]);

  const update = <K extends keyof EditProfileForm>(
    key: K,
    value: EditProfileForm[K],
  ) => setForm(prev => ({ ...prev, [key]: value }));

  const currentAddress = useCurrentAddress(picked => {
    setForm(current => withPickedAddress(current, picked));
    setCoords({ lat: picked.lat, lng: picked.lng });
  });
  const { clearLocateError } = currentAddress;

  const parsed = editProfileSchema.safeParse(form);
  const placeIssue = pinPlaceIssue(form);
  const addressError = placeIssue
    ? t(placeIssue === 'pin' ? 'addressFields.pinRequired' : 'addressFields.pinLookup')
    : '';
  const isDirty =
    initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  return {
    isLoading: query.isLoading,
    loadError: query.error,
    form,
    initials: initialsOf(form.fullName || worker?.full_name || ''),
    phone: toLocalDigits(worker?.phone ?? profile?.account.phone ?? ''),
    workTypeOptions: query.data?.[1] ?? [],
    busy,
    addressError,
    canSave: parsed.success && !placeIssue && isDirty && !busy,
    setFullName: (v: string) => update('fullName', v),
    setPart: (key: keyof AddressParts, value: string) => {
      clearLocateError();
      setForm(current => withAddressPart(current, key, value));
    },
    enterManually: () => {
      clearLocateError();
      setCoords(null);
    },
    toggleWorkType: (id: string) =>
      update(
        'workTypes',
        form.workTypes.includes(id)
          ? form.workTypes.filter(w => w !== id)
          : [...form.workTypes, id],
      ),
    ...currentAddress,
    ...photo,
    save: () => {
      if (!parsed.success || pinPlaceIssue(form)) return;
      run(
        () =>
          meApi.updateProfile({
            full_name: parsed.data.fullName,
            address_text: parsed.data.address,
            locality: form.locality.trim() || null,
            city: form.city.trim() || null,
            state: form.state.trim() || null,
            pin_code: form.pinCode.trim() || null,
            category_slugs: parsed.data.workTypes,
            ...(coords ? { latitude: coords.lat, longitude: coords.lng } : {}),
          }),
        onSaved,
        t('editProfile.saveFailed'),
      );
    },
  };
};
