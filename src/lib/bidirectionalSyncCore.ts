import {
  AttendanceRecord,
  CertificateRecord,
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
  Student,
  StudentTestRecord,
  SubjectItem,
  Teacher,
  TeacherAttendance,
  TextbookDistributionRecord,
  TextbookItem,
  WeeklyTimetable,
} from '../types';
import {
  enqueueMissingDocsTx,
  getMirrorCollectionEntries,
  getMirrorCollectionData,
  listPendingMutations,
  loadAllPermanentRecords,
  savePermanentArchive,
  savePermanentRecord,
} from './indexedDBStorage';
import { toFirestoreSafeId } from './cloudMedia';
import { persistModuleKey, STORAGE_KEYS, StorageService } from './storage';
import { sortOutwardRecords } from './utils';

export const SYNC_DOMAIN_COLLECTIONS = [
  'students',
  'teachers',
  'attendance',
  'teacher_attendance',
  'leaves',
  'subjects',
  'marks',
  'student_tests',
  'questions',
  'certificates',
  'outward',
  'archive',
  'timetables',
  'estimates',
  'sms_logs',
  'papers',
  'omr_records',
  'books',
  'office_letters',
  'textbooks',
] as const;

export type SyncDomainCollectionName = (typeof SYNC_DOMAIN_COLLECTIONS)[number];

export function normalizeSyncDateKey(raw: unknown): string {
  const s = String(raw ?? '').trim();
  const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  return s;
}

/**
 * Deduplicates Student Attendance records by canonical `(normalizedDate, studentId)` key
 * while preserving the most authoritative entry (later in array wins, keeping clean IDs).
 */
export function dedupeAttendanceRecords(records: AttendanceRecord[]): AttendanceRecord[] {
  if (!Array.isArray(records) || records.length <= 1) return Array.isArray(records) ? records : [];
  const byKey = new Map<string, AttendanceRecord>();
  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    const normDate = normalizeSyncDateKey(r.date);
    const sid = String(r.studentId || '').trim();
    if (!normDate || !sid) {
      if (r.id) byKey.set(`__id__${r.id}`, r);
      continue;
    }
    const key = `${normDate}__${sid}`;
    const prev = byKey.get(key);
    const cleanRec: AttendanceRecord = {
      id: r.id || `att-${normDate}-${sid}`,
      date: normDate,
      studentId: sid,
      studentClass: r.studentClass,
      section: r.section,
      status: r.status,
      ...(r.markedBy !== undefined ? { markedBy: r.markedBy } : {}),
    };
    // Prefer canonical ID (`att-YYYY-MM-DD-studentId`) on exact ties, otherwise newer entry overwrites
    if (!prev || cleanRec.id === `att-${normDate}-${sid}` || prev.id !== `att-${normDate}-${sid}` || prev.status !== cleanRec.status || prev.markedBy !== cleanRec.markedBy) {
      byKey.set(key, cleanRec);
    }
  }
  return Array.from(byKey.values());
}

/**
 * Deduplicates Teacher Attendance records by canonical `(normalizedDate, teacherId)` key.
 */
export function dedupeTeacherAttendanceRecords(records: TeacherAttendance[]): TeacherAttendance[] {
  if (!Array.isArray(records) || records.length <= 1) return Array.isArray(records) ? records : [];
  const byKey = new Map<string, TeacherAttendance>();
  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    const normDate = normalizeSyncDateKey(r.date);
    const tid = String(r.teacherId || '').trim();
    if (!normDate || !tid) {
      if (r.id) byKey.set(`__id__${r.id}`, r);
      continue;
    }
    const key = `${normDate}__${tid}`;
    const prev = byKey.get(key);
    const canonicalId = `t-att-${normDate}-${tid}`;
    const cleanRec: TeacherAttendance = {
      id: r.id || canonicalId,
      date: normDate,
      teacherId: tid,
      ...(r.timeIn !== undefined ? { timeIn: r.timeIn } : {}),
      ...(r.timeOut !== undefined ? { timeOut: r.timeOut } : {}),
      status: r.status,
      ...(r.remarks !== undefined ? { remarks: r.remarks } : {}),
    };
    if (
      !prev ||
      cleanRec.id === canonicalId ||
      prev.id !== canonicalId ||
      prev.status !== cleanRec.status ||
      prev.timeIn !== cleanRec.timeIn ||
      prev.timeOut !== cleanRec.timeOut ||
      prev.remarks !== cleanRec.remarks
    ) {
      byKey.set(key, cleanRec);
    }
  }
  return Array.from(byKey.values());
}

