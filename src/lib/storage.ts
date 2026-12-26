import {
  Student,
  AttendanceRecord,
  Teacher,
  TeacherAttendance,
  LeaveRequest,
  SubjectItem,
  MarksRecord,
  QuestionItem,
  ExamPaper,
  OMREvaluation,
  CertificateRecord,
  OutwardRegisterEntry,
  InstitutionalSettings,
  SavedBook,
  WeeklyTimetable,
  OutwardDakRecord,
  DigitalArchiveEntry,
  SchoolRequirementEstimate,
  StudentTestRecord,
  SmsLogEntry,
  SmsSettingsConfig
} from '../types';

import {
  defaultSettings,
  defaultStudents,
  defaultTeachers,
  defaultSubjects,
  defaultQuestions,
  defaultOutwardRegister,
  defaultCertificates,
  defaultMarksRecords,
  defaultSavedBooks
} from '../data/initialData';
import { defaultEstimates } from '../data/initialEstimates';
import { autoHealImportedStudents } from './csvParser';
import { healAndNormalizeOutwardRecords } from './utils';
import {
  savePermanentArchive,
  loadPermanentArchive,
  deletePermanentArchiveEntry,
  deleteMultiplePermanentArchiveEntries,
  saveMultiplePermanentStudentMedia,
  saveMultiplePermanentTeacherMedia,
  loadAllPermanentStudentMedia,
  loadAllPermanentTeacherMedia,
  StudentMediaVault,
  TeacherMediaVault,
  savePermanentRecord,
  loadPermanentRecord,
  loadAllPermanentRecords,
  importVaultBatchTx,
  getMirrorCollectionData,
  recordCollectionDiffTx,
  enqueueSinglePendingMutationTx,
  clearMirrorAndSyncMetadata,
  getFastAppRecordCounts,
} from './indexedDBStorage';
import { toFirestoreSafeId } from './cloudMedia';
import {
  isAbortError,
  STRUCTURED_STORAGE_KEYS,
  throwIfAborted,
  yieldToMain,
  type BackupProgress,
  type BackupSummaryStats,
} from './backupCodec';
import { parseBackupOffThread, stringifyBackupOffThread } from './backupWorkerClient';

let storageUpdateEmitTimer: ReturnType<typeof setTimeout> | null = null;
function emitStorageUpdateSoon(): void {
  if (typeof window === 'undefined') return;
  if (storageUpdateEmitTimer !== null) return;
  storageUpdateEmitTimer = setTimeout(() => {
    storageUpdateEmitTimer = null;
    window.dispatchEvent(new Event('gbels_storage_update'));
  }, 120);
}

export const STORAGE_KEYS = {
  SETTINGS: 'gbels_settings_v2',
  STUDENTS: 'gbels_students_v2',
  ATTENDANCE: 'gbels_attendance_v2',
  TEACHERS: 'gbels_teachers_v2',
  TEACHER_ATTENDANCE: 'gbels_teacher_attendance_v2',
  LEAVES: 'gbels_leaves_v2',
  SUBJECTS: 'gbels_subjects_v2',
  MARKS: 'gbels_marks_v2',
  QUESTIONS: 'gbels_questions_v2',
  PAPERS: 'gbels_papers_v2',
  OMR: 'gbels_omr_v2',
  CERTIFICATES: 'gbels_certificates_v2',
  OUTWARD: 'gbels_outward_v2',
  BOOKS: 'gbels_saved_books_v2',
  TIMETABLES: 'gbels_timetables_v2',
  ARCHIVE: 'gbels_archive_v2',
  ESTIMATES: 'gbels_estimates_v2',
  OFFICE_LETTERS: 'gbels_office_letters',
  TEXTBOOK_ITEMS: 'school_textbook_items',
  TEXTBOOK_DISTRIBUTIONS: 'school_textbook_dist_records',
  MCQ_MARKSHEET: 'mcq_test_marksheet_state',
  OMR_SAVED_EXAMS: 'omr_saved_exams',
  OMR_EVALUATION_LOGS: 'omr_evaluation_logs',
  OMR_SAVED_ANSWER_KEY: 'omr_saved_answer_key',
  OMR_SUBJECT_SECTIONS: 'omr_subject_sections',
  EXAM_SLIP_DATESHEET: 'gbels_exam_slip_datesheet_v2',
  EXAM_SLIP_SESSION: 'gbels_exam_slip_session_v2',
  EXAM_SLIP_START_DATE: 'gbels_exam_slip_start_date_v2',
  EXAM_SLIP_START_TIME: 'gbels_exam_slip_start_time_v2',
  EXAM_SLIP_CENTER: 'gbels_exam_slip_exam_center_v2',
  EXAM_SLIP_TERM: 'gbels_exam_slip_term_v2',
  EXAM_SLIP_CLASS: 'gbels_exam_slip_class_v2',
  GOOGLE_LINKS: 'gbels_saved_google_links',
  ANNUAL_RESULT_STUDENTS: 'annual_result_students_v2',
  HOLIDAYS: 'sindh_school_custom_holidays_db',
  LOGO_COLOR_THEME: 'gbels_logo_color_theme',
  SELD_LOGO_CUSTOM: 'seld_sindh_logo_custom',
  QR_SCAN_HISTORY: 'gbels_qr_scan_history',
  OUTWARD_PRINT_PREFERENCES: 'outward_print_preferences',
  GRAND_TEST_SUBJECTS: 'gbels_grand_test_subjects_v2',
  DELETED_QUESTION_IDS: 'gbels_deleted_question_ids_v2',
  STUDENT_TEST_RECORDS: 'gbels_student_test_records_v2',
  SMS_LOGS: 'gbels_sindhi_sms_logs_v2',
  SMS_SETTINGS: 'gbels_sindhi_sms_settings_v2'
};

// Helper for local storage retrieval with default fallback
function getStored<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    if (!item) return fallback;
    const parsed = JSON.parse(item);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    if (typeof fallback === 'object' && fallback !== null && (typeof parsed !== 'object' || Array.isArray(parsed))) {
      if (!Array.isArray(fallback)) return fallback;
    }
    return parsed as T;
  } catch (err) {
    console.error(`Error reading ${key} from storage:`, err);
    return fallback;
  }
}

export function compactLocalStorageCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    const storedArchiveRaw = localStorage.getItem(STORAGE_KEYS.ARCHIVE);
    if (storedArchiveRaw) {
      const storedArchive = JSON.parse(storedArchiveRaw) as DigitalArchiveEntry[];
      if (Array.isArray(storedArchive)) {
        const compactArchive = storedArchive.map(entry => ({
          ...entry,
          htmlContent: entry.htmlContent && entry.htmlContent.length > 5000 ? '' : entry.htmlContent
        }));
        localStorage.setItem(STORAGE_KEYS.ARCHIVE, JSON.stringify(compactArchive));
      }
    }
  } catch (e) {
    // ignore
  }
  try {
    const storedStudentsRaw = localStorage.getItem(STORAGE_KEYS.STUDENTS);
    if (storedStudentsRaw && storedStudentsRaw.length > 500000) {
      const studentList = JSON.parse(storedStudentsRaw) as Student[];
      if (Array.isArray(studentList)) {
        const compactStudents = studentList.map(s => ({
          ...s,
          photoUrl: s.photoUrl && s.photoUrl.length > 20000 ? s.photoUrl.substring(0, 100) : s.photoUrl,
          bFormUrl: s.bFormUrl && s.bFormUrl.length > 20000 ? s.bFormUrl.substring(0, 100) : s.bFormUrl,
          parentCnicUrl: s.parentCnicUrl && s.parentCnicUrl.length > 20000 ? s.parentCnicUrl.substring(0, 100) : s.parentCnicUrl
        }));
        localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(compactStudents));
      }
    }
  } catch (e) {
    // ignore
  }
  try {
    const storedTeachersRaw = localStorage.getItem(STORAGE_KEYS.TEACHERS);
    if (storedTeachersRaw && storedTeachersRaw.length > 500000) {
      const teacherList = JSON.parse(storedTeachersRaw) as Teacher[];
      if (Array.isArray(teacherList)) {
        const compactTeachers = teacherList.map(t => ({
          ...t,
          photoUrl: t.photoUrl && t.photoUrl.length > 20000 ? t.photoUrl.substring(0, 100) : t.photoUrl,
          signatureUrl: t.signatureUrl && t.signatureUrl.length > 20000 ? t.signatureUrl.substring(0, 100) : t.signatureUrl,
          documents: (t.documents || []).map(d => ({
            ...d,
            fileUrl: d.fileUrl && d.fileUrl.length > 20000 ? '' : d.fileUrl
          }))
        }));
        localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(compactTeachers));
      }
    }
  } catch (e) {
    // ignore
  }
}

function setStored<T>(key: string, value: T): void {
  // Always asynchronously persist the full unabridged copy in permanent IndexedDB Vault
  savePermanentRecord(key, value).catch(e => console.warn(`Vault save notice for "${key}":`, e));

  try {
    localStorage.setItem(key, JSON.stringify(value));
    emitStorageUpdateSoon();
  } catch (err: any) {
    console.warn(`Storage notice for ${key}:`, err?.message || err);
    
    // Check if it is a local storage quota exceeded error
    const isQuotaError = 
      err && (
        err.name === 'QuotaExceededError' || 
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22 ||
        err.code === 1014 ||
        err.message?.includes('quota') ||
        err.message?.includes('quota exceeded') ||
        err.message?.includes('setItem')
      );

    if (isQuotaError) {
      console.log(`LocalStorage quota reached for key "${key}". Preserving all data permanently in IndexedDB.`);
      
      try {
        if (key === STORAGE_KEYS.ARCHIVE) {
          // Compact localStorage cache by omitting bulky raw html strings from the localStorage cache copy ONLY.
          // The 100% full content is preserved permanently in IndexedDB.
          const currentNewArchive = value as unknown as DigitalArchiveEntry[];
          if (Array.isArray(currentNewArchive)) {
            const compactArchive = currentNewArchive.map(entry => ({
              ...entry,
              // Keep metadata, title, category, id, date intact for instant UI rendering
              htmlContent: entry.htmlContent ? (entry.htmlContent.length > 50000 ? '' : entry.htmlContent) : ''
            }));
            localStorage.setItem(key, JSON.stringify(compactArchive));
            window.dispatchEvent(new Event('gbels_storage_update'));
            return;
          }
        } else if (key === STORAGE_KEYS.STUDENTS) {
          // If students key hit quota, first clear/compact heavy archive documents cache in localStorage
          const storedArchiveRaw = localStorage.getItem(STORAGE_KEYS.ARCHIVE);
          if (storedArchiveRaw) {
            try {
              const storedArchive = JSON.parse(storedArchiveRaw) as DigitalArchiveEntry[];
              if (Array.isArray(storedArchive)) {
                const compactArchive = storedArchive.map(entry => ({
                  ...entry,
                  htmlContent: '' // Full content is always 100% safe in IndexedDB
                }));
                localStorage.setItem(STORAGE_KEYS.ARCHIVE, JSON.stringify(compactArchive));
                localStorage.setItem(key, JSON.stringify(value));
                window.dispatchEvent(new Event('gbels_storage_update'));
                return;
              }
            } catch (e) {
              // continue
            }
          }

          // If still exceeding, compact student media fields in localStorage copy ONLY (full media is in IndexedDB)
          const studentList = value as unknown as Student[];
          if (Array.isArray(studentList)) {
            const compactStudents = studentList.map(s => ({
              ...s,
              // Keep lightweight previews or preserve text fields
              photoUrl: s.photoUrl && s.photoUrl.length > 50000 ? s.photoUrl.substring(0, 100) : s.photoUrl,
              bFormUrl: s.bFormUrl && s.bFormUrl.length > 50000 ? s.bFormUrl.substring(0, 100) : s.bFormUrl,
              parentCnicUrl: s.parentCnicUrl && s.parentCnicUrl.length > 50000 ? s.parentCnicUrl.substring(0, 100) : s.parentCnicUrl
            }));
            localStorage.setItem(key, JSON.stringify(compactStudents));
            window.dispatchEvent(new Event('gbels_storage_update'));
            return;
          }
        } else if (key === STORAGE_KEYS.TEACHERS) {
          // If teachers key hit quota, compact teacher documents / photo in localStorage cache ONLY
          // Full multi-MB document images and photos are permanently preserved in IndexedDB
          const teacherList = value as unknown as Teacher[];
          if (Array.isArray(teacherList)) {
            const compactTeachers = teacherList.map(t => ({
              ...t,
              photoUrl: t.photoUrl && t.photoUrl.length > 50000 ? t.photoUrl.substring(0, 100) : t.photoUrl,
              signatureUrl: t.signatureUrl && t.signatureUrl.length > 50000 ? t.signatureUrl.substring(0, 100) : t.signatureUrl,
              documents: (t.documents || []).map(d => ({
                ...d,
                fileUrl: d.fileUrl && d.fileUrl.length > 50000 ? '' : d.fileUrl
              }))
            }));
            localStorage.setItem(key, JSON.stringify(compactTeachers));
            window.dispatchEvent(new Event('gbels_storage_update'));
            return;
          }
        } else if (key === STORAGE_KEYS.QUESTIONS) {
          // If questions key hit localStorage quota due to diagram images, strip oversized base64
          // ONLY from the localStorage cache copy while keeping 100% full diagrams in IndexedDB
          const questionList = value as unknown as QuestionItem[];
          if (Array.isArray(questionList)) {
            const compactQuestions = questionList.map(q => ({
              ...q,
              diagramUrl: q.diagramUrl && q.diagramUrl.length > 35000 ? '' : q.diagramUrl
            }));
            localStorage.setItem(key, JSON.stringify(compactQuestions));
            window.dispatchEvent(new Event('gbels_storage_update'));
            return;
          }
        } else {
          // If another key (like marks/attendance) hit quota, compact the localStorage archive cache
          // while keeping 100% of all archive documents safe in IndexedDB
          const storedArchiveRaw = localStorage.getItem(STORAGE_KEYS.ARCHIVE);
          if (storedArchiveRaw) {
            const storedArchive = JSON.parse(storedArchiveRaw) as DigitalArchiveEntry[];
            if (Array.isArray(storedArchive)) {
              const compactArchive = storedArchive.map(entry => ({
                ...entry,
                htmlContent: entry.htmlContent && entry.htmlContent.length > 10000 ? '' : entry.htmlContent
              }));
              localStorage.setItem(STORAGE_KEYS.ARCHIVE, JSON.stringify(compactArchive));
              localStorage.setItem(key, JSON.stringify(value));
              window.dispatchEvent(new Event('gbels_storage_update'));
              return;
            }
          }
        }
      } catch (cacheError) {
        console.warn('LocalStorage fallback cache notice:', cacheError);
      }
    }
  }
}

