import { type User, onAuthStateChanged } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { StorageService } from './storage';
import {
  auth,
  clearInMemoryWorkspaceToken,
  fetchGoogleUserInfo,
  getInMemoryWorkspaceToken,
  getWorkspaceAccountProfile,
  preloadGisClient,
  requestGisAccessToken,
  setInMemoryWorkspaceToken,
  type WorkspaceAccountProfile,
} from './firebase';
import { DRIVE_BACKUP_SCOPES } from './googleWorkspaceScopes';

export const DRIVE_SCOPES = DRIVE_BACKUP_SCOPES;
const BACKUP_FOLDER_NAME = 'GBELS School Backups';
export const AUTO_LIVE_BACKUP_FILENAME = 'GBELS_AGSPM_Auto_Live_Backup.json';
const SYNC_META_STORAGE_KEY = 'gbels_drive_sync_meta_v1';

export const DRIVE_SYNC_EVENT = 'gbels-drive-sync-changed';
export const DRIVE_ACTIVITY_EVENT = 'gbels-drive-activity';
export const DRIVE_AUTH_EVENT = 'gbels-drive-auth-updated';
export const DRIVE_BG_SYNC_TAG = 'gbels-drive-auto-backup';

// Strictly in-memory token cache (never persisted in localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = getInMemoryWorkspaceToken();
let cachedTokenExpiresAt = 0;
let cachedDriveProfile: WorkspaceAccountProfile | null = getWorkspaceAccountProfile();
let inFlightSilentRefresh: Promise<string | null> | null = null;
// Temporary cooldown only when GIS explicitly demands user consent/interaction
let silentRefreshCooldownUntil = 0;

function syncMemoryToken(
  token: string | null,
  ttlSeconds = 3500,
  profile?: WorkspaceAccountProfile | null
): void {
  cachedAccessToken = token;
  cachedTokenExpiresAt = token ? Date.now() + Math.max(60, ttlSeconds - 120) * 1000 : 0;
  if (profile !== undefined) {
    cachedDriveProfile = profile;
  } else if (!token) {
    cachedDriveProfile = null;
  }
  setInMemoryWorkspaceToken(token, ttlSeconds, profile);
}

export function getActiveDriveUserProfile(): WorkspaceAccountProfile | User | null {
  if (cachedDriveProfile) return cachedDriveProfile;
  const st = readSyncState();
  if (st.linkedEmail) {
    return {
      email: st.linkedEmail,
      displayName: st.linkedName || st.linkedEmail,
      photoURL: null,
    };
  }
  return getWorkspaceAccountProfile() || auth.currentUser;
}

function emitDriveAuthUpdated(token: string | null): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(DRIVE_AUTH_EVENT, {
      detail: { token, user: getActiveDriveUserProfile() }
    })
  );
}

export function subscribeDriveAuthUpdated(
  callback: (payload: { token: string | null; user: WorkspaceAccountProfile | User | null }) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const customEv = ev as CustomEvent<{
      token?: string | null;
      user?: WorkspaceAccountProfile | User | null;
    }>;
    callback({
      token: customEv.detail?.token ?? getDriveAccessToken(),
      user: customEv.detail?.user ?? getActiveDriveUserProfile()
    });
  };
  window.addEventListener(DRIVE_AUTH_EVENT, handler);
  return () => window.removeEventListener(DRIVE_AUTH_EVENT, handler);
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
}

interface GisErrorResponse {
  type?: string;
  message?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; login_hint?: string; hint?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            hint?: string;
            prompt?: string;
            callback: (resp: GisTokenResponse) => void;
            error_callback?: (err: GisErrorResponse) => void;
          }) => GisTokenClient;
        };
      };
    };
  }
}

