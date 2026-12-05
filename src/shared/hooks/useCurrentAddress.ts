import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Platform } from 'react-native';

import { reverseGeocodePlace } from '@/services/maps/googleMaps';
import {
  getDevicePositionResult,
  openAppLocationSettings,
  resetIosLocationAuthCache,
} from '@/services/maps/devicePosition';
import type { PickedAddress } from '@/types';

const LOCATE_TIMEOUT_MS = 20000;
const GEOCODE_TIMEOUT_MS = 8000;
const HARD_TIMEOUT_MS = LOCATE_TIMEOUT_MS + 10_000;
/** iOS needs a beat after Settings before When-In-Use is readable. */
const SETTINGS_RESUME_MS = 700;

const logIos = (step: string, detail?: Record<string, unknown>) => {
  if (Platform.OS !== 'ios') return;
  console.log(`[location:ios] ${step}`, detail ?? '');
};

const lookupAddress = async (latitude: number, longitude: number) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEOCODE_TIMEOUT_MS);
  try {
    logIos('reverseGeocode:start', { latitude, longitude });
    const place = await reverseGeocodePlace(
      { latitude, longitude },
      controller.signal,
    );
    logIos('reverseGeocode:done', {
      ok: Boolean(place),
      pinCode: place?.pinCode,
      city: place?.city,
      state: place?.state,
    });
    return place;
  } catch (error) {
    logIos('reverseGeocode:error', {
      message: error instanceof Error ? error.message : String(error),
    });
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * GPS → reverse-geocode. Overlay via FormScreen busy={isLocating}.
 * 2nd tap must not hang (iOS auth cache + hard timeout) or fail only because
 * maximumAge was 0 (Android).
 */
export const useCurrentAddress = (
  onPicked: (picked: PickedAddress) => void,
) => {
  const { t } = useTranslation();
  const [isLocating, setIsLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const inFlight = useRef(false);
  const resumeAfterSettings = useRef(false);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onPickedRef = useRef(onPicked);
  const locateRef = useRef<() => Promise<void>>(async () => undefined);
  onPickedRef.current = onPicked;

  const clearLocateError = useCallback(() => {
    setLocateError(null);
    setPermissionDenied(false);
  }, []);

  const stopLocating = useCallback(() => {
    if (hardTimer.current) {
      clearTimeout(hardTimer.current);
      hardTimer.current = null;
    }
    inFlight.current = false;
    setIsLocating(false);
  }, []);

  const locate = useCallback(async () => {
    if (inFlight.current) {
      logIos('locate:ignored-inflight');
      return;
    }
    if (AppState.currentState !== 'active') {
      logIos('locate:ignored-background', { state: AppState.currentState });
      return;
    }
    inFlight.current = true;
    setIsLocating(true);
    setLocateError(null);
    setPermissionDenied(false);
    logIos('locate:tap', { timeoutMs: LOCATE_TIMEOUT_MS });

    hardTimer.current = setTimeout(() => {
      if (!inFlight.current) return;
      logIos('locate:hard-timeout');
      inFlight.current = false;
      setIsLocating(false);
      setLocateError(t('workerSignup.locationError'));
    }, HARD_TIMEOUT_MS);

    try {
      // Allow recent cache so a 2nd tap on the same screen does not fail/hang.
      const result = await getDevicePositionResult(LOCATE_TIMEOUT_MS, false);
      if (!inFlight.current) return;
      if (!result.ok) {
        logIos('locate:fail', { reason: result.reason });
        if (result.reason === 'denied') {
          setPermissionDenied(true);
          setLocateError(t('workerSignup.locationPermissionDenied'));
          return;
        }
        setLocateError(t('workerSignup.locationError'));
        return;
      }
      const { latitude, longitude } = result.position;
      const place = await lookupAddress(latitude, longitude);
      if (!inFlight.current) return;
      const address =
        place?.address || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
      logIos('locate:ok', {
        latitude,
        longitude,
        pinCode: place?.pinCode,
        city: place?.city,
        state: place?.state,
        usedFallbackAddress: !place?.address,
      });
      onPickedRef.current({
        address,
        lat: latitude,
        lng: longitude,
        street: place?.street,
        locality: place?.locality,
        city: place?.city,
        state: place?.state,
        pinCode: place?.pinCode,
      });
    } catch (error) {
      logIos('locate:throw', {
        message: error instanceof Error ? error.message : String(error),
      });
      setLocateError(t('workerSignup.locationError'));
    } finally {
      stopLocating();
      logIos('locate:finished');
    }
  }, [stopLocating, t]);

  locateRef.current = locate;

  const openSettings = useCallback(() => {
    logIos('openSettings:tap');
    resumeAfterSettings.current = true;
    resetIosLocationAuthCache();
    void openAppLocationSettings();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' || !resumeAfterSettings.current) return;
      resumeAfterSettings.current = false;
      resetIosLocationAuthCache();
      if (resumeTimer.current) clearTimeout(resumeTimer.current);
      logIos('settings-resume:schedule', { delayMs: SETTINGS_RESUME_MS });
      resumeTimer.current = setTimeout(() => {
        resumeTimer.current = null;
        void locateRef.current();
      }, SETTINGS_RESUME_MS);
    });
    return () => {
      sub.remove();
      if (resumeTimer.current) clearTimeout(resumeTimer.current);
      if (hardTimer.current) clearTimeout(hardTimer.current);
    };
  }, []);

  return {
    locate,
    isLocating,
    locateError,
    permissionDenied,
    clearLocateError,
    openSettings,
  };
};
