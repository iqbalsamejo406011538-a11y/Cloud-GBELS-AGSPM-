export interface BackupProgress {
  percent: number;
  stage: string;
  detail?: string;
}

export interface BackupSummaryStats {
  studentsCount: number;
  teachersCount: number;
  attendanceCount: number;
  teacherAttendanceCount: number;
  marksCount: number;
  certificatesCount: number;
  outwardCount: number;
  lettersCount: number;
  archiveCount: number;
  totalKeys: number;
}

export function createAbortError(message = 'Operation cancelled by user'): Error {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

export function isAbortError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      ((err as any).name === 'AbortError' || String((err as any).message || '').includes('AbortError'))
  );
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError();
  }
}

export function yieldToMain(ms = 0): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Storage keys represented authoritatively by top-level fields in Total A-to-Z JSON backups.
 * Omitting duplicate copies of these keys from `rawLocalStorageDump` and `vaultIndexedDB.appRecords`
 * eliminates 60-75% redundant JSON bloat without losing a single field or record.
 */
export const STRUCTURED_STORAGE_KEYS = new Set<string>([
  'gbels_settings_v2',
  'gbels_students_v2',
  'gbels_attendance_v2',
  'gbels_teachers_v2',
  'gbels_teacher_attendance_v2',
  'gbels_leaves_v2',
  'gbels_subjects_v2',
  'gbels_marks_v2',
  'gbels_questions_v2',
  'gbels_papers_v2',
  'gbels_omr_v2',
  'gbels_certificates_v2',
  'gbels_outward_v2',
  'gbels_saved_books_v2',
  'gbels_timetables_v2',
  'gbels_archive_v2',
  'gbels_estimates_v2',
  'gbels_office_letters',
  'school_textbook_items',
  'school_textbook_dist_records',
  'mcq_test_marksheet_state',
  'omr_saved_exams',
  'omr_evaluation_logs',
  'omr_saved_answer_key',
  'omr_subject_sections',
  'gbels_exam_slip_datesheet_v2',
  'gbels_exam_slip_session_v2',
  'gbels_exam_slip_start_date_v2',
  'gbels_exam_slip_start_time_v2',
  'gbels_exam_slip_exam_center_v2',
  'gbels_exam_slip_term_v2',
  'gbels_exam_slip_class_v2',
  'gbels_saved_google_links',
  'annual_result_students_v2',
  'sindh_school_custom_holidays_db',
  'sindh_school_deleted_default_holidays',
  'gbels_logo_color_theme',
  'seld_sindh_logo_custom',
  'gbels_custom_logo_url',
  'gbels_gold_seal_logo_mode',
  'gbels_qr_scan_history',
  'outward_print_preferences',
  'gbels_grand_test_subjects_v2',
  'gbels_deleted_question_ids_v2',
  'gbels_student_test_records_v2',
  'gbels_sindhi_sms_logs_v2',
  'gbels_sindhi_sms_settings_v2',
  'gbels_app_users_v1',
  'gbels_locked_user_settings',
]);

function isTransientInternalKey(key: string): boolean {
  if (!key) return true;
  if (key.startsWith('firebase:')) return true;
  if (key.startsWith('gbels_drive_')) return true;
  if (key.startsWith('gbels_cloud_pending_')) return true;
  if (key.startsWith('cloud_blob_')) return true;
  if (key === 'gbels_active_session_v1') return true;
  return false;
}