export class DriveAuthError extends Error {
  constructor(message = 'Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export interface DriveBackupFile {
  id: string;
  name: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  description?: string;
}

export type DriveSyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline_queued'
  | 'needs_reconnect'
  | 'error';

export interface DriveSyncState {
  autoBackupEnabled: boolean;
  autoBackupConfirmed: boolean;
  linkedEmail: string | null;
  linkedName: string | null;
  liveBackupFileId: string | null;
  liveBackupFileName: string;
  pendingChanges: boolean;
  pendingCount: number;
  pendingLabels: string[];
  lastActivityAt: string | null;
  lastSyncedAt: string | null;
  lastSyncStatus: DriveSyncStatus;
  lastSyncError: string | null;
}

const DEFAULT_SYNC_STATE: DriveSyncState = {
  autoBackupEnabled: false,
  autoBackupConfirmed: false,
  linkedEmail: null,
  linkedName: null,
  liveBackupFileId: null,
  liveBackupFileName: AUTO_LIVE_BACKUP_FILENAME,
  pendingChanges: false,
  pendingCount: 0,
  pendingLabels: [],
  lastActivityAt: null,
  lastSyncedAt: null,
  lastSyncStatus: 'idle',
  lastSyncError: null
};

let autoSyncDebounceTimer: number | null = null;
let autoSyncIdleHandle: number | null = null;
let isAutoSyncUploading = false;
let rerunSyncRequested = false;
let isRestoringBackup = false;
let globalInterceptorInstalled = false;
let originalStorageSetItem: ((key: string, value: string) => void) | null = null;
let lastAutoUploadAttemptAt = 0;
let activityBatchTimer: number | null = null;
const pendingActivityLabelQueue = new Set<string>();
const AUTO_SYNC_MIN_COOLDOWN_MS = 45_000;
const FOCUS_RECHECK_COOLDOWN_MS = 30_000;

function readSyncState(): DriveSyncState {
  if (typeof window === 'undefined') return { ...DEFAULT_SYNC_STATE };
  try {
    const raw = window.localStorage.getItem(SYNC_META_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SYNC_STATE };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SYNC_STATE,
      ...parsed,
      pendingLabels: Array.isArray(parsed?.pendingLabels) ? parsed.pendingLabels : []
    };
  } catch {
    return { ...DEFAULT_SYNC_STATE };
  }
}

function writeSyncState(next: DriveSyncState): DriveSyncState {
  if (typeof window !== 'undefined') {
    try {
      const serialized = JSON.stringify(next);
      if (originalStorageSetItem) {
        originalStorageSetItem.call(window.localStorage, SYNC_META_STORAGE_KEY, serialized);
      } else {
        window.localStorage.setItem(SYNC_META_STORAGE_KEY, serialized);
      }
      window.dispatchEvent(new CustomEvent(DRIVE_SYNC_EVENT, { detail: next }));
    } catch (e) {
      console.warn('Could not persist Drive sync metadata:', e);
    }
  }
  return next;
}

function updateSyncState(patch: Partial<DriveSyncState>): DriveSyncState {
  const current = readSyncState();
  return writeSyncState({ ...current, ...patch });
}

export function getDriveSyncState(): DriveSyncState {
  return readSyncState();
}

export function subscribeDriveSyncState(callback: (state: DriveSyncState) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback(readSyncState());
  window.addEventListener(DRIVE_SYNC_EVENT, handler);
  window.addEventListener('online', handler);
  window.addEventListener('offline', handler);
  return () => {
    window.removeEventListener(DRIVE_SYNC_EVENT, handler);
    window.removeEventListener('online', handler);
    window.removeEventListener('offline', handler);
  };
}

export function setRestoringFromCloudBackup(flag: boolean): void {
  isRestoringBackup = flag;
}

export function setAutoDriveBackupPreference(enabled: boolean, confirmed: boolean): DriveSyncState {
  const prev = readSyncState();
  const next = writeSyncState({
    ...prev,
    autoBackupEnabled: enabled,
    autoBackupConfirmed: confirmed ? true : prev.autoBackupConfirmed,
    lastSyncStatus:
      enabled && prev.pendingChanges
        ? typeof navigator !== 'undefined' && navigator.onLine
          ? 'syncing'
          : 'offline_queued'
        : prev.lastSyncStatus
  });
  if (enabled && next.autoBackupConfirmed && typeof navigator !== 'undefined' && navigator.onLine) {
    scheduleAutoDriveSync(500);
  }
  return next;
}

function loadGisScript(): Promise<boolean> {
  return preloadGisClient();
}

/**
 * Registers browser Background Sync & keeps the Service Worker informed about pending offline queue state
 * (stores only boolean queue status, NEVER access tokens).
 */
export async function syncStateWithServiceWorker(state?: DriveSyncState): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const current = state || readSyncState();
  try {
    const reg = await navigator.serviceWorker.ready;
    const msg = {
      type: 'GBELS_QUEUE_STATE',
      pendingChanges: Boolean(current.pendingChanges && current.autoBackupEnabled && current.autoBackupConfirmed),
      pendingCount: current.pendingCount,
      linkedEmail: current.linkedEmail
    };
    (reg.active || navigator.serviceWorker.controller)?.postMessage(msg);

    if (current.pendingChanges && current.autoBackupEnabled && current.autoBackupConfirmed) {
      const syncReg = reg as ServiceWorkerRegistration & {
        sync?: { register: (tag: string) => Promise<void> };
      };
      if (syncReg.sync && typeof syncReg.sync.register === 'function') {
        await syncReg.sync.register(DRIVE_BG_SYNC_TAG).catch(() => {});
      }
    }
  } catch {
    // Service worker registration or Background Sync not supported on this browser
  }
}

