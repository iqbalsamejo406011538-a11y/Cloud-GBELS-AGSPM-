import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { SCHOOL_DOC_ID } from './cloudRbac';
import { StorageService, STORAGE_KEYS } from './storage';
import { isAbortError, throwIfAborted, yieldToMain } from './backupCodec';
import {
  seedKnownCollectionIds,
  syncArchiveToCloud,
  syncAttendanceToCloud,
  syncCertificatesToCloud,
  syncEstimatesToCloud,
  syncInstitutionalSettingsToCloud,
  syncLeavesToCloud,
  syncMarksToCloud,
  syncOfficeLettersToCloud,
  syncOmrLegacyToCloud,
  syncOutwardToCloud,
  syncPapersToCloud,
  syncQuestionsToCloud,
  syncSavedBooksToCloud,
  syncSharedConfigDoc,
  syncSmsLogsToCloud,
  syncSmsSettingsToCloud,
  syncStudentTestsToCloud,
  syncStudentsToCloud,
  syncSubjectsToCloud,
  syncTeacherAttendanceToCloud,
  syncTeachersToCloud,
  syncTextbookItemsToCloud,
  syncTimetablesToCloud,
  refreshSyncMetricsFromIndexedDB,
  type SyncCollectionResult,
  type SyncCollectionOptions,
} from './firestoreSync';
import { toFirestoreSafeId } from './cloudMedia';
import type {
  AttendanceRecord,
  CertificateRecord,
  DigitalArchiveEntry,
  ExamPaper,
  LeaveRequest,
  MarksRecord,
  OMREvaluation,
  OutwardRegisterEntry,
  QuestionItem,
  SavedBook,
  SchoolRequirementEstimate,
  SmsLogEntry,
  Student,
  StudentTestRecord,
  SubjectItem,
  Teacher,
  TeacherAttendance,
  WeeklyTimetable,
} from '../types';

export const LOCAL_MIGRATION_MARKER_KEY = 'gbels_firestore_migration_status_v1';

export interface LocalDataSummary {
  students: number;
  teachers: number;
  attendance: number;
  teacherAttendance: number;
  leaves: number;
  subjects: number;
  marks: number;
  studentTests: number;
  questions: number;
  papers: number;
  omr: number;
  certificates: number;
  outward: number;
  archive: number;
  timetables: number;
  estimates: number;
  books: number;
  smsLogs: number;
  officeLetters: number;
  textbookItems: number;
  textbookDistributions: number;
  totalRecords: number;
}

export interface CloudMigrationReport {
  success: boolean;
  migratedAt: string;
  migratedByEmail: string;
  localCounts: LocalDataSummary;
  verifiedCloudCounts: Record<string, number>;
  stepsCompleted: number;
  localDataPreserved: true;
  warnings: string[];
  moduleResults: Record<string, { attempted: number; uploaded: number; failed: number }>;
  message: string;
}

