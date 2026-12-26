import React, { useState, useEffect, useCallback, useRef } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  CloudUpload,
  Download,
  RefreshCw,
  Trash2,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ExternalLink,
  FolderOpen,
  RotateCcw,
  X,
  WifiOff,
  Wifi,
  Clock,
  Bell,
  Smartphone
} from 'lucide-react';
import { StorageService } from '../lib/storage';
import { preloadGisClient, type WorkspaceAccountProfile } from '../lib/firebase';
import { isAbortError, type BackupProgress } from '../lib/backupCodec';
import { PWAInstallButton } from './PWAInstallButton';
import {
  DriveBackupFile,
  DriveAuthError,
  DriveSyncState,
  initGoogleDriveAuth,
  googleDriveSignIn,
  googleDriveLogout,
  getDriveAccessToken,
  getCurrentFirebaseDriveUser,
  getDriveSyncState,
  subscribeDriveSyncState,
  setAutoDriveBackupPreference,
  triggerAutoDriveBackupNow,
  requestDriveSyncNotificationPermission,
  setRestoringFromCloudBackup,
  listDriveBackups,
  uploadDriveBackup,
  downloadDriveBackupBuffer,
  deleteDriveBackup
} from '../lib/googleDriveBackup';

interface GoogleDriveBackupCardProps {
  schoolName?: string;
}

type PendingConfirmation =
  | { type: 'overwrite'; file: DriveBackupFile }
  | { type: 'restore'; file: DriveBackupFile }
  | { type: 'delete'; file: DriveBackupFile }
  | { type: 'enable_auto_sync' }
  | null;