export async function requestDriveSyncNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/**
 * Refreshes the in-memory OAuth access token via Google Identity Services.
 * Background listeners always pass `allowPopupGesture: false` so blocked popups never occur.
 * Explicit user taps pass `allowPopupGesture: true` to resume seamlessly in one popup.
 */
export async function trySilentDriveTokenRefresh(
  emailHint?: string | null,
  options?: { force?: boolean; allowPopupGesture?: boolean }
): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId) return null;

  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt && !options?.force) {
    return cachedAccessToken;
  }

  // Only invoke GIS requestAccessToken from explicit user click handlers
  if (!options?.allowPopupGesture) {
    return null;
  }

  if (options?.force) {
    silentRefreshCooldownUntil = 0;
  } else if (Date.now() < silentRefreshCooldownUntil) {
    return null;
  }

  if (inFlightSilentRefresh) {
    return inFlightSilentRefresh;
  }

  const effectiveHint = emailHint || readSyncState().linkedEmail || auth.currentUser?.email || undefined;

  inFlightSilentRefresh = (async () => {
    try {
      const res = await requestGisAccessToken({
        scopes: DRIVE_SCOPES,
        hint: effectiveHint,
        // Omit prompt so GIS resumes silently if possible OR shows consent in the same single popup
        prompt: options?.force ? undefined : '',
        timeoutMs: options?.force ? 90_000 : 12_000,
      });

      const resolvedProfile: WorkspaceAccountProfile | null = res.profile || (effectiveHint ? {
        email: effectiveHint,
        displayName: readSyncState().linkedName || effectiveHint,
        photoURL: null,
      } : null);

      syncMemoryToken(res.accessToken, res.ttlSeconds, resolvedProfile);
      silentRefreshCooldownUntil = 0;

      const st = readSyncState();
      const nextEmail = resolvedProfile?.email || effectiveHint || st.linkedEmail;
      const nextName = resolvedProfile?.displayName || st.linkedName;
      updateSyncState({
        lastSyncError: null,
        linkedEmail: nextEmail || null,
        linkedName: nextName || null,
        lastSyncStatus: st.lastSyncStatus === 'needs_reconnect'
          ? (st.pendingChanges ? 'offline_queued' : 'idle')
          : st.lastSyncStatus,
      });
      emitDriveAuthUpdated(cachedAccessToken);
      return cachedAccessToken;
    } catch (err: any) {
      const errCode = String(err?.code || 'silent_failed');
      if (
        errCode === 'interaction_required' ||
        errCode === 'consent_required' ||
        errCode === 'login_required'
      ) {
        silentRefreshCooldownUntil = Date.now() + 15_000;
      }
      return null;
    } finally {
      inFlightSilentRefresh = null;
    }
  })();

  return inFlightSilentRefresh;
}

/**
 * Returns an active in-memory Drive OAuth access token if present and unexpired.
 * Only attempts GIS token renewal when invoked from a user gesture (`allowPopupGesture: true`).
 */
export async function ensureValidDriveToken(options?: {
  forceRefresh?: boolean;
  allowPopupGesture?: boolean;
}): Promise<string | null> {
  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt && !options?.forceRefresh) {
    return cachedAccessToken;
  }
  if (!options?.allowPopupGesture) {
    return null;
  }
  const emailHint = readSyncState().linkedEmail || auth.currentUser?.email;
  if (!emailHint) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  return await trySilentDriveTokenRefresh(emailHint, {
    force: options?.forceRefresh,
    allowPopupGesture: true
  });
}

export const getCurrentFirebaseDriveUser = (): WorkspaceAccountProfile | User | null => {
  return getActiveDriveUserProfile();
};

export const initGoogleDriveAuth = (
  onAuthSuccess?: (user: WorkspaceAccountProfile | User, token: string) => void,
  onAuthFailure?: (user: WorkspaceAccountProfile | User | null) => void
) => {
  if (typeof window !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine)) {
    loadGisScript().catch(() => {});
  }

  const unsubAuthEvent = subscribeDriveAuthUpdated(({ token, user }) => {
    if (token && user && onAuthSuccess) {
      onAuthSuccess(user, token);
    } else if (!token && onAuthFailure) {
      onAuthFailure(getActiveDriveUserProfile());
    }
  });

  // Check immediate in-memory session state
  const existingToken = getDriveAccessToken();
  if (existingToken) {
    const activeUser = getActiveDriveUserProfile();
    if (activeUser && onAuthSuccess) {
      onAuthSuccess(activeUser, existingToken);
    }
  } else if (!isSigningIn && onAuthFailure) {
    onAuthFailure(getActiveDriveUserProfile());
  }

  const unsubFirebase = onAuthStateChanged(auth, () => {
    const activeTok = getDriveAccessToken();
    const activeProfile = getActiveDriveUserProfile();
    if (activeTok && activeProfile) {
      if (onAuthSuccess) onAuthSuccess(activeProfile, activeTok);
      if (readSyncState().pendingChanges && readSyncState().autoBackupEnabled) {
        scheduleAutoDriveSync(600);
      }
      return;
    }
    if (!isSigningIn && onAuthFailure) {
      onAuthFailure(activeProfile);
    }
  });

  return () => {
    unsubAuthEvent();
    unsubFirebase();
  };
};

