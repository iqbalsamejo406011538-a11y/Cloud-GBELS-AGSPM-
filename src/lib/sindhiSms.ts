import {
  InstitutionalSettings,
  SmsEventType,
  SmsLogEntry,
  SmsSettingsConfig,
  SmsTemplateConfig,
  Student
} from '../types';

export const DEFAULT_SINDHI_SMS_TEMPLATES: SmsTemplateConfig = {
  admission:
    'اسلام عليڪم! محترم {fatherName} صاحب، اوهان جي ٻار {studentName} (GR: {grNo}) جو داخلو {schoolName} جي ڪلاس {className} ({section}) ۾ تاريخ {date} تي ڪاميابيءَ سان مڪمل ٿي ويو آهي. اسڪول جو وقت: {workingTime}. رابطو: {simNumber}. هيڊماستر: {headmasterName}',
  absent:
    'اسلام عليڪم! محترم {fatherName} صاحب، اطلاع هجي ته اوهان جو ٻار {studentName} (رول نمبر {rollNo}، ڪلاس {className}) اڄ تاريخ {date} تي اسڪول مان غيرحاضر (Absent) آهي. مهرباني ڪري غيرحاضري جو سبب ٻڌايو يا ٻار کي باقاعدگي سان اسڪول موڪليو. {schoolName} ({simNumber})',
  result:
    'اسلام عليڪم! محترم {fatherName} صاحب، {studentName} (ڪلاس {className}، رول نمبر {rollNo}) جو {testTitle} ({date}) جو نتيجو: حاصل ڪيل مارڪون {obtained}/{total} ({percentage}%)، گريڊ: {grade} ({passStatus}). محنت جاري رکو! {schoolName} ({simNumber})',
  certificate:
    'اسلام عليڪم! محترم {fatherName} صاحب، اوهان جي ٻار {studentName} (GR: {grNo}) جو {certType} سرٽيفڪيٽ نمبر {certNo} تاريخ {date} تي جاري ڪيو ويو آهي. {schoolName} ({simNumber})',
  vacation:
    'اسلام عليڪم! محترم {fatherName} صاحب، {schoolName} طرفان اطلاع ڏجي ٿو ته {holidayTitle} سبب اسڪول تاريخ {startDate}{endDatePart} بند رهندو. {detailsPart} اسڪول رابطو نمبر: {simNumber}. هيڊماستر: {headmasterName}',
  notice:
    'اسلام عليڪم! محترم {fatherName} صاحب، {schoolName} پاران اطلاع: {customText} ({studentName} - ڪلاس {className})، تاريخ {date}. رابطو: {simNumber}. هيڊماستر: {headmasterName}'
};

export const DEFAULT_SIM_PHONE_NUMBER = '03491434794';
export const DEFAULT_SMS_SENDER_ID = '03491434794';
export const SCHOOL_TAG_LABEL = 'GBELS AGSPM';

export const DEFAULT_SMS_SETTINGS: SmsSettingsConfig = {
  autoGenerateOnAdmission: true,
  autoGenerateOnAbsent: true,
  autoGenerateOnResult: true,
  autoGenerateOnCertificate: true,
  autoGenerateOnHoliday: true,
  preferredDispatchMode: 'sim_03491434794',
  gatewayWebhookUrl: '',
  senderId: DEFAULT_SMS_SENDER_ID,
  simPhoneNumber: DEFAULT_SIM_PHONE_NUMBER,
  prependSenderInSimMode: true,
  templates: { ...DEFAULT_SINDHI_SMS_TEMPLATES }
};

export function mergeSmsSettings(saved?: (SmsSettingsConfig & { gatewayApiKey?: string }) | null): SmsSettingsConfig {
  const mode = saved?.preferredDispatchMode || 'sim_03491434794';
  const simNum = saved?.simPhoneNumber?.trim() || DEFAULT_SIM_PHONE_NUMBER;
  const savedSender = saved?.senderId?.trim();
  const resolvedSender =
    mode === 'sim_03491434794'
      ? simNum
      : !savedSender || savedSender === 'GBELS'
      ? SCHOOL_TAG_LABEL
      : savedSender;
  const { gatewayApiKey: _removedClientSecret, ...restSaved } = saved || {};
  return {
    ...DEFAULT_SMS_SETTINGS,
    ...restSaved,
    preferredDispatchMode: mode,
    autoGenerateOnHoliday: saved?.autoGenerateOnHoliday ?? true,
    senderId: resolvedSender,
    simPhoneNumber: simNum,
    prependSenderInSimMode: saved?.prependSenderInSimMode ?? true,
    templates: {
      ...DEFAULT_SINDHI_SMS_TEMPLATES,
      ...(saved?.templates || {})
    }
  };
}

