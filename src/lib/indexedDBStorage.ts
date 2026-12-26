import Dexie, { type Table } from 'dexie';
import { DigitalArchiveEntry, Teacher, TeacherDocument } from '../types';

const DB_NAME = 'GBELS_PERMANENT_DIGITAL_VAULT_DB';
const DB_VERSION = 6;
const ARCHIVE_STORE = 'archive_documents';
const STUDENT_MEDIA_STORE = 'student_media';
const TEACHER_MEDIA_STORE = 'teacher_media';
const APP_STORAGE_STORE = 'app_all_records';
const CLOUD_MIRROR_STORE = 'cloud_mirror_records';
const SYNC_CURSORS_STORE = 'sync_cursors';
const PENDING_MUTATIONS_STORE = 'pending_mutations';

export interface AppStorageEntry {
  key: string;
  value: any;
  updatedAt: string;
}

export interface StudentMediaVault {
  studentId: string;
  photoUrl?: string;
  parentCnicUrl?: string;
  bFormUrl?: string;
  bFormNo?: string;
  fatherCnic?: string;
  guardianPhone?: string;
  updatedAt: string;
}

export interface TeacherMediaVault {
  teacherId: string;
  personalNo?: string;
  name?: string;
  fatherName?: string;
  designation?: string;
  bpsGrade?: number;
  cnic?: string;
  mobile?: string;
  email?: string;
  qualification?: string;
  dob?: string;
  retirementDate?: string;
  photoUrl?: string;
  signatureUrl?: string;
  documents?: TeacherDocument[];
  joiningDate?: string;
  currentSchoolJoiningDate?: string;
  status?: string;
  address?: string;
  assignedClasses?: any[];
  assignedSubjects?: string[];
  updatedAt: string;
}

export interface CloudMirrorEntry<T = any> {
  docKey: string; // `${collection}::${docId}`
  collection: string;
  docId: string;
  data: T;
  hash?: string;
  updatedAtMs: number;
  updatedByUid?: string;
  isDeleted?: boolean;
  deletedAtMs?: number;
  syncedAtIso: string;
}

export interface SyncCursorRecord {
  collection: string;
  lastUpdatedAtMs: number;
  lastFullSyncAtMs: number;
  lastSyncedAtIso: string;
  syncedCount: number;
  lastError?: string;
  lastErrorAtIso?: string;
  lastPushCount?: number;
  lastPullCount?: number;
}

export interface PendingMutationRecord<T = any> {
  docKey: string; // `${collection}::${docId}`
  collection: string;
  docId: string;
  op: 'upsert' | 'delete';
  payload?: T;
  changedFields?: string[];
  baseUpdatedAtMs: number;
  queuedAtMs: number;
  attempts?: number;
  nextRetryAtMs?: number;
  version?: number;
  lastError?: string;
}

export interface PendingCollectionStats {
  count: number;
  errorCount: number;
  retryingCount: number;
  sampleError?: string;
}

class SchoolVaultDexieDB extends Dexie {
  archive_documents!: Table<DigitalArchiveEntry, string>;
  student_media!: Table<StudentMediaVault, string>;
  teacher_media!: Table<TeacherMediaVault, string>;
  app_all_records!: Table<AppStorageEntry, string>;
  cloud_mirror_records!: Table<CloudMirrorEntry, string>;
  sync_cursors!: Table<SyncCursorRecord, string>;
  pending_mutations!: Table<PendingMutationRecord, string>;

  constructor(indexedDB?: IDBFactory, idbKeyRange?: typeof IDBKeyRange) {
    super(
      DB_NAME,
      indexedDB && idbKeyRange
        ? { indexedDB, IDBKeyRange: idbKeyRange }
        : indexedDB
          ? { indexedDB }
          : undefined
    );

    const schemaV5 = {
      [ARCHIVE_STORE]: 'id, category, uploadedAt, metadata.studentId, metadata.grNo',
      [STUDENT_MEDIA_STORE]: 'studentId, updatedAt',
      [TEACHER_MEDIA_STORE]: 'teacherId, updatedAt',
      [APP_STORAGE_STORE]: 'key, updatedAt',
      [CLOUD_MIRROR_STORE]: 'docKey, collection, updatedAtMs',
      [SYNC_CURSORS_STORE]: 'collection',
      [PENDING_MUTATIONS_STORE]: 'docKey, collection, queuedAtMs',
    };

    // Preserve seamless upgrade path from pre-Dexie v5 databases
    this.version(5).stores(schemaV5);
    this.version(DB_VERSION).stores(schemaV5);
  }
}

let cachedDexieInstance: SchoolVaultDexieDB | null = null;
let cachedFactoryRef: IDBFactory | null = null;

function getIndexedDBFactory(): IDBFactory | null {
  if (typeof globalThis !== 'undefined' && (globalThis as any).indexedDB) {
    return (globalThis as any).indexedDB as IDBFactory;
  }
  if (typeof window !== 'undefined' && window.indexedDB) {
    return window.indexedDB;
  }
  return null;
}

function getIDBKeyRangeImpl(): typeof IDBKeyRange | undefined {
  if (typeof globalThis !== 'undefined' && (globalThis as any).IDBKeyRange) {
    return (globalThis as any).IDBKeyRange as typeof IDBKeyRange;
  }
  if (typeof window !== 'undefined' && window.IDBKeyRange) {
    return window.IDBKeyRange;
  }
  return undefined;
}

export function resetVaultConnectionCache(): void {
  if (cachedDexieInstance) {
    try {
      cachedDexieInstance.close();
    } catch {
      // ignore close errors
    }
  }
  cachedDexieInstance = null;
  cachedFactoryRef = null;
}

export async function getVaultDB(): Promise<SchoolVaultDexieDB> {
  const factory = getIndexedDBFactory();
  if (!factory) {
    throw new Error('IndexedDB is not supported in this browser environment.');
  }

  if (cachedDexieInstance && cachedFactoryRef === factory) {
    if (!cachedDexieInstance.isOpen()) {
      await cachedDexieInstance.open();
    }
    return cachedDexieInstance;
  }

  if (cachedDexieInstance && cachedFactoryRef !== factory) {
    try {
      cachedDexieInstance.close();
    } catch {
      // ignore
    }
    cachedDexieInstance = null;
  }

  const instance = new SchoolVaultDexieDB(factory, getIDBKeyRangeImpl());
  await instance.open();
  cachedDexieInstance = instance;
  cachedFactoryRef = factory;
  return instance;
}