function formatBytes(bytesStr?: string): string {
  const bytes = bytesStr ? parseInt(bytesStr, 10) : 0;
  if (!bytes || isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

export const GoogleDriveBackupCard: React.FC<GoogleDriveBackupCardProps> = ({ schoolName }) => {
  const [user, setUser] = useState<WorkspaceAccountProfile | User | null>(() => getCurrentFirebaseDriveUser());
  const [token, setToken] = useState<string | null>(() => getDriveAccessToken());
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getDriveAccessToken());
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [enableAutoOnSignIn, setEnableAutoOnSignIn] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  const [syncState, setSyncState] = useState<DriveSyncState>(() => getDriveSyncState());
  const [backups, setBackups] = useState<DriveBackupFile[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [driveProgress, setDriveProgress] = useState<BackupProgress | null>(null);
  const driveAbortRef = useRef<AbortController | null>(null);
  const isLoadingListRef = useRef(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const handleCancelDriveTask = () => {
    driveAbortRef.current?.abort();
  };

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    if (type === 'success') {
      setTimeout(() => setFeedback(null), 6000);
    }
  };

  useEffect(() => {
    const updateOnline = () => {
      setIsOnline(navigator.onLine);
      if (navigator.onLine) {
        const activeTok = getDriveAccessToken();
        if (activeTok) {
          setToken(activeTok);
          setNeedsAuth(false);
        }
        setIsRestoringSession(false);
      }
    };
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    const unsubSync = subscribeDriveSyncState(next => setSyncState(next));
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      unsubSync();
    };
  }, []);

  const loadBackupsList = useCallback(async (activeToken: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (isLoadingListRef.current) return;
    isLoadingListRef.current = true;
    setIsLoadingList(true);
    try {
      const files = await listDriveBackups(activeToken);
      setBackups(files);
    } catch (err: any) {
      if (err instanceof DriveAuthError) {
        setToken(null);
        setNeedsAuth(true);
      }
      showFeedback('error', err?.message || 'Could not load Google Drive backups.');
    } finally {
      isLoadingListRef.current = false;
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || navigator.onLine) {
      preloadGisClient().catch(() => {});
    }
    const unsubscribe = initGoogleDriveAuth(
      (authedUser, accessToken) => {
        setUser(authedUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsRestoringSession(false);
        loadBackupsList(accessToken);
      },
      (signedInUserWithoutToken) => {
        setUser(signedInUserWithoutToken);
        setToken(null);
        setNeedsAuth(true);
        setIsRestoringSession(false);
      }
    );
    return () => unsubscribe();
  }, [loadBackupsList]);

  const lastLoadedSyncAtRef = useRef<string | null>(syncState.lastSyncedAt);

  // Reload backup list automatically when a new auto-sync completes
  useEffect(() => {
    const activeTok = token || getDriveAccessToken();
    if (
      syncState.lastSyncStatus === 'synced' &&
      syncState.lastSyncedAt &&
      syncState.lastSyncedAt !== lastLoadedSyncAtRef.current &&
      activeTok &&
      isOnline
    ) {
      lastLoadedSyncAtRef.current = syncState.lastSyncedAt;
      loadBackupsList(activeTok);
    }
  }, [syncState.lastSyncedAt, syncState.lastSyncStatus, token, isOnline, loadBackupsList]);

  const handleSignIn = async (switchAccount = false) => {
    setIsLoggingIn(true);
    setFeedback(null);
    try {
      const result = await googleDriveSignIn({
        enableAutoBackup: enableAutoOnSignIn,
        switchAccount
      });
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      setIsRestoringSession(false);
      await loadBackupsList(result.accessToken);
      if (enableAutoOnSignIn && getDriveSyncState().pendingChanges) {
        await triggerAutoDriveBackupNow(false, { allowPopupGesture: true });
      }
      showFeedback(
        'success',
        `Connected to Google Drive as ${result.user.email || result.user.displayName || 'Google User'}.${
          enableAutoOnSignIn ? ' Auto Cloud Sync is active.' : ''
        }`
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'Google Sign-In was cancelled or failed.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await googleDriveLogout();
    setUser(null);
    setToken(null);
    setBackups([]);
    setNeedsAuth(true);
    showFeedback('success', 'Signed out from Google Drive.');
  };

  const buildBackupPayload = async (
    signal?: AbortSignal,
    onProgress?: (p: BackupProgress) => void
  ): Promise<{ payload: string | Blob; fileName: string; description: string }> => {
    let payload: string | Blob;
    try {
      const pkg = await StorageService.exportFullBackupPackageAsync({
        signal,
        onProgress: (p) => {
          onProgress?.({
            ...p,
            percent: Math.min(72, Math.round(p.percent * 0.72)),
          });
        }
      });
      payload = pkg.blob;
    } catch (err) {
      if (isAbortError(err)) throw err;
      payload = StorageService.exportFullBackup();
    }
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
    const fileName = `GBELS_AGSPM_Backup_${stamp}.json`;
    const description = `Total A to Z School Backup (${schoolName || 'GBELS School'}) created on ${now.toLocaleString()}`;
    return { payload, fileName, description };
  };

  const handleCreateNewBackup = async () => {
    const activeToken = token || getDriveAccessToken();
    if (!activeToken) {
      setNeedsAuth(true);
      return;
    }

    const controller = new AbortController();
    driveAbortRef.current = controller;
    setIsUploading(true);
    setFeedback(null);
    setDriveProgress({ percent: 5, stage: 'Preparing backup snapshot in background...' });

    try {
      const { payload, fileName, description } = await buildBackupPayload(controller.signal, setDriveProgress);
      setDriveProgress({ percent: 82, stage: 'Uploading backup package to Google Drive...' });
      const uploaded = await uploadDriveBackup(activeToken, payload, fileName, description, undefined, {
        signal: controller.signal
      });
      setDriveProgress({ percent: 96, stage: 'Refreshing Google Drive backups list...' });
      await loadBackupsList(activeToken);
      showFeedback('success', `Backup "${uploaded.name}" saved to Google Drive folder "GBELS School Backups"!`);
    } catch (err: any) {
      if (isAbortError(err)) {
        showFeedback('error', 'Google Drive backup cancelled safely.');
      } else {
        if (err instanceof DriveAuthError) {
          setToken(null);
          setNeedsAuth(true);
        }
        showFeedback('error', err?.message || 'Failed to upload backup to Google Drive.');
      }
    } finally {
      driveAbortRef.current = null;
      setIsUploading(false);
      setDriveProgress(null);
    }
  };

  const handleToggleAutoSync = () => {
    if (!syncState.autoBackupEnabled) {
      if (!syncState.autoBackupConfirmed) {
        setPendingConfirm({ type: 'enable_auto_sync' });
      } else {
        setAutoDriveBackupPreference(true, true);
        triggerAutoDriveBackupNow(true).catch(() => {});
        showFeedback('success', 'Auto Cloud Sync enabled. Every school activity will auto-upload to Google Drive.');
      }
    } else {
      setAutoDriveBackupPreference(false, syncState.autoBackupConfirmed);
      showFeedback('success', 'Auto Cloud Sync paused. Manual backups remain available anytime.');
    }
  };

  const handleEnableSyncNotifications = async () => {
    const perm = await requestDriveSyncNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      showFeedback('success', 'Background sync alerts enabled! If internet returns while the app was closed, a quick notification will let you finish upload in one tap.');
    } else if (perm === 'denied') {
      showFeedback('error', 'Notifications blocked in browser settings. Keep the installed app minimized for instant auto-upload.');
    }
  };

  const handleSyncQueueNow = async () => {
    if (!isOnline) {
      showFeedback('error', 'Internet is currently offline. Your changes are safely queued and will auto-upload as soon as internet connects.');
      return;
    }
    const ok = await triggerAutoDriveBackupNow(true, { allowPopupGesture: true });
    if (ok) {
      const tok = getDriveAccessToken();
      if (tok) {
        setToken(tok);
        setNeedsAuth(false);
        loadBackupsList(tok);
      }
      showFeedback('success', 'Latest school database synced to Google Drive Live Backup!');
    } else {
      const st = getDriveSyncState();
      if (st.lastSyncStatus === 'needs_reconnect') {
        setNeedsAuth(true);
      }
      showFeedback('error', st.lastSyncError || 'Could not sync to Google Drive.');
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);

    if (action.type === 'enable_auto_sync') {
      setAutoDriveBackupPreference(true, true);
      const ok = await triggerAutoDriveBackupNow(true);
      if (ok) {
        showFeedback('success', 'Auto Cloud Sync confirmed & live backup uploaded to Google Drive!');
        const tok = getDriveAccessToken();
        if (tok) loadBackupsList(tok);
      } else {
        showFeedback('success', 'Auto Cloud Sync enabled. Queued changes will upload automatically when online.');
      }
      return;
    }

    const activeToken = token || getDriveAccessToken();
    if (!activeToken) {
      setNeedsAuth(true);
      return;
    }

    const controller = new AbortController();
    driveAbortRef.current = controller;
    setBusyFileId(action.file.id);
    setFeedback(null);

    try {
      if (action.type === 'overwrite') {
        setDriveProgress({ percent: 5, stage: `Preparing update for ${action.file.name}...` });
        const { payload, description } = await buildBackupPayload(controller.signal, setDriveProgress);
        setDriveProgress({ percent: 82, stage: 'Uploading updated backup to Google Drive...' });
        const updated = await uploadDriveBackup(
          activeToken,
          payload,
          action.file.name,
          description,
          action.file.id,
          { signal: controller.signal }
        );
        await loadBackupsList(activeToken);
        showFeedback('success', `Google Drive backup "${updated.name}" updated with latest school data.`);
      } else if (action.type === 'restore') {
        setDriveProgress({ percent: 10, stage: `Downloading ${action.file.name} from Google Drive...` });
        const buffer = await downloadDriveBackupBuffer(activeToken, action.file.id, {
          signal: controller.signal
        });
        setRestoringFromCloudBackup(true);
        try {
          const res = await StorageService.importFullBackupAsync(buffer, {
            signal: controller.signal,
            onProgress: (p) =>
              setDriveProgress({
                percent: Math.max(20, p.percent),
                stage: p.stage,
                detail: p.detail
              })
          });
          if (res.cancelled) {
            showFeedback('error', res.message || 'Drive restore cancelled safely.');
          } else if (res.success) {
            showFeedback(
              'success',
              `Backup "${action.file.name}" restored successfully! Refreshing application...`
            );
            setTimeout(() => window.location.reload(), 1200);
          } else {
            showFeedback('error', `Could not restore backup: ${res.message || 'Invalid JSON format'}`);
          }
        } finally {
          setRestoringFromCloudBackup(false);
        }
      } else if (action.type === 'delete') {
        await deleteDriveBackup(activeToken, action.file.id);
        setBackups(prev => prev.filter(f => f.id !== action.file.id));
        showFeedback('success', `Deleted "${action.file.name}" from Google Drive.`);
      }
    } catch (err: any) {
      if (isAbortError(err)) {
        showFeedback('error', 'Google Drive operation cancelled safely. Existing data was not modified.');
      } else {
        if (err instanceof DriveAuthError) {
          setToken(null);
          setNeedsAuth(true);
        }
        showFeedback('error', err?.message || 'Operation failed on Google Drive.');
      }
    } finally {
      driveAbortRef.current = null;
      setBusyFileId(null);
      setDriveProgress(null);
    }
  };

  const connectedEmail = user?.email || syncState.linkedEmail;
  const connectedName = user?.displayName || syncState.linkedName || 'Google Account';
  const hasSavedAccount = Boolean(connectedEmail);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 shrink-0">
            <Cloud size={20} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-2">
              <span>Google Drive Cloud Backup &amp; Auto-Sync</span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isOnline
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {isOnline ? <Wifi size={10} /> : <WifiOff size={10} />}
                <span>{isOnline ? 'Online' : 'Offline Mode'}</span>
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Save complete school backups &amp; auto-upload offline or online activity directly to Google Drive (<span className="font-mono text-slate-700">GBELS School Backups</span>).
            </p>
          </div>
        </div>

        {hasSavedAccount && (
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right">
              <p className="text-xs font-bold text-slate-800">{connectedName}</p>
              <p className="text-[11px] font-mono text-slate-500">{connectedEmail}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Sign out from Google Drive"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>

      {/* Persistent Offline Queue & Auto-Sync Control Bar (shown whenever an account is linked) */}
      {hasSavedAccount && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold text-slate-900">
                  Auto-Sync on App Activity (Offline Queue + Auto-Upload):
                </span>
                {syncState.autoBackupEnabled ? (
                  syncState.lastSyncStatus === 'syncing' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                      <Loader2 size={11} className="animate-spin" /> Uploading to Drive...
                    </span>
                  ) : syncState.pendingChanges ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                      <Clock size={11} /> {syncState.pendingCount} Queued ({isOnline ? 'Ready to Upload' : 'Waiting for Internet'})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full">
                      <CheckCircle2 size={11} /> All Changes Synced
                    </span>
                  )
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-slate-200 px-2 py-0.5 rounded-full">
                    Paused
                  </span>
                )}
              </div>

              <p className="text-[11px] text-slate-600">
                {syncState.autoBackupEnabled
                  ? 'Every attendance, student profile, marks, photo, or letter saved offline is queued automatically and uploaded to Drive when mobile internet turns ON.'
                  : 'Enable Auto-Sync so offline and online school updates upload automatically to Google Drive.'}
              </p>

              {syncState.pendingChanges && syncState.pendingLabels.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10.5px] font-bold text-amber-900">Queued activities:</span>
                  {syncState.pendingLabels.map(lbl => (
                    <span
                      key={lbl}
                      className="text-[10px] font-semibold bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded"
                    >
                      {lbl}
                    </span>
                  ))}
                </div>
              )}

              {syncState.lastSyncedAt && (
                <p className="text-[10.5px] font-mono text-slate-500">
                  Last Auto-Synced: {formatDateTime(syncState.lastSyncedAt)}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleAutoSync}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  syncState.autoBackupEnabled
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                    : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-700'
                }`}
              >
                {syncState.autoBackupEnabled ? 'Auto-Sync: ON' : 'Enable Auto-Sync'}
              </button>

              {syncState.autoBackupEnabled && (
                <button
                  type="button"
                  onClick={handleSyncQueueNow}
                  disabled={!isOnline || syncState.lastSyncStatus === 'syncing'}
                  className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CloudUpload size={14} className="text-blue-600" />
                  <span>Sync Now</span>
                </button>
              )}

              {notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleEnableSyncNotifications}
                  className="px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  title="Notify if mobile was offline & app was completely closed when network returned"
                >
                  <Bell size={14} />
                  <span>Enable Sync Alerts</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile App Install + Background Sync Info Strip */}
          <div className="pt-2.5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px] text-slate-600">
            <div className="flex items-start gap-2">
              <Smartphone size={14} className="text-blue-600 shrink-0 mt-0.5" />
              <p>
                <strong>Mobile Auto-Upload Tip:</strong> Install as an app and keep it minimized/open — any offline attendance or update uploads automatically the instant internet returns. (For security, Chrome pauses web uploads if the app is completely force-closed; notifications or reopening finishes sync immediately.)
              </p>
            </div>
            <PWAInstallButton className="shrink-0" />
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertTriangle size={16} className="text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 hover:opacity-75 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Auth Gate vs Offline Signed-In State vs Authenticated Workspace */}
      {!token && hasSavedAccount && !isOnline ? (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-6 text-center space-y-2">
          <div className="w-11 h-11 rounded-full bg-white border border-amber-300 text-amber-700 flex items-center justify-center mx-auto">
            <WifiOff size={20} />
          </div>
          <h4 className="text-sm font-bold text-slate-900">
            Signed in as {connectedEmail} (Offline)
          </h4>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            No need to sign in again. Keep marking attendance or updating records offline — your data is saved locally and will automatically upload to Google Drive when mobile internet turns ON.
          </p>
        </div>
      ) : isRestoringSession ? (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex flex-col items-center text-center space-y-2">
          <Loader2 size={24} className="animate-spin text-blue-600" />
          <p className="text-xs font-bold text-slate-800">
            Restoring persistent Google Drive session for {connectedEmail}...
          </p>
        </div>
      ) : needsAuth || !token ? (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex flex-col items-center text-center space-y-4">
          <div className="p-3 rounded-full bg-white border border-slate-200 text-blue-600">
            <FolderOpen size={24} />
          </div>
          <div className="max-w-md space-y-1.5">
            <h4 className="text-sm font-bold text-slate-900">
              {hasSavedAccount ? 'Confirm Mobile Gmail Session (One Tap)' : 'Connect Your Mobile Gmail to Google Drive'}
            </h4>
            <p className="text-xs text-slate-600">
              {hasSavedAccount
                ? `Account ${connectedEmail} is saved. Browser security paused silent token refresh — tap once below to verify and upload any queued changes immediately.`
                : 'Tap "Sign in with Google" to pick the Gmail account already signed into your mobile phone. Once linked, your school data backs up automatically.'}
            </p>
          </div>

          {!hasSavedAccount && (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 px-3 py-2 rounded-lg cursor-pointer max-w-md text-left">
              <input
                type="checkbox"
                checked={enableAutoOnSignIn}
                onChange={e => setEnableAutoOnSignIn(e.target.checked)}
                className="rounded text-blue-600 focus:ring-blue-500 shrink-0"
              />
              <span>
                Automatically upload app changes to Google Drive (auto-syncs queued offline edits when internet turns ON)
              </span>
            </label>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSignIn(false)}
              disabled={isLoggingIn || !isOnline}
              className="gsi-material-button inline-flex items-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-md shadow-xs text-slate-800 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <div className="gsi-material-button-content-wrapper flex items-center gap-2.5">
                <div className="gsi-material-button-icon w-5 h-5 shrink-0">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn
                    ? 'Connecting Google Drive...'
                    : hasSavedAccount
                    ? 'Resume Google Drive Session'
                    : 'Sign in with Google'}
                </span>
              </div>
            </button>
            {hasSavedAccount && (
              <button
                type="button"
                onClick={() => handleSignIn(true)}
                disabled={isLoggingIn || !isOnline}
                className="px-3.5 py-2.5 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                Switch Google Account
              </button>
            )}
            {!hasSavedAccount && <PWAInstallButton />}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="text-xs text-slate-600">
              <span className="font-bold text-slate-900">Folder:</span>{' '}
              <span className="font-mono text-blue-800">My Drive / GBELS School Backups</span>
              <span className="ml-2 text-slate-400">·</span>
              <span className="ml-2 font-mono">{backups.length} backup file(s)</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => loadBackupsList(token)}
                disabled={isLoadingList}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={14} className={isLoadingList ? 'animate-spin' : ''} />
                <span>Refresh List</span>
              </button>

              <button
                type="button"
                onClick={handleCreateNewBackup}
                disabled={isUploading}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {isUploading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Uploading Snapshot...</span>
                  </>
                ) : (
                  <>
                    <CloudUpload size={15} />
                    <span>Save Dated Snapshot to Drive</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {driveProgress && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-blue-900">
                <span className="truncate">{driveProgress.stage}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono">{driveProgress.percent}%</span>
                  <button
                    type="button"
                    onClick={handleCancelDriveTask}
                    className="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-[11px] font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
              <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, driveProgress.percent))}%` }}
                />
              </div>
            </div>
          )}

          {/* Saved Backups Table */}
          {isLoadingList && backups.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin text-blue-600" />
              <span>Loading saved Google Drive backups...</span>
            </div>
          ) : backups.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/70 space-y-1.5">
              <p className="text-xs font-bold text-slate-700">No Google Drive backups saved yet</p>
              <p className="text-[11px] text-slate-500">
                Click "Save Dated Snapshot to Drive" or "Sync Now" above to upload your first complete school backup.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Backup File Name</th>
                    <th className="py-2.5 px-3">Last Saved</th>
                    <th className="py-2.5 px-3">Size</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {backups.map(file => {
                    const isBusy = busyFileId === file.id;
                    return (
                      <tr key={file.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                          <div className="flex items-center gap-2">
                            <span>{file.name}</span>
                            {file.webViewLink && (
                              <a
                                href={file.webViewLink}
                                target="_blank"
                                rel="noreferrer"
                                className="text-blue-600 hover:text-blue-800"
                                title="Open in Google Drive"
                              >
                                <ExternalLink size={12} />
                              </a>
                            )}
                          </div>
                          {file.description && (
                            <p className="font-sans font-normal text-[11px] text-slate-500 mt-0.5">
                              {file.description}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {formatDateTime(file.modifiedTime)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {formatBytes(file.size)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setPendingConfirm({ type: 'overwrite', file })}
                              className="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Update this Drive file with latest local data"
                            >
                              <RotateCcw size={12} />
                              <span>Update</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setPendingConfirm({ type: 'restore', file })}
                              className="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Download & restore school database from this Drive backup"
                            >
                              {isBusy ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                              <span>Restore</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setPendingConfirm({ type: 'delete', file })}
                              className="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Delete backup file from Google Drive"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Explicit Confirmation Modal for Auto-Sync Opt-In, Overwrite, Restore, or Delete */}
      {pendingConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  pendingConfirm.type === 'delete'
                    ? 'bg-rose-100 text-rose-700'
                    : pendingConfirm.type === 'restore'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-blue-100 text-blue-700'
                }`}
              >
                <AlertTriangle size={20} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  {pendingConfirm.type === 'enable_auto_sync'
                    ? 'Enable Automatic Google Drive Sync?'
                    : pendingConfirm.type === 'delete'
                    ? 'Delete Google Drive Backup?'
                    : pendingConfirm.type === 'overwrite'
                    ? 'Update Existing Google Drive Backup?'
                    : 'Restore Database from Google Drive?'}
                </h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {pendingConfirm.type === 'enable_auto_sync' && (
                    <>
                      Every school update (attendance, student profiles, marks, certificates, letters) made online or offline will automatically queue and upload to{' '}
                      <strong className="font-mono text-slate-900">GBELS_AGSPM_Auto_Live_Backup.json</strong> inside your Google Drive folder{' '}
                      <strong className="font-mono text-slate-900">GBELS School Backups</strong> whenever internet is connected.
                    </>
                  )}
                  {pendingConfirm.type === 'delete' && (
                    <>
                      Are you sure you want to permanently delete{' '}
                      <strong className="font-mono text-slate-900">{pendingConfirm.file.name}</strong> from your Google Drive? This action cannot be undone.
                    </>
                  )}
                  {pendingConfirm.type === 'overwrite' && (
                    <>
                      Are you sure you want to overwrite{' '}
                      <strong className="font-mono text-slate-900">{pendingConfirm.file.name}</strong> in Google Drive with your current school database?
                    </>
                  )}
                  {pendingConfirm.type === 'restore' && (
                    <>
                      Are you sure you want to restore all school records (Students, Teachers, Holidays, Attendance, Marks, Letters &amp; Archive) from{' '}
                      <strong className="font-mono text-slate-900">{pendingConfirm.file.name}</strong>? Current local records will be replaced by this backup.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                className={`px-4 py-2 rounded-lg text-white text-xs font-bold cursor-pointer ${
                  pendingConfirm.type === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : pendingConfirm.type === 'restore'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {pendingConfirm.type === 'enable_auto_sync'
                  ? 'Confirm & Enable Auto-Sync'
                  : pendingConfirm.type === 'delete'
                  ? 'Confirm Delete'
                  : pendingConfirm.type === 'restore'
                  ? 'Confirm Restore'
                  : 'Confirm Update'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
