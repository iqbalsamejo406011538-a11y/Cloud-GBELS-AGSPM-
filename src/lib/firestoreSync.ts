import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, auth, handleFirestoreError, OperationType } from './firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_TEACHER_PERMISSIONS,
  ADMIN_FULL_PERMISSIONS,
  SCHOOL_DOC_ID,
  getRoleDisplayLabel,
  isAdminRole,
  resolveEffectivePermissions,
} from './cloudRbac';
import {
  clampStrUtf8,
  nonEmptyTrimmedUtf8,
  optionalStrUtf8,
  prepareFieldForCloud,
  resolveFieldFromCloud,
  safeNum,
  stripUndefinedDeep,
  toFirestoreSafeId,
  uploadChunkedBlobToCloud,
  downloadChunkedBlobFromCloud,
  utf8ByteLength,
} from './cloudMedia';
import {
  AppUser,
  AttendanceRecord,
  CertificateRecord,
  CloudSyncState,
  DigitalArchiveEntry,
  ExamPaper,
  InstitutionalSettings,
  LeaveRequest,
  MarksRecord,
  OMREvaluation,
  OutwardDakRecord,
  QuestionItem,
  SavedBook,
  SchoolRequirementEstimate,
  SmsLogEntry,
  SmsSettingsConfig,
  StaffAccountRecord,
  StaffPermissions,
  Student,
  StudentTestRecord,
  SubjectItem,
  Teacher,
  TeacherAttendance,
  TextbookDistributionRecord,
  TextbookItem,
  UserRole,
  WeeklyTimetable,
} from '../types';
import { persistModuleKey, StorageService, STORAGE_KEYS } from './storage';
import {
  applyIncrementalDownloadTx,
  clearPendingMutationsTx,
  countPendingMutations,
  enqueueMissingDocsTx,
  enqueueSinglePendingMutationTx,
  getAllMirrorStats,
  getAllSyncCursors,
  getMirrorCollectionData,
  getMirrorCollectionIds,
  getPendingMutationStatsByCollection,
  getSyncCursor,
  listPendingMutations,
  loadAllPermanentStudentMedia,
  makeMirrorDocKey,
  recordCollectionDiffTx,
  recordCollectionSyncErrorTx,
  recordPendingMutationErrorTx,
  recordPendingMutationErrorsBatchTx,
  resetPermissionErrorBackoffsTx,
  savePermanentArchive,
  savePermanentRecord,
  saveSyncCursor,
  stripServerManagedFields,
  updateCollectionCursorHealthTx,
  type PendingCollectionStats,
  type PendingMutationRecord,
  type StudentMediaVault,
  type SyncCursorRecord,
} from './indexedDBStorage';
import {
  SYNC_DOMAIN_COLLECTIONS,
  applyCollectionToStorageAndUI,
  dedupeAttendanceRecords,
  dedupeTeacherAttendanceRecords,
  hydrateFromIndexedDBMirrorAsync,
  persistSharedConfigLocally,
  resolveConflictPayload,
} from './bidirectionalSyncCore';
import { mergeSmsSettings } from './sindhiSms';
import { sortOutwardRecords } from './utils';
import { isAbortError, throwIfAborted, yieldToMain, type BackupProgress } from './backupCodec';

export const CLOUD_CONFIG_UPDATED_EVENT = 'gbels-cloud-config-updated';
export const CLOUD_NOTICE_EVENT = 'gbels-cloud-notice';
export const CLOUD_SYNC_COMPLETED_EVENT = 'gbels-cloud-sync-completed';

export interface CloudIdentityResolution {
  authorized: boolean;
  reason?: 'email_unverified' | 'not_authorized' | 'deactivated';
  email: string;
  uid: string;
  user?: AppUser;
  staffAccount?: StaffAccountRecord;
  permissions?: StaffPermissions;
}

export interface CloudBackupSnapshotMeta {
  id: string;
  label: string;
  summary: Record<string, number | string>;
  blobId: string;
  createdByUid: string;
  createdByEmail: string;
  createdAtText: string;
}

export interface CloudSchoolCallbacks {
  onStudents?: (items: Student[]) => void;
  onTeachers?: (items: Teacher[]) => void;
  onAttendance?: (items: AttendanceRecord[]) => void;
  onTeacherAttendance?: (items: TeacherAttendance[]) => void;
  onLeaves?: (items: LeaveRequest[]) => void;
  onSubjects?: (items: SubjectItem[]) => void;
  onMarks?: (items: MarksRecord[]) => void;
  onStudentTests?: (items: StudentTestRecord[]) => void;
  onQuestions?: (items: QuestionItem[]) => void;
  onCertificates?: (items: CertificateRecord[]) => void;
  onOutward?: (items: OutwardDakRecord[]) => void;
  onArchive?: (items: DigitalArchiveEntry[]) => void;
  onTimetables?: (items: WeeklyTimetable[]) => void;
  onEstimates?: (items: SchoolRequirementEstimate[]) => void;
  onSmsLogs?: (items: SmsLogEntry[]) => void;
  onSettings?: (settings: InstitutionalSettings) => void;
  onSmsSettings?: (cfg: SmsSettingsConfig) => void;
  onTextbookItems?: (items: TextbookItem[]) => void;
  onTextbookDistributions?: (records: TextbookDistributionRecord[]) => void;
  onPapers?: (papers: ExamPaper[]) => void;
  onOMR?: (omr: OMREvaluation[]) => void;
  onSavedBooks?: (books: SavedBook[]) => void;
  onAuthorizationRevoked?: (reason: 'deactivated' | 'removed') => void;
}

// =============================================================================
// GLOBAL CLOUD SYNC STATUS STORE
// =============================================================================

const LAST_BIDIRECTIONAL_SYNC_KEY = 'gbels_last_bidirectional_sync_v1';
const AUTO_SYNC_INTERVAL_KEY = 'gbels_auto_sync_interval_ms_v1';
export const DEFAULT_AUTO_SYNC_INTERVAL_MS = 180_000; // 3 minutes default; 0 = Manual Only
export const AUTO_SYNC_INTERVAL_CHANGED_EVENT = 'gbels-auto-sync-interval-changed';

export function getAutoSyncIntervalMs(): number {
  if (typeof window === 'undefined') return DEFAULT_AUTO_SYNC_INTERVAL_MS;
  try {
    const raw = window.localStorage.getItem(AUTO_SYNC_INTERVAL_KEY);
    if (raw === null) return DEFAULT_AUTO_SYNC_INTERVAL_MS;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_AUTO_SYNC_INTERVAL_MS;
  } catch {
    return DEFAULT_AUTO_SYNC_INTERVAL_MS;
  }
}

export function setAutoSyncIntervalMs(ms: number): number {
  const safeMs = Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : DEFAULT_AUTO_SYNC_INTERVAL_MS;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(AUTO_SYNC_INTERVAL_KEY, String(safeMs));
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent(AUTO_SYNC_INTERVAL_CHANGED_EVENT, { detail: safeMs }));
  }
  updateSyncState({ autoSyncIntervalMs: safeMs });
  return safeMs;
}

function readPersistedSyncMeta(): { lastSyncedAt?: string; lastSyncSummary?: string } {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LAST_BIDIRECTIONAL_SYNC_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writePersistedSyncMeta(patch: { lastSyncedAt?: string; lastSyncSummary?: string }): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = readPersistedSyncMeta();
    window.localStorage.setItem(LAST_BIDIRECTIONAL_SYNC_KEY, JSON.stringify({ ...prev, ...patch }));
  } catch {
    // ignore quota error
  }
}

const persistedMeta = readPersistedSyncMeta();
let syncState: CloudSyncState = {
  status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
  lastSyncedAt: persistedMeta.lastSyncedAt,
  lastSyncSummary: persistedMeta.lastSyncSummary,
  pendingOperations: 0,
  pendingUploadCount: 0,
  mirrorRecordCount: 0,
  autoSyncIntervalMs: getAutoSyncIntervalMs(),
};

const clampStr = (val: unknown, maxBytes: number): string => clampStrUtf8(val, maxBytes, maxBytes);
const optionalStr = optionalStrUtf8;
const nonEmptyTrimmed = nonEmptyTrimmedUtf8;

let activeMirrorCallbacks: CloudSchoolCallbacks | undefined = undefined;
let activeCanDeleteRecords = false;
let activeUserRole: UserRole | undefined = undefined;
let activeUserPermissions: StaffPermissions | undefined = undefined;
let activeIdentityUnauthorized = false;
let identityResolvedForUid: string | null = null;
let activeIdentityResolvePromise: Promise<CloudIdentityResolution | null> | null = null;
const reconciledCloudMissingCollections = new Set<string>();
const syncListeners = new Set<(state: CloudSyncState) => void>();

const TEACHER_WRITABLE_SHARED_CONFIGS = new Set<string>([
  'mcq_marksheet',
  'exam_slips',
  'annual_result_students',
  'grand_test_subjects',
  'qr_scan_history',
]);

/**
 * Mirrors firestore.rules collection-level write permissions verbatim so teachers
 * do not hammer Firestore with doomed permission-denied retries.
 */
export function canWriteCollectionForRole(
  colName: string,
  role?: UserRole,
  perms?: StaffPermissions,
  docId?: string
): boolean {
  if (activeIdentityUnauthorized) return false;
  if (!role) return true; // Local offline queuing allowed; network push gates via ensureCloudIdentityResolved()
  if (isAdminRole(role)) return true;
  if (!perms) return false;

  switch (colName) {
    case 'teachers':
    case 'subjects':
    case 'timetables':
    case 'estimates':
      return false;
    case 'students':
    case 'textbooks':
      return Boolean(perms.canAddEditStudents);
    case 'attendance':
    case 'teacher_attendance':
    case 'leaves':
      return Boolean(perms.canMarkAttendance);
    case 'marks':
    case 'student_tests':
    case 'questions':
    case 'papers':
    case 'omr_records':
    case 'books':
      return Boolean(perms.canEnterMarks);
    case 'certificates':
      return Boolean(perms.canGenerateCertificates);
    case 'outward':
    case 'office_letters':
      return Boolean(perms.canManageOutward);
    case 'archive':
      return Boolean(perms.canUploadArchive);
    case 'sms_logs':
      return Boolean(
        perms.canMarkAttendance || perms.canEnterMarks || perms.canAddEditStudents
      );
    case 'settings':
      return Boolean(perms.canEditSettings);
    case 'shared_configs':
      return Boolean(
        perms.canEditSettings ||
          (docId && TEACHER_WRITABLE_SHARED_CONFIGS.has(docId) && perms.canEnterMarks)
      );
    default:
      return true;
  }
}

/**
 * Mirrors firestore.rules collection-level delete permissions verbatim.
 */
export function canDeleteCollectionForRole(
  colName: string,
  role?: UserRole,
  perms?: StaffPermissions
): boolean {
  if (!role) return false;
  if (isAdminRole(role)) return true;
  if (!perms?.canDeleteRecords) return false;

  switch (colName) {
    case 'students':
    case 'attendance':
    case 'teacher_attendance':
    case 'marks':
    case 'student_tests':
    case 'questions':
    case 'papers':
    case 'omr_records':
    case 'books':
    case 'archive':
    case 'textbooks':
      return true;
    case 'teachers':
    case 'leaves':
    case 'subjects':
    case 'certificates':
    case 'outward':
    case 'office_letters':
    case 'timetables':
    case 'estimates':
    case 'sms_logs':
    case 'settings':
    case 'shared_configs':
    default:
      return false;
  }
}

function updateSyncState(patch: Partial<CloudSyncState>) {
  syncState = { ...syncState, ...patch };
  if (patch.lastSyncedAt || patch.lastSyncSummary) {
    writePersistedSyncMeta({
      lastSyncedAt: patch.lastSyncedAt ?? syncState.lastSyncedAt,
      lastSyncSummary: patch.lastSyncSummary ?? syncState.lastSyncSummary,
    });
  }
  syncListeners.forEach((cb) => {
    try {
      cb(syncState);
    } catch {
      // ignore listener errors
    }
  });
}

function computeHonestSyncStatus(params: {
  pendingUploadCount: number;
  moduleErrorCount: number;
  hasSyncedAt: boolean;
}): CloudSyncState['status'] {
  if (!isBrowserOnline()) return 'offline';
  if (params.moduleErrorCount > 0) return 'error';
  if (params.pendingUploadCount > 0) return 'pending';
  return params.hasSyncedAt ? 'synced' : 'idle';
}

export async function refreshSyncMetricsFromIndexedDB(): Promise<{
  pendingUploadCount: number;
  mirrorRecordCount: number;
  moduleErrorCount: number;
}> {
  const [pendingUploadCount, mirrorStats, pendingStats, cursors] = await Promise.all([
    countPendingMutations(),
    getAllMirrorStats(),
    getPendingMutationStatsByCollection(),
    getAllSyncCursors(),
  ]);
  let moduleErrorCount = 0;
  for (const s of Object.values(pendingStats)) {
    if (s.errorCount > 0) moduleErrorCount++;
  }
  for (const c of Object.values(cursors)) {
    if (c.lastError) moduleErrorCount++;
  }
  const nextStatus =
    syncState.status === 'syncing'
      ? 'syncing'
      : computeHonestSyncStatus({
          pendingUploadCount,
          moduleErrorCount,
          hasSyncedAt: Boolean(syncState.lastSyncedAt),
        });
  updateSyncState({
    status: nextStatus,
    pendingUploadCount,
    mirrorRecordCount: mirrorStats.totalRecords,
    moduleErrorCount,
  });
  return { pendingUploadCount, mirrorRecordCount: mirrorStats.totalRecords, moduleErrorCount };
}

export async function getDetailedSyncDiagnostics(): Promise<{
  pendingMutations: PendingMutationRecord[];
  pendingByCollection: Record<string, PendingCollectionStats>;
  cursors: Record<string, SyncCursorRecord>;
  mirrorStats: { totalRecords: number; byCollection: Record<string, number> };
}> {
  const [pendingMutations, pendingByCollection, cursors, mirrorStats] = await Promise.all([
    listPendingMutations(),
    getPendingMutationStatsByCollection(),
    getAllSyncCursors(),
    getAllMirrorStats(),
  ]);
  return { pendingMutations, pendingByCollection, cursors, mirrorStats };
}

export function getCloudSyncState(): CloudSyncState {
  return syncState;
}

export function subscribeCloudSyncStatus(cb: (state: CloudSyncState) => void): () => void {
  syncListeners.add(cb);
  cb(syncState);
  return () => {
    syncListeners.delete(cb);
  };
}

export function useCloudSyncStatus(): CloudSyncState {
  const [state, setState] = useState<CloudSyncState>(() => getCloudSyncState());
  useEffect(() => {
    return subscribeCloudSyncStatus(setState);
  }, []);
  return state;
}

function emitCloudNotice(type: 'info' | 'success' | 'warning' | 'error', message: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CLOUD_NOTICE_EVENT, { detail: { type, message } }));
}

// Tracks known server document hashes per collection so unchanged docs are NOT re-written
const knownCollectionDocs = new Map<string, Map<string, string>>();
const existingCloudDocIds = new Map<string, Set<string>>();
const preloadedCollections = new Set<string>();

const PENDING_CLOUD_MODULES_KEY = 'gbels_cloud_pending_modules_v1';
const PENDING_SHARED_CONFIGS_KEY = 'gbels_cloud_pending_shared_configs_v1';
export const CLOUD_QUEUE_RETRY_EVENT = 'gbels-cloud-queue-retry';

function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function readPendingMap(storageKey: string): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writePendingMap(storageKey: string, map: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(map));
    }
  } catch {
    // ignore storage quota errors on tiny dirty flags
  }
}

export function markCloudModuleDirty(colKey: string): void {
  if (!colKey) return;
  const map = readPendingMap(PENDING_CLOUD_MODULES_KEY);
  map[colKey] = Date.now();
  writePendingMap(PENDING_CLOUD_MODULES_KEY, map);
}

export function clearCloudModuleDirty(colKey: string): void {
  if (!colKey) return;
  const map = readPendingMap(PENDING_CLOUD_MODULES_KEY);
  if (colKey in map) {
    delete map[colKey];
    writePendingMap(PENDING_CLOUD_MODULES_KEY, map);
  }
}

export function hasPendingCloudModule(colKey: string): boolean {
  const map = readPendingMap(PENDING_CLOUD_MODULES_KEY);
  return Boolean(map[colKey]);
}

export function markSharedConfigDirty(configId: string): void {
  if (!configId) return;
  const map = readPendingMap(PENDING_SHARED_CONFIGS_KEY);
  map[configId] = Date.now();
  writePendingMap(PENDING_SHARED_CONFIGS_KEY, map);
}

export function clearSharedConfigDirty(configId: string): void {
  if (!configId) return;
  const map = readPendingMap(PENDING_SHARED_CONFIGS_KEY);
  if (configId in map) {
    delete map[configId];
    writePendingMap(PENDING_SHARED_CONFIGS_KEY, map);
  }
}

export function hasPendingSharedConfig(configId: string): boolean {
  const map = readPendingMap(PENDING_SHARED_CONFIGS_KEY);
  return Boolean(map[configId]);
}

export function getPendingCloudModules(): { modules: string[]; sharedConfigs: string[] } {
  return {
    modules: Object.keys(readPendingMap(PENDING_CLOUD_MODULES_KEY)),
    sharedConfigs: Object.keys(readPendingMap(PENDING_SHARED_CONFIGS_KEY)),
  };
}

export function hasAnyPendingCloudData(): boolean {
  const { modules, sharedConfigs } = getPendingCloudModules();
  return modules.length > 0 || sharedConfigs.length > 0;
}

export function seedKnownCollectionIds(colName: string, ids: Iterable<string>): void {
  const idSet = getExistingIdSet(colName);
  for (const id of ids) {
    if (id) idSet.add(id);
  }
  preloadedCollections.add(colName);
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results: R[] = new Array(items.length);
  let nextIdx = 0;
  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= items.length) break;
        results[idx] = await fn(items[idx], idx);
      }
    })
  );
  return results;
}

function getCollectionHashMap(colKey: string): Map<string, string> {
  let map = knownCollectionDocs.get(colKey);
  if (!map) {
    map = new Map<string, string>();
    knownCollectionDocs.set(colKey, map);
  }
  return map;
}

function getExistingIdSet(colKey: string): Set<string> {
  let set = existingCloudDocIds.get(colKey);
  if (!set) {
    set = new Set<string>();
    existingCloudDocIds.set(colKey, set);
  }
  return set;
}

function stableHash(obj: unknown): string {
  try {
    return JSON.stringify(obj);
  } catch {
    return String(Date.now());
  }
}

export function resetCloudSyncCaches(): void {
  knownCollectionDocs.clear();
  existingCloudDocIds.clear();
  preloadedCollections.clear();
  reconciledCloudMissingCollections.clear();
  activeCanDeleteRecords = false;
  activeUserRole = undefined;
  activeUserPermissions = undefined;
  activeIdentityUnauthorized = false;
  identityResolvedForUid = null;
  activeIdentityResolvePromise = null;
  updateSyncState({
    status: !isBrowserOnline() ? 'offline' : 'idle',
    activeRole: undefined,
    displayRoleLabel: undefined,
    connectedEmail: undefined,
    lastError: undefined,
    moduleErrorCount: 0,
    pendingOperations: 0,
  });
}

async function resetBackoffsForResolvedRole(role: UserRole, perms: StaffPermissions): Promise<void> {
  const allTargets = ['settings', 'shared_configs', ...SYNC_DOMAIN_COLLECTIONS];
  const writableCols = allTargets.filter((c) => canWriteCollectionForRole(c, role, perms));
  const deletableCols = allTargets.filter((c) => canDeleteCollectionForRole(c, role, perms));
  await resetPermissionErrorBackoffsTx(writableCols, deletableCols);
}

async function ensureCloudIdentityResolved(): Promise<CloudIdentityResolution | null> {
  const fbUser = auth.currentUser;
  if (!fbUser || !isBrowserOnline()) return null;
  const uid = toFirestoreSafeId(fbUser.uid, 'uid');
  if (
    identityResolvedForUid === uid &&
    activeUserRole &&
    !activeIdentityUnauthorized
  ) {
    return {
      authorized: true,
      email: (fbUser.email || '').toLowerCase(),
      uid,
      permissions: activeUserPermissions,
    };
  }
  if (activeIdentityResolvePromise) {
    return activeIdentityResolvePromise;
  }
  activeIdentityResolvePromise = (async () => {
    try {
      return await resolveCloudIdentityOnAuth(fbUser, StorageService.getSettings());
    } catch (err) {
      console.warn('Cloud identity assurance deferred:', err);
      return null;
    } finally {
      activeIdentityResolvePromise = null;
    }
  })();
  return activeIdentityResolvePromise;
}

// =============================================================================
// AUTHENTICATION, BOOTSTRAP & STAFF RBAC ACCOUNTS
// =============================================================================

function mapStaffDocToRecord(id: string, data: Record<string, any>): StaffAccountRecord {
  const role = (data.role || 'teacher_1') as StaffAccountRecord['role'];
  return {
    id,
    email: String(data.email || '').toLowerCase(),
    name: String(data.name || ''),
    role,
    displayRoleLabel: String(data.displayRoleLabel || getRoleDisplayLabel(role)),
    mobileNumber: data.mobileNumber ? String(data.mobileNumber) : '',
    cnic: data.cnic ? String(data.cnic) : '',
    designation: data.designation ? String(data.designation) : '',
    isActive: data.isActive !== false,
    permissions: resolveEffectivePermissions(role, data.permissions),
    linkedUid: data.linkedUid ? String(data.linkedUid) : undefined,
    createdByUid: data.createdByUid ? String(data.createdByUid) : undefined,
  };
}

