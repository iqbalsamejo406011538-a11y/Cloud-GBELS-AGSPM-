import { useCallback, useEffect, useRef, useState } from 'react';
import { InstitutionalSettings } from '../types';

export const SCHOOL_GEOFENCE_RADIUS_FEET = 100;
export const FEET_PER_METER = 3.280839895;
export const SCHOOL_GEOFENCE_RADIUS_METERS = SCHOOL_GEOFENCE_RADIUS_FEET / FEET_PER_METER;
export const MAX_CONFIDENT_GPS_ACCURACY_METERS = 800; // Suppress only extreme >800m IP/cell jumps when overlapping school
export const SCHOOL_LOCATION_UPDATED_EVENT = 'gbels-school-location-updated';
const LAST_FIX_STORAGE_KEY = 'gbels_last_gps_fix_v1';
const ONLINE_CACHE_MAX_AGE_MS = 3 * 60 * 1000;
const OFFLINE_CACHE_MAX_AGE_MS = 20 * 60 * 1000; // Preserve recent offline GNSS fix across momentary signal shadows/app reopen

export type GeofenceStatus =
  | 'acquiring'
  | 'inside'
  | 'outside'
  | 'low_accuracy'
  | 'permission_denied'
  | 'unavailable'
  | 'no_school_location';

export type LocationPermissionState =
  | 'unknown'
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'blocked_policy';

export interface GeofenceState {
  status: GeofenceStatus;
  permissionState: LocationPermissionState;
  isOffline: boolean;
  isBlockedByPolicy: boolean;
  isOutsideRadius: boolean;
  isLowAccuracy: boolean;
  distanceMeters: number | null;
  distanceFeet: number | null;
  accuracyMeters: number | null;
  accuracyFeet: number | null;
  currentLat: number | null;
  currentLng: number | null;
  schoolLat: number | null;
  schoolLng: number | null;
  radiusFeet: number;
  radiusMeters: number;
  lastUpdatedAt: string | null;
  isFromCachedFix: boolean;
  errorCode: number | null;
  errorMessage: string | null;
}

/**
 * Exact Haversine distance in meters between two WGS84 coordinates.
 * Pure math — works 100% offline with zero network calls.
 */
export function computeDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000; // Earth mean radius in meters
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function metersToFeet(meters: number): number {
  return meters * FEET_PER_METER;
}

/**
 * Strictly parses the SAVED School Location stored inside app settings (never device GPS).
 */