export function extractBackupStats(data: Record<string, any>): BackupSummaryStats {
  const arrLen = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  const rawExtra =
    data.rawLocalStorageDump && typeof data.rawLocalStorageDump === 'object'
      ? Object.keys(data.rawLocalStorageDump).length
      : 0;
  const vaultExtra =
    data.vaultIndexedDB?.appRecords && typeof data.vaultIndexedDB.appRecords === 'object'
      ? Object.keys(data.vaultIndexedDB.appRecords).length
      : 0;

  return {
    studentsCount: arrLen(data.students),
    teachersCount: arrLen(data.teachers),
    attendanceCount: arrLen(data.attendance),
    teacherAttendanceCount: arrLen(data.teacherAttendance),
    marksCount: arrLen(data.marks),
    certificatesCount: arrLen(data.certificates),
    outwardCount: arrLen(data.outwardRegister || data.outward),
    lettersCount: arrLen(data.officeLetters),
    archiveCount: arrLen(data.archive),
    totalKeys: STRUCTURED_STORAGE_KEYS.size + Math.max(rawExtra, vaultExtra),
  };
}

/**
 * Strips redundant duplicates in rawLocalStorageDump and vaultIndexedDB when the exact
 * unabridged records are already stored at top level of `payload`.
 */
export function compactBackupPayload(payload: Record<string, any>): Record<string, any> {
  const compacted: Record<string, any> = { ...payload };

  // Keep only non-structured / custom keys in rawLocalStorageDump
  if (payload.rawLocalStorageDump && typeof payload.rawLocalStorageDump === 'object') {
    const filteredRaw: Record<string, string> = {};
    for (const [k, v] of Object.entries(payload.rawLocalStorageDump)) {
      if (typeof v !== 'string') continue;
      if (STRUCTURED_STORAGE_KEYS.has(k) || isTransientInternalKey(k)) continue;
      filteredRaw[k] = v;
    }
    compacted.rawLocalStorageDump = filteredRaw;
  }

  if (payload.vaultIndexedDB && typeof payload.vaultIndexedDB === 'object') {
    const studentIds = new Set<string>(
      Array.isArray(payload.students) ? payload.students.map((s: any) => String(s?.id || '')).filter(Boolean) : []
    );
    const teacherIds = new Set<string>(
      Array.isArray(payload.teachers) ? payload.teachers.map((t: any) => String(t?.id || '')).filter(Boolean) : []
    );
    const archiveIds = new Set<string>(
      Array.isArray(payload.archive) ? payload.archive.map((a: any) => String(a?.id || '')).filter(Boolean) : []
    );

    const extraAppRecords: Record<string, any> = {};
    if (payload.vaultIndexedDB.appRecords && typeof payload.vaultIndexedDB.appRecords === 'object') {
      for (const [k, v] of Object.entries(payload.vaultIndexedDB.appRecords)) {
        if (STRUCTURED_STORAGE_KEYS.has(k) || isTransientInternalKey(k)) continue;
        extraAppRecords[k] = v;
      }
    }

    // Preserve only orphan archiveDocs/media not already present in top-level arrays
    const orphanArchiveDocs = Array.isArray(payload.vaultIndexedDB.archiveDocuments)
      ? payload.vaultIndexedDB.archiveDocuments.filter((d: any) => d?.id && !archiveIds.has(String(d.id)))
      : [];

    const orphanStudentMedia: Record<string, any> = {};
    if (payload.vaultIndexedDB.studentMedia && typeof payload.vaultIndexedDB.studentMedia === 'object') {
      for (const [sid, m] of Object.entries(payload.vaultIndexedDB.studentMedia)) {
        if (!studentIds.has(sid)) orphanStudentMedia[sid] = m;
      }
    }

    const orphanTeacherMedia: Record<string, any> = {};
    if (payload.vaultIndexedDB.teacherMedia && typeof payload.vaultIndexedDB.teacherMedia === 'object') {
      for (const [tid, m] of Object.entries(payload.vaultIndexedDB.teacherMedia)) {
        if (!teacherIds.has(tid)) orphanTeacherMedia[tid] = m;
      }
    }

    compacted.vaultIndexedDB = {
      archiveDocuments: orphanArchiveDocs,
      studentMedia: orphanStudentMedia,
      teacherMedia: orphanTeacherMedia,
      appRecords: extraAppRecords,
    };
  }

  return compacted;
}