export interface MirrorHydrationCallbacks {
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
}

/**
 * Deterministic field-level + timestamp conflict resolver for update-vs-update conflicts:
 * - If remote wasn't modified since this offline edit's base (`remoteUpdatedAtMs <= baseUpdatedAtMs`), local wins completely.
 * - If another device updated this record while we were offline (`remoteUpdatedAtMs > baseUpdatedAtMs`):
 *   - Preserve all untouched fields from `remoteData` so another user's updates aren't overwritten!
 *   - Overlay ONLY the fields we actually changed offline (`changedFields`) when `localQueuedAtMs >= remoteUpdatedAtMs`
 *     (or keep `remoteData` if remote edit is strictly newer on overlapping fields).
 */
export function resolveConflictPayload<T extends Record<string, any>>(params: {
  localPayload: T;
  remoteData: Record<string, any>;
  changedFields?: string[];
  baseUpdatedAtMs: number;
  localQueuedAtMs: number;
  remoteUpdatedAtMs: number;
}): { merged: T; strategy: 'local_clean' | 'field_merge_local_newer' | 'remote_newer_preserved' } {
  const {
    localPayload,
    remoteData,
    changedFields,
    baseUpdatedAtMs,
    localQueuedAtMs,
    remoteUpdatedAtMs,
  } = params;

  if (!remoteData || typeof remoteData !== 'object' || remoteUpdatedAtMs <= baseUpdatedAtMs) {
    return { merged: localPayload, strategy: 'local_clean' };
  }

  // Another device modified the same record after our offline base snapshot
  if (Array.isArray(changedFields) && changedFields.length > 0 && localQueuedAtMs >= remoteUpdatedAtMs) {
    const merged: Record<string, any> = { ...remoteData };
    for (const key of changedFields) {
      if (key === 'createdAt' || key === 'updatedAt' || key === 'id') continue;
      if (localPayload[key] === undefined) {
        delete merged[key];
      } else {
        merged[key] = localPayload[key];
      }
    }
    if (localPayload.id !== undefined) merged.id = localPayload.id;
    return { merged: merged as T, strategy: 'field_merge_local_newer' };
  }

  if (localQueuedAtMs > remoteUpdatedAtMs) {
    return {
      merged: { ...remoteData, ...localPayload } as T,
      strategy: 'field_merge_local_newer',
    };
  }

  // Remote edit is newer: preserve remote values, only fill fields that were empty/missing on remote
  const preserved: Record<string, any> = { ...localPayload, ...remoteData };
  return { merged: preserved as T, strategy: 'remote_newer_preserved' };
}

/**
 * Deterministic delete-vs-edit resolution:
 * - Deletion wins if `deletedAtMs >= localEditedAtMs` (prevents offline device resurrecting deleted record).
 * - Edit wins only if `localEditedAtMs > deletedAtMs` (record recreated/modified after deletion).
 */
export function resolveDeleteVsEditConflict(params: {
  deletedAtMs: number;
  localEditedAtMs?: number;
}): 'delete_wins' | 'edit_wins' {
  if (!params.localEditedAtMs) return 'delete_wins';
  return params.localEditedAtMs > params.deletedAtMs ? 'edit_wins' : 'delete_wins';
}