export function makeMirrorDocKey(collection: string, docId: string): string {
  return `${collection}::${docId}`;
}

function isFirestoreTimestampObject(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  if (typeof obj.toMillis === 'function') return true;
  const keys = Object.keys(obj);
  return (
    keys.length === 2 &&
    typeof obj.seconds === 'number' &&
    typeof obj.nanoseconds === 'number'
  );
}

/**
 * Strips Firestore server-managed metadata fields so local client records and
 * downloaded cloud records produce identical canonical shapes and hashes.
 */
export function stripServerManagedFields<T>(value: T): T {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const out: Record<string, unknown> = { ...(value as Record<string, unknown>) };
  delete out.updatedAt;
  delete out.updatedByUid;
  if (isFirestoreTimestampObject(out.createdAt)) {
    delete out.createdAt;
  }
  return out as T;
}

export function canonicalStableHash(value: unknown): string {
  const seen = new WeakSet<object>();
  const normalize = (v: unknown, isRoot = false): unknown => {
    if (v === null || typeof v !== 'object') return v;
    if (isFirestoreTimestampObject(v)) return '__ts__';
    if (seen.has(v as object)) return null;
    seen.add(v as object);
    if (Array.isArray(v)) return v.map((el) => normalize(el, false));
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      if (isRoot && (k === 'updatedAt' || k === 'updatedByUid')) continue;
      const val = (v as Record<string, unknown>)[k];
      if (isRoot && k === 'createdAt' && isFirestoreTimestampObject(val)) continue;
      if (val !== undefined) out[k] = normalize(val, false);
    }
    return out;
  };
  try {
    return JSON.stringify(normalize(value, true));
  } catch {
    return String(Date.now());
  }
}

/**
 * Permanently saves digital archive documents to Dexie/IndexedDB without quota or auto-pruning issues.
 */
export async function savePermanentArchive(entries: DigitalArchiveEntry[]): Promise<void> {
  if (!Array.isArray(entries) || entries.length === 0) return;
  try {
    const db = await getVaultDB();
    await db.transaction('rw', db.archive_documents, async () => {
      await db.archive_documents.bulkPut(entries);
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gbels-drive-activity', { detail: { label: 'Digital Archive' } }));
    }
  } catch (err) {
    console.error('IndexedDB save error (fallback to local cache):', err);
  }
}

/**
 * Loads all permanently archived documents from Dexie/IndexedDB.
 */
export async function loadPermanentArchive(): Promise<DigitalArchiveEntry[]> {
  try {
    const db = await getVaultDB();
    const result = await db.archive_documents.toArray();
    result.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
    return result;
  } catch (err) {
    console.warn('Could not load from IndexedDB (will use localStorage fallback):', err);
    return [];
  }
}

/**
 * Deletes a single archive entry permanently from Dexie/IndexedDB (ONLY when user explicitly requests it).
 */
export async function deletePermanentArchiveEntry(id: string): Promise<void> {
  try {
    const db = await getVaultDB();
    await db.archive_documents.delete(id);
  } catch (err) {
    console.error(`Failed to delete archive entry ${id} from IndexedDB:`, err);
  }
}

/**
 * Deletes multiple archive entries permanently from Dexie/IndexedDB (ONLY when user explicitly confirms deletion).
 */
export async function deleteMultiplePermanentArchiveEntries(ids: string[]): Promise<void> {
  if (!ids || ids.length === 0) return;
  try {
    const db = await getVaultDB();
    await db.archive_documents.bulkDelete(ids);
  } catch (err) {
    console.error('Failed to delete multiple entries from IndexedDB:', err);
  }
}

/**
 * Permanently saves student media (photo, B-Form, parent CNIC) to Dexie/IndexedDB.
 */
export async function savePermanentStudentMedia(media: StudentMediaVault): Promise<void> {
  try {
    const db = await getVaultDB();
    await db.student_media.put(media);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gbels-drive-activity', { detail: { label: 'Student Photo & ID Vault' } }));
    }
  } catch (err) {
    console.error('Error saving student media to permanent IndexedDB:', err);
  }
}

/**
 * Permanently saves multiple student media items to Dexie/IndexedDB.
 */