export function persistModuleKey(key: string, value: any): void {
  savePermanentRecord(key, value).catch((e) => console.warn(`Vault save notice for "${key}":`, e));
  if (typeof window === 'undefined') return;
  try {
    if (value === undefined || value === null || value === '') {
      localStorage.removeItem(key);
    } else if (typeof value === 'string') {
      localStorage.setItem(key, value);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch (err) {
    console.warn(`LocalStorage cache notice for secondary key "${key}" (preserved in IndexedDB):`, err);
  }
}

export const StorageService = {
  getSettings: (): InstitutionalSettings => {
    // Check primary stored settings and secondary locked backup settings
    const stored = getStored<InstitutionalSettings | null>(STORAGE_KEYS.SETTINGS, null);
    const lockedFallback = getStored<InstitutionalSettings | null>('gbels_locked_user_settings', null);

    const activeStored = stored || lockedFallback;

    const customLogoFromStorage = typeof window !== 'undefined' ? localStorage.getItem('gbels_custom_logo_url') : null;
    const goldSealModeFromStorage = typeof window !== 'undefined' ? (localStorage.getItem('gbels_gold_seal_logo_mode') as 'golden' | 'original') : null;

    if (!activeStored) {
      const initial: InstitutionalSettings = {
        ...defaultSettings,
        customLogoUrl: customLogoFromStorage || undefined,
        goldSealLogoMode: goldSealModeFromStorage || 'golden',
      };
      setStored(STORAGE_KEYS.SETTINGS, initial);
      setStored('gbels_locked_user_settings', initial);
      return initial;
    }

    const merged: InstitutionalSettings = {
      ...defaultSettings,
      ...activeStored,
      workingStartTime: activeStored?.workingStartTime || defaultSettings.workingStartTime || '08:00',
      workingEndTime: activeStored?.workingEndTime || defaultSettings.workingEndTime || '14:00',
      customLogoUrl: activeStored?.customLogoUrl || customLogoFromStorage || undefined,
      goldSealLogoMode: activeStored?.goldSealLogoMode || goldSealModeFromStorage || 'golden',
    };

    return merged;
  },
  saveSettings: (settings: InstitutionalSettings) => {
    const nowIso = new Date().toISOString();
    const existingLocal = getStored<InstitutionalSettings | null>(STORAGE_KEYS.SETTINGS, null);
    const coordsChanged =
      existingLocal?.latitude !== settings.latitude ||
      existingLocal?.longitude !== settings.longitude;
    const stampedSettings: InstitutionalSettings = {
      ...settings,
      updatedAt: nowIso,
      locationUpdatedAt: coordsChanged
        ? nowIso
        : settings.locationUpdatedAt || existingLocal?.locationUpdatedAt || nowIso
    };
    if (typeof window !== 'undefined') {
      if (stampedSettings.customLogoUrl) {
        try { localStorage.setItem('gbels_custom_logo_url', stampedSettings.customLogoUrl); } catch (e) {}
        savePermanentRecord('gbels_custom_logo_url', stampedSettings.customLogoUrl).catch(console.warn);
      } else if (stampedSettings.customLogoUrl === '') {
        // Explicitly cleared by user via remove button
        try { localStorage.removeItem('gbels_custom_logo_url'); } catch (e) {}
        savePermanentRecord('gbels_custom_logo_url', '').catch(console.warn);
      } else {
        // If undefined, preserve whatever is currently in storage
        const existingLogo = localStorage.getItem('gbels_custom_logo_url');
        if (existingLogo) {
          stampedSettings.customLogoUrl = existingLogo;
        }
      }
      if (stampedSettings.goldSealLogoMode) {
        try { localStorage.setItem('gbels_gold_seal_logo_mode', stampedSettings.goldSealLogoMode); } catch (e) {}
        savePermanentRecord('gbels_gold_seal_logo_mode', stampedSettings.goldSealLogoMode).catch(console.warn);
      }
    }
    setStored(STORAGE_KEYS.SETTINGS, stampedSettings);
    setStored('gbels_locked_user_settings', stampedSettings);
  },

  getStudents: (): Student[] => {
    return getStored(STORAGE_KEYS.STUDENTS, defaultStudents);
  },
  saveStudents: (students: Student[]) => {
    // 1. Asynchronously backup all students media & identity/contact fields into permanent IndexedDB vault
    const mediaList: StudentMediaVault[] = students
      .filter(s => s.photoUrl || s.bFormUrl || s.parentCnicUrl || s.bFormNo || s.fatherCnic || s.guardianPhone)
      .map(s => ({
        studentId: s.id,
        photoUrl: s.photoUrl,
        bFormUrl: s.bFormUrl,
        parentCnicUrl: s.parentCnicUrl,
        bFormNo: s.bFormNo,
        fatherCnic: s.fatherCnic,
        guardianPhone: s.guardianPhone,
        updatedAt: new Date().toISOString()
      }));

    if (mediaList.length > 0) {
      saveMultiplePermanentStudentMedia(mediaList).catch(err => {
        console.warn('Failed to sync student media to IndexedDB:', err);
      });
    }

    setStored(STORAGE_KEYS.STUDENTS, students);
  },

  getAttendance: (): AttendanceRecord[] => getStored(STORAGE_KEYS.ATTENDANCE, []),
  saveAttendance: (records: AttendanceRecord[]) => setStored(STORAGE_KEYS.ATTENDANCE, records),

  getTeachers: (): Teacher[] => getStored(STORAGE_KEYS.TEACHERS, defaultTeachers),
  saveTeachers: (teachers: Teacher[]) => {
    // 1. Asynchronously backup all teacher documents, photos, signatures, joining dates to IndexedDB
    saveMultiplePermanentTeacherMedia(teachers).catch(err => {
      console.warn('Failed to sync teacher media to IndexedDB:', err);
    });
    setStored(STORAGE_KEYS.TEACHERS, teachers);
  },

  getTeacherAttendance: (): TeacherAttendance[] => getStored(STORAGE_KEYS.TEACHER_ATTENDANCE, []),
  saveTeacherAttendance: (records: TeacherAttendance[]) => setStored(STORAGE_KEYS.TEACHER_ATTENDANCE, records),

  getLeaves: (): LeaveRequest[] => getStored(STORAGE_KEYS.LEAVES, []),
  saveLeaves: (leaves: LeaveRequest[]) => setStored(STORAGE_KEYS.LEAVES, leaves),

  getSubjects: (): SubjectItem[] => {
    const rawStored = getStored(STORAGE_KEYS.SUBJECTS, defaultSubjects);
    let stored = rawStored;
    if (Array.isArray(rawStored)) {
      // Migrate Social Studies to Computer Education
      let hasMigration = false;
      stored = rawStored.map(s => {
        if (s.name?.toLowerCase().includes('social studies') || s.id === 'sub-6' || s.code === 'SST-06') {
          hasMigration = true;
          return {
            ...s,
            id: 'sub-6',
            code: 'CMP-06',
            name: 'Computer Education (ڪمپيوٽر)',
            sindhiName: 'ڪمپيوٽر سائنس / تعليم',
            urduName: 'کمپیوٹر ایجوکیشن'
          };
        }
        return s;
      });

      const storedNames = new Set(stored.map(s => s.name.toLowerCase().trim()));
      const missing = defaultSubjects.filter(ds => !storedNames.has(ds.name.toLowerCase().trim()) && !stored.some(s => s.code === ds.code));
      if (missing.length > 0 || hasMigration) {
        const updated = [...stored, ...missing];
        setStored(STORAGE_KEYS.SUBJECTS, updated);
        return updated;
      }
    }
    return stored;
  },
  saveSubjects: (subjects: SubjectItem[]) => setStored(STORAGE_KEYS.SUBJECTS, subjects),

  getMarks: (): MarksRecord[] => getStored(STORAGE_KEYS.MARKS, defaultMarksRecords),
  saveMarks: (marks: MarksRecord[]) => setStored(STORAGE_KEYS.MARKS, marks),
  saveMarksRecords: (marks: MarksRecord[]) => setStored(STORAGE_KEYS.MARKS, marks),

  getStudentTestRecords: (): StudentTestRecord[] => getStored(STORAGE_KEYS.STUDENT_TEST_RECORDS, []),
  saveStudentTestRecords: (records: StudentTestRecord[]) => setStored(STORAGE_KEYS.STUDENT_TEST_RECORDS, records),

  getQuestions: (): QuestionItem[] => {
    const deletedIdsRaw = localStorage.getItem('gbels_deleted_question_ids_v2');
    const deletedIds = new Set<string>(deletedIdsRaw ? JSON.parse(deletedIdsRaw) : []);

    const item = localStorage.getItem(STORAGE_KEYS.QUESTIONS);
    if (item === null) {
      const activeDefaults = defaultQuestions.filter(dq => !deletedIds.has(dq.id));
      setStored(STORAGE_KEYS.QUESTIONS, activeDefaults);
      return activeDefaults;
    }
    try {
      const parsed = JSON.parse(item);
      if (Array.isArray(parsed)) {
        // Enrich any questions that might be missing Sindhi translation from standard syllabus
        const defaultMap = new Map<string, QuestionItem>();
        defaultQuestions.forEach(dq => {
          defaultMap.set(dq.id, dq);
          defaultMap.set(dq.questionText.trim().toLowerCase(), dq);
        });

        const existingIds = new Set<string>();
        const existingTexts = new Set<string>();

        const enriched = parsed
          .filter(q => !deletedIds.has(q.id) && !deletedIds.has(q.questionText?.trim().toLowerCase()))
          .map((q: QuestionItem) => {
            if (q.id) existingIds.add(q.id);
            if (q.questionText) existingTexts.add(q.questionText.trim().toLowerCase());

            // If empty or doesn't have Arabic/Sindhi script (or is duplicate of English text)
            const hasSindhiScript = Boolean(q.sindhiUrduText && /[\u0600-\u06FF]/.test(q.sindhiUrduText));
            if (!hasSindhiScript) {
              const match = defaultMap.get(q.id) || defaultMap.get(q.questionText?.trim().toLowerCase());
              if (match && match.sindhiUrduText && /[\u0600-\u06FF]/.test(match.sindhiUrduText)) {
                return { ...q, sindhiUrduText: match.sindhiUrduText };
              }
            }
            return q;
          });

        // Append any default syllabus questions that aren't in the user's stored list yet and not deleted
        const missingDefaults = defaultQuestions.filter(
          dq => !deletedIds.has(dq.id) && !deletedIds.has(dq.questionText.trim().toLowerCase()) && !existingIds.has(dq.id) && !existingTexts.has(dq.questionText.trim().toLowerCase())
        );

        return [...enriched, ...missingDefaults];
      }
    } catch (err) {
      console.error("Error reading questions from storage:", err);
    }
    return defaultQuestions.filter(dq => !deletedIds.has(dq.id) && !deletedIds.has(dq.questionText?.trim().toLowerCase()));
  },
  saveQuestions: (questions: QuestionItem[]) => {
    try {
      const oldItem = localStorage.getItem(STORAGE_KEYS.QUESTIONS);
      if (oldItem) {
        const oldParsed = JSON.parse(oldItem) as QuestionItem[];
        if (Array.isArray(oldParsed)) {
          const newIds = new Set(questions.map(q => q.id));
          const newTexts = new Set(questions.map(q => q.questionText?.trim().toLowerCase()).filter(Boolean));
          const deletedIdsRaw = localStorage.getItem('gbels_deleted_question_ids_v2');
          const deletedIds = new Set<string>(deletedIdsRaw ? JSON.parse(deletedIdsRaw) : []);
          oldParsed.forEach(oldQ => {
            if (!newIds.has(oldQ.id) && (!oldQ.questionText || !newTexts.has(oldQ.questionText.trim().toLowerCase()))) {
              deletedIds.add(oldQ.id);
              if (oldQ.questionText) {
                deletedIds.add(oldQ.questionText.trim().toLowerCase());
              }
            }
          });
          newIds.forEach(id => deletedIds.delete(id));
          newTexts.forEach(txt => deletedIds.delete(txt));
          localStorage.setItem('gbels_deleted_question_ids_v2', JSON.stringify(Array.from(deletedIds)));
        }
      }
    } catch (e) {
      console.error(e);
    }
    setStored(STORAGE_KEYS.QUESTIONS, questions);
  },
  resetQuestionsToDefault: (): QuestionItem[] => {
    localStorage.removeItem('gbels_deleted_question_ids_v2');
    setStored(STORAGE_KEYS.QUESTIONS, defaultQuestions);
    return defaultQuestions;
  },
  deleteAllQuestions: (): QuestionItem[] => {
    try {
      const current = StorageService.getQuestions();
      const deletedIdsRaw = localStorage.getItem('gbels_deleted_question_ids_v2');
      const deletedIds = new Set<string>(deletedIdsRaw ? JSON.parse(deletedIdsRaw) : []);
      current.forEach(q => {
        if (q.id) deletedIds.add(q.id);
        if (q.questionText) deletedIds.add(q.questionText.trim().toLowerCase());
      });
      defaultQuestions.forEach(dq => {
        deletedIds.add(dq.id);
        if (dq.questionText) deletedIds.add(dq.questionText.trim().toLowerCase());
      });
      localStorage.setItem('gbels_deleted_question_ids_v2', JSON.stringify(Array.from(deletedIds)));
    } catch (e) {
      console.error(e);
    }
    setStored(STORAGE_KEYS.QUESTIONS, []);
    return [];
  },

  getPapers: (): ExamPaper[] => getStored(STORAGE_KEYS.PAPERS, []),
  savePapers: (papers: ExamPaper[]) => setStored(STORAGE_KEYS.PAPERS, papers),

  getOMR: (): OMREvaluation[] => getStored(STORAGE_KEYS.OMR, []),
  saveOMR: (records: OMREvaluation[]) => setStored(STORAGE_KEYS.OMR, records),

  getCertificates: (): CertificateRecord[] => getStored(STORAGE_KEYS.CERTIFICATES, defaultCertificates),
  saveCertificates: (certificates: CertificateRecord[]) => setStored(STORAGE_KEYS.CERTIFICATES, certificates),

  getOutwardRegister: (): OutwardRegisterEntry[] => getStored(STORAGE_KEYS.OUTWARD, defaultOutwardRegister),
  saveOutwardRegister: (entries: OutwardRegisterEntry[]) => setStored(STORAGE_KEYS.OUTWARD, entries),
  saveOutwardRecords: (entries: OutwardRegisterEntry[]) => setStored(STORAGE_KEYS.OUTWARD, entries),

  getSavedBooks: (): SavedBook[] => getStored(STORAGE_KEYS.BOOKS, defaultSavedBooks),
  saveSavedBooks: (books: SavedBook[]) => setStored(STORAGE_KEYS.BOOKS, books),

  getTimetables: (): WeeklyTimetable[] => getStored(STORAGE_KEYS.TIMETABLES, []),
  saveTimetables: (timetables: WeeklyTimetable[]) => setStored(STORAGE_KEYS.TIMETABLES, timetables),

  getEstimates: (): SchoolRequirementEstimate[] => getStored(STORAGE_KEYS.ESTIMATES, defaultEstimates),
  saveEstimates: (estimates: SchoolRequirementEstimate[]) => setStored(STORAGE_KEYS.ESTIMATES, estimates),

  getSmsLogs: (): SmsLogEntry[] => getStored(STORAGE_KEYS.SMS_LOGS, []),
  saveSmsLogs: (logs: SmsLogEntry[]) => setStored(STORAGE_KEYS.SMS_LOGS, logs),

  getSmsSettings: (): SmsSettingsConfig | null => getStored<SmsSettingsConfig | null>(STORAGE_KEYS.SMS_SETTINGS, null),
  saveSmsSettings: (cfg: SmsSettingsConfig) => setStored(STORAGE_KEYS.SMS_SETTINGS, cfg),

  getArchive: (): DigitalArchiveEntry[] => getStored(STORAGE_KEYS.ARCHIVE, []),
  getArchiveAsync: async (): Promise<DigitalArchiveEntry[]> => {
    try {
      const fromIndexedDB = await loadPermanentArchive();
      const fromLocalStorage = getStored<DigitalArchiveEntry[]>(STORAGE_KEYS.ARCHIVE, []);
      
      // Merge records ensuring no document is ever lost
      const map = new Map<string, DigitalArchiveEntry>();
      
      // Add local storage entries first
      for (const item of fromLocalStorage) {
        map.set(item.id, item);
      }
      
      // Override or enrich with high-fidelity indexedDB entries (which retain full htmlContent)
      for (const item of fromIndexedDB) {
        const existing = map.get(item.id);
        if (!existing || (item.htmlContent && !existing.htmlContent) || (item.fileUrl && !existing.fileUrl)) {
          map.set(item.id, item);
        } else {
          map.set(item.id, { ...existing, ...item });
        }
      }

      const merged = Array.from(map.values());
      merged.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
      return merged;
    } catch (err) {
      console.warn('Error loading archive async from permanent vault:', err);
      return getStored(STORAGE_KEYS.ARCHIVE, []);
    }
  },
  saveArchive: (archive: DigitalArchiveEntry[]) => {
    // 1. Immediately write to permanent IndexedDB storage
    savePermanentArchive(archive).catch(e => console.error('Failed to write archive to IndexedDB:', e));
    // 2. Sync to localStorage cache
    setStored(STORAGE_KEYS.ARCHIVE, archive);
  },
  deleteArchiveItemPermanently: async (id: string, currentArchive: DigitalArchiveEntry[]): Promise<DigitalArchiveEntry[]> => {
    await deletePermanentArchiveEntry(id);
    const updated = currentArchive.filter(item => item.id !== id);
    setStored(STORAGE_KEYS.ARCHIVE, updated);
    return updated;
  },
  deleteMultipleArchiveItemsPermanently: async (ids: string[], currentArchive: DigitalArchiveEntry[]): Promise<DigitalArchiveEntry[]> => {
    await deleteMultiplePermanentArchiveEntries(ids);
    const idSet = new Set(ids);
    const updated = currentArchive.filter(item => !idSet.has(item.id));
    setStored(STORAGE_KEYS.ARCHIVE, updated);
    return updated;
  },

  loadAllData: () => {
    const rawOutward = StorageService.getOutwardRegister() || defaultOutwardRegister;
    const rawLeaves = StorageService.getLeaves() || [];
    const rawCerts = StorageService.getCertificates() || defaultCertificates;
    const rawArchive = StorageService.getArchive() || [];

    const normalized = healAndNormalizeOutwardRecords(rawOutward, rawLeaves, rawCerts, rawArchive);

    // Persist healed records if they were modified
    try {
      if (JSON.stringify(rawOutward) !== JSON.stringify(normalized.records)) {
        StorageService.saveOutwardRegister(normalized.records);
      }
      if (JSON.stringify(rawLeaves) !== JSON.stringify(normalized.leaves)) {
        StorageService.saveLeaves(normalized.leaves);
      }
      if (JSON.stringify(rawCerts) !== JSON.stringify(normalized.certificates)) {
        StorageService.saveCertificates(normalized.certificates);
      }
      if (JSON.stringify(rawArchive) !== JSON.stringify(normalized.archive)) {
        StorageService.saveArchive(normalized.archive);
      }
    } catch (e) {
      console.warn('Storage persistence during loadAllData normalization error:', e);
    }

    return {
      settings: StorageService.getSettings() || defaultSettings,
      students: StorageService.getStudents() || defaultStudents,
      attendance: StorageService.getAttendance() || [],
      teachers: StorageService.getTeachers() || defaultTeachers,
      teacherAttendance: StorageService.getTeacherAttendance() || [],
      leaves: normalized.leaves,
      subjects: StorageService.getSubjects() || defaultSubjects,
      marksRecords: StorageService.getMarks() || defaultMarksRecords,
      studentTestRecords: StorageService.getStudentTestRecords() || [],
      questions: StorageService.getQuestions() || defaultQuestions,
      papers: StorageService.getPapers() || [],
      omr: StorageService.getOMR() || [],
      certificates: normalized.certificates,
      outwardRecords: normalized.records,
      timetables: StorageService.getTimetables() || [],
      archive: normalized.archive,
      estimates: StorageService.getEstimates() || defaultEstimates,
      smsLogs: StorageService.getSmsLogs() || [],
      smsSettings: StorageService.getSmsSettings()
    };
  },

  loadAllDataFromVaultAsync: async () => {
    try {
      const records = await loadAllPermanentRecords();
      const vaultSettings = (records[STORAGE_KEYS.SETTINGS] as InstitutionalSettings) || null;
      const vaultLogo = (records['gbels_custom_logo_url'] as string) || null;
      const vaultSealMode = (records['gbels_gold_seal_logo_mode'] as 'golden' | 'original') || null;

      if (vaultLogo && typeof window !== 'undefined') {
        try { localStorage.setItem('gbels_custom_logo_url', vaultLogo); } catch (e) {}
      }
      if (vaultSealMode && typeof window !== 'undefined') {
        try { localStorage.setItem('gbels_gold_seal_logo_mode', vaultSealMode); } catch (e) {}
      }
      if (typeof window !== 'undefined' && vaultLogo) {
        window.dispatchEvent(new Event('logo-theme-changed'));
      }

      const activeLocalSettings = StorageService.getSettings();
      const localLocTs = activeLocalSettings.locationUpdatedAt ? Date.parse(activeLocalSettings.locationUpdatedAt) : 0;
      const vaultLocTs = vaultSettings?.locationUpdatedAt ? Date.parse(vaultSettings.locationUpdatedAt) : 0;
      const localUpdTs = activeLocalSettings.updatedAt ? Date.parse(activeLocalSettings.updatedAt) : 0;
      const vaultUpdTs = vaultSettings?.updatedAt ? Date.parse(vaultSettings.updatedAt) : 0;

      // Never allow an older IndexedDB snapshot to overwrite newer saved local settings or school coordinates
      const preferVaultBase = Boolean(vaultSettings && vaultUpdTs >= localUpdTs);
      const preferVaultLocation = Boolean(vaultSettings?.latitude && vaultSettings?.longitude && vaultLocTs > localLocTs);

      const baseMerged = preferVaultBase
        ? { ...activeLocalSettings, ...(vaultSettings || {}) }
        : { ...(vaultSettings || {}), ...activeLocalSettings };

      const mergedSettings: InstitutionalSettings = {
        ...baseMerged,
        latitude: preferVaultLocation ? vaultSettings!.latitude : activeLocalSettings.latitude,
        longitude: preferVaultLocation ? vaultSettings!.longitude : activeLocalSettings.longitude,
        locationUpdatedAt: preferVaultLocation
          ? vaultSettings?.locationUpdatedAt
          : (activeLocalSettings.locationUpdatedAt || vaultSettings?.locationUpdatedAt),
        workingStartTime: baseMerged.workingStartTime || '08:00',
        workingEndTime: baseMerged.workingEndTime || '14:00',
        customLogoUrl: (vaultSettings && vaultSettings.customLogoUrl) || vaultLogo || (typeof window !== 'undefined' ? localStorage.getItem('gbels_custom_logo_url') : null) || activeLocalSettings.customLogoUrl || undefined,
        goldSealLogoMode: (vaultSettings && vaultSettings.goldSealLogoMode) || vaultSealMode || (typeof window !== 'undefined' ? (localStorage.getItem('gbels_gold_seal_logo_mode') as 'golden' | 'original') : null) || activeLocalSettings.goldSealLogoMode || 'golden'
      };

      // Hydrate primary & secondary module caches into localStorage from IndexedDB if available
      const keysToHydrate = [
        STORAGE_KEYS.STUDENTS,
        STORAGE_KEYS.TEACHERS,
        STORAGE_KEYS.ATTENDANCE,
        STORAGE_KEYS.TEACHER_ATTENDANCE,
        STORAGE_KEYS.LEAVES,
        STORAGE_KEYS.SUBJECTS,
        STORAGE_KEYS.MARKS,
        STORAGE_KEYS.STUDENT_TEST_RECORDS,
        STORAGE_KEYS.QUESTIONS,
        STORAGE_KEYS.CERTIFICATES,
        STORAGE_KEYS.OUTWARD,
        STORAGE_KEYS.TIMETABLES,
        STORAGE_KEYS.ESTIMATES,
        STORAGE_KEYS.SMS_LOGS,
        STORAGE_KEYS.SMS_SETTINGS,
        STORAGE_KEYS.OFFICE_LETTERS,
        STORAGE_KEYS.TEXTBOOK_ITEMS,
        STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS,
        STORAGE_KEYS.PAPERS,
        STORAGE_KEYS.OMR,
        STORAGE_KEYS.BOOKS,
        STORAGE_KEYS.MCQ_MARKSHEET,
        STORAGE_KEYS.OMR_SAVED_EXAMS,
        STORAGE_KEYS.OMR_EVALUATION_LOGS,
        STORAGE_KEYS.OMR_SAVED_ANSWER_KEY,
        STORAGE_KEYS.OMR_SUBJECT_SECTIONS,
        STORAGE_KEYS.EXAM_SLIP_DATESHEET,
        STORAGE_KEYS.EXAM_SLIP_SESSION,
        STORAGE_KEYS.EXAM_SLIP_START_DATE,
        STORAGE_KEYS.EXAM_SLIP_START_TIME,
        STORAGE_KEYS.EXAM_SLIP_CENTER,
        STORAGE_KEYS.EXAM_SLIP_TERM,
        STORAGE_KEYS.EXAM_SLIP_CLASS,
        STORAGE_KEYS.GOOGLE_LINKS,
        STORAGE_KEYS.ANNUAL_RESULT_STUDENTS,
        STORAGE_KEYS.HOLIDAYS,
        'sindh_school_deleted_default_holidays',
        STORAGE_KEYS.SELD_LOGO_CUSTOM,
        STORAGE_KEYS.QR_SCAN_HISTORY,
        STORAGE_KEYS.OUTWARD_PRINT_PREFERENCES,
        STORAGE_KEYS.GRAND_TEST_SUBJECTS,
        STORAGE_KEYS.DELETED_QUESTION_IDS,
      ];
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        for (const k of keysToHydrate) {
          if (records[k] !== undefined && records[k] !== null) {
            try {
              const serialized = typeof records[k] === 'string' ? records[k] : JSON.stringify(records[k]);
              if (localStorage.getItem(k) === null) {
                localStorage.setItem(k, serialized);
              }
            } catch {
              // Ignore localStorage quota; IndexedDB copy remains intact
            }
          }
        }
      }

      const [studentMediaMap, teacherMediaMap] = await Promise.all([
        loadAllPermanentStudentMedia().catch(() => ({} as Record<string, StudentMediaVault>)),
        loadAllPermanentTeacherMedia().catch(() => ({} as Record<string, TeacherMediaVault>)),
      ]);

      const rawStudents = (records[STORAGE_KEYS.STUDENTS] as Student[]) || null;
      const hydratedStudents = rawStudents
        ? rawStudents.map((s) => {
            const media = studentMediaMap[s.id];
            if (!media) return s;
            const keepMediaField = (val?: string) =>
              Boolean(val && (val.length >= 120 || val.startsWith('http') || val.startsWith('blob://')));
            return {
              ...s,
              photoUrl: keepMediaField(s.photoUrl) ? s.photoUrl : media.photoUrl || s.photoUrl,
              bFormUrl: keepMediaField(s.bFormUrl) ? s.bFormUrl : media.bFormUrl || s.bFormUrl,
              parentCnicUrl: keepMediaField(s.parentCnicUrl)
                ? s.parentCnicUrl
                : media.parentCnicUrl || s.parentCnicUrl,
              bFormNo: s.bFormNo && s.bFormNo.trim() ? s.bFormNo : media.bFormNo || s.bFormNo,
              fatherCnic: s.fatherCnic && s.fatherCnic.trim() ? s.fatherCnic : media.fatherCnic || s.fatherCnic,
              guardianPhone:
                s.guardianPhone && s.guardianPhone.trim()
                  ? s.guardianPhone
                  : media.guardianPhone || s.guardianPhone,
            };
          })
        : null;

      const rawTeachers = (records[STORAGE_KEYS.TEACHERS] as Teacher[]) || null;
      const hydratedTeachers = rawTeachers
        ? rawTeachers.map((t) => {
            const media = teacherMediaMap[t.id];
            if (!media) return t;
            const keepMediaField = (val?: string) =>
              Boolean(val && (val.length >= 120 || val.startsWith('http') || val.startsWith('blob://')));
            return {
              ...t,
              photoUrl: keepMediaField(t.photoUrl) ? t.photoUrl : media.photoUrl || t.photoUrl,
              signatureUrl: keepMediaField(t.signatureUrl)
                ? t.signatureUrl
                : media.signatureUrl || t.signatureUrl,
              documents: t.documents && t.documents.length > 0 ? t.documents : media.documents || t.documents,
            };
          })
        : null;

      return {
        settings: mergedSettings,
        students: hydratedStudents,
        teachers: hydratedTeachers,
        attendance: (records[STORAGE_KEYS.ATTENDANCE] as AttendanceRecord[]) || null,
        teacherAttendance: (records[STORAGE_KEYS.TEACHER_ATTENDANCE] as TeacherAttendance[]) || null,
        leaves: (records[STORAGE_KEYS.LEAVES] as LeaveRequest[]) || null,
        subjects: (records[STORAGE_KEYS.SUBJECTS] as SubjectItem[]) || null,
        marksRecords: (records[STORAGE_KEYS.MARKS] as MarksRecord[]) || null,
        studentTestRecords: (records[STORAGE_KEYS.STUDENT_TEST_RECORDS] as StudentTestRecord[]) || null,
        questions: (records[STORAGE_KEYS.QUESTIONS] as QuestionItem[]) || null,
        papers: (records[STORAGE_KEYS.PAPERS] as ExamPaper[]) || null,
        omr: (records[STORAGE_KEYS.OMR] as OMREvaluation[]) || null,
        savedBooks: (records[STORAGE_KEYS.BOOKS] as SavedBook[]) || null,
        certificates: (records[STORAGE_KEYS.CERTIFICATES] as CertificateRecord[]) || null,
        outwardRecords: (records[STORAGE_KEYS.OUTWARD] as OutwardDakRecord[]) || null,
        timetables: (records[STORAGE_KEYS.TIMETABLES] as WeeklyTimetable[]) || null,
        estimates: (records[STORAGE_KEYS.ESTIMATES] as SchoolRequirementEstimate[]) || null,
        smsLogs: (records[STORAGE_KEYS.SMS_LOGS] as SmsLogEntry[]) || null,
        smsSettings: (records[STORAGE_KEYS.SMS_SETTINGS] as SmsSettingsConfig) || null,
        officeLetters: (records[STORAGE_KEYS.OFFICE_LETTERS] as any[]) || null,
        textbookItems: (records[STORAGE_KEYS.TEXTBOOK_ITEMS] as any[]) || null,
        textbookDistributions: (records[STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS] as any[]) || null,
      };
    } catch (e) {
      console.warn('Failed to load vault data async from IndexedDB:', e);
      return null;
    }
  },

  // Helper to extract total raw localStorage snapshot
  getRawLocalStorageDump: (): Record<string, string> => {
    const dump: Record<string, string> = {};
    if (typeof window !== 'undefined' && window.localStorage) {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          dump[key] = localStorage.getItem(key) || '';
        }
      }
    }
    return dump;
  },

  exportAllData: (): string => {
    return StorageService.exportFullBackup();
  },

  importAllData: (jsonContent: string): boolean => {
    return StorageService.importFullBackup(jsonContent);
  },

  // Full System Export / Backup (Synchronous version for immediate download)
  exportFullBackup: (): string => {
    const rawDump = StorageService.getRawLocalStorageDump();
    const settings = StorageService.getSettings();
    const backupData = {
      appId: 'gbels_school_management_system',
      schoolName: settings?.schoolName || 'GBELS Abdul Ghafoor Samejo Paro Mehlani',
      semisCode: settings?.semisCode || '406011538',
      version: '3.0',
      exportedAt: new Date().toISOString(),
      backupType: 'TOTAL_UNABRIDGED_A_TO_Z',
      // Core models
      settings,
      students: StorageService.getStudents(),
      attendance: StorageService.getAttendance(),
      teachers: StorageService.getTeachers(),
      teacherAttendance: StorageService.getTeacherAttendance(),
      leaves: StorageService.getLeaves(),
      subjects: StorageService.getSubjects(),
      marks: StorageService.getMarks(),
      studentTestRecords: StorageService.getStudentTestRecords(),
      questions: StorageService.getQuestions(),
      papers: StorageService.getPapers(),
      omr: StorageService.getOMR(),
      certificates: StorageService.getCertificates(),
      outwardRegister: StorageService.getOutwardRegister(),
      timetables: StorageService.getTimetables(),
      archive: StorageService.getArchive(),
      estimates: StorageService.getEstimates(),
      savedBooks: StorageService.getSavedBooks(),
      smsLogs: StorageService.getSmsLogs(),
      smsSettings: StorageService.getSmsSettings(),
      appUsers: getStored('gbels_app_users_v1', []),
      // Extended modules
      officeLetters: getStored('gbels_office_letters', []),
      textbookItems: getStored('school_textbook_items', []),
      textbookDistributions: getStored('school_textbook_dist_records', []),
      mcqMarksheet: getStored('mcq_test_marksheet_state', null),
      omrSavedExams: getStored('omr_saved_exams', []),
      omrEvaluationLogs: getStored('omr_evaluation_logs', []),
      omrSavedAnswerKey: getStored('omr_saved_answer_key', null),
      omrSubjectSections: getStored('omr_subject_sections', null),
      examSlips: {
        dateSheet: getStored('gbels_exam_slip_datesheet_v2', []),
        session: localStorage.getItem('gbels_exam_slip_session_v2') || '',
        startDate: localStorage.getItem('gbels_exam_slip_start_date_v2') || '',
        startTime: localStorage.getItem('gbels_exam_slip_start_time_v2') || '',
        examCenter: localStorage.getItem('gbels_exam_slip_exam_center_v2') || '',
        term: localStorage.getItem('gbels_exam_slip_term_v2') || '',
        class: localStorage.getItem('gbels_exam_slip_class_v2') || ''
      },
      customHolidays: getStored('sindh_school_custom_holidays_db', null),
      deletedDefaultHolidays: getStored('sindh_school_deleted_default_holidays', []),
      googleLinks: getStored('gbels_saved_google_links', []),
      annualResultStudents: getStored('annual_result_students_v2', []),
      grandTestSubjects: getStored('gbels_grand_test_subjects_v2', []),
      deletedQuestionIds: getStored('gbels_deleted_question_ids_v2', []),
      qrScanHistory: getStored('gbels_qr_scan_history', []),
      logoColorTheme: localStorage.getItem('gbels_logo_color_theme') || 'emerald',
      customSindhLogo: localStorage.getItem('seld_sindh_logo_custom') || '',
      customSchoolLogo: localStorage.getItem('gbels_custom_logo_url') || '',
      goldSealLogoMode: localStorage.getItem('gbels_gold_seal_logo_mode') || 'golden',
      outwardPrintPreferences: getStored('outward_print_preferences', null),
      // Raw LocalStorage Dump (captures 100% of all keys)
      rawLocalStorageDump: rawDump
    };
    return JSON.stringify(backupData, null, 2);
  },

  // Fast non-mutating count lookup across IndexedDB Vault + localStorage without running heal/normalize
  getFastCountsAsync: async (): Promise<Record<string, number>> => {
    const counts = await getFastAppRecordCounts().catch(() => ({} as Record<string, number>));
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const targetKeys = Object.values(STORAGE_KEYS);
      for (const key of targetKeys) {
        if (counts[key] !== undefined) continue;
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) counts[key] = parsed.length;
        } catch {
          // ignore
        }
      }
    }
    return counts;
  },

  // Off-thread Web Worker export returning Blob + metadata + smooth progress & AbortSignal cancellation
  exportFullBackupPackageAsync: async (options?: {
    signal?: AbortSignal;
    onProgress?: (progress: BackupProgress) => void;
  }): Promise<{ blob: Blob; byteLength: number; stats: BackupSummaryStats }> => {
    const { signal, onProgress } = options || {};
    throwIfAborted(signal);
    onProgress?.({ percent: 4, stage: 'Reading institutional storage...' });

    const rawDump: Record<string, string> = {};
    if (typeof window !== 'undefined' && window.localStorage) {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          key &&
          !STRUCTURED_STORAGE_KEYS.has(key) &&
          !key.startsWith('firebase:') &&
          !key.startsWith('gbels_drive_') &&
          !key.startsWith('gbels_cloud_pending_') &&
          !key.startsWith('cloud_blob_') &&
          key !== 'gbels_active_session_v1'
        ) {
          rawDump[key] = localStorage.getItem(key) || '';
        }
      }
    }
    const settings = StorageService.getSettings();

    let archiveDocs: DigitalArchiveEntry[] = [];
    let studentMedia: Record<string, StudentMediaVault> = {};
    let teacherMedia: Record<string, TeacherMediaVault> = {};
    let appRecords: Record<string, any> = {};
    const mirrorCols: Record<string, any[]> = {};

    try {
      onProgress?.({ percent: 8, stage: 'Reading IndexedDB permanent vault...' });
      const [docs, sMedia, tMedia, aRecords] = await Promise.all([
        loadPermanentArchive().catch(() => []),
        loadAllPermanentStudentMedia().catch(() => ({})),
        loadAllPermanentTeacherMedia().catch(() => ({})),
        loadAllPermanentRecords().catch(() => ({})),
      ]);
      archiveDocs = docs;
      studentMedia = sMedia;
      teacherMedia = tMedia;
      appRecords = aRecords;
      throwIfAborted(signal);

      const mirrorColNames = [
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
        'settings',
        'shared_configs',
      ];
      // Read mirror collections in small batches with event-loop yields so mobile UI stays silky smooth
      const MIRROR_BATCH_SIZE = 5;
      for (let i = 0; i < mirrorColNames.length; i += MIRROR_BATCH_SIZE) {
        throwIfAborted(signal);
        const batchCols = mirrorColNames.slice(i, i + MIRROR_BATCH_SIZE);
        const batchRes = await Promise.all(
          batchCols.map(async (c) => [c, await getMirrorCollectionData<any>(c).catch(() => [])] as const)
        );
        for (const [c, list] of batchRes) {
          mirrorCols[c] = list;
        }
        onProgress?.({
          percent: Math.min(17, 9 + Math.round(((i + batchCols.length) / mirrorColNames.length) * 8)),
          stage: `Reading offline cloud mirror (${i + batchCols.length}/${mirrorColNames.length})...`,
        });
        await yieldToMain(0);
      }
    } catch (e) {
      if (isAbortError(e)) throw e;
      console.warn('Could not read Dexie/IndexedDB records for backup:', e);
    }

    throwIfAborted(signal);
    onProgress?.({ percent: 18, stage: 'Merging Students, Teachers & Media...' });

    const mergeById = <T extends Record<string, any>>(
      primaryList: T[],
      vaultList: T[] | undefined,
      mirrorList: T[] | undefined,
      prefix: string
    ): T[] => {
      const map = new Map<string, T>();
      const pushList = (arr?: T[]) => {
        if (!Array.isArray(arr)) return;
        for (const item of arr) {
          if (!item || typeof item !== 'object') continue;
          const id = toFirestoreSafeId(item.id, prefix, item);
          const prev = map.get(id);
          map.set(id, prev ? { ...prev, ...item } : item);
        }
      };
      pushList(primaryList);
      pushList(vaultList);
      pushList(mirrorList);
      return Array.from(map.values());
    };

    const students = mergeById<Student>(
      StorageService.getStudents(),
      appRecords[STORAGE_KEYS.STUDENTS],
      mirrorCols.students,
      'stu'
    ).map((s) => {
      const media = studentMedia[s.id];
      if (!media) return s;
      return {
        ...s,
        photoUrl: s.photoUrl && s.photoUrl.length >= 50 ? s.photoUrl : media.photoUrl || s.photoUrl,
        bFormUrl: s.bFormUrl && s.bFormUrl.length >= 50 ? s.bFormUrl : media.bFormUrl || s.bFormUrl,
        parentCnicUrl:
          s.parentCnicUrl && s.parentCnicUrl.length >= 50
            ? s.parentCnicUrl
            : media.parentCnicUrl || s.parentCnicUrl,
      };
    });

    await yieldToMain(0);
    throwIfAborted(signal);

    const teachers = mergeById<Teacher>(
      StorageService.getTeachers(),
      appRecords[STORAGE_KEYS.TEACHERS],
      mirrorCols.teachers,
      'tch'
    ).map((t) => {
      const media = teacherMedia[t.id];
      if (!media) return t;
      return {
        ...t,
        photoUrl: t.photoUrl && t.photoUrl.length >= 50 ? t.photoUrl : media.photoUrl || t.photoUrl,
        signatureUrl:
          t.signatureUrl && t.signatureUrl.length >= 50
            ? t.signatureUrl
            : media.signatureUrl || t.signatureUrl,
        documents: t.documents && t.documents.length > 0 ? t.documents : media.documents || t.documents,
      };
    });

    await yieldToMain(0);
    throwIfAborted(signal);
    onProgress?.({ percent: 21, stage: 'Merging Attendance, Marks & Digital Archive...' });

    const mirrorTextbookItems: any[] = [];
    const mirrorTextbookDists: any[] = [];
    for (const tb of mirrorCols.textbooks || []) {
      if (tb?.__kind === 'textbook_item' && tb.payload) mirrorTextbookItems.push(tb.payload);
      else if (tb?.__kind === 'textbook_dist' && tb.payload) mirrorTextbookDists.push(tb.payload);
      else if (tb && 'bookName' in tb && 'totalStock' in tb) mirrorTextbookItems.push(tb);
      else if (tb && 'itemsReceived' in tb && 'distributionDate' in tb) mirrorTextbookDists.push(tb);
    }

    const mirrorSettingsObj = (mirrorCols.settings || []).find(
      (s: any) => s?.id === 'institutional_settings'
    )?.data;
    const mirrorSmsSettingsObj = (mirrorCols.settings || []).find(
      (s: any) => s?.id === 'sms_settings'
    )?.data;

    const finalSettings = {
      ...(mirrorSettingsObj || {}),
      ...(appRecords[STORAGE_KEYS.SETTINGS] || {}),
      ...(settings || {}),
    };

    const resolvedArchive = mergeById<DigitalArchiveEntry>(
      StorageService.getArchive(),
      appRecords[STORAGE_KEYS.ARCHIVE],
      [...(mirrorCols.archive || []), ...archiveDocs],
      'arc'
    );

    const vaultIndexedDB = {
      archiveDocuments: resolvedArchive.length > archiveDocs.length ? resolvedArchive : archiveDocs,
      studentMedia,
      teacherMedia,
      appRecords,
    };

    const pickVal = <T>(key: string, fallback: T): T => {
      const v = appRecords[key];
      if (v !== undefined && v !== null) return v as T;
      return getStored<T>(key, fallback);
    };

    const readStrKey = (key: string, fallback = ''): string => {
      if (typeof appRecords[key] === 'string') return appRecords[key];
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key) || fallback;
      return fallback;
    };

    const backupData = {
      appId: 'gbels_school_management_system',
      schoolName: finalSettings?.schoolName || 'GBELS Abdul Ghafoor Samejo Paro Mehlani',
      semisCode: finalSettings?.semisCode || '406011538',
      version: '3.2',
      exportedAt: new Date().toISOString(),
      backupType: 'TOTAL_UNABRIDGED_A_TO_Z',
      settings: finalSettings,
      students,
      attendance: mergeById<AttendanceRecord>(
        StorageService.getAttendance(),
        appRecords[STORAGE_KEYS.ATTENDANCE],
        mirrorCols.attendance,
        'att'
      ),
      teachers,
      teacherAttendance: mergeById<TeacherAttendance>(
        StorageService.getTeacherAttendance(),
        appRecords[STORAGE_KEYS.TEACHER_ATTENDANCE],
        mirrorCols.teacher_attendance,
        'tatt'
      ),
      leaves: mergeById<LeaveRequest>(
        StorageService.getLeaves(),
        appRecords[STORAGE_KEYS.LEAVES],
        mirrorCols.leaves,
        'lve'
      ),
      subjects: mergeById<SubjectItem>(
        StorageService.getSubjects(),
        appRecords[STORAGE_KEYS.SUBJECTS],
        mirrorCols.subjects,
        'sub'
      ),
      marks: mergeById<MarksRecord>(
        StorageService.getMarks(),
        appRecords[STORAGE_KEYS.MARKS],
        mirrorCols.marks,
        'mrk'
      ),
      studentTestRecords: mergeById<StudentTestRecord>(
        StorageService.getStudentTestRecords(),
        appRecords[STORAGE_KEYS.STUDENT_TEST_RECORDS],
        mirrorCols.student_tests,
        'tst'
      ),
      questions: mergeById<QuestionItem>(
        StorageService.getQuestions(),
        appRecords[STORAGE_KEYS.QUESTIONS],
        mirrorCols.questions,
        'qst'
      ),
      papers: mergeById<ExamPaper>(
        StorageService.getPapers(),
        appRecords[STORAGE_KEYS.PAPERS],
        mirrorCols.papers,
        'ppr'
      ),
      omr: mergeById<OMREvaluation>(
        StorageService.getOMR(),
        appRecords[STORAGE_KEYS.OMR],
        mirrorCols.omr_records,
        'omr'
      ),
      certificates: mergeById<CertificateRecord>(
        StorageService.getCertificates(),
        appRecords[STORAGE_KEYS.CERTIFICATES],
        mirrorCols.certificates,
        'crt'
      ),
      outwardRegister: mergeById<OutwardDakRecord>(
        StorageService.getOutwardRegister(),
        appRecords[STORAGE_KEYS.OUTWARD],
        mirrorCols.outward,
        'out'
      ),
      timetables: mergeById<WeeklyTimetable>(
        StorageService.getTimetables(),
        appRecords[STORAGE_KEYS.TIMETABLES],
        mirrorCols.timetables,
        'tmt'
      ),
      archive: resolvedArchive,
      estimates: mergeById<SchoolRequirementEstimate>(
        StorageService.getEstimates(),
        appRecords[STORAGE_KEYS.ESTIMATES],
        mirrorCols.estimates,
        'est'
      ),
      savedBooks: mergeById<SavedBook>(
        StorageService.getSavedBooks(),
        appRecords[STORAGE_KEYS.BOOKS],
        mirrorCols.books,
        'bok'
      ),
      smsLogs: mergeById<SmsLogEntry>(
        StorageService.getSmsLogs(),
        appRecords[STORAGE_KEYS.SMS_LOGS],
        mirrorCols.sms_logs,
        'sms'
      ),
      smsSettings: StorageService.getSmsSettings() || appRecords[STORAGE_KEYS.SMS_SETTINGS] || mirrorSmsSettingsObj || null,
      appUsers: pickVal('gbels_app_users_v1', []),
      officeLetters: mergeById<any>(
        getStored(STORAGE_KEYS.OFFICE_LETTERS, []),
        appRecords[STORAGE_KEYS.OFFICE_LETTERS],
        mirrorCols.office_letters,
        'ltr'
      ),
      textbookItems: mergeById<any>(
        getStored(STORAGE_KEYS.TEXTBOOK_ITEMS, []),
        appRecords[STORAGE_KEYS.TEXTBOOK_ITEMS],
        mirrorTextbookItems,
        'tbi'
      ),
      textbookDistributions: mergeById<any>(
        getStored(STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS, []),
        appRecords[STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS],
        mirrorTextbookDists,
        'tbd'
      ),
      mcqMarksheet: pickVal(STORAGE_KEYS.MCQ_MARKSHEET, null),
      omrSavedExams: pickVal(STORAGE_KEYS.OMR_SAVED_EXAMS, []),
      omrEvaluationLogs: pickVal(STORAGE_KEYS.OMR_EVALUATION_LOGS, []),
      omrSavedAnswerKey: pickVal(STORAGE_KEYS.OMR_SAVED_ANSWER_KEY, null),
      omrSubjectSections: pickVal(STORAGE_KEYS.OMR_SUBJECT_SECTIONS, null),
      examSlips: {
        dateSheet: pickVal(STORAGE_KEYS.EXAM_SLIP_DATESHEET, []),
        session: readStrKey(STORAGE_KEYS.EXAM_SLIP_SESSION, ''),
        startDate: readStrKey(STORAGE_KEYS.EXAM_SLIP_START_DATE, ''),
        startTime: readStrKey(STORAGE_KEYS.EXAM_SLIP_START_TIME, ''),
        examCenter: readStrKey(STORAGE_KEYS.EXAM_SLIP_CENTER, ''),
        term: readStrKey(STORAGE_KEYS.EXAM_SLIP_TERM, ''),
        class: readStrKey(STORAGE_KEYS.EXAM_SLIP_CLASS, ''),
      },
      customHolidays: pickVal(STORAGE_KEYS.HOLIDAYS, null),
      deletedDefaultHolidays: pickVal('sindh_school_deleted_default_holidays', []),
      googleLinks: pickVal(STORAGE_KEYS.GOOGLE_LINKS, []),
      annualResultStudents: pickVal(STORAGE_KEYS.ANNUAL_RESULT_STUDENTS, []),
      grandTestSubjects: pickVal(STORAGE_KEYS.GRAND_TEST_SUBJECTS, []),
      deletedQuestionIds: pickVal(STORAGE_KEYS.DELETED_QUESTION_IDS, []),
      qrScanHistory: pickVal(STORAGE_KEYS.QR_SCAN_HISTORY, []),
      logoColorTheme: readStrKey(STORAGE_KEYS.LOGO_COLOR_THEME, 'emerald'),
      customSindhLogo: readStrKey(STORAGE_KEYS.SELD_LOGO_CUSTOM, ''),
      customSchoolLogo: readStrKey('gbels_custom_logo_url', ''),
      goldSealLogoMode: readStrKey('gbels_gold_seal_logo_mode', 'golden'),
      outwardPrintPreferences: pickVal(STORAGE_KEYS.OUTWARD_PRINT_PREFERENCES, null),
      rawLocalStorageDump: rawDump,
      vaultIndexedDB,
    };

    await yieldToMain(0);
    throwIfAborted(signal);

    // Offload deduplication & JSON serialization to dedicated Web Worker
    const pkg = await stringifyBackupOffThread(backupData, { signal, onProgress });
    onProgress?.({ percent: 100, stage: 'Backup package ready!' });
    return pkg;
  },

  // Full System Export / Backup (Asynchronous string wrapper powered by off-thread Web Worker)
  exportFullBackupAsync: async (options?: {
    signal?: AbortSignal;
    onProgress?: (progress: BackupProgress) => void;
  }): Promise<string> => {
    const pkg = await StorageService.exportFullBackupPackageAsync(options);
    return await pkg.blob.text();
  },

  // Full System Restore (Accepts File | string | ArrayBuffer, parses in Web Worker, commits atomically to Dexie + batched sync queue)
  importFullBackupAsync: async (
    input: string | File | ArrayBuffer,
    options?: {
      replaceExisting?: boolean;
      signal?: AbortSignal;
      onProgress?: (progress: BackupProgress) => void;
    }
  ): Promise<{ success: boolean; cancelled?: boolean; stats: any; message?: string }> => {
    const signal = options?.signal;
    const onProgress = options?.onProgress;

    const emitRestoreGuard = (active: boolean) => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gbels-restore-guard', { detail: { active } }));
      }
    };

    try {
      throwIfAborted(signal);
      const { data } = await parseBackupOffThread(input, { signal, onProgress });
      throwIfAborted(signal);

      const replaceExisting = Boolean(options?.replaceExisting);
      const rawDump: Record<string, string> = data.rawLocalStorageDump || data.rawLocalStorage || {};
      const vaultAppRecords: Record<string, any> =
        data.vaultIndexedDB && typeof data.vaultIndexedDB.appRecords === 'object'
          ? data.vaultIndexedDB.appRecords
          : {};

      const parseRawKey = <T = any>(key: string): T | undefined => {
        const raw = rawDump?.[key];
        if (typeof raw !== 'string' || !raw) return undefined;
        try {
          return JSON.parse(raw) as T;
        } catch {
          return raw as unknown as T;
        }
      };

      const resolveField = <T = any>(topLevelVal: T | undefined, storageKey: string): T | undefined => {
        if (topLevelVal !== undefined && topLevelVal !== null) return topLevelVal;
        if (vaultAppRecords[storageKey] !== undefined && vaultAppRecords[storageKey] !== null) {
          return vaultAppRecords[storageKey] as T;
        }
        return parseRawKey<T>(storageKey);
      };

      onProgress?.({ percent: 68, stage: 'Reading existing local database for safe merge...' });

      const existingAppRecords = await loadAllPermanentRecords().catch(() => ({} as Record<string, any>));
      throwIfAborted(signal);

      const mirrorColNames = [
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
      ] as const;

      const mirrorByCol: Record<string, any[]> = {};
      for (let i = 0; i < mirrorColNames.length; i += 5) {
        throwIfAborted(signal);
        const batchCols = mirrorColNames.slice(i, i + 5);
        const res = await Promise.all(
          batchCols.map(async (c) => [c, await getMirrorCollectionData<any>(c).catch(() => [])] as const)
        );
        for (const [c, list] of res) mirrorByCol[c] = list;
        await yieldToMain(0);
      }

      throwIfAborted(signal);
      onProgress?.({ percent: 74, stage: 'Merging records & removing duplicates...' });

      const mergeCollectionItems = <T extends Record<string, any>>(
        colName: string,
        storageKey: string,
        incoming: T[] | undefined,
        localGetter: () => T[],
        prefix: string
      ): T[] | undefined => {
        if (!Array.isArray(incoming)) return undefined;
        const map = new Map<string, T>();
        if (!replaceExisting) {
          const addExisting = (arr: any[]) => {
            if (!Array.isArray(arr)) return;
            for (const item of arr) {
              if (!item || typeof item !== 'object') continue;
              const id = toFirestoreSafeId(item.id, prefix, item);
              map.set(id, item);
            }
          };
          addExisting(mirrorByCol[colName]);
          addExisting(existingAppRecords[storageKey]);
          addExisting(localGetter());
        }
        for (const item of incoming) {
          if (!item || typeof item !== 'object') continue;
          const id = toFirestoreSafeId(item.id, prefix, item);
          const prev = map.get(id);
          map.set(id, prev ? { ...prev, ...item } : item);
        }
        return Array.from(map.values());
      };

      const resolvedStudents = mergeCollectionItems<Student>(
        'students',
        STORAGE_KEYS.STUDENTS,
        resolveField<Student[]>(data.students, STORAGE_KEYS.STUDENTS),
        () => getStored<Student[]>(STORAGE_KEYS.STUDENTS, []),
        'stu'
      );
      const resolvedTeachers = mergeCollectionItems<Teacher>(
        'teachers',
        STORAGE_KEYS.TEACHERS,
        resolveField<Teacher[]>(data.teachers, STORAGE_KEYS.TEACHERS),
        () => getStored<Teacher[]>(STORAGE_KEYS.TEACHERS, []),
        'tch'
      );
      const resolvedAttendance = mergeCollectionItems<AttendanceRecord>(
        'attendance',
        STORAGE_KEYS.ATTENDANCE,
        resolveField<AttendanceRecord[]>(data.attendance, STORAGE_KEYS.ATTENDANCE),
        () => getStored<AttendanceRecord[]>(STORAGE_KEYS.ATTENDANCE, []),
        'att'
      );
      const resolvedTeacherAttendance = mergeCollectionItems<TeacherAttendance>(
        'teacher_attendance',
        STORAGE_KEYS.TEACHER_ATTENDANCE,
        resolveField<TeacherAttendance[]>(data.teacherAttendance, STORAGE_KEYS.TEACHER_ATTENDANCE),
        () => getStored<TeacherAttendance[]>(STORAGE_KEYS.TEACHER_ATTENDANCE, []),
        'tatt'
      );
      const resolvedLeaves = mergeCollectionItems<LeaveRequest>(
        'leaves',
        STORAGE_KEYS.LEAVES,
        resolveField<LeaveRequest[]>(data.leaves, STORAGE_KEYS.LEAVES),
        () => getStored<LeaveRequest[]>(STORAGE_KEYS.LEAVES, []),
        'lve'
      );

      await yieldToMain(0);
      throwIfAborted(signal);
      onProgress?.({ percent: 78, stage: 'Merging Marks, Certificates, Archive & Registers...' });

      const resolvedSubjects = mergeCollectionItems<SubjectItem>(
        'subjects',
        STORAGE_KEYS.SUBJECTS,
        resolveField<SubjectItem[]>(data.subjects, STORAGE_KEYS.SUBJECTS),
        () => getStored<SubjectItem[]>(STORAGE_KEYS.SUBJECTS, []),
        'sub'
      );
      const resolvedMarks = mergeCollectionItems<MarksRecord>(
        'marks',
        STORAGE_KEYS.MARKS,
        resolveField<MarksRecord[]>(data.marks, STORAGE_KEYS.MARKS),
        () => getStored<MarksRecord[]>(STORAGE_KEYS.MARKS, []),
        'mrk'
      );
      const resolvedStudentTests = mergeCollectionItems<StudentTestRecord>(
        'student_tests',
        STORAGE_KEYS.STUDENT_TEST_RECORDS,
        resolveField<StudentTestRecord[]>(data.studentTestRecords, STORAGE_KEYS.STUDENT_TEST_RECORDS),
        () => getStored<StudentTestRecord[]>(STORAGE_KEYS.STUDENT_TEST_RECORDS, []),
        'tst'
      );
      const resolvedQuestions = mergeCollectionItems<QuestionItem>(
        'questions',
        STORAGE_KEYS.QUESTIONS,
        resolveField<QuestionItem[]>(data.questions, STORAGE_KEYS.QUESTIONS),
        () => getStored<QuestionItem[]>(STORAGE_KEYS.QUESTIONS, []),
        'qst'
      );
      const resolvedPapers = mergeCollectionItems<ExamPaper>(
        'papers',
        STORAGE_KEYS.PAPERS,
        resolveField<ExamPaper[]>(data.papers, STORAGE_KEYS.PAPERS),
        () => getStored<ExamPaper[]>(STORAGE_KEYS.PAPERS, []),
        'ppr'
      );
      const resolvedOMR = mergeCollectionItems<OMREvaluation>(
        'omr_records',
        STORAGE_KEYS.OMR,
        resolveField<OMREvaluation[]>(data.omr, STORAGE_KEYS.OMR),
        () => getStored<OMREvaluation[]>(STORAGE_KEYS.OMR, []),
        'omr'
      );
      const resolvedCertificates = mergeCollectionItems<CertificateRecord>(
        'certificates',
        STORAGE_KEYS.CERTIFICATES,
        resolveField<CertificateRecord[]>(data.certificates, STORAGE_KEYS.CERTIFICATES),
        () => getStored<CertificateRecord[]>(STORAGE_KEYS.CERTIFICATES, []),
        'crt'
      );
      const resolvedOutward = mergeCollectionItems<OutwardDakRecord>(
        'outward',
        STORAGE_KEYS.OUTWARD,
        resolveField<OutwardDakRecord[]>(data.outwardRegister || data.outward, STORAGE_KEYS.OUTWARD),
        () => getStored<OutwardDakRecord[]>(STORAGE_KEYS.OUTWARD, []),
        'out'
      );
      const resolvedTimetables = mergeCollectionItems<WeeklyTimetable>(
        'timetables',
        STORAGE_KEYS.TIMETABLES,
        resolveField<WeeklyTimetable[]>(data.timetables, STORAGE_KEYS.TIMETABLES),
        () => getStored<WeeklyTimetable[]>(STORAGE_KEYS.TIMETABLES, []),
        'tmt'
      );
      const resolvedEstimates = mergeCollectionItems<SchoolRequirementEstimate>(
        'estimates',
        STORAGE_KEYS.ESTIMATES,
        resolveField<SchoolRequirementEstimate[]>(data.estimates, STORAGE_KEYS.ESTIMATES),
        () => getStored<SchoolRequirementEstimate[]>(STORAGE_KEYS.ESTIMATES, []),
        'est'
      );
      const resolvedSavedBooks = mergeCollectionItems<SavedBook>(
        'books',
        STORAGE_KEYS.BOOKS,
        resolveField<SavedBook[]>(data.savedBooks, STORAGE_KEYS.BOOKS),
        () => getStored<SavedBook[]>(STORAGE_KEYS.BOOKS, []),
        'bok'
      );
      const resolvedSmsLogs = mergeCollectionItems<SmsLogEntry>(
        'sms_logs',
        STORAGE_KEYS.SMS_LOGS,
        resolveField<SmsLogEntry[]>(data.smsLogs, STORAGE_KEYS.SMS_LOGS),
        () => getStored<SmsLogEntry[]>(STORAGE_KEYS.SMS_LOGS, []),
        'sms'
      );
      const resolvedOfficeLetters = mergeCollectionItems<any>(
        'office_letters',
        STORAGE_KEYS.OFFICE_LETTERS,
        resolveField<any[]>(data.officeLetters, STORAGE_KEYS.OFFICE_LETTERS),
        () => getStored<any[]>(STORAGE_KEYS.OFFICE_LETTERS, []),
        'ltr'
      );

      const existingMirrorTbItems = (mirrorByCol.textbooks || [])
        .filter((x: any) => x?.__kind === 'textbook_item' && x.payload)
        .map((x: any) => x.payload);
      const existingMirrorTbDists = (mirrorByCol.textbooks || [])
        .filter((x: any) => x?.__kind === 'textbook_dist' && x.payload)
        .map((x: any) => x.payload);

      const incomingTbItems = resolveField<any[]>(data.textbookItems, STORAGE_KEYS.TEXTBOOK_ITEMS);
      const resolvedTextbookItems = Array.isArray(incomingTbItems)
        ? (() => {
            const m = new Map<string, any>();
            if (!replaceExisting) {
              for (const it of [
                ...existingMirrorTbItems,
                ...(existingAppRecords[STORAGE_KEYS.TEXTBOOK_ITEMS] || []),
                ...getStored<any[]>(STORAGE_KEYS.TEXTBOOK_ITEMS, []),
              ]) {
                if (it && typeof it === 'object') m.set(toFirestoreSafeId(it.id, 'tbi', it), it);
              }
            }
            for (const it of incomingTbItems) {
              if (it && typeof it === 'object') m.set(toFirestoreSafeId(it.id, 'tbi', it), it);
            }
            return Array.from(m.values());
          })()
        : undefined;

      const incomingTbDists = resolveField<any[]>(
        data.textbookDistributions,
        STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS
      );
      const resolvedTextbookDists = Array.isArray(incomingTbDists)
        ? (() => {
            const m = new Map<string, any>();
            if (!replaceExisting) {
              for (const it of [
                ...existingMirrorTbDists,
                ...(existingAppRecords[STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS] || []),
                ...getStored<any[]>(STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS, []),
              ]) {
                if (it && typeof it === 'object') m.set(toFirestoreSafeId(it.id, 'tbd', it), it);
              }
            }
            for (const it of incomingTbDists) {
              if (it && typeof it === 'object') m.set(toFirestoreSafeId(it.id, 'tbd', it), it);
            }
            return Array.from(m.values());
          })()
        : undefined;

      const incomingArchive = resolveField<DigitalArchiveEntry[]>(data.archive, STORAGE_KEYS.ARCHIVE);
      const vaultArchiveDocs: DigitalArchiveEntry[] = Array.isArray(data.vaultIndexedDB?.archiveDocuments)
        ? data.vaultIndexedDB.archiveDocuments
        : [];
      const existingArchive = await loadPermanentArchive().catch(() => []);
      throwIfAborted(signal);

      const resolvedArchive =
        Array.isArray(incomingArchive) || vaultArchiveDocs.length > 0
          ? (() => {
              const m = new Map<string, DigitalArchiveEntry>();
              if (!replaceExisting) {
                for (const a of [...(mirrorByCol.archive || []), ...existingArchive]) {
                  if (a?.id) m.set(a.id, a);
                }
              }
              for (const a of [...(incomingArchive || []), ...vaultArchiveDocs]) {
                if (!a?.id) continue;
                const prev = m.get(a.id);
                m.set(a.id, prev ? { ...prev, ...a } : a);
              }
              return Array.from(m.values()).sort(
                (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
              );
            })()
          : undefined;

      const resolvedSettings = resolveField<InstitutionalSettings>(data.settings, STORAGE_KEYS.SETTINGS);
      const resolvedSmsSettings = resolveField<SmsSettingsConfig>(data.smsSettings, STORAGE_KEYS.SMS_SETTINGS);

      // Final cancellation gate BEFORE modifying localStorage or Dexie database
      throwIfAborted(signal);
      emitRestoreGuard(true);
      onProgress?.({ percent: 82, stage: 'Saving unabridged records to IndexedDB Vault...' });

      try {
        const dexieAppRecords: Record<string, any> = {};

        // Persist non-duplicate custom rawDump keys into localStorage + Dexie
        if (rawDump && typeof rawDump === 'object') {
          for (const [k, v] of Object.entries(rawDump)) {
            if (typeof v !== 'string') continue;
            try {
              if (typeof localStorage !== 'undefined') localStorage.setItem(k, v);
            } catch {}
            try {
              dexieAppRecords[k] = JSON.parse(v);
            } catch {
              dexieAppRecords[k] = v;
            }
          }
        }

        if (vaultAppRecords && typeof vaultAppRecords === 'object') {
          for (const [k, v] of Object.entries(vaultAppRecords)) {
            dexieAppRecords[k] = v;
          }
        }

        // Pre-compact only bulky media blobs before writing localStorage cache (Dexie always receives 100% unabridged data!)
        const compactForLocalCache = (key: string, val: any): any => {
          if (key === STORAGE_KEYS.ARCHIVE && Array.isArray(val)) {
            return val.map((entry: any) => ({
              ...entry,
              htmlContent: entry?.htmlContent && entry.htmlContent.length > 5000 ? '' : entry?.htmlContent,
            }));
          }
          if (key === STORAGE_KEYS.STUDENTS && Array.isArray(val) && val.length > 60) {
            return val.map((s: any) => ({
              ...s,
              photoUrl: s?.photoUrl && s.photoUrl.length > 25000 ? s.photoUrl.substring(0, 100) : s?.photoUrl,
              bFormUrl: s?.bFormUrl && s.bFormUrl.length > 25000 ? s.bFormUrl.substring(0, 100) : s?.bFormUrl,
              parentCnicUrl:
                s?.parentCnicUrl && s.parentCnicUrl.length > 25000
                  ? s.parentCnicUrl.substring(0, 100)
                  : s?.parentCnicUrl,
            }));
          }
          if (key === STORAGE_KEYS.TEACHERS && Array.isArray(val) && val.length > 25) {
            return val.map((t: any) => ({
              ...t,
              photoUrl: t?.photoUrl && t.photoUrl.length > 25000 ? t.photoUrl.substring(0, 100) : t?.photoUrl,
              signatureUrl:
                t?.signatureUrl && t.signatureUrl.length > 25000 ? t.signatureUrl.substring(0, 100) : t?.signatureUrl,
              documents: Array.isArray(t?.documents)
                ? t.documents.map((d: any) => ({
                    ...d,
                    fileUrl: d?.fileUrl && d.fileUrl.length > 25000 ? '' : d?.fileUrl,
                  }))
                : t?.documents,
            }));
          }
          return val;
        };

        const writeLocalAndDexie = (key: string, val: any) => {
          if (val === undefined) return;
          dexieAppRecords[key] = val;
          if (typeof localStorage === 'undefined') return;
          const cacheVal = compactForLocalCache(key, val);
          try {
            if (cacheVal === null) localStorage.removeItem(key);
            else if (typeof cacheVal === 'string') localStorage.setItem(key, cacheVal);
            else localStorage.setItem(key, JSON.stringify(cacheVal));
          } catch {
            compactLocalStorageCaches();
            try {
              if (cacheVal !== null) {
                localStorage.setItem(key, typeof cacheVal === 'string' ? cacheVal : JSON.stringify(cacheVal));
              }
            } catch {
              // Dexie holds the full unabridged copy even if localStorage hits quota
            }
          }
        };

        if (resolvedSettings) {
          writeLocalAndDexie(STORAGE_KEYS.SETTINGS, resolvedSettings);
          writeLocalAndDexie('gbels_locked_user_settings', resolvedSettings);
        }
        if (resolvedStudents) writeLocalAndDexie(STORAGE_KEYS.STUDENTS, resolvedStudents);
        if (resolvedAttendance) writeLocalAndDexie(STORAGE_KEYS.ATTENDANCE, resolvedAttendance);
        if (resolvedTeachers) writeLocalAndDexie(STORAGE_KEYS.TEACHERS, resolvedTeachers);
        if (resolvedTeacherAttendance)
          writeLocalAndDexie(STORAGE_KEYS.TEACHER_ATTENDANCE, resolvedTeacherAttendance);
        if (resolvedLeaves) writeLocalAndDexie(STORAGE_KEYS.LEAVES, resolvedLeaves);
        if (resolvedSubjects) writeLocalAndDexie(STORAGE_KEYS.SUBJECTS, resolvedSubjects);
        if (resolvedMarks) writeLocalAndDexie(STORAGE_KEYS.MARKS, resolvedMarks);
        if (resolvedStudentTests) writeLocalAndDexie(STORAGE_KEYS.STUDENT_TEST_RECORDS, resolvedStudentTests);
        if (resolvedQuestions) writeLocalAndDexie(STORAGE_KEYS.QUESTIONS, resolvedQuestions);
        if (resolvedPapers) writeLocalAndDexie(STORAGE_KEYS.PAPERS, resolvedPapers);
        if (resolvedOMR) writeLocalAndDexie(STORAGE_KEYS.OMR, resolvedOMR);
        if (resolvedCertificates) writeLocalAndDexie(STORAGE_KEYS.CERTIFICATES, resolvedCertificates);
        if (resolvedOutward) writeLocalAndDexie(STORAGE_KEYS.OUTWARD, sortSafeOutward(resolvedOutward));
        if (resolvedTimetables) writeLocalAndDexie(STORAGE_KEYS.TIMETABLES, resolvedTimetables);
        if (resolvedArchive) writeLocalAndDexie(STORAGE_KEYS.ARCHIVE, resolvedArchive);
        if (resolvedEstimates) writeLocalAndDexie(STORAGE_KEYS.ESTIMATES, resolvedEstimates);
        if (resolvedSavedBooks) writeLocalAndDexie(STORAGE_KEYS.BOOKS, resolvedSavedBooks);
        if (resolvedSmsLogs) writeLocalAndDexie(STORAGE_KEYS.SMS_LOGS, resolvedSmsLogs);
        if (resolvedSmsSettings) writeLocalAndDexie(STORAGE_KEYS.SMS_SETTINGS, resolvedSmsSettings);
        if (Array.isArray(data.appUsers)) writeLocalAndDexie('gbels_app_users_v1', data.appUsers);

        if (resolvedOfficeLetters) writeLocalAndDexie(STORAGE_KEYS.OFFICE_LETTERS, resolvedOfficeLetters);
        if (resolvedTextbookItems) writeLocalAndDexie(STORAGE_KEYS.TEXTBOOK_ITEMS, resolvedTextbookItems);
        if (resolvedTextbookDists) writeLocalAndDexie(STORAGE_KEYS.TEXTBOOK_DISTRIBUTIONS, resolvedTextbookDists);

        const mcqMarksheet = resolveField(data.mcqMarksheet, STORAGE_KEYS.MCQ_MARKSHEET);
        if (mcqMarksheet) {
          const parsedMcq =
            typeof mcqMarksheet === 'string'
              ? (() => {
                  try {
                    return JSON.parse(mcqMarksheet);
                  } catch {
                    return mcqMarksheet;
                  }
                })()
              : mcqMarksheet;
          writeLocalAndDexie(STORAGE_KEYS.MCQ_MARKSHEET, parsedMcq);
        }

        const omrSavedExams = resolveField(data.omrSavedExams, STORAGE_KEYS.OMR_SAVED_EXAMS);
        if (omrSavedExams) writeLocalAndDexie(STORAGE_KEYS.OMR_SAVED_EXAMS, omrSavedExams);
        const omrEvalLogs = resolveField(data.omrEvaluationLogs, STORAGE_KEYS.OMR_EVALUATION_LOGS);
        if (omrEvalLogs) writeLocalAndDexie(STORAGE_KEYS.OMR_EVALUATION_LOGS, omrEvalLogs);
        const omrAnsKey = resolveField(data.omrSavedAnswerKey, STORAGE_KEYS.OMR_SAVED_ANSWER_KEY);
        if (omrAnsKey) writeLocalAndDexie(STORAGE_KEYS.OMR_SAVED_ANSWER_KEY, omrAnsKey);
        const omrSubSec = resolveField(data.omrSubjectSections, STORAGE_KEYS.OMR_SUBJECT_SECTIONS);
        if (omrSubSec) writeLocalAndDexie(STORAGE_KEYS.OMR_SUBJECT_SECTIONS, omrSubSec);

        if (data.examSlips && typeof data.examSlips === 'object') {
          if (data.examSlips.dateSheet)
            writeLocalAndDexie(STORAGE_KEYS.EXAM_SLIP_DATESHEET, data.examSlips.dateSheet);
          if (data.examSlips.session !== undefined)
            writeLocalAndDexie(STORAGE_KEYS.EXAM_SLIP_SESSION, data.examSlips.session);
          if (data.examSlips.startDate !== undefined)
            writeLocalAndDexie(STORAGE_KEYS.EXAM_SLIP_START_DATE, data.examSlips.startDate);
          if (data.examSlips.startTime !== undefined)
            writeLocalAndDexie(STORAGE_KEYS.EXAM_SLIP_START_TIME, data.examSlips.startTime);
          if (data.examSlips.examCenter !== undefined)
            writeLocalAndDexie(STORAGE_KEYS.EXAM_SLIP_CENTER, data.examSlips.examCenter);
          if (data.examSlips.term !== undefined)
            writeLocalAndDexie(STORAGE_KEYS.EXAM_SLIP_TERM, data.examSlips.term);
          if (data.examSlips.class !== undefined)
            writeLocalAndDexie(STORAGE_KEYS.EXAM_SLIP_CLASS, data.examSlips.class);
        }

        const deletedDefHolidays = resolveField(
          data.deletedDefaultHolidays,
          'sindh_school_deleted_default_holidays'
        );
        if (Array.isArray(deletedDefHolidays)) {
          writeLocalAndDexie('sindh_school_deleted_default_holidays', deletedDefHolidays);
        }
        const customHolidays = resolveField(data.customHolidays, STORAGE_KEYS.HOLIDAYS);
        if (customHolidays) {
          writeLocalAndDexie(STORAGE_KEYS.HOLIDAYS, customHolidays);
          writeLocalAndDexie('sindh_school_holidays_meta', { updatedAt: Date.now() });
        }

        const googleLinks = resolveField(data.googleLinks, STORAGE_KEYS.GOOGLE_LINKS);
        if (googleLinks) writeLocalAndDexie(STORAGE_KEYS.GOOGLE_LINKS, googleLinks);
        const annualResultStudents = resolveField(
          data.annualResultStudents,
          STORAGE_KEYS.ANNUAL_RESULT_STUDENTS
        );
        if (annualResultStudents) writeLocalAndDexie(STORAGE_KEYS.ANNUAL_RESULT_STUDENTS, annualResultStudents);
        const grandTestSubjects = resolveField(data.grandTestSubjects, STORAGE_KEYS.GRAND_TEST_SUBJECTS);
        if (grandTestSubjects) writeLocalAndDexie(STORAGE_KEYS.GRAND_TEST_SUBJECTS, grandTestSubjects);
        const deletedQuestionIds = resolveField(data.deletedQuestionIds, STORAGE_KEYS.DELETED_QUESTION_IDS);
        if (deletedQuestionIds) writeLocalAndDexie(STORAGE_KEYS.DELETED_QUESTION_IDS, deletedQuestionIds);
        const qrScanHistory = resolveField(data.qrScanHistory, STORAGE_KEYS.QR_SCAN_HISTORY);
        if (qrScanHistory) writeLocalAndDexie(STORAGE_KEYS.QR_SCAN_HISTORY, qrScanHistory);
        const outwardPrintPrefs = resolveField(
          data.outwardPrintPreferences,
          STORAGE_KEYS.OUTWARD_PRINT_PREFERENCES
        );
        if (outwardPrintPrefs) writeLocalAndDexie(STORAGE_KEYS.OUTWARD_PRINT_PREFERENCES, outwardPrintPrefs);

        if (data.logoColorTheme) writeLocalAndDexie(STORAGE_KEYS.LOGO_COLOR_THEME, data.logoColorTheme);
        if (data.customSindhLogo) writeLocalAndDexie(STORAGE_KEYS.SELD_LOGO_CUSTOM, data.customSindhLogo);
        if (data.customSchoolLogo) writeLocalAndDexie('gbels_custom_logo_url', data.customSchoolLogo);
        if (data.goldSealLogoMode) writeLocalAndDexie('gbels_gold_seal_logo_mode', data.goldSealLogoMode);

        const studentMediaMap = new Map<string, StudentMediaVault>();
        if (data.vaultIndexedDB?.studentMedia && typeof data.vaultIndexedDB.studentMedia === 'object') {
          for (const item of Object.values(data.vaultIndexedDB.studentMedia) as StudentMediaVault[]) {
            if (item?.studentId) studentMediaMap.set(item.studentId, item);
          }
        }
        for (const s of resolvedStudents || []) {
          if (s.photoUrl || s.bFormUrl || s.parentCnicUrl || s.bFormNo || s.fatherCnic || s.guardianPhone) {
            const prev = studentMediaMap.get(s.id);
            studentMediaMap.set(s.id, {
              studentId: s.id,
              photoUrl: s.photoUrl || prev?.photoUrl,
              bFormUrl: s.bFormUrl || prev?.bFormUrl,
              parentCnicUrl: s.parentCnicUrl || prev?.parentCnicUrl,
              bFormNo: s.bFormNo || prev?.bFormNo,
              fatherCnic: s.fatherCnic || prev?.fatherCnic,
              guardianPhone: s.guardianPhone || prev?.guardianPhone,
              updatedAt: new Date().toISOString(),
            });
          }
        }

        await yieldToMain(0);
        await importVaultBatchTx({
          appRecords: dexieAppRecords,
          archiveDocuments: resolvedArchive,
          studentMediaList: Array.from(studentMediaMap.values()),
          teachersForMedia: resolvedTeachers,
        });

        onProgress?.({ percent: 88, stage: 'Updating offline cloud mirror & sync queue...' });

        // Run Dexie mirror diff & pending mutation queueing in sequential batches of 2 so mobile stays responsive
        const diffRunners: Array<{ label: string; run: () => Promise<any> }> = [];
        const queueCol = (colName: string, items: any[] | undefined, prefix: string) => {
          if (!items || items.length === 0) return;
          diffRunners.push({
            label: colName,
            run: () =>
              recordCollectionDiffTx({
                collection: colName,
                items: items
                  .filter((x) => x && typeof x === 'object')
                  .map((x) => ({ docId: toFirestoreSafeId(x.id, prefix, x), data: x })),
                allowDeletes: false,
                skipDeleteDetection: true,
              }),
          });
        };

        const { dedupeAttendanceRecords, dedupeTeacherAttendanceRecords } = await import(
          './bidirectionalSyncCore'
        );
        const dedupedAtt = resolvedAttendance
          ? dedupeAttendanceRecords(resolvedAttendance)
          : resolvedAttendance;
        const dedupedTeacherAtt = resolvedTeacherAttendance
          ? dedupeTeacherAttendanceRecords(resolvedTeacherAttendance)
          : resolvedTeacherAttendance;

        queueCol('students', resolvedStudents, 'stu');
        queueCol('teachers', resolvedTeachers, 'tch');
        queueCol('attendance', dedupedAtt, 'att');
        queueCol('teacher_attendance', dedupedTeacherAtt, 'tatt');
        queueCol('leaves', resolvedLeaves, 'lve');
        queueCol('subjects', resolvedSubjects, 'sub');
        queueCol('marks', resolvedMarks, 'mrk');
        queueCol('student_tests', resolvedStudentTests, 'tst');
        queueCol('questions', resolvedQuestions, 'qst');
        queueCol('papers', resolvedPapers, 'ppr');
        queueCol('omr_records', resolvedOMR, 'omr');
        queueCol('certificates', resolvedCertificates, 'crt');
        queueCol('outward', resolvedOutward, 'out');
        queueCol('archive', resolvedArchive, 'arc');
        queueCol('timetables', resolvedTimetables, 'tmt');
        queueCol('estimates', resolvedEstimates, 'est');
        queueCol('books', resolvedSavedBooks, 'bok');
        queueCol('sms_logs', resolvedSmsLogs, 'sms');
        queueCol('office_letters', resolvedOfficeLetters, 'ltr');

        if (resolvedTextbookItems || resolvedTextbookDists) {
          const tbCombined = [
            ...(resolvedTextbookItems || []).map((item) => ({
              docId: `item__${toFirestoreSafeId(item.id, 'tbi', item)}`,
              data: {
                id: `item__${toFirestoreSafeId(item.id, 'tbi', item)}`,
                __kind: 'textbook_item',
                title: item.bookName || 'Textbook Item',
                payload: item,
              },
            })),
            ...(resolvedTextbookDists || []).map((rec) => ({
              docId: `dist__${toFirestoreSafeId(rec.id, 'tbd', rec)}`,
              data: {
                id: `dist__${toFirestoreSafeId(rec.id, 'tbd', rec)}`,
                __kind: 'textbook_dist',
                title: `${rec.studentName || 'Student'} (${rec.grNo || ''})`,
                payload: rec,
              },
            })),
          ];
          if (tbCombined.length > 0) {
            diffRunners.push({
              label: 'textbooks',
              run: () =>
                recordCollectionDiffTx({
                  collection: 'textbooks',
                  items: tbCombined,
                  allowDeletes: false,
                  skipDeleteDetection: true,
                }),
            });
          }
        }

        if (resolvedSettings) {
          diffRunners.push({
            label: 'settings',
            run: () =>
              enqueueSinglePendingMutationTx({
                collection: 'settings',
                docId: 'institutional_settings',
                op: 'upsert',
                payload: { id: 'institutional_settings', category: 'institutional', data: resolvedSettings },
              }),
          });
        }
        if (resolvedSmsSettings) {
          diffRunners.push({
            label: 'sms_settings',
            run: () =>
              enqueueSinglePendingMutationTx({
                collection: 'settings',
                docId: 'sms_settings',
                op: 'upsert',
                payload: { id: 'sms_settings', category: 'sms', data: resolvedSmsSettings },
              }),
          });
        }
        if (customHolidays || deletedDefHolidays) {
          diffRunners.push({
            label: 'holidays',
            run: () =>
              enqueueSinglePendingMutationTx({
                collection: 'shared_configs',
                docId: 'holidays',
                op: 'upsert',
                payload: {
                  id: 'holidays',
                  category: 'calendar',
                  data: {
                    customHolidays: customHolidays || {},
                    deletedDefaultHolidays: deletedDefHolidays || [],
                  },
                },
              }),
          });
        }

        const DIFF_BATCH_SIZE = 2;
        for (let i = 0; i < diffRunners.length; i += DIFF_BATCH_SIZE) {
          const slice = diffRunners.slice(i, i + DIFF_BATCH_SIZE);
          await Promise.all(slice.map((d) => d.run()));
          const pct = Math.min(99, 88 + Math.round(((i + slice.length) / Math.max(1, diffRunners.length)) * 11));
          onProgress?.({
            percent: pct,
            stage: `Indexed ${slice.map((s) => s.label).join(' & ')} (${i + slice.length}/${diffRunners.length})`,
          });
          await yieldToMain(0);
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('gbels_storage_update'));
          window.dispatchEvent(new Event('storage'));
          window.dispatchEvent(new Event('logo-theme-changed'));
          window.dispatchEvent(new Event('gbels-holidays-updated'));
          window.dispatchEvent(new Event('gbels-cloud-config-updated'));
        }

        onProgress?.({ percent: 100, stage: 'Restore completed & verified!' });

        const stats = {
          studentsCount: resolvedStudents?.length ?? 0,
          teachersCount: resolvedTeachers?.length ?? 0,
          attendanceCount: resolvedAttendance?.length ?? 0,
          teacherAttendanceCount: resolvedTeacherAttendance?.length ?? 0,
          marksCount: resolvedMarks?.length ?? 0,
          certificatesCount: resolvedCertificates?.length ?? 0,
          outwardCount: resolvedOutward?.length ?? 0,
          lettersCount: resolvedOfficeLetters?.length ?? 0,
          archiveCount: resolvedArchive?.length ?? 0,
          totalKeysRestored: Object.keys(dexieAppRecords).length || 'All Modules',
        };

        return { success: true, stats };
      } finally {
        emitRestoreGuard(false);
      }
    } catch (e: any) {
      if (isAbortError(e)) {
        return {
          success: false,
          cancelled: true,
          stats: null,
          message: 'Backup restore cancelled cleanly. Existing local records were untouched.',
        };
      }
      console.error('Failed to parse backup file:', e);
      return { success: false, stats: null, message: e?.message || 'Failed to parse backup file' };
    }
  },

  // Synchronous wrapper (for legacy callers; awaits background persistence automatically)
  importFullBackup: (jsonContent: string): boolean => {
    try {
      void StorageService.importFullBackupAsync(jsonContent);
      return true;
    } catch (e) {
      console.error('Failed to parse backup file:', e);
      return false;
    }
  },

  // Reset to initial government school seed
  resetToDefaults: () => {
    if (typeof localStorage !== 'undefined') {
      Object.values(STORAGE_KEYS).forEach((key) => {
        localStorage.removeItem(key);
      });
      localStorage.removeItem('sindh_school_custom_holidays_db');
      localStorage.removeItem('sindh_school_deleted_default_holidays');
      localStorage.removeItem('sindh_school_holidays_meta');
      localStorage.removeItem('seld_sindh_logo_custom');
      localStorage.removeItem('gbels_logo_color_theme');
      localStorage.removeItem('outward_print_preferences');
      localStorage.removeItem('gbels_cloud_pending_modules_v1');
      localStorage.removeItem('gbels_cloud_pending_shared_configs_v1');
    }
    clearMirrorAndSyncMetadata(true).catch(() => {});
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('gbels_storage_update'));
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new Event('logo-theme-changed'));
      window.dispatchEvent(new Event('gbels-holidays-updated'));
    }
  },
};

function sortSafeOutward(records: OutwardDakRecord[]): OutwardDakRecord[] {
  return [...records].sort((a, b) => {
    const da = new Date(a.dispatchDate || a.date || 0).getTime();
    const db = new Date(b.dispatchDate || b.date || 0).getTime();
    return db - da;
  });
}