export const googleDriveSignIn = async (options?: {
  enableAutoBackup?: boolean;
  switchAccount?: boolean;
}): Promise<{ user: WorkspaceAccountProfile | User; accessToken: string }> => {
  try {
    isSigningIn = true;
    silentRefreshCooldownUntil = 0;

    const prev = readSyncState();
    const hintEmail = !options?.switchAccount ? prev.linkedEmail || undefined : undefined;
    const promptMode = options?.switchAccount ? 'select_account' : undefined;

    const res = await requestGisAccessToken({
      scopes: DRIVE_SCOPES,
      hint: hintEmail,
      prompt: promptMode,
    });

    const profile: WorkspaceAccountProfile = res.profile || {
      email: hintEmail || auth.currentUser?.email || 'Connected Google Drive',
      displayName: prev.linkedName || hintEmail || auth.currentUser?.displayName || 'Google Drive Account',
      photoURL: null,
    };

    syncMemoryToken(res.accessToken, res.ttlSeconds, profile);

    const shouldEnableAuto = options?.enableAutoBackup ?? (prev.autoBackupConfirmed ? prev.autoBackupEnabled : true);
    const nextState = writeSyncState({
      ...prev,
      linkedEmail: profile.email || prev.linkedEmail,
      linkedName: profile.displayName || prev.linkedName,
      autoBackupEnabled: shouldEnableAuto,
      autoBackupConfirmed: shouldEnableAuto ? true : prev.autoBackupConfirmed,
      lastSyncStatus: prev.lastSyncStatus === 'needs_reconnect' ? 'idle' : prev.lastSyncStatus,
      lastSyncError: null
    });
    emitDriveAuthUpdated(cachedAccessToken);
    syncStateWithServiceWorker(nextState).catch(() => {});

    return { user: profile, accessToken: cachedAccessToken! };
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = (): string | null => {
  const shared = getInMemoryWorkspaceToken();
  if (shared && (!cachedAccessToken || Date.now() >= cachedTokenExpiresAt)) {
    cachedAccessToken = shared;
    cachedTokenExpiresAt = Date.now() + 50 * 60 * 1000;
  }
  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt) {
    return cachedAccessToken;
  }
  return null;
};

export const clearCachedDriveToken = (): void => {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  cachedDriveProfile = null;
  clearInMemoryWorkspaceToken();
  emitDriveAuthUpdated(null);
};

export const googleDriveLogout = async (): Promise<void> => {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  cachedDriveProfile = null;
  clearInMemoryWorkspaceToken();
  silentRefreshCooldownUntil = 0;
  const reset = writeSyncState({
    ...DEFAULT_SYNC_STATE
  });
  emitDriveAuthUpdated(null);
  syncStateWithServiceWorker(reset).catch(() => {});
};

async function driveFetch(url: string, accessToken: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401) {
    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
    throw new DriveAuthError('Your Google Drive access token has expired. Please reconnect Google Drive.');
  }
  return response;
}