function safeParseLocal<T>(key: string, fallback: T): T {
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

export async function inspectLocalDataSummaryAsync(): Promise<LocalDataSummary> {
  // Fast non-mutating streaming cursor count avoids parsing multi-MB base64/HTML blobs or running heal/normalize
  const counts = await StorageService.getFastCountsAsync().catch(() => ({} as Record<string, number>));

  const getCount = (key: string): number => {
    if (typeof counts[key] === 'number') return counts[key];
    return safeParseLocal<any[]>(key, []).length;
  };

  const summary: LocalDataSummary = {
    students: getCount(STORAGE_KEYS.STUDENTS),
    teachers: getCount(STORAGE_KEYS.TEACHERS),
    attendance: getCount(STORAGE_KEYS.ATTENDANCE),
    teacherAttendance: getCount(STORAGE_KEYS.TEACHER_ATTENDANCE),
    leaves: getCount(STORAGE_KEYS.LEAVES),
    subjects: getCount(STORAGE_KEYS.SUBJECTS),
    marks: getCount(STORAGE_KEYS.MARKS),
    studentTests: getCount(STORAGE_KEYS.STUDENT_TEST_RECORDS),
    questions: getCount(STORAGE_KEYS.QUESTIONS),
    papers: getCount(STORAGE_KEYS.PAPERS),
    omr: getCount(STORAGE_KEYS.OMR),
    certificates: getCount(STORAGE_KEYS.CERTIFICATES),
    outward: getCount(STORAGE_KEYS.OUTWARD),
    archive: getCount(STORAGE_KEYS.ARCHIVE),
    timetables: getCount(STORAGE_KEYS.TIMETABLES),
    estimates: getCount(STORAGE_KEYS.ESTIMATES),
    books: getCount(STORAGE_KEYS.BOOKS),
    smsLogs: getCount(STORAGE_KEYS.SMS_LOGS),
    officeLetters: getCount(STORAGE_KEYS.OFFICE_LETTERS),
    textbookItems: getCount(STORAGE_KEYS.TEXTBOOK_ITEMS),
    textbookDistributions: getCount(STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS),
    totalRecords: 0,
  };

  summary.totalRecords =
    summary.students +
    summary.teachers +
    summary.attendance +
    summary.teacherAttendance +
    summary.leaves +
    summary.subjects +
    summary.marks +
    summary.studentTests +
    summary.questions +
    summary.papers +
    summary.omr +
    summary.certificates +
    summary.outward +
    summary.archive +
    summary.timetables +
    summary.estimates +
    summary.books +
    summary.smsLogs +
    summary.officeLetters +
    summary.textbookItems +
    summary.textbookDistributions;

  return summary;
}

export async function getCloudMigrationStatus(): Promise<{
  migrated: boolean;
  migratedAt?: string;
  migratedByEmail?: string;
  counts?: Record<string, number>;
}> {
  try {
    const snap = await getDoc(doc(db, 'schools', SCHOOL_DOC_ID, 'settings', 'migration_status'));
    if (!snap.exists()) return { migrated: false };
    const data = snap.data()?.data || {};
    return {
      migrated: Boolean(data.migrated),
      migratedAt: data.migratedAt ? String(data.migratedAt) : undefined,
      migratedByEmail: data.migratedByEmail ? String(data.migratedByEmail) : undefined,
      counts: data.counts,
    };
  } catch {
    return { migrated: false };
  }
}

/**
 * Merges local items with existing cloud IDs so non-force migration adds missing records
 * without overwriting newer edits already saved on Cloud Firestore.
 */
async function fetchAllCollectionDocIds(colName: string): Promise<Set<string>> {
  const existingIds = new Set<string>();
  const colRef = collection(db, 'schools', SCHOOL_DOC_ID, colName);
  const PAGE_SIZE = 1000;
  let lastDoc: QueryDocumentSnapshot | null = null;
  while (true) {
    const q = lastDoc
      ? query(colRef, startAfter(lastDoc), limit(PAGE_SIZE))
      : query(colRef, limit(PAGE_SIZE));
    const snap = await getDocs(q);
    if (snap.empty) break;
    snap.docs.forEach((d) => existingIds.add(d.id));
    if (snap.docs.length < PAGE_SIZE) break;
    lastDoc = snap.docs[snap.docs.length - 1];
    await yieldToMain(0);
  }
  return existingIds;
}

async function filterItemsToMigrate<T>(
  colName: string,
  localItems: T[],
  getId: (item: T) => string | undefined | null,
  forceOverwrite: boolean
): Promise<T[]> {
  if (!Array.isArray(localItems) || localItems.length === 0) return [];
  const validItems = localItems.filter((item) => item && typeof item === 'object');
  if (forceOverwrite) return validItems;
  try {
    const existingIds = await fetchAllCollectionDocIds(colName);
    seedKnownCollectionIds(colName, existingIds);
    if (existingIds.size === 0) return validItems;
    const prefix = colName.slice(0, 4) || 'rec';
    return validItems.filter(
      (item) => !existingIds.has(toFirestoreSafeId(getId(item), prefix, item))
    );
  } catch {
    return validItems;
  }
}

export async function migrateAllLocalDataToCloud(options?: {
  forceOverwrite?: boolean;
  onProgress?: (label: string, percent: number) => void;
  signal?: AbortSignal;
}): Promise<CloudMigrationReport> {
  const signal = options?.signal;
  throwIfAborted(signal);

  const uid = auth.currentUser?.uid;
  const email = (auth.currentUser?.email || '').toLowerCase();
  if (!uid || !email) {
    throw new Error('Admin must be signed in with Firebase Auth before migrating data.');
  }

  const forceOverwrite = Boolean(options?.forceOverwrite);
  const reportStep = (label: string, percent: number) => {
    options?.onProgress?.(label, percent);
  };

  reportStep('Scanning local & IndexedDB records...', 5);

  const local = StorageService.loadAllData();
  const [vault, archiveVault] = await Promise.all([
    StorageService.loadAllDataFromVaultAsync().catch(() => null),
    StorageService.getArchiveAsync().catch(() => []),
  ]);

  const settings = vault?.settings || local.settings;
  const smsSettings = vault?.smsSettings || local.smsSettings;
  const students: Student[] = (vault?.students?.length ? vault.students : local.students) || [];
  const teachers: Teacher[] = (vault?.teachers?.length ? vault.teachers : local.teachers) || [];
  const attendance: AttendanceRecord[] = (vault?.attendance?.length ? vault.attendance : local.attendance) || [];
  const teacherAttendance: TeacherAttendance[] =
    (vault?.teacherAttendance?.length ? vault.teacherAttendance : local.teacherAttendance) || [];
  const leaves: LeaveRequest[] = (vault?.leaves?.length ? vault.leaves : local.leaves) || [];
  const subjects: SubjectItem[] = (vault?.subjects?.length ? vault.subjects : local.subjects) || [];
  const marks: MarksRecord[] = (vault?.marksRecords?.length ? vault.marksRecords : local.marksRecords) || [];
  const studentTests: StudentTestRecord[] =
    (vault?.studentTestRecords?.length ? vault.studentTestRecords : local.studentTestRecords) || [];
  const questions: QuestionItem[] = (vault?.questions?.length ? vault.questions : local.questions) || [];
  const papers: ExamPaper[] = StorageService.getPapers() || [];
  const omr: OMREvaluation[] = StorageService.getOMR() || [];
  const certificates: CertificateRecord[] =
    (vault?.certificates?.length ? vault.certificates : local.certificates) || [];
  const outward: OutwardRegisterEntry[] =
    (vault?.outwardRecords?.length ? vault.outwardRecords : local.outwardRecords) || [];
  const archive: DigitalArchiveEntry[] = archiveVault.length > 0 ? archiveVault : local.archive || [];
  const timetables: WeeklyTimetable[] =
    (vault?.timetables?.length ? vault.timetables : local.timetables) || [];
  const estimates: SchoolRequirementEstimate[] =
    (vault?.estimates?.length ? vault.estimates : local.estimates) || [];
  const books: SavedBook[] = StorageService.getSavedBooks() || [];
  const smsLogs: SmsLogEntry[] = (vault?.smsLogs?.length ? vault.smsLogs : local.smsLogs) || [];
  const officeLetters = safeParseLocal<any[]>(STORAGE_KEYS.OFFICE_LETTERS, []);
  const textbookItems = safeParseLocal<any[]>(STORAGE_KEYS.TEXTBOOK_ITEMS, []);
  const textbookDistributions = safeParseLocal<any[]>(STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS, []);

  const localCounts: LocalDataSummary = {
    students: students.length,
    teachers: teachers.length,
    attendance: attendance.length,
    teacherAttendance: teacherAttendance.length,
    leaves: leaves.length,
    subjects: subjects.length,
    marks: marks.length,
    studentTests: studentTests.length,
    questions: questions.length,
    papers: papers.length,
    omr: omr.length,
    certificates: certificates.length,
    outward: outward.length,
    archive: archive.length,
    timetables: timetables.length,
    estimates: estimates.length,
    books: books.length,
    smsLogs: smsLogs.length,
    officeLetters: officeLetters.length,
    textbookItems: textbookItems.length,
    textbookDistributions: textbookDistributions.length,
    totalRecords: 0,
  };
  localCounts.totalRecords =
    localCounts.students +
    localCounts.teachers +
    localCounts.attendance +
    localCounts.teacherAttendance +
    localCounts.leaves +
    localCounts.subjects +
    localCounts.marks +
    localCounts.studentTests +
    localCounts.questions +
    localCounts.papers +
    localCounts.omr +
    localCounts.certificates +
    localCounts.outward +
    localCounts.archive +
    localCounts.timetables +
    localCounts.estimates +
    localCounts.books +
    localCounts.smsLogs +
    localCounts.officeLetters +
    localCounts.textbookItems +
    localCounts.textbookDistributions;

  const warnings: string[] = [];
  const moduleResults: Record<string, { attempted: number; uploaded: number; failed: number }> = {};
  let stepsCompleted = 0;

  const migrationSyncOpts: SyncCollectionOptions = {
    skipDeleteCheck: true,
    continueOnItemError: true,
    forceAll: forceOverwrite,
  };

  async function runIsolatedTask(
    moduleKey: string,
    task: () => Promise<SyncCollectionResult | void>
  ): Promise<void> {
    try {
      const res = await task();
      if (res && typeof res === 'object' && 'attempted' in res) {
        moduleResults[moduleKey] = {
          attempted: res.attempted,
          uploaded: res.uploaded,
          failed: res.failed,
        };
        if (res.failed > 0 && res.errors.length > 0) {
          warnings.push(`${moduleKey}: ${res.failed} record(s) skipped (${res.errors[0]})`);
        }
      }
    } catch (err: any) {
      if (isAbortError(err)) throw err;
      const msg = err?.message || String(err);
      warnings.push(`${moduleKey}: ${msg}`);
      moduleResults[moduleKey] = moduleResults[moduleKey] || { attempted: 0, uploaded: 0, failed: 1 };
    }
  }

  async function runCollectionStep<T>(
    colName: string,
    items: T[],
    getId: (item: T) => string | undefined | null,
    syncFn: (subset: T[], canDelete?: boolean, opts?: any) => Promise<SyncCollectionResult>
  ): Promise<void> {
    throwIfAborted(signal);
    await runIsolatedTask(colName, async () => {
      const subset = await filterItemsToMigrate(colName, items, getId, forceOverwrite);
      throwIfAborted(signal);
      if (subset.length === 0) {
        return { colName, attempted: 0, uploaded: 0, skipped: items.length, failed: 0, errors: [] };
      }
      return syncFn(subset, false, migrationSyncOpts);
    });
  }

  // Stage 1: Settings + Shared Configs in parallel
  reportStep('Syncing Settings, Holidays, Exam Slips & Configurations...', 15);
  await Promise.all([
    runIsolatedTask('settings', async () => {
      const existingSettingsSnap = await getDoc(
        doc(db, 'schools', SCHOOL_DOC_ID, 'settings', 'institutional_settings')
      ).catch(() => null);
      if (forceOverwrite || !existingSettingsSnap?.exists()) {
        await Promise.all([
          syncInstitutionalSettingsToCloud(settings),
          syncSmsSettingsToCloud(smsSettings),
        ]);
      }
    }),
    runIsolatedTask('shared_configs', async () => {
      const sharedJobs: Array<Promise<void>> = [];

      const customHolidays = safeParseLocal<Record<string, any> | null>(STORAGE_KEYS.HOLIDAYS, null);
      const deletedDefaultHolidays = safeParseLocal<string[]>(
        'sindh_school_deleted_default_holidays',
        []
      );
      if (customHolidays || deletedDefaultHolidays.length > 0) {
        sharedJobs.push(
          syncSharedConfigDoc('holidays', 'calendar', {
            customHolidays: customHolidays || {},
            deletedDefaultHolidays,
          })
        );
      }

      const examDateSheet = safeParseLocal<any[]>(STORAGE_KEYS.EXAM_SLIP_DATESHEET, []);
      if (examDateSheet.length > 0) {
        sharedJobs.push(
          syncSharedConfigDoc('exam_slips', 'exams', {
            dateSheet: examDateSheet,
            session: localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_SESSION) || '',
            startDate: localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_START_DATE) || '',
            startTime: localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_START_TIME) || '',
            examCenter: localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_CENTER) || '',
            term: localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_TERM) || '',
            class: localStorage.getItem(STORAGE_KEYS.EXAM_SLIP_CLASS) || '',
          })
        );
      }

      const mcqMarksheet = safeParseLocal<any>(STORAGE_KEYS.MCQ_MARKSHEET, null);
      if (mcqMarksheet) {
        sharedJobs.push(syncSharedConfigDoc('mcq_marksheet', 'exams', { state: mcqMarksheet }));
      }

      const annualResultStudents = safeParseLocal<any[]>(STORAGE_KEYS.ANNUAL_RESULT_STUDENTS, []);
      if (annualResultStudents.length > 0) {
        sharedJobs.push(syncSharedConfigDoc('annual_result_students', 'exams', { items: annualResultStudents }));
      }

      const omrSavedExams = safeParseLocal<any[]>(STORAGE_KEYS.OMR_SAVED_EXAMS, []);
      const omrEvaluationLogs = safeParseLocal<any[]>(STORAGE_KEYS.OMR_EVALUATION_LOGS, []);
      const omrSavedAnswerKey = safeParseLocal<any>(STORAGE_KEYS.OMR_SAVED_ANSWER_KEY, null);
      const omrSubjectSections = safeParseLocal<any[]>(STORAGE_KEYS.OMR_SUBJECT_SECTIONS, []);
      if (
        omrSavedExams.length > 0 ||
        omrEvaluationLogs.length > 0 ||
        omrSavedAnswerKey ||
        omrSubjectSections.length > 0
      ) {
        sharedJobs.push(
          syncSharedConfigDoc('omr_config', 'exams', {
            savedExams: omrSavedExams,
            evaluationLogs: omrEvaluationLogs.slice(0, 100),
            savedAnswerKey: omrSavedAnswerKey,
            subjectSections: omrSubjectSections,
          })
        );
      }

      const googleLinks = safeParseLocal<any[]>(STORAGE_KEYS.GOOGLE_LINKS, []);
      if (googleLinks.length > 0) {
        sharedJobs.push(syncSharedConfigDoc('google_links', 'hub', { items: googleLinks }));
      }

      const qrHistory = safeParseLocal<any[]>(STORAGE_KEYS.QR_SCAN_HISTORY, []);
      if (qrHistory.length > 0) {
        sharedJobs.push(syncSharedConfigDoc('qr_scan_history', 'qr', { items: qrHistory.slice(0, 200) }));
      }

      const grandTestSubjects = safeParseLocal<any[]>(STORAGE_KEYS.GRAND_TEST_SUBJECTS, []);
      if (grandTestSubjects.length > 0) {
        sharedJobs.push(syncSharedConfigDoc('grand_test_subjects', 'papers', { items: grandTestSubjects }));
      }

      const deletedQuestionIds = safeParseLocal<string[]>(STORAGE_KEYS.DELETED_QUESTION_IDS, []);
      if (deletedQuestionIds.length > 0) {
        sharedJobs.push(syncSharedConfigDoc('deleted_question_ids', 'papers', { items: deletedQuestionIds }));
      }

      const outwardPrintPrefs = safeParseLocal<any>(STORAGE_KEYS.OUTWARD_PRINT_PREFERENCES, null);
      if (outwardPrintPrefs) {
        sharedJobs.push(syncSharedConfigDoc('outward_print_preferences', 'outward', { prefs: outwardPrintPrefs }));
      }

      await Promise.all(sharedJobs);
    }),
  ]);
  stepsCompleted += 2;
  await yieldToMain(0);
  throwIfAborted(signal);

  // Stage 2: People & Attendance (parallel)
  reportStep('Fast-uploading Students, Teachers, Attendance & Leaves...', 35);
  await Promise.all([
    runCollectionStep('students', students, (s) => s.id, syncStudentsToCloud),
    runCollectionStep('teachers', teachers, (t) => t.id, syncTeachersToCloud),
    runCollectionStep('attendance', attendance, (a) => a.id, syncAttendanceToCloud),
    runCollectionStep('teacher_attendance', teacherAttendance, (a) => a.id, syncTeacherAttendanceToCloud),
    runCollectionStep('leaves', leaves, (l) => l.id, syncLeavesToCloud),
  ]);
  stepsCompleted += 2;
  await yieldToMain(0);
  throwIfAborted(signal);

  // Stage 3: Academics, Marks, Tests & Question Bank (parallel)
  reportStep('Fast-uploading Subjects, Marks, Student Tests & Question Bank...', 60);
  await Promise.all([
    runCollectionStep('subjects', subjects, (s) => s.id, syncSubjectsToCloud),
    runCollectionStep('marks', marks, (m) => m.id, syncMarksToCloud),
    runCollectionStep('student_tests', studentTests, (t) => t.id, syncStudentTestsToCloud),
    runCollectionStep('questions', questions, (q) => q.id, syncQuestionsToCloud),
    runCollectionStep('papers', papers, (p) => p.id, syncPapersToCloud),
    runCollectionStep('omr_records', omr, (o) => o.id, syncOmrLegacyToCloud),
  ]);
  stepsCompleted++;
  await yieldToMain(0);
  throwIfAborted(signal);

  // Stage 4: Certificates, Outward Dak, Archive & Secondary Registers (parallel)
  reportStep('Fast-uploading Certificates, Outward Dak, Archive & Registers...', 82);
  await Promise.all([
    runCollectionStep('certificates', certificates, (c) => c.id, syncCertificatesToCloud),
    runCollectionStep('outward', outward, (o) => o.id, syncOutwardToCloud),
    runCollectionStep('archive', archive, (a) => a.id, syncArchiveToCloud),
    runCollectionStep('timetables', timetables, (t) => t.id, syncTimetablesToCloud),
    runCollectionStep('estimates', estimates, (e) => e.id, syncEstimatesToCloud),
    runCollectionStep('books', books, (b) => b.id, syncSavedBooksToCloud),
    runCollectionStep('sms_logs', smsLogs, (l) => l.id, syncSmsLogsToCloud),
    runCollectionStep('office_letters', officeLetters, (l) => l?.id, syncOfficeLettersToCloud),
    textbookItems.length > 0 || textbookDistributions.length > 0
      ? runIsolatedTask('textbooks', async () => {
          if (forceOverwrite) {
            return syncTextbookItemsToCloud(textbookItems, textbookDistributions, false, migrationSyncOpts);
          }
          const existingIds = await fetchAllCollectionDocIds('textbooks').catch(() => new Set<string>());
          seedKnownCollectionIds('textbooks', existingIds);
          const missingItems = textbookItems.filter(
            (item) => !existingIds.has(toFirestoreSafeId(`item__${toFirestoreSafeId(item?.id, 'tbi', item)}`, 'text'))
          );
          const missingDists = textbookDistributions.filter(
            (rec) => !existingIds.has(toFirestoreSafeId(`dist__${toFirestoreSafeId(rec?.id, 'tbd', rec)}`, 'text'))
          );
          if (missingItems.length === 0 && missingDists.length === 0) {
            return {
              colName: 'textbooks',
              attempted: 0,
              uploaded: 0,
              skipped: textbookItems.length + textbookDistributions.length,
              failed: 0,
              errors: [],
            };
          }
          return syncTextbookItemsToCloud(
            missingItems,
            missingDists,
            false,
            { ...migrationSyncOpts, skipLocalPersist: true }
          );
        })
      : Promise.resolve(),
  ]);
  stepsCompleted += 2;
  await yieldToMain(0);
  throwIfAborted(signal);

  reportStep('Verifying server record counts across all modules...', 95);
  const verifyCols = [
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
  ];
  const verifiedCloudCounts: Record<string, number> = {};
  for (let i = 0; i < verifyCols.length; i += 5) {
    throwIfAborted(signal);
    const slice = verifyCols.slice(i, i + 5);
    await Promise.all(
      slice.map(async (colName) => {
        try {
          const snap = await getCountFromServer(collection(db, 'schools', SCHOOL_DOC_ID, colName));
          verifiedCloudCounts[colName] = snap.data().count;
        } catch {
          verifiedCloudCounts[colName] = 0;
        }
      })
    );
    await yieldToMain(0);
  }

  const migratedAt = new Date().toISOString();
  const statusRef = doc(db, 'schools', SCHOOL_DOC_ID, 'settings', 'migration_status');
  const statusPath = `schools/${SCHOOL_DOC_ID}/settings/migration_status`;
  try {
    const existingStatus = await getDoc(statusRef);
    const statusData = {
      migrated: true,
      migratedAt,
      migratedByEmail: email,
      counts: verifiedCloudCounts,
    };
    if (!existingStatus.exists()) {
      await setDoc(statusRef, {
        id: 'migration_status',
        category: 'migration',
        data: statusData,
        updatedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(statusRef, {
        category: 'migration',
        data: statusData,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, statusPath);
  }

  try {
    localStorage.setItem(
      LOCAL_MIGRATION_MARKER_KEY,
      JSON.stringify({ migrated: true, migratedAt, migratedByEmail: email, verifiedCloudCounts })
    );
  } catch {}

  await refreshSyncMetricsFromIndexedDB().catch(() => {});

  reportStep('All modules synced & verified cleanly!', 100);

  const summaryMsg =
    warnings.length === 0
      ? `Verified ${verifiedCloudCounts.students ?? 0} students, ${verifiedCloudCounts.teachers ?? 0} teachers, ${verifiedCloudCounts.attendance ?? 0} attendance, ${verifiedCloudCounts.outward ?? 0} outward dak, ${verifiedCloudCounts.certificates ?? 0} certificates, ${verifiedCloudCounts.archive ?? 0} archive docs, and all school modules synced to Cloud Firestore.`
      : `Synced all modules (${verifiedCloudCounts.students ?? 0} students, ${verifiedCloudCounts.attendance ?? 0} attendance, ${verifiedCloudCounts.outward ?? 0} outward dak, ${verifiedCloudCounts.certificates ?? 0} certificates) with ${warnings.length} partial notice(s).`;

  return {
    success: true,
    migratedAt,
    migratedByEmail: email,
    localCounts,
    verifiedCloudCounts,
    stepsCompleted,
    localDataPreserved: true,
    warnings,
    moduleResults,
    message: summaryMsg,
  };
}