export function persistSharedConfigLocally(
  configId: string,
  payload: Record<string, any>,
  dispatchEvents = true
): { holidaysChanged: boolean } {
  let holidaysChanged = false;
  if (configId === 'holidays') {
    if (payload.customHolidays && typeof payload.customHolidays === 'object') {
      persistModuleKey(STORAGE_KEYS.HOLIDAYS, payload.customHolidays);
      holidaysChanged = true;
    }
    if (Array.isArray(payload.deletedDefaultHolidays)) {
      persistModuleKey('sindh_school_deleted_default_holidays', payload.deletedDefaultHolidays);
      holidaysChanged = true;
    }
  } else if (configId === 'exam_slips') {
    if (payload.dateSheet !== undefined) persistModuleKey(STORAGE_KEYS.EXAM_SLIP_DATESHEET, payload.dateSheet);
    if (payload.session !== undefined) persistModuleKey(STORAGE_KEYS.EXAM_SLIP_SESSION, String(payload.session));
    if (payload.startDate !== undefined) persistModuleKey(STORAGE_KEYS.EXAM_SLIP_START_DATE, String(payload.startDate));
    if (payload.startTime !== undefined) persistModuleKey(STORAGE_KEYS.EXAM_SLIP_START_TIME, String(payload.startTime));
    if (payload.examCenter !== undefined) persistModuleKey(STORAGE_KEYS.EXAM_SLIP_CENTER, String(payload.examCenter));
    if (payload.term !== undefined) persistModuleKey(STORAGE_KEYS.EXAM_SLIP_TERM, String(payload.term));
    if (payload.class !== undefined) persistModuleKey(STORAGE_KEYS.EXAM_SLIP_CLASS, String(payload.class));
  } else if (configId === 'mcq_marksheet' && payload.state) {
    persistModuleKey(STORAGE_KEYS.MCQ_MARKSHEET, payload.state);
  } else if (configId === 'annual_result_students' && Array.isArray(payload.items)) {
    persistModuleKey(STORAGE_KEYS.ANNUAL_RESULT_STUDENTS, payload.items);
  } else if (configId === 'omr_config') {
    if (Array.isArray(payload.savedExams)) persistModuleKey(STORAGE_KEYS.OMR_SAVED_EXAMS, payload.savedExams);
    if (Array.isArray(payload.evaluationLogs)) persistModuleKey(STORAGE_KEYS.OMR_EVALUATION_LOGS, payload.evaluationLogs);
    if (payload.savedAnswerKey) persistModuleKey(STORAGE_KEYS.OMR_SAVED_ANSWER_KEY, payload.savedAnswerKey);
    if (Array.isArray(payload.subjectSections)) persistModuleKey(STORAGE_KEYS.OMR_SUBJECT_SECTIONS, payload.subjectSections);
  } else if (configId === 'google_links' && Array.isArray(payload.items)) {
    persistModuleKey(STORAGE_KEYS.GOOGLE_LINKS, payload.items);
  } else if (configId === 'qr_scan_history' && Array.isArray(payload.items)) {
    persistModuleKey(STORAGE_KEYS.QR_SCAN_HISTORY, payload.items);
  } else if (configId === 'grand_test_subjects' && Array.isArray(payload.items)) {
    persistModuleKey(STORAGE_KEYS.GRAND_TEST_SUBJECTS, payload.items);
  } else if (configId === 'deleted_question_ids' && Array.isArray(payload.items)) {
    persistModuleKey(STORAGE_KEYS.DELETED_QUESTION_IDS, payload.items);
  } else if (configId === 'outward_print_preferences' && payload.prefs) {
    persistModuleKey(STORAGE_KEYS.OUTWARD_PRINT_PREFERENCES, payload.prefs);
  } else if (configId === 'custom_sindh_logo' && typeof payload.url === 'string') {
    persistModuleKey(STORAGE_KEYS.SELD_LOGO_CUSTOM, payload.url || null);
    if (dispatchEvents && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('sindh-logo-updated'));
    }
  }

  if (holidaysChanged && dispatchEvents && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('gbels-holidays-updated'));
  }

  return { holidaysChanged };
}

/**
 * Applies a decoded collection list (from IndexedDB mirror or cloud download) into
 * StorageService (APP_STORAGE_STORE + media stores + localStorage) and React UI callbacks.
 */