export async function ensureBackupFolder(accessToken: string): Promise<string> {
  const query = encodeURIComponent(
    `name = '${BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&spaces=drive`,
    accessToken
  );

  if (!searchRes.ok) {
    const errText = await searchRes.text();
    throw new Error(`Unable to check Google Drive backup folder: ${errText}`);
  }

  const searchData = await searchRes.json();
  if (Array.isArray(searchData.files) && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: BACKUP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'Official Automated & Manual Backups for GBELS School Management System'
    })
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Unable to create Google Drive backup folder: ${errText}`);
  }

  const created = await createRes.json();
  return created.id;
}

export async function listDriveBackups(accessToken: string): Promise<DriveBackupFile[]> {
  const query = encodeURIComponent(
    `mimeType != 'application/vnd.google-apps.folder' and trashed = false`
  );
  const fields = encodeURIComponent('files(id,name,size,modifiedTime,webViewLink,description)');
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime%20desc&pageSize=30&fields=${fields}`,
    accessToken
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to list Google Drive backups: ${errText}`);
  }

  const data = await res.json();
  const files: DriveBackupFile[] = Array.isArray(data.files) ? data.files : [];
  return files.filter(f => f.name.toLowerCase().endsWith('.json'));
}

export async function uploadDriveBackup(
  accessToken: string,
  contentOrBlob: string | Blob,
  fileName: string,
  description: string,
  existingFileIdToOverwrite?: string,
  options?: { signal?: AbortSignal }
): Promise<DriveBackupFile> {
  const boundary = `gbels_drive_boundary_${Date.now()}`;
  const metadata: Record<string, any> = {
    name: fileName,
    mimeType: 'application/json',
    description
  };

  if (!existingFileIdToOverwrite) {
    const folderId = await ensureBackupFolder(accessToken);
    metadata.parents = [folderId];
  }

  // Zero-copy multipart Blob construction prevents duplicating multi-MB strings in JS heap
  const multipartBlob = new Blob([
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n`,
    contentOrBlob,
    `\r\n--${boundary}--`
  ]);

  const uploadUrl = existingFileIdToOverwrite
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileIdToOverwrite)}?uploadType=multipart&fields=id,name,size,modifiedTime,webViewLink,description`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,modifiedTime,webViewLink,description`;

  const res = await driveFetch(uploadUrl, accessToken, {
    method: existingFileIdToOverwrite ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartBlob,
    signal: options?.signal
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive backup upload failed: ${errText}`);
  }

  return (await res.json()) as DriveBackupFile;
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string,
  options?: { signal?: AbortSignal }
): Promise<string> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken,
    { signal: options?.signal }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to download backup from Google Drive: ${errText}`);
  }

  return await res.text();
}

export async function downloadDriveBackupBuffer(
  accessToken: string,
  fileId: string,
  options?: { signal?: AbortSignal }
): Promise<ArrayBuffer> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken,
    { signal: options?.signal }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to download backup from Google Drive: ${errText}`);
  }

  return await res.arrayBuffer();
}

export async function deleteDriveBackup(accessToken: string, fileId: string): Promise<void> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to delete backup from Google Drive: ${errText}`);
  }
}

function mapStorageKeyToActivityLabel(key: string): string | null {
  if (!key) return null;
  // Ignore Drive sync internal keys, logs, or transient flags
  if (
    key === SYNC_META_STORAGE_KEY ||
    key.startsWith('firebase:') ||
    key.startsWith('gbels_drive_') ||
    key.startsWith('gbels_cloud_pending_') ||
    key.startsWith('gbels_firestore_') ||
    key.startsWith('cloud_blob_') ||
    key === 'gbels_active_session_v1' ||
    key === 'gbels_locked_user_settings'
  ) {
    return null;
  }

  if (key.includes('attendance') && key.includes('teacher')) return 'Teacher Attendance';
  if (key.includes('attendance')) return 'Student Attendance';
  if (key.includes('students') || key.includes('student_media')) return 'Students Profile';
  if (key.includes('teachers') || key.includes('teacher_media')) return 'Teachers Profile';
  if (key.includes('marks') || key.includes('student_test_records') || key.includes('mcq_') || key.includes('annual_result')) return 'Marks & Test Results';
  if (key.includes('omr_')) return 'OMR Exam Records';
  if (key.includes('office_letters')) return 'HM Office Letters';
  if (key.includes('outward')) return 'Outward Register';
  if (key.includes('certificates')) return 'Certificates';
  if (key.includes('leaves')) return 'Leave Register';
  if (key.includes('timetables')) return 'Timetable';
  if (key.includes('questions') || key.includes('papers')) return 'Questions & Exam Papers';
  if (key.includes('archive')) return 'Digital Archive';
  if (key.includes('holidays')) return 'School Calendar';
  if (key.includes('textbook')) return 'Textbook Stock';
  if (key.includes('estimates')) return 'School Estimates';
  if (key.includes('sms_')) return 'Sindhi SMS Records';
  if (key.includes('settings') || key.includes('logo') || key.includes('subjects')) return 'School Settings';
  if (key.includes('exam_slip')) return 'Exam Slips';
  return 'School Data Updated';
}