/**
 * Normalizes Pakistani mobile numbers (e.g. 0300-1234567, 3001234567, +92 300 1234567)
 * Returns E.164 `+923xxxxxxxxx` when valid, or trimmed digits if custom/international.
 */
export function normalizePakistanMobile(rawPhone?: string): string {
  if (!rawPhone) return '';
  const cleaned = rawPhone.replace(/[^\d+]/g, '');
  if (!cleaned) return '';

  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('03')) {
    return `+92${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('3')) {
    return `+92${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('923')) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && cleaned.startsWith('+')) {
    return `+${digits}`;
  }
  return digits.length >= 7 ? cleaned : '';
}

export function isValidParentMobile(rawPhone?: string): boolean {
  const norm = normalizePakistanMobile(rawPhone);
  return norm.replace(/\D/g, '').length >= 10;
}

export function formatSindhiDate(dateStr?: string): string {
  if (!dateStr) return new Date().toISOString().split('T')[0];
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return dateStr;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function formatTime12Short(hhmm?: string, fallback = '08:00'): string {
  const raw = hhmm || fallback;
  const [hStr, mStr] = raw.split(':');
  const h = parseInt(hStr || '8', 10);
  const m = parseInt(mStr || '0', 10);
  if (isNaN(h)) return fallback;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(isNaN(m) ? 0 : m).padStart(2, '0')} ${period}`;
}

export function renderSmsTemplate(
  template: string,
  vars: Record<string, string | number | undefined>
): string {
  let out = template;
  Object.entries(vars).forEach(([k, v]) => {
    const val = v !== undefined && v !== null ? String(v) : '';
    out = out.split(`{${k}}`).join(val);
  });
  return out.replace(/\s{2,}/g, ' ').trim();
}

function getSchoolShortLabel(settings: InstitutionalSettings): string {
  return settings.sindhiUrduName?.trim() || settings.shortName?.trim() || settings.schoolName || 'اسڪول';
}

export function buildAdmissionSmsLog(
  student: Student,
  settings: InstitutionalSettings,
  smsSettings: SmsSettingsConfig
): SmsLogEntry {
  const today = student.admissionDate || new Date().toISOString().split('T')[0];
  const workingTime = `${formatTime12Short(settings.workingStartTime, '08:00')} - ${formatTime12Short(settings.workingEndTime, '14:00')}`;
  const simNumber = smsSettings.simPhoneNumber?.trim() || DEFAULT_SIM_PHONE_NUMBER;
  const messageSindhi = renderSmsTemplate(smsSettings.templates.admission, {
    studentName: student.name,
    fatherName: student.fatherName || 'والد',
    grNo: student.grNo || '-',
    rollNo: student.rollNo || '-',
    className: student.currentClass,
    section: student.section || 'A',
    date: formatSindhiDate(today),
    schoolName: getSchoolShortLabel(settings),
    headmasterName: settings.headmasterName || 'هيڊماستر',
    workingTime,
    simNumber
  });

  return {
    id: `sms-adm-${Date.now()}-${student.id}-${Math.random().toString(36).slice(2, 6)}`,
    eventType: 'admission',
    studentId: student.id,
    studentName: student.name,
    fatherName: student.fatherName || '',
    grNo: student.grNo,
    className: `${student.currentClass} (${student.section || 'A'})`,
    parentMobile: normalizePakistanMobile(student.guardianPhone) || student.guardianPhone || '',
    messageSindhi,
    status: 'pending',
    senderId: smsSettings.senderId?.trim() || DEFAULT_SMS_SENDER_ID,
    eventDate: today,
    createdAt: new Date().toISOString(),
    dedupeKey: `admission:${student.id}:${today}`
  };
}

export function buildAbsentSmsLog(
  student: Student,
  date: string,
  settings: InstitutionalSettings,
  smsSettings: SmsSettingsConfig
): SmsLogEntry {
  const simNumber = smsSettings.simPhoneNumber?.trim() || DEFAULT_SIM_PHONE_NUMBER;
  const messageSindhi = renderSmsTemplate(smsSettings.templates.absent, {
    studentName: student.name,
    fatherName: student.fatherName || 'والد',
    grNo: student.grNo || '-',
    rollNo: student.rollNo || '-',
    className: student.currentClass,
    section: student.section || 'A',
    date: formatSindhiDate(date),
    schoolName: getSchoolShortLabel(settings),
    headmasterName: settings.headmasterName || 'هيڊماستر',
    simNumber
  });

  return {
    id: `sms-abs-${Date.now()}-${student.id}-${Math.random().toString(36).slice(2, 6)}`,
    eventType: 'absent',
    studentId: student.id,
    studentName: student.name,
    fatherName: student.fatherName || '',
    grNo: student.grNo,
    className: `${student.currentClass} (${student.section || 'A'})`,
    parentMobile: normalizePakistanMobile(student.guardianPhone) || student.guardianPhone || '',
    messageSindhi,
    status: 'pending',
    senderId: smsSettings.senderId?.trim() || DEFAULT_SMS_SENDER_ID,
    eventDate: date,
    createdAt: new Date().toISOString(),
    dedupeKey: `absent:${student.id}:${date}`,
    metadata: { attendanceStatus: 'Absent' }
  };
}

export interface ResultSmsParams {
  testTitle: string;
  testDate: string;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  isPassed: boolean;
  dedupeKey?: string;
}

export function buildResultSmsLog(
  student: Student,
  params: ResultSmsParams,
  settings: InstitutionalSettings,
  smsSettings: SmsSettingsConfig
): SmsLogEntry {
  const passStatus = params.isPassed ? 'ڪامياب / Pass' : 'وڌيڪ محنت جي ضرورت';
  const simNumber = smsSettings.simPhoneNumber?.trim() || DEFAULT_SIM_PHONE_NUMBER;
  const messageSindhi = renderSmsTemplate(smsSettings.templates.result, {
    studentName: student.name,
    fatherName: student.fatherName || 'والد',
    grNo: student.grNo || '-',
    rollNo: student.rollNo || '-',
    className: student.currentClass,
    section: student.section || 'A',
    testTitle: params.testTitle,
    date: formatSindhiDate(params.testDate),
    obtained: params.obtainedMarks,
    total: params.totalMarks,
    percentage: Math.round(params.percentage * 10) / 10,
    grade: params.grade || '-',
    passStatus,
    schoolName: getSchoolShortLabel(settings),
    headmasterName: settings.headmasterName || 'هيڊماستر',
    simNumber
  });

  return {
    id: `sms-res-${Date.now()}-${student.id}-${Math.random().toString(36).slice(2, 6)}`,
    eventType: 'result',
    studentId: student.id,
    studentName: student.name,
    fatherName: student.fatherName || '',
    grNo: student.grNo,
    className: `${student.currentClass} (${student.section || 'A'})`,
    parentMobile: normalizePakistanMobile(student.guardianPhone) || student.guardianPhone || '',
    messageSindhi,
    status: 'pending',
    senderId: smsSettings.senderId?.trim() || DEFAULT_SMS_SENDER_ID,
    eventDate: params.testDate,
    createdAt: new Date().toISOString(),
    dedupeKey: params.dedupeKey || `result:${student.id}:${params.testTitle}:${params.testDate}:${params.obtainedMarks}`,
    metadata: {
      testTitle: params.testTitle,
      obtainedMarks: params.obtainedMarks,
      totalMarks: params.totalMarks,
      percentage: params.percentage,
      grade: params.grade
    }
  };
}

export function buildCertificateSmsLog(
  student: Student,
  certNo: string,
  certType: string,
  issueDate: string,
  settings: InstitutionalSettings,
  smsSettings: SmsSettingsConfig
): SmsLogEntry {
  const simNumber = smsSettings.simPhoneNumber?.trim() || DEFAULT_SIM_PHONE_NUMBER;
  const messageSindhi = renderSmsTemplate(smsSettings.templates.certificate, {
    studentName: student.name,
    fatherName: student.fatherName || 'والد',
    grNo: student.grNo || '-',
    rollNo: student.rollNo || '-',
    className: student.currentClass,
    certType,
    certNo,
    date: formatSindhiDate(issueDate),
    schoolName: getSchoolShortLabel(settings),
    headmasterName: settings.headmasterName || 'هيڊماستر',
    simNumber
  });

  return {
    id: `sms-cert-${Date.now()}-${student.id}-${Math.random().toString(36).slice(2, 6)}`,
    eventType: 'certificate',
    studentId: student.id,
    studentName: student.name,
    fatherName: student.fatherName || '',
    grNo: student.grNo,
    className: `${student.currentClass} (${student.section || 'A'})`,
    parentMobile: normalizePakistanMobile(student.guardianPhone) || student.guardianPhone || '',
    messageSindhi,
    status: 'pending',
    senderId: smsSettings.senderId?.trim() || DEFAULT_SMS_SENDER_ID,
    eventDate: issueDate,
    createdAt: new Date().toISOString(),
    dedupeKey: `certificate:${student.id}:${certNo}`,
    metadata: { certificateNo: certNo }
  };
}

export interface VacationSmsParams {
  startDate: string;
  endDate?: string;
  title: string;
  sindhiTitle?: string;
  details?: string;
  dedupeKey?: string;
}

export function buildVacationSmsLog(
  student: Student,
  params: VacationSmsParams,
  settings: InstitutionalSettings,
  smsSettings: SmsSettingsConfig
): SmsLogEntry {
  const simNumber = smsSettings.simPhoneNumber?.trim() || DEFAULT_SIM_PHONE_NUMBER;
  const holidayTitle = params.sindhiTitle?.trim() || params.title;
  const endDatePart =
    params.endDate && params.endDate !== params.startDate
      ? ` کان ${formatSindhiDate(params.endDate)} تائين`
      : ' تي';
  const detailsPart = params.details?.trim() ? `تفصيل: ${params.details.trim()}.` : '';
  const tpl = smsSettings.templates.vacation || DEFAULT_SINDHI_SMS_TEMPLATES.vacation;

  const messageSindhi = renderSmsTemplate(tpl, {
    studentName: student.name,
    fatherName: student.fatherName || 'والد',
    grNo: student.grNo || '-',
    rollNo: student.rollNo || '-',
    className: student.currentClass,
    holidayTitle,
    startDate: formatSindhiDate(params.startDate),
    endDatePart,
    detailsPart,
    date: formatSindhiDate(params.startDate),
    schoolName: getSchoolShortLabel(settings),
    headmasterName: settings.headmasterName || 'هيڊماستر',
    simNumber
  });

  return {
    id: `sms-vac-${Date.now()}-${student.id}-${Math.random().toString(36).slice(2, 6)}`,
    eventType: 'vacation',
    studentId: student.id,
    studentName: student.name,
    fatherName: student.fatherName || '',
    grNo: student.grNo,
    className: `${student.currentClass} (${student.section || 'A'})`,
    parentMobile: normalizePakistanMobile(student.guardianPhone) || student.guardianPhone || '',
    messageSindhi,
    status: 'pending',
    senderId: smsSettings.senderId?.trim() || DEFAULT_SMS_SENDER_ID,
    eventDate: params.startDate,
    createdAt: new Date().toISOString(),
    dedupeKey: params.dedupeKey || `vacation:${student.id}:${params.startDate}:${params.endDate || params.startDate}:${params.title}`
  };
}

export function buildNoticeSmsLog(
  student: Student,
  customText: string,
  date: string,
  settings: InstitutionalSettings,
  smsSettings: SmsSettingsConfig
): SmsLogEntry {
  const simNumber = smsSettings.simPhoneNumber?.trim() || DEFAULT_SIM_PHONE_NUMBER;
  const messageSindhi = renderSmsTemplate(smsSettings.templates.notice, {
    studentName: student.name,
    fatherName: student.fatherName || 'والد',
    grNo: student.grNo || '-',
    rollNo: student.rollNo || '-',
    className: student.currentClass,
    customText,
    date: formatSindhiDate(date),
    schoolName: getSchoolShortLabel(settings),
    headmasterName: settings.headmasterName || 'هيڊماستر',
    simNumber
  });

  return {
    id: `sms-not-${Date.now()}-${student.id}-${Math.random().toString(36).slice(2, 6)}`,
    eventType: 'notice',
    studentId: student.id,
    studentName: student.name,
    fatherName: student.fatherName || '',
    grNo: student.grNo,
    className: `${student.currentClass} (${student.section || 'A'})`,
    parentMobile: normalizePakistanMobile(student.guardianPhone) || student.guardianPhone || '',
    messageSindhi,
    status: 'pending',
    senderId: smsSettings.senderId?.trim() || DEFAULT_SMS_SENDER_ID,
    eventDate: date,
    createdAt: new Date().toISOString()
  };
}

export function buildDeviceSmsUri(phone: string, message: string): string {
  const cleanPhone = normalizePakistanMobile(phone) || phone.replace(/[^\d+]/g, '');
  const encodedBody = encodeURIComponent(message);
  return `sms:${cleanPhone}?body=${encodedBody}`;
}

export function buildGroupDeviceSmsUri(phones: string[], message: string): string {
  const unique = Array.from(
    new Set(
      phones
        .map(p => normalizePakistanMobile(p) || p.replace(/[^\d+]/g, ''))
        .filter(Boolean)
    )
  );
  if (unique.length === 0) return '';
  return `sms:${unique.join(',')}?body=${encodeURIComponent(message)}`;
}

export function buildCommonAbsentGroupMessage(
  date: string,
  settings: InstitutionalSettings,
  simNumber = DEFAULT_SIM_PHONE_NUMBER
): string {
  return `اسلام عليڪم! ${getSchoolShortLabel(settings)} (${SCHOOL_TAG_LABEL} · رابطو: ${simNumber}) پاران اطلاع هجي ته اڄ تاريخ ${formatSindhiDate(date)} تي اوهان جو ٻار اسڪول مان غيرحاضر (Absent) آهي. مهرباني ڪري غيرحاضري جو سبب ٻڌايو يا ٻار کي باقاعدگي سان اسڪول موڪليو. هيڊماستر: ${settings.headmasterName || 'هيڊماستر'}`;
}

export function buildCommonBatchMessageFromLogs(
  logs: SmsLogEntry[],
  settings: InstitutionalSettings,
  simNumber = DEFAULT_SIM_PHONE_NUMBER
): string {
  if (logs.length === 0) return '';
  if (logs.length === 1) return logs[0].messageSindhi;

  const first = logs[0];
  const allSameEvent = logs.every(l => l.eventType === first.eventType);
  if (allSameEvent && first.eventType === 'absent') {
    return buildCommonAbsentGroupMessage(first.eventDate, settings, simNumber);
  }
  if (allSameEvent && first.eventType === 'vacation') {
    return first.messageSindhi
      .replace(/محترم\s+.*?\s+صاحب،/, 'محترم والدين،')
      .trim();
  }
  if (allSameEvent && first.eventType === 'notice') {
    return first.messageSindhi
      .replace(/محترم\s+.*?\s+صاحب،/, 'محترم والدين،')
      .replace(/\([^)]*-\s*ڪلاس[^)]*\)/g, '')
      .trim();
  }
  return `اسلام عليڪم! ${getSchoolShortLabel(settings)} (${SCHOOL_TAG_LABEL} · رابطو: ${simNumber}) طرفان اهم تعليمي اطلاع: مهرباني ڪري پنهنجي ٻار جي حاضري ۽ تعليمي رپورٽ لاءِ اسڪول سان رابطو ڪريو. تاريخ: ${formatSindhiDate(first.eventDate)}`;
}

export interface SmsBatchGroup {
  batchNumber: number;
  totalBatches: number;
  logs: SmsLogEntry[];
  phones: string[];
  message: string;
  smsUri: string;
}

export function buildGroupSmsBatches(
  logs: SmsLogEntry[],
  settings: InstitutionalSettings,
  simNumber = DEFAULT_SIM_PHONE_NUMBER,
  chunkSize = 20
): SmsBatchGroup[] {
  const validLogs = logs.filter(l => isValidParentMobile(l.parentMobile));
  if (validLogs.length === 0) return [];

  const chunks: SmsLogEntry[][] = [];
  for (let i = 0; i < validLogs.length; i += chunkSize) {
    chunks.push(validLogs.slice(i, i + chunkSize));
  }

  return chunks.map((chunk, idx) => {
    const phones = Array.from(
      new Set(
        chunk
          .map(l => normalizePakistanMobile(l.parentMobile) || l.parentMobile.replace(/[^\d+]/g, ''))
          .filter(Boolean)
      )
    );
    const message = buildCommonBatchMessageFromLogs(chunk, settings, simNumber);
    const smsUri =
      chunk.length === 1
        ? buildDeviceSmsUri(chunk[0].parentMobile, chunk[0].messageSindhi)
        : buildGroupDeviceSmsUri(phones, message);
    return {
      batchNumber: idx + 1,
      totalBatches: chunks.length,
      logs: chunk,
      phones,
      message,
      smsUri
    };
  });
}

export function buildWhatsAppUri(phone: string, message: string): string {
  const cleanDigits = (normalizePakistanMobile(phone) || phone).replace(/\D/g, '');
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export const SMS_EVENT_LABELS: Record<SmsEventType, { en: string; sd: string; color: string }> = {
  admission: { en: 'New Admission', sd: 'نئون داخلو', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  absent: { en: 'Absent Alert', sd: 'غيرحاضري اطلاع', color: 'bg-rose-50 text-rose-800 border-rose-200' },
  result: { en: 'Result / Test Marks', sd: 'نتيجو / مارڪون', color: 'bg-blue-50 text-blue-800 border-blue-200' },
  certificate: { en: 'Certificate Issued', sd: 'سرٽيفڪيٽ', color: 'bg-purple-50 text-purple-800 border-purple-200' },
  vacation: { en: 'Vacation / Holiday', sd: 'موڪل / تعطيل', color: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  notice: { en: 'School Notice', sd: 'اسڪول اطلاع', color: 'bg-amber-50 text-amber-800 border-amber-200' }
};