export function applyCollectionToStorageAndUI(
  colName: string,
  rawItems: any[],
  callbacks?: MirrorHydrationCallbacks,
  options?: { allowEmpty?: boolean }
): void {
  const allowEmpty = Boolean(options?.allowEmpty);
  const items = Array.isArray(rawItems) ? rawItems : [];

  switch (colName) {
    case 'students': {
      if (items.length === 0 && !allowEmpty) return;
      const sorted = [...items].sort((a, b) => (a.rollNo || 0) - (b.rollNo || 0));
      StorageService.saveStudents(sorted);
      callbacks?.onStudents?.(sorted);
      break;
    }
    case 'teachers': {
      if (items.length === 0 && !allowEmpty) return;
      StorageService.saveTeachers(items);
      callbacks?.onTeachers?.(items);
      break;
    }
    case 'attendance': {
      if (items.length === 0 && !allowEmpty) return;
      const clean = dedupeAttendanceRecords(items as AttendanceRecord[]);
      StorageService.saveAttendance(clean);
      callbacks?.onAttendance?.(clean);
      break;
    }
    case 'teacher_attendance': {
      if (items.length === 0 && !allowEmpty) return;
      const clean = dedupeTeacherAttendanceRecords(items as TeacherAttendance[]);
      StorageService.saveTeacherAttendance(clean);
      callbacks?.onTeacherAttendance?.(clean);
      break;
    }
    case 'leaves': {
      StorageService.saveLeaves(items);
      callbacks?.onLeaves?.(items);
      break;
    }
    case 'subjects': {
      if (items.length === 0 && !allowEmpty) return;
      StorageService.saveSubjects(items);
      callbacks?.onSubjects?.(items);
      break;
    }
    case 'marks': {
      StorageService.saveMarksRecords(items);
      callbacks?.onMarks?.(items);
      break;
    }
    case 'student_tests': {
      StorageService.saveStudentTestRecords(items);
      callbacks?.onStudentTests?.(items);
      break;
    }
    case 'questions': {
      if (items.length === 0 && !allowEmpty) return;
      StorageService.saveQuestions(items);
      callbacks?.onQuestions?.(items);
      break;
    }
    case 'certificates': {
      StorageService.saveCertificates(items);
      callbacks?.onCertificates?.(items);
      break;
    }
    case 'outward': {
      const sorted = sortOutwardRecords(items);
      StorageService.saveOutwardRecords(sorted);
      callbacks?.onOutward?.(sorted);
      break;
    }
    case 'archive': {
      const sorted = [...items].sort(
        (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
      );
      StorageService.saveArchive(sorted);
      savePermanentArchive(sorted).catch(() => {});
      callbacks?.onArchive?.(sorted);
      break;
    }
    case 'timetables': {
      StorageService.saveTimetables(items);
      callbacks?.onTimetables?.(items);
      break;
    }
    case 'estimates': {
      if (items.length === 0 && !allowEmpty) return;
      StorageService.saveEstimates(items);
      callbacks?.onEstimates?.(items);
      break;
    }
    case 'sms_logs': {
      const sorted = [...items].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      StorageService.saveSmsLogs(sorted);
      callbacks?.onSmsLogs?.(sorted);
      break;
    }
    case 'papers': {
      StorageService.savePapers(items);
      callbacks?.onPapers?.(items);
      break;
    }
    case 'omr_records': {
      StorageService.saveOMR(items);
      callbacks?.onOMR?.(items);
      break;
    }
    case 'books': {
      if (items.length === 0 && !allowEmpty) return;
      StorageService.saveSavedBooks(items);
      callbacks?.onSavedBooks?.(items);
      break;
    }
    case 'office_letters': {
      persistModuleKey(STORAGE_KEYS.OFFICE_LETTERS, items);
      savePermanentRecord(STORAGE_KEYS.OFFICE_LETTERS, items).catch(() => {});
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('gbels-cloud-config-updated'));
      }
      break;
    }
    case 'textbooks': {
      const tbItems: TextbookItem[] = [];
      const tbDists: TextbookDistributionRecord[] = [];
      for (const entry of items) {
        if (!entry || typeof entry !== 'object') continue;
        if (entry.__kind === 'textbook_item' && entry.payload) {
          tbItems.push(entry.payload);
        } else if (entry.__kind === 'textbook_dist' && entry.payload) {
          tbDists.push(entry.payload);
        } else if ('bookName' in entry && 'totalStock' in entry) {
          tbItems.push(entry as TextbookItem);
        } else if ('itemsReceived' in entry && 'distributionDate' in entry) {
          tbDists.push(entry as TextbookDistributionRecord);
        }
      }
      if (tbItems.length > 0 || allowEmpty) {
        persistModuleKey(STORAGE_KEYS.TEXTBOOK_ITEMS, tbItems);
        callbacks?.onTextbookItems?.(tbItems);
      }
      if (tbDists.length > 0 || items.length > 0 || allowEmpty) {
        persistModuleKey(STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS, tbDists);
        callbacks?.onTextbookDistributions?.(tbDists);
      }
      break;
    }
    default:
      break;
  }
}

