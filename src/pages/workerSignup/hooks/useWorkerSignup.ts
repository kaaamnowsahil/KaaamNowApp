import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { PickedImage } from '@/services/api/meApi';
import {
  type GeoPoint,
  useOnboardingStore,
} from '@/services/onboarding/useOnboardingStore';
import { useCurrentAddress } from '@/shared/hooks/useCurrentAddress';
import {
  AuthApiError,
  checkPhoneForSignup,
  sendOtp,
  type OtpSendResponse,
  loadWorkerSignupOptions,
} from '@/services/auth';
import type { SignupOption } from '@/services/auth/signupCatalogApi';
import {
  EMPTY_ADDRESS_PARTS,
  withAddressPart,
  withPickedAddress,
  type AddressParts,
} from '@/services/maps/addressParts';
import { takeSelfie } from '@/services/media/pickImage';
import { pinPlaceIssue } from '@/services/maps/pinLookup';
import { toE164India, toLocalDigits } from '@/utils/phone';
import { fieldErrors } from '@/utils/validation';

import { createWorkerSignupSchema, type WorkerSignupForm } from '../schema';

type SignupForm = WorkerSignupForm & AddressParts;

const EMPTY: SignupForm = {
  fullName: '',
  phone: '',
  email: '',
  age: '',
  address: '',
  ...EMPTY_ADDRESS_PARTS,
  workTypes: [],
  password: '',
  confirmPassword: '',
};

export const useWorkerSignup = (
  onDone: (phoneE164: string, sent: OtpSendResponse) => void,
) => {
  const { t } = useTranslation();
  const workerSignupSchema = createWorkerSignupSchema(t);
  const setWorker = useOnboardingStore(s => s.setWorker);
  const [form, setForm] = useState<SignupForm>(EMPTY);
  const [location, setLocation] = useState<GeoPoint | undefined>();
  const [selfie, setSelfie] = useState<PickedImage | null>(null);
  const [selfieError, setSelfieError] = useState('');
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof WorkerSignupForm, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [workTypeOptions, setWorkTypeOptions] = useState<SignupOption[]>([]);
  const [catalogError, setCatalogError] = useState('');
  const [catalogReady, setCatalogReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadWorkerSignupOptions()
      .then(options => {
        if (active) setWorkTypeOptions(options);
      })
      .catch(error => {
        if (active) {
          setCatalogError(
            error instanceof AuthApiError ? error.message : t('errors.generic'),
          );
        }
      })
      .finally(() => {
        if (active) setCatalogReady(true);
      });
    return () => {
      active = false;
    };
  }, [t]);
  const update = <K extends keyof SignupForm>(
    key: K,
    value: SignupForm[K],
  ) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setServerErrors(prev => ({ ...prev, [key]: '' }));
  };

  const parsedForm = workerSignupSchema.safeParse(form);
  const schemaErrors = parsedForm.success ? {} : fieldErrors(parsedForm.error);
  const errors: Record<string, string> = {};
  for (const key of Object.keys(EMPTY) as (keyof WorkerSignupForm)[]) {
    const message =
      serverErrors[key] || (submitted || touched[key] ? schemaErrors[key] : '');
    if (message) errors[key] = message;
  }
  if (submitted || touched.address) {
    const placeIssue = pinPlaceIssue(form);
    if (placeIssue) {
      errors.address = t(placeIssue === 'pin' ? 'addressFields.pinRequired' : 'addressFields.pinLookup');
    }
  }

  const currentAddress = useCurrentAddress(picked => {
    setForm(current => withPickedAddress(current, picked));
    setLocation({ lat: picked.lat, lng: picked.lng });
  });
  const { clearLocateError } = currentAddress;

  const captureSelfie = async () => {
    setSelfieError('');
    try {
      const image = await takeSelfie();
      if (image) setSelfie(image);
    } catch {
      setSelfieError(t('auth.selfieCameraError'));
    }
  };

  const submit = async () => {
    setSubmitted(true);
    const parsed = parsedForm;
    if (!selfie) {
      setSelfieError(t('auth.selfieRequired'));
    }
    if (!parsed.success || !selfie || busy || pinPlaceIssue(form)) {
      return;
    }
    const phone = toE164India(parsed.data.phone) as string;
    setBusy(true);
    let sent: OtpSendResponse;
    try {
      await checkPhoneForSignup(phone);
      sent = await sendOtp(phone, 'sign_up', 'worker');
    } catch (cause) {
      setBusy(false);
      setServerErrors(prev => ({
        ...prev,
        phone: cause instanceof Error ? cause.message : t('errors.generic'),
      }));
      return;
    }
    setWorker({
      fullName: parsed.data.fullName,
      phone,
      email: parsed.data.email || undefined,
      age: Number(parsed.data.age),
      address: parsed.data.address,
      locality: form.locality.trim() || undefined,
      city: form.city.trim() || undefined,
      state: form.state.trim() || undefined,
      pinCode: form.pinCode.trim() || undefined,
      location,
      workTypes: parsed.data.workTypes,
      password: parsed.data.password,
      selfie,
    });
    setBusy(false);
    onDone(phone, sent);
  };

  return {
    form,
    errors,
    busy,
    selfie,
    selfieError: submitted && !selfie ? t('auth.selfieRequired') : selfieError,
    captureSelfie,
    canSubmit: catalogReady && workTypeOptions.length > 0,
    touch: (key: keyof WorkerSignupForm) =>
      setTouched(prev => ({ ...prev, [key]: true })),
    catalogError,
    catalogLoading: !catalogReady,
    setFullName: (v: string) => update('fullName', v),
    setPhone: (v: string) => update('phone', toLocalDigits(v)),
    setEmail: (v: string) => update('email', v.trim()),
    setPassword: (v: string) => update('password', v),
    setConfirmPassword: (v: string) => update('confirmPassword', v),
    setAge: (v: string) => update('age', v.replace(/\D/g, '').slice(0, 2)),
    setPart: (key: keyof AddressParts, value: string) => {
      clearLocateError();
      setForm(current => withAddressPart(current, key, value));
    },
    enterManually: () => {
      clearLocateError();
      setLocation(undefined);
    },
    toggleWorkType: (id: string) => {
      setTouched(prev => ({ ...prev, workTypes: true }));
      update(
        'workTypes',
        form.workTypes.includes(id)
          ? form.workTypes.filter(w => w !== id)
          : [...form.workTypes, id],
      );
    },
    workTypeOptions,
    ...currentAddress,
    submit,
  };
};