export function parseSchoolCoordinates(
  settings?: InstitutionalSettings | null
): { lat: number; lng: number } | null {
  let rawLat = settings?.latitude;
  let rawLng = settings?.longitude;

  if ((rawLat === undefined || rawLng === undefined) && typeof window !== 'undefined') {
    try {
      const savedRaw =
        window.localStorage.getItem('gbels_settings_v2') ||
        window.localStorage.getItem('gbels_locked_user_settings');
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        rawLat = rawLat ?? parsed?.latitude;
        rawLng = rawLng ?? parsed?.longitude;
      }
    } catch {
      // Ignore storage parse error
    }
  }

  const trimmedLat = String(rawLat ?? '').trim();
  const trimmedLng = String(rawLng ?? '').trim();
  if (!trimmedLat || !trimmedLng) return null;

  const lat = parseFloat(trimmedLat);
  const lng = parseFloat(trimmedLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

interface StoredGpsFix {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  updatedAt: string;
}

function getCurrentOfflineFlag(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.onLine === false;
}

function readCachedFix(): StoredGpsFix | null {
  try {
    const raw = window.localStorage.getItem(LAST_FIX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
      const ageMs = Date.now() - new Date(parsed.updatedAt).getTime();
      const acc = typeof parsed.accuracyMeters === 'number' ? parsed.accuracyMeters : null;
      const maxAge = getCurrentOfflineFlag() ? OFFLINE_CACHE_MAX_AGE_MS : ONLINE_CACHE_MAX_AGE_MS;
      if (
        Number.isFinite(ageMs) &&
        ageMs >= 0 &&
        ageMs < maxAge &&
        (acc === null || acc <= 250)
      ) {
        return parsed as StoredGpsFix;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function saveCachedFix(fix: StoredGpsFix) {
  try {
    if (fix.accuracyMeters !== null && fix.accuracyMeters > 250) {
      return;
    }
    window.localStorage.setItem(LAST_FIX_STORAGE_KEY, JSON.stringify(fix));
  } catch {
    // Ignore storage errors
  }
}

export function useSchoolGeofence(
  settings?: InstitutionalSettings | null,
  radiusFeet = SCHOOL_GEOFENCE_RADIUS_FEET,
  enabled = true
) {
  const radiusMeters = radiusFeet / FEET_PER_METER;
  const schoolCoords = parseSchoolCoordinates(settings);
  const schoolLat = schoolCoords?.lat ?? null;
  const schoolLng = schoolCoords?.lng ?? null;

  const latestDeviceFixRef = useRef<{
    lat: number;
    lng: number;
    accuracyMeters: number | null;
    updatedAt: string;
    isFromCachedFix: boolean;
  } | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastLiveTickRef = useRef<number>(0);
  const mountTimestampRef = useRef<number>(Date.now());

  const evaluatePosition = useCallback(
    (
      lat: number,
      lng: number,
      accuracyMeters: number | null,
      updatedAt: string,
      isFromCachedFix: boolean,
      overrideSchool?: { lat: number; lng: number } | null
    ): GeofenceState => {
      const targetLat = overrideSchool ? overrideSchool.lat : schoolLat;
      const targetLng = overrideSchool ? overrideSchool.lng : schoolLng;
      const accFeet = accuracyMeters !== null ? Math.round(metersToFeet(accuracyMeters)) : null;
      const isOffline = getCurrentOfflineFlag();

      if (targetLat === null || targetLng === null) {
        return {
          status: 'no_school_location',
          permissionState: 'granted',
          isOffline,
          isBlockedByPolicy: false,
          isOutsideRadius: false,
          isLowAccuracy: false,
          distanceMeters: null,
          distanceFeet: null,
          accuracyMeters,
          accuracyFeet: accFeet,
          currentLat: lat,
          currentLng: lng,
          schoolLat: null,
          schoolLng: null,
          radiusFeet,
          radiusMeters,
          lastUpdatedAt: updatedAt,
          isFromCachedFix,
          errorCode: null,
          errorMessage: 'Saved school coordinates are not configured in Settings.'
        };
      }

      // Straight-line Haversine distance strictly between device GPS and SAVED app school coordinates
      const distMeters = computeDistanceMeters(lat, lng, targetLat, targetLng);
      const distFeet = metersToFeet(distMeters);

      // Only suppress alert on extreme cell-tower/IP jumps (>800m accuracy) whose error circle overlaps school
      const isExtremeCoarseOverlapping =
        accuracyMeters !== null &&
        accuracyMeters > MAX_CONFIDENT_GPS_ACCURACY_METERS &&
        distMeters - accuracyMeters <= radiusMeters;

      if (isExtremeCoarseOverlapping) {
        return {
          status: 'low_accuracy',
          permissionState: 'granted',
          isOffline,
          isBlockedByPolicy: false,
          isOutsideRadius: false,
          isLowAccuracy: true,
          distanceMeters: distMeters,
          distanceFeet: distFeet,
          accuracyMeters,
          accuracyFeet: accFeet,
          currentLat: lat,
          currentLng: lng,
          schoolLat: targetLat,
          schoolLng: targetLng,
          radiusFeet,
          radiusMeters,
          lastUpdatedAt: updatedAt,
          isFromCachedFix,
          errorCode: null,
          errorMessage: `Device returned Approximate location (±${(accFeet || 0).toLocaleString()} ft accuracy). Locking onto precise satellite GPS...`
        };
      }

      // Small indoor GNSS jitter buffer (capped at 8m / ~26ft) only when accuracy is good (<= 50m)
      const indoorMarginMeters =
        accuracyMeters !== null && accuracyMeters <= 50
          ? Math.min(accuracyMeters * 0.3, 8)
          : 0;
      const isOutside = distMeters > radiusMeters + indoorMarginMeters;

      return {
        status: isOutside ? 'outside' : 'inside',
        permissionState: 'granted',
        isOffline,
        isBlockedByPolicy: false,
        isOutsideRadius: isOutside,
        isLowAccuracy: false,
        distanceMeters: distMeters,
        distanceFeet: distFeet,
        accuracyMeters,
        accuracyFeet: accFeet,
        currentLat: lat,
        currentLng: lng,
        schoolLat: targetLat,
        schoolLng: targetLng,
        radiusFeet,
        radiusMeters,
        lastUpdatedAt: updatedAt,
        isFromCachedFix,
        errorCode: null,
        errorMessage: null
      };
    },
    [schoolLat, schoolLng, radiusFeet, radiusMeters]
  );

  const [state, setState] = useState<GeofenceState>(() => {
    const isOffline = getCurrentOfflineFlag();
    if (schoolLat === null || schoolLng === null) {
      return {
        status: 'no_school_location',
        permissionState: 'unknown',
        isOffline,
        isBlockedByPolicy: false,
        isOutsideRadius: false,
        isLowAccuracy: false,
        distanceMeters: null,
        distanceFeet: null,
        accuracyMeters: null,
        accuracyFeet: null,
        currentLat: null,
        currentLng: null,
        schoolLat: null,
        schoolLng: null,
        radiusFeet,
        radiusMeters,
        lastUpdatedAt: null,
        isFromCachedFix: false,
        errorCode: null,
        errorMessage: 'Saved school coordinates are not set in Settings.'
      };
    }

    const cached = typeof window !== 'undefined' ? readCachedFix() : null;
    if (cached) {
      latestDeviceFixRef.current = { ...cached, isFromCachedFix: true };
      return evaluatePosition(cached.lat, cached.lng, cached.accuracyMeters, cached.updatedAt, true);
    }

    return {
      status: 'acquiring',
      permissionState: 'unknown',
      isOffline,
      isBlockedByPolicy: false,
      isOutsideRadius: false,
      isLowAccuracy: false,
      distanceMeters: null,
      distanceFeet: null,
      accuracyMeters: null,
      accuracyFeet: null,
      currentLat: null,
      currentLng: null,
      schoolLat,
      schoolLng,
      radiusFeet,
      radiusMeters,
      lastUpdatedAt: null,
      isFromCachedFix: false,
      errorCode: null,
      errorMessage: null
    };
  });

  const handleSuccess = useCallback(
    (pos: GeolocationPosition) => {
      const { latitude, longitude, accuracy } = pos.coords;
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const acc = typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : null;

      // Never let a coarse fallback jump overwrite a recent higher-accuracy live GPS lock
      const prev = latestDeviceFixRef.current;
      if (
        prev &&
        !prev.isFromCachedFix &&
        prev.accuracyMeters !== null &&
        prev.accuracyMeters <= 80 &&
        acc !== null &&
        acc > Math.max(150, prev.accuracyMeters * 2.5) &&
        nowMs - Date.parse(prev.updatedAt) < 35000
      ) {
        return;
      }

      lastLiveTickRef.current = nowMs;
      const fix = { lat: latitude, lng: longitude, accuracyMeters: acc, updatedAt: nowIso };
      latestDeviceFixRef.current = { ...fix, isFromCachedFix: false };
      saveCachedFix(fix);
      setState(evaluatePosition(latitude, longitude, acc, nowIso, false));
    },
    [evaluatePosition]
  );

  const handleError = useCallback((err: GeolocationPositionError) => {
    const rawMsg = String(err.message || '');
    const isPolicyBlock = /permissions policy|disabled in this document|feature policy/i.test(rawMsg);
    const isDenied = err.code === 1 || isPolicyBlock;
    const isOffline = getCurrentOfflineFlag();
    const permState: LocationPermissionState = isPolicyBlock
      ? 'blocked_policy'
      : isDenied
      ? 'denied'
      : 'unknown';

    const elapsedSinceMount = Date.now() - mountTimestampRef.current;
    // When offline, pure GNSS satellite locks legitimately take 20-55s before first fix.
    // Never panic or mark 'unavailable' on a temporary timeout while still acquiring offline!
    const isTemporaryOfflineLock = !isDenied && (err.code === 3 || (isOffline && err.code === 2 && elapsedSinceMount < 55000));

    setState(prev => {
      const nextStatus: GeofenceStatus = isDenied
        ? 'permission_denied'
        : prev.currentLat !== null
        ? prev.status
        : isTemporaryOfflineLock
        ? 'acquiring'
        : 'unavailable';

      return {
        ...prev,
        isOffline,
        status: nextStatus,
        permissionState: isDenied ? permState : prev.permissionState,
        isBlockedByPolicy: isPolicyBlock,
        errorCode: err.code,
        errorMessage: isPolicyBlock
          ? 'Location access is blocked by the browser frame policy. Refresh the app or open the standalone link to grant Location access.'
          : isDenied
          ? 'Location permission is blocked. Tap Allow Location in your browser/phone Site Settings (choose Precise Location).'
          : isTemporaryOfflineLock
          ? isOffline
            ? 'Locking onto offline GPS satellites (no internet needed — keep phone Location ON, step near window or outdoors for faster lock)...'
            : 'Locking onto precise GPS satellites...'
          : err.code === 2
          ? 'Device GPS signal unavailable. Turn ON your phone Location/GPS toggle and step near open sky.'
          : err.code === 3
          ? 'Satellite GPS lock is taking longer indoors. Move near a window or outdoors so offline GPS can lock.'
          : rawMsg || 'Waiting for live device GPS signal...'
      };
    });
  }, []);

  const stopWatcher = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const startContinuousWatch = useCallback(
    (forceRestart = false) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setState(prev => ({
          ...prev,
          isOffline: getCurrentOfflineFlag(),
          status: 'unavailable',
          errorMessage: 'Device GPS geolocation is not supported on this browser.'
        }));
        return;
      }

      if (forceRestart) {
        stopWatcher();
      }

      // Single continuous high-accuracy GNSS watcher tuned for instant boundary updates & offline satellite locks
      if (watchIdRef.current === null) {
        watchIdRef.current = navigator.geolocation.watchPosition(handleSuccess, handleError, {
          enableHighAccuracy: true,
          maximumAge: 2000,
          timeout: 60000
        });
      }

      // Warm-up reads ONLY when we don't have a fresh live fix yet — tries both fast OS fused fix & precise GNSS fix without canceling watchPosition
      if (!latestDeviceFixRef.current || latestDeviceFixRef.current.isFromCachedFix) {
        navigator.geolocation.getCurrentPosition(
          handleSuccess,
          () => {
            // Silent ignore — high-accuracy watchPosition continues running
          },
          {
            enableHighAccuracy: false,
            maximumAge: 30000,
            timeout: 8000
          }
        );
        navigator.geolocation.getCurrentPosition(
          handleSuccess,
          () => {
            // Silent ignore — watchPosition handles final diagnostics
          },
          {
            enableHighAccuracy: true,
            maximumAge: 10000,
            timeout: 45000
          }
        );
      }
    },
    [handleSuccess, handleError, stopWatcher]
  );

  // User-gesture friendly explicit location trigger (works offline & online for iOS Safari / Android)
  const refreshNow = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setState(prev => ({
        ...prev,
        isOffline: getCurrentOfflineFlag(),
        status: 'unavailable',
        errorMessage: 'Device GPS geolocation is not supported on this browser.'
      }));
      return;
    }

    mountTimestampRef.current = Date.now();
    setState(prev => ({
      ...prev,
      isOffline: getCurrentOfflineFlag(),
      status: prev.currentLat === null ? 'acquiring' : prev.status,
      errorMessage: null
    }));

    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 45000
    });

    startContinuousWatch(true);
  }, [handleSuccess, handleError, startContinuousWatch]);

  // Query & watch browser Permissions API so granting permission immediately starts GPS without page reload
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('permissions' in navigator)) return;
    let permStatus: PermissionStatus | null = null;
    let cancelled = false;

    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then(status => {
        if (cancelled) return;
        permStatus = status;

        const syncPerm = () => {
          if (status.state === 'granted') {
            setState(prev => ({ ...prev, permissionState: 'granted', isBlockedByPolicy: false }));
            startContinuousWatch(false);
          } else if (status.state === 'prompt') {
            setState(prev => ({
              ...prev,
              permissionState: prev.isBlockedByPolicy ? 'blocked_policy' : 'prompt'
            }));
          } else if (status.state === 'denied') {
            setState(prev => ({
              ...prev,
              permissionState: prev.isBlockedByPolicy ? 'blocked_policy' : 'denied',
              status: prev.currentLat !== null ? prev.status : 'permission_denied',
              errorMessage:
                prev.errorMessage ||
                'Location permission is blocked. Allow Precise Location in browser/phone Site Settings.'
            }));
          }
        };

        syncPerm();
        status.onchange = syncPerm;
      })
      .catch(() => {
        // Older Safari/WebView browsers don't support permissions.query for geolocation
      });

    return () => {
      cancelled = true;
      if (permStatus) {
        permStatus.onchange = null;
      }
    };
  }, [startContinuousWatch]);

  // Immediately re-anchor 100-ft radius whenever saved school coordinates change in app settings
  useEffect(() => {
    if (schoolLat === null || schoolLng === null) {
      setState(prev => ({
        ...prev,
        isOffline: getCurrentOfflineFlag(),
        status: 'no_school_location',
        isOutsideRadius: false,
        isLowAccuracy: false,
        schoolLat: null,
        schoolLng: null,
        distanceMeters: null,
        distanceFeet: null,
        errorMessage: 'Saved school coordinates are not configured in Settings.'
      }));
      return;
    }

    const activeFix = latestDeviceFixRef.current || (() => {
      const cached = readCachedFix();
      return cached ? { ...cached, isFromCachedFix: true } : null;
    })();

    if (activeFix) {
      setState(
        evaluatePosition(
          activeFix.lat,
          activeFix.lng,
          activeFix.accuracyMeters,
          activeFix.updatedAt,
          activeFix.isFromCachedFix
        )
      );
    } else {
      setState(prev => ({
        ...prev,
        isOffline: getCurrentOfflineFlag(),
        status: prev.status === 'no_school_location' ? 'acquiring' : prev.status,
        errorMessage: prev.status === 'no_school_location' ? null : prev.errorMessage,
        schoolLat,
        schoolLng,
        radiusFeet,
        radiusMeters
      }));
    }
  }, [schoolLat, schoolLng, radiusFeet, radiusMeters, evaluatePosition]);

  // Listen for explicit school-location save events anywhere in the app
  useEffect(() => {
    const onSchoolLocationSaved = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const lat = Number(detail?.lat);
      const lng = Number(detail?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const activeFix = latestDeviceFixRef.current || (() => {
        const cached = readCachedFix();
        return cached ? { ...cached, isFromCachedFix: true } : null;
      })();

      if (activeFix) {
        setState(
          evaluatePosition(
            activeFix.lat,
            activeFix.lng,
            activeFix.accuracyMeters,
            activeFix.updatedAt,
            activeFix.isFromCachedFix,
            { lat, lng }
          )
        );
      } else {
        setState(prev => ({
          ...prev,
          schoolLat: lat,
          schoolLng: lng,
          radiusFeet,
          radiusMeters
        }));
      }
    };

    window.addEventListener(SCHOOL_LOCATION_UPDATED_EVENT, onSchoolLocationSaved);
    return () => {
      window.removeEventListener(SCHOOL_LOCATION_UPDATED_EVENT, onSchoolLocationSaved);
    };
  }, [evaluatePosition, radiusFeet, radiusMeters]);

  useEffect(() => {
    if (!enabled || schoolLat === null || schoolLng === null) return;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setState(prev => ({
        ...prev,
        isOffline: getCurrentOfflineFlag(),
        status: 'unavailable',
        errorMessage: 'GPS Geolocation is unavailable on this device.'
      }));
      return;
    }

    // Immediate automatic high-accuracy continuous GNSS tracking (works online & offline)
    startContinuousWatch(false);

    // Gentle offline-safe watchdog: never abort an ongoing 20-50s satellite lock; only restart if silent > 50s
    const watchdogTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const elapsed = Date.now() - lastLiveTickRef.current;
      if (elapsed > 50000) {
        startContinuousWatch(true);
      }
    }, 25000);

    const onWakeEvent = () => {
      setState(prev => ({ ...prev, isOffline: getCurrentOfflineFlag() }));
      if (document.visibilityState === 'visible') {
        const elapsed = Date.now() - lastLiveTickRef.current;
        // Avoid killing active offline satellite lock if watcher is already healthy
        if (watchIdRef.current === null || elapsed > 45000) {
          startContinuousWatch(watchIdRef.current === null);
        }
      }
    };

    const onConnectivityChange = () => {
      const offlineNow = getCurrentOfflineFlag();
      setState(prev => ({ ...prev, isOffline: offlineNow }));
      // Keep active hardware watchPosition undisturbed when toggling airplane/offline mode
      if (watchIdRef.current === null) {
        startContinuousWatch(false);
      }
    };

    document.addEventListener('visibilitychange', onWakeEvent);
    window.addEventListener('focus', onWakeEvent);
    window.addEventListener('pageshow', onWakeEvent);
    window.addEventListener('online', onConnectivityChange);
    window.addEventListener('offline', onConnectivityChange);

    return () => {
      stopWatcher();
      window.clearInterval(watchdogTimer);
      document.removeEventListener('visibilitychange', onWakeEvent);
      window.removeEventListener('focus', onWakeEvent);
      window.removeEventListener('pageshow', onWakeEvent);
      window.removeEventListener('online', onConnectivityChange);
      window.removeEventListener('offline', onConnectivityChange);
    };
  }, [enabled, schoolLat, schoolLng, startContinuousWatch, stopWatcher]);

  return {
    ...state,
    refreshNow
  };
}