/**
 * Loads ALL collections from the permanent IndexedDB Cloud Mirror (`cloud_mirror_records`)
 * and propagates them to StorageService + callbacks + UI events (100% offline capable).
 */
export async function hydrateFromIndexedDBMirrorAsync(
  callbacks?: MirrorHydrationCallbacks
): Promise<{ loadedCollections: number; totalRecords: number }> {
  let loadedCollections = 0;
  let totalRecords = 0;

  await Promise.all(
    SYNC_DOMAIN_COLLECTIONS.map(async (colName) => {
      const records = await getMirrorCollectionData<any>(colName);
      if (records.length > 0) {
        loadedCollections++;
        totalRecords += records.length;
        applyCollectionToStorageAndUI(colName, records, callbacks, { allowEmpty: false });
      }
    })
  );

  // Also hydrate shared_configs & settings from IndexedDB mirror if available
  const [mirrorSettings, mirrorConfigs] = await Promise.all([
    getMirrorCollectionData<{ id: string; data: any }>('settings'),
    getMirrorCollectionData<{ id: string; data: any }>('shared_configs'),
  ]);

  for (const s of mirrorSettings) {
    if (s?.id === 'institutional_settings' && s.data) {
      StorageService.saveSettings(s.data);
      callbacks?.onSettings?.(s.data);
      totalRecords++;
    } else if (s?.id === 'sms_settings' && s.data) {
      StorageService.saveSmsSettings(s.data);
      callbacks?.onSmsSettings?.(s.data);
      totalRecords++;
    }
  }

  for (const cfg of mirrorConfigs) {
    if (cfg?.id && cfg.data) {
      persistSharedConfigLocally(cfg.id, cfg.data, true);
      totalRecords++;
    }
  }

  if (mirrorConfigs.length > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('gbels-cloud-config-updated'));
  }

  return { loadedCollections, totalRecords };
}

const COLLECTION_STORAGE_KEY_MAP: Partial<Record<SyncDomainCollectionName, string>> = {
  students: STORAGE_KEYS.STUDENTS,
  teachers: STORAGE_KEYS.TEACHERS,
  attendance: STORAGE_KEYS.ATTENDANCE,
  teacher_attendance: STORAGE_KEYS.TEACHER_ATTENDANCE,
  leaves: STORAGE_KEYS.LEAVES,
  subjects: STORAGE_KEYS.SUBJECTS,
  marks: STORAGE_KEYS.MARKS,
  student_tests: STORAGE_KEYS.STUDENT_TEST_RECORDS,
  questions: STORAGE_KEYS.QUESTIONS,
  certificates: STORAGE_KEYS.CERTIFICATES,
  outward: STORAGE_KEYS.OUTWARD,
  archive: STORAGE_KEYS.ARCHIVE,
  timetables: STORAGE_KEYS.TIMETABLES,
  estimates: STORAGE_KEYS.ESTIMATES,
  sms_logs: STORAGE_KEYS.SMS_LOGS,
  papers: STORAGE_KEYS.PAPERS,
  omr_records: STORAGE_KEYS.OMR,
  books: STORAGE_KEYS.BOOKS,
  office_letters: STORAGE_KEYS.OFFICE_LETTERS,
};

/**
 * Reconciles `app_all_records` (local Dexie edits + backup imports), `cloud_mirror_records`
 * (downloaded cloud mirror + deletions), and `pending_mutations` (unsynced offline edits)
 * on startup/refresh WITHOUT EVER discarding valid offline or imported records.
 */
