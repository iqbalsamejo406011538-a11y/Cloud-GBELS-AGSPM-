import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  FileText,
  User,
  Building,
  CheckCircle2,
  Share2,
  Copy,
  Calendar,
  Save,
  RotateCcw,
  Sparkles,
  ArrowRight,
  BookOpen
} from 'lucide-react';
import { Teacher, InstitutionalSettings, OutwardDakRecord, DigitalArchiveEntry } from '../types';
import { triggerPrint } from '../lib/utils';
import { captureToPdf } from '../lib/pdf-utils';
import { TeacherReportDocument, TeacherReportConfig } from './TeacherReportDocument';

interface TeacherReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  teachers: Teacher[];
  settings: InstitutionalSettings;
  initialTeacherId?: string;
  initialReportType?: 'joining' | 'relieving';
  outwardRecords?: OutwardDakRecord[];
  onSaveOutward?: (record: OutwardDakRecord) => void;
  onIssueOutward?: (data: Partial<OutwardDakRecord>) => OutwardDakRecord;
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
}

export const TeacherReportModal: React.FC<TeacherReportModalProps> = ({
  isOpen,
  onClose,
  teachers,
  settings,
  initialTeacherId,
  initialReportType = 'joining',
  outwardRecords = [],
  onSaveOutward,
  onIssueOutward,
  archive = [],
  onSaveArchive
}) => {
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    initialTeacherId || (teachers.length > 0 ? teachers[0].id : '')
  );
  const [reportType, setReportType] = useState<'joining' | 'relieving'>(initialReportType);
  const [copied, setCopied] = useState(false);
  const [savedToOutward, setSavedToOutward] = useState(false);

  const selectedTeacher = teachers.find(t => t.id === selectedTeacherId) || teachers[0];

  // Default configuration
  const [config, setConfig] = useState<TeacherReportConfig>({
    reportType: initialReportType,
    outwardNo: '',
    reportDate: new Date().toISOString().split('T')[0],
    orderNo: 'DEO(ES&HS)/ESTT/2026/894',
    orderDate: new Date().toISOString().split('T')[0],
    issuingAuthority: 'The District Education Officer (Elementary, Secondary & Higher Secondary), Tharparkar @ Mithi',
    effectDate: new Date().toISOString().split('T')[0],
    timeOfDay: 'Forenoon',
    previousStation: 'GBPS / GBLSS (Old Station)',
    newPostingStation: 'GBELS / GBLSS (New Station)',
    addressedToTitle: 'The District Education Officer (Elementary, Secondary & Higher Secondary)',
    addressedToThrough: 'The Taluka Education Officer (Elementary, Secondary & Higher Secondary), Taluka Dahli',
    subject: '',
    referenceText: '',
    contentParagraph1: '',
    contentParagraph2: '',
    copiesTo: [
      'The Director of Schools Education (Primary & Elementary / Secondary), Mirpurkhas Region.',
      'The District Education Officer (Elementary, Secondary & Higher Secondary), Tharparkar @ Mithi.',
      'The Taluka Education Officer (E,S&HS / Male / Female), Taluka Dahli.',
      'The District Accounts Officer, Tharparkar @ Mithi (for salary fixation and service roll maintenance).',
      'The Head Master / Incharge of Station concerned.',
      'The Teacher Concerned for record and compliance.',
      'Office Master File / Personal File of Teacher.'
    ],
    headmasterName: settings.headmasterName || 'Head Master',
    headmasterDesignation: settings.headmasterDesignation || 'HEAD MASTER / DDO',
    showStamp: true,
    showWatermark: true,
    showQrCode: true,
    logoSize: 80,
    reportHeight: 297,
    reportWidth: 210
  });

  // Auto-populate when teacher or report type changes or outwardRecords are updated
  useEffect(() => {
    if (!selectedTeacher) return;

    // Search for existing outward dispatch entry for this teacher & report type
    const existingOutward = (outwardRecords || []).find(r => {
      const isCategoryMatch = reportType === 'joining'
        ? (r.category === 'Teacher Joining Report' || r.category?.toLowerCase().includes('join') || r.subject?.toUpperCase().includes('JOINING'))
        : (r.category === 'Teacher Relieving Report' || r.category?.toLowerCase().includes('reliev') || r.subject?.toUpperCase().includes('RELIEVING'));
      
      const teacherKeyName = selectedTeacher.name?.toLowerCase().trim();
      const teacherPno = selectedTeacher.personalNo?.trim();
      const isTeacherMatch = (teacherPno && (r.remarks?.includes(teacherPno) || r.subject?.includes(teacherPno))) ||
        (teacherKeyName && (r.remarks?.toLowerCase().includes(teacherKeyName) || r.subject?.toLowerCase().includes(teacherKeyName)));
      
      return isCategoryMatch && isTeacherMatch;
    });

    const initialOutwardNo = existingOutward ? (existingOutward.dispatchNo || existingOutward.outwardNo || 'PENDING / AUTO') : 'PENDING / AUTO';
    const initialReportDate = existingOutward?.dispatchDate || existingOutward?.date || new Date().toISOString().split('T')[0];

    const defaultSubject = reportType === 'joining'
      ? `JOINING REPORT IN RESPECT OF ${selectedTeacher.name.toUpperCase()}, ${selectedTeacher.designation.toUpperCase()} (BPS-${selectedTeacher.bpsGrade}), PERSONAL NO. ${selectedTeacher.personalNo}, CNIC NO. ${selectedTeacher.cnic}.`
      : `RELIEVING REPORT / HANDING OVER CHARGE IN RESPECT OF ${selectedTeacher.name.toUpperCase()}, ${selectedTeacher.designation.toUpperCase()} (BPS-${selectedTeacher.bpsGrade}), PERSONAL NO. ${selectedTeacher.personalNo}, CNIC NO. ${selectedTeacher.cnic}.`;

    const defaultRef = `Office Order No. ${config.orderNo || 'DEO(ES&HS)/ESTT/2026/894'}, Dated: ${config.orderDate || new Date().toISOString().split('T')[0]} issued by ${config.issuingAuthority}.`;

    setConfig(prev => ({
      ...prev,
      reportType,
      outwardNo: existingOutward ? initialOutwardNo : (prev.outwardNo || 'PENDING / AUTO'),
      reportDate: existingOutward ? initialReportDate : (prev.reportDate || new Date().toISOString().split('T')[0]),
      effectDate: reportType === 'joining' ? (selectedTeacher.currentSchoolJoiningDate || prev.effectDate) : prev.effectDate,
      timeOfDay: reportType === 'joining' ? 'Forenoon' : 'Afternoon',
      subject: defaultSubject,
      referenceText: defaultRef,
      headmasterName: settings.headmasterName || 'Head Master',
      headmasterDesignation: settings.headmasterDesignation || 'HEAD MASTER / DDO',
      copiesTo: [
        'The Director of Schools Education (Primary & Elementary / Secondary), Mirpurkhas Region.',
        `The District Education Officer (Elementary, Secondary & Higher Secondary), ${settings.district || 'Tharparkar @ Mithi'}.`,
        `The Taluka Education Officer (E,S&HS / Male / Female), Taluka ${settings.taluka || 'Dahli'}.`,
        `The District Accounts Officer, ${settings.district || 'Tharparkar @ Mithi'} (for salary drawal and service book entry).`,
        `The Head Master / Incharge, ${reportType === 'joining' ? (prev.previousStation || 'Previous Station') : (prev.newPostingStation || 'New Station')}.`,
        `Mr./Ms. ${selectedTeacher.name}, ${selectedTeacher.designation} (BPS-${selectedTeacher.bpsGrade}) for record and compliance.`,
        'Office Master File / Personal File of Teacher.'
      ]
    }));
    setSavedToOutward(Boolean(existingOutward && initialOutwardNo !== 'PENDING / AUTO'));
  }, [selectedTeacherId, reportType, settings, outwardRecords]);

  if (!isOpen || !selectedTeacher) return null;

  const handlePrint = async () => {
    // Isolate document by marking body so all background elements / setup pages are hidden
    document.body.classList.add('printing-teacher-report-doc');
    const cleanupPrintClass = () => {
      document.body.classList.remove('printing-teacher-report-doc');
      window.removeEventListener('afterprint', cleanupPrintClass);
    };
    window.addEventListener('afterprint', cleanupPrintClass);

    // Auto-issue if it's still pending
    if ((config.outwardNo === 'PENDING / AUTO' || !config.outwardNo) && onIssueOutward) {
      await handleIssueToRegister();
    } else if (onSaveArchive && archive) {
      try {
        const entry = await captureToPdf(
          'teacher-report-canvas',
          `${selectedTeacher.name}_${reportType}_report.pdf`,
          `${reportType === 'joining' ? 'Joining Report' : 'Relieving Report'}: ${selectedTeacher.name} (Outward: ${config.outwardNo})`,
          'Official Letter',
          {
            studentName: selectedTeacher.name,
            refNo: config.outwardNo
          }
        );
        if (entry) {
          onSaveArchive([entry, ...archive]);
        }
      } catch (err) {
        console.error('Failed to archive teacher report to PDF:', err);
      }
    }
    triggerPrint();
  };

  const handleIssueToRegister = async () => {
    if (onIssueOutward) {
      const issueDate = config.reportDate || config.effectDate || new Date().toISOString().split('T')[0];
      const issued = onIssueOutward({
        subject: config.subject,
        recipient: config.addressedToTitle,
        category: reportType === 'joining' ? 'Teacher Joining Report' : 'Teacher Relieving Report',
        dispatchDate: issueDate,
        date: issueDate,
        remarks: `Teacher: ${selectedTeacher.name} (PNO: ${selectedTeacher.personalNo})`
      });
      
      const outNo = issued.dispatchNo || issued.outwardNo || 'ERR';
      setConfig(prev => ({
        ...prev,
        outwardNo: outNo,
        reportDate: issueDate
      }));
      if (onSaveOutward) {
        onSaveOutward(issued);
      }
      setSavedToOutward(true);
      setTimeout(() => setSavedToOutward(false), 4000);

      if (onSaveArchive && archive) {
        try {
          const entry = await captureToPdf(
            'teacher-report-canvas',
            `${selectedTeacher.name}_${reportType}_report.pdf`,
            `${reportType === 'joining' ? 'Joining Report' : 'Relieving Report'}: ${selectedTeacher.name} (Outward: ${outNo})`,
            'Official Letter',
            {
              studentName: selectedTeacher.name,
              refNo: outNo
            }
          );
          if (entry) {
            onSaveArchive([entry, ...archive]);
          }
        } catch (err) {
          console.error('Failed to archive teacher report to PDF:', err);
        }
      }
    }
  };

  const handleCopyText = () => {
    const fullText = `GOVERNMENT OF SINDH
SCHOOL EDUCATION & LITERACY DEPARTMENT
${settings.schoolName} (SEMIS: ${settings.semisCode})
TALUKA ${settings.taluka}, DISTRICT ${settings.district}

OUTWARD NO: ${config.outwardNo}
DATED: ${config.reportDate}

To,
${config.addressedToTitle}
District ${settings.district}
Through: ${config.addressedToThrough}

SUBJECT: ${config.subject}

Reference: ${config.referenceText}

${reportType === 'joining' ? (
  `In compliance and pursuance of the official Office Order cited above under reference, I have the honor to submit that Mr./Ms. ${selectedTeacher.name} S/O ${selectedTeacher.fatherName}, ${selectedTeacher.designation} (BPS-${selectedTeacher.bpsGrade}), Personal No. ${selectedTeacher.personalNo}, CNIC No. ${selectedTeacher.cnic}, having been transferred / appointed from ${config.previousStation}, has reported for duty and assumed charge of his/her post at ${settings.schoolName} on ${config.effectDate} in the ${config.timeOfDay}.\n\nHis/her joining report is hereby submitted for kind perusal, record, and favorable further necessary action regarding salary fixation, pay drawal, and service book entry.`
) : (
  `In compliance with the official Office Order cited above under reference, I have the honor to state that Mr./Ms. ${selectedTeacher.name} S/O ${selectedTeacher.fatherName}, ${selectedTeacher.designation} (BPS-${selectedTeacher.bpsGrade}), Personal No. ${selectedTeacher.personalNo}, CNIC No. ${selectedTeacher.cnic}, has been officially relieved of his/her duties from ${settings.schoolName} on ${config.effectDate} in the ${config.timeOfDay}, with directions to report for duty at his/her new place of posting viz. ${config.newPostingStation}.\n\nNothing is outstanding or recoverable against the said official in this institution.`
)}

TEACHER PARTICULARS:
Name: ${selectedTeacher.name}
Father's Name: ${selectedTeacher.fatherName}
Designation: ${selectedTeacher.designation} (BPS-${selectedTeacher.bpsGrade})
Personal No: ${selectedTeacher.personalNo}
CNIC: ${selectedTeacher.cnic}
Mobile: ${selectedTeacher.mobile}

${config.headmasterName}
${config.headmasterDesignation}
${settings.schoolName}
`;

    navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white print:overflow-visible print:static print:z-auto teacher-report-modal-overlay">
      <div className="bg-white text-slate-900 rounded-2xl w-full max-w-6xl max-h-[96vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 print:border-none print:shadow-none print:rounded-none print:max-h-none print:max-w-none print:overflow-visible teacher-report-modal-container">
        {/* Modal Header - hidden during print */}
        <div className="no-print p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/40 flex items-center justify-center text-blue-300 shadow-inner">
              <FileText size={22} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-tight flex items-center gap-2">
                Official Teacher Reports Generator
                <span className="text-[11px] font-sans font-bold bg-amber-400 text-slate-950 px-2 py-0.5 rounded-md uppercase">
                  Sindh SELD Standard
                </span>
              </h2>
              <p className="text-xs text-slate-300 font-medium">
                Auto-generates official Joining & Relieving Reports with School Logo, Outward No, To The, Subject & C.C.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body: Two Column (Left: Controls, Right: Live Document Preview) */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-0 print:block print:overflow-visible">
          {/* Left Side: Configuration Controls - hidden during print */}
          <div className="no-print lg:col-span-5 p-4 sm:p-5 bg-slate-50 border-r border-slate-200 space-y-4 overflow-y-auto max-h-[calc(96vh-140px)]">
            {/* 1. Report Type Switcher */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                1. Select Report Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReportType('joining')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    reportType === 'joining'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Building size={14} />
                  Joining Report (جوائننگ)
                </button>
                <button
                  type="button"
                  onClick={() => setReportType('relieving')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    reportType === 'relieving'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <ArrowRight size={14} />
                  Relieving Report (ريليونگ)
                </button>
              </div>
            </div>

            {/* 2. Select Teacher from Staff Directory */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
                <span>2. Select Staff Member</span>
                <span className="text-[10px] text-blue-600 font-mono font-normal">
                  {teachers.length} teachers in database
                </span>
              </label>
              <select
                value={selectedTeacherId}
                onChange={e => setSelectedTeacherId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              >
                {teachers.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {t.designation} (BPS-{t.bpsGrade}) | PNO: {t.personalNo}
                  </option>
                ))}
              </select>

              {/* Quick Teacher Snapshot */}
              <div className="p-2.5 bg-blue-50/60 rounded-lg border border-blue-100 text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Father's Name:</span>
                  <strong className="text-slate-900">{selectedTeacher.fatherName || 'N/A'}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">CNIC Number:</span>
                  <strong className="font-mono text-slate-900">{selectedTeacher.cnic}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Mobile Number:</span>
                  <strong className="font-mono text-slate-900">{selectedTeacher.mobile}</strong>
                </div>
              </div>
            </div>

            {/* 3. Outward & Official Order Details */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-3">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                3. Outward & Order Reference Details
              </label>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-1">Outward Dispatch No:</span>
                  <input
                    type="text"
                    value={config.outwardNo}
                    onChange={e => setConfig(prev => ({ ...prev, outwardNo: e.target.value }))}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono font-bold"
                    placeholder="Outward No."
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-1">Report Date:</span>
                  <input
                    type="date"
                    value={config.reportDate}
                    onChange={e => setConfig(prev => ({ ...prev, reportDate: e.target.value }))}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-1">Official Order / Ref No:</span>
                  <input
                    type="text"
                    value={config.orderNo}
                    onChange={e => {
                      const val = e.target.value;
                      setConfig(prev => ({
                        ...prev,
                        orderNo: val,
                        referenceText: `Office Order No. ${val || 'DEO(ES&HS)/ESTT/2026/894'}, Dated: ${prev.orderDate || new Date().toISOString().split('T')[0]} issued by ${prev.issuingAuthority}.`
                      }));
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-bold"
                    placeholder="e.g. DEO(ES&HS)/ESTT/2026/894"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-1">Order Date:</span>
                  <input
                    type="date"
                    value={config.orderDate}
                    onChange={e => {
                      const val = e.target.value;
                      setConfig(prev => ({
                        ...prev,
                        orderDate: val,
                        referenceText: `Office Order No. ${prev.orderNo || 'DEO(ES&HS)/ESTT/2026/894'}, Dated: ${val || new Date().toISOString().split('T')[0]} issued by ${prev.issuingAuthority}.`
                      }));
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <span className="text-[10px] font-semibold text-slate-600 block mb-1">Issuing Authority:</span>
                <input
                  type="text"
                  value={config.issuingAuthority}
                  onChange={e => {
                    const val = e.target.value;
                    setConfig(prev => ({
                      ...prev,
                      issuingAuthority: val,
                      referenceText: `Office Order No. ${prev.orderNo || 'DEO(ES&HS)/ESTT/2026/894'}, Dated: ${prev.orderDate || new Date().toISOString().split('T')[0]} issued by ${val}.`
                    }));
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-1">
                    {reportType === 'joining' ? 'Joining Date:' : 'Relieving Date:'}
                  </span>
                  <input
                    type="date"
                    value={config.effectDate}
                    onChange={e => setConfig(prev => ({ ...prev, effectDate: e.target.value }))}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-1">Timing:</span>
                  <select
                    value={config.timeOfDay}
                    onChange={e => setConfig(prev => ({ ...prev, timeOfDay: e.target.value as any }))}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-bold"
                  >
                    <option value="Forenoon">Forenoon (صبح)</option>
                    <option value="Afternoon">Afternoon (شام)</option>
                  </select>
                </div>
              </div>

              {reportType === 'joining' ? (
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-1">Transferred / Appointed From:</span>
                  <input
                    type="text"
                    value={config.previousStation}
                    onChange={e => setConfig(prev => ({ ...prev, previousStation: e.target.value }))}
                    placeholder="e.g. GBPS Mithrio / New Direct Appointment"
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
              ) : (
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-1">Transferred / Relieved To:</span>
                  <input
                    type="text"
                    value={config.newPostingStation}
                    onChange={e => setConfig(prev => ({ ...prev, newPostingStation: e.target.value }))}
                    placeholder="e.g. GBLSS Kheme Jo Paro / GHS Dahli"
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
              )}
            </div>

            {/* 4. Edit Letter Head, Subject, Body Content & Copies To */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-3">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                4. Edit Address, Subject, Content & Copies To
              </label>

              {/* To Section */}
              <div>
                <span className="text-[10px] font-semibold text-slate-600 block mb-1">
                  To Section Address (Wrap up to 3 lines):
                </span>
                <textarea
                  rows={3}
                  value={config.addressedToTitle}
                  onChange={e => setConfig(prev => ({ ...prev, addressedToTitle: e.target.value }))}
                  placeholder="The District Education Officer (Elementary, Secondary & Higher Secondary)..."
                  className="w-full bg-slate-50 border border-slate-300 rounded p-2 text-xs font-semibold leading-snug focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <span className="text-[10px] font-semibold text-slate-600 block mb-1">
                  Through Section (Optional):
                </span>
                <input
                  type="text"
                  value={config.addressedToThrough}
                  onChange={e => setConfig(prev => ({ ...prev, addressedToThrough: e.target.value }))}
                  placeholder="The Taluka Education Officer..."
                  className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-xs font-semibold"
                />
              </div>

              {/* Subject */}
              <div>
                <span className="text-[10px] font-semibold text-slate-600 block mb-1">
                  Editable Subject Line:
                </span>
                <textarea
                  rows={2}
                  value={config.subject}
                  onChange={e => setConfig(prev => ({ ...prev, subject: e.target.value }))}
                  placeholder="Subject of report..."
                  className="w-full bg-slate-50 border border-slate-300 rounded p-2 text-xs font-bold focus:ring-2 focus:ring-blue-500 uppercase"
                />
              </div>

              {/* Reference */}
              <div>
                <span className="text-[10px] font-semibold text-slate-600 block mb-1">
                  Editable Official Reference Line (حوالو / آرڊر نمبر):
                </span>
                <textarea
                  rows={2}
                  value={config.referenceText}
                  onChange={e => setConfig(prev => ({ ...prev, referenceText: e.target.value }))}
                  placeholder="Office Order No. DEO(ES&HS)/ESTT/2026/894, Dated: 2026-08-15 issued by The District Education Officer..."
                  className="w-full bg-slate-50 border border-slate-300 rounded p-2 text-xs font-semibold focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Body Content */}
              <div>
                <span className="text-[10px] font-semibold text-slate-600 block mb-1">
                  Editable Body Paragraph 1:
                </span>
                <textarea
                  rows={3}
                  value={config.contentParagraph1}
                  onChange={e => setConfig(prev => ({ ...prev, contentParagraph1: e.target.value }))}
                  placeholder="Leave empty for auto-generated paragraph or type custom paragraph..."
                  className="w-full bg-slate-50 border border-slate-300 rounded p-2 text-xs font-normal focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <span className="text-[10px] font-semibold text-slate-600 block mb-1">
                  Editable Body Paragraph 2:
                </span>
                <textarea
                  rows={2}
                  value={config.contentParagraph2}
                  onChange={e => setConfig(prev => ({ ...prev, contentParagraph2: e.target.value }))}
                  placeholder="Leave empty for auto-generated paragraph or type custom paragraph..."
                  className="w-full bg-slate-50 border border-slate-300 rounded p-2 text-xs font-normal focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Copy Forwarded (C.C.) List Management */}
              <div className="pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-slate-800">
                    Copies Forwarded To (C.C. List):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfig(prev => ({
                        ...prev,
                        copiesTo: [...(prev.copiesTo || []), 'New copy recipient authority / official.']
                      }));
                    }}
                    className="px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-[10px] border border-blue-200 flex items-center gap-1 cursor-pointer"
                  >
                    + Add Copy Recipient
                  </button>
                </div>

                <div className="space-y-2">
                  {(config.copiesTo || []).map((copyItem, index) => (
                    <div key={index} className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-500 w-4">{index + 1}.</span>
                      <input
                        type="text"
                        value={copyItem}
                        onChange={e => {
                          const updated = [...(config.copiesTo || [])];
                          updated[index] = e.target.value;
                          setConfig(prev => ({ ...prev, copiesTo: updated }));
                        }}
                        className="flex-1 bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const updated = (config.copiesTo || []).filter((_, i) => i !== index);
                          setConfig(prev => ({ ...prev, copiesTo: updated }));
                        }}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                        title="Delete copy recipient"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 5. Document Typography, Spacing & Print Controls */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  5. Typography & Spacing Controls (فونٽ ۽ اسپيس ڪنٽرول)
                </label>
                <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  A4 Zero Cut-Off
                </span>
              </div>

              {/* 5.1 Letter Font Size (8px to 16px) */}
              <div className="space-y-1.5 bg-slate-50/80 p-2.5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                    <span>Letter Font Size / اکرن جي سائيز (8px - 16px):</span>
                  </label>
                  <span className="font-mono font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 text-xs">
                    {config.fontSize || 11}px
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={8}
                    max={16}
                    step={0.5}
                    value={config.fontSize || 11}
                    onChange={e => setConfig(prev => ({ ...prev, fontSize: Number(e.target.value) }))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {[8, 9, 10, 11, 12, 13, 14, 16].map(fs => (
                    <button
                      key={fs}
                      type="button"
                      onClick={() => setConfig(prev => ({ ...prev, fontSize: fs }))}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold transition-all border cursor-pointer ${
                        (config.fontSize || 11) === fs
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {fs}px {fs === 11 ? '(Def)' : ''}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5.2 Copy Forwarded (C.C.) Section Spacing Control (Up / Down) */}
              <div className="space-y-1.5 bg-slate-50/80 p-2.5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-800">
                    Copy Forwarded (C.C.) Space / مٿي يا هيٺ:
                  </label>
                  <span className="font-mono font-bold text-slate-700 text-xs">
                    {config.ccSpacing ?? 0 > 0 ? `+${config.ccSpacing}px` : `${config.ccSpacing ?? 0}px`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, ccSpacing: (prev.ccSpacing ?? 0) - 2 }))}
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-xs font-bold text-slate-700 cursor-pointer"
                    title="Move C.C. Up"
                  >
                    ▲ Up (-2)
                  </button>
                  <input
                    type="range"
                    min={-15}
                    max={40}
                    step={1}
                    value={config.ccSpacing ?? 0}
                    onChange={e => setConfig(prev => ({ ...prev, ccSpacing: Number(e.target.value) }))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, ccSpacing: (prev.ccSpacing ?? 0) + 2 }))}
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-xs font-bold text-slate-700 cursor-pointer"
                    title="Move C.C. Down"
                  >
                    ▼ Down (+2)
                  </button>
                  {(config.ccSpacing ?? 0) !== 0 && (
                    <button
                      type="button"
                      onClick={() => setConfig(prev => ({ ...prev, ccSpacing: 0 }))}
                      className="px-1.5 py-1 text-[10px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* 5.3 Signature & Stamp Section Spacing Control (Up / Down) */}
              <div className="space-y-1.5 bg-slate-50/80 p-2.5 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-800">
                    Signature & Stamp Space / صحيح ۽ مهر جي جاءِ:
                  </label>
                  <span className="font-mono font-bold text-slate-700 text-xs">
                    {config.signatureSpacing ?? 0 > 0 ? `+${config.signatureSpacing}px` : `${config.signatureSpacing ?? 0}px`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, signatureSpacing: (prev.signatureSpacing ?? 0) - 2 }))}
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-xs font-bold text-slate-700 cursor-pointer"
                    title="Move Signature Up"
                  >
                    ▲ Up (-2)
                  </button>
                  <input
                    type="range"
                    min={-15}
                    max={40}
                    step={1}
                    value={config.signatureSpacing ?? 0}
                    onChange={e => setConfig(prev => ({ ...prev, signatureSpacing: Number(e.target.value) }))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, signatureSpacing: (prev.signatureSpacing ?? 0) + 2 }))}
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-xs font-bold text-slate-700 cursor-pointer"
                    title="Move Signature Down"
                  >
                    ▼ Down (+2)
                  </button>
                  {(config.signatureSpacing ?? 0) !== 0 && (
                    <button
                      type="button"
                      onClick={() => setConfig(prev => ({ ...prev, signatureSpacing: 0 }))}
                      className="px-1.5 py-1 text-[10px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* 5.4 Logo Size Selector */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Logo Size / لوگو سائيز (مناسب ۽ وڏي):
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: 'Standard (72px)', size: 72 },
                    { label: 'Suitable (80px)', size: 80 },
                    { label: 'Large (88px)', size: 88 }
                  ].map(item => (
                    <button
                      key={item.size}
                      type="button"
                      onClick={() => setConfig(prev => ({ ...prev, logoSize: item.size }))}
                      className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all border cursor-pointer ${
                        (config.logoSize || 80) === item.size
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5.5 Page Height Adjuster */}
              <div className="flex items-center justify-between gap-3 text-xs bg-slate-50 p-2 rounded-lg border border-slate-200">
                <span className="font-bold text-slate-700">A4 Sheet Height:</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="range"
                    min={280}
                    max={310}
                    value={config.reportHeight || 297}
                    onChange={e => setConfig(prev => ({ ...prev, reportHeight: Number(e.target.value) }))}
                    className="w-24 accent-blue-600 cursor-pointer"
                  />
                  <span className="font-mono font-bold text-slate-900 text-xs w-12 text-right">
                    {config.reportHeight || 297}mm
                  </span>
                </div>
              </div>

              {/* 5.6 Toggles */}
              <div className="grid grid-cols-3 gap-2 text-xs pt-1 border-t border-slate-100">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.showStamp}
                    onChange={e => setConfig(prev => ({ ...prev, showStamp: e.target.checked }))}
                    className="rounded text-blue-600"
                  />
                  <span>Official Seal</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.showWatermark}
                    onChange={e => setConfig(prev => ({ ...prev, showWatermark: e.target.checked }))}
                    className="rounded text-blue-600"
                  />
                  <span>Watermark</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.showQrCode}
                    onChange={e => setConfig(prev => ({ ...prev, showQrCode: e.target.checked }))}
                    className="rounded text-blue-600"
                  />
                  <span>QR in Footer</span>
                </label>
              </div>
            </div>
          </div>

          {/* Right Side: Live Document Preview */}
          <div className="lg:col-span-7 p-4 sm:p-6 bg-slate-200/70 overflow-y-auto max-h-[calc(96vh-140px)] flex justify-center print:p-0 print:bg-white print:overflow-visible print:max-h-none print:w-full print:max-w-none print:block teacher-report-modal-preview-col">
            <div className="w-full max-w-[780px] print:max-w-none">
              <TeacherReportDocument
                teacher={selectedTeacher}
                settings={settings}
                config={config}
              />
            </div>
          </div>
        </div>

        {/* Modal Footer Bar - hidden during print */}
        <div className="no-print p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleIssueToRegister}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                savedToOutward
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  : 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200'
              }`}
            >
              <Save size={15} />
              {savedToOutward ? '✓ Logged to Outward Dak Register!' : 'Log in Outward Register'}
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Copy size={15} />
              {copied ? '✓ Text Copied!' : 'Copy Letter Text'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Close
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-5 py-2.5 rounded-xl text-xs font-black bg-slate-950 hover:bg-slate-800 text-white shadow-md flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Printer size={16} />
              Print Official Report (A4 Single Page)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
