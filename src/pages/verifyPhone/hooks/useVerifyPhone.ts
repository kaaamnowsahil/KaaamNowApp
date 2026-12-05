import { useCallback, useEffect, useState } from 'react';

import {
  AuthApiError,
  completeSignup,
  confirmOtherDevice,
  otherDeviceTicket,
  sendOtp,
  type OtpSendResponse,
} from '@/services/auth/authApi';
import { useAuthStore } from '@/services/auth/useAuthStore';
import { meApi } from '@/services/api/meApi';
import { usePreferencesStore } from '@/services/config/usePreferencesStore';
import { tr } from '@/services/i18n/tr';
import {
  useOnboardingStore,
  type UserRole,
} from '@/services/onboarding/useOnboardingStore';
import { OTP_LENGTH } from '../constants';

function responseRole(
  activeRole: string | null,
  roles: string[],
  fallback: UserRole,
): UserRole {
  if (activeRole === 'worker' || activeRole === 'business') return activeRole;
  return (
    (roles.find(value => value === 'worker' || value === 'business') as
      | UserRole
      | undefined) ?? fallback
  );
}

/** `sent` holds the timers of the OTP the sign-up screen already sent. */
export const useVerifyPhone = (
  phone: string,
  sent: {
    expiresInSeconds: number;
    resendAfterSeconds: number;
    deliveryChannel: string;
    senderName?: string | null;
  },
) => {
  const [code, setCodeRaw] = useState('');
  const [sentAt] = useState(() => Date.now());
  const [expiresAt, setExpiresAt] = useState(
    sentAt + sent.expiresInSeconds * 1000,
  );
  const [resendAt, setResendAt] = useState(
    sentAt + sent.resendAfterSeconds * 1000,
  );
  const [now, setNow] = useState(sentAt);
  const [busy, setBusy] = useState(false);
  const [otpSent, setOtpSent] = useState(true);
  const [delivery, setDelivery] = useState<
    Pick<OtpSendResponse, 'delivery_channel' | 'sender_name'>
  >({
    delivery_channel: sent.deliveryChannel,
    sender_name: sent.senderName,
  });
  const [error, setError] = useState('');
  const signIn = useAuthStore(s => s.signIn);
  const signupRole = useOnboardingStore(s => s.role);
  const worker = useOnboardingStore(s => s.worker);
  const business = useOnboardingStore(s => s.business);
  const clearSignup = useOnboardingStore(s => s.clearSignup);
  const language = usePreferencesStore(s => s.language);
  const expiresIn = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const requestCode = useCallback(async () => {
    if (!signupRole) {
      setError(tr('verifyPhone.signupMissing'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const resent = await sendOtp(phone, 'sign_up', signupRole);
      const resentAt = Date.now();
      setExpiresAt(resentAt + resent.expires_in_seconds * 1000);
      setResendAt(resentAt + resent.resend_after_seconds * 1000);
      setNow(resentAt);
      setDelivery(resent);
      setOtpSent(true);
      setCodeRaw('');
    } catch (cause) {
      setError(
        cause instanceof AuthApiError
          ? cause.message
          : cause instanceof Error
          ? cause.message
          : tr('verifyPhone.sendFailed'),
      );
    } finally {
      setBusy(false);
    }
  }, [phone, signupRole]);

  const [otherDevice, setOtherDevice] = useState<string | null>(null);
  const setCode = (value: string) =>
    setCodeRaw(value.replace(/\D/g, '').slice(0, OTP_LENGTH));

  const finishSignIn = async (
    response: Awaited<ReturnType<typeof completeSignup>>,
  ) => {
    if (!signupRole) return;
    const selfie =
      signupRole === 'worker' ? worker?.selfie : business?.selfie;
    await signIn({
      phone,
      role: responseRole(response.me.active_role, response.me.roles, signupRole),
      tokens: response.tokens,
    });
    if (selfie) {
      await meApi.uploadSelfie(selfie).catch(() => undefined);
    }
    clearSignup();
  };

  const replaceOtherDevice = async () => {
    if (!otherDevice) return;
    setBusy(true);
    setError('');
    try {
      await finishSignIn(await confirmOtherDevice(otherDevice));
      setOtherDevice(null);
    } catch (cause) {
      setOtherDevice(null);
      setError(cause instanceof AuthApiError ? cause.message : tr('verifyPhone.signupFailed'));
    } finally {
      setBusy(false);
    }
  };

  const onVerify = async () => {
    if (!signupRole || !otpSent) return;
    if (
      (signupRole === 'worker' && !worker) ||
      (signupRole === 'business' && !business)
    ) {
      setError(tr('verifyPhone.signupMissing'));
      return;
    }
    const signupPassword =
      signupRole === 'worker' ? worker?.password : business?.password;
    if (!signupPassword) {
      setError(tr('verifyPhone.signupMissing'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await completeSignup({
        phone,
        code,
        password: signupPassword,
        role: signupRole,
        languageCode: language.id,
        worker,
        business,
      });
      const ticket = otherDeviceTicket(response);
      if (ticket) {
        setOtherDevice(ticket);
        return;
      }
      await finishSignIn(response);
    } catch (cause) {
      setError(
        cause instanceof AuthApiError
          ? cause.message
          : cause instanceof Error
          ? cause.message
          : tr('verifyPhone.signupFailed'),
      );
    } finally {
      setBusy(false);
    }
  };

  return {
    code,
    setCode,
    expiresIn,
    resendIn,
    onResend: requestCode,
    onVerify,
    busy,
    otpSent,
    delivery,
    error,
    canSubmit: otpSent && code.length === OTP_LENGTH && expiresIn > 0 && !busy,
    otherDevice,
    keepOtherDevice: () => {
      setOtherDevice(null);
      setError(tr('auth.otherDeviceKept'));
    },
    replaceOtherDevice,
  };
};