function flushBatchedDriveActivities(): void {
  activityBatchTimer = null;
  if (isRestoringBackup || pendingActivityLabelQueue.size === 0) {
    pendingActivityLabelQueue.clear();
    return;
  }
  const labels = Array.from(pendingActivityLabelQueue);
  pendingActivityLabelQueue.clear();

  const current = readSyncState();
  const nextLabels = Array.from(new Set([...labels, ...current.pendingLabels])).slice(0, 6);
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  const nextState = writeSyncState({
    ...current,
    pendingChanges: true,
    pendingCount: current.pendingCount + labels.length,
    pendingLabels: nextLabels,
    lastActivityAt: new Date().toISOString(),
    lastSyncStatus: !current.autoBackupEnabled
      ? current.lastSyncStatus
      : isOnline
      ? current.lastSyncStatus === 'syncing'
        ? 'syncing'
        : 'offline_queued'
      : 'offline_queued',
    lastSyncError: null
  });

  syncStateWithServiceWorker(nextState).catch(() => {});

  if (current.autoBackupEnabled && current.autoBackupConfirmed && isOnline) {
    scheduleAutoDriveSync(15000);
  }
}

export function recordDriveSyncActivity(activityLabel: string): void {
  if (isRestoringBackup || !activityLabel) return;
  pendingActivityLabelQueue.add(activityLabel);
  if (typeof window === 'undefined') {
    flushBatchedDriveActivities();
    return;
  }
  if (activityBatchTimer !== null) return;
  activityBatchTimer = window.setTimeout(flushBatchedDriveActivities, 450);
}

export function scheduleAutoDriveSync(delayMs = 15000): void {
  if (typeof window === 'undefined') return;
  if (autoSyncDebounceTimer !== null) {
    window.clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = null;
  }
  if (autoSyncIdleHandle !== null && typeof (window as any).cancelIdleCallback === 'function') {
    (window as any).cancelIdleCallback(autoSyncIdleHandle);
    autoSyncIdleHandle = null;
  }

  autoSyncDebounceTimer = window.setTimeout(() => {
    autoSyncDebounceTimer = null;
    const kick = () => {
      autoSyncIdleHandle = null;
      triggerAutoDriveBackupNow(false, { allowPopupGesture: false }).catch(() => {});
    };
    if (typeof (window as any).requestIdleCallback === 'function') {
      autoSyncIdleHandle = (window as any).requestIdleCallback(kick, { timeout: 5000 });
    } else {
      kick();
    }
  }, delayMs);
}

/**
 * Executes the automatic live backup upload (`GBELS_AGSPM_Auto_Live_Backup.json`)
 * using the off-thread Web Worker Blob encoder whenever auto-backup is active & online.
 */
