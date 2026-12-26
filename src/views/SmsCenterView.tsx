import React, { useEffect, useMemo, useState } from 'react';
import {
  MessageSquareText,
  Send,
  CheckCircle2,
  Clock,
  Phone,
  Search,
  Trash2,
  Copy,
  Check,
  UserPlus,
  UserX,
  Award,
  Megaphone,
  Settings2,
  ExternalLink,
  Smartphone,
  Edit3,
  RotateCcw,
  Download,
  AlertCircle,
  Loader2,
  ChevronRight,
  RefreshCw
} from 'lucide-react';
import {
  AttendanceRecord,
  InstitutionalSettings,
  MarksRecord,
  SmsEventType,
  SmsGatewayStatusInfo,
  SmsLogEntry,
  SmsSettingsConfig,
  Student,
  StudentClass,
  StudentTestRecord
} from '../types';
import { ALL_CLASSES } from '../lib/utils';
import {
  buildAbsentSmsLog,
  buildAdmissionSmsLog,
  buildCommonBatchMessageFromLogs,
  buildDeviceSmsUri,
  buildGroupDeviceSmsUri,
  buildGroupSmsBatches,
  buildNoticeSmsLog,
  buildResultSmsLog,
  buildVacationSmsLog,
  buildWhatsAppUri,
  DEFAULT_SIM_PHONE_NUMBER,
  DEFAULT_SINDHI_SMS_TEMPLATES,
  DEFAULT_SMS_SENDER_ID,
  isValidParentMobile,
  normalizePakistanMobile,
  SCHOOL_TAG_LABEL,
  SMS_EVENT_LABELS
} from '../lib/sindhiSms';

interface SmsCenterViewProps {
  students: Student[];
  attendance: AttendanceRecord[];
  marksRecords: MarksRecord[];
  studentTestRecords: StudentTestRecord[];
  smsLogs: SmsLogEntry[];
  smsSettings: SmsSettingsConfig;
  settings: InstitutionalSettings;
  onSaveSmsLogs: (logs: SmsLogEntry[]) => void;
  onSaveSmsSettings: (cfg: SmsSettingsConfig) => void;
  onSaveStudents: (students: Student[]) => void;
}

const SINDHI_NOTICE_PRESETS: Array<{ label: string; text: string }> = [
  {
    label: 'PTM / والدين سان ملاقات',
    text: 'سڀاڻي اسڪول ۾ والدين سان اهم تعليمي ملاقات (PTM) رکي وئي آهي، مهرباني ڪري پنهنجي ٻار جي تعليمي ترقي لاءِ ضرور تشريف آڻيو'
  },
  {
    label: 'Exam Alert / امتحانن جو اطلاع',
    text: 'اسڪول جا ساليانا/ماهوار امتحان شروع ٿيڻ وارا آهن، مهرباني ڪري ٻار کي روزانو اسڪول موڪليو ۽ تياري ڪرايو'
  },
  {
    label: 'Holiday Notice / موڪل جو اطلاع',
    text: 'سرڪاري اعلان موجب اسڪول ۾ عام موڪل آهي، ايندڙ ڪم واري ڏينهن اسڪول معمول مطابق کوليو ويندو'
  },
  {
    label: 'Uniform & Discipline / يونيفارم ۽ وقت',
    text: 'مهرباني ڪري پنهنجي ٻار کي مڪمل اسڪول يونيفارم ۽ صاف سٿري حالت ۾ مقرر وقت تي اسڪول موڪليو'
  }
];

