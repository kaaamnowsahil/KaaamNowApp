import Geolocation from '@react-native-community/geolocation';
import { Linking, PermissionsAndroid, Platform } from 'react-native';

export type DevicePosition = { latitude: number; longitude: number };

export type DevicePositionFailure = 'denied' | 'unavailable';

export type DevicePositionResult =
  | { ok: true; position: DevicePosition }
  | { ok: false; reason: DevicePositionFailure };

const logIos = (step: string, detail?: Record<string, unknown>) => {
  if (Platform.OS !== 'ios') return;
  console.log(`[location:ios] ${step}`, detail ?? '');
};

/** null = unknown, true/false = last requestAuthorization outcome. */
let iosAuthCache: boolean | null = null;

/** Clear after Open Settings so the next locate re-checks permission. */
export const resetIosLocationAuthCache = () => {
  iosAuthCache = null;
  logIos('requestAuthorization:cache-reset');
};

// Android: fused Play Services. iOS: When In Use + system permission prompt.
Geolocation.setRNConfiguration({
  skipPermissionRequests: false,
  authorizationLevel: 'whenInUse',
  ...(Platform.OS === 'android' ? { locationProvider: 'playServices' as const } : {}),
});

/** Android 12+ lets the user grant only "Approximate" (coarse); that is enough here. */
const hasAndroidPermission = async (): Promise<boolean> => {
  const { ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION } = PermissionsAndroid.PERMISSIONS;
  const result = await PermissionsAndroid.requestMultiple([
    ACCESS_FINE_LOCATION,
    ACCESS_COARSE_LOCATION,
  ]);
  return [ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION].some(
    permission => result[permission] === PermissionsAndroid.RESULTS.GRANTED,
  );
};

/**
 * iOS requestAuthorization often never callbacks on the 2nd+ call while already
 * granted — that hung the signup overlay. Cache grant; timeout then try GPS.
 */
const ensureIosAuthorization = (): Promise<boolean> => {
  if (iosAuthCache === true) {
    logIos('requestAuthorization:skip-cached-granted');
    return Promise.resolve(true);
  }
  return new Promise(resolve => {
    let settled = false;
    const done = (ok: boolean, via: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      iosAuthCache = ok;
      logIos(`requestAuthorization:${via}`, { ok });
      resolve(ok);
    };
    logIos('requestAuthorization:start');
    const timer = setTimeout(() => {
      // Hang = already decided; proceed to getCurrentPosition instead of spinning forever.
      done(true, 'timeout-proceed');
    }, 4000);
    Geolocation.requestAuthorization(
      () => done(true, 'granted'),
      error => {
        logIos('requestAuthorization:denied', {
          code: error?.code,
          message: error?.message,
        });
        done(false, 'denied');
      },
    );
  });
};

const requestFix = (
  enableHighAccuracy: boolean,
  timeoutMs: number,
  maximumAge: number,
): Promise<DevicePositionResult> =>
  new Promise(resolve => {
    const label = enableHighAccuracy ? 'high' : 'low';
    let settled = false;
    const finish = (result: DevicePositionResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      resolve(result);
    };
    logIos('getCurrentPosition:start', {
      accuracy: label,
      timeoutMs,
      maximumAge,
    });
    const watchdog = setTimeout(() => {
      logIos('getCurrentPosition:watchdog', { accuracy: label, timeoutMs });
      finish({ ok: false, reason: 'unavailable' });
    }, timeoutMs + 2000);
    Geolocation.getCurrentPosition(
      position => {
        logIos('getCurrentPosition:ok', {
          accuracy: label,
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyM: position.coords.accuracy,
        });
        finish({
          ok: true,
          position: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          },
        });
      },
      error => {
        // code: 1=PERMISSION_DENIED, 2=POSITION_UNAVAILABLE, 3=TIMEOUT
        const reason: DevicePositionFailure =
          error?.code === 1 ? 'denied' : 'unavailable';
        logIos('getCurrentPosition:error', {
          accuracy: label,
          code: error?.code,
          message: error?.message,
          reason,
        });
        finish({ ok: false, reason });
      },
      { enableHighAccuracy, timeout: timeoutMs, maximumAge },
    );
  });

/**
 * Full result including denied vs unavailable. Prefer this when the UI must
 * show a Settings / permission message.
 */
export const getDevicePositionResult = async (
  timeoutMs = 12000,
  fresh = false,
): Promise<DevicePositionResult> => {
  logIos('getDevicePosition:start', { timeoutMs, fresh, platform: Platform.OS });
  try {
    if (Platform.OS === 'android') {
      if (!(await hasAndroidPermission())) {
        return { ok: false, reason: 'denied' };
      }
    } else if (Platform.OS === 'ios') {
      if (!(await ensureIosAuthorization())) {
        return { ok: false, reason: 'denied' };
      }
    }
  } catch (error) {
    logIos('getDevicePosition:permission-throw', {
      message: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, reason: 'unavailable' };
  }

  // Prefer a recent cache on re-tap (fresh:false). First quick try allows 60s age;
  // high-accuracy follow-up uses 0 when fresh so a second tap still can refresh.
  const quickAge = fresh ? 15_000 : 60_000;
  const highAge = fresh ? 0 : 60_000;
  const quickMs = Math.min(5000, Math.round(timeoutMs / 2));
  const low = await requestFix(false, quickMs, quickAge);
  if (low.ok) {
    logIos('getDevicePosition:done', { via: 'low', ...low.position });
    return low;
  }
  if (low.reason === 'denied') {
    logIos('getDevicePosition:done', { via: null, reason: 'denied' });
    return low;
  }

  const high = await requestFix(
    true,
    Math.max(timeoutMs - quickMs, 3000),
    highAge,
  );
  logIos(
    'getDevicePosition:done',
    high.ok ? { via: 'high', ...high.position } : { via: null, reason: high.reason },
  );
  return high;
};

/**
 * Resolves null when permission is denied or no fix arrives in time. Tries a quick
 * network/cached fix first, then GPS, within roughly `timeoutMs` overall.
 */
export const getDevicePosition = async (
  timeoutMs = 12000,
  fresh = false,
): Promise<DevicePosition | null> => {
  const result = await getDevicePositionResult(timeoutMs, fresh);
  return result.ok ? result.position : null;
};

/** Opens iOS/Android Settings so the user can re-enable Location for KaaamNow. */
export const openAppLocationSettings = () => {
  logIos('openSettings');
  resetIosLocationAuthCache();
  return Linking.openSettings();
};