export async function triggerAutoDriveBackupNow(
  forceEvenIfClean = false,
  options?: { allowPopupGesture?: boolean }
): Promise<boolean> {
  const state = readSyncState();
  if (!state.autoBackupEnabled || !state.autoBackupConfirmed) return false;
  if (!forceEvenIfClean && !state.pendingChanges) return true;

  // Throttle automatic background uploads so mobile online usage never triggers rapid backup storms
  if (!forceEvenIfClean && Date.now() - lastAutoUploadAttemptAt < AUTO_SYNC_MIN_COOLDOWN_MS) {
    scheduleAutoDriveSync(AUTO_SYNC_MIN_COOLDOWN_MS);
    return false;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    if (state.lastSyncStatus !== 'offline_queued') {
      updateSyncState({ lastSyncStatus: 'offline_queued' });
    }
    syncStateWithServiceWorker(state).catch(() => {});
    return false;
  }

  if (isAutoSyncUploading) {
    rerunSyncRequested = true;
    return false;
  }

  isAutoSyncUploading = true;
  lastAutoUploadAttemptAt = Date.now();
  updateSyncState({ lastSyncStatus: 'syncing', lastSyncError: null });

  try {
    let token = await ensureValidDriveToken({
      forceRefresh: forceEvenIfClean && Boolean(options?.allowPopupGesture),
      allowPopupGesture: Boolean(options?.allowPopupGesture)
    });
    if (!token) {
      updateSyncState({
        lastSyncStatus: 'needs_reconnect',
        lastSyncError: 'Google Drive session refresh needed after reload/expiry. Tap "Resume Google Drive Session" once to upload queued edits.'
      });
      return false;
    }

    // Build payload off the main UI thread inside the Web Worker and keep zero-copy Blob
    let payloadBody: string | Blob;
    try {
      const pkg = await StorageService.exportFullBackupPackageAsync();
      payloadBody = pkg.blob;
    } catch {
      payloadBody = StorageService.exportFullBackup();
    }

    const settings = StorageService.getSettings();
    const schoolLabel = settings?.schoolName || 'GBELS School';
    const description = `Auto Live Sync Backup (${schoolLabel}) • Last updated ${new Date().toLocaleString()}`;

    let fileIdToUpdate = readSyncState().liveBackupFileId || undefined;
    if (!fileIdToUpdate) {
      try {
        const existingFiles = await listDriveBackups(token);
        const match = existingFiles.find(f => f.name === AUTO_LIVE_BACKUP_FILENAME);
        if (match) fileIdToUpdate = match.id;
      } catch (listErr) {
        if (listErr instanceof DriveAuthError) {
          token = await trySilentDriveTokenRefresh(readSyncState().linkedEmail, {
            force: true,
            allowPopupGesture: Boolean(options?.allowPopupGesture)
          });
          if (!token) throw listErr;
        }
      }
    }

    let uploaded: DriveBackupFile;
    try {
      uploaded = await uploadDriveBackup(token, payloadBody, AUTO_LIVE_BACKUP_FILENAME, description, fileIdToUpdate);
    } catch (uploadErr: any) {
      if (fileIdToUpdate && String(uploadErr?.message || '').includes('404')) {
        uploaded = await uploadDriveBackup(token, payloadBody, AUTO_LIVE_BACKUP_FILENAME, description, undefined);
      } else if (uploadErr instanceof DriveAuthError) {
        const fresh = await trySilentDriveTokenRefresh(readSyncState().linkedEmail, {
          force: true,
          allowPopupGesture: Boolean(options?.allowPopupGesture)
        });
        if (!fresh) throw uploadErr;
        uploaded = await uploadDriveBackup(fresh, payloadBody, AUTO_LIVE_BACKUP_FILENAME, description, fileIdToUpdate);
      } else {
        throw uploadErr;
      }
    }

    const postState = readSyncState();
    const noNewEditsDuringUpload = !rerunSyncRequested;
    const savedState = writeSyncState({
      ...postState,
      liveBackupFileId: uploaded.id,
      liveBackupFileName: uploaded.name || AUTO_LIVE_BACKUP_FILENAME,
      pendingChanges: noNewEditsDuringUpload ? false : postState.pendingChanges,
      pendingCount: noNewEditsDuringUpload ? 0 : postState.pendingCount,
      pendingLabels: noNewEditsDuringUpload ? [] : postState.pendingLabels,
      lastSyncedAt: new Date().toISOString(),
      lastSyncStatus: noNewEditsDuringUpload ? 'synced' : 'syncing',
      lastSyncError: null
    });
    syncStateWithServiceWorker(savedState).catch(() => {});

    return true;
  } catch (err: any) {
    const isAuthErr = err instanceof DriveAuthError;
    updateSyncState({
      lastSyncStatus: isAuthErr
        ? 'needs_reconnect'
        : typeof navigator !== 'undefined' && !navigator.onLine
        ? 'offline_queued'
        : 'error',
      lastSyncError: err?.message || 'Auto-backup failed'
    });
    return false;
  } finally {
    isAutoSyncUploading = false;
    if (rerunSyncRequested) {
      rerunSyncRequested = false;
      scheduleAutoDriveSync(12000);
    }
  }
}

/**
 * Installs lightweight global offline+online activity tracking and automatic Google Drive upload
 * without blocking synchronous `localStorage.setItem` writes.
 */