export async function saveMultiplePermanentStudentMedia(mediaList: StudentMediaVault[]): Promise<void> {
  if (!mediaList || mediaList.length === 0) return;
  try {
    const db = await getVaultDB();
    await db.transaction('rw', db.student_media, async () => {
      await db.student_media.bulkPut(mediaList);
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gbels-drive-activity', { detail: { label: 'Students Media Vault' } }));
    }
  } catch (err) {
    console.error('Error batch saving student media to permanent IndexedDB:', err);
  }
}

/**
 * Loads all permanent student media (photos, B-Form, CNIC) from Dexie/IndexedDB.
 */
export async function loadAllPermanentStudentMedia(): Promise<Record<string, StudentMediaVault>> {
  try {
    const db = await getVaultDB();
    const list = await db.student_media.toArray();
    const map: Record<string, StudentMediaVault> = {};
    for (const item of list) {
      if (item && item.studentId) {
        map[item.studentId] = item;
      }
    }
    return map;
  } catch (err) {
    console.warn('Could not load student media from IndexedDB:', err);
    return {};
  }
}

/**
 * Permanently saves multiple teacher records (photos, signatures, official documents, joining dates) to Dexie/IndexedDB.
 */
export async function saveMultiplePermanentTeacherMedia(teachers: Teacher[]): Promise<void> {
  if (!teachers || teachers.length === 0) return;
  try {
    const db = await getVaultDB();
    const nowIso = new Date().toISOString();
    const items: TeacherMediaVault[] = teachers.map((t) => ({
      teacherId: t.id,
      personalNo: t.personalNo,
      name: t.name,
      fatherName: t.fatherName,
      designation: t.designation,
      bpsGrade: t.bpsGrade,
      cnic: t.cnic,
      mobile: t.mobile,
      email: t.email,
      qualification: t.qualification,
      dob: t.dob,
      retirementDate: t.retirementDate,
      photoUrl: t.photoUrl,
      signatureUrl: t.signatureUrl,
      documents: t.documents || [],
      joiningDate: t.joiningDate,
      currentSchoolJoiningDate: t.currentSchoolJoiningDate,
      status: t.status,
      address: t.address,
      assignedClasses: t.assignedClasses,
      assignedSubjects: t.assignedSubjects,
      updatedAt: nowIso,
    }));
    await db.transaction('rw', db.teacher_media, async () => {
      await db.teacher_media.bulkPut(items);
    });
  } catch (err) {
    console.error('Error saving teacher data to permanent IndexedDB:', err);
  }
}

/**
 * Loads all permanent teacher records from Dexie/IndexedDB.
 */
export async function loadAllPermanentTeacherMedia(): Promise<Record<string, TeacherMediaVault>> {
  try {
    const db = await getVaultDB();
    const list = await db.teacher_media.toArray();
    const map: Record<string, TeacherMediaVault> = {};
    for (const item of list) {
      if (item && item.teacherId) {
        map[item.teacherId] = item;
      }
    }
    return map;
  } catch (err) {
    console.warn('Could not load teacher data from IndexedDB:', err);
    return {};
  }
}

/**
 * Permanently saves any arbitrary key-value entry (students, attendance, marks, settings, etc.) to Dexie/IndexedDB.
 */
export async function savePermanentRecord(key: string, value: any): Promise<void> {
  try {
    const db = await getVaultDB();
    await db.app_all_records.put({
      key,
      value,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn(`Failed to save permanent record "${key}" to IndexedDB:`, err);
  }
}

/**
 * Atomically saves multiple app key-value entries in a single Dexie transaction.
 */
export async function savePermanentRecordsBatch(entries: Record<string, any>): Promise<void> {
  const keys = Object.keys(entries);
  if (keys.length === 0) return;
  try {
    const db = await getVaultDB();
    const nowIso = new Date().toISOString();
    const rows: AppStorageEntry[] = keys.map((key) => ({
      key,
      value: entries[key],
      updatedAt: nowIso,
    }));
    await db.transaction('rw', db.app_all_records, async () => {
      await db.app_all_records.bulkPut(rows);
    });
  } catch (err) {
    console.warn('Failed batch save to IndexedDB:', err);
  }
}

/**
 * Loads a permanent record by key from Dexie/IndexedDB.
 */
export async function loadPermanentRecord<T>(key: string): Promise<T | null> {
  try {
    const db = await getVaultDB();
    const item = await db.app_all_records.get(key);
    return item ? (item.value as T) : null;
  } catch (err) {
    console.warn(`Failed to load permanent record "${key}" from IndexedDB:`, err);
    return null;
  }
}

/**
 * Loads all permanent app records stored in Dexie/IndexedDB.
 */
export async function loadAllPermanentRecords(): Promise<Record<string, any>> {
  try {
    const db = await getVaultDB();
    const list = await db.app_all_records.toArray();
    const result: Record<string, any> = {};
    for (const entry of list) {
      if (entry && entry.key) {
        result[entry.key] = entry.value;
      }
    }
    return result;
  } catch (err) {
    console.warn('Failed to load all permanent records from IndexedDB:', err);
    return {};
  }
}

/**
 * Atomic single-transaction import of JSON backup assets into Dexie vault stores.
 * Guaranties all app records, archive documents, student media, and teacher media
 * are committed durably before returning (never lost on page reload).
 */
export async function importVaultBatchTx(params: {
  appRecords: Record<string, any>;
  archiveDocuments?: DigitalArchiveEntry[];
  studentMediaList?: StudentMediaVault[];
  teachersForMedia?: Teacher[];
}): Promise<void> {
  const db = await getVaultDB();
  const nowIso = new Date().toISOString();
  const appRows: AppStorageEntry[] = Object.entries(params.appRecords || {})
    .filter(([k]) => Boolean(k))
    .map(([key, value]) => ({
      key,
      value,
      updatedAt: nowIso,
    }));

  const teacherMediaList: TeacherMediaVault[] = (params.teachersForMedia || []).map((t) => ({
    teacherId: t.id,
    personalNo: t.personalNo,
    name: t.name,
    fatherName: t.fatherName,
    designation: t.designation,
    bpsGrade: t.bpsGrade,
    cnic: t.cnic,
    mobile: t.mobile,
    email: t.email,
    qualification: t.qualification,
    dob: t.dob,
    retirementDate: t.retirementDate,
    photoUrl: t.photoUrl,
    signatureUrl: t.signatureUrl,
    documents: t.documents || [],
    joiningDate: t.joiningDate,
    currentSchoolJoiningDate: t.currentSchoolJoiningDate,
    status: t.status,
    address: t.address,
    assignedClasses: t.assignedClasses,
    assignedSubjects: t.assignedSubjects,
    updatedAt: nowIso,
  }));

  const putInChunks = async <T>(table: Table<T, any>, rows: T[], chunkSize = 250) => {
    for (let i = 0; i < rows.length; i += chunkSize) {
      await table.bulkPut(rows.slice(i, i + chunkSize));
    }
  };

  await db.transaction(
    'rw',
    [db.app_all_records, db.archive_documents, db.student_media, db.teacher_media],
    async () => {
      if (appRows.length > 0) {
        await putInChunks(db.app_all_records, appRows, 100);
      }
      if (params.archiveDocuments && params.archiveDocuments.length > 0) {
        await putInChunks(db.archive_documents, params.archiveDocuments, 150);
      }
      if (params.studentMediaList && params.studentMediaList.length > 0) {
        await putInChunks(db.student_media, params.studentMediaList, 150);
      }
      if (teacherMediaList.length > 0) {
        await putInChunks(db.teacher_media, teacherMediaList, 150);
      }
    }
  );
}

/**
 * Lightweight count inspection across `app_all_records` using streaming cursor iteration
 * so multi-MB base64/HTML records are never retained in memory simultaneously.
 */
export async function getFastAppRecordCounts(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  try {
    const db = await getVaultDB();
    await db.app_all_records.each((entry) => {
      if (entry && entry.key) {
        if (Array.isArray(entry.value)) {
          counts[entry.key] = entry.value.length;
        } else if (entry.value && typeof entry.value === 'object') {
          counts[entry.key] = 1;
        }
      }
    });
  } catch {
    // non-fatal fallback
  }
  return counts;
}

// =============================================================================
// PERMANENT CLOUD MIRROR, INCREMENTAL CURSORS & PENDING MUTATION QUEUE
// =============================================================================

export async function getMirrorCollectionEntries<T = any>(
  collection: string,
  includeDeleted = false
): Promise<CloudMirrorEntry<T>[]> {
  try {
    const db = await getVaultDB();
    const rows = (await db.cloud_mirror_records
      .where('collection')
      .equals(collection)
      .toArray()) as CloudMirrorEntry<T>[];
    return includeDeleted ? rows : rows.filter((r) => !r.isDeleted);
  } catch {
    return [];
  }
}

export async function getMirrorCollectionData<T = any>(collection: string): Promise<T[]> {
  const entries = await getMirrorCollectionEntries<T>(collection, false);
  return entries.map((e) => e.data);
}

let cachedMirrorStatsSnapshot: {
  totalRecords: number;
  byCollection: Record<string, number>;
  capturedAt: number;
} | null = null;

export function invalidateMirrorStatsCache(): void {
  cachedMirrorStatsSnapshot = null;
}

export async function getAllMirrorStats(forceRefresh = false): Promise<{
  totalRecords: number;
  byCollection: Record<string, number>;
}> {
  if (
    !forceRefresh &&
    cachedMirrorStatsSnapshot &&
    Date.now() - cachedMirrorStatsSnapshot.capturedAt < 10_000
  ) {
    return {
      totalRecords: cachedMirrorStatsSnapshot.totalRecords,
      byCollection: { ...cachedMirrorStatsSnapshot.byCollection },
    };
  }
  try {
    const db = await getVaultDB();
    const byCollection: Record<string, number> = {};
    let totalRecords = 0;
    // Stream row-by-row via Dexie cursor instead of loading entire table array into RAM
    await db.cloud_mirror_records.each((row) => {
      if (row && !row.isDeleted) {
        totalRecords++;
        byCollection[row.collection] = (byCollection[row.collection] || 0) + 1;
      }
    });
    cachedMirrorStatsSnapshot = { totalRecords, byCollection, capturedAt: Date.now() };
    return { totalRecords, byCollection: { ...byCollection } };
  } catch {
    return { totalRecords: 0, byCollection: {} };
  }
}

export async function getSyncCursor(collection: string): Promise<SyncCursorRecord | null> {
  try {
    const db = await getVaultDB();
    const rec = await db.sync_cursors.get(collection);
    return rec || null;
  } catch {
    return null;
  }
}

export async function getAllSyncCursors(): Promise<Record<string, SyncCursorRecord>> {
  try {
    const db = await getVaultDB();
    const list = await db.sync_cursors.toArray();
    const map: Record<string, SyncCursorRecord> = {};
    for (const item of list) {
      if (item?.collection) map[item.collection] = item;
    }
    return map;
  } catch {
    return {};
  }
}

export async function saveSyncCursor(cursor: SyncCursorRecord): Promise<void> {
  try {
    const db = await getVaultDB();
    await db.sync_cursors.put(cursor);
  } catch (err) {
    console.warn('Failed to save sync cursor:', err);
  }
}

export async function listPendingMutations(collection?: string): Promise<PendingMutationRecord[]> {
  try {
    const db = await getVaultDB();
    const list = collection
      ? await db.pending_mutations.where('collection').equals(collection).toArray()
      : await db.pending_mutations.toArray();
    return list.sort((a, b) => a.queuedAtMs - b.queuedAtMs);
  } catch {
    return [];
  }
}

export async function countPendingMutations(): Promise<number> {
  try {
    const db = await getVaultDB();
    return await db.pending_mutations.count();
  } catch {
    return 0;
  }
}

export async function getPendingMutationStatsByCollection(): Promise<
  Record<string, PendingCollectionStats>
> {
  const stats: Record<string, PendingCollectionStats> = {};
  try {
    const db = await getVaultDB();
    await db.pending_mutations.each((row) => {
      if (!row || !row.collection) return;
      let s = stats[row.collection];
      if (!s) {
        s = { count: 0, errorCount: 0, retryingCount: 0 };
        stats[row.collection] = s;
      }
      s.count++;
      if (row.lastError) {
        s.errorCount++;
        if (!s.sampleError) s.sampleError = row.lastError;
      }
      if ((row.attempts || 0) > 0) {
        s.retryingCount++;
      }
    });
  } catch {
    // non-fatal
  }
  return stats;
}

export async function getMirrorCollectionIds(
  collection: string,
  options?: { onlySynced?: boolean }
): Promise<Set<string>> {
  const onlySynced = options?.onlySynced !== false;
  const ids = new Set<string>();
  try {
    const db = await getVaultDB();
    await db.cloud_mirror_records
      .where('collection')
      .equals(collection)
      .each((row) => {
        if (!row || row.isDeleted || !row.docId) return;
        if (onlySynced && !(row.updatedAtMs > 0)) return;
        ids.add(row.docId);
      });
  } catch {
    // non-fatal
  }
  return ids;
}

export async function recordCollectionSyncErrorTx(
  collection: string,
  errorMessage: string
): Promise<void> {
  try {
    const db = await getVaultDB();
    const nowIso = new Date().toISOString();
    await db.transaction('rw', db.sync_cursors, async () => {
      const existing = await db.sync_cursors.get(collection);
      await db.sync_cursors.put({
        collection,
        lastUpdatedAtMs: existing?.lastUpdatedAtMs || 0,
        lastFullSyncAtMs: existing?.lastFullSyncAtMs || 0,
        lastSyncedAtIso: existing?.lastSyncedAtIso || '',
        syncedCount: existing?.syncedCount || 0,
        lastPushCount: existing?.lastPushCount,
        lastPullCount: existing?.lastPullCount,
        lastError: errorMessage,
        lastErrorAtIso: nowIso,
      });
    });
  } catch {
    // non-fatal
  }
}

export async function updateCollectionCursorHealthTx(params: {
  collection: string;
  lastPushCount?: number;
  lastPullCount?: number;
  clearError?: boolean;
  lastError?: string;
  syncedAtIso?: string;
}): Promise<void> {
  try {
    const db = await getVaultDB();
    const nowIso = params.syncedAtIso || new Date().toISOString();
    await db.transaction('rw', db.sync_cursors, async () => {
      const existing = await db.sync_cursors.get(params.collection);
      await db.sync_cursors.put({
        collection: params.collection,
        lastUpdatedAtMs: existing?.lastUpdatedAtMs || 0,
        lastFullSyncAtMs: existing?.lastFullSyncAtMs || 0,
        lastSyncedAtIso: params.lastError ? (existing?.lastSyncedAtIso || '') : nowIso,
        syncedCount: existing?.syncedCount || 0,
        lastPushCount: params.lastPushCount !== undefined ? params.lastPushCount : existing?.lastPushCount,
        lastPullCount: params.lastPullCount !== undefined ? params.lastPullCount : existing?.lastPullCount,
        lastError: params.clearError ? undefined : (params.lastError ?? existing?.lastError),
        lastErrorAtIso: params.clearError ? undefined : (params.lastError ? nowIso : existing?.lastErrorAtIso),
      });
    });
  } catch {
    // non-fatal
  }
}

export async function enqueueSinglePendingMutationTx<T = any>(params: {
  collection: string;
  docId: string;
  op: 'upsert' | 'delete';
  payload?: T;
  nowMs?: number;
}): Promise<PendingMutationRecord<T>> {
  const nowMs = params.nowMs ?? Date.now();
  const docKey = makeMirrorDocKey(params.collection, params.docId);
  const db = await getVaultDB();
  let finalRecord!: PendingMutationRecord<T>;

  await db.transaction('rw', [db.cloud_mirror_records, db.pending_mutations], async () => {
    const existingMirror = await db.cloud_mirror_records.get(docKey);
    const baseUpdatedAtMs = existingMirror?.updatedAtMs || 0;
    const syncedAtIso = new Date(nowMs).toISOString();

    if (params.op === 'upsert') {
      const hash = canonicalStableHash(params.payload);
      await db.cloud_mirror_records.put({
        docKey,
        collection: params.collection,
        docId: params.docId,
        data: params.payload,
        hash,
        // Keep updatedAtMs = 0 until Firestore confirms the write so new docs are never misclassified as existing on cloud
        updatedAtMs: baseUpdatedAtMs,
        updatedByUid: existingMirror?.updatedByUid,
        isDeleted: false,
        syncedAtIso,
      } satisfies CloudMirrorEntry<T>);
    } else {
      await db.cloud_mirror_records.put({
        docKey,
        collection: params.collection,
        docId: params.docId,
        data: existingMirror?.data ?? null,
        hash: '__deleted__',
        updatedAtMs: baseUpdatedAtMs,
        updatedByUid: existingMirror?.updatedByUid,
        isDeleted: true,
        deletedAtMs: nowMs,
        syncedAtIso,
      } satisfies CloudMirrorEntry);
    }

    const existingMut = await db.pending_mutations.get(docKey);
    finalRecord = {
      docKey,
      collection: params.collection,
      docId: params.docId,
      op: params.op,
      payload: params.payload,
      baseUpdatedAtMs: existingMut?.baseUpdatedAtMs ?? baseUpdatedAtMs,
      queuedAtMs: nowMs,
      version: (existingMut?.version || 0) + 1,
      attempts: 0,
      nextRetryAtMs: 0,
      lastError: undefined,
    };
    await db.pending_mutations.put(finalRecord);
  });

  invalidateMirrorStatsCache();
  return finalRecord;
}

/**
 * Computes exact per-ID changes against the persistent Dexie cloud mirror and queues ONLY
 * created, updated, or deleted records into `pending_mutations` inside one atomic transaction.
 */
export async function recordCollectionDiffTx<T>(params: {
  collection: string;
  items: Array<{ docId: string; data: T }>;
  allowDeletes: boolean;
  skipDeleteDetection?: boolean;
  nowMs?: number;
}): Promise<{
  queuedUpserts: number;
  queuedDeletes: number;
  unchanged: number;
  deletedDocIds: string[];
  pendingDocs: PendingMutationRecord<T>[];
}> {
  const nowMs = params.nowMs ?? Date.now();
  const syncedAtIso = new Date(nowMs).toISOString();
  const db = await getVaultDB();

  let queuedUpserts = 0;
  let queuedDeletes = 0;
  let unchanged = 0;
  const deletedDocIds: string[] = [];
  let pendingDocs: PendingMutationRecord<T>[] = [];

  await db.transaction('rw', [db.cloud_mirror_records, db.pending_mutations], async () => {
    const [existingRows, existingMuts] = await Promise.all([
      db.cloud_mirror_records.where('collection').equals(params.collection).toArray(),
      db.pending_mutations.where('collection').equals(params.collection).toArray(),
    ]);

    const mirrorMap = new Map<string, CloudMirrorEntry<T>>();
    for (const row of existingRows || []) {
      mirrorMap.set(row.docId, row as CloudMirrorEntry<T>);
    }
    const mutMap = new Map<string, PendingMutationRecord<T>>();
    for (const m of existingMuts || []) {
      mutMap.set(m.docId, m as PendingMutationRecord<T>);
    }

    const mirrorToPut: CloudMirrorEntry<T>[] = [];
    const mutsToPut: PendingMutationRecord<T>[] = [];
    const nextIds = new Set<string>();

    for (const item of params.items) {
      nextIds.add(item.docId);
      const docKey = makeMirrorDocKey(params.collection, item.docId);
      const nextHash = canonicalStableHash(item.data);
      const prevMirror = mirrorMap.get(item.docId);
      const prevHash =
        prevMirror?.hash || (prevMirror?.data !== undefined ? canonicalStableHash(prevMirror.data) : '');

      if (prevMirror && !prevMirror.isDeleted && prevHash === nextHash) {
        unchanged++;
        continue;
      }

      const existingMut = mutMap.get(item.docId);
      const baseUpdatedAtMs = prevMirror?.updatedAtMs || 0;
      const changedSet = new Set<string>(existingMut?.changedFields || []);
      if (
        item.data &&
        typeof item.data === 'object' &&
        !Array.isArray(item.data) &&
        prevMirror?.data &&
        typeof prevMirror.data === 'object' &&
        !Array.isArray(prevMirror.data)
      ) {
        const nextObj = item.data as Record<string, any>;
        const prevObj = prevMirror.data as Record<string, any>;
        const allKeys = new Set([...Object.keys(nextObj), ...Object.keys(prevObj)]);
        for (const k of allKeys) {
          if (canonicalStableHash(nextObj[k]) !== canonicalStableHash(prevObj[k])) {
            changedSet.add(k);
          }
        }
      }

      mirrorToPut.push({
        docKey,
        collection: params.collection,
        docId: item.docId,
        data: item.data,
        hash: nextHash,
        updatedAtMs: baseUpdatedAtMs,
        updatedByUid: prevMirror?.updatedByUid,
        isDeleted: false,
        syncedAtIso,
      });

      const mut: PendingMutationRecord<T> = {
        docKey,
        collection: params.collection,
        docId: item.docId,
        op: 'upsert',
        payload: item.data,
        changedFields: changedSet.size > 0 ? Array.from(changedSet) : undefined,
        baseUpdatedAtMs: existingMut?.baseUpdatedAtMs ?? baseUpdatedAtMs,
        queuedAtMs: nowMs,
        version: (existingMut?.version || 0) + 1,
        attempts: 0,
        nextRetryAtMs: 0,
        lastError: undefined,
      };
      mutsToPut.push(mut);
      mutMap.set(item.docId, mut);
      queuedUpserts++;
    }

    if (!params.skipDeleteDetection && params.allowDeletes) {
      for (const [docId, prevMirror] of mirrorMap.entries()) {
        if (!prevMirror.isDeleted && !nextIds.has(docId)) {
          const docKey = makeMirrorDocKey(params.collection, docId);
          const baseUpdatedAtMs = prevMirror.updatedAtMs || 0;
          mirrorToPut.push({
            ...prevMirror,
            hash: '__deleted__',
            isDeleted: true,
            deletedAtMs: nowMs,
            syncedAtIso,
          });

          const existingDel = mutMap.get(docId);
          const delMut: PendingMutationRecord<T> = {
            docKey,
            collection: params.collection,
            docId,
            op: 'delete',
            baseUpdatedAtMs: existingDel?.baseUpdatedAtMs ?? baseUpdatedAtMs,
            queuedAtMs: nowMs,
            version: (existingDel?.version || 0) + 1,
            attempts: 0,
            nextRetryAtMs: 0,
            lastError: undefined,
          };
          mutsToPut.push(delMut);
          mutMap.set(docId, delMut);
          deletedDocIds.push(docId);
          queuedDeletes++;
        }
      }
    }

    if (mirrorToPut.length > 0) {
      await db.cloud_mirror_records.bulkPut(mirrorToPut);
    }
    if (mutsToPut.length > 0) {
      await db.pending_mutations.bulkPut(mutsToPut);
    }

    pendingDocs = Array.from(mutMap.values()).sort((a, b) => a.queuedAtMs - b.queuedAtMs);
  });

  invalidateMirrorStatsCache();
  return {
    queuedUpserts,
    queuedDeletes,
    unchanged,
    deletedDocIds,
    pendingDocs,
  };
}

/**
 * Clears uploaded mutations from Dexie and stamps the authoritative server updatedAtMs into the mirror.
 */
export async function clearPendingMutationsTx(
  completed: Array<{
    docKey?: string;
    collection: string;
    docId: string;
    op: 'upsert' | 'delete';
    serverUpdatedAtMs: number;
    updatedByUid?: string;
    data?: any;
    expectedVersion?: number;
    expectedQueuedAtMs?: number;
  }>
): Promise<void> {
  if (completed.length === 0) return;
  const db = await getVaultDB();
  const syncedAtIso = new Date().toISOString();

  await db.transaction('rw', [db.cloud_mirror_records, db.pending_mutations], async () => {
    const docKeys = completed.map((item) => item.docKey || makeMirrorDocKey(item.collection, item.docId));
    const [existingList, currentPendingList] = await Promise.all([
      db.cloud_mirror_records.bulkGet(docKeys),
      db.pending_mutations.bulkGet(docKeys),
    ]);

    const keysToDelete: string[] = [];
    const mirrorUpdates: CloudMirrorEntry[] = [];

    for (let i = 0; i < completed.length; i++) {
      const item = completed[i];
      const docKey = docKeys[i];
      const existing = existingList[i];
      const currentPending = currentPendingList[i];

      // Protect concurrent local edits made while this upload was in flight:
      // only clear the pending mutation and overwrite mirror if the version/timestamp still matches.
      if (currentPending) {
        const versionMismatch =
          item.expectedVersion !== undefined &&
          currentPending.version !== undefined &&
          currentPending.version !== item.expectedVersion;
        const queuedMismatch =
          item.expectedQueuedAtMs !== undefined &&
          currentPending.queuedAtMs > item.expectedQueuedAtMs;
        if (versionMismatch || queuedMismatch) {
          // Newer local edit exists in queue — keep pending row untouched so it uploads next!
          // Still record server confirmation timestamp safely if doc was newly created.
          if (existing && item.op === 'upsert' && !(existing.updatedAtMs > 0)) {
            mirrorUpdates.push({
              ...existing,
              updatedAtMs: item.serverUpdatedAtMs,
              updatedByUid: item.updatedByUid || existing.updatedByUid,
            });
          }
          continue;
        }
        keysToDelete.push(docKey);
      }

      if (item.op === 'delete') {
        mirrorUpdates.push({
          docKey,
          collection: item.collection,
          docId: item.docId,
          data: existing?.data ?? null,
          hash: '__deleted__',
          updatedAtMs: Math.max(existing?.updatedAtMs || 0, item.serverUpdatedAtMs),
          updatedByUid: item.updatedByUid || existing?.updatedByUid,
          isDeleted: true,
          deletedAtMs: Math.max(existing?.deletedAtMs || 0, item.serverUpdatedAtMs),
          syncedAtIso,
        });
      } else if (existing || item.data !== undefined) {
        const finalData = item.data !== undefined ? item.data : existing?.data;
        mirrorUpdates.push({
          docKey,
          collection: item.collection,
          docId: item.docId,
          data: finalData,
          hash: canonicalStableHash(finalData),
          updatedAtMs: Math.max(existing?.updatedAtMs || 0, item.serverUpdatedAtMs),
          updatedByUid: item.updatedByUid || existing?.updatedByUid,
          isDeleted: false,
          syncedAtIso,
        });
      }
    }

    if (keysToDelete.length > 0) {
      await db.pending_mutations.bulkDelete(keysToDelete);
    }
    if (mirrorUpdates.length > 0) {
      await db.cloud_mirror_records.bulkPut(mirrorUpdates);
    }
  });
  invalidateMirrorStatsCache();
}

export async function recordPendingMutationErrorTx(
  docKey: string,
  errorMessage: string,
  options?: { permanent?: boolean }
): Promise<void> {
  try {
    const db = await getVaultDB();
    await db.transaction('rw', db.pending_mutations, async () => {
      const cur = await db.pending_mutations.get(docKey);
      if (cur) {
        const nextAttempts = (cur.attempts || 0) + 1;
        const lower = String(errorMessage || '').toLowerCase();
        const isPermanent =
          Boolean(options?.permanent) ||
          lower.includes('permission-denied') ||
          lower.includes('missing or insufficient permissions') ||
          lower.includes('invalid-argument');
        // Exponential backoff prevents wedged/permission-denied records from hammering Firestore every 15s
        const backoffMs = isPermanent
          ? Math.min(30 * 60_000, 120_000 * Math.pow(2, Math.min(4, nextAttempts - 1)))
          : Math.min(5 * 60_000, 10_000 * Math.pow(2, Math.min(5, nextAttempts - 1)));
        await db.pending_mutations.put({
          ...cur,
          attempts: nextAttempts,
          nextRetryAtMs: Date.now() + backoffMs,
          lastError: errorMessage,
        });
      }
    });
  } catch {
    // non-fatal
  }
}

export async function recordPendingMutationErrorsBatchTx(
  errors: Array<{ docKey: string; errorMessage: string; permanent?: boolean }>
): Promise<void> {
  if (errors.length === 0) return;
  try {
    const db = await getVaultDB();
    const now = Date.now();
    await db.transaction('rw', db.pending_mutations, async () => {
      const keys = errors.map((e) => e.docKey);
      const currentRows = await db.pending_mutations.bulkGet(keys);
      const updates: PendingMutationRecord[] = [];
      for (let i = 0; i < errors.length; i++) {
        const cur = currentRows[i];
        const err = errors[i];
        if (!cur) continue;
        const nextAttempts = (cur.attempts || 0) + 1;
        const lower = String(err.errorMessage || '').toLowerCase();
        const isPermanent =
          Boolean(err.permanent) ||
          lower.includes('permission-denied') ||
          lower.includes('missing or insufficient permissions') ||
          lower.includes('invalid-argument');
        const backoffMs = isPermanent
          ? Math.min(30 * 60_000, 120_000 * Math.pow(2, Math.min(4, nextAttempts - 1)))
          : Math.min(5 * 60_000, 10_000 * Math.pow(2, Math.min(5, nextAttempts - 1)));
        updates.push({
          ...cur,
          attempts: nextAttempts,
          nextRetryAtMs: now + backoffMs,
          lastError: err.errorMessage,
        });
      }
      if (updates.length > 0) {
        await db.pending_mutations.bulkPut(updates);
      }
    });
  } catch {
    // non-fatal
  }
}

/**
 * Clears permission/network backoff timers once Firebase auth identity & school roles resolve
 * so previously deferred mutations upload immediately.
 */
export async function resetPermissionErrorBackoffsTx(
  writableCollections: string[],
  deletableCollections: string[] = []
): Promise<number> {
  if (writableCollections.length === 0) return 0;
  try {
    const db = await getVaultDB();
    const writableSet = new Set(writableCollections);
    const deletableSet = new Set(deletableCollections);
    let resetCount = 0;

    await db.transaction('rw', db.pending_mutations, async () => {
      const all = await db.pending_mutations.toArray();
      const toReset: PendingMutationRecord[] = [];
      for (const mut of all) {
        const lower = String(mut.lastError || '').toLowerCase();
        const isPermissionOrTransient =
          !lower ||
          lower.includes('permission') ||
          lower.includes('insufficient permissions') ||
          lower.includes('offline') ||
          lower.includes('unavailable') ||
          lower.includes('unauthenticated');
        if (!isPermissionOrTransient) continue;
        if (mut.op === 'upsert' && writableSet.has(mut.collection)) {
          if ((mut.attempts || 0) > 0 || (mut.nextRetryAtMs || 0) > 0 || mut.lastError) {
            toReset.push({ ...mut, attempts: 0, nextRetryAtMs: 0, lastError: undefined });
          }
        } else if (mut.op === 'delete' && deletableSet.has(mut.collection)) {
          if ((mut.attempts || 0) > 0 || (mut.nextRetryAtMs || 0) > 0 || mut.lastError) {
            toReset.push({ ...mut, attempts: 0, nextRetryAtMs: 0, lastError: undefined });
          }
        }
      }
      if (toReset.length > 0) {
        await db.pending_mutations.bulkPut(toReset);
        resetCount = toReset.length;
      }
    });
    if (resetCount > 0) {
      invalidateMirrorStatsCache();
    }
    return resetCount;
  } catch {
    return 0;
  }
}

/**
 * Safely queues local/mirror records that are missing in Cloud Firestore for upload without overwriting
 * active pending mutations or resurrecting deleted tombstones.
 */
export async function enqueueMissingDocsTx<T = any>(
  collectionName: string,
  items: Array<{ docId: string; data: T }>
): Promise<number> {
  if (items.length === 0) return 0;
  const db = await getVaultDB();
  let queued = 0;
  const nowMs = Date.now();
  const syncedAtIso = new Date(nowMs).toISOString();

  await db.transaction('rw', [db.cloud_mirror_records, db.pending_mutations], async () => {
    const docKeys = items.map((i) => makeMirrorDocKey(collectionName, i.docId));
    const [existingMirrors, existingPending] = await Promise.all([
      db.cloud_mirror_records.bulkGet(docKeys),
      db.pending_mutations.bulkGet(docKeys),
    ]);

    const mutsToPut: PendingMutationRecord[] = [];
    const mirrorsToPut: CloudMirrorEntry[] = [];

    for (let i = 0; i < items.length; i++) {
      const { docId, data } = items[i];
      const docKey = docKeys[i];
      const existingMirror = existingMirrors[i];
      const existingMut = existingPending[i];

      if (existingMirror?.isDeleted) continue;
      if (existingMut) {
        // Keep existing mutation but clear transient permission error so it retries now
        mutsToPut.push({
          ...existingMut,
          attempts: 0,
          nextRetryAtMs: 0,
          lastError: undefined,
        });
        queued++;
        continue;
      }

      const hash = canonicalStableHash(data);
      mirrorsToPut.push({
        docKey,
        collection: collectionName,
        docId,
        data,
        hash,
        updatedAtMs: 0,
        updatedByUid: existingMirror?.updatedByUid,
        isDeleted: false,
        syncedAtIso: existingMirror?.syncedAtIso || syncedAtIso,
      });
      mutsToPut.push({
        docKey,
        collection: collectionName,
        docId,
        op: 'upsert',
        payload: data,
        baseUpdatedAtMs: 0,
        queuedAtMs: nowMs,
        version: 1,
        attempts: 0,
        nextRetryAtMs: 0,
      });
      queued++;
    }

    if (mirrorsToPut.length > 0) {
      await db.cloud_mirror_records.bulkPut(mirrorsToPut);
    }
    if (mutsToPut.length > 0) {
      await db.pending_mutations.bulkPut(mutsToPut);
    }
  });

  if (queued > 0) {
    invalidateMirrorStatsCache();
  }
  return queued;
}

/**
 * Transactionally saves incrementally downloaded cloud upserts, explicit deletion tombstones,
 * AND advances the persistent collection sync cursor in a SINGLE Dexie transaction.
 * Never wipes local records via partial-set reconciliation, and NEVER drops unsynced local pending edits.
 */
export async function applyIncrementalDownloadTx<T>(params: {
  collection: string;
  upserts?: Array<{
    docId: string;
    data: T;
    updatedAtMs: number;
    updatedByUid?: string;
  }>;
  deletions?: Array<{
    docId: string;
    deletedAtMs: number;
  }>;
  nextCursor?: SyncCursorRecord;
}): Promise<{
  appliedUpserts: number;
  appliedDeletions: number;
  skippedDueToNewerLocal: number;
  allActiveRecords: T[];
}> {
  const db = await getVaultDB();

  let appliedUpserts = 0;
  let appliedDeletions = 0;
  let skippedDueToNewerLocal = 0;
  let allActiveRecords: T[] = [];

  await db.transaction(
    'rw',
    [db.cloud_mirror_records, db.sync_cursors, db.pending_mutations],
    async () => {
      const [existingRows, pendingRows] = await Promise.all([
        db.cloud_mirror_records.where('collection').equals(params.collection).toArray(),
        db.pending_mutations.where('collection').equals(params.collection).toArray(),
      ]);

      const mirrorMap = new Map<string, CloudMirrorEntry<T>>();
      for (const row of existingRows || []) {
        mirrorMap.set(row.docId, row as CloudMirrorEntry<T>);
      }
      const pendingMap = new Map<string, PendingMutationRecord<T>>();
      for (const p of pendingRows || []) {
        pendingMap.set(p.docId, p as PendingMutationRecord<T>);
      }

      const nowIso = new Date().toISOString();
      const mirrorPuts = new Map<string, CloudMirrorEntry<T>>();
      const mutDeletes: string[] = [];

      for (const item of params.upserts || []) {
        const docKey = makeMirrorDocKey(params.collection, item.docId);
        const pending = pendingMap.get(item.docId);
        const existing = mirrorMap.get(item.docId);

        // Strictly protect ALL unsynced local pending edits/deletions from being overwritten by downloads.
        // Local mutations are resolved cleanly during upload (`resolveConflictPayload`), never dropped during pull.
        if (pending) {
          skippedDueToNewerLocal++;
          continue;
        }

        // Never allow a stale server timestamp to resurrect an already-tombstoned record
        if (existing?.isDeleted && (existing.deletedAtMs || 0) >= item.updatedAtMs) {
          continue;
        }

        const nextHash = canonicalStableHash(item.data);

        // Skip redundant UI/storage updates when cloud echoes back the exact same record we already have
        if (existing && !existing.isDeleted && existing.hash === nextHash) {
          if (item.updatedAtMs > (existing.updatedAtMs || 0)) {
            const refreshed: CloudMirrorEntry<T> = {
              ...existing,
              updatedAtMs: item.updatedAtMs,
              updatedByUid: item.updatedByUid || existing.updatedByUid,
              syncedAtIso: nowIso,
            };
            mirrorMap.set(item.docId, refreshed);
            mirrorPuts.set(docKey, refreshed);
          }
          continue;
        }

        const entry: CloudMirrorEntry<T> = {
          docKey,
          collection: params.collection,
          docId: item.docId,
          data: item.data,
          hash: nextHash,
          updatedAtMs: item.updatedAtMs,
          updatedByUid: item.updatedByUid,
          isDeleted: false,
          syncedAtIso: nowIso,
        };
        mirrorMap.set(item.docId, entry);
        mirrorPuts.set(docKey, entry);
        appliedUpserts++;
      }

      const applyDelete = (docId: string, deletedAtMs: number) => {
        const docKey = makeMirrorDocKey(params.collection, docId);
        const pending = pendingMap.get(docId);
        const existing = mirrorMap.get(docId);

        if (pending && pending.op === 'upsert' && pending.queuedAtMs > deletedAtMs) {
          // Local edit happened strictly AFTER remote deletion
          skippedDueToNewerLocal++;
          return;
        }

        if (pending) {
          mutDeletes.push(docKey);
          pendingMap.delete(docId);
        }

        if (!existing?.isDeleted || (existing.deletedAtMs || 0) < deletedAtMs) {
          const delEntry: CloudMirrorEntry<T> = {
            docKey,
            collection: params.collection,
            docId,
            data: (existing?.data ?? null) as T,
            hash: '__deleted__',
            updatedAtMs: Math.max(existing?.updatedAtMs || 0, deletedAtMs),
            updatedByUid: existing?.updatedByUid,
            isDeleted: true,
            deletedAtMs,
            syncedAtIso: nowIso,
          };
          mirrorMap.set(docId, delEntry);
          mirrorPuts.set(docKey, delEntry);
          appliedDeletions++;
        }
      };

      if (params.deletions && params.deletions.length > 0) {
        for (const del of params.deletions) {
          applyDelete(del.docId, del.deletedAtMs);
        }
      }

      if (mirrorPuts.size > 0) {
        await db.cloud_mirror_records.bulkPut(Array.from(mirrorPuts.values()));
      }
      if (mutDeletes.length > 0) {
        await db.pending_mutations.bulkDelete(mutDeletes);
      }

      const activeList: T[] = [];
      for (const entry of mirrorMap.values()) {
        if (!entry.isDeleted && entry.data !== null && entry.data !== undefined) {
          activeList.push(entry.data);
        }
      }
      allActiveRecords = activeList;

      if (params.nextCursor) {
        await db.sync_cursors.put({
          ...params.nextCursor,
          syncedCount: activeList.length,
        });
      }
    }
  );

  invalidateMirrorStatsCache();
  return {
    appliedUpserts,
    appliedDeletions,
    skippedDueToNewerLocal,
    allActiveRecords,
  };
}

/**
 * Clears mirror/cursors/pending mutations ONLY on authorized Admin database reset.
 */
export async function clearMirrorAndSyncMetadata(includeAppVault = false): Promise<void> {
  try {
    const db = await getVaultDB();
    const tables = includeAppVault
      ? [
          db.cloud_mirror_records,
          db.sync_cursors,
          db.pending_mutations,
          db.app_all_records,
          db.archive_documents,
          db.student_media,
          db.teacher_media,
        ]
      : [db.cloud_mirror_records, db.sync_cursors, db.pending_mutations];
    await db.transaction('rw', tables, async () => {
      await db.cloud_mirror_records.clear();
      await db.sync_cursors.clear();
      await db.pending_mutations.clear();
      if (includeAppVault) {
        await db.app_all_records.clear();
        await db.archive_documents.clear();
        await db.student_media.clear();
        await db.teacher_media.clear();
      }
    });
    invalidateMirrorStatsCache();
  } catch (err) {
    console.warn('Failed to clear sync metadata:', err);
  }
}