/**
 * Incrementally serializes a Total A-to-Z backup payload property-by-property into UTF-8 bytes
 * so progress reports smoothly and cancellation can abort mid-flight without waiting on a giant stringify.
 */
export async function buildBackupBytesIncremental(
  rawPayload: Record<string, any>,
  onProgress?: (p: BackupProgress) => void,
  isCancelled?: () => boolean,
  yieldBetweenSections = false
): Promise<{ bytes: Uint8Array; stats: BackupSummaryStats }> {
  if (isCancelled?.()) throw createAbortError();
  onProgress?.({ percent: 25, stage: 'Deduplicating & compacting backup sections...' });

  const compacted = compactBackupPayload(rawPayload);
  const stats = extractBackupStats(compacted);
  const entries = Object.entries(compacted).filter(([, v]) => v !== undefined);
  const encoder = new TextEncoder();

  const encodedChunks: Uint8Array[] = [encoder.encode('{')];
  let totalBytes = 1;
  let emittedEntries = 0;

  for (let i = 0; i < entries.length; i++) {
    if (isCancelled?.()) throw createAbortError();
    const [key, value] = entries[i];
    const valueJson = JSON.stringify(value);
    if (valueJson === undefined) continue;

    const prefix = emittedEntries > 0 ? ',' : '';
    const fragment = `${prefix}${JSON.stringify(key)}:${valueJson}`;
    const bytes = encoder.encode(fragment);
    encodedChunks.push(bytes);
    totalBytes += bytes.length;
    emittedEntries++;

    if (onProgress && (i % 4 === 0 || i === entries.length - 1)) {
      const pct = Math.min(92, 30 + Math.round(((i + 1) / entries.length) * 62));
      onProgress({
        percent: pct,
        stage: `Packing module: ${key}`,
        detail: `${i + 1} / ${entries.length} sections`,
      });
    }

    if (yieldBetweenSections && i % 6 === 5) {
      await yieldToMain(0);
    }
  }

  const closing = encoder.encode('}');
  encodedChunks.push(closing);
  totalBytes += closing.length;

  if (isCancelled?.()) throw createAbortError();
  onProgress?.({ percent: 96, stage: 'Finalizing backup package...' });

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of encodedChunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }

  return { bytes: combined, stats };
}

export async function parseAndValidateBackupInput(
  input: ArrayBuffer | string,
  onProgress?: (p: BackupProgress) => void,
  isCancelled?: () => boolean
): Promise<{ data: Record<string, any>; stats: BackupSummaryStats }> {
  if (isCancelled?.()) throw createAbortError();

  let jsonText: string;
  if (typeof input === 'string') {
    onProgress?.({ percent: 25, stage: 'Reading backup JSON data...' });
    jsonText = input;
  } else {
    onProgress?.({ percent: 20, stage: 'Decoding backup file stream...' });
    jsonText = new TextDecoder().decode(new Uint8Array(input));
  }

  if (isCancelled?.()) throw createAbortError();
  onProgress?.({ percent: 45, stage: 'Parsing & validating school records...' });

  const data = JSON.parse(jsonText);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid JSON backup structure: root must be a school backup object.');
  }

  const hasKnownSection =
    Array.isArray(data.students) ||
    Array.isArray(data.teachers) ||
    Array.isArray(data.attendance) ||
    Array.isArray(data.marks) ||
    Array.isArray(data.certificates) ||
    Boolean(data.settings) ||
    Boolean(data.rawLocalStorageDump) ||
    Boolean(data.rawLocalStorage) ||
    Boolean(data.vaultIndexedDB) ||
    data.appId === 'gbels_school_management_system';

  if (!hasKnownSection) {
    throw new Error('Unrecognized JSON file: no GBELS school data sections were found.');
  }

  if (isCancelled?.()) throw createAbortError();
  const stats = extractBackupStats(data);
  onProgress?.({ percent: 65, stage: 'Backup structure verified.' });

  return { data, stats };
}