export async function reconcileVaultAndMirrorStartupAsync(
  callbacks?: MirrorHydrationCallbacks
): Promise<{ loadedCollections: number; totalRecords: number }> {
  const [appRecords, pendingAll] = await Promise.all([
    loadAllPermanentRecords().catch(() => ({} as Record<string, any>)),
    listPendingMutations().catch(() => []),
  ]);

  const pendingByCol = new Map<string, Map<string, any>>();
  for (const mut of pendingAll) {
    let colMap = pendingByCol.get(mut.collection);
    if (!colMap) {
      colMap = new Map();
      pendingByCol.set(mut.collection, colMap);
    }
    colMap.set(mut.docId, mut);
  }

  let loadedCollections = 0;
  let totalRecords = 0;

  await Promise.all(
    SYNC_DOMAIN_COLLECTIONS.map(async (colName) => {
      const prefix = colName.slice(0, 4) || 'rec';
      const mirrorEntries = await getMirrorCollectionEntries<any>(colName, true);
      const pendingMap = pendingByCol.get(colName);

      if (colName === 'textbooks') {
        const localTbItems = Array.isArray(appRecords[STORAGE_KEYS.TEXTBOOK_ITEMS])
          ? appRecords[STORAGE_KEYS.TEXTBOOK_ITEMS]
          : [];
        const localTbDists = Array.isArray(appRecords[STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS])
          ? appRecords[STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS]
          : [];

        const mirrorTbItems: TextbookItem[] = [];
        const mirrorTbDists: TextbookDistributionRecord[] = [];
        const deletedIds = new Set<string>();

        for (const row of mirrorEntries) {
          if (row.isDeleted) {
            deletedIds.add(row.docId);
            continue;
          }
          const d = row.data;
          if (!d) continue;
          if (d.__kind === 'textbook_item' && d.payload) mirrorTbItems.push(d.payload);
          else if (d.__kind === 'textbook_dist' && d.payload) mirrorTbDists.push(d.payload);
          else if ('bookName' in d && 'totalStock' in d) mirrorTbItems.push(d as TextbookItem);
          else if ('itemsReceived' in d && 'distributionDate' in d)
            mirrorTbDists.push(d as TextbookDistributionRecord);
        }

        const itemMap = new Map<string, TextbookItem>();
        for (const it of localTbItems) {
          const safe = `item__${toFirestoreSafeId(it.id, 'tbi', it)}`;
          if (!deletedIds.has(safe) || pendingMap?.get(safe)?.op === 'upsert') {
            itemMap.set(safe, it);
          }
        }
        for (const it of mirrorTbItems) {
          const safe = `item__${toFirestoreSafeId(it.id, 'tbi', it)}`;
          itemMap.set(safe, it);
        }

        const distMap = new Map<string, TextbookDistributionRecord>();
        for (const d of localTbDists) {
          const safe = `dist__${toFirestoreSafeId(d.id, 'tbd', d)}`;
          if (!deletedIds.has(safe) || pendingMap?.get(safe)?.op === 'upsert') {
            distMap.set(safe, d);
          }
        }
        for (const d of mirrorTbDists) {
          const safe = `dist__${toFirestoreSafeId(d.id, 'tbd', d)}`;
          distMap.set(safe, d);
        }

        const mergedItems = Array.from(itemMap.values());
        const mergedDists = Array.from(distMap.values());
        if (mergedItems.length > 0 || mergedDists.length > 0) {
          loadedCollections++;
          totalRecords += mergedItems.length + mergedDists.length;
          if (mergedItems.length > 0) {
            persistModuleKey(STORAGE_KEYS.TEXTBOOK_ITEMS, mergedItems);
            callbacks?.onTextbookItems?.(mergedItems);
          }
          if (mergedDists.length > 0) {
            persistModuleKey(STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS, mergedDists);
            callbacks?.onTextbookDistributions?.(mergedDists);
          }
        }
        return;
      }

      const storageKey = COLLECTION_STORAGE_KEY_MAP[colName];
      const localList: any[] =
        storageKey && Array.isArray(appRecords[storageKey]) ? appRecords[storageKey] : [];

      const deletedMirrorIds = new Set<string>();
      const activeMirrorMap = new Map<string, any>();

      for (const row of mirrorEntries) {
        if (row.isDeleted) {
          deletedMirrorIds.add(row.docId);
        } else if (row.data !== null && row.data !== undefined) {
          activeMirrorMap.set(row.docId, row.data);
        }
      }

      const mergedMap = new Map<string, any>();
      const unmirroredLocalItems: Array<{ docId: string; data: any }> = [];

      // 1. Add active cloud mirror records first
      for (const [docId, rec] of activeMirrorMap.entries()) {
        mergedMap.set(docId, rec);
      }

      // 2. Overlay local app_all_records when not deleted remotely (or when there is a pending local mutation!)
      for (const localItem of localList) {
        if (!localItem || typeof localItem !== 'object') continue;
        const safeId = toFirestoreSafeId(localItem.id, prefix, localItem);
        const pending = pendingMap?.get(safeId);
        if (deletedMirrorIds.has(safeId) && pending?.op !== 'upsert') {
          continue;
        }
        // Preserve pending or not-yet-mirrored local records
        if (pending?.op === 'upsert' && pending.payload) {
          mergedMap.set(safeId, pending.payload);
        } else if (!mergedMap.has(safeId)) {
          mergedMap.set(safeId, localItem);
          unmirroredLocalItems.push({ docId: safeId, data: localItem });
        }
      }

      if (unmirroredLocalItems.length > 0) {
        await enqueueMissingDocsTx(colName, unmirroredLocalItems).catch(() => {});
      }

      // 3. Apply any remaining pending upserts (even if absent from local array cache)
      if (pendingMap) {
        for (const [docId, mut] of pendingMap.entries()) {
          if (mut.op === 'upsert' && mut.payload !== undefined) {
            mergedMap.set(docId, mut.payload);
          } else if (mut.op === 'delete') {
            mergedMap.delete(docId);
          }
        }
      }

      let finalItems = Array.from(mergedMap.values());
      if (colName === 'attendance') {
        finalItems = dedupeAttendanceRecords(finalItems as AttendanceRecord[]);
      } else if (colName === 'teacher_attendance') {
        finalItems = dedupeTeacherAttendanceRecords(finalItems as TeacherAttendance[]);
      }
      if (finalItems.length > 0 || (mirrorEntries.length > 0 && pendingMap && pendingMap.size > 0)) {
        loadedCollections++;
        totalRecords += finalItems.length;
        applyCollectionToStorageAndUI(colName, finalItems, callbacks, {
          allowEmpty: finalItems.length === 0 && mirrorEntries.some((m) => m.isDeleted),
        });
      }
    })
  );

  // Hydrate settings & shared_configs non-destructively (pending takes precedence)
  const [mirrorSettings, mirrorConfigs] = await Promise.all([
    getMirrorCollectionData<{ id: string; data: any }>('settings'),
    getMirrorCollectionData<{ id: string; data: any }>('shared_configs'),
  ]);

  const settingsPending = pendingByCol.get('settings');
  for (const s of mirrorSettings) {
    const pMut = s?.id ? settingsPending?.get(s.id) : undefined;
    const finalSettingObj = pMut?.op === 'upsert' && pMut.payload?.data ? pMut.payload.data : s?.data;
    if (s?.id === 'institutional_settings' && finalSettingObj) {
      StorageService.saveSettings(finalSettingObj);
      callbacks?.onSettings?.(finalSettingObj);
      totalRecords++;
    } else if (s?.id === 'sms_settings' && finalSettingObj) {
      StorageService.saveSmsSettings(finalSettingObj);
      callbacks?.onSmsSettings?.(finalSettingObj);
      totalRecords++;
    }
  }

  const sharedPending = pendingByCol.get('shared_configs');
  for (const cfg of mirrorConfigs) {
    if (!cfg?.id) continue;
    const pMut = sharedPending?.get(cfg.id);
    const cfgData = pMut?.op === 'upsert' && pMut.payload?.data ? pMut.payload.data : cfg.data;
    if (cfgData) {
      persistSharedConfigLocally(cfg.id, cfgData, true);
      totalRecords++;
    }
  }

  if (mirrorConfigs.length > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('gbels-cloud-config-updated'));
  }

  return { loadedCollections, totalRecords };
}