export async function resolveCloudIdentityOnAuth(
  firebaseUser: FirebaseUser,
  schoolSettings?: InstitutionalSettings
): Promise<CloudIdentityResolution> {
  const uid = toFirestoreSafeId(firebaseUser.uid, 'uid');
  const email = (firebaseUser.email || '').trim().toLowerCase();

  if (!email || !firebaseUser.emailVerified) {
    return {
      authorized: false,
      reason: 'email_unverified',
      email,
      uid,
    };
  }

  updateSyncState({ status: 'syncing', connectedEmail: email, lastError: undefined });

  const isBootstrappedAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  // Check /admins/{uid}
  let isAdminDoc = false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    isAdminDoc = adminSnap.exists();
  } catch (error) {
    if (!isBootstrappedAdmin) {
      isAdminDoc = false;
    } else {
      handleFirestoreError(error, OperationType.GET, `admins/${uid}`);
    }
  }

  // Bootstrap Admin docs & Root School Master Gate if needed
  if (isBootstrappedAdmin && !isAdminDoc) {
    try {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email,
        name: clampStr(firebaseUser.displayName || schoolSettings?.headmasterName || 'School Head / Principal', 120),
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      isAdminDoc = true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
    }
  }

  if (isBootstrappedAdmin || isAdminDoc) {
    // Ensure /schools/main Master Gate doc exists
    try {
      const schoolRef = doc(db, 'schools', SCHOOL_DOC_ID);
      const schoolSnap = await getDoc(schoolRef);
      if (!schoolSnap.exists()) {
        const s = schoolSettings || StorageService.getSettings();
        await setDoc(schoolRef, {
          id: SCHOOL_DOC_ID,
          schoolName: clampStr(s.schoolName || 'GBELS Abdul Ghafoor Samejo Paro Mehlani', 200),
          shortName: clampStr(s.shortName || 'GBELS AGSPM', 60),
          semisCode: clampStr(s.semisCode || '406011538', 40),
          district: clampStr(s.district || 'Tando Muhammad Khan', 80),
          ownerUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `schools/${SCHOOL_DOC_ID}`);
    }

    // Ensure slot-admin exists in /staff_accounts
    try {
      const slotAdminRef = doc(db, 'staff_accounts', 'slot-admin');
      const slotAdminSnap = await getDoc(slotAdminRef);
      if (!slotAdminSnap.exists()) {
        await setDoc(slotAdminRef, {
          id: 'slot-admin',
          email,
          name: clampStr(firebaseUser.displayName || schoolSettings?.headmasterName || 'School Head / Principal', 120),
          role: 'admin',
          displayRoleLabel: 'Admin (School Head / Principal)',
          designation: 'Headmaster / Principal',
          isActive: true,
          permissions: { ...ADMIN_FULL_PERMISSIONS },
          linkedUid: uid,
          createdByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'staff_accounts/slot-admin');
    }

    // Ensure /users/{uid} exists
    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      const displayName = clampStr(
        firebaseUser.displayName || schoolSettings?.headmasterName || 'School Head / Principal',
        120
      );
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid,
          email,
          name: displayName,
          role: 'admin',
          displayRoleLabel: 'Admin (School Head / Principal)',
          staffAccountId: 'slot-admin',
          isActive: true,
          lastLoginAt: new Date().toISOString(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          name: displayName,
          lastLoginAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }

    const adminUser: AppUser = {
      id: uid,
      firebaseUid: uid,
      email,
      name: firebaseUser.displayName || schoolSettings?.headmasterName || 'School Head / Principal',
      mobileNumber: schoolSettings?.contactNumber || '',
      cnic: schoolSettings?.headmasterCnic || '',
      username: email.split('@')[0] || 'admin',
      passwordHash: '',
      passwordSalt: '',
      role: 'admin',
      displayRoleLabel: 'Admin (School Head / Principal)',
      staffAccountId: 'slot-admin',
      permissions: { ...ADMIN_FULL_PERMISSIONS },
      isActive: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      authMode: 'firebase_cloud',
    };

    activeCanDeleteRecords = true;
    activeUserRole = 'admin';
    activeUserPermissions = { ...ADMIN_FULL_PERMISSIONS };
    activeIdentityUnauthorized = false;
    identityResolvedForUid = uid;
    await resetBackoffsForResolvedRole('admin', activeUserPermissions);
    updateSyncState({
      status: !isBrowserOnline() ? 'offline' : 'idle',
      activeRole: 'admin',
      displayRoleLabel: adminUser.displayRoleLabel,
      connectedEmail: email,
    });

    return {
      authorized: true,
      email,
      uid,
      user: adminUser,
      permissions: { ...ADMIN_FULL_PERMISSIONS },
    };
  }

  // Non-admin user: query staff_accounts by exact verified email (enforced by PII isolation rules!)
  let matchedStaff: StaffAccountRecord | null = null;
  let foundDeactivated = false;
  try {
    const q = query(collection(db, 'staff_accounts'), where('email', '==', email), limit(5));
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const rec = mapStaffDocToRecord(d.id, d.data());
      if (rec.isActive) {
        if (!matchedStaff) matchedStaff = rec;
      } else {
        foundDeactivated = true;
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'staff_accounts');
  }

  if (!matchedStaff) {
    activeIdentityUnauthorized = true;
    identityResolvedForUid = null;
    updateSyncState({
      status: 'idle',
      activeRole: 'unauthorized',
      connectedEmail: email,
      lastError: foundDeactivated ? 'Account deactivated by Admin' : 'Email not authorized by Admin',
    });
    return {
      authorized: false,
      reason: foundDeactivated ? 'deactivated' : 'not_authorized',
      email,
      uid,
    };
  }

  const staff: StaffAccountRecord = matchedStaff;

  // Claim linkedUid on staff_accounts if not yet linked
  if (staff.linkedUid !== uid) {
    try {
      await updateDoc(doc(db, 'staff_accounts', staff.id), {
        linkedUid: uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `staff_accounts/${staff.id}`);
    }
  }

  // Ensure /users/{uid} matches the claimed invite (including role/staffAccountId/isActive repair if reassigned)
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    const resolvedName = clampStr(staff.name || firebaseUser.displayName || email.split('@')[0], 120);
    const resolvedDisplayLabel = clampStr(staff.displayRoleLabel || getRoleDisplayLabel(staff.role), 80);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid,
        email,
        name: resolvedName,
        role: staff.role,
        displayRoleLabel: resolvedDisplayLabel,
        staffAccountId: staff.id,
        mobileNumber: clampStr(staff.mobileNumber || '', 30),
        cnic: clampStr(staff.cnic || '', 25),
        isActive: true,
        lastLoginAt: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingUser = userSnap.data() || {};
      const needsRoleSync =
        existingUser.role !== staff.role ||
        existingUser.staffAccountId !== staff.id ||
        existingUser.isActive !== true ||
        existingUser.displayRoleLabel !== resolvedDisplayLabel;
      await updateDoc(userRef, {
        name: resolvedName,
        ...(needsRoleSync
          ? {
              role: staff.role,
              displayRoleLabel: resolvedDisplayLabel,
              staffAccountId: staff.id,
              isActive: true,
            }
          : {}),
        mobileNumber: clampStr(staff.mobileNumber || '', 30),
        cnic: clampStr(staff.cnic || '', 25),
        lastLoginAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  const teacherUser: AppUser = {
    id: uid,
    firebaseUid: uid,
    email,
    name: staff.name || firebaseUser.displayName || email.split('@')[0],
    mobileNumber: staff.mobileNumber || '',
    cnic: staff.cnic || '',
    username: email.split('@')[0] || staff.role,
    passwordHash: '',
    passwordSalt: '',
    role: staff.role,
    displayRoleLabel: staff.displayRoleLabel || getRoleDisplayLabel(staff.role),
    staffAccountId: staff.id,
    permissions: staff.permissions,
    isActive: true,
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
    authMode: 'firebase_cloud',
  };

  activeCanDeleteRecords = Boolean(staff.permissions?.canDeleteRecords);
  activeUserRole = staff.role;
  activeUserPermissions = staff.permissions;
  activeIdentityUnauthorized = false;
  identityResolvedForUid = uid;
  await resetBackoffsForResolvedRole(staff.role, staff.permissions);
  updateSyncState({
    status: !isBrowserOnline() ? 'offline' : 'idle',
    activeRole: staff.role,
    displayRoleLabel: teacherUser.displayRoleLabel,
    connectedEmail: email,
  });

  return {
    authorized: true,
    email,
    uid,
    user: teacherUser,
    staffAccount: staff,
    permissions: staff.permissions,
  };
}

export async function listCloudStaffAccounts(): Promise<StaffAccountRecord[]> {
  try {
    const q = query(collection(db, 'staff_accounts'), limit(100));
    const snap = await getDocs(q);
    const list: StaffAccountRecord[] = [];
    snap.forEach((d) => {
      list.push(mapStaffDocToRecord(d.id, d.data()));
    });
    return list.sort((a, b) => a.id.localeCompare(b.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'staff_accounts');
  }
}

export async function saveCloudStaffAccount(account: {
  id: string;
  email: string;
  name: string;
  role: Exclude<UserRole, 'user'>;
  displayRoleLabel?: string;
  mobileNumber?: string;
  cnic?: string;
  designation?: string;
  isActive: boolean;
  permissions: StaffPermissions;
}): Promise<StaffAccountRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');
  const safeId = toFirestoreSafeId(account.id, 'staff');
  const emailLower = account.email.trim().toLowerCase();
  const path = `staff_accounts/${safeId}`;

  try {
    const ref = doc(db, 'staff_accounts', safeId);
    const existing = await getDoc(ref);
    const displayLabel = clampStr(account.displayRoleLabel || getRoleDisplayLabel(account.role), 80);
    const sanitizedPerms = resolveEffectivePermissions(account.role, account.permissions);

    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        email: clampStr(emailLower, 120),
        name: clampStr(account.name.trim() || displayLabel, 120),
        role: account.role,
        displayRoleLabel: displayLabel,
        mobileNumber: clampStr(account.mobileNumber || '', 30),
        cnic: clampStr(account.cnic || '', 25),
        designation: clampStr(account.designation || '', 60),
        isActive: Boolean(account.isActive),
        permissions: sanitizedPerms,
        linkedUid: '',
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const prevData = existing.data();
      const emailChanged = String(prevData.email || '').toLowerCase() !== emailLower;
      await updateDoc(ref, {
        email: clampStr(emailLower, 120),
        name: clampStr(account.name.trim() || displayLabel, 120),
        role: account.role,
        displayRoleLabel: displayLabel,
        mobileNumber: clampStr(account.mobileNumber || '', 30),
        cnic: clampStr(account.cnic || '', 25),
        designation: clampStr(account.designation || '', 60),
        isActive: Boolean(account.isActive),
        permissions: sanitizedPerms,
        linkedUid: emailChanged ? '' : prevData.linkedUid || '',
        updatedAt: serverTimestamp(),
      });

      // Keep linked /users/{linkedUid} profile synchronized if already claimed
      if (!emailChanged && prevData.linkedUid) {
        try {
          await updateDoc(doc(db, 'users', String(prevData.linkedUid)), {
            name: clampStr(account.name.trim() || displayLabel, 120),
            role: account.role,
            displayRoleLabel: displayLabel,
            staffAccountId: safeId,
            mobileNumber: clampStr(account.mobileNumber || '', 30),
            cnic: clampStr(account.cnic || '', 25),
            isActive: Boolean(account.isActive),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal if user doc wasn't created yet
        }
      }

      // Sync /admins/{linkedUid} if promoting/demoting an Admin
      if (!emailChanged && prevData.linkedUid) {
        if (account.role === 'admin' && account.isActive) {
          await setDoc(doc(db, 'admins', String(prevData.linkedUid)), {
            uid: String(prevData.linkedUid),
            email: clampStr(emailLower, 120),
            name: clampStr(account.name.trim() || 'School Admin', 120),
            createdByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        } else if (String(prevData.linkedUid) !== uid) {
          await deleteDoc(doc(db, 'admins', String(prevData.linkedUid))).catch(() => {});
        }
      }
    }

    const updatedSnap = await getDoc(ref);
    return mapStaffDocToRecord(safeId, updatedSnap.data() || {});
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudStaffAccount(accountId: string): Promise<void> {
  const safeId = toFirestoreSafeId(accountId, 'staff');
  if (safeId === 'slot-admin') {
    throw new Error('Primary Admin account slot cannot be deleted.');
  }
  const path = `staff_accounts/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'staff_accounts', safeId));
    const linkedUid = snap.exists() ? snap.data()?.linkedUid : undefined;
    await deleteDoc(doc(db, 'staff_accounts', safeId));
    if (linkedUid && linkedUid !== auth.currentUser?.uid) {
      await deleteDoc(doc(db, 'admins', String(linkedUid))).catch(() => {});
      await updateDoc(doc(db, 'users', String(linkedUid)), {
        isActive: false,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// PAYLOAD CONVERTERS (Strict adherence to firebase-blueprint.json & firestore.rules)
// =============================================================================

export interface SyncCollectionResult {
  colName: string;
  attempted: number;
  uploaded: number;
  skipped: number;
  failed: number;
  errors: string[];
}

export interface SyncCollectionOptions {
  skipDeleteCheck?: boolean;
  continueOnItemError?: boolean;
  forceAll?: boolean;
  skipConflictCheck?: boolean;
  forceRetry?: boolean;
  skipLocalPersist?: boolean;
}

function validDateStr(val: unknown, fallback = '2025-01-01'): string {
  const s = String(val ?? '').trim();
  return clampStr(s.length >= 4 ? s : fallback, 30);
}

let cachedStudentMediaMapPromise: Promise<Record<string, StudentMediaVault>> | null = null;
function getCachedStudentMediaMap(): Promise<Record<string, StudentMediaVault>> {
  if (!cachedStudentMediaMapPromise) {
    cachedStudentMediaMapPromise = loadAllPermanentStudentMedia().catch(() => ({}));
    setTimeout(() => {
      cachedStudentMediaMapPromise = null;
    }, 10_000);
  }
  return cachedStudentMediaMapPromise;
}

function classifyStudentMediaField(val: unknown): 'valid' | 'compacted' | 'empty' {
  if (typeof val !== 'string' || !val.trim()) return 'empty';
  if (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('blob://')) {
    return 'valid';
  }
  return val.length >= 120 ? 'valid' : 'compacted';
}

async function toFirestoreStudent(
  s: Student,
  uid: string,
  resolvedSafeId?: string
): Promise<Record<string, any>> {
  const safeId = resolvedSafeId || toFirestoreSafeId(s.id, 'std', s);
  let rawPhoto = typeof s.photoUrl === 'string' ? s.photoUrl : undefined;
  let rawParentCnic = typeof s.parentCnicUrl === 'string' ? s.parentCnicUrl : undefined;
  let rawBForm = typeof s.bFormUrl === 'string' ? s.bFormUrl : undefined;
  const rawPrevCert = typeof s.prevSchoolCertUrl === 'string' ? s.prevSchoolCertUrl : undefined;

  if (
    classifyStudentMediaField(rawPhoto) === 'compacted' ||
    classifyStudentMediaField(rawParentCnic) === 'compacted' ||
    classifyStudentMediaField(rawBForm) === 'compacted'
  ) {
    const mediaMap = await getCachedStudentMediaMap();
    const media = mediaMap[s.id] || mediaMap[safeId];
    if (media) {
      if (classifyStudentMediaField(rawPhoto) === 'compacted' && typeof media.photoUrl === 'string' && media.photoUrl) {
        rawPhoto = media.photoUrl;
      }
      if (classifyStudentMediaField(rawParentCnic) === 'compacted' && typeof media.parentCnicUrl === 'string' && media.parentCnicUrl) {
        rawParentCnic = media.parentCnicUrl;
      }
      if (classifyStudentMediaField(rawBForm) === 'compacted' && typeof media.bFormUrl === 'string' && media.bFormUrl) {
        rawBForm = media.bFormUrl;
      }
    }
  }

  // Never overwrite real images with a truncated <120-char localStorage quota stub
  if (classifyStudentMediaField(rawPhoto) === 'compacted') rawPhoto = undefined;
  if (classifyStudentMediaField(rawParentCnic) === 'compacted') rawParentCnic = undefined;
  if (classifyStudentMediaField(rawBForm) === 'compacted') rawBForm = undefined;

  const [photoUrl, parentCnicUrl, bFormUrl, prevSchoolCertUrl] = await Promise.all([
    prepareFieldForCloud(`std_${safeId}_photo`, rawPhoto, 'image/jpeg'),
    prepareFieldForCloud(`std_${safeId}_cnic`, rawParentCnic, 'image/jpeg'),
    prepareFieldForCloud(`std_${safeId}_bform`, rawBForm, 'image/jpeg'),
    prepareFieldForCloud(`std_${safeId}_prevcert`, rawPrevCert, 'image/jpeg'),
  ]);

  return stripUndefinedDeep({
    id: safeId,
    grNo: clampStr(s.grNo ?? '', 60),
    rollNo: safeNum(s.rollNo, 0),
    name: nonEmptyTrimmed(s.name, 'Student', 140),
    fatherName: clampStr(s.fatherName ?? '', 140),
    casteSurname: optionalStr(s.casteSurname, 100),
    motherName: optionalStr(s.motherName, 140),
    gender: optionalStr(s.gender, 20),
    currentClass: nonEmptyTrimmed(s.currentClass, 'Class 1', 40),
    section: nonEmptyTrimmed(s.section, 'A', 40),
    dob: optionalStr(s.dob, 30),
    dobWords: optionalStr(s.dobWords, 200),
    bFormNo: optionalStr(s.bFormNo, 40),
    fatherCnic: optionalStr(s.fatherCnic, 40),
    guardianPhone: optionalStr(s.guardianPhone, 40),
    address: optionalStr(s.address, 300),
    admissionDate: optionalStr(s.admissionDate, 30),
    admissionClass: optionalStr(s.admissionClass, 40),
    previousSchool: optionalStr(s.previousSchool, 200),
    dateOfLeaving: optionalStr(s.dateOfLeaving, 30),
    reasonOfLeaving: optionalStr(s.reasonOfLeaving, 300),
    conduct: optionalStr(s.conduct, 40),
    bloodGroup: optionalStr(s.bloodGroup, 20),
    photoUrl: optionalStr(photoUrl, 220000),
    parentCnicUrl: optionalStr(parentCnicUrl, 220000),
    bFormUrl: optionalStr(bFormUrl, 220000),
    prevSchoolCertUrl: optionalStr(prevSchoolCertUrl, 220000),
    status: (['Active', 'Struck Off', 'Passed Out', 'Transferred', 'Suspended'].includes(s.status)
      ? s.status
      : 'Active') as Student['status'],
    remarks: optionalStr(s.remarks, 500),
    totalDaysPresent:
      s.totalDaysPresent !== undefined && s.totalDaysPresent !== null
        ? safeNum(s.totalDaysPresent, 0)
        : undefined,
    totalWorkingDays:
      s.totalWorkingDays !== undefined && s.totalWorkingDays !== null
        ? safeNum(s.totalWorkingDays, 0)
        : undefined,
    updatedByUid: uid,
  });
}

async function fromFirestoreStudent(data: Record<string, any>): Promise<Student> {
  const [photoUrl, parentCnicUrl, bFormUrl, prevSchoolCertUrl] = await Promise.all([
    resolveFieldFromCloud(data.photoUrl),
    resolveFieldFromCloud(data.parentCnicUrl),
    resolveFieldFromCloud(data.bFormUrl),
    resolveFieldFromCloud(data.prevSchoolCertUrl),
  ]);

  return {
    id: String(data.id),
    grNo: String(data.grNo || ''),
    rollNo: Number(data.rollNo || 0),
    name: String(data.name || ''),
    fatherName: String(data.fatherName || ''),
    casteSurname: String(data.casteSurname || ''),
    motherName: data.motherName,
    gender: (data.gender || 'Male') as Student['gender'],
    currentClass: (data.currentClass || 'Class 1') as Student['currentClass'],
    section: (data.section || 'A') as Student['section'],
    dob: String(data.dob || ''),
    dobWords: data.dobWords,
    bFormNo: String(data.bFormNo || ''),
    fatherCnic: String(data.fatherCnic || ''),
    guardianPhone: String(data.guardianPhone || ''),
    address: String(data.address || ''),
    admissionDate: String(data.admissionDate || ''),
    admissionClass: (data.admissionClass || data.currentClass || 'Class 1') as Student['admissionClass'],
    previousSchool: data.previousSchool,
    dateOfLeaving: data.dateOfLeaving,
    reasonOfLeaving: data.reasonOfLeaving,
    conduct: (data.conduct || 'Good') as Student['conduct'],
    bloodGroup: data.bloodGroup,
    photoUrl,
    parentCnicUrl,
    bFormUrl,
    prevSchoolCertUrl,
    status: (data.status || 'Active') as Student['status'],
    remarks: data.remarks,
    totalDaysPresent: data.totalDaysPresent,
    totalWorkingDays: data.totalWorkingDays,
  };
}

async function toFirestoreTeacher(
  t: Teacher,
  uid: string,
  resolvedSafeId?: string
): Promise<Record<string, any>> {
  const safeId = resolvedSafeId || toFirestoreSafeId(t.id, 'tch', t);
  const [photoUrl, signatureUrl] = await Promise.all([
    prepareFieldForCloud(`tch_${safeId}_photo`, t.photoUrl, 'image/jpeg'),
    prepareFieldForCloud(`tch_${safeId}_sig`, t.signatureUrl, 'image/png'),
  ]);

  const cleanDocs = await Promise.all(
    (Array.isArray(t.documents) ? t.documents : []).slice(0, 40).map(async (d, idx) => {
      const preparedUrl = await prepareFieldForCloud(
        `tch_${safeId}_doc_${toFirestoreSafeId(d?.id || idx, 'doc')}`,
        d?.fileUrl,
        d?.fileType || 'application/octet-stream'
      );
      return stripUndefinedDeep({
        id: toFirestoreSafeId(d?.id || `doc_${idx}`, 'doc'),
        docType: clampStr(d?.docType || 'Other', 60),
        title: clampStr(d?.title || d?.fileName || 'Document', 200),
        fileUrl: preparedUrl || '',
        fileName: clampStr(d?.fileName || 'file', 200),
        fileType: optionalStr(d?.fileType, 100),
        fileSize: optionalStr(d?.fileSize, 40),
        uploadedAt: clampStr(d?.uploadedAt || new Date().toISOString(), 60),
      });
    })
  );

  return stripUndefinedDeep({
    id: safeId,
    personalNo: optionalStr(t.personalNo, 60),
    name: nonEmptyTrimmed(t.name, 'Teacher', 140),
    fatherName: optionalStr(t.fatherName, 140),
    designation: nonEmptyTrimmed(t.designation, 'PST', 80),
    staffCategory: optionalStr(t.staffCategory, 40),
    bpsGrade: t.bpsGrade !== undefined ? safeNum(t.bpsGrade, 14) : undefined,
    cnic: optionalStr(t.cnic, 40),
    mobile: optionalStr(t.mobile, 40),
    email: optionalStr(t.email, 120),
    qualification: optionalStr(t.qualification, 160),
    dob: optionalStr(t.dob, 30),
    retirementDate: optionalStr(t.retirementDate, 30),
    joiningDate: optionalStr(t.joiningDate, 30),
    currentSchoolJoiningDate: optionalStr(t.currentSchoolJoiningDate, 30),
    assignedClasses: (Array.isArray(t.assignedClasses) ? t.assignedClasses : [])
      .filter((c) => c !== null && c !== undefined)
      .slice(0, 20)
      .map((c) => String(c)),
    assignedSubjects: (Array.isArray(t.assignedSubjects) ? t.assignedSubjects : [])
      .filter((c) => c !== null && c !== undefined)
      .slice(0, 30)
      .map((c) => String(c)),
    status: (['Active', 'On Leave', 'Transferred', 'Retired'].includes(t.status)
      ? t.status
      : 'Active') as Teacher['status'],
    photoUrl: optionalStr(photoUrl, 220000),
    signatureUrl: optionalStr(signatureUrl, 220000),
    address: optionalStr(t.address, 300),
    documents: cleanDocs,
    updatedByUid: uid,
  });
}

async function fromFirestoreTeacher(data: Record<string, any>): Promise<Teacher> {
  const [photoUrl, signatureUrl] = await Promise.all([
    resolveFieldFromCloud(data.photoUrl),
    resolveFieldFromCloud(data.signatureUrl),
  ]);

  const docs = await Promise.all(
    (Array.isArray(data.documents) ? data.documents : []).map(async (d: any) => ({
      ...d,
      fileUrl: (await resolveFieldFromCloud(d?.fileUrl)) || '',
    }))
  );

  return {
    id: String(data.id),
    personalNo: String(data.personalNo || ''),
    name: String(data.name || ''),
    fatherName: String(data.fatherName || ''),
    designation: (data.designation || 'PST') as Teacher['designation'],
    staffCategory: data.staffCategory,
    bpsGrade: Number(data.bpsGrade || 14),
    cnic: String(data.cnic || ''),
    mobile: String(data.mobile || ''),
    email: String(data.email || ''),
    qualification: String(data.qualification || ''),
    dob: data.dob,
    retirementDate: data.retirementDate,
    joiningDate: String(data.joiningDate || ''),
    currentSchoolJoiningDate: String(data.currentSchoolJoiningDate || ''),
    assignedClasses: Array.isArray(data.assignedClasses) ? data.assignedClasses : [],
    assignedSubjects: Array.isArray(data.assignedSubjects) ? data.assignedSubjects : [],
    status: (data.status || 'Active') as Teacher['status'],
    photoUrl,
    signatureUrl,
    address: String(data.address || ''),
    documents: docs,
  };
}

function toFirestoreAttendance(
  a: AttendanceRecord,
  uid: string,
  resolvedSafeId?: string
): Record<string, any> {
  const safeId = resolvedSafeId || toFirestoreSafeId(a.id, 'att', a);
  return stripUndefinedDeep({
    id: safeId,
    date: validDateStr(a.date),
    studentId: nonEmptyTrimmed(a.studentId, 'unknown', 128),
    studentClass: nonEmptyTrimmed(a.studentClass, 'Class 1', 40),
    section: nonEmptyTrimmed(a.section, 'A', 40),
    status: (['Present', 'Absent', 'Leave', 'Late', 'Holiday'].includes(a.status)
      ? a.status
      : 'Present') as AttendanceRecord['status'],
    markedBy: optionalStr(a.markedBy, 120),
    updatedByUid: uid,
  });
}

function toFirestoreTeacherAttendance(
  a: TeacherAttendance,
  uid: string,
  resolvedSafeId?: string
): Record<string, any> {
  const safeId = resolvedSafeId || toFirestoreSafeId(a.id, 'tatt', a);
  return stripUndefinedDeep({
    id: safeId,
    date: validDateStr(a.date),
    teacherId: nonEmptyTrimmed(a.teacherId, 'unknown', 128),
    timeIn: optionalStr(a.timeIn, 30),
    timeOut: optionalStr(a.timeOut, 30),
    status: (['Present', 'Absent', 'Leave', 'Late', 'Holiday'].includes(a.status)
      ? a.status
      : 'Present') as TeacherAttendance['status'],
    remarks: optionalStr(a.remarks, 400),
    updatedByUid: uid,
  });
}

function toFirestoreLeave(
  l: LeaveRequest,
  uid: string,
  resolvedSafeId?: string
): Record<string, any> {
  const safeId = resolvedSafeId || toFirestoreSafeId(l.id, 'leav', l);
  return stripUndefinedDeep({
    id: safeId,
    applicantType: l.applicantType === 'student' ? 'student' : 'teacher',
    applicantId: nonEmptyTrimmed(l.applicantId, 'unknown', 128),
    applicantName: nonEmptyTrimmed(l.applicantName, 'Applicant', 140),
    leaveType: clampStr(l.leaveType || 'Casual', 40),
    fromDate: clampStr(l.fromDate || '', 30),
    toDate: clampStr(l.toDate || '', 30),
    daysCount: safeNum(l.daysCount, 1),
    reason: optionalStr(l.reason, 1000),
    status: (['Pending', 'Approved', 'Rejected'].includes(l.status) ? l.status : 'Pending') as LeaveRequest['status'],
    appliedOn: optionalStr(l.appliedOn, 40),
    approvedBy: optionalStr(l.approvedBy, 140),
    outwardNo: optionalStr(l.outwardNo, 80),
    chargeRelievedTo: optionalStr(l.chargeRelievedTo, 140),
    addressedTo: optionalStr(l.addressedTo, 200),
    subject: optionalStr(l.subject, 300),
    remarks: optionalStr(l.remarks, 500),
    sindhiReason: optionalStr(l.sindhiReason, 1000),
    language: optionalStr(l.language, 10),
    updatedByUid: uid,
  });
}

function toFirestoreSubject(
  s: SubjectItem,
  uid: string,
  resolvedSafeId?: string
): Record<string, any> {
  const safeId = resolvedSafeId || toFirestoreSafeId(s.id, 'subj', s);
  const cleanClasses = (Array.isArray(s.applicableClasses) ? s.applicableClasses : [])
    .filter((c) => c !== null && c !== undefined)
    .slice(0, 20)
    .map((c) => String(c));
  return stripUndefinedDeep({
    id: safeId,
    code: clampStr(s.code || 'SUB', 40),
    name: nonEmptyTrimmed(s.name, 'Subject', 140),
    sindhiName: optionalStr(s.sindhiName, 140),
    urduName: optionalStr(s.urduName, 140),
    totalMarks: safeNum(s.totalMarks, 100),
    passingMarks: safeNum(s.passingMarks, 33),
    applicableClasses: cleanClasses,
    updatedByUid: uid,
  });
}

function toFirestoreMarks(
  m: MarksRecord,
  uid: string,
  resolvedSafeId?: string
): Record<string, any> {
  const safeId = resolvedSafeId || toFirestoreSafeId(m.id, 'mark', m);
  const cleanScores = (Array.isArray(m.subjectScores) ? m.subjectScores : [])
    .filter((sc) => sc && typeof sc === 'object' && !Array.isArray(sc))
    .slice(0, 30);
  return stripUndefinedDeep({
    id: safeId,
    studentId: nonEmptyTrimmed(m.studentId, 'unknown', 128),
    examTerm: clampStr(m.examTerm || 'Annual Examination', 60),
    academicYear: clampStr(m.academicYear || '2025-2026', 30),
    studentClass: clampStr(m.studentClass || 'Class 1', 40),
    testDate: optionalStr(m.testDate, 30),
    testType: optionalStr(m.testType, 40),
    subjectScores: cleanScores,
    totalMaxMarks: safeNum(m.totalMaxMarks, 0),
    totalObtainedMarks: safeNum(m.totalObtainedMarks, 0),
    percentage: safeNum(m.percentage, 0),
    grade: clampStr(m.grade || '-', 20),
    position: m.position !== undefined ? safeNum(m.position, 0) : undefined,
    isPassed: Boolean(m.isPassed),
    remarks: optionalStr(m.remarks, 500),
    updatedByUid: uid,
  });
}

function toFirestoreStudentTest(
  t: StudentTestRecord,
  uid: string,
  resolvedSafeId?: string
): Record<string, any> {
  const safeId = resolvedSafeId || toFirestoreSafeId(t.id, 'stud', t);
  return stripUndefinedDeep({
    id: safeId,
    studentId: nonEmptyTrimmed(t.studentId, 'unknown', 128),
    testType: clampStr(t.testType || 'MCQ Test', 40),
    testTitle: clampStr(t.testTitle || 'Test', 200),
    subjectId: optionalStr(t.subjectId, 128),
    subjectName: clampStr(t.subjectName || 'General', 120),
    testDate: clampStr(t.testDate || '', 30),
    academicYear: optionalStr(t.academicYear, 30),
    studentClass: clampStr(t.studentClass || 'Class 1', 40),
    totalMarks: safeNum(t.totalMarks, 0),
    obtainedMarks: safeNum(t.obtainedMarks, 0),
    percentage: safeNum(t.percentage, 0),
    grade: optionalStr(t.grade, 20),
    isPassed: Boolean(t.isPassed),
    source: optionalStr(t.source, 40),
    sourceId: optionalStr(t.sourceId, 128),
    remarks: optionalStr(t.remarks, 400),
    recordCreatedAt: optionalStr(t.createdAt, 50),
    updatedByUid: uid,
  });
}

function fromFirestoreStudentTest(data: Record<string, any>): StudentTestRecord {
  return {
    id: String(data.id),
    studentId: String(data.studentId || ''),
    testType: (data.testType || 'MCQ Test') as StudentTestRecord['testType'],
    testTitle: String(data.testTitle || ''),
    subjectId: data.subjectId,
    subjectName: String(data.subjectName || ''),
    testDate: String(data.testDate || ''),
    academicYear: data.academicYear,
    studentClass: (data.studentClass || 'Class 1') as StudentTestRecord['studentClass'],
    totalMarks: Number(data.totalMarks || 0),
    obtainedMarks: Number(data.obtainedMarks || 0),
    percentage: Number(data.percentage || 0),
    grade: data.grade,
    isPassed: Boolean(data.isPassed),
    source: data.source,
    sourceId: data.sourceId,
    remarks: data.remarks,
    createdAt: String(data.recordCreatedAt || ''),
  };
}

async function toFirestoreQuestion(
  q: QuestionItem,
  uid: string,
  resolvedSafeId?: string
): Promise<Record<string, any>> {
  const safeId = resolvedSafeId || toFirestoreSafeId(q.id, 'ques', q);
  const diagramUrl = await prepareFieldForCloud(`qst_${safeId}_diag`, q.diagramUrl, 'image/png');
  let cleanTableData: Record<string, any> | undefined = undefined;
  if (q.tableData && typeof q.tableData === 'object' && !Array.isArray(q.tableData)) {
    const entries = Object.entries(q.tableData).filter(([, v]) => v !== undefined).slice(0, 10);
    if (entries.length > 0) {
      cleanTableData = Object.fromEntries(entries);
    }
  }
  const cleanOptions = Array.isArray(q.options)
    ? q.options.filter((o) => o !== undefined && o !== null).slice(0, 10).map((o) => clampStr(o, 1000))
    : undefined;
  const diagramSvg = q.diagramSvg ? clampStrUtf8(q.diagramSvg, 115_000, 180_000) : undefined;

  return stripUndefinedDeep({
    id: safeId,
    subject: clampStr(q.subject || 'General', 120),
    targetClass: clampStr(q.targetClass || 'Class 1', 40),
    chapter: optionalStr(q.chapter, 160),
    type: clampStr(q.type || 'mcq', 30),
    questionText: clampStr(q.questionText || '', 4000),
    sindhiUrduText: optionalStr(q.sindhiUrduText, 4000),
    tableData: cleanTableData,
    diagramUrl: optionalStr(diagramUrl, 220000),
    diagramSvg,
    diagramCaption: optionalStr(q.diagramCaption, 240),
    diagramWidthPercent: q.diagramWidthPercent !== undefined ? safeNum(q.diagramWidthPercent, 50) : undefined,
    options: cleanOptions,
    correctAnswer: optionalStr(q.correctAnswer, 1000),
    marks: safeNum(q.marks, 1),
    difficulty: clampStr(q.difficulty || 'Easy', 20),
    recordCreatedAt: optionalStr(q.createdAt, 50),
    updatedByUid: uid,
  });
}

async function fromFirestoreQuestion(data: Record<string, any>): Promise<QuestionItem> {
  const diagramUrl = await resolveFieldFromCloud(data.diagramUrl);
  return {
    id: String(data.id),
    subject: String(data.subject || ''),
    targetClass: (data.targetClass || 'Class 1') as QuestionItem['targetClass'],
    chapter: String(data.chapter || ''),
    type: (data.type || 'mcq') as QuestionItem['type'],
    questionText: String(data.questionText || ''),
    sindhiUrduText: data.sindhiUrduText,
    tableData: data.tableData,
    diagramUrl,
    diagramSvg: data.diagramSvg,
    diagramCaption: data.diagramCaption,
    diagramWidthPercent: data.diagramWidthPercent,
    options: data.options,
    correctAnswer: data.correctAnswer,
    marks: Number(data.marks || 1),
    difficulty: (data.difficulty || 'Easy') as QuestionItem['difficulty'],
    createdAt: data.recordCreatedAt,
  };
}

function toFirestoreCertificate(
  c: CertificateRecord,
  uid: string,
  resolvedSafeId?: string
): Record<string, any> {
  const safeId = resolvedSafeId || toFirestoreSafeId(c.id, 'cert', c);
  return stripUndefinedDeep({
    id: safeId,
    certificateNo: nonEmptyTrimmed(c.certificateNo, 'CERT-001', 80),
    type: nonEmptyTrimmed(c.type, 'Character Certificate', 80),
    studentId: nonEmptyTrimmed(c.studentId, 'unknown', 128),
    studentName: nonEmptyTrimmed(c.studentName, 'Student', 140),
    fatherName: optionalStr(c.fatherName, 140),
    grNo: clampStr(c.grNo || '', 60),
    studentClass: optionalStr(c.studentClass, 40),
    issueDate: clampStr(c.issueDate || '', 30),
    reason: optionalStr(c.reason, 400),
    reasonForLeaving: optionalStr(c.reasonForLeaving, 400),
    conduct: optionalStr(c.conduct, 60),
    conductRemarks: optionalStr(c.conductRemarks, 400),
    leavingDate: optionalStr(c.leavingDate, 30),
    leavingClass: optionalStr(c.leavingClass, 40),
    remarks: optionalStr(c.remarks, 500),
    securityCode: optionalStr(c.securityCode, 80),
    signedBy: optionalStr(c.signedBy, 140),
    issuedBy: optionalStr(c.issuedBy, 140),
    qrVerified: c.qrVerified !== undefined ? Boolean(c.qrVerified) : undefined,
    updatedByUid: uid,
  });
}

function toFirestoreOutward(
  o: OutwardDakRecord,
  uid: string,
  resolvedSafeId?: string
): Record<string, any> {
  const safeId = resolvedSafeId || toFirestoreSafeId(o.id, 'outw', o);
  const cleanCopyForwarded = Array.isArray(o.copyForwarded)
    ? o.copyForwarded.map((v) => clampStr(v, 200)).filter(Boolean).slice(0, 20)
    : undefined;
  return stripUndefinedDeep({
    id: safeId,
    outwardNo: optionalStr(o.outwardNo, 80),
    dispatchNo: optionalStr(o.dispatchNo, 80),
    date: optionalStr(o.date, 30),
    dispatchDate: optionalStr(o.dispatchDate, 30),
    addressedTo: optionalStr(o.addressedTo, 200),
    recipient: optionalStr(o.recipient, 200),
    subject: nonEmptyTrimmed(o.subject, 'Official Correspondence', 400),
    referenceFileNo: optionalStr(o.referenceFileNo, 120),
    modeOfDispatch: optionalStr(o.modeOfDispatch, 60),
    category: optionalStr(o.category, 80),
    senderSignatory: optionalStr(o.senderSignatory, 140),
    dispatchedBy: optionalStr(o.dispatchedBy, 140),
    teacherReportDetails: optionalStr(o.teacherReportDetails, 2000),
    copyForwarded: cleanCopyForwarded,
    acknowledgementReceived:
      o.acknowledgementReceived !== undefined ? Boolean(o.acknowledgementReceived) : undefined,
    remarks: optionalStr(o.remarks, 600),
    updatedByUid: uid,
  });
}

async function toFirestoreArchive(
  a: DigitalArchiveEntry,
  uid: string,
  resolvedSafeId?: string
): Promise<Record<string, any>> {
  const safeId = resolvedSafeId || toFirestoreSafeId(a.id, 'arch', a);
  let fileUrl = typeof a.fileUrl === 'string' ? a.fileUrl : '';
  let fileBlobId: string | undefined = undefined;

  if (fileUrl.startsWith('blob://')) {
    fileBlobId = toFirestoreSafeId(fileUrl.slice('blob://'.length), 'blob');
    fileUrl = '';
  } else if (fileUrl.length > 90_000 || utf8ByteLength(fileUrl) > 140_000) {
    fileBlobId = await uploadChunkedBlobToCloud(
      `arch_${safeId}_file`,
      fileUrl,
      a.fileType || 'application/octet-stream'
    );
    fileUrl = '';
  }

  let htmlContent = typeof a.htmlContent === 'string' ? a.htmlContent : '';
  let htmlBlobId: string | undefined = undefined;
  if (
    htmlContent.length > 90_000 ||
    utf8ByteLength(htmlContent) > 140_000 ||
    utf8ByteLength(fileUrl) + utf8ByteLength(htmlContent) > 180_000
  ) {
    htmlBlobId = await uploadChunkedBlobToCloud(`arch_${safeId}_html`, htmlContent, 'text/html');
    htmlContent = '';
  }

  const safeMeta: Record<string, any> = {};
  if (a.metadata && typeof a.metadata === 'object' && !Array.isArray(a.metadata)) {
    for (const [k, v] of Object.entries(a.metadata).slice(0, 40)) {
      if (v !== undefined) safeMeta[k] = v;
    }
  }
  const metaJson = JSON.stringify(stripUndefinedDeep(safeMeta));
  const boundedMeta = utf8ByteLength(metaJson) > 40_000 ? {} : safeMeta;

  return stripUndefinedDeep({
    id: safeId,
    title: nonEmptyTrimmed(a.title, 'Archived Document', 300),
    category: clampStr(a.category || 'Other', 60),
    fileName: clampStr(a.fileName || 'document.html', 200),
    fileUrl: optionalStr(fileUrl, 220000),
    fileBlobId,
    htmlBlobId,
    fileType: clampStr(a.fileType || 'text/html', 120),
    fileSize: safeNum(a.fileSize, 0),
    uploadedAt: clampStr(a.uploadedAt || new Date().toISOString(), 60),
    metadata: boundedMeta,
    htmlContent: htmlContent ? clampStr(htmlContent, 220000) : undefined,
    updatedByUid: uid,
  });
}

async function fromFirestoreArchive(data: Record<string, any>): Promise<DigitalArchiveEntry> {
  let fileUrl = String(data.fileUrl || '');
  if (!fileUrl && data.fileBlobId) {
    fileUrl = await downloadChunkedBlobFromCloud(String(data.fileBlobId)).catch(() => '');
  } else if (fileUrl.startsWith('blob://')) {
    fileUrl = (await resolveFieldFromCloud(fileUrl)) || '';
  }

  let htmlContent = data.htmlContent ? String(data.htmlContent) : undefined;
  if ((!htmlContent || htmlContent.length === 0) && data.htmlBlobId) {
    htmlContent = await downloadChunkedBlobFromCloud(String(data.htmlBlobId)).catch(() => '');
  }

  return {
    id: String(data.id),
    title: String(data.title || ''),
    category: (data.category || 'Other') as DigitalArchiveEntry['category'],
    fileName: String(data.fileName || ''),
    fileUrl,
    fileType: String(data.fileType || 'text/html'),
    fileSize: Number(data.fileSize || 0),
    uploadedAt: String(data.uploadedAt || ''),
    metadata: data.metadata,
    htmlContent,
  };
}

// Generic Module Record (papers, omr_records, books, timetables, estimates, sms_logs, office_letters, textbooks)
async function toFirestoreModuleRecord(
  kind: string,
  id: string,
  title: string,
  payload: Record<string, any>,
  uid: string,
  resolvedSafeId?: string
): Promise<Record<string, any>> {
  const safeId = resolvedSafeId || toFirestoreSafeId(id, kind, payload);
  const rawCleaned = stripUndefinedDeep(payload);
  const cleanedObj: Record<string, any> =
    rawCleaned && typeof rawCleaned === 'object' && !Array.isArray(rawCleaned)
      ? rawCleaned
      : { value: rawCleaned };
  const serialized = JSON.stringify(cleanedObj);
  if (
    serialized.length > 220_000 ||
    utf8ByteLength(serialized) > 320_000 ||
    Object.keys(cleanedObj).length > 75
  ) {
    const blobId = await uploadChunkedBlobToCloud(`mod_${kind}_${safeId}`, serialized, 'application/json');
    return stripUndefinedDeep({
      id: safeId,
      kind: clampStr(kind || 'record', 60),
      title: clampStr(title || safeId, 300),
      data: { id: safeId, __chunked: true },
      blobRefId: blobId,
      updatedByUid: uid,
    });
  }
  return stripUndefinedDeep({
    id: safeId,
    kind: clampStr(kind || 'record', 60),
    title: clampStr(title || safeId, 300),
    data: cleanedObj,
    updatedByUid: uid,
  });
}

async function fromFirestoreModuleRecord<T>(docData: Record<string, any>): Promise<T> {
  if (docData.blobRefId && docData.data?.__chunked) {
    const json = await downloadChunkedBlobFromCloud(String(docData.blobRefId)).catch(() => '');
    if (json) {
      return JSON.parse(json) as T;
    }
  }
  return (docData.data || {}) as T;
}

function timestampToMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val?.toMillis === 'function') {
    try {
      return val.toMillis();
    } catch {
      return 0;
    }
  }
  if (typeof val?.seconds === 'number') {
    return val.seconds * 1000 + Math.floor((val.nanoseconds || 0) / 1_000_000);
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function makeTombstoneDocId(colName: string, recordId: string): string {
  return toFirestoreSafeId(`${colName}__${recordId}`, 'tmb');
}

async function writeDeletionTombstone(
  colName: string,
  recordId: string,
  uid: string,
  reason = 'user_delete'
): Promise<void> {
  const safeCol = SYNC_DOMAIN_COLLECTIONS.includes(colName as any) ? colName : '';
  if (!safeCol) return;
  const tombId = makeTombstoneDocId(safeCol, recordId);
  const path = `schools/${SCHOOL_DOC_ID}/tombstones/${tombId}`;
  const ref = doc(db, 'schools', SCHOOL_DOC_ID, 'tombstones', tombId);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: tombId,
        collectionName: safeCol,
        recordId: toFirestoreSafeId(recordId, 'rec'),
        deletedByUid: uid,
        reason: clampStr(reason, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        deletedByUid: uid,
        reason: clampStr(reason, 200),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    // Do not throw hard if teacher lacks delete tombstone permission; caller handles permission boundaries
    console.warn(`Tombstone write skipped for ${path}:`, err);
  }
}

async function decodeFirestoreDoc(colName: string, data: Record<string, any>): Promise<any> {
  switch (colName) {
    case 'students':
      return fromFirestoreStudent(data);
    case 'teachers':
      return fromFirestoreTeacher(data);
    case 'attendance':
      // Strip Firestore server fields (createdAt/updatedAt/updatedByUid) so mirror matches local shape 1:1
      return stripServerManagedFields({ ...data }) as AttendanceRecord;
    case 'teacher_attendance':
      return stripServerManagedFields({ ...data }) as TeacherAttendance;
    case 'leaves':
      return stripServerManagedFields({ ...data }) as LeaveRequest;
    case 'subjects':
      return stripServerManagedFields({ ...data }) as SubjectItem;
    case 'marks':
      return stripServerManagedFields({ ...data }) as MarksRecord;
    case 'student_tests':
      return fromFirestoreStudentTest(data);
    case 'questions':
      return fromFirestoreQuestion(data);
    case 'certificates':
      return stripServerManagedFields({ ...data }) as CertificateRecord;
    case 'outward':
      return stripServerManagedFields({ ...data }) as OutwardDakRecord;
    case 'archive':
      return fromFirestoreArchive(data);
    case 'timetables':
    case 'estimates':
    case 'sms_logs':
    case 'papers':
    case 'omr_records':
    case 'books':
    case 'office_letters':
      return fromFirestoreModuleRecord<any>(data);
    case 'textbooks': {
      const payload = await fromFirestoreModuleRecord<any>(data);
      return {
        id: String(data.id),
        __kind: String(data.kind || ''),
        title: String(data.title || ''),
        payload,
      };
    }
    case 'settings': {
      if (data.id === 'institutional_settings' && data.data) {
        const cfg = { ...(data.data as InstitutionalSettings) };
        const [customLogoUrl, signatureUrl, stampUrl, secondarySignatureUrl] = await Promise.all([
          resolveFieldFromCloud(cfg.customLogoUrl),
          resolveFieldFromCloud(cfg.signatureUrl),
          resolveFieldFromCloud(cfg.stampUrl),
          resolveFieldFromCloud(cfg.secondarySignatureUrl),
        ]);
        if (customLogoUrl !== undefined) cfg.customLogoUrl = customLogoUrl;
        if (signatureUrl !== undefined) cfg.signatureUrl = signatureUrl;
        if (stampUrl !== undefined) cfg.stampUrl = stampUrl;
        if (secondarySignatureUrl !== undefined) cfg.secondarySignatureUrl = secondarySignatureUrl;
        if (Array.isArray(cfg.savedSignatures)) {
          cfg.savedSignatures = await Promise.all(
            cfg.savedSignatures.map(async (sig) => ({
              ...sig,
              imageUrl: (await resolveFieldFromCloud(sig.imageUrl)) || sig.imageUrl,
            }))
          );
        }
        if (Array.isArray(cfg.savedStamps)) {
          cfg.savedStamps = await Promise.all(
            cfg.savedStamps.map(async (st) => ({
              ...st,
              imageUrl: (await resolveFieldFromCloud(st.imageUrl)) || st.imageUrl,
            }))
          );
        }
        return { id: 'institutional_settings', category: data.category, data: cfg };
      }
      if (data.id === 'sms_settings' && data.data) {
        return {
          id: 'sms_settings',
          category: data.category,
          data: mergeSmsSettings(data.data as SmsSettingsConfig),
        };
      }
      return { id: String(data.id), category: data.category, data: data.data };
    }
    case 'shared_configs': {
      let payload = data.data || {};
      if (payload.__chunkedBlobId) {
        const rawJson = await downloadChunkedBlobFromCloud(String(payload.__chunkedBlobId)).catch(() => '');
        if (rawJson) {
          try {
            payload = JSON.parse(rawJson);
          } catch {
            // keep fallback
          }
        }
      }
      return { id: String(data.id), category: data.category, data: payload };
    }
    default:
      return data;
  }
}

async function encodeItemForCollection(
  colName: string,
  item: any,
  uid: string,
  safeId: string
): Promise<Record<string, any>> {
  switch (colName) {
    case 'students':
      return toFirestoreStudent(item, uid, safeId);
    case 'teachers':
      return toFirestoreTeacher(item, uid, safeId);
    case 'attendance':
      return toFirestoreAttendance(item, uid, safeId);
    case 'teacher_attendance':
      return toFirestoreTeacherAttendance(item, uid, safeId);
    case 'leaves':
      return toFirestoreLeave(item, uid, safeId);
    case 'subjects':
      return toFirestoreSubject(item, uid, safeId);
    case 'marks':
      return toFirestoreMarks(item, uid, safeId);
    case 'student_tests':
      return toFirestoreStudentTest(item, uid, safeId);
    case 'questions':
      return toFirestoreQuestion(item, uid, safeId);
    case 'certificates':
      return toFirestoreCertificate(item, uid, safeId);
    case 'outward':
      return toFirestoreOutward(item, uid, safeId);
    case 'archive':
      return toFirestoreArchive(item, uid, safeId);
    case 'timetables':
      return toFirestoreModuleRecord('timetable', safeId, item?.name || 'Timetable', item, uid, safeId);
    case 'estimates':
      return toFirestoreModuleRecord('estimate', safeId, item?.title || 'Estimate', item, uid, safeId);
    case 'sms_logs':
      return toFirestoreModuleRecord(
        'sms_log',
        safeId,
        `${item?.studentName || 'Student'} (${item?.eventType || 'SMS'})`,
        item,
        uid,
        safeId
      );
    case 'papers':
      return toFirestoreModuleRecord('paper', safeId, item?.paperTitle || 'Exam Paper', item, uid, safeId);
    case 'omr_records':
      return toFirestoreModuleRecord('omr_legacy', safeId, item?.examName || 'OMR Eval', item, uid, safeId);
    case 'books':
      return toFirestoreModuleRecord('saved_book', safeId, item?.name || 'Book', item, uid, safeId);
    case 'office_letters':
      return toFirestoreModuleRecord(
        'office_letter',
        safeId,
        String(item?.subject || item?.title || 'Office Letter'),
        item,
        uid,
        safeId
      );
    case 'textbooks':
      return toFirestoreModuleRecord(
        String(item?.__kind || 'textbook_item'),
        safeId,
        String(item?.title || item?.payload?.bookName || 'Textbook'),
        (item?.payload || item) as Record<string, any>,
        uid,
        safeId
      );
    default:
      return stripUndefinedDeep({ ...item, id: safeId, updatedByUid: uid });
  }
}

export function isFirestoreTimestampValue(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  if (val instanceof Timestamp) return true;
  return typeof (val as any).toMillis === 'function' && typeof (val as any).seconds === 'number';
}

export function isPermissionOrInvalidArgError(err: unknown): boolean {
  const code = String((err as any)?.code || '').toLowerCase();
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    code === 'permission-denied' ||
    code === 'invalid-argument' ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('invalid-argument')
  );
}

export function hasLegacyDocAnomalies(
  docId: string,
  cleanPayload: Record<string, any>,
  existingData: Record<string, any> | undefined
): boolean {
  if (!existingData || typeof existingData !== 'object') return false;
  if (!('id' in existingData) || existingData.id !== docId) return true;
  if (!('createdAt' in existingData) || !isFirestoreTimestampValue(existingData.createdAt)) return true;
  for (const key of Object.keys(existingData)) {
    if (key === 'id' || key === 'createdAt' || key === 'updatedAt') continue;
    if (existingData[key] === null || !(key in cleanPayload)) {
      return true;
    }
  }
  return false;
}

/**
 * Builds a self-healing `updateDoc` payload when an existing Cloud Firestore document
 * contains legacy extra fields, `null` optional fields, or missing/non-Timestamp `createdAt`/`id`.
 */
export function buildLegacyDocRepairPayload(
  docId: string,
  cleanPayload: Record<string, any>,
  existingData: Record<string, any> | undefined,
  options?: { deleteSentinel?: unknown; timestampSentinel?: unknown }
): Record<string, any> {
  const deleteSentinel = options?.deleteSentinel ?? deleteField();
  const timestampSentinel = options?.timestampSentinel ?? serverTimestamp();
  const repair: Record<string, any> = { ...cleanPayload };
  delete repair.id;
  delete repair.createdAt;

  const existing = existingData || {};
  if (!('id' in existing) || existing.id !== docId) {
    repair.id = docId;
  }
  if (!('createdAt' in existing) || !isFirestoreTimestampValue(existing.createdAt)) {
    repair.createdAt = timestampSentinel;
  }

  for (const key of Object.keys(existing)) {
    if (key === 'id' || key === 'createdAt' || key === 'updatedAt') continue;
    if (!(key in repair)) {
      repair[key] = deleteSentinel;
    }
  }

  repair.updatedAt = timestampSentinel;
  return repair;
}

/**
 * Builds a clean full-document `setDoc` overwrite payload for server-authoritative recovery.
 * Replaces legacy extra keys, `null` optional fields, and dotted top-level keys atomically while
 * strictly preserving valid Firestore `Timestamp` `createdAt` and canonical `id`.
 */
export function buildAuthoritativeOverwriteDocPayload(
  docId: string,
  cleanPayload: Record<string, any>,
  existingData: Record<string, any> | undefined,
  options?: { timestampSentinel?: unknown; preserveIfMissingKeys?: string[] }
): Record<string, any> {
  const timestampSentinel = options?.timestampSentinel ?? serverTimestamp();
  const existing = existingData || {};
  const nextDoc: Record<string, any> = stripUndefinedDeep({ ...cleanPayload });

  if (Array.isArray(options?.preserveIfMissingKeys)) {
    for (const key of options.preserveIfMissingKeys) {
      if (!(key in nextDoc) && typeof existing[key] === 'string' && existing[key].length > 0) {
        nextDoc[key] = existing[key];
      }
    }
  }

  nextDoc.id = docId;
  nextDoc.createdAt = isFirestoreTimestampValue(existing.createdAt)
    ? existing.createdAt
    : timestampSentinel;
  nextDoc.updatedAt = timestampSentinel;
  return nextDoc;
}

async function getAuthoritativeDocSnap(docRef: ReturnType<typeof doc>) {
  try {
    return await getDocFromServer(docRef);
  } catch {
    return await getDoc(docRef);
  }
}

async function upsertDocSafe(
  colPathParts: string[],
  docId: string,
  payload: Record<string, any>,
  colKey: string,
  prefetchedExistingData?: Record<string, any>,
  preserveIfMissingKeys?: string[]
): Promise<void> {
  const docPath = `${colPathParts.join('/')}/${docId}`;
  const docRef = doc(db, ...(colPathParts as [string, ...string[]]), docId);
  const knownIds = getExistingIdSet(colKey);

  const performCreate = async () => {
    await setDoc(docRef, {
      ...payload,
      id: docId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    knownIds.add(docId);
  };

  const recoverWithServerSnapshot = async (): Promise<void> => {
    const freshSnap = await getAuthoritativeDocSnap(docRef).catch(() => null);
    if (freshSnap && !freshSnap.exists()) {
      knownIds.delete(docId);
      await performCreate();
      return;
    }
    const serverData = freshSnap?.exists() ? freshSnap.data() : undefined;
    try {
      const repairPayload = buildLegacyDocRepairPayload(docId, payload, serverData);
      if (preserveIfMissingKeys && serverData) {
        for (const k of preserveIfMissingKeys) {
          if (!(k in payload) && typeof serverData[k] === 'string' && serverData[k].length > 0) {
            delete repairPayload[k];
          }
        }
      }
      await updateDoc(docRef, repairPayload);
      knownIds.add(docId);
      return;
    } catch (repairErr: any) {
      if (!isPermissionOrInvalidArgError(repairErr)) {
        throw repairErr;
      }
      // Clean atomic full-document overwrite removes legacy dotted keys, nested anomalies, or stale fields
      const overwritePayload = buildAuthoritativeOverwriteDocPayload(docId, payload, serverData, {
        preserveIfMissingKeys,
      });
      await setDoc(docRef, overwritePayload);
      knownIds.add(docId);
    }
  };

  const performUpdate = async (existingData?: Record<string, any>) => {
    if (existingData && hasLegacyDocAnomalies(docId, payload, existingData)) {
      try {
        const repairPayload = buildLegacyDocRepairPayload(docId, payload, existingData);
        if (preserveIfMissingKeys) {
          for (const k of preserveIfMissingKeys) {
            if (!(k in payload) && typeof existingData[k] === 'string' && existingData[k].length > 0) {
              delete repairPayload[k];
            }
          }
        }
        await updateDoc(docRef, repairPayload);
        knownIds.add(docId);
        return;
      } catch (legacyErr: any) {
        if (isPermissionOrInvalidArgError(legacyErr)) {
          await recoverWithServerSnapshot();
          return;
        }
        throw legacyErr;
      }
    }

    const updatePayload = { ...payload };
    delete updatePayload.id;
    delete updatePayload.createdAt;
    updatePayload.updatedAt = serverTimestamp();
    try {
      await updateDoc(docRef, updatePayload);
      knownIds.add(docId);
    } catch (updateErr: any) {
      if (isPermissionOrInvalidArgError(updateErr)) {
        await recoverWithServerSnapshot();
        return;
      }
      throw updateErr;
    }
  };

  try {
    if (knownIds.has(docId)) {
      try {
        await performUpdate(prefetchedExistingData);
      } catch (updateErr: any) {
        if (updateErr?.code === 'not-found' || String(updateErr?.message || '').includes('No document to update')) {
          knownIds.delete(docId);
          await performCreate();
        } else {
          throw updateErr;
        }
      }
    } else {
      const snap = await getAuthoritativeDocSnap(docRef);
      if (snap.exists()) {
        knownIds.add(docId);
        await performUpdate(snap.data());
      } else {
        await performCreate();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

async function preloadCollectionIdsIfNeeded(colName: string, knownIds: Set<string>): Promise<void> {
  if (preloadedCollections.has(colName) || knownIds.size > 0) return;
  try {
    const snap = await getDocs(
      query(collection(db, 'schools', SCHOOL_DOC_ID, colName), limit(5000))
    );
    snap.docs.forEach((d) => knownIds.add(d.id));
    preloadedCollections.add(colName);
  } catch {
    // Non-fatal; upsertDocSafe checks doc existence if needed
  }
}

/**
 * Uploads pending per-ID mutations (`upsert` & `delete` + tombstones) for a collection
 * WITHOUT blindly overwriting newer cloud records from other devices.
 */
async function uploadPendingMutationsForCollection(
  colName: string,
  mutations: PendingMutationRecord[],
  canDelete: boolean,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  const uid = auth.currentUser?.uid;
  const result: SyncCollectionResult = {
    colName,
    attempted: mutations.length,
    uploaded: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };
  if (!uid || !isBrowserOnline() || mutations.length === 0) {
    result.skipped = mutations.length;
    return result;
  }

  // Always ensure Firebase auth/role/school gate is resolved BEFORE writing to Firestore
  await ensureCloudIdentityResolved();
  if (!activeUserRole || activeIdentityUnauthorized) {
    result.skipped = mutations.length;
    return result;
  }

  const nowMs = Date.now();
  const eligibleMutations = options?.forceRetry
    ? mutations
    : mutations.filter((m) => !m.nextRetryAtMs || m.nextRetryAtMs <= nowMs);
  const deferredCount = mutations.length - eligibleMutations.length;
  result.skipped += deferredCount;

  if (eligibleMutations.length === 0) {
    return result;
  }

  const colKey = colName;
  const knownHashes = getCollectionHashMap(colKey);
  const knownIds = getExistingIdSet(colKey);

  // Seed knownIds from IndexedDB mirror first (0 Firestore reads!) so batch.set vs batch.update is accurate
  if (knownIds.size === 0) {
    const mirrorIds = await getMirrorCollectionIds(colName);
    for (const id of mirrorIds) {
      knownIds.add(id);
    }
  }

  const allUpserts = eligibleMutations.filter((m) => m.op === 'upsert' && m.payload !== undefined);
  const deletes = eligibleMutations.filter((m) => m.op === 'delete');

  const canWriteCol = canWriteCollectionForRole(colName, activeUserRole, activeUserPermissions);
  const upserts = canWriteCol ? allUpserts : [];
  if (!canWriteCol && allUpserts.length > 0) {
    result.skipped += allUpserts.length;
    console.info(
      `Skipped ${allUpserts.length} ${colName} upload(s) — role "${activeUserRole}" lacks write permission.`
    );
  }

  // For large queues (>30 docs), skip per-item getDoc conflict reads so thousands of pending
  // records drain rapidly in 100-doc writeBatch commits without stalling mobile devices.
  const enablePerDocConflictCheck = !options?.skipConflictCheck && upserts.length <= 30;
  const BATCH_DOC_LIMIT = 100;
  const BATCH_BYTE_LIMIT = 3_500_000;

  if (upserts.length > 3 && enablePerDocConflictCheck) {
    await preloadCollectionIdsIfNeeded(colName, knownIds);
  }

  // Process upserts in bounded chunks so memory stays flat & progress is persisted chunk-by-chunk
  const pendingErrorBatch: Array<{ docKey: string; errorMessage: string; permanent?: boolean }> = [];
  const tombstonedDrops: Array<{ docId: string; deletedAtMs: number }> = [];

  for (let startIdx = 0; startIdx < upserts.length; startIdx += BATCH_DOC_LIMIT) {
    const slice = upserts.slice(startIdx, startIdx + BATCH_DOC_LIMIT);
    const preparedSlice = await mapWithConcurrency(slice, enablePerDocConflictCheck ? 8 : 16, async (mut) => {
      try {
        let itemToPush = mut.payload;

        if (
          enablePerDocConflictCheck &&
          mut.baseUpdatedAtMs > 0 &&
          mut.payload &&
          typeof mut.payload === 'object'
        ) {
          const targetRef = doc(db, 'schools', SCHOOL_DOC_ID, colName, mut.docId);
          const snap = await getDoc(targetRef).catch(() => null);

          if (snap && snap.exists()) {
            knownIds.add(mut.docId);
            const remoteRaw = snap.data();
            const remoteUpdatedAtMs = timestampToMs(remoteRaw?.updatedAt);
            if (remoteUpdatedAtMs > mut.baseUpdatedAtMs && remoteRaw?.updatedByUid !== uid) {
              const remoteDecoded = await decodeFirestoreDoc(colName, remoteRaw).catch(() => null);
              if (remoteDecoded && typeof remoteDecoded === 'object') {
                const resolution = resolveConflictPayload({
                  localPayload: mut.payload,
                  remoteData: remoteDecoded,
                  changedFields: mut.changedFields,
                  baseUpdatedAtMs: mut.baseUpdatedAtMs,
                  localQueuedAtMs: mut.queuedAtMs,
                  remoteUpdatedAtMs,
                });
                itemToPush = resolution.merged;
              }
            }
          } else if (snap && !snap.exists()) {
            knownIds.delete(mut.docId);
            const tombId = makeTombstoneDocId(colName, mut.docId);
            const tombSnap = await getDoc(doc(db, 'schools', SCHOOL_DOC_ID, 'tombstones', tombId)).catch(() => null);
            if (tombSnap && tombSnap.exists()) {
              const tombMs = timestampToMs(tombSnap.data()?.updatedAt);
              if (tombMs >= mut.queuedAtMs) {
                return { kind: 'tombstoned' as const, mut, deletedAtMs: tombMs };
              }
            }
          }
        }

        const payload = await encodeItemForCollection(colName, itemToPush, uid, mut.docId);
        payload.id = mut.docId;
        const preserveIfMissingKeys =
          colName === 'students' && itemToPush && typeof itemToPush === 'object'
            ? (['photoUrl', 'parentCnicUrl', 'bFormUrl', 'prevSchoolCertUrl'] as const).filter(
                (k) => classifyStudentMediaField((itemToPush as any)[k]) === 'compacted' && !(k in payload)
              )
            : undefined;
        const hash = stableHash(payload);
        return {
          kind: 'write' as const,
          mut,
          finalItem: itemToPush,
          payload,
          hash,
          approxBytes: utf8ByteLength(hash),
          preserveIfMissingKeys:
            preserveIfMissingKeys && preserveIfMissingKeys.length > 0
              ? [...preserveIfMissingKeys]
              : undefined,
        };
      } catch (prepErr: any) {
        return {
          kind: 'error' as const,
          mut,
          error: `${colName}/${mut.docId}: ${prepErr?.message || String(prepErr)}`,
        };
      }
    });

    const toWrite: Array<Extract<(typeof preparedSlice)[number], { kind: 'write' }>> = [];
    for (const r of preparedSlice) {
      if (r.kind === 'tombstoned') {
        tombstonedDrops.push({ docId: r.mut.docId, deletedAtMs: r.deletedAtMs });
        result.skipped++;
      } else if (r.kind === 'error') {
        result.failed++;
        result.errors.push(r.error);
        pendingErrorBatch.push({ docKey: r.mut.docKey, errorMessage: r.error });
      } else {
        toWrite.push(r);
      }
    }

    // Sub-split by byte limit to remain safely under Firestore writeBatch request size caps
    let cursor = 0;
    while (cursor < toWrite.length) {
      const chunk: typeof toWrite = [];
      let batchBytes = 0;
      while (cursor < toWrite.length && chunk.length < BATCH_DOC_LIMIT) {
        const candidate = toWrite[cursor];
        if (chunk.length > 0 && batchBytes + candidate.approxBytes > BATCH_BYTE_LIMIT) {
          break;
        }
        chunk.push(candidate);
        batchBytes += candidate.approxBytes;
        cursor++;
      }

      const chunkCompleted: Array<{
        docKey: string;
        collection: string;
        docId: string;
        op: 'upsert' | 'delete';
        serverUpdatedAtMs: number;
        updatedByUid?: string;
        data?: any;
        expectedVersion?: number;
        expectedQueuedAtMs?: number;
      }> = [];

      if (chunk.length === 1) {
        const entry = chunk[0];
        try {
          await upsertDocSafe(
            ['schools', SCHOOL_DOC_ID, colName],
            entry.mut.docId,
            entry.payload,
            colKey,
            undefined,
            entry.preserveIfMissingKeys
          );
          knownHashes.set(entry.mut.docId, entry.hash);
          chunkCompleted.push({
            docKey: entry.mut.docKey,
            collection: colName,
            docId: entry.mut.docId,
            op: 'upsert',
            serverUpdatedAtMs: Date.now(),
            updatedByUid: uid,
            data: entry.finalItem,
            expectedVersion: entry.mut.version,
            expectedQueuedAtMs: entry.mut.queuedAtMs,
          });
          result.uploaded++;
        } catch (itemErr: any) {
          const msg = `${colName}/${entry.mut.docId}: ${itemErr?.message || String(itemErr)}`;
          result.failed++;
          result.errors.push(msg);
          pendingErrorBatch.push({ docKey: entry.mut.docKey, errorMessage: msg });
          if (!options?.continueOnItemError) throw itemErr;
        }
      } else if (chunk.length > 1) {
        const commitTypedBatch = async (
          entries: typeof chunk,
          mode: 'auto' | 'update' | 'create'
        ) => {
          const b = writeBatch(db);
          const creates: string[] = [];
          for (const entry of entries) {
            const docRef = doc(db, 'schools', SCHOOL_DOC_ID, colName, entry.mut.docId);
            const useUpdate =
              mode === 'update' || (mode === 'auto' && knownIds.has(entry.mut.docId));
            if (useUpdate) {
              const updatePayload = { ...entry.payload };
              delete updatePayload.id;
              delete updatePayload.createdAt;
              updatePayload.updatedAt = serverTimestamp();
              b.update(docRef, updatePayload);
            } else {
              b.set(docRef, {
                ...entry.payload,
                id: entry.mut.docId,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              creates.push(entry.mut.docId);
            }
          }
          await b.commit();
          const nowServerApprox = Date.now();
          for (const idCreated of creates) knownIds.add(idCreated);
          for (const entry of entries) {
            knownHashes.set(entry.mut.docId, entry.hash);
            chunkCompleted.push({
              docKey: entry.mut.docKey,
              collection: colName,
              docId: entry.mut.docId,
              op: 'upsert',
              serverUpdatedAtMs: nowServerApprox,
              updatedByUid: uid,
              data: entry.finalItem,
              expectedVersion: entry.mut.version,
              expectedQueuedAtMs: entry.mut.queuedAtMs,
            });
            result.uploaded++;
          }
        };

        try {
          await commitTypedBatch(chunk, 'auto');
        } catch (batchErr: any) {
          // Fast split recovery: bounded parallel server-authoritative existence check on ONLY the failed chunk
          const existChecks = await mapWithConcurrency(chunk, 12, async (entry) => {
            const docRef = doc(db, 'schools', SCHOOL_DOC_ID, colName, entry.mut.docId);
            try {
              const snap = await getAuthoritativeDocSnap(docRef);
              if (snap.exists()) {
                knownIds.add(entry.mut.docId);
                return { entry, exists: true, existingData: snap.data() };
              }
              knownIds.delete(entry.mut.docId);
              return { entry, exists: false, existingData: undefined };
            } catch {
              return { entry, exists: knownIds.has(entry.mut.docId), existingData: undefined };
            }
          });
          const existingCleanEntries: typeof chunk = [];
          const fallbackItems: Array<{ entry: (typeof chunk)[number]; existingData?: Record<string, any> }> = [];

          for (const check of existChecks) {
            if (!check.exists) continue;
            if (
              check.existingData &&
              hasLegacyDocAnomalies(check.entry.mut.docId, check.entry.payload, check.existingData)
            ) {
              fallbackItems.push({ entry: check.entry, existingData: check.existingData });
            } else {
              existingCleanEntries.push(check.entry);
            }
          }
          const missingEntries = existChecks.filter((x) => !x.exists).map((x) => x.entry);
          const existingDataByDocId = new Map<string, Record<string, any>>();
          for (const check of existChecks) {
            if (check.existingData) existingDataByDocId.set(check.entry.mut.docId, check.existingData);
          }

          if (existingCleanEntries.length > 0) {
            try {
              await commitTypedBatch(existingCleanEntries, 'update');
            } catch {
              for (const entry of existingCleanEntries) {
                fallbackItems.push({ entry, existingData: existingDataByDocId.get(entry.mut.docId) });
              }
            }
          }
          if (missingEntries.length > 0) {
            try {
              await commitTypedBatch(missingEntries, 'create');
            } catch {
              for (const entry of missingEntries) {
                fallbackItems.push({ entry, existingData: existingDataByDocId.get(entry.mut.docId) });
              }
            }
          }

          if (fallbackItems.length > 0) {
            // Isolate and self-heal legacy docs without stalling the rest of the chunk
            await mapWithConcurrency(fallbackItems, 8, async ({ entry, existingData }) => {
              try {
                await upsertDocSafe(
                  ['schools', SCHOOL_DOC_ID, colName],
                  entry.mut.docId,
                  entry.payload,
                  colKey,
                  existingData,
                  entry.preserveIfMissingKeys
                );
                knownHashes.set(entry.mut.docId, entry.hash);
                chunkCompleted.push({
                  docKey: entry.mut.docKey,
                  collection: colName,
                  docId: entry.mut.docId,
                  op: 'upsert',
                  serverUpdatedAtMs: Date.now(),
                  updatedByUid: uid,
                  data: entry.finalItem,
                  expectedVersion: entry.mut.version,
                  expectedQueuedAtMs: entry.mut.queuedAtMs,
                });
                result.uploaded++;
              } catch (itemErr: any) {
                const msg = `${colName}/${entry.mut.docId}: ${itemErr?.message || batchErr?.message || String(itemErr)}`;
                result.failed++;
                result.errors.push(msg);
                pendingErrorBatch.push({ docKey: entry.mut.docKey, errorMessage: msg });
              }
            });
          }

          if (!options?.continueOnItemError && result.failed > 0 && result.uploaded === 0) {
            if (pendingErrorBatch.length > 0) {
              await recordPendingMutationErrorsBatchTx(pendingErrorBatch);
            }
            await updateCollectionCursorHealthTx({
              collection: colName,
              lastPushCount: result.uploaded,
              lastError: result.errors[0] || batchErr?.message || 'Cloud sync failed',
            });
            throw new Error(result.errors[0] || batchErr?.message || 'Cloud sync failed');
          }
        }
      }

      // Persist completed chunk immediately in IndexedDB so progress survives interruptions
      if (chunkCompleted.length > 0) {
        await clearPendingMutationsTx(chunkCompleted);
      }
      await yieldToMain(0);
    }
  }

  if (tombstonedDrops.length > 0) {
    const res = await applyIncrementalDownloadTx({
      collection: colName,
      upserts: [],
      deletions: tombstonedDrops,
    });
    applyCollectionToStorageAndUI(colName, res.allActiveRecords, activeMirrorCallbacks, { allowEmpty: true });
  }

  // Process authorized deletes + deletion tombstones in efficient batches
  if (deletes.length > 0) {
    if (!canDelete) {
      const msg = 'Deletion requires Admin or Delete Records permission.';
      emitCloudNotice(
        'warning',
        'Only Admin (or authorized teachers) can delete saved cloud records. Deletion was blocked by security policy.'
      );
      for (const d of deletes) {
        result.failed++;
        result.errors.push(`${colName}/${d.docId}: ${msg}`);
        pendingErrorBatch.push({ docKey: d.docKey, errorMessage: msg, permanent: true });
      }
    } else {
      const DELETE_BATCH_LIMIT = 50;
      for (let i = 0; i < deletes.length; i += DELETE_BATCH_LIMIT) {
        const delSlice = deletes.slice(i, i + DELETE_BATCH_LIMIT);
        const delCompleted: Array<{
          docKey: string;
          collection: string;
          docId: string;
          op: 'delete';
          serverUpdatedAtMs: number;
          updatedByUid: string;
          expectedVersion?: number;
          expectedQueuedAtMs?: number;
        }> = [];

        const batch = writeBatch(db);
        for (const delMut of delSlice) {
          batch.delete(doc(db, 'schools', SCHOOL_DOC_ID, colName, delMut.docId));
        }

        try {
          await batch.commit();
          const nowDelMs = Date.now();
          await mapWithConcurrency(delSlice, 8, async (delMut) => {
            await writeDeletionTombstone(colName, delMut.docId, uid);
            knownHashes.delete(delMut.docId);
            knownIds.delete(delMut.docId);
            delCompleted.push({
              docKey: delMut.docKey,
              collection: colName,
              docId: delMut.docId,
              op: 'delete',
              serverUpdatedAtMs: nowDelMs,
              updatedByUid: uid,
              expectedVersion: delMut.version,
              expectedQueuedAtMs: delMut.queuedAtMs,
            });
            result.uploaded++;
          });
        } catch {
          await mapWithConcurrency(delSlice, 6, async (delMut) => {
            const path = `schools/${SCHOOL_DOC_ID}/${colName}/${delMut.docId}`;
            try {
              await deleteDoc(doc(db, 'schools', SCHOOL_DOC_ID, colName, delMut.docId));
              await writeDeletionTombstone(colName, delMut.docId, uid);
              knownHashes.delete(delMut.docId);
              knownIds.delete(delMut.docId);
              delCompleted.push({
                docKey: delMut.docKey,
                collection: colName,
                docId: delMut.docId,
                op: 'delete',
                serverUpdatedAtMs: Date.now(),
                updatedByUid: uid,
                expectedVersion: delMut.version,
                expectedQueuedAtMs: delMut.queuedAtMs,
              });
              result.uploaded++;
            } catch (error: any) {
              const msg = `${path}: ${error?.message || String(error)}`;
              result.failed++;
              result.errors.push(msg);
              pendingErrorBatch.push({ docKey: delMut.docKey, errorMessage: msg });
              if (!options?.continueOnItemError) {
                handleFirestoreError(error, OperationType.DELETE, path);
              }
            }
          });
        }

        if (delCompleted.length > 0) {
          await clearPendingMutationsTx(delCompleted);
        }
        await yieldToMain(0);
      }
    }
  }

  if (pendingErrorBatch.length > 0) {
    await recordPendingMutationErrorsBatchTx(pendingErrorBatch);
  }

  await updateCollectionCursorHealthTx({
    collection: colName,
    lastPushCount: result.uploaded,
    ...(result.failed > 0
      ? { lastError: result.errors[0] || 'Upload failed for one or more records' }
      : { clearError: true }),
  });

  return result;
}

async function syncCollectionArray<T>(
  colName: string,
  items: T[],
  getId: (item: T) => string | undefined | null,
  toCloudPayload: (
    item: T,
    uid: string,
    resolvedSafeId: string
  ) => Promise<Record<string, any>> | Record<string, any>,
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  const deduped = new Map<string, T>();
  const prefix = colName.slice(0, 4) || 'rec';
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const safeId = toFirestoreSafeId(getId(item), prefix, item);
    deduped.set(safeId, item);
  }
  const entries = Array.from(deduped.entries()).map(([docId, data]) => ({ docId, data }));

  // Force-overwrite bulk migration path (Admin explicitly checked Force Re-upload)
  if (options?.forceAll) {
    const uid = auth.currentUser?.uid;
    if (!uid || !isBrowserOnline()) {
      markCloudModuleDirty(colName);
      return { colName, attempted: entries.length, uploaded: 0, skipped: entries.length, failed: 0, errors: [] };
    }
    const syntheticMuts: PendingMutationRecord[] = entries.map((e) => ({
      docKey: makeMirrorDocKey(colName, e.docId),
      collection: colName,
      docId: e.docId,
      op: 'upsert',
      payload: e.data,
      baseUpdatedAtMs: 0,
      queuedAtMs: Date.now(),
    }));
    // Record in mirror as well
    await recordCollectionDiffTx({
      collection: colName,
      items: entries,
      allowDeletes: canDelete,
      skipDeleteDetection: true,
    });
    const res = await uploadPendingMutationsForCollection(colName, syntheticMuts, canDelete, {
      ...options,
      skipConflictCheck: true,
    });
    if (res.failed === 0) clearCloudModuleDirty(colName);
    await refreshSyncMetricsFromIndexedDB();
    return res;
  }

  const effectiveCanDelete =
    canDelete &&
    (!activeUserRole || canDeleteCollectionForRole(colName, activeUserRole, activeUserPermissions));

  // Incremental diff persisted atomically in IndexedDB (`cloud_mirror_records` + `pending_mutations`)
  const diff = await recordCollectionDiffTx({
    collection: colName,
    items: entries,
    allowDeletes: effectiveCanDelete,
    skipDeleteDetection: options?.skipDeleteCheck,
  });

  if (diff.deletedDocIds.length > 0 && !effectiveCanDelete) {
    emitCloudNotice(
      'warning',
      'Only Admin (or authorized teachers) can delete saved cloud records. Deletion was blocked by security policy.'
    );
  }

  const uid = auth.currentUser?.uid;
  const pendingCount = await countPendingMutations();
  if (!uid || !isBrowserOnline()) {
    updateSyncState({
      status: !isBrowserOnline() ? 'offline' : syncState.status,
      pendingUploadCount: pendingCount,
    });
    return {
      colName,
      attempted: diff.pendingDocs.length,
      uploaded: 0,
      skipped: diff.unchanged,
      failed: 0,
      errors: [],
    };
  }

  if (diff.pendingDocs.length === 0) {
    clearCloudModuleDirty(colName);
    updateSyncState({ pendingUploadCount: pendingCount });
    return {
      colName,
      attempted: entries.length,
      uploaded: 0,
      skipped: entries.length,
      failed: 0,
      errors: [],
    };
  }

  await ensureCloudIdentityResolved();
  if (!activeUserRole || activeIdentityUnauthorized) {
    updateSyncState({
      status: activeIdentityUnauthorized ? 'error' : 'pending',
      pendingUploadCount: pendingCount,
    });
    return {
      colName,
      attempted: diff.pendingDocs.length,
      uploaded: 0,
      skipped: diff.pendingDocs.length,
      failed: 0,
      errors: [],
    };
  }

  updateSyncState({
    status: 'syncing',
    pendingOperations: syncState.pendingOperations + 1,
    pendingUploadCount: pendingCount,
    lastError: undefined,
  });

  try {
    const result = await uploadPendingMutationsForCollection(
      colName,
      diff.pendingDocs,
      effectiveCanDelete,
      options
    );

    const remainingPending = await countPendingMutations();
    if (result.failed === 0 && isBrowserOnline()) {
      clearCloudModuleDirty(colName);
    } else if (result.failed > 0) {
      markCloudModuleDirty(colName);
    }

    const metrics = await refreshSyncMetricsFromIndexedDB();
    updateSyncState({
      status: !isBrowserOnline()
        ? 'offline'
        : result.failed > 0 || metrics.moduleErrorCount > 0
        ? 'error'
        : remainingPending > 0
        ? 'pending'
        : 'synced',
      ...(result.failed === 0 && remainingPending === 0 && metrics.moduleErrorCount === 0
        ? { lastSyncedAt: new Date().toISOString() }
        : {}),
      lastError: result.errors[0],
      pendingOperations: Math.max(0, syncState.pendingOperations - 1),
      pendingUploadCount: remainingPending,
      moduleErrorCount: metrics.moduleErrorCount,
    });

    return result;
  } catch (error: any) {
    markCloudModuleDirty(colName);
    await recordCollectionSyncErrorTx(colName, error?.message || 'Cloud sync failed');
    const metrics = await refreshSyncMetricsFromIndexedDB();
    updateSyncState({
      status: !isBrowserOnline() ? 'offline' : 'error',
      lastError: error?.message || 'Cloud sync failed',
      pendingOperations: Math.max(0, syncState.pendingOperations - 1),
      pendingUploadCount: metrics.pendingUploadCount,
      moduleErrorCount: metrics.moduleErrorCount,
    });
    throw error;
  }
}

// =============================================================================
// TYPED COLLECTION CLOUD SYNC EXPORTS
// =============================================================================

export async function syncStudentsToCloud(
  items: Student[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('students', items, (s) => s.id, toFirestoreStudent, canDelete, options);
}

export async function syncTeachersToCloud(
  items: Teacher[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('teachers', items, (t) => t.id, toFirestoreTeacher, canDelete, options);
}

export async function syncAttendanceToCloud(
  items: AttendanceRecord[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  const deduped = dedupeAttendanceRecords(items);
  return syncCollectionArray('attendance', deduped, (a) => a.id, toFirestoreAttendance, canDelete, options);
}

export async function syncTeacherAttendanceToCloud(
  items: TeacherAttendance[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  const deduped = dedupeTeacherAttendanceRecords(items);
  return syncCollectionArray(
    'teacher_attendance',
    deduped,
    (a) => a.id,
    toFirestoreTeacherAttendance,
    canDelete,
    options
  );
}

export async function syncLeavesToCloud(
  items: LeaveRequest[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('leaves', items, (l) => l.id, toFirestoreLeave, canDelete, options);
}

export async function syncSubjectsToCloud(
  items: SubjectItem[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('subjects', items, (s) => s.id, toFirestoreSubject, canDelete, options);
}

export async function syncMarksToCloud(
  items: MarksRecord[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('marks', items, (m) => m.id, toFirestoreMarks, canDelete, options);
}

export async function syncStudentTestsToCloud(
  items: StudentTestRecord[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('student_tests', items, (t) => t.id, toFirestoreStudentTest, canDelete, options);
}

export async function syncQuestionsToCloud(
  items: QuestionItem[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('questions', items, (q) => q.id, toFirestoreQuestion, canDelete, options);
}

export async function syncCertificatesToCloud(
  items: CertificateRecord[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('certificates', items, (c) => c.id, toFirestoreCertificate, canDelete, options);
}

export async function syncOutwardToCloud(
  items: OutwardDakRecord[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('outward', items, (o) => o.id, toFirestoreOutward, canDelete, options);
}

export async function syncArchiveToCloud(
  items: DigitalArchiveEntry[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray('archive', items, (a) => a.id, toFirestoreArchive, canDelete, options);
}

export async function syncTimetablesToCloud(
  items: WeeklyTimetable[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray(
    'timetables',
    items,
    (t) => t.id,
    (t, uid, safeId) => toFirestoreModuleRecord('timetable', safeId, t.name || 'Timetable', t as any, uid, safeId),
    canDelete,
    options
  );
}

export async function syncEstimatesToCloud(
  items: SchoolRequirementEstimate[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray(
    'estimates',
    items,
    (e) => e.id,
    (e, uid, safeId) => toFirestoreModuleRecord('estimate', safeId, e.title || 'Estimate', e as any, uid, safeId),
    canDelete,
    options
  );
}

export async function syncSmsLogsToCloud(
  items: SmsLogEntry[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray(
    'sms_logs',
    items,
    (l) => l.id,
    (l, uid, safeId) =>
      toFirestoreModuleRecord('sms_log', safeId, `${l.studentName || 'Student'} (${l.eventType || 'SMS'})`, l as any, uid, safeId),
    canDelete,
    options
  );
}

export async function syncPapersToCloud(
  items: ExamPaper[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray(
    'papers',
    items,
    (p) => p.id,
    (p, uid, safeId) => toFirestoreModuleRecord('paper', safeId, p.paperTitle || 'Exam Paper', p as any, uid, safeId),
    canDelete,
    options
  );
}

export async function syncOmrLegacyToCloud(
  items: OMREvaluation[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray(
    'omr_records',
    items,
    (o) => o.id,
    (o, uid, safeId) => toFirestoreModuleRecord('omr_legacy', safeId, o.examName || 'OMR Eval', o as any, uid, safeId),
    canDelete,
    options
  );
}

export async function syncSavedBooksToCloud(
  items: SavedBook[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray(
    'books',
    items,
    (b) => b.id,
    (b, uid, safeId) => toFirestoreModuleRecord('saved_book', safeId, b.name || 'Book', b as any, uid, safeId),
    canDelete,
    options
  );
}

export async function syncOfficeLettersToCloud(
  letters: Array<Record<string, any>>,
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  return syncCollectionArray(
    'office_letters',
    letters,
    (l) => l?.id,
    (l, uid, safeId) =>
      toFirestoreModuleRecord(
        'office_letter',
        safeId,
        String(l?.subject || l?.title || 'Office Letter'),
        l,
        uid,
        safeId
      ),
    canDelete,
    options
  );
}

export async function syncTextbookItemsToCloud(
  items: TextbookItem[],
  distributions: TextbookDistributionRecord[],
  canDelete = false,
  options?: SyncCollectionOptions
): Promise<SyncCollectionResult> {
  const combined = [
    ...items.map((item) => ({
      id: `item__${toFirestoreSafeId(item.id, 'tbi', item)}`,
      __kind: 'textbook_item',
      title: item.bookName || 'Textbook Item',
      payload: item,
    })),
    ...distributions.map((rec) => ({
      id: `dist__${toFirestoreSafeId(rec.id, 'tbd', rec)}`,
      __kind: 'textbook_dist',
      title: `${rec.studentName || 'Student'} (${rec.grNo || ''})`,
      payload: rec,
    })),
  ];

  if (!options?.skipLocalPersist) {
    persistModuleKey(STORAGE_KEYS.TEXTBOOK_ITEMS, items);
    persistModuleKey(STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS, distributions);
  }

  return syncCollectionArray(
    'textbooks',
    combined,
    (x) => x.id,
    (x, uid, safeId) => toFirestoreModuleRecord(x.__kind, safeId, x.title, x.payload as any, uid, safeId),
    canDelete,
    options
  );
}

// Settings & Shared Config Sync
export async function syncInstitutionalSettingsToCloud(
  s: InstitutionalSettings,
  options?: { skipEnqueue?: boolean; expectedVersion?: number; expectedQueuedAtMs?: number }
): Promise<void> {
  if (!options?.skipEnqueue) {
    if (activeUserRole && !canWriteCollectionForRole('settings', activeUserRole, activeUserPermissions)) {
      return;
    }
    markCloudModuleDirty('settings_institutional');
    await enqueueSinglePendingMutationTx({
      collection: 'settings',
      docId: 'institutional_settings',
      op: 'upsert',
      payload: { id: 'institutional_settings', category: 'institutional', data: s },
    }).catch(() => {});
  }

  const uid = auth.currentUser?.uid;
  if (!uid || !isBrowserOnline()) {
    await refreshSyncMetricsFromIndexedDB();
    return;
  }

  await ensureCloudIdentityResolved();
  if (!activeUserRole || activeIdentityUnauthorized || !canWriteCollectionForRole('settings', activeUserRole, activeUserPermissions)) {
    await refreshSyncMetricsFromIndexedDB();
    return;
  }

  const cloned = { ...s } as Record<string, any>;
  // Offload bulky logos/signatures/stamps if needed so settings doc is compact & fast
  if (cloned.customLogoUrl) {
    cloned.customLogoUrl = await prepareFieldForCloud('cfg_custom_logo', cloned.customLogoUrl, 'image/png');
  }
  if (cloned.signatureUrl) {
    cloned.signatureUrl = await prepareFieldForCloud('cfg_hm_sig', cloned.signatureUrl, 'image/png');
  }
  if (cloned.stampUrl) {
    cloned.stampUrl = await prepareFieldForCloud('cfg_hm_stamp', cloned.stampUrl, 'image/png');
  }
  if (cloned.secondarySignatureUrl) {
    cloned.secondarySignatureUrl = await prepareFieldForCloud(
      'cfg_sec_sig',
      cloned.secondarySignatureUrl,
      'image/png'
    );
  }
  if (Array.isArray(cloned.savedSignatures)) {
    cloned.savedSignatures = await Promise.all(
      cloned.savedSignatures.slice(0, 30).map(async (sig: any, idx: number) => ({
        ...sig,
        rawUrl: undefined,
        imageUrl: await prepareFieldForCloud(`cfg_sig_${toFirestoreSafeId(sig.id || idx)}`, sig.imageUrl, 'image/png'),
      }))
    );
  }
  if (Array.isArray(cloned.savedStamps)) {
    cloned.savedStamps = await Promise.all(
      cloned.savedStamps.slice(0, 30).map(async (st: any, idx: number) => ({
        ...st,
        rawUrl: undefined,
        imageUrl: await prepareFieldForCloud(`cfg_stp_${toFirestoreSafeId(st.id || idx)}`, st.imageUrl, 'image/png'),
      }))
    );
  }

  const settingPayload = stripUndefinedDeep({
    id: 'institutional_settings',
    category: 'institutional',
    data: stripUndefinedDeep(cloned),
    updatedByUid: uid,
  });

  const hash = stableHash(settingPayload);
  const hashes = getCollectionHashMap('settings');
  if (hashes.get('institutional_settings') === hash) {
    clearCloudModuleDirty('settings_institutional');
    await clearPendingMutationsTx([
      {
        docKey: makeMirrorDocKey('settings', 'institutional_settings'),
        collection: 'settings',
        docId: 'institutional_settings',
        op: 'upsert',
        serverUpdatedAtMs: Date.now(),
        updatedByUid: uid,
        data: { id: 'institutional_settings', category: 'institutional', data: s },
        expectedVersion: options?.expectedVersion,
        expectedQueuedAtMs: options?.expectedQueuedAtMs,
      },
    ]);
    await refreshSyncMetricsFromIndexedDB();
    return;
  }

  await upsertDocSafe(['schools', SCHOOL_DOC_ID, 'settings'], 'institutional_settings', settingPayload, 'settings');
  hashes.set('institutional_settings', hash);
  await clearPendingMutationsTx([
    {
      docKey: makeMirrorDocKey('settings', 'institutional_settings'),
      collection: 'settings',
      docId: 'institutional_settings',
      op: 'upsert',
      serverUpdatedAtMs: Date.now(),
      updatedByUid: uid,
      data: { id: 'institutional_settings', category: 'institutional', data: s },
      expectedVersion: options?.expectedVersion,
      expectedQueuedAtMs: options?.expectedQueuedAtMs,
    },
  ]);
  if (isBrowserOnline()) clearCloudModuleDirty('settings_institutional');
  await refreshSyncMetricsFromIndexedDB();
}

export async function syncSmsSettingsToCloud(
  cfg: SmsSettingsConfig,
  options?: { skipEnqueue?: boolean; expectedVersion?: number; expectedQueuedAtMs?: number }
): Promise<void> {
  if (!options?.skipEnqueue) {
    if (activeUserRole && !canWriteCollectionForRole('settings', activeUserRole, activeUserPermissions)) {
      return;
    }
    markCloudModuleDirty('settings_sms');
    await enqueueSinglePendingMutationTx({
      collection: 'settings',
      docId: 'sms_settings',
      op: 'upsert',
      payload: { id: 'sms_settings', category: 'sms', data: cfg },
    }).catch(() => {});
  }

  const uid = auth.currentUser?.uid;
  if (!uid || !isBrowserOnline()) {
    await refreshSyncMetricsFromIndexedDB();
    return;
  }

  await ensureCloudIdentityResolved();
  if (!activeUserRole || activeIdentityUnauthorized || !canWriteCollectionForRole('settings', activeUserRole, activeUserPermissions)) {
    await refreshSyncMetricsFromIndexedDB();
    return;
  }
  const payload = stripUndefinedDeep({
    id: 'sms_settings',
    category: 'sms',
    data: stripUndefinedDeep(cfg),
    updatedByUid: uid,
  });
  const hash = stableHash(payload);
  const hashes = getCollectionHashMap('settings');
  if (hashes.get('sms_settings') === hash) {
    clearCloudModuleDirty('settings_sms');
    await clearPendingMutationsTx([
      {
        docKey: makeMirrorDocKey('settings', 'sms_settings'),
        collection: 'settings',
        docId: 'sms_settings',
        op: 'upsert',
        serverUpdatedAtMs: Date.now(),
        updatedByUid: uid,
        data: { id: 'sms_settings', category: 'sms', data: cfg },
        expectedVersion: options?.expectedVersion,
        expectedQueuedAtMs: options?.expectedQueuedAtMs,
      },
    ]);
    await refreshSyncMetricsFromIndexedDB();
    return;
  }
  await upsertDocSafe(['schools', SCHOOL_DOC_ID, 'settings'], 'sms_settings', payload, 'settings');
  hashes.set('sms_settings', hash);
  await clearPendingMutationsTx([
    {
      docKey: makeMirrorDocKey('settings', 'sms_settings'),
      collection: 'settings',
      docId: 'sms_settings',
      op: 'upsert',
      serverUpdatedAtMs: Date.now(),
      updatedByUid: uid,
      data: { id: 'sms_settings', category: 'sms', data: cfg },
      expectedVersion: options?.expectedVersion,
      expectedQueuedAtMs: options?.expectedQueuedAtMs,
    },
  ]);
  if (isBrowserOnline()) clearCloudModuleDirty('settings_sms');
  await refreshSyncMetricsFromIndexedDB();
}

export async function syncSharedConfigDoc(
  configId: string,
  category: string,
  data: Record<string, any>,
  options?: { skipEnqueue?: boolean; expectedVersion?: number; expectedQueuedAtMs?: number }
): Promise<void> {
  const safeId = toFirestoreSafeId(configId, 'cfg');
  if (!options?.skipEnqueue) {
    if (activeUserRole && !canWriteCollectionForRole('shared_configs', activeUserRole, activeUserPermissions, safeId)) {
      return;
    }
    markSharedConfigDirty(safeId);
    persistSharedConfigLocally(safeId, data, false);
    await enqueueSinglePendingMutationTx({
      collection: 'shared_configs',
      docId: safeId,
      op: 'upsert',
      payload: { id: safeId, category: clampStr(category || 'config', 60), data },
    }).catch(() => {});
  }

  const uid = auth.currentUser?.uid;
  if (!uid || !isBrowserOnline()) {
    await refreshSyncMetricsFromIndexedDB();
    return;
  }

  await ensureCloudIdentityResolved();
  if (!activeUserRole || activeIdentityUnauthorized || !canWriteCollectionForRole('shared_configs', activeUserRole, activeUserPermissions, safeId)) {
    await refreshSyncMetricsFromIndexedDB();
    return;
  }

  const rawCleaned = stripUndefinedDeep(data);
  const cleanedObj: Record<string, any> =
    rawCleaned && typeof rawCleaned === 'object' && !Array.isArray(rawCleaned)
      ? rawCleaned
      : { value: rawCleaned };
  const serialized = JSON.stringify(cleanedObj);
  let docData: Record<string, any> = cleanedObj;
  if (
    serialized.length > 220_000 ||
    utf8ByteLength(serialized) > 320_000 ||
    Object.keys(cleanedObj).length > 100
  ) {
    const blobId = await uploadChunkedBlobToCloud(`shared_${safeId}`, serialized, 'application/json');
    docData = { __chunkedBlobId: blobId };
  }

  const payload = stripUndefinedDeep({
    id: safeId,
    category: clampStr(category || 'config', 60),
    data: docData,
    updatedByUid: uid,
  });
  const hash = stableHash(payload);
  const hashes = getCollectionHashMap('shared_configs');
  if (hashes.get(safeId) === hash) {
    clearSharedConfigDirty(safeId);
    await clearPendingMutationsTx([
      {
        docKey: makeMirrorDocKey('shared_configs', safeId),
        collection: 'shared_configs',
        docId: safeId,
        op: 'upsert',
        serverUpdatedAtMs: Date.now(),
        updatedByUid: uid,
        data: { id: safeId, category: clampStr(category || 'config', 60), data: cleanedObj },
        expectedVersion: options?.expectedVersion,
        expectedQueuedAtMs: options?.expectedQueuedAtMs,
      },
    ]);
    await refreshSyncMetricsFromIndexedDB();
    return;
  }

  await upsertDocSafe(['schools', SCHOOL_DOC_ID, 'shared_configs'], safeId, payload, 'shared_configs');
  hashes.set(safeId, hash);
  await clearPendingMutationsTx([
    {
      docKey: makeMirrorDocKey('shared_configs', safeId),
      collection: 'shared_configs',
      docId: safeId,
      op: 'upsert',
      serverUpdatedAtMs: Date.now(),
      updatedByUid: uid,
      data: { id: safeId, category: clampStr(category || 'config', 60), data: cleanedObj },
      expectedVersion: options?.expectedVersion,
      expectedQueuedAtMs: options?.expectedQueuedAtMs,
    },
  ]);
  if (isBrowserOnline()) clearSharedConfigDirty(safeId);
  await refreshSyncMetricsFromIndexedDB();
}

// =============================================================================
// SECURITY, RBAC & QUOTA-SAFE INCREMENTAL REAL-TIME LISTENERS
// =============================================================================

let realtimeDataUnsubs: Unsubscribe[] = [];
const realtimeUnsubByCollection = new Map<string, Unsubscribe>();
const realtimeAttachedCollections = new Set<string>();
const realtimeWindowFullCollections = new Set<string>();
const realtimeFlushTimers = new Map<string, ReturnType<typeof setTimeout>>();
const realtimePendingDocs = new Map<
  string,
  Map<string, { id: string; data: Record<string, any>; updatedAtMs: number; updatedByUid?: string }>
>();

function detachRealtimeListenerForCollection(colName: string): void {
  const prevTimer = realtimeFlushTimers.get(colName);
  if (prevTimer) {
    clearTimeout(prevTimer);
    realtimeFlushTimers.delete(colName);
  }
  const unsub = realtimeUnsubByCollection.get(colName);
  if (unsub) {
    try {
      unsub();
    } catch {
      // ignore unsubscribe errors
    }
    realtimeUnsubByCollection.delete(colName);
  }
  realtimeAttachedCollections.delete(colName);
  realtimeWindowFullCollections.delete(colName);
}

function detachRealtimeDataListeners(): void {
  realtimeFlushTimers.forEach((timer) => clearTimeout(timer));
  realtimeFlushTimers.clear();
  realtimePendingDocs.clear();
  realtimeAttachedCollections.clear();
  realtimeWindowFullCollections.clear();
  realtimeUnsubByCollection.forEach((u) => {
    try {
      u();
    } catch {
      // ignore unsubscribe errors
    }
  });
  realtimeUnsubByCollection.clear();
  realtimeDataUnsubs.forEach((u) => {
    try {
      u();
    } catch {
      // ignore unsubscribe errors
    }
  });
  realtimeDataUnsubs = [];
}

async function flushRealtimeBufferForCollection(colName: string): Promise<void> {
  const bucket = realtimePendingDocs.get(colName);
  if (!bucket || bucket.size === 0) return;
  const items = Array.from(bucket.values());
  bucket.clear();

  if (colName === 'tombstones') {
    const byCol = new Map<string, Array<{ docId: string; deletedAtMs: number }>>();
    let maxMs = 0;
    for (const d of items) {
      if (d.updatedAtMs > maxMs) maxMs = d.updatedAtMs;
      const targetCol = String(d.data.collectionName || '');
      const recId = String(d.data.recordId || '');
      if (!targetCol || !recId) continue;
      const arr = byCol.get(targetCol) || [];
      arr.push({ docId: recId, deletedAtMs: d.updatedAtMs });
      byCol.set(targetCol, arr);
    }
    let deletedTotal = 0;
    for (const [targetCol, deletions] of byCol.entries()) {
      const existingCursor = await getSyncCursor(targetCol);
      const txRes = await applyIncrementalDownloadTx({
        collection: targetCol,
        upserts: [],
        deletions,
        nextCursor: existingCursor || undefined,
      });
      deletedTotal += txRes.appliedDeletions;
      if (txRes.appliedDeletions > 0) {
        applyCollectionToStorageAndUI(targetCol, txRes.allActiveRecords, activeMirrorCallbacks, {
          allowEmpty: true,
        });
      }
    }
      if (maxMs > 0) {
        const cur = await getSyncCursor('tombstones');
        await saveSyncCursor({
          collection: 'tombstones',
          lastUpdatedAtMs: Math.max(cur?.lastUpdatedAtMs || 0, maxMs),
          lastFullSyncAtMs: cur?.lastFullSyncAtMs || Date.now(),
          lastSyncedAtIso: new Date().toISOString(),
          syncedCount: cur?.syncedCount || 0,
        });
      }
      if (deletedTotal > 0) {
        invalidateCloudCountsCache();
        await refreshSyncMetricsFromIndexedDB();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent(CLOUD_SYNC_COMPLETED_EVENT, {
              detail: { pushed: 0, pulled: 0, deletedRemotely: deletedTotal, reason: 'realtime' },
            })
          );
        }
      }
      if (realtimeWindowFullCollections.has('tombstones')) {
        detachRealtimeListenerForCollection('tombstones');
        await pullAndApplyTombstones(false).catch(() => {});
        refreshRealtimeDataListeners().catch(() => {});
      }
      return;
  }

  const hashes = getCollectionHashMap(colName);
  const idSet = getExistingIdSet(colName);
  let maxUpdatedAtMs = 0;

  const decoded: Array<{ docId: string; data: any; updatedAtMs: number; updatedByUid?: string }> = [];
  for (const entry of items) {
    try {
      idSet.add(entry.id);
      if (entry.updatedAtMs > maxUpdatedAtMs) maxUpdatedAtMs = entry.updatedAtMs;
      const comparable = stripUndefinedDeep({ ...entry.data });
      delete comparable.createdAt;
      delete comparable.updatedAt;
      hashes.set(entry.id, stableHash(comparable));
      const cleanData = await decodeFirestoreDoc(colName, entry.data);
      if (cleanData !== null && cleanData !== undefined) {
        decoded.push({
          docId: entry.id,
          data: cleanData,
          updatedAtMs: entry.updatedAtMs,
          updatedByUid: entry.updatedByUid,
        });
      }
    } catch (e) {
      console.warn(`Realtime decode skipped (${colName}/${entry.id}):`, e);
    }
  }

  const existingCursor = await getSyncCursor(colName);
  const nextCursor: SyncCursorRecord = {
    collection: colName,
    lastUpdatedAtMs: Math.max(existingCursor?.lastUpdatedAtMs || 0, maxUpdatedAtMs),
    lastFullSyncAtMs: existingCursor?.lastFullSyncAtMs || Date.now(),
    lastSyncedAtIso: new Date().toISOString(),
    syncedCount: existingCursor?.syncedCount || 0,
    lastPushCount: existingCursor?.lastPushCount,
    lastPullCount: decoded.length,
    lastError: undefined,
    lastErrorAtIso: undefined,
  };

  if (decoded.length === 0) {
    await saveSyncCursor(nextCursor);
    return;
  }

  // Strictly saves into permanent IndexedDB mirror & preserves any pending local mutations
  const txRes = await applyIncrementalDownloadTx({
    collection: colName,
    upserts: decoded,
    nextCursor,
  });

  if (txRes.appliedUpserts > 0 || txRes.appliedDeletions > 0) {
    if (colName === 'settings') {
      for (const s of txRes.allActiveRecords as Array<{ id: string; data: any }>) {
        if (s?.id === 'institutional_settings' && s.data) {
          StorageService.saveSettings(s.data);
          activeMirrorCallbacks?.onSettings?.(s.data);
        } else if (s?.id === 'sms_settings' && s.data) {
          StorageService.saveSmsSettings(s.data);
          activeMirrorCallbacks?.onSmsSettings?.(s.data);
        }
      }
    } else if (colName === 'shared_configs') {
      let anyHolidays = false;
      for (const cfg of txRes.allActiveRecords as Array<{ id: string; data: any }>) {
        if (cfg?.id && cfg.data) {
          const { holidaysChanged } = persistSharedConfigLocally(cfg.id, cfg.data, false);
          if (holidaysChanged) anyHolidays = true;
        }
      }
      if (anyHolidays && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('gbels-holidays-updated'));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(CLOUD_CONFIG_UPDATED_EVENT));
      }
    } else {
      applyCollectionToStorageAndUI(colName, txRes.allActiveRecords, activeMirrorCallbacks, {
        allowEmpty: false,
      });
    }
    invalidateCloudCountsCache();
    await refreshSyncMetricsFromIndexedDB();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(CLOUD_SYNC_COMPLETED_EVENT, {
          detail: {
            pushed: 0,
            pulled: txRes.appliedUpserts,
            deletedRemotely: txRes.appliedDeletions,
            reason: 'realtime',
            collection: colName,
          },
        })
      );
    }
  }

  // If the 200-doc real-time window filled up, catch up incrementally and re-attach at the new cursor
  if (realtimeWindowFullCollections.has(colName)) {
    detachRealtimeListenerForCollection(colName);
    try {
      await pullIncrementalCollectionFromCloud(colName, false);
    } catch (e) {
      console.warn(`Realtime window catch-up deferred (${colName}):`, e);
    }
    refreshRealtimeDataListeners().catch(() => {});
  }
}

/**
 * Attaches quota-safe incremental `onSnapshot` listeners for school collections
 * strictly bounded with `where('updatedAt', '>', cursor)` + `limit(200)`.
 * Only attaches once a collection's initial cursor is seeded (never downloads the entire DB).
 * Respects Manual Only mode (`autoSyncIntervalMs === 0`).
 */
export async function refreshRealtimeDataListeners(): Promise<void> {
  if (!auth.currentUser?.uid || !isBrowserOnline() || getAutoSyncIntervalMs() === 0) {
    detachRealtimeDataListeners();
    return;
  }

  const cursors = await getAllSyncCursors().catch(() => ({} as Record<string, SyncCursorRecord>));
  const targets = ['tombstones', 'settings', 'shared_configs', ...SYNC_DOMAIN_COLLECTIONS];

  for (const colName of targets) {
    if (realtimeAttachedCollections.has(colName)) continue;
    const cursor = cursors[colName];
    // Skip attaching until initial sync seeds a cursor so we never pull an entire collection via onSnapshot
    if (!cursor || cursor.lastFullSyncAtMs <= 0) continue;

    realtimeAttachedCollections.add(colName);
    // Use 0 when collection was empty on initial sync so client clock skew never misses the first record!
    const cursorMs = cursor.lastUpdatedAtMs > 0 ? Math.max(0, cursor.lastUpdatedAtMs - 1000) : 0;
    const colRef = collection(db, 'schools', SCHOOL_DOC_ID, colName);
    const q = query(
      colRef,
      where('updatedAt', '>', Timestamp.fromMillis(cursorMs)),
      orderBy('updatedAt', 'asc'),
      limit(200)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.docs.length >= 200) {
          realtimeWindowFullCollections.add(colName);
        }
        const changes = snap.docChanges();
        if (changes.length === 0) return;

        let bucket = realtimePendingDocs.get(colName);
        if (!bucket) {
          bucket = new Map();
          realtimePendingDocs.set(colName, bucket);
        }

        let hasRelevant = false;
        for (const ch of changes) {
          if (ch.type === 'removed') continue;
          const data = ch.doc.data();
          const updMs = timestampToMs(data.updatedAt) || timestampToMs(data.createdAt) || 0;
          bucket.set(ch.doc.id, {
            id: ch.doc.id,
            data,
            updatedAtMs: updMs,
            updatedByUid: data.updatedByUid ? String(data.updatedByUid) : undefined,
          });
          hasRelevant = true;
        }

        if (!hasRelevant) return;

        const prevTimer = realtimeFlushTimers.get(colName);
        if (prevTimer) clearTimeout(prevTimer);
        realtimeFlushTimers.set(
          colName,
          setTimeout(() => {
            realtimeFlushTimers.delete(colName);
            flushRealtimeBufferForCollection(colName).catch((err) => {
              console.warn(`Realtime incremental apply deferred (${colName}):`, err);
            });
          }, 180)
        );
      },
      (err) => {
        detachRealtimeListenerForCollection(colName);
        recordCollectionSyncErrorTx(colName, `Realtime listener: ${err?.message || String(err)}`).catch(() => {});
        console.warn(`Incremental realtime listener warning (${colName}):`, err);
      }
    );

    realtimeUnsubByCollection.set(colName, unsub);
    realtimeDataUnsubs.push(unsub);
  }
}

export function subscribeSchoolCloudData(
  identity: CloudIdentityResolution,
  callbacks: CloudSchoolCallbacks
): () => void {
  if (!identity.authorized || !identity.user) {
    return () => {};
  }

  activeMirrorCallbacks = callbacks;
  activeCanDeleteRecords =
    isAdminRole(identity.user.role) || Boolean(identity.user.permissions?.canDeleteRecords);
  activeUserRole = identity.user.role;
  activeUserPermissions = identity.user.permissions;
  const unsubs: Unsubscribe[] = [];
  const uid = identity.uid;
  const userRole = identity.user.role;
  const staffAccountId = identity.user.staffAccountId;

  // Live authorization & permission watcher (instant deactivation/permission enforcement)
  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists() && snap.data()?.isActive === false) {
          callbacks.onAuthorizationRevoked?.('deactivated');
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    )
  );

  if (!isAdminRole(userRole) && staffAccountId) {
    unsubs.push(
      onSnapshot(
        doc(db, 'staff_accounts', staffAccountId),
        (snap) => {
          if (!snap.exists() || snap.data()?.isActive !== true) {
            callbacks.onAuthorizationRevoked?.('deactivated');
            return;
          }
          const rec = mapStaffDocToRecord(snap.id, snap.data());
          activeCanDeleteRecords =
            isAdminRole(rec.role) || Boolean(rec.permissions?.canDeleteRecords);
          activeUserRole = rec.role;
          activeUserPermissions = rec.permissions;
          updateSyncState({
            activeRole: rec.role,
            displayRoleLabel: rec.displayRoleLabel,
          });
          window.dispatchEvent(
            new CustomEvent('gbels-staff-permissions-updated', { detail: rec })
          );
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `staff_accounts/${staffAccountId}`);
        }
      )
    );
  }

  // Attach incremental real-time listeners immediately for any collections with existing cursors
  refreshRealtimeDataListeners().catch(() => {});

  return () => {
    activeMirrorCallbacks = undefined;
    detachRealtimeDataListeners();
    unsubs.forEach((u) => {
      try {
        u();
      } catch {
        // ignore unsubscribe errors
      }
    });
  };
}

// =============================================================================
// ADMIN-CONTROLLED CLOUD BACKUP SNAPSHOTS
// =============================================================================

export async function createCloudBackupSnapshot(
  label?: string,
  options?: { signal?: AbortSignal; onProgress?: (p: BackupProgress) => void }
): Promise<CloudBackupSnapshotMeta> {
  const signal = options?.signal;
  const onProgress = options?.onProgress;
  throwIfAborted(signal);

  const uid = auth.currentUser?.uid;
  const email = (auth.currentUser?.email || '').toLowerCase();
  if (!uid || !email) throw new Error('Must be signed in as Admin to create a cloud backup.');

  const pkg = await StorageService.exportFullBackupPackageAsync({
    signal,
    onProgress: (p) => {
      onProgress?.({
        percent: Math.min(68, Math.round(p.percent * 0.68)),
        stage: p.stage,
        detail: p.detail,
      });
    },
  });
  throwIfAborted(signal);

  onProgress?.({ percent: 70, stage: 'Preparing cloud snapshot upload...' });
  const fullJson = await pkg.blob.text();
  throwIfAborted(signal);

  const backupId = `bkp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const blobId = await uploadChunkedBlobToCloud(`backup_${backupId}`, fullJson, 'application/json', SCHOOL_DOC_ID, {
    signal,
    onProgress: (p) => {
      onProgress?.({
        percent: Math.min(96, 70 + Math.round(p.percent * 0.26)),
        stage: p.stage,
      });
    },
  });

  // Read summary counts directly from worker metadata without re-parsing multi-MB JSON on main thread
  const summary = {
    students: pkg.stats.studentsCount,
    teachers: pkg.stats.teachersCount,
    marks: pkg.stats.marksCount,
    certificates: pkg.stats.certificatesCount,
    archive: pkg.stats.archiveCount,
    outward: pkg.stats.outwardCount,
  };

  const finalLabel = clampStr(
    label || `School Backup (${new Date().toLocaleDateString('en-GB')})`,
    200
  );

  onProgress?.({ percent: 98, stage: 'Saving snapshot index...' });
  const path = `schools/${SCHOOL_DOC_ID}/backups/${backupId}`;
  try {
    await setDoc(doc(db, 'schools', SCHOOL_DOC_ID, 'backups', backupId), {
      id: backupId,
      label: finalLabel,
      summary,
      blobId,
      createdByUid: uid,
      createdByEmail: clampStr(email, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  onProgress?.({ percent: 100, stage: 'Cloud snapshot saved!' });
  return {
    id: backupId,
    label: finalLabel,
    summary,
    blobId,
    createdByUid: uid,
    createdByEmail: email,
    createdAtText: new Date().toISOString(),
  };
}

export async function listCloudBackupSnapshots(): Promise<CloudBackupSnapshotMeta[]> {
  const path = `schools/${SCHOOL_DOC_ID}/backups`;
  try {
    const q = query(
      collection(db, 'schools', SCHOOL_DOC_ID, 'backups'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : '';
      return {
        id: d.id,
        label: String(data.label || d.id),
        summary: (data.summary || {}) as Record<string, number | string>,
        blobId: String(data.blobId || ''),
        createdByUid: String(data.createdByUid || ''),
        createdByEmail: String(data.createdByEmail || ''),
        createdAtText: ts,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function restoreCloudBackupSnapshot(
  backupId: string,
  options?: { signal?: AbortSignal; onProgress?: (p: BackupProgress) => void }
): Promise<{ stats: any; cancelled?: boolean }> {
  const signal = options?.signal;
  const onProgress = options?.onProgress;
  throwIfAborted(signal);

  const path = `schools/${SCHOOL_DOC_ID}/backups/${backupId}`;
  try {
    onProgress?.({ percent: 5, stage: 'Fetching cloud snapshot metadata...' });
    const snap = await getDoc(doc(db, 'schools', SCHOOL_DOC_ID, 'backups', backupId));
    if (!snap.exists()) {
      throw new Error('Selected cloud backup snapshot no longer exists.');
    }
    throwIfAborted(signal);
    const data = snap.data();
    const json = await downloadChunkedBlobFromCloud(String(data.blobId), SCHOOL_DOC_ID, {
      signal,
      onProgress: (p) => {
        onProgress?.({
          percent: Math.min(25, Math.max(8, p.percent)),
          stage: p.stage,
        });
      },
    });
    if (!json) {
      throw new Error('Cloud backup payload could not be downloaded.');
    }
    throwIfAborted(signal);
    const res = await StorageService.importFullBackupAsync(json, {
      signal,
      onProgress: (p) => {
        onProgress?.({
          percent: Math.min(100, Math.max(25, Math.round(25 + p.percent * 0.75))),
          stage: p.stage,
          detail: p.detail,
        });
      },
    });
    if (res.cancelled) {
      return { stats: null, cancelled: true };
    }
    if (!res.success) {
      throw new Error(res.message || 'Restore failed.');
    }
    return { stats: res.stats };
  } catch (error) {
    if (isAbortError(error)) throw error;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteCloudBackupSnapshot(backupId: string): Promise<void> {
  const path = `schools/${SCHOOL_DOC_ID}/backups/${backupId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_DOC_ID, 'backups', backupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

let cachedCloudCountsSnapshot: {
  counts: Record<string, number>;
  capturedAt: number;
} | null = null;

export function invalidateCloudCountsCache(): void {
  cachedCloudCountsSnapshot = null;
}

export async function getCloudCollectionCounts(forceRefresh = false): Promise<Record<string, number>> {
  if (
    !forceRefresh &&
    cachedCloudCountsSnapshot &&
    Date.now() - cachedCloudCountsSnapshot.capturedAt < 15_000
  ) {
    return { ...cachedCloudCountsSnapshot.counts };
  }

  const cols = [
    'students',
    'teachers',
    'attendance',
    'teacher_attendance',
    'leaves',
    'subjects',
    'marks',
    'student_tests',
    'questions',
    'papers',
    'omr_records',
    'certificates',
    'outward',
    'archive',
    'timetables',
    'estimates',
    'books',
    'sms_logs',
    'office_letters',
    'textbooks',
    'shared_configs',
  ];
  const counts: Record<string, number> = {};
  const BATCH_SIZE = 5;
  for (let i = 0; i < cols.length; i += BATCH_SIZE) {
    const slice = cols.slice(i, i + BATCH_SIZE);
    const entries = await Promise.all(
      slice.map(async (c) => {
        try {
          const snap = await getCountFromServer(collection(db, 'schools', SCHOOL_DOC_ID, c));
          return [c, snap.data().count] as const;
        } catch {
          return [c, -1] as const;
        }
      })
    );
    for (const [c, cnt] of entries) {
      counts[c] = cnt;
    }
    if (i + BATCH_SIZE < cols.length) {
      await yieldToMain(0);
    }
  }
  cachedCloudCountsSnapshot = { counts, capturedAt: Date.now() };
  return { ...counts };
}

// =============================================================================
// TWO-WAY INCREMENTAL SYNC, PAGINATED DOWNLOAD & PERMANENT OFFLINE MIRROR
// =============================================================================

function safeReadLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : (parsed as T);
  } catch {
    return fallback;
  }
}

let activeFlushPromise: Promise<{ flushedModules: number; uploadedRecords: number; remaining: number; failedCount: number }> | null = null;

export async function flushPendingCloudSyncs(options?: {
  silent?: boolean;
  forceRetry?: boolean;
}): Promise<{ flushedModules: number; uploadedRecords: number; remaining: number; failedCount: number }> {
  if (activeFlushPromise) return activeFlushPromise;

  const { modules, sharedConfigs } = getPendingCloudModules();
  const pendingIdbMuts = await listPendingMutations().catch(() => []);
  if (
    (pendingIdbMuts.length === 0 && modules.length === 0 && sharedConfigs.length === 0) ||
    !isBrowserOnline() ||
    !auth.currentUser?.uid
  ) {
    return {
      flushedModules: 0,
      uploadedRecords: 0,
      remaining: pendingIdbMuts.length + modules.length + sharedConfigs.length,
      failedCount: 0,
    };
  }

  activeFlushPromise = (async () => {
    await ensureCloudIdentityResolved();
    if (!activeUserRole || activeIdentityUnauthorized) {
      const rem = pendingIdbMuts.length + modules.length + sharedConfigs.length;
      return { flushedModules: 0, uploadedRecords: 0, remaining: rem, failedCount: 0 };
    }
    let flushedModules = 0;
    let uploadedRecords = 0;
    let failedCount = 0;
    const syncOpts: SyncCollectionOptions = {
      skipDeleteCheck: true,
      continueOnItemError: true,
      forceRetry: options?.forceRetry,
    };

    const attemptedIdbCollections = new Set<string>();
    // 1. Primary path: upload ONLY exact per-ID pending mutations queued in IndexedDB
    if (pendingIdbMuts.length > 0) {
      const grouped = new Map<string, PendingMutationRecord[]>();
      for (const m of pendingIdbMuts) {
        const list = grouped.get(m.collection) || [];
        list.push(m);
        grouped.set(m.collection, list);
      }

      const idbTasks: Array<() => Promise<void>> = [];
      const nowFlushMs = Date.now();
      for (const [colName, muts] of grouped.entries()) {
        if (colName === 'settings') {
          if (!canWriteCollectionForRole('settings', activeUserRole, activeUserPermissions)) {
            continue;
          }
          for (const m of muts) {
            if (!options?.forceRetry && m.nextRetryAtMs && m.nextRetryAtMs > nowFlushMs) {
              continue;
            }
            idbTasks.push(async () => {
              try {
                const callOpts = {
                  skipEnqueue: true,
                  expectedVersion: m.version,
                  expectedQueuedAtMs: m.queuedAtMs,
                };
                if (m.docId === 'institutional_settings' && m.payload?.data) {
                  await syncInstitutionalSettingsToCloud(m.payload.data, callOpts);
                  uploadedRecords++;
                  flushedModules++;
                } else if (m.docId === 'sms_settings' && m.payload?.data) {
                  await syncSmsSettingsToCloud(m.payload.data, callOpts);
                  uploadedRecords++;
                  flushedModules++;
                }
              } catch (err) {
                failedCount++;
                await recordPendingMutationErrorTx(m.docKey, String((err as any)?.message || err));
              }
            });
          }
          continue;
        }
        if (colName === 'shared_configs') {
          for (const m of muts) {
            if (!options?.forceRetry && m.nextRetryAtMs && m.nextRetryAtMs > nowFlushMs) {
              continue;
            }
            if (
              !canWriteCollectionForRole('shared_configs', activeUserRole, activeUserPermissions, m.docId)
            ) {
              continue;
            }
            idbTasks.push(async () => {
              try {
                if (m.payload?.data) {
                  await syncSharedConfigDoc(
                    m.docId,
                    String(m.payload.category || 'config'),
                    m.payload.data,
                    {
                      skipEnqueue: true,
                      expectedVersion: m.version,
                      expectedQueuedAtMs: m.queuedAtMs,
                    }
                  );
                  uploadedRecords++;
                  flushedModules++;
                }
              } catch (err) {
                failedCount++;
                await recordPendingMutationErrorTx(m.docKey, String((err as any)?.message || err));
              }
            });
          }
          continue;
        }
        attemptedIdbCollections.add(colName);
        idbTasks.push(async () => {
          try {
            const colCanDelete = canDeleteCollectionForRole(
              colName,
              activeUserRole,
              activeUserPermissions
            );
            const res = await uploadPendingMutationsForCollection(
              colName,
              muts,
              colCanDelete,
              {
                continueOnItemError: true,
                skipConflictCheck: false,
                forceRetry: options?.forceRetry,
              }
            );
            uploadedRecords += res.uploaded;
            failedCount += res.failed;
            if (res.failed === 0 && res.skipped === 0) {
              clearCloudModuleDirty(colName);
              flushedModules++;
            }
          } catch (err) {
            failedCount++;
            await recordCollectionSyncErrorTx(colName, String((err as any)?.message || err));
            console.warn(`Pending IndexedDB mutation upload deferred (${colName}):`, err);
          }
        });
      }
      await mapWithConcurrency(idbTasks, 4, (run) => run());
    }

    // 2. Also flush any remaining module-level legacy dirty flags / settings / shared_configs
    const currentDirty = getPendingCloudModules();
    const pendingLegacyModules = currentDirty.modules.filter((m) => !attemptedIdbCollections.has(m));
    const hasLegacyModules = pendingLegacyModules.length > 0;
    const hasLegacyConfigs = currentDirty.sharedConfigs.length > 0;

    // Skip full synchronous StorageService.loadAllData() + healAndNormalizeOutwardRecords when no legacy module is dirty
    const local = hasLegacyModules ? StorageService.loadAllData() : null;
    const needsVault =
      hasLegacyModules &&
      pendingLegacyModules.some(
        (m) =>
          m !== 'papers' &&
          m !== 'omr_records' &&
          m !== 'books' &&
          m !== 'office_letters' &&
          m !== 'textbooks' &&
          m !== 'archive'
      );
    const [vault, archiveVault] = await Promise.all([
      needsVault ? StorageService.loadAllDataFromVaultAsync().catch(() => null) : Promise.resolve(null),
      hasLegacyModules && pendingLegacyModules.includes('archive')
        ? StorageService.getArchiveAsync().catch(() => [])
        : Promise.resolve([]),
    ]);

    const moduleTasks: Array<() => Promise<void>> = hasLegacyModules && local
      ? pendingLegacyModules.map((modKey) => async () => {
      try {
        let res: SyncCollectionResult | undefined;
        switch (modKey) {
          case 'students':
            res = await syncStudentsToCloud(
              (vault?.students?.length ? vault.students : local.students) || [],
              false,
              syncOpts
            );
            break;
          case 'teachers':
            res = await syncTeachersToCloud(
              (vault?.teachers?.length ? vault.teachers : local.teachers) || [],
              false,
              syncOpts
            );
            break;
          case 'attendance':
            res = await syncAttendanceToCloud(
              (vault?.attendance?.length ? vault.attendance : local.attendance) || [],
              false,
              syncOpts
            );
            break;
          case 'teacher_attendance':
            res = await syncTeacherAttendanceToCloud(
              (vault?.teacherAttendance?.length ? vault.teacherAttendance : local.teacherAttendance) || [],
              false,
              syncOpts
            );
            break;
          case 'leaves':
            res = await syncLeavesToCloud(
              (vault?.leaves?.length ? vault.leaves : local.leaves) || [],
              false,
              syncOpts
            );
            break;
          case 'subjects':
            res = await syncSubjectsToCloud(
              (vault?.subjects?.length ? vault.subjects : local.subjects) || [],
              false,
              syncOpts
            );
            break;
          case 'marks':
            res = await syncMarksToCloud(
              (vault?.marksRecords?.length ? vault.marksRecords : local.marksRecords) || [],
              false,
              syncOpts
            );
            break;
          case 'student_tests':
            res = await syncStudentTestsToCloud(
              (vault?.studentTestRecords?.length ? vault.studentTestRecords : local.studentTestRecords) || [],
              false,
              syncOpts
            );
            break;
          case 'questions':
            res = await syncQuestionsToCloud(
              (vault?.questions?.length ? vault.questions : local.questions) || [],
              false,
              syncOpts
            );
            break;
          case 'certificates':
            res = await syncCertificatesToCloud(
              (vault?.certificates?.length ? vault.certificates : local.certificates) || [],
              false,
              syncOpts
            );
            break;
          case 'outward':
            res = await syncOutwardToCloud(
              (vault?.outwardRecords?.length ? vault.outwardRecords : local.outwardRecords) || [],
              false,
              syncOpts
            );
            break;
          case 'archive':
            res = await syncArchiveToCloud(
              archiveVault.length > 0 ? archiveVault : local.archive || [],
              false,
              syncOpts
            );
            break;
          case 'timetables':
            res = await syncTimetablesToCloud(
              (vault?.timetables?.length ? vault.timetables : local.timetables) || [],
              false,
              syncOpts
            );
            break;
          case 'estimates':
            res = await syncEstimatesToCloud(
              (vault?.estimates?.length ? vault.estimates : local.estimates) || [],
              false,
              syncOpts
            );
            break;
          case 'sms_logs':
            res = await syncSmsLogsToCloud(
              (vault?.smsLogs?.length ? vault.smsLogs : local.smsLogs) || [],
              false,
              syncOpts
            );
            break;
          case 'papers':
            res = await syncPapersToCloud(StorageService.getPapers() || [], false, syncOpts);
            break;
          case 'omr_records':
            res = await syncOmrLegacyToCloud(StorageService.getOMR() || [], false, syncOpts);
            break;
          case 'books':
            res = await syncSavedBooksToCloud(StorageService.getSavedBooks() || [], false, syncOpts);
            break;
          case 'office_letters':
            res = await syncOfficeLettersToCloud(
              safeReadLocalJson<any[]>(STORAGE_KEYS.OFFICE_LETTERS, []),
              false,
              syncOpts
            );
            break;
          case 'textbooks':
            res = await syncTextbookItemsToCloud(
              safeReadLocalJson<TextbookItem[]>(STORAGE_KEYS.TEXTBOOK_ITEMS, []),
              safeReadLocalJson<TextbookDistributionRecord[]>(STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS, []),
              false,
              syncOpts
            );
            break;
          case 'settings_institutional':
            await syncInstitutionalSettingsToCloud(vault?.settings || local.settings);
            uploadedRecords++;
            break;
          case 'settings_sms':
            await syncSmsSettingsToCloud(vault?.smsSettings || local.smsSettings);
            uploadedRecords++;
            break;
          default:
            clearCloudModuleDirty(modKey);
            return;
        }
        if (res) {
          uploadedRecords += res.uploaded;
        }
        flushedModules++;
      } catch (err) {
        console.warn(`Pending offline module upload deferred (${modKey}):`, err);
      }
    })
      : [];

    const sharedTasks: Array<() => Promise<void>> = hasLegacyConfigs
      ? currentDirty.sharedConfigs.map((cfgId) => async () => {
      try {
        switch (cfgId) {
          case 'holidays':
            await syncSharedConfigDoc('holidays', 'calendar', {
              customHolidays: safeReadLocalJson<Record<string, any>>(STORAGE_KEYS.HOLIDAYS, {}),
              deletedDefaultHolidays: safeReadLocalJson<string[]>(
                'sindh_school_deleted_default_holidays',
                []
              ),
            });
            break;
          case 'exam_slips':
            await syncSharedConfigDoc('exam_slips', 'exams', {
              dateSheet: safeReadLocalJson<any[]>(STORAGE_KEYS.EXAM_SLIP_DATESHEET, []),
              session: window.localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_SESSION) || '',
              startDate: window.localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_START_DATE) || '',
              startTime: window.localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_START_TIME) || '',
              examCenter: window.localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_CENTER) || '',
              term: window.localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_TERM) || '',
              class: window.localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_CLASS) || '',
            });
            break;
          case 'mcq_marksheet': {
            const state = safeReadLocalJson<any>(STORAGE_KEYS.MCQ_MARKSHEET, null);
            if (state) await syncSharedConfigDoc('mcq_marksheet', 'exams', { state });
            else clearSharedConfigDirty(cfgId);
            break;
          }
          case 'annual_result_students':
            await syncSharedConfigDoc('annual_result_students', 'exams', {
              items: safeReadLocalJson<any[]>(STORAGE_KEYS.ANNUAL_RESULT_STUDENTS, []),
            });
            break;
          case 'omr_config':
            await syncSharedConfigDoc('omr_config', 'exams', {
              savedExams: safeReadLocalJson<any[]>(STORAGE_KEYS.OMR_SAVED_EXAMS, []),
              evaluationLogs: safeReadLocalJson<any[]>(STORAGE_KEYS.OMR_EVALUATION_LOGS, []).slice(0, 100),
              savedAnswerKey: safeReadLocalJson<any>(STORAGE_KEYS.OMR_SAVED_ANSWER_KEY, null),
              subjectSections: safeReadLocalJson<any[]>(STORAGE_KEYS.OMR_SUBJECT_SECTIONS, []),
            });
            break;
          case 'google_links':
            await syncSharedConfigDoc('google_links', 'hub', {
              items: safeReadLocalJson<any[]>(STORAGE_KEYS.GOOGLE_LINKS, []),
            });
            break;
          case 'qr_scan_history':
            await syncSharedConfigDoc('qr_scan_history', 'qr', {
              items: safeReadLocalJson<any[]>(STORAGE_KEYS.QR_SCAN_HISTORY, []).slice(0, 200),
            });
            break;
          case 'grand_test_subjects':
            await syncSharedConfigDoc('grand_test_subjects', 'papers', {
              items: safeReadLocalJson<any[]>(STORAGE_KEYS.GRAND_TEST_SUBJECTS, []),
            });
            break;
          case 'deleted_question_ids':
            await syncSharedConfigDoc('deleted_question_ids', 'papers', {
              items: safeReadLocalJson<string[]>(STORAGE_KEYS.DELETED_QUESTION_IDS, []),
            });
            break;
          case 'outward_print_preferences':
            await syncSharedConfigDoc('outward_print_preferences', 'outward', {
              prefs: safeReadLocalJson<any>(STORAGE_KEYS.OUTWARD_PRINT_PREFERENCES, {}),
            });
            break;
          case 'custom_sindh_logo':
            await syncSharedConfigDoc('custom_sindh_logo', 'branding', {
              url: window.localStorage.getItem(STORAGE_KEYS.SELD_LOGO_CUSTOM) || '',
            });
            break;
          default:
            clearSharedConfigDirty(cfgId);
            return;
        }
        uploadedRecords++;
        flushedModules++;
      } catch (err) {
        console.warn(`Pending offline config upload deferred (${cfgId}):`, err);
      }
    })
      : [];

    if (moduleTasks.length > 0 || sharedTasks.length > 0) {
      await mapWithConcurrency([...moduleTasks, ...sharedTasks], 4, (run) => run());
    }

    const remainingMuts = await countPendingMutations();
    const after = getPendingCloudModules();
    const remaining = remainingMuts + after.modules.length + after.sharedConfigs.length;

    const metrics = await refreshSyncMetricsFromIndexedDB();
    updateSyncState({
      pendingUploadCount: remainingMuts,
      moduleErrorCount: metrics.moduleErrorCount,
      status:
        syncState.status === 'syncing'
          ? 'syncing'
          : computeHonestSyncStatus({
              pendingUploadCount: remaining,
              moduleErrorCount: metrics.moduleErrorCount + (failedCount > 0 ? 1 : 0),
              hasSyncedAt: Boolean(syncState.lastSyncedAt),
            }),
    });

    if (uploadedRecords > 0 && !options?.silent) {
      emitCloudNotice(
        'success',
        `Auto-uploaded ${uploadedRecords} offline update(s) to Cloud Firestore!`
      );
    }
    if (currentDirty.sharedConfigs.length > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CLOUD_CONFIG_UPDATED_EVENT));
    }

    return { flushedModules, uploadedRecords, remaining, failedCount };
  })();

  try {
    return await activeFlushPromise;
  } finally {
    activeFlushPromise = null;
  }
}

const INCREMENTAL_PAGE_SIZE = 250;
const CURSOR_OVERLAP_MS = 2000;

async function fetchCollectionPaginated(
  colName: string,
  sinceMs: number,
  forceFullPull: boolean
): Promise<{
  docs: Array<{ id: string; data: Record<string, any>; updatedAtMs: number; updatedByUid?: string }>;
  maxUpdatedAtMs: number;
}> {
  const colRef = collection(db, 'schools', SCHOOL_DOC_ID, colName);
  const collected = new Map<
    string,
    { id: string; data: Record<string, any>; updatedAtMs: number; updatedByUid?: string }
  >();
  let maxUpdatedAtMs = sinceMs;
  let lastDoc: QueryDocumentSnapshot | null = null;
  const useIncrementalQuery = !forceFullPull && sinceMs > 0;
  const lowerBoundMs = Math.max(0, sinceMs - CURSOR_OVERLAP_MS);

  while (true) {
    const qConstraints: any[] = [];
    if (useIncrementalQuery) {
      qConstraints.push(where('updatedAt', '>=', Timestamp.fromMillis(lowerBoundMs)));
    }
    qConstraints.push(orderBy('updatedAt', 'asc'));
    if (lastDoc) {
      qConstraints.push(startAfter(lastDoc));
    }
    qConstraints.push(limit(INCREMENTAL_PAGE_SIZE));

    const snap = await getDocs(query(colRef, ...qConstraints));
    if (snap.empty) break;

    for (const d of snap.docs) {
      const data = d.data();
      const updMs = timestampToMs(data.updatedAt) || timestampToMs(data.createdAt) || 0;
      if (updMs > maxUpdatedAtMs) maxUpdatedAtMs = updMs;
      collected.set(d.id, {
        id: d.id,
        data,
        updatedAtMs: updMs,
        updatedByUid: data.updatedByUid ? String(data.updatedByUid) : undefined,
      });
    }

    if (snap.docs.length < INCREMENTAL_PAGE_SIZE) {
      break;
    }
    lastDoc = snap.docs[snap.docs.length - 1];
  }

  return {
    docs: Array.from(collected.values()),
    maxUpdatedAtMs,
  };
}

async function pullAndApplyTombstones(forceFullPull: boolean): Promise<{
  deletedCount: number;
  affectedCollections: Set<string>;
}> {
  const cursor = await getSyncCursor('tombstones');
  const sinceMs = forceFullPull ? 0 : cursor?.lastUpdatedAtMs || 0;
  const { docs, maxUpdatedAtMs } = await fetchCollectionPaginated('tombstones', sinceMs, forceFullPull);

  const affectedCollections = new Set<string>();
  if (docs.length === 0) {
    if (!cursor) {
      await saveSyncCursor({
        collection: 'tombstones',
        lastUpdatedAtMs: 0,
        lastFullSyncAtMs: Date.now(),
        lastSyncedAtIso: new Date().toISOString(),
        syncedCount: 0,
      });
    }
    return { deletedCount: 0, affectedCollections };
  }

  const byCol = new Map<string, Array<{ docId: string; deletedAtMs: number }>>();
  for (const d of docs) {
    const colName = String(d.data.collectionName || '');
    const recId = String(d.data.recordId || '');
    if (!colName || !recId) continue;
    const arr = byCol.get(colName) || [];
    arr.push({ docId: recId, deletedAtMs: d.updatedAtMs });
    byCol.set(colName, arr);
  }

  let deletedCount = 0;
  for (const [colName, deletions] of byCol.entries()) {
    const existingCursor = await getSyncCursor(colName);
    const txRes = await applyIncrementalDownloadTx({
      collection: colName,
      upserts: [],
      deletions,
      nextCursor: existingCursor || undefined,
    });
    deletedCount += txRes.appliedDeletions;
    if (txRes.appliedDeletions > 0) {
      affectedCollections.add(colName);
      applyCollectionToStorageAndUI(colName, txRes.allActiveRecords, activeMirrorCallbacks, {
        allowEmpty: true,
      });
    }
  }

  await saveSyncCursor({
    collection: 'tombstones',
    lastUpdatedAtMs: maxUpdatedAtMs,
    lastFullSyncAtMs: sinceMs === 0 ? Date.now() : cursor?.lastFullSyncAtMs || Date.now(),
    lastSyncedAtIso: new Date().toISOString(),
    syncedCount: docs.length,
  });

  return { deletedCount, affectedCollections };
}

async function pullIncrementalCollectionFromCloud(
  colName: string,
  forceFullPull: boolean
): Promise<{ pulledCount: number }> {
  const cursor = await getSyncCursor(colName);
  const sinceMs = forceFullPull ? 0 : cursor?.lastUpdatedAtMs || 0;
  const { docs, maxUpdatedAtMs } = await fetchCollectionPaginated(colName, sinceMs, forceFullPull);

  const hashes = getCollectionHashMap(colName);
  const idSet = getExistingIdSet(colName);

  const decodedResults: Array<{
    docId: string;
    data: any;
    updatedAtMs: number;
    updatedByUid: string;
  } | null> = [];
  const DECODE_BATCH = 8;
  for (let i = 0; i < docs.length; i += DECODE_BATCH) {
    const slice = docs.slice(i, i + DECODE_BATCH);
    const batchOut = await Promise.all(
      slice.map(async (entry) => {
        try {
          idSet.add(entry.id);
          const comparable = stripUndefinedDeep({ ...entry.data });
          delete comparable.createdAt;
          delete comparable.updatedAt;
          hashes.set(entry.id, stableHash(comparable));
          const decoded = await decodeFirestoreDoc(colName, entry.data);
          return {
            docId: entry.id,
            data: decoded,
            updatedAtMs: entry.updatedAtMs,
            updatedByUid: entry.updatedByUid,
          };
        } catch (e) {
          console.warn(`Incremental decode skipped for ${colName}/${entry.id}:`, e);
          return null;
        }
      })
    );
    decodedResults.push(...batchOut);
    if (i + DECODE_BATCH < docs.length) {
      await yieldToMain(0);
    }
  }

  const validUpserts = decodedResults.filter(
    (r): r is NonNullable<typeof r> => r !== null && r.data !== null && r.data !== undefined
  );

  const nowIso = new Date().toISOString();
  const nextCursor: SyncCursorRecord = {
    collection: colName,
    lastUpdatedAtMs: maxUpdatedAtMs > 0 ? maxUpdatedAtMs : cursor?.lastUpdatedAtMs || 0,
    lastFullSyncAtMs: sinceMs === 0 ? Date.now() : cursor?.lastFullSyncAtMs || Date.now(),
    lastSyncedAtIso: nowIso,
    syncedCount: cursor?.syncedCount || 0,
    lastPushCount: cursor?.lastPushCount,
    lastPullCount: validUpserts.length,
    lastError: undefined,
    lastErrorAtIso: undefined,
  };

  if (validUpserts.length === 0) {
    await saveSyncCursor(nextCursor);
    return { pulledCount: 0 };
  }

  const txRes = await applyIncrementalDownloadTx({
    collection: colName,
    upserts: validUpserts,
    nextCursor,
  });

  // Update local storage & React UI ONLY when new/changed items were actually downloaded
  // so existing local view & unsynced items are preserved between changes
  if (txRes.appliedUpserts > 0 || txRes.appliedDeletions > 0) {
    if (colName === 'settings') {
      for (const s of txRes.allActiveRecords as Array<{ id: string; data: any }>) {
        if (s?.id === 'institutional_settings' && s.data) {
          StorageService.saveSettings(s.data);
          activeMirrorCallbacks?.onSettings?.(s.data);
        } else if (s?.id === 'sms_settings' && s.data) {
          StorageService.saveSmsSettings(s.data);
          activeMirrorCallbacks?.onSmsSettings?.(s.data);
        }
      }
    } else if (colName === 'shared_configs') {
      let anyHolidays = false;
      for (const cfg of txRes.allActiveRecords as Array<{ id: string; data: any }>) {
        if (cfg?.id && cfg.data) {
          const { holidaysChanged } = persistSharedConfigLocally(cfg.id, cfg.data, false);
          if (holidaysChanged) anyHolidays = true;
        }
      }
      if (anyHolidays && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('gbels-holidays-updated'));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(CLOUD_CONFIG_UPDATED_EVENT));
      }
    } else {
      applyCollectionToStorageAndUI(colName, txRes.allActiveRecords, activeMirrorCallbacks, {
        allowEmpty: false,
      });
    }
  }

  return { pulledCount: txRes.appliedUpserts };
}

let activeBidirectionalSyncPromise: Promise<{
  pushed: number;
  pulled: number;
  deletedRemotely: number;
  mirrorTotal: number;
  remainingPending: number;
  syncedAt: string;
}> | null = null;

/**
 * Complete Controlled Two-Way Cloud Synchronization:
 * 1. UPLOAD: Sends ONLY pending local creates/updates/deletes (with conflict check + tombstones).
 * 2. DOWNLOAD: Incrementally pulls tombstones + paginated collection changes using persistent cursors,
 *    saves everything atomically to Dexie, and updates UI ONLY for newly pulled/deleted records.
 */
export async function runBidirectionalSync(options?: {
  silent?: boolean;
  forceFullPull?: boolean;
  isManual?: boolean;
  reason?: 'manual' | 'startup' | 'reconnect' | 'visibility' | 'interval';
  callbacks?: CloudSchoolCallbacks;
}): Promise<{
  pushed: number;
  pulled: number;
  deletedRemotely: number;
  mirrorTotal: number;
  remainingPending: number;
  syncedAt: string;
}> {
  if (options?.callbacks) {
    activeMirrorCallbacks = options.callbacks;
  }
  if (activeBidirectionalSyncPromise) {
    return activeBidirectionalSyncPromise;
  }

  if (!isBrowserOnline() || !auth.currentUser?.uid) {
    const metrics = await refreshSyncMetricsFromIndexedDB();
    updateSyncState({
      status: !isBrowserOnline() ? 'offline' : syncState.status,
      isManualSyncing: false,
      syncProgress: undefined,
    });
    return {
      pushed: 0,
      pulled: 0,
      deletedRemotely: 0,
      mirrorTotal: metrics.mirrorRecordCount,
      remainingPending: metrics.pendingUploadCount,
      syncedAt: syncState.lastSyncedAt || '',
    };
  }

  activeBidirectionalSyncPromise = (async () => {
    const downloadTargets = ['settings', 'shared_configs', ...SYNC_DOMAIN_COLLECTIONS];
    const totalModules = downloadTargets.length;

    updateSyncState({
      status: 'syncing',
      isManualSyncing: Boolean(options?.isManual),
      lastError: undefined,
      syncProgress: {
        percent: 5,
        stage: 'Uploading pending local changes...',
        completedModules: 0,
        totalModules,
      },
    });

    try {
      await ensureCloudIdentityResolved();
      if (!activeUserRole || activeIdentityUnauthorized) {
        throw new Error('Account authorization not active for Cloud Firestore sync.');
      }

      // Reconcile cloud-missing local/mirror records when cloud count < local mirror count (e.g. Local: 244, Cloud: 0)
      const shouldCheckCloudMissing =
        options?.isManual === true || options?.reason === 'startup' || options?.reason === 'reconnect';
      if (shouldCheckCloudMissing) {
        const localAll = StorageService.loadAllData();
        const getLocalItemsForCol = (c: string): any[] => {
          switch (c) {
            case 'students': return localAll.students || [];
            case 'teachers': return localAll.teachers || [];
            case 'attendance': return localAll.attendance || [];
            case 'teacher_attendance': return localAll.teacherAttendance || [];
            case 'leaves': return localAll.leaves || [];
            case 'subjects': return localAll.subjects || [];
            case 'marks': return localAll.marksRecords || [];
            case 'student_tests': return localAll.studentTestRecords || [];
            case 'questions': return localAll.questions || [];
            case 'certificates': return localAll.certificates || [];
            case 'outward': return localAll.outwardRecords || [];
            case 'archive': return localAll.archive || [];
            case 'timetables': return localAll.timetables || [];
            case 'estimates': return localAll.estimates || [];
            case 'sms_logs': return localAll.smsLogs || [];
            default: return [];
          }
        };

        const checkTargets = SYNC_DOMAIN_COLLECTIONS.filter(
          (c) =>
            canWriteCollectionForRole(c, activeUserRole, activeUserPermissions) &&
            (options?.isManual || !reconciledCloudMissingCollections.has(c))
        );

        await mapWithConcurrency(checkTargets, 4, async (colName) => {
          try {
            reconciledCloudMissingCollections.add(colName);
            const mirrorItems = await getMirrorCollectionData<any>(colName).catch(() => []);
            const localItems = getLocalItemsForCol(colName);
            const prefix = colName.slice(0, 4) || 'rec';
            const mergedByDocId = new Map<string, any>();
            for (const item of mirrorItems) {
              if (!item || typeof item !== 'object') continue;
              mergedByDocId.set(toFirestoreSafeId(item.id, prefix, item), item);
            }
            for (const item of localItems) {
              if (!item || typeof item !== 'object') continue;
              const safeId = toFirestoreSafeId(item.id, prefix, item);
              if (!mergedByDocId.has(safeId)) {
                mergedByDocId.set(safeId, item);
              }
            }
            if (mergedByDocId.size === 0) return;

            const countSnap = await getCountFromServer(collection(db, 'schools', SCHOOL_DOC_ID, colName));
            const cloudCount = countSnap.data().count;
            if (cloudCount >= mergedByDocId.size) return;

            const existingCloudIds = new Set<string>();
            if (cloudCount > 0) {
              const idSnap = await getDocs(query(collection(db, 'schools', SCHOOL_DOC_ID, colName), limit(5000)));
              idSnap.docs.forEach((d) => existingCloudIds.add(d.id));
              const memKnown = getExistingIdSet(colName);
              memKnown.clear();
              existingCloudIds.forEach((id) => memKnown.add(id));
            } else {
              // Cloud collection is completely empty -> reset stale local id/hash caches so batch.set creates cleanly
              getExistingIdSet(colName).clear();
              getCollectionHashMap(colName).clear();
            }

            const missingItems: Array<{ docId: string; data: any }> = [];
            for (const [docId, data] of mergedByDocId.entries()) {
              if (!existingCloudIds.has(docId)) {
                missingItems.push({ docId, data });
              }
            }
            if (missingItems.length > 0) {
              await enqueueMissingDocsTx(colName, missingItems);
            }
          } catch {
            // non-fatal check
          }
        });
      }

      // Phase 1: UPLOAD pending local mutations only (manual & reconnect force immediate retry of transient errors)
      const uploadRes = await flushPendingCloudSyncs({
        silent: true,
        forceRetry: Boolean(options?.isManual || options?.reason === 'reconnect'),
      });

      updateSyncState({
        syncProgress: {
          percent: 25,
          stage: 'Checking deleted records (tombstones)...',
          completedModules: 0,
          totalModules,
        },
      });

      // Phase 2A: Pull incremental deletion tombstones first
      const tombRes = await pullAndApplyTombstones(Boolean(options?.forceFullPull));

      updateSyncState({
        syncProgress: {
          percent: 35,
          stage: 'Downloading cloud updates incrementally...',
          completedModules: 0,
          totalModules,
        },
      });

      // Phase 2B: Paginated incremental pull for settings, shared_configs, and all 20 school collections
      let totalPulled = 0;
      let completedModules = 0;
      let pullErrorCount = 0;
      let firstPullError: string | undefined;

      const pullResults = await mapWithConcurrency(downloadTargets, 3, async (colName) => {
        try {
          const res = await pullIncrementalCollectionFromCloud(colName, Boolean(options?.forceFullPull));
          return res;
        } catch (err: any) {
          pullErrorCount++;
          const msg = `${colName}: ${err?.message || String(err)}`;
          if (!firstPullError) firstPullError = msg;
          await recordCollectionSyncErrorTx(colName, err?.message || String(err));
          console.warn(`Incremental pull notice (${colName}):`, err);
          return { pulledCount: 0 };
        } finally {
          completedModules++;
          const percent = Math.min(95, 35 + Math.round((completedModules / totalModules) * 60));
          updateSyncState({
            syncProgress: {
              percent,
              stage: `Synced module: ${colName.replace(/_/g, ' ')}`,
              currentCollection: colName,
              completedModules,
              totalModules,
            },
          });
          await yieldToMain(0);
        }
      });

      for (const r of pullResults) {
        totalPulled += r.pulledCount;
      }

      // Now that cursors are seeded, attach quota-safe incremental real-time listeners
      refreshRealtimeDataListeners().catch(() => {});

      const metrics = await refreshSyncMetricsFromIndexedDB();
      const totalErrorCount = Math.max(metrics.moduleErrorCount, pullErrorCount + (uploadRes.failedCount > 0 ? 1 : 0));
      const hasIssues = uploadRes.remaining > 0 || totalErrorCount > 0;
      const syncedAt = new Date().toISOString();
      const summary = `Uploaded ${uploadRes.uploadedRecords} • Downloaded ${totalPulled}${tombRes.deletedCount > 0 ? ` • Removed ${tombRes.deletedCount}` : ''}${pullErrorCount > 0 ? ` • ${pullErrorCount} pull error(s)` : ''}${uploadRes.remaining > 0 ? ` • ${uploadRes.remaining} pending` : ''} • ${metrics.mirrorRecordCount} offline-ready`;

      updateSyncState({
        status: !isBrowserOnline()
          ? 'offline'
          : totalErrorCount > 0
          ? 'error'
          : uploadRes.remaining > 0
          ? 'pending'
          : 'synced',
        ...(!hasIssues ? { lastSyncedAt: syncedAt } : {}),
        lastError: firstPullError || (uploadRes.failedCount > 0 ? `${uploadRes.failedCount} pending record(s) failed to upload` : undefined),
        lastSyncSummary: summary,
        lastPushCount: uploadRes.uploadedRecords,
        lastPullCount: totalPulled,
        pendingUploadCount: uploadRes.remaining,
        mirrorRecordCount: metrics.mirrorRecordCount,
        moduleErrorCount: totalErrorCount,
        isManualSyncing: false,
        syncProgress: undefined,
      });

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent(CLOUD_SYNC_COMPLETED_EVENT, {
            detail: {
              pushed: uploadRes.uploadedRecords,
              pulled: totalPulled,
              deletedRemotely: tombRes.deletedCount,
              mirrorTotal: metrics.mirrorRecordCount,
              errorCount: totalErrorCount,
              remainingPending: uploadRes.remaining,
              syncedAt,
              reason: options?.reason || 'manual',
            },
          })
        );
      }

      if (!options?.silent && (options?.isManual || uploadRes.uploadedRecords > 0 || totalPulled > 0 || tombRes.deletedCount > 0)) {
        emitCloudNotice(
          hasIssues ? 'warning' : 'success',
          options?.isManual
            ? hasIssues
              ? `Cloud Sync Completed with Issues (${summary})`
              : `Cloud Sync Complete (${summary})`
            : `Synced ${uploadRes.uploadedRecords + totalPulled} update(s) with Cloud Firestore`
        );
      }

      return {
        pushed: uploadRes.uploadedRecords,
        pulled: totalPulled,
        deletedRemotely: tombRes.deletedCount,
        mirrorTotal: metrics.mirrorRecordCount,
        remainingPending: uploadRes.remaining,
        syncedAt,
      };
    } catch (err: any) {
      const metrics = await refreshSyncMetricsFromIndexedDB();
      updateSyncState({
        status: !isBrowserOnline() ? 'offline' : 'error',
        lastError: err?.message || 'Two-way cloud sync encountered an issue',
        isManualSyncing: false,
        pendingUploadCount: metrics.pendingUploadCount,
        mirrorRecordCount: metrics.mirrorRecordCount,
        moduleErrorCount: Math.max(1, metrics.moduleErrorCount),
        syncProgress: undefined,
      });
      if (!options?.silent) {
        emitCloudNotice('warning', err?.message || 'Could not complete cloud sync right now — offline data preserved.');
      }
      throw err;
    }
  })();

  try {
    return await activeBidirectionalSyncPromise;
  } finally {
    activeBidirectionalSyncPromise = null;
  }
}

export function initCloudAutoUploadOnReconnect(): () => void {
  if (typeof window === 'undefined') return () => {};

  refreshSyncMetricsFromIndexedDB().catch(() => {});

  const triggerPullAndUpload = (
    reason: 'manual' | 'reconnect' | 'interval' | 'startup',
    silent: boolean
  ) => {
    if (!isBrowserOnline() || !auth.currentUser?.uid) return;
    runBidirectionalSync({ reason, silent }).catch(() => {});
  };

  const onOnline = async () => {
    updateSyncState({ status: 'syncing', lastError: undefined });
    await ensureCloudIdentityResolved().catch(() => null);
    const pendingIdb = await countPendingMutations().catch(() => 0);
    if (pendingIdb > 0 || hasAnyPendingCloudData()) {
      await flushPendingCloudSyncs({ silent: false, forceRetry: true }).catch(() => {});
    }
    if (getAutoSyncIntervalMs() > 0) {
      triggerPullAndUpload('reconnect', true);
      refreshRealtimeDataListeners().catch(() => {});
    } else {
      await refreshSyncMetricsFromIndexedDB();
    }
  };

  const onOffline = () => {
    detachRealtimeDataListeners();
    refreshSyncMetricsFromIndexedDB().catch(() => {});
    updateSyncState({ status: 'offline', isManualSyncing: false, syncProgress: undefined });
  };

  const onRetryEvent = () => {
    triggerPullAndUpload('manual', false);
  };

  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  window.addEventListener(CLOUD_QUEUE_RETRY_EVENT, onRetryEvent);

  // Quota-safe retry timer: pushes queued local edits automatically whenever online without overwriting local view
  const pushTimer = window.setInterval(async () => {
    if (!isBrowserOnline() || !auth.currentUser?.uid) return;
    const pendingIdb = await countPendingMutations().catch(() => 0);
    if (pendingIdb > 0 || hasAnyPendingCloudData()) {
      flushPendingCloudSyncs({ silent: true }).catch(() => {});
    }
  }, 15000);

  // Configured incremental bidirectional auto-sync cycle (default 3m; 0 = Manual Only)
  let autoCycleTimer: number | null = null;
  const resetAutoCycleTimer = () => {
    if (autoCycleTimer !== null) {
      window.clearInterval(autoCycleTimer);
      autoCycleTimer = null;
    }
    const intervalMs = getAutoSyncIntervalMs();
    if (intervalMs > 0) {
      refreshRealtimeDataListeners().catch(() => {});
      autoCycleTimer = window.setInterval(() => {
        if (
          isBrowserOnline() &&
          auth.currentUser?.uid &&
          typeof document !== 'undefined' &&
          document.visibilityState === 'visible'
        ) {
          triggerPullAndUpload('interval', true);
        }
      }, intervalMs);
    } else {
      detachRealtimeDataListeners();
    }
  };
  resetAutoCycleTimer();

  const onIntervalChanged = () => resetAutoCycleTimer();
  window.addEventListener(AUTO_SYNC_INTERVAL_CHANGED_EVENT, onIntervalChanged);

  return () => {
    detachRealtimeDataListeners();
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    window.removeEventListener(CLOUD_QUEUE_RETRY_EVENT, onRetryEvent);
    window.removeEventListener(AUTO_SYNC_INTERVAL_CHANGED_EVENT, onIntervalChanged);
    window.clearInterval(pushTimer);
    if (autoCycleTimer !== null) window.clearInterval(autoCycleTimer);
  };
}

export { hydrateFromIndexedDBMirrorAsync };