export const SmsCenterView: React.FC<SmsCenterViewProps> = ({
  students,
  attendance,
  marksRecords,
  studentTestRecords,
  smsLogs,
  smsSettings,
  settings,
  onSaveSmsLogs,
  onSaveSmsSettings,
  onSaveStudents
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'queue' | 'generate' | 'settings'>('queue');
  const [eventFilter, setEventFilter] = useState<SmsEventType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'failed' | 'dispatched'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMessageDraft, setEditMessageDraft] = useState('');
  const [editMobileDraft, setEditMobileDraft] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isGatewaySending, setIsGatewaySending] = useState(false);
  const [serverSmsStatus, setServerSmsStatus] = useState<SmsGatewayStatusInfo | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [selectedSetupGuide, setSelectedSetupGuide] = useState<'sim_smsgate' | 'sim_textbee' | 'branded_veevotech'>('sim_smsgate');
  const [copiedSecretKey, setCopiedSecretKey] = useState<string | null>(null);

  // Live Test SMS Diagnostic state
  const [testPhone, setTestPhone] = useState<string>(smsSettings.simPhoneNumber || DEFAULT_SIM_PHONE_NUMBER);
  const [testMessage, setTestMessage] = useState<string>('اسلام عليڪم! هي اسڪول جي خودڪار سنڌي SMS سسٽم جو ٽيسٽ پيغام آهي.');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const refreshServerStatus = async () => {
    setIsCheckingStatus(true);
    try {
      const res = await fetch('/api/sms-status');
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.configured === 'boolean') {
          setServerSmsStatus(data);
        }
      }
    } catch {
      // Ignore network hiccup
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    refreshServerStatus();
    const onOn = () => {
      setIsOnline(true);
      refreshServerStatus();
    };
    const onOff = () => setIsOnline(false);
    window.addEventListener('online', onOn);
    window.addEventListener('offline', onOff);
    return () => {
      window.removeEventListener('online', onOn);
      window.removeEventListener('offline', onOff);
    };
  }, []);

  // Quick Generator states
  const todayStr = new Date().toISOString().split('T')[0];
  const [absentDate, setAbsentDate] = useState<string>(todayStr);
  const [genClass, setGenClass] = useState<StudentClass | 'ALL'>('ALL');
  const [customNoticeText, setCustomNoticeText] = useState<string>(SINDHI_NOTICE_PRESETS[0].text);
  const [selectedNoticeStudentIds, setSelectedNoticeStudentIds] = useState<Set<string>>(new Set());
  const [selectedTestTitle, setSelectedTestTitle] = useState<string>('');
  const [vacationTitle, setVacationTitle] = useState<string>('سياري / گرمين جون موڪلون (School Vacation)');
  const [vacationStartDate, setVacationStartDate] = useState<string>(todayStr);
  const [vacationEndDate, setVacationEndDate] = useState<string>(todayStr);
  const [vacationDetails, setVacationDetails] = useState<string>('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3500);
  };

  const handleCopySecretKey = async (keyName: string) => {
    try {
      await navigator.clipboard.writeText(keyName);
      setCopiedSecretKey(keyName);
      window.setTimeout(() => setCopiedSecretKey(null), 1600);
    } catch {
      showToast(`Copy secret key manually: ${keyName}`);
    }
  };

  // Counts
  const pendingCount = useMemo(
    () => smsLogs.filter(l => l.status === 'pending' || l.status === 'failed').length,
    [smsLogs]
  );
  const dispatchedTodayCount = useMemo(
    () => smsLogs.filter(l => l.status === 'dispatched' && l.dispatchedAt?.startsWith(todayStr)).length,
    [smsLogs, todayStr]
  );
  const missingPhonePendingCount = useMemo(
    () => smsLogs.filter(l => l.status !== 'dispatched' && !isValidParentMobile(l.parentMobile)).length,
    [smsLogs]
  );
  const isAutoGatewayConfigured = Boolean(serverSmsStatus?.configured || smsSettings.gatewayWebhookUrl?.trim());
  const effectiveSenderId = serverSmsStatus?.senderId || smsSettings.senderId?.trim() || DEFAULT_SMS_SENDER_ID;
  const effectiveSimNumber = serverSmsStatus?.simNumber || smsSettings.simPhoneNumber || DEFAULT_SIM_PHONE_NUMBER;

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return smsLogs.filter(log => {
      if (eventFilter !== 'all' && log.eventType !== eventFilter) return false;
      if (statusFilter !== 'all' && log.status !== statusFilter) return false;
      if (q) {
        const hay = `${log.studentName} ${log.fatherName} ${log.grNo || ''} ${log.parentMobile} ${log.messageSindhi}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [smsLogs, eventFilter, statusFilter, searchQuery]);

  // Pending valid logs for Rapid Dispatch & 1-Click Send All via SIM 03491434794
  const validPendingLogs = useMemo(
    () => smsLogs.filter(l => l.status !== 'dispatched' && isValidParentMobile(l.parentMobile)),
    [smsLogs]
  );
  const nextPendingSms = validPendingLogs[0] || null;

  const batchFilteredPendingLogs = useMemo(() => {
    const filteredValid = filteredLogs.filter(l => l.status !== 'dispatched' && isValidParentMobile(l.parentMobile));
    return filteredValid.length > 0 ? filteredValid : validPendingLogs;
  }, [filteredLogs, validPendingLogs]);

  const smsBatches = useMemo(
    () => buildGroupSmsBatches(batchFilteredPendingLogs, settings, effectiveSimNumber, 20),
    [batchFilteredPendingLogs, settings, effectiveSimNumber]
  );

  const batchPhoneSmsUri = useMemo(() => {
    if (smsBatches.length > 0) return smsBatches[0].smsUri;
    if (batchFilteredPendingLogs.length === 0) return '';
    const msg = buildCommonBatchMessageFromLogs(batchFilteredPendingLogs, settings, effectiveSimNumber);
    return buildGroupDeviceSmsUri(
      batchFilteredPendingLogs.map(l => l.parentMobile),
      msg
    );
  }, [smsBatches, batchFilteredPendingLogs, settings, effectiveSimNumber]);

  const markDispatched = (id: string, channel: SmsLogEntry['dispatchChannel']) => {
    const updated = smsLogs.map(log =>
      log.id === id
        ? {
            ...log,
            status: 'dispatched' as const,
            dispatchChannel: channel,
            dispatchedAt: new Date().toISOString(),
            senderId: effectiveSimNumber,
            errorMessage: undefined
          }
        : log
    );
    onSaveSmsLogs(updated);
  };

  const markBatchDispatched = (ids: string[], channel: SmsLogEntry['dispatchChannel']) => {
    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();
    const updated = smsLogs.map(log =>
      idSet.has(log.id)
        ? {
            ...log,
            status: 'dispatched' as const,
            dispatchChannel: channel,
            dispatchedAt: nowIso,
            senderId: effectiveSimNumber,
            errorMessage: undefined
          }
        : log
    );
    onSaveSmsLogs(updated);
    showToast(`Marked ${ids.length} SMS as sent via SIM ${effectiveSimNumber}!`);
  };

  const handleCopySms = async (log: SmsLogEntry) => {
    try {
      await navigator.clipboard.writeText(log.messageSindhi);
      setCopiedId(log.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      showToast('Copy failed — select text manually.');
    }
  };

  const handleStartEdit = (log: SmsLogEntry) => {
    setEditingId(log.id);
    setEditMessageDraft(log.messageSindhi);
    setEditMobileDraft(log.parentMobile);
  };

  const handleSaveEdit = (log: SmsLogEntry) => {
    const cleanPhone = normalizePakistanMobile(editMobileDraft) || editMobileDraft.trim();
    const updatedLogs = smsLogs.map(item =>
      item.id === log.id
        ? { ...item, messageSindhi: editMessageDraft.trim() || item.messageSindhi, parentMobile: cleanPhone }
        : item
    );
    onSaveSmsLogs(updatedLogs);

    // Also update student record's guardianPhone if missing or changed
    if (log.studentId && cleanPhone) {
      const targetStudent = students.find(s => s.id === log.studentId);
      if (targetStudent && targetStudent.guardianPhone !== cleanPhone) {
        onSaveStudents(
          students.map(s => (s.id === log.studentId ? { ...s, guardianPhone: cleanPhone } : s))
        );
      }
    }

    setEditingId(null);
    showToast('SMS message & parent mobile updated.');
  };

  const handleDeleteLog = (id: string) => {
    onSaveSmsLogs(smsLogs.filter(l => l.id !== id));
  };

  const handleClearDispatched = () => {
    const remaining = smsLogs.filter(l => l.status !== 'dispatched');
    onSaveSmsLogs(remaining);
    showToast('Cleared dispatched SMS history.');
  };

  const appendUniqueSmsLogs = (incoming: SmsLogEntry[]) => {
    if (incoming.length === 0) {
      showToast('No matching students found for SMS generation.');
      return;
    }
    const existingKeys = new Set(smsLogs.map(l => l.dedupeKey).filter(Boolean));
    const fresh = incoming.filter(item => !item.dedupeKey || !existingKeys.has(item.dedupeKey));
    if (fresh.length === 0) {
      showToast('Sindhi SMS already exists in queue for these records.');
      setActiveSubTab('queue');
      return;
    }
    onSaveSmsLogs([...fresh, ...smsLogs]);
    showToast(`Generated ${fresh.length} Sindhi SMS message(s) in queue!`);
    setActiveSubTab('queue');
  };

  // Generator 1: Absent students for selected date
  const absentCandidates = useMemo(() => {
    const absentIds = new Set(
      attendance
        .filter(a => a.date === absentDate && a.status === 'Absent')
        .map(a => a.studentId)
    );
    return students.filter(
      s => absentIds.has(s.id) && (genClass === 'ALL' || s.currentClass === genClass)
    );
  }, [attendance, absentDate, students, genClass]);

  const handleGenerateAbsentSms = () => {
    const logs = absentCandidates.map(s => buildAbsentSmsLog(s, absentDate, settings, smsSettings));
    appendUniqueSmsLogs(logs);
  };

  // Generator 2: Available test/exam batches
  const availableResultBatches = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number; items: Array<{ studentId: string; testTitle: string; testDate: string; obtained: number; total: number; pct: number; grade: string; isPassed: boolean }> }>();
    studentTestRecords.forEach(tr => {
      const k = `test::${tr.testTitle}::${tr.testDate}`;
      if (!map.has(k)) {
        map.set(k, { key: k, label: `${tr.testTitle} (${tr.testDate})`, count: 0, items: [] });
      }
      const entry = map.get(k)!;
      entry.count++;
      entry.items.push({
        studentId: tr.studentId,
        testTitle: tr.testTitle,
        testDate: tr.testDate,
        obtained: tr.obtainedMarks,
        total: tr.totalMarks,
        pct: tr.percentage,
        grade: tr.grade || '-',
        isPassed: tr.isPassed
      });
    });
    marksRecords.forEach(mr => {
      const k = `term::${mr.examTerm}::${mr.studentClass}`;
      if (!map.has(k)) {
        map.set(k, { key: k, label: `${mr.examTerm} — ${mr.studentClass}`, count: 0, items: [] });
      }
      const entry = map.get(k)!;
      entry.count++;
      entry.items.push({
        studentId: mr.studentId,
        testTitle: mr.examTerm,
        testDate: mr.testDate || todayStr,
        obtained: mr.totalObtainedMarks,
        total: mr.totalMaxMarks,
        pct: mr.percentage,
        grade: mr.grade,
        isPassed: mr.isPassed
      });
    });
    return Array.from(map.values());
  }, [studentTestRecords, marksRecords, todayStr]);

  const handleGenerateResultBatchSms = () => {
    const batch = availableResultBatches.find(b => b.key === selectedTestTitle) || availableResultBatches[0];
    if (!batch) {
      showToast('No test or exam results saved yet.');
      return;
    }
    const logs: SmsLogEntry[] = [];
    batch.items.forEach(item => {
      const st = students.find(s => s.id === item.studentId);
      if (!st) return;
      if (genClass !== 'ALL' && st.currentClass !== genClass) return;
      logs.push(
        buildResultSmsLog(
          st,
          {
            testTitle: item.testTitle,
            testDate: item.testDate,
            obtainedMarks: item.obtained,
            totalMarks: item.total,
            percentage: item.pct,
            grade: item.grade,
            isPassed: item.isPassed
          },
          settings,
          smsSettings
        )
      );
    });
    appendUniqueSmsLogs(logs);
  };

  // Generator 3: Recent Admissions
  const recentAdmittedStudents = useMemo(() => {
    return [...students]
      .filter(s => s.status === 'Active' && (genClass === 'ALL' || s.currentClass === genClass))
      .sort((a, b) => (b.admissionDate || '').localeCompare(a.admissionDate || ''))
      .slice(0, 15);
  }, [students, genClass]);

  const handleGenerateAdmissionForStudent = (student: Student) => {
    appendUniqueSmsLogs([buildAdmissionSmsLog(student, settings, smsSettings)]);
  };

  // Generator 4: Custom Class / Student Sindhi Notice
  const activeClassStudents = useMemo(
    () =>
      students
        .filter(s => s.status === 'Active' && (genClass === 'ALL' || s.currentClass === genClass))
        .sort((a, b) => a.rollNo - b.rollNo),
    [students, genClass]
  );

  const handleGenerateCustomNotice = () => {
    if (!customNoticeText.trim()) {
      showToast('Please enter a Sindhi notice message.');
      return;
    }
    const targetList =
      selectedNoticeStudentIds.size > 0
        ? activeClassStudents.filter(s => selectedNoticeStudentIds.has(s.id))
        : activeClassStudents;
    const logs = targetList.map(s => buildNoticeSmsLog(s, customNoticeText.trim(), todayStr, settings, smsSettings));
    appendUniqueSmsLogs(logs);
  };

  const handleGenerateVacationSms = () => {
    if (!vacationTitle.trim()) {
      showToast('Please enter a vacation / holiday title.');
      return;
    }
    const logs = activeClassStudents.map(s =>
      buildVacationSmsLog(
        s,
        {
          startDate: vacationStartDate || todayStr,
          endDate: vacationEndDate || vacationStartDate || todayStr,
          title: vacationTitle.trim(),
          details: vacationDetails.trim() || undefined
        },
        settings,
        smsSettings
      )
    );
    appendUniqueSmsLogs(logs);
  };

  // Automated Server / Gateway Bulk Dispatch (supports single log retry or all pending/failed)
  const handleSendPendingViaGateway = async (onlyLog?: SmsLogEntry) => {
    if (!isAutoGatewayConfigured) {
      showToast('Add server SMS Gateway Secrets in AI Studio Settings -> Secrets, or enter a custom Webhook URL below.');
      setActiveSubTab('settings');
      return;
    }
    const targets = onlyLog
      ? isValidParentMobile(onlyLog.parentMobile)
        ? [onlyLog]
        : []
      : smsLogs.filter(l => l.status !== 'dispatched' && isValidParentMobile(l.parentMobile));

    if (targets.length === 0) {
      showToast('No pending SMS with valid parent mobile numbers.');
      return;
    }

    setIsGatewaySending(true);
    try {
      const res = await fetch('/api/send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gatewayUrl: smsSettings.gatewayWebhookUrl || '',
          senderId: effectiveSenderId,
          preferredDispatchMode: smsSettings.preferredDispatchMode || 'sim_03491434794',
          prependSenderInSimMode: smsSettings.prependSenderInSimMode !== false,
          messages: targets.slice(0, 120).map(l => ({
            id: l.id,
            to: l.parentMobile,
            message: l.messageSindhi
          }))
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gateway dispatch failed.');
      }
      if (data.providerConfigured === false) {
        showToast('Server SMS gateway secrets are not configured yet.');
        setActiveSubTab('settings');
        return;
      }

      const resultMap = new Map<string, { ok: boolean; error?: string }>();
      (data.results || []).forEach((r: any) => {
        if (r?.id) resultMap.set(String(r.id), { ok: Boolean(r.ok), error: r.error });
      });
      const nowIso = new Date().toISOString();
      onSaveSmsLogs(
        smsLogs.map(l => {
          const r = resultMap.get(l.id);
          if (!r) return l;
          return r.ok
            ? {
                ...l,
                status: 'dispatched',
                dispatchChannel: 'gateway_api',
                dispatchedAt: nowIso,
                senderId: data.senderId || effectiveSenderId,
                errorMessage: undefined
              }
            : {
                ...l,
                status: 'failed',
                senderId: data.senderId || effectiveSenderId,
                errorMessage: r.error || 'Carrier delivery failed'
              };
        })
      );
      showToast(
        data.sentCount > 0
          ? `Dispatched ${data.sentCount} of ${data.total} Sindhi SMS as ${data.senderId || effectiveSenderId}!`
          : `Failed to deliver ${data.total} SMS — check gateway credentials.`
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not reach SMS Gateway.');
    } finally {
      setIsGatewaySending(false);
    }
  };

  const handleSendTestSms = async () => {
    if (!isValidParentMobile(testPhone)) {
      setTestResult({ ok: false, message: 'Enter a valid Pakistani mobile number (e.g. 03491434794).' });
      return;
    }
    setIsSendingTest(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/test-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: testPhone,
          message: testMessage,
          senderId: effectiveSenderId,
          gatewayUrl: smsSettings.gatewayWebhookUrl || '',
          preferredDispatchMode: smsSettings.preferredDispatchMode || 'sim_03491434794',
          prependSenderInSimMode: smsSettings.prependSenderInSimMode !== false
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Test SMS failed.');
      }
      if (data?.providerConfigured === false) {
        setTestResult({
          ok: false,
          message: 'Server SMS secrets are not added yet. Follow Step 1–2 below to connect SIM 03491434794 or VeevoTech in AI Studio Settings -> Secrets.'
        });
      } else if (data?.sentCount > 0) {
        setTestResult({
          ok: true,
          message: `Test SMS sent via ${data.providerLabel || data.mode} to ${normalizePakistanMobile(testPhone) || testPhone}!`
        });
      } else {
        setTestResult({
          ok: false,
          message: data?.error || data?.results?.[0]?.error || 'Gateway returned an error during dispatch.'
        });
      }
    } catch (err: any) {
      setTestResult({ ok: false, message: err?.message || 'Failed to contact server /api/test-sms endpoint.' });
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Date', 'Event', 'Student Name', 'Father Name', 'Class', 'Parent Mobile', 'Status', 'Sindhi SMS'];
    const rows = filteredLogs.map(l => [
      l.eventDate,
      l.eventType,
      `"${l.studentName}"`,
      `"${l.fatherName}"`,
      `"${l.className || ''}"`,
      `"${l.parentMobile}"`,
      l.status,
      `"${l.messageSindhi.replace(/"/g, '""')}"`
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sindhi_parent_sms_${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2.5">
          <CheckCircle2 size={17} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-600/10 text-emerald-700 flex items-center justify-center shrink-0">
            <MessageSquareText size={22} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Parent Sindhi SMS Center
              </h1>
              <span className="text-sm font-semibold text-emerald-700" dir="rtl">
                والدين ڏانهن خودڪار سنڌي SMS
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
              <span>{pendingCount} Pending</span>
              <span aria-hidden="true">·</span>
              <span>{dispatchedTodayCount} Sent Today</span>
              {missingPhonePendingCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-semibold">{missingPhonePendingCount} Missing Mobile</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('queue')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'queue'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            SMS Outbox ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('generate')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'generate'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Generate / Bulk SMS
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('settings')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'settings'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sindhi Templates & Gateway
          </button>
        </div>
      </div>

      {/* TAB 1: OUTBOX & RAPID DISPATCH */}
      {activeSubTab === 'queue' && (
        <div className="space-y-5">
          {/* Auto-Dispatch Carrier & Offline SIM Status Strip */}
          <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              !isOnline
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                : isAutoGatewayConfigured
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                : 'bg-amber-50/80 border-amber-200 text-amber-950'
            }`}
          >
            <div className="space-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  {!isOnline
                    ? `100% Offline SIM Mode Active · ${effectiveSimNumber} (${SCHOOL_TAG_LABEL}) — Zero Internet Needed`
                    : isAutoGatewayConfigured
                    ? `Auto-SMS Active · ${serverSmsStatus?.providerLabel || 'Server Gateway'} · Tag: ${effectiveSenderId}`
                    : `Auto-SMS Ready · SIM ${effectiveSimNumber} / Sender "${effectiveSenderId}" — Offline & Online Supported`}
                </span>
              </div>
              <p className="text-[11px] opacity-85">
                {!isOnline
                  ? `Even without internet/data, tap "One-Click Send All (${batchFilteredPendingLogs.length})" below to open your phone Messaging app with all parents pre-filled and send immediately from SIM ${effectiveSimNumber}.`
                  : isAutoGatewayConfigured
                  ? 'New Admissions, Absent Attendance, Vacations, Marks, and Certificates send automatically right on submit — plus Offline Phone Send All always works as instant backup.'
                  : 'Submitting admissions, absent attendance, or holidays prepares Sindhi SMS instantly. Use One-Click Send All offline via phone SIM 03491434794 or connect SMSGate once.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveSubTab('settings')}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                {isAutoGatewayConfigured ? 'Gateway & Test SMS' : 'Setup SIM 03491434794 / GBELS AGSPM'}
              </button>
            </div>
          </div>

          {/* Rapid Dispatch Spot for 1-Click Batch Send OR Next Pending SMS */}
          {nextPendingSms && (
            <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span className="font-bold text-emerald-400">
                    {batchFilteredPendingLogs.length > 1
                      ? `1-Click Batch Ready (${batchFilteredPendingLogs.length} Parents · SIM ${effectiveSimNumber})`
                      : `Next Ready to Send (SIM ${effectiveSimNumber})`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-white">{nextPendingSms.studentName}</span>
                  <span aria-hidden="true">·</span>
                  <span>S/O {nextPendingSms.fatherName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">{nextPendingSms.parentMobile}</span>
                </div>
                <p
                  dir="rtl"
                  className="text-sm leading-relaxed text-slate-100 bg-slate-800/80 border border-slate-700 rounded-xl px-3.5 py-2.5"
                >
                  {nextPendingSms.messageSindhi}
                </p>
              </div>

              <div className="flex flex-wrap lg:flex-col items-stretch gap-2 shrink-0">
                {smsBatches.length > 0 && (
                  <a
                    href={smsBatches[0].smsUri}
                    onClick={() => {
                      const ids = smsBatches[0].logs.map(l => l.id);
                      window.setTimeout(() => markBatchDispatched(ids, 'device_sms'), 450);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition-colors whitespace-nowrap"
                  >
                    <Send size={15} />
                    One-Click Offline Send All ({smsBatches[0].logs.length}{smsBatches.length > 1 ? ` · Batch 1/${smsBatches.length}` : ''}) via {effectiveSimNumber}
                  </a>
                )}
                {smsBatches.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {smsBatches.slice(1).map(batch => (
                      <a
                        key={batch.batchNumber}
                        href={batch.smsUri}
                        onClick={() => {
                          const ids = batch.logs.map(l => l.id);
                          window.setTimeout(() => markBatchDispatched(ids, 'device_sms'), 450);
                        }}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold whitespace-nowrap"
                      >
                        Batch {batch.batchNumber}/{batch.totalBatches} ({batch.logs.length})
                      </a>
                    ))}
                  </div>
                )}
                <a
                  href={buildDeviceSmsUri(nextPendingSms.parentMobile, nextPendingSms.messageSindhi)}
                  onClick={() => {
                    const id = nextPendingSms.id;
                    window.setTimeout(() => markDispatched(id, 'device_sms'), 450);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <Smartphone size={15} />
                  Send Single Phone SMS ({effectiveSimNumber})
                  <ChevronRight size={14} />
                </a>
                <a
                  href={buildWhatsAppUri(nextPendingSms.parentMobile, nextPendingSms.messageSindhi)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => markDispatched(nextPendingSms.id, 'whatsapp')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <ExternalLink size={14} />
                  Send via WhatsApp
                </a>
              </div>
            </div>
          )}

          {/* Filter Toolbar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search student, phone, GR..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <select
                value={eventFilter}
                onChange={e => setEventFilter(e.target.value as any)}
                className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl bg-white"
              >
                <option value="all">All Events</option>
                <option value="absent">Absent Alerts</option>
                <option value="admission">New Admissions</option>
                <option value="result">Exam & Test Results</option>
                <option value="certificate">Certificates</option>
                <option value="vacation">Vacations & Holidays</option>
                <option value="notice">Custom Notices</option>
              </select>

              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending Only</option>
                <option value="failed">Failed Delivery</option>
                <option value="dispatched">Dispatched</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {smsBatches.length > 0 && batchPhoneSmsUri && (
                <a
                  href={batchPhoneSmsUri}
                  onClick={() => {
                    const ids = smsBatches[0].logs.map(l => l.id);
                    window.setTimeout(() => markBatchDispatched(ids, 'device_sms'), 450);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  <Smartphone size={14} />
                  1-Click Offline Send All ({smsBatches[0].logs.length}{smsBatches.length > 1 ? ` / ${batchFilteredPendingLogs.length}` : ''})
                </a>
              )}
              {isAutoGatewayConfigured && pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleSendPendingViaGateway()}
                  disabled={isGatewaySending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {isGatewaySending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  Auto-Send Pending ({pendingCount})
                </button>
              )}
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredLogs.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download size={14} />
                Export CSV
              </button>
              {smsLogs.some(l => l.status === 'dispatched') && (
                <button
                  type="button"
                  onClick={handleClearDispatched}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Trash2 size={14} />
                  Clear Sent
                </button>
              )}
            </div>
          </div>

          {/* Empty State or SMS List */}
          {filteredLogs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <MessageSquareText size={32} className="mx-auto text-slate-300" />
              <h3 className="text-sm font-bold text-slate-800">No Sindhi SMS Messages in Outbox</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Sindhi SMS notifications are generated automatically whenever a new student is admitted, marked absent in attendance, or when exam/test marks are saved. You can also generate bulk SMS manually.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab('generate')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Generate Sindhi SMS Now
              </button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
              {filteredLogs.map(log => {
                const ev = SMS_EVENT_LABELS[log.eventType];
                const hasPhone = isValidParentMobile(log.parentMobile);
                const isEditing = editingId === log.id;

                return (
                  <div key={log.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/60 transition-colors">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900">{log.studentName}</span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="text-slate-600">S/O {log.fatherName || '—'}</span>
                        {log.className && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-slate-600">{log.className}</span>
                          </>
                        )}
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-700">{ev.en} ({ev.sd})</span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] font-semibold text-emerald-700">
                          From: {log.senderId || effectiveSenderId}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500 tabular-nums">{log.eventDate}</span>
                      </div>

                      <div className="flex items-center gap-3 text-xs shrink-0">
                        {hasPhone ? (
                          <span className="font-mono font-bold text-slate-800 flex items-center gap-1 tabular-nums">
                            <Phone size={12} className="text-emerald-600" />
                            {log.parentMobile}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStartEdit(log)}
                            className="inline-flex items-center gap-1 text-amber-700 font-bold hover:underline cursor-pointer"
                          >
                            <AlertCircle size={13} />
                            Add Parent Mobile
                          </button>
                        )}

                        {log.status === 'dispatched' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                            <CheckCircle2 size={13} />
                            Sent
                          </span>
                        ) : log.status === 'failed' ? (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                            <AlertCircle size={13} />
                            Failed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                            <Clock size={13} />
                            Pending
                          </span>
                        )}
                      </div>
                    </div>

                    {log.errorMessage && log.status !== 'dispatched' && (
                      <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
                        <span>{log.errorMessage}</span>
                        {isAutoGatewayConfigured && hasPhone && (
                          <button
                            type="button"
                            onClick={() => handleSendPendingViaGateway(log)}
                            className="font-bold underline hover:no-underline cursor-pointer shrink-0"
                          >
                            Retry Auto-Send
                          </button>
                        )}
                      </div>
                    )}

                    {isEditing ? (
                      <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Parent Mobile (03xx-xxxxxxx)
                            </label>
                            <input
                              type="text"
                              value={editMobileDraft}
                              onChange={e => setEditMobileDraft(e.target.value)}
                              placeholder="+923001234567"
                              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Sindhi SMS Text (سنڌي پيغام)
                            </label>
                            <textarea
                              rows={2}
                              dir="rtl"
                              value={editMessageDraft}
                              onChange={e => setEditMessageDraft(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(log)}
                            className="px-3.5 py-1.5 text-xs font-bold bg-slate-900 text-white rounded-lg hover:bg-black cursor-pointer"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p
                        dir="rtl"
                        className="text-[13px] leading-relaxed text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-2.5 font-medium"
                      >
                        {log.messageSindhi}
                      </p>
                    )}

                    {/* Action Row */}
                    {!isEditing && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {hasPhone && (
                            <>
                              <a
                                href={buildDeviceSmsUri(log.parentMobile, log.messageSindhi)}
                                onClick={() => markDispatched(log.id, 'device_sms')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                              >
                                <Smartphone size={13} />
                                Send SMS
                              </a>
                              <a
                                href={buildWhatsAppUri(log.parentMobile, log.messageSindhi)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => markDispatched(log.id, 'whatsapp')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors"
                              >
                                <ExternalLink size={12} />
                                WhatsApp
                              </a>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopySms(log)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            {copiedId === log.id ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                            {copiedId === log.id ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(log)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            <Edit3 size={12} />
                            Edit
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {log.status !== 'dispatched' && (
                            <button
                              type="button"
                              onClick={() => markDispatched(log.id, 'clipboard')}
                              className="text-xs font-semibold text-slate-600 hover:text-emerald-700 px-2 py-1 rounded hover:bg-emerald-50 cursor-pointer"
                            >
                              Mark Sent
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteLog(log.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                            title="Delete SMS entry"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BULK / ON-DEMAND SINDHI SMS GENERATOR */}
      {activeSubTab === 'generate' && (
        <div className="space-y-5">
          {/* Shared Class Filter */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-semibold text-slate-700">
              Filter Students by Class before Generating SMS:
            </div>
            <select
              value={genClass}
              onChange={e => setGenClass(e.target.value as any)}
              className="px-3.5 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white"
            >
              <option value="ALL">All Classes ({students.filter(s => s.status === 'Active').length} Active)</option>
              {ALL_CLASSES.map(cls => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Card 1: Daily Absent Students */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-rose-50 text-rose-700">
                    <UserX size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Absent Alert SMS</h3>
                    <p className="text-[11px] text-slate-500">غيرحاضريءَ جو سنڌي اطلاع</p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Attendance Date
                  </label>
                  <input
                    type="date"
                    value={absentDate}
                    onChange={e => setAbsentDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 tabular-nums">
                  <strong>{absentCandidates.length}</strong> absent student(s) found on {absentDate}.
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerateAbsentSms}
                disabled={absentCandidates.length === 0}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Generate {absentCandidates.length} Absent SMS
              </button>
            </div>

            {/* Card 2: Result / Test Marks SMS */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
                    <Award size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Exam & Test Result SMS</h3>
                    <p className="text-[11px] text-slate-500">امتحان ۽ ٽيسٽ جي نتيجي جو SMS</p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Select Saved Test or Exam
                  </label>
                  <select
                    value={selectedTestTitle || (availableResultBatches[0]?.key || '')}
                    onChange={e => setSelectedTestTitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                  >
                    {availableResultBatches.length === 0 ? (
                      <option value="">No saved test or exam marks yet</option>
                    ) : (
                      availableResultBatches.map(b => (
                        <option key={b.key} value={b.key}>
                          {b.label} ({b.count} students)
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <p className="text-[11px] text-slate-500">
                  Pulls each student's obtained marks, total marks, percentage, and pass/fail status in Sindhi.
                </p>
              </div>

              <button
                type="button"
                onClick={handleGenerateResultBatchSms}
                disabled={availableResultBatches.length === 0}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Generate Result SMS Batch
              </button>
            </div>

            {/* Card 3: Recent Admissions */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                    <UserPlus size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Admission Welcome SMS</h3>
                    <p className="text-[11px] text-slate-500">نئين داخلا جو مبارڪباد SMS</p>
                  </div>
                </div>

                <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {recentAdmittedStudents.length === 0 ? (
                    <p className="p-3 text-xs text-slate-400 text-center">No active students in filter.</p>
                  ) : (
                    recentAdmittedStudents.map(st => (
                      <div key={st.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{st.name}</p>
                          <p className="text-[10.5px] text-slate-500 font-mono truncate">
                            {st.currentClass} · GR-{st.grNo}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleGenerateAdmissionForStudent(st)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] shrink-0 cursor-pointer"
                        >
                          Queue SMS
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Vacation / Holiday Bulk SMS Generator */}
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-indigo-950">
                  Vacations &amp; School Holidays Sindhi SMS (موڪل / تعطيل جو اطلاع)
                </h3>
                <p className="text-[11px] text-indigo-800">
                  Broadcast summer/winter vacations, rain closures, or gazetted holidays to all active parents via SIM {effectiveSimNumber} in 1 click.
                </p>
              </div>
              <span className="text-[11px] font-mono font-bold text-indigo-900 bg-white border border-indigo-200 px-3 py-1 rounded-lg">
                Target: {activeClassStudents.length} Students ({genClass === 'ALL' ? 'All School' : genClass})
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-indigo-950 mb-1">
                  Vacation / Holiday Title (موڪل جو نالو)
                </label>
                <input
                  type="text"
                  value={vacationTitle}
                  onChange={e => setVacationTitle(e.target.value)}
                  placeholder="e.g. سياري جون موڪلون / Winter Vacation"
                  className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-indigo-950 mb-1">From Date</label>
                <input
                  type="date"
                  value={vacationStartDate}
                  onChange={e => setVacationStartDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white font-mono border border-indigo-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-indigo-950 mb-1">To Date</label>
                <input
                  type="date"
                  value={vacationEndDate}
                  min={vacationStartDate}
                  onChange={e => setVacationEndDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white font-mono border border-indigo-200 rounded-xl"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <input
                type="text"
                value={vacationDetails}
                onChange={e => setVacationDetails(e.target.value)}
                placeholder="Optional note / reopening date (اختياري تفصيل مثال: اسڪول 2 جنوري تي کلندو)"
                className="flex-1 px-3 py-2 text-xs bg-white border border-indigo-200 rounded-xl"
              />
              <button
                type="button"
                onClick={handleGenerateVacationSms}
                disabled={activeClassStudents.length === 0}
                className="px-5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Generate Vacation SMS ({activeClassStudents.length})
              </button>
            </div>
          </div>

          {/* Card 4: Custom Sindhi School Announcement */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
                  <Megaphone size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Custom Sindhi Announcement SMS (عام سنڌي اطلاع)</h3>
                  <p className="text-[11px] text-slate-500">
                    Send PTM reminders, holiday announcements, or custom Sindhi notices to selected students or an entire class.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SINDHI_NOTICE_PRESETS.map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setCustomNoticeText(preset.text)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={3}
              dir="rtl"
              value={customNoticeText}
              onChange={e => setCustomNoticeText(e.target.value)}
              placeholder="هتي والدين لاءِ سنڌي پيغام لکو..."
              className="w-full px-4 py-3 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span>
                  Target:{' '}
                  <strong>
                    {selectedNoticeStudentIds.size > 0
                      ? `${selectedNoticeStudentIds.size} selected student(s)`
                      : `All ${activeClassStudents.length} active student(s) in ${genClass === 'ALL' ? 'School' : genClass}`}
                  </strong>
                </span>
                {selectedNoticeStudentIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedNoticeStudentIds(new Set())}
                    className="text-blue-600 font-semibold hover:underline cursor-pointer"
                  >
                    Reset to All
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleGenerateCustomNotice}
                disabled={activeClassStudents.length === 0}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Generate Personalized Sindhi SMS
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SINDHI TEMPLATES & GATEWAY SETTINGS */}
      {activeSubTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Auto-Generation Triggers */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Settings2 size={18} className="text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Automatic Sindhi SMS Rules</h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSaveSmsSettings({
                    ...smsSettings,
                    templates: { ...DEFAULT_SINDHI_SMS_TEMPLATES }
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw size={13} />
                Reset Default Sindhi
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {(
                [
                  {
                    key: 'autoGenerateOnAdmission',
                    title: 'New Student Admission',
                    desc: 'Auto-generate welcome Sindhi SMS when a student is admitted'
                  },
                  {
                    key: 'autoGenerateOnAbsent',
                    title: 'Student Marked Absent',
                    desc: 'Auto-generate parent absent alert SMS when attendance is saved'
                  },
                  {
                    key: 'autoGenerateOnResult',
                    title: 'Exam / Test Result Saved',
                    desc: 'Auto-generate marks & grade SMS when term or class test results save'
                  },
                  {
                    key: 'autoGenerateOnCertificate',
                    title: 'Certificate Issued',
                    desc: 'Auto-generate confirmation SMS when SLC/Bonafide/Character cert is issued'
                  },
                  {
                    key: 'autoGenerateOnHoliday',
                    title: 'Vacations & Holidays Added',
                    desc: 'Auto-send Sindhi Vacation/Holiday notice SMS when school holidays are saved'
                  }
                ] as const
              ).map(rule => (
                <label
                  key={rule.key}
                  className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <div>
                    <p className="font-bold text-slate-800">{rule.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{rule.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={rule.key === 'autoGenerateOnHoliday' ? smsSettings.autoGenerateOnHoliday !== false : Boolean(smsSettings[rule.key])}
                    onChange={e =>
                      onSaveSmsSettings({
                        ...smsSettings,
                        [rule.key]: e.target.checked
                      })
                    }
                    className="mt-1 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                </label>
              ))}
            </div>

            {/* Guided SIM 03491434794 vs GBELS AGSPM Masking Setup + Live Test */}
            <div className="pt-4 border-t border-slate-100 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-slate-900">
                    SIM Package ({effectiveSimNumber}) &amp; Branded Sender ({effectiveSenderId})
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Status:{' '}
                    <span className={serverSmsStatus?.configured ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                      {serverSmsStatus?.providerLabel || 'Not Configured on Server'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshServerStatus}
                  disabled={isCheckingStatus}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw size={12} className={isCheckingStatus ? 'animate-spin' : ''} />
                  Refresh Status
                </button>
              </div>

              {/* Honest Telecom Rule Notice */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-[11px] text-slate-700 leading-relaxed">
                <p className="font-bold text-slate-900">
                  Mobile SIM Package vs Branded Sender Name (اہم ڄاڻ):
                </p>
                <p>
                  1. <strong>To use your Telenor SIM 03491434794 package (Free / Rs. 0 per SMS):</strong> Connect your Android phone using <strong>SMS Gateway (sms-gate.app)</strong> or <strong>TextBee</strong> below. SMS sends automatically via SIM <code>03491434794</code> and shows <strong>GBELS AGSPM:</strong> on the first line (telecom towers display your SIM number <code>+923491434794</code>).
                </p>
                <p>
                  2. <strong>To show &ldquo;GBELS AGSPM&rdquo; as the Caller/Sender Title instead of a phone number:</strong> PTA requires a Branded SMS account (like <strong>VeevoTech</strong>) with Sender ID <code>GBELS AGSPM</code> registered; personal SIM packages cannot mask sender titles.
                </p>
              </div>

              {/* Setup Method Selector */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSelectedSetupGuide('sim_smsgate')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedSetupGuide === 'sim_smsgate' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    1. Use SIM 03491434794 (SMSGate App)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSetupGuide('sim_textbee')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedSetupGuide === 'sim_textbee' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    2. Use SIM 03491434794 (TextBee App)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSetupGuide('branded_veevotech')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedSetupGuide === 'branded_veevotech' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    3. Branded &ldquo;GBELS AGSPM&rdquo; (VeevoTech)
                  </button>
                </div>

                {selectedSetupGuide === 'sim_smsgate' && (
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 text-[11px] text-slate-700">
                    <p className="font-bold text-slate-900">
                      Step-by-Step: Send Auto-SMS Using SIM 03491434794 Package (SMSGate)
                    </p>
                    <ol className="list-decimal pl-4 space-y-1.5">
                      <li>
                        On the Android phone with SIM <strong>03491434794</strong>, install <strong>SMS Gateway for Android™</strong> from <code>sms-gate.app</code>.
                      </li>
                      <li>
                        Open the app, enable <strong>Cloud Server</strong>, and copy the <strong>Username</strong> and <strong>Password</strong> shown on the home screen.
                      </li>
                      <li>
                        In AI Studio, open <strong>Settings -&gt; Secrets</strong> and add these keys (click to copy key names):
                      </li>
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(['SMSGATE_USERNAME', 'SMSGATE_PASSWORD', 'SMS_SIM_SLOT'] as const).map(k => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleCopySecretKey(k)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-mono text-[11px] font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          {copiedSecretKey === k ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                          {k}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedSetupGuide === 'sim_textbee' && (
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 text-[11px] text-slate-700">
                    <p className="font-bold text-slate-900">
                      Step-by-Step: Send Auto-SMS Using SIM 03491434794 Package (TextBee)
                    </p>
                    <ol className="list-decimal pl-4 space-y-1.5">
                      <li>
                        Create a free account at <code>textbee.dev</code> and install the <strong>TextBee</strong> Android app on the phone with SIM <strong>03491434794</strong>.
                      </li>
                      <li>
                        Register the phone in TextBee to get your <strong>API Key</strong> and <strong>Device ID</strong>.
                      </li>
                      <li>
                        Add these secrets in AI Studio <strong>Settings -&gt; Secrets</strong>:
                      </li>
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(['TEXTBEE_API_KEY', 'TEXTBEE_DEVICE_ID', 'SMS_SIM_SLOT'] as const).map(k => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleCopySecretKey(k)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-mono text-[11px] font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          {copiedSecretKey === k ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                          {k}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedSetupGuide === 'branded_veevotech' && (
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 text-[11px] text-slate-700">
                    <p className="font-bold text-slate-900">
                      Step-by-Step: Deliver with &ldquo;GBELS AGSPM&rdquo; Sender Name (VeevoTech Pakistan)
                    </p>
                    <ol className="list-decimal pl-4 space-y-1.5">
                      <li>
                        Register an account on <strong>VeevoTech (veevotech.com)</strong> and apply for PTA Branded Masking ID <strong>GBELS AGSPM</strong> (with school authority letter).
                      </li>
                      <li>
                        Copy your <strong>API Hash</strong> from VeevoTech portal and add it to AI Studio <strong>Settings -&gt; Secrets</strong>:
                      </li>
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(['VEEVOTECH_API_HASH', 'SMS_SENDER_ID'] as const).map(k => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleCopySecretKey(k)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-mono text-[11px] font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          {copiedSecretKey === k ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                          {k}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Non-Secret Preferences */}
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveSmsSettings({
                        ...smsSettings,
                        preferredDispatchMode: 'sim_03491434794',
                        senderId: smsSettings.simPhoneNumber || DEFAULT_SIM_PHONE_NUMBER
                      })
                    }
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      (smsSettings.preferredDispatchMode || 'sim_03491434794') === 'sim_03491434794'
                        ? 'border-emerald-600 bg-emerald-50/80 text-emerald-950'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <p className="font-bold">Strict SIM 03491434794 Only (Recommended)</p>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      Every SMS delivers exclusively from school contact {effectiveSimNumber}.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveSmsSettings({
                        ...smsSettings,
                        preferredDispatchMode: 'branded_masking',
                        senderId: SCHOOL_TAG_LABEL
                      })
                    }
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      smsSettings.preferredDispatchMode === 'branded_masking'
                        ? 'border-emerald-600 bg-emerald-50/80 text-emerald-950'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <p className="font-bold">Branded Masking ({SCHOOL_TAG_LABEL})</p>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      Uses PTA-registered branded SMS API if configured in Secrets.
                    </p>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      School SIM Number (Exclusive Sender)
                    </label>
                    <input
                      type="text"
                      value={smsSettings.simPhoneNumber || ''}
                      onChange={e =>
                        onSaveSmsSettings({
                          ...smsSettings,
                          simPhoneNumber: e.target.value,
                          senderId:
                            (smsSettings.preferredDispatchMode || 'sim_03491434794') === 'sim_03491434794'
                              ? e.target.value
                              : smsSettings.senderId
                        })
                      }
                      placeholder="03491434794"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Custom SIM Gateway Webhook URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={smsSettings.gatewayWebhookUrl || ''}
                      onChange={e => onSaveSmsSettings({ ...smsSettings, gatewayWebhookUrl: e.target.value })}
                      placeholder="https://your-android-smsgate-webhook/send"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <div>
                  <p className="font-semibold text-slate-800">Include &ldquo;{SCHOOL_TAG_LABEL} ({effectiveSimNumber})&rdquo; School Header in SIM SMS</p>
                  <p className="text-[11px] text-slate-500">
                    When sending from SIM {effectiveSimNumber}, parents see both your school contact number and {SCHOOL_TAG_LABEL}.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={smsSettings.prependSenderInSimMode !== false}
                  onChange={e => onSaveSmsSettings({ ...smsSettings, prependSenderInSimMode: e.target.checked })}
                  className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
              </label>

              {/* Live Test SMS Diagnostic */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 bg-slate-50/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">Test Live Auto-SMS Connection</span>
                  <span className="text-[11px] font-mono text-slate-500">POST /api/test-sms</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={testPhone}
                    onChange={e => setTestPhone(e.target.value)}
                    placeholder="03491434794"
                    className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl bg-white tabular-nums"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    value={testMessage}
                    onChange={e => setTestMessage(e.target.value)}
                    className="sm:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleSendTestSms}
                    disabled={isSendingTest}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    {isSendingTest ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    Send Test SMS Now
                  </button>
                  {testResult && (
                    <span
                      className={`text-[11px] font-semibold ${
                        testResult.ok ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {testResult.message}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Customizable Sindhi Templates */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Editable Sindhi SMS Templates (سنڌي پيغام جا خاڪا)</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Available variables: {'{studentName}'}, {'{fatherName}'}, {'{grNo}'}, {'{rollNo}'}, {'{className}'}, {'{date}'}, {'{obtained}'}, {'{total}'}, {'{percentage}'}, {'{grade}'}, {'{schoolName}'}
              </p>
            </div>

            <div className="space-y-3 text-xs">
              {(
                [
                  { key: 'admission', label: 'New Admission SMS (نئون داخلو)' },
                  { key: 'absent', label: 'Absent Alert SMS (غيرحاضري اطلاع)' },
                  { key: 'result', label: 'Result & Marks SMS (امتحان / ٽيسٽ نتيجو)' },
                  { key: 'certificate', label: 'Certificate SMS (سرٽيفڪيٽ جاري)' },
                  { key: 'vacation', label: 'Vacations & Holidays SMS (موڪل / تعطيل)' }
                ] as const
              ).map(tpl => (
                <div key={tpl.key} className="space-y-1">
                  <label className="block font-bold text-slate-700">{tpl.label}</label>
                  <textarea
                    rows={3}
                    dir="rtl"
                    value={smsSettings.templates[tpl.key]}
                    onChange={e =>
                      onSaveSmsSettings({
                        ...smsSettings,
                        templates: {
                          ...smsSettings.templates,
                          [tpl.key]: e.target.value
                        }
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