export function initGlobalDriveAutoSync(): () => void {
  if (typeof window === 'undefined') return () => {};

  const bootTimestamp = Date.now();
  const reconnectRetryTimers: number[] = [];
  let lastFocusCheckAt = 0;

  const clearReconnectRetries = () => {
    while (reconnectRetryTimers.length > 0) {
      const id = reconnectRetryTimers.pop();
      if (id !== undefined) window.clearTimeout(id);
    }
  };

  const runReconnectSequence = () => {
    clearReconnectRetries();
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const attempt = async () => {
      const st = readSyncState();
      if (!st.linkedEmail) return;
      if (!cachedAccessToken || Date.now() >= cachedTokenExpiresAt) return;
      if (st.autoBackupEnabled && st.autoBackupConfirmed && st.pendingChanges) {
        await triggerAutoDriveBackupNow(false, { allowPopupGesture: false });
      }
    };

    reconnectRetryTimers.push(
      window.setTimeout(() => {
        attempt().catch(() => {});
      }, 2500),
      window.setTimeout(() => {
        const st = readSyncState();
        if (st.pendingChanges && st.autoBackupEnabled && st.lastSyncStatus !== 'synced') {
          attempt().catch(() => {});
        }
      }, 15000)
    );
  };

  if (!globalInterceptorInstalled) {
    globalInterceptorInstalled = true;
    try {
      const storageProto = Object.getPrototypeOf(window.localStorage);
      if (storageProto && typeof storageProto.setItem === 'function') {
        const nativeSetItem = storageProto.setItem as (key: string, value: string) => void;
        originalStorageSetItem = nativeSetItem;

        storageProto.setItem = function patchedSetItem(this: Storage, key: string, value: string) {
          // Fast-path filter BEFORE reading previous values so internal/large keys never stall setItem
          if (this !== window.localStorage || isRestoringBackup) {
            nativeSetItem.call(this, key, value);
            return;
          }

          const label = Date.now() - bootTimestamp > 2500 ? mapStorageKeyToActivityLabel(key) : null;
          if (!label) {
            nativeSetItem.call(this, key, value);
            return;
          }

          let prevLen = -1;
          let changed = true;
          try {
            const prevVal = this.getItem(key);
            if (prevVal !== null) {
              prevLen = prevVal.length;
              // Fast length comparison avoids full multi-MB equality scans unless lengths match
              if (prevLen === value.length) {
                changed = value.length > 50_000 ? false : prevVal !== value;
              }
            }
          } catch {
            changed = true;
          }

          nativeSetItem.call(this, key, value);

          if (changed) {
            recordDriveSyncActivity(label);
          }
        };
      }
    } catch (err) {
      console.warn('Storage activity interceptor fallback notice:', err);
    }
  }

  const handleActivityEvent = (ev: Event) => {
    const customEv = ev as CustomEvent<{ label?: string }>;
    const label = customEv?.detail?.label || 'School Vault Updated';
    if (Date.now() - bootTimestamp > 2500) {
      recordDriveSyncActivity(label);
    }
  };

  const handleRestoreGuard = (ev: Event) => {
    const active = Boolean((ev as CustomEvent<{ active?: boolean }>)?.detail?.active);
    isRestoringBackup = active;
    if (active) {
      pendingActivityLabelQueue.clear();
    }
  };

  const handleOnline = () => {
    runReconnectSequence();
  };

  const handleOffline = () => {
    clearReconnectRetries();
    const state = readSyncState();
    if (state.autoBackupEnabled && state.pendingChanges) {
      updateSyncState({ lastSyncStatus: 'offline_queued' });
      syncStateWithServiceWorker(state).catch(() => {});
    }
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      const now = Date.now();
      if (now - lastFocusCheckAt < FOCUS_RECHECK_COOLDOWN_MS) return;
      lastFocusCheckAt = now;
      const state = readSyncState();
      if (state.autoBackupEnabled && state.autoBackupConfirmed && state.pendingChanges) {
        runReconnectSequence();
      }
    }
  };

  const handleFocus = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      const now = Date.now();
      if (now - lastFocusCheckAt < FOCUS_RECHECK_COOLDOWN_MS) return;
      lastFocusCheckAt = now;
      const state = readSyncState();
      if (
        state.autoBackupEnabled &&
        state.autoBackupConfirmed &&
        state.pendingChanges &&
        cachedAccessToken &&
        now < cachedTokenExpiresAt
      ) {
        scheduleAutoDriveSync(5000);
      }
    }
  };

  const handleSwMessage = (ev: MessageEvent) => {
    if (ev.data?.type === 'GBELS_TRIGGER_DRIVE_SYNC') {
      runReconnectSequence();
    }
  };

  window.addEventListener(DRIVE_ACTIVITY_EVENT, handleActivityEvent);
  window.addEventListener('gbels-restore-guard', handleRestoreGuard);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('focus', handleFocus);
  document.addEventListener('visibilitychange', handleVisibility);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
  }

  if (typeof navigator === 'undefined' || navigator.onLine) {
    loadGisScript().catch(() => {});
  }

  syncStateWithServiceWorker(readSyncState()).catch(() => {});

  const keepAliveTimer = window.setInterval(() => {
    if (!navigator.onLine) return;
    const state = readSyncState();
    if (
      state.autoBackupEnabled &&
      state.autoBackupConfirmed &&
      state.pendingChanges &&
      cachedAccessToken &&
      Date.now() < cachedTokenExpiresAt
    ) {
      triggerAutoDriveBackupNow(false, { allowPopupGesture: false }).catch(() => {});
    }
  }, 5 * 60 * 1000);

  const bootSyncTimer = window.setTimeout(() => {
    const state = readSyncState();
    if (navigator.onLine && state.autoBackupEnabled && state.autoBackupConfirmed && state.pendingChanges) {
      runReconnectSequence();
    }
  }, 6000);

  return () => {
    clearReconnectRetries();
    window.removeEventListener(DRIVE_ACTIVITY_EVENT, handleActivityEvent);
    window.removeEventListener('gbels-restore-guard', handleRestoreGuard);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('focus', handleFocus);
    document.removeEventListener('visibilitychange', handleVisibility);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    }
    window.clearInterval(keepAliveTimer);
    window.clearTimeout(bootSyncTimer);
  };
}
