import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  CalendarDays,
  User,
  Copy,
  RotateCcw,
  Send,
  Download,
  Sliders,
  CheckCircle2,
  ListOrdered,
  Building,
  FileText,
  Upload,
  Image as ImageIcon
} from 'lucide-react';
import { Teacher, InstitutionalSettings, OutwardDakRecord, DigitalArchiveEntry, LeaveRequest } from '../types';
import { triggerPrint, generateFullOutwardNo } from '../lib/utils';
import { captureToPdf } from '../lib/pdf-utils';
import { TeacherLeaveDocument, TeacherLeaveConfig, SELD_LEAVE_TYPES } from './TeacherLeaveDocument';
import { CLOUD_CONFIG_UPDATED_EVENT, syncSharedConfigDoc } from '../lib/firestoreSync';

interface TeacherLeaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  teachers: Teacher[];
  settings: InstitutionalSettings;
  initialTeacherId?: string;
  initialLeave?: LeaveRequest;
  onSaveLeave?: (leave: LeaveRequest) => void;
  onSaveOutward?: (record: OutwardDakRecord) => void;
  onIssueOutward?: (data: Partial<OutwardDakRecord>) => OutwardDakRecord;
  outwardRecords?: OutwardDakRecord[];
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
}

export const TeacherLeaveModal: React.FC<TeacherLeaveModalProps> = ({
  isOpen,
  onClose,
  teachers,
  settings,
  initialTeacherId,
  initialLeave,
  onSaveLeave,
  onSaveOutward,
  onIssueOutward,
  outwardRecords = [],
  archive = [],
  onSaveArchive
}) => {
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    initialLeave?.applicantId || initialTeacherId || (teachers.length > 0 ? teachers[0].id : '')
  );

  const selectedTeacher = teachers.find(t => t.id === selectedTeacherId) || teachers[0];

  // 38 SELD Official Leave Types
  const [leaveTypeIndex, setLeaveTypeIndex] = useState<number>(1);
  const [otherLeaveTypeDetails, setOtherLeaveTypeDetails] = useState<string>('');

  const [fromDate, setFromDate] = useState<string>(
    initialLeave?.fromDate || new Date().toISOString().split('T')[0]
  );
  const [toDate, setToDate] = useState<string>(
    initialLeave?.toDate || new Date().toISOString().split('T')[0]
  );
  const [daysCount, setDaysCount] = useState<number>(initialLeave?.daysCount || 1);

  const [outwardNo, setOutwardNo] = useState<string>(initialLeave?.outwardNo || '');
  const [applicationDate, setApplicationDate] = useState<string>(
    initialLeave?.appliedOn || new Date().toISOString().split('T')[0]
  );

  // Form Metadata fields from official format
  const [infoRegId, setInfoRegId] = useState<string>(selectedTeacher?.personalNo || '');
  const [staffId, setStaffId] = useState<string>(selectedTeacher?.id || '');
  const [schoolLocation, setSchoolLocation] = useState<string>(
    settings.schoolAddress || settings.villageOrCity || settings.taluka || ''
  );
  const [previousLeaveTotal, setPreviousLeaveTotal] = useState<number>(25);
  const [previousLeaveAvailed, setPreviousLeaveAvailed] = useState<number>(2);
  const [previousLeaveBalance, setPreviousLeaveBalance] = useState<number>(23);

  const [approvedByTitle, setApprovedByTitle] = useState<string>(
    'The Taluka Education Officer (E,S&HS)'
  );
  const [headmasterName, setHeadmasterName] = useState<string>(
    settings.headmasterName || 'Head Master / In-charge'
  );
  const [headmasterDesignation, setHeadmasterDesignation] = useState<string>(
    settings.headmasterDesignation || 'In-charge of School / Head Master'
  );

  // Fine-tuning controls & logos
  const [logoSize, setLogoSize] = useState<number>(68);
  const [fontSize, setFontSize] = useState<number>(10.5);
  const [swapLogos, setSwapLogos] = useState<boolean>(false);
  const [sindhLogoUrl, setSindhLogoUrl] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('seld_sindh_logo_custom') || '';
    }
    return '';
  });
  const [pageHeight, setPageHeight] = useState<number>(297);

  useEffect(() => {
    const syncLocalLogo = () => {
      try {
        setSindhLogoUrl(localStorage.getItem('seld_sindh_logo_custom') || '');
      } catch {}
    };
    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, syncLocalLogo);
    return () => window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, syncLocalLogo);
  }, []);

  const handleUploadSindhLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        setSindhLogoUrl(result);
        localStorage.setItem('seld_sindh_logo_custom', result);
        window.dispatchEvent(new Event('sindh-logo-updated'));
        syncSharedConfigDoc('custom_sindh_logo', 'branding', { url: result }).catch(() => {});
      };
      reader.readAsDataURL(file);
    }
  };

  const handleResetSindhLogo = () => {
    setSindhLogoUrl('');
    localStorage.removeItem('seld_sindh_logo_custom');
    window.dispatchEvent(new Event('sindh-logo-updated'));
    syncSharedConfigDoc('custom_sindh_logo', 'branding', { url: '' }).catch(() => {});
  };

  const [copied, setCopied] = useState(false);
  const [savedToOutward, setSavedToOutward] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Helper to calculate days between two dates
  const calculateDays = (start: string, end: string) => {
    if (!start || !end) return 1;
    const s = new Date(start);
    const e = new Date(end);
    const diffTime = e.getTime() - s.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return diffDays > 0 ? diffDays : 1;
  };

  // Auto calculate days when dates change
  useEffect(() => {
    const calculated = calculateDays(fromDate, toDate);
    setDaysCount(calculated);
  }, [fromDate, toDate]);

  // Auto update balance when total or availed changes
  useEffect(() => {
    setPreviousLeaveBalance(Math.max(0, previousLeaveTotal - previousLeaveAvailed));
  }, [previousLeaveTotal, previousLeaveAvailed]);

  // When selected teacher changes, sync Info Reg ID & Staff ID
  useEffect(() => {
    if (selectedTeacher) {
      setInfoRegId(selectedTeacher.personalNo || '');
      setStaffId(selectedTeacher.id || '');
    }
  }, [selectedTeacherId]);

  // Generate Outward Number helper - Synced with Date of Issue (applicationDate)
  const generateNewOutwardNo = (dateStr?: string) => {
    const targetDate = dateStr || applicationDate || new Date().toISOString().split('T')[0];
    return generateFullOutwardNo(outwardRecords, 'Leave Application', targetDate);
  };

  // Initialize outward number or update when Date of Issue changes
  useEffect(() => {
    if (isOpen) {
      if (initialLeave?.outwardNo) {
        setOutwardNo(initialLeave.outwardNo);
      } else {
        setOutwardNo(generateNewOutwardNo(applicationDate));
      }
    }
  }, [isOpen, applicationDate, outwardRecords]);

  const selectedLeaveTypeName = SELD_LEAVE_TYPES[leaveTypeIndex - 1] || 'Casual Leave';

  const leaveConfig: TeacherLeaveConfig = {
    teacher: selectedTeacher,
    leaveType: selectedLeaveTypeName,
    leaveTypeIndex,
    otherLeaveTypeDetails,
    outwardNo: outwardNo || `GBELS/AGSPM/LEAVE/${new Date().getFullYear()}/001`,
    applicationDate: applicationDate || new Date().toISOString().split('T')[0],
    fromDate,
    toDate,
    daysCount,
    infoRegId,
    staffId,
    schoolLocation,
    previousLeaveTotal,
    previousLeaveAvailed,
    previousLeaveBalance,
    approvedByTitle,
    headmasterName,
    headmasterDesignation,
    logoSize,
    fontSize,
    pageHeight,
    sindhLogoUrl,
    swapLogos
  };

  // Save to Outward Register & Digital Archive
  const handleSaveAndIssueToOutward = () => {
    const finalOutwardNo = outwardNo || generateNewOutwardNo(applicationDate);
    setOutwardNo(finalOutwardNo);

    // 1. Issue/Save Outward Record
    if (onIssueOutward) {
      onIssueOutward({
        outwardNo: finalOutwardNo,
        dispatchNo: finalOutwardNo,
        date: applicationDate,
        dispatchDate: applicationDate,
        category: 'Leave Application',
        subject: `Application for ${daysCount} Days ${selectedLeaveTypeName} - ${selectedTeacher.name} (${selectedTeacher.designation})`,
        receiverName: approvedByTitle,
        recipient: approvedByTitle,
        receiverDepartment: 'School Education & Literacy Department',
        receiverAddress: `Taluka ${settings.taluka}, District ${settings.district}`,
        description: `Official SELD Non-Gazetted staff leave application for ${selectedTeacher.name}, PNO: ${selectedTeacher.personalNo}. Duration: ${fromDate} to ${toDate} (${daysCount} days). SEMIS: ${settings.semisCode}.`,
        remarks: 'Official SELD Form with Left Sindh Emblem and Right School Logo'
      });
    } else if (onSaveOutward) {
      const newRec: OutwardDakRecord = {
        id: `out-${Date.now()}`,
        outwardNo: finalOutwardNo,
        dispatchNo: finalOutwardNo,
        date: applicationDate,
        dispatchDate: applicationDate,
        modeOfDispatch: 'By Hand',
        category: 'Leave Application',
        subject: `Application for ${daysCount} Days ${selectedLeaveTypeName} - ${selectedTeacher.name} (${selectedTeacher.designation})`,
        addressedTo: approvedByTitle,
        recipient: approvedByTitle,
        senderSignatory: settings.headmasterName,
        remarks: `Official SELD staff leave application for ${selectedTeacher.name}, PNO: ${selectedTeacher.personalNo}. Duration: ${fromDate} to ${toDate} (${daysCount} days).`
      };
      onSaveOutward(newRec);
    }

    // 2. Save Leave Request
    if (onSaveLeave) {
      const leaveRecord: LeaveRequest = {
        id: initialLeave?.id || `leave-t-${Date.now()}`,
        applicantType: 'teacher',
        applicantId: selectedTeacher.id,
        applicantName: `${selectedTeacher.name} (${selectedTeacher.designation})`,
        leaveType: (selectedLeaveTypeName.split(' ')[0] as any) || 'Casual',
        fromDate,
        toDate,
        daysCount,
        reason: `${selectedLeaveTypeName} application submitted via official SELD form`,
        status: 'Approved',
        appliedOn: applicationDate,
        approvedBy: settings.headmasterName,
        outwardNo: finalOutwardNo,
        addressedTo: approvedByTitle
      };
      onSaveLeave(leaveRecord);
    }

    // 3. Digital Archive
    if (onSaveArchive && archive) {
      const docEntry: DigitalArchiveEntry = {
        id: `arch-${Date.now()}`,
        title: `Official Staff Leave: ${selectedTeacher.name} (${daysCount} Days ${selectedLeaveTypeName})`,
        category: 'Official Document',
        fileName: `SELD_Leave_${selectedTeacher.personalNo}_${applicationDate}.pdf`,
        fileUrl: '',
        fileType: 'application/pdf',
        fileSize: 1024,
        uploadedAt: new Date().toISOString(),
        metadata: {
          refNo: finalOutwardNo,
          session: `${new Date().getFullYear()}`
        }
      };
      onSaveArchive([docEntry, ...archive]);
    }

    setSavedToOutward(true);
  };

  // High-Quality Single Page A4 Print with zero cutoff
  const handlePrint = async () => {
    if (!savedToOutward) {
      handleSaveAndIssueToOutward();
    }

    document.body.classList.add('printing-teacher-leave-doc');

    const handleAfterPrint = () => {
      document.body.classList.remove('printing-teacher-leave-doc');
      window.removeEventListener('afterprint', handleAfterPrint);
    };
    window.addEventListener('afterprint', handleAfterPrint);

    triggerPrint();

    setTimeout(() => {
      document.body.classList.remove('printing-teacher-leave-doc');
    }, 2000);
  };

  // Export to PDF
  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const sanitizedName = selectedTeacher.name.replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `SELD_Leave_Application_${sanitizedName}_${fromDate}_to_${toDate}.pdf`;
      const title = `SELD Leave Application: ${selectedTeacher.name} (${daysCount} Days ${selectedLeaveTypeName})`;
      const entry = await captureToPdf('teacher-leave-canvas', filename, title, 'Official Document');
      if (entry && onSaveArchive) {
        onSaveArchive([entry, ...archive]);
      }
      if (entry?.fileUrl) {
        const link = document.createElement('a');
        link.href = entry.fileUrl;
        link.download = filename;
        link.click();
      }
    } catch (err) {
      console.error('Error generating PDF:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Copy text representation
  const handleCopyText = () => {
    const text = `GOVERNMENT OF SINDH
SCHOOL EDUCATION & LITERACY DEPARTMENT
APPLICATION FOR LEAVE (For Non-Gazetted teachers and officials)

Dated: ${applicationDate}
Movement Register/Rawangi/Outward No: ${outwardNo}

District: ${settings.district} | Taluka: ${settings.taluka} | Union Council: ${settings.unionCouncil} | School Location: ${schoolLocation}

Full Name: ${selectedTeacher.name}
Personnel ID: ${selectedTeacher.personalNo}
Info Reg ID: ${infoRegId}
Staff ID: ${staffId}
CNIC: ${selectedTeacher.cnic}
Designation: ${selectedTeacher.designation} | Staff Type: ${selectedTeacher.staffCategory || 'Teaching Staff'}
Mobile Number: ${selectedTeacher.mobile || '-'}
BPS: BPS-${selectedTeacher.bpsGrade}
Total Service: ${selectedTeacher.joiningDate || '-'} | Date of Appointment: ${selectedTeacher.joiningDate || '-'}
Place of Posting: SEMIS Code: ${settings.semisCode} | Institution: ${settings.schoolName}

Nature of Leave: ${leaveTypeIndex}. ${selectedLeaveTypeName}
Leave Applied Total Days (${daysCount}): From: ${fromDate} To: ${toDate}
Record of Previous Leave: Total: ${previousLeaveTotal} | Availed: ${previousLeaveAvailed} | Balance: ${previousLeaveBalance}

I state on solemn affirmation that I am neither absconder nor habitual absentee.`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div className="teacher-leave-modal-overlay fixed inset-0 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 z-50 overflow-y-auto">
      <div className="teacher-leave-modal-container bg-white border border-slate-300 rounded-2xl w-full max-w-7xl max-h-[96vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in">
        {/* Modal Header Bar - no-print */}
        <div className="no-print p-3 sm:p-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/30 border border-emerald-400 flex items-center justify-center text-emerald-300 shrink-0">
              <CalendarDays size={20} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black tracking-tight flex items-center gap-2">
                Official Staff Leave Application Form
                <span className="text-[9.5px] font-sans font-bold bg-emerald-500 text-slate-950 px-2 py-0.5 rounded uppercase">
                  100% Exact SELD Format
                </span>
              </h2>
              <p className="text-[11px] text-slate-300">
                Left: Sindh Government Emblem • Right: School Logo • All 38 SELD Leave Types • Staff Directory Auto-Fetch
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-0">
          {/* Left Side: Setup Controls - no-print */}
          <div className="no-print lg:col-span-5 p-3 sm:p-4 bg-slate-50 border-r border-slate-200 space-y-3.5 overflow-y-auto max-h-[calc(96vh-130px)] text-xs">
            {/* 1. Select Staff Member (Auto-Fetch from Staff Directory) */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <label className="font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 text-blue-700">
                  <User size={13} />
                  1. Select Staff Member (اسٽاف ڊائريڪٽري مان چونڊيو)
                </span>
                <span className="text-[10px] text-slate-500 font-mono">
                  {teachers.length} registered
                </span>
              </label>

              <select
                value={selectedTeacherId}
                onChange={e => setSelectedTeacherId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {teachers.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {t.designation} (BPS-{t.bpsGrade}) | PNO: {t.personalNo}
                  </option>
                ))}
              </select>

              {/* Auto-Fetched Data Badge */}
              <div className="p-2 bg-emerald-50 rounded-lg border border-emerald-200 text-[10px] space-y-1">
                <div className="flex justify-between items-center text-emerald-900 font-bold border-b border-emerald-200 pb-0.5">
                  <span>✓ Auto-Fetched from Staff Directory:</span>
                  <span className="font-mono">PNO: {selectedTeacher.personalNo}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-slate-800">
                  <div>CNIC: <strong className="font-mono">{selectedTeacher.cnic}</strong></div>
                  <div>BPS: <strong>BPS-{selectedTeacher.bpsGrade}</strong></div>
                  <div>Mobile: <strong className="font-mono">{selectedTeacher.mobile || '-'}</strong></div>
                  <div>Cadre: <strong>{selectedTeacher.staffCategory || 'Teaching Staff'}</strong></div>
                  <div>Appointed: <strong className="font-mono">{selectedTeacher.joiningDate || '-'}</strong></div>
                  <div>School: <strong className="truncate">{settings.schoolName}</strong></div>
                </div>
              </div>
            </div>

            {/* 2. Official Leave Type (All 38 Options) */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <label className="font-bold text-slate-700 uppercase tracking-wider block text-[11px] flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <ListOrdered size={13} />
                  2. Nature of Leave (38 SELD Official Types)
                </span>
                <span className="text-[10px] text-emerald-600 font-mono font-bold">
                  #{leaveTypeIndex} Selected
                </span>
              </label>

              <select
                value={leaveTypeIndex}
                onChange={e => setLeaveTypeIndex(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                {SELD_LEAVE_TYPES.map((type, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {idx + 1}. {type}
                  </option>
                ))}
              </select>

              {leaveTypeIndex === 38 && (
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Other Leave Specifics:</span>
                  <input
                    type="text"
                    value={otherLeaveTypeDetails}
                    onChange={e => setOtherLeaveTypeDetails(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs"
                    placeholder="Specify other nature of leave..."
                  />
                </div>
              )}
            </div>

            {/* 3. Leave Period & Duration */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <label className="font-bold text-slate-700 uppercase tracking-wider block text-[11px]">
                3. Leave Period (From - To & Working Days)
              </label>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">From Date:</span>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={e => setFromDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono font-bold"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">To Date:</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={e => setToDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="p-2 bg-slate-100 rounded-lg flex items-center justify-between">
                <span className="font-semibold text-slate-700">Total Applied Days:</span>
                <span className="font-mono font-black text-blue-800 bg-white px-2.5 py-0.5 rounded border border-slate-300 shadow-2xs">
                  {daysCount} Day(s)
                </span>
              </div>
            </div>

            {/* 4. Movement Register / Outward No & Date of Issue */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-700 uppercase tracking-wider block text-[11px]">
                  4. Movement / Outward No & Date of Issue
                </label>
                <button
                  type="button"
                  onClick={() => setOutwardNo(generateNewOutwardNo(applicationDate))}
                  className="text-[10px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
                  title="Generate outward number matching Date of Issue"
                >
                  <RotateCcw size={10} />
                  <span>Auto-Sequence</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Movement/Outward No:</span>
                  <input
                    type="text"
                    value={outwardNo}
                    onChange={e => setOutwardNo(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono font-bold text-slate-950"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Date of Issue (Dated):</span>
                  <input
                    type="date"
                    value={applicationDate}
                    onChange={e => {
                      const newDate = e.target.value;
                      setApplicationDate(newDate);
                      setOutwardNo(generateNewOutwardNo(newDate));
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono font-bold"
                  />
                </div>
              </div>
            </div>

            {/* 5. Record of Previous Leave (Total, Availed, Balance) */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <label className="font-bold text-slate-700 uppercase tracking-wider block text-[11px]">
                5. Record of Previous Leave *(1st Jan to 31 Dec)
              </label>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Total Quota:</span>
                  <input
                    type="number"
                    value={previousLeaveTotal}
                    onChange={e => setPreviousLeaveTotal(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-1.5 py-1 font-mono font-bold text-center"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Availed:</span>
                  <input
                    type="number"
                    value={previousLeaveAvailed}
                    onChange={e => setPreviousLeaveAvailed(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-1.5 py-1 font-mono font-bold text-center text-blue-900"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Balance:</span>
                  <input
                    type="number"
                    value={previousLeaveBalance}
                    onChange={e => setPreviousLeaveBalance(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-1.5 py-1 font-mono font-bold text-center text-emerald-900"
                  />
                </div>
              </div>
            </div>

            {/* 6. Form Identifiers (Info Reg ID & Staff ID) */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <label className="font-bold text-slate-700 uppercase tracking-wider block text-[11px]">
                6. Additional Form Identifiers
              </label>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Info Reg ID:</span>
                  <input
                    type="text"
                    value={infoRegId}
                    onChange={e => setInfoRegId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono text-xs"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Staff ID:</span>
                  <input
                    type="text"
                    value={staffId}
                    onChange={e => setStaffId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">School Location:</span>
                <input
                  type="text"
                  value={schoolLocation}
                  onChange={e => setSchoolLocation(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs"
                />
              </div>
            </div>

            {/* 7. Approval Authority Names */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <label className="font-bold text-slate-700 uppercase tracking-wider block text-[11px]">
                7. Approval & Recommendation Authorities
              </label>

              <div>
                <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Approved By Title:</span>
                <input
                  type="text"
                  value={approvedByTitle}
                  onChange={e => setApprovedByTitle(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">In-charge Name:</span>
                  <input
                    type="text"
                    value={headmasterName}
                    onChange={e => setHeadmasterName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs font-semibold"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-600 block mb-0.5">Designation:</span>
                  <input
                    type="text"
                    value={headmasterDesignation}
                    onChange={e => setHeadmasterDesignation(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* 8. Logo & Document Formatting Controls */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-3">
              <label className="font-bold text-slate-700 uppercase tracking-wider block text-[11px] flex items-center justify-between">
                <span>8. Logo & Formatting Controls</span>
                <Sliders size={12} className="text-emerald-700" />
              </label>

              {/* Sindh Government Logo Uploader / Switcher */}
              <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-emerald-950 flex items-center gap-1">
                    <ImageIcon size={12} className="text-emerald-700" />
                    <span>Sindh Government Logo (حکومت سندھ لوگو)</span>
                  </span>
                  {sindhLogoUrl && (
                    <button
                      type="button"
                      onClick={handleResetSindhLogo}
                      className="text-[9.5px] text-red-600 hover:text-red-800 font-bold flex items-center gap-0.5 cursor-pointer"
                      title="Reset to official vector seal"
                    >
                      <RotateCcw size={10} />
                      <span>Use Vector Seal</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white border border-emerald-300 hover:bg-emerald-100/50 rounded-md text-[10.5px] font-bold text-emerald-900 cursor-pointer transition-colors shadow-2xs">
                    <Upload size={12} />
                    <span>{sindhLogoUrl ? 'Change Logo Picture' : 'Upload Logo Picture (sindh-logo.png)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadSindhLogo}
                      className="hidden"
                    />
                  </label>
                  {sindhLogoUrl ? (
                    <span className="text-[9.5px] text-emerald-700 font-black bg-white px-2 py-1 rounded border border-emerald-300">
                      Custom Active ✓
                    </span>
                  ) : (
                    <span className="text-[9.5px] text-slate-600 font-semibold">
                      Official Seal Active
                    </span>
                  )}
                </div>
              </div>

              {/* Logo Positions: Swap Left & Right */}
              <div className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded-lg text-[10.5px]">
                <span className="font-semibold text-slate-700">Logo Positions:</span>
                <button
                  type="button"
                  onClick={() => setSwapLogos(prev => !prev)}
                  className="px-2.5 py-1 bg-white hover:bg-slate-100 rounded border border-slate-300 font-bold text-slate-800 text-[10px] cursor-pointer shadow-2xs transition-colors"
                >
                  {swapLogos
                    ? 'Left: School • Right: Sindh Govt'
                    : 'Left: Sindh Govt • Right: School'}
                </button>
              </div>

              {/* Font Size & Logo Size Controls */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600 mb-0.5">
                    <span>Application Font Size:</span>
                    <span className="font-mono font-bold text-emerald-800">{fontSize}px</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFontSize(prev => Math.max(9, +(prev - 0.5).toFixed(1)))}
                      className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded font-bold text-xs cursor-pointer"
                      title="Smaller font"
                    >
                      A-
                    </button>
                    <input
                      type="range"
                      min="9"
                      max="13"
                      step="0.5"
                      value={fontSize}
                      onChange={e => setFontSize(Number(e.target.value))}
                      className="w-full accent-emerald-700"
                    />
                    <button
                      type="button"
                      onClick={() => setFontSize(prev => Math.min(13, +(prev + 0.5).toFixed(1)))}
                      className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded font-bold text-xs cursor-pointer"
                      title="Larger font"
                    >
                      A+
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600 mb-0.5">
                    <span>Logo Size:</span>
                    <span className="font-mono font-bold text-emerald-800">{logoSize}px</span>
                  </div>
                  <input
                    type="range"
                    min="52"
                    max="86"
                    step="2"
                    value={logoSize}
                    onChange={e => setLogoSize(Number(e.target.value))}
                    className="w-full accent-emerald-700 mt-1"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Side: Live Document Preview */}
          <div className="teacher-leave-modal-preview-col lg:col-span-7 p-3 sm:p-5 bg-slate-300/60 overflow-y-auto max-h-[calc(96vh-130px)] flex justify-center print:p-0 print:bg-white print:overflow-visible print:max-h-none">
            <div className="w-full max-w-[800px] print:max-w-none">
              <TeacherLeaveDocument
                teacher={selectedTeacher}
                settings={settings}
                config={leaveConfig}
              />
            </div>
          </div>
        </div>

        {/* Modal Footer Bar - no-print */}
        <div className="no-print p-3 sm:p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveAndIssueToOutward}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                savedToOutward
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  : 'bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100'
              }`}
            >
              <Send size={14} />
              {savedToOutward ? '✓ Recorded to Movement Register!' : 'Log in Movement/Outward Register'}
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Copy size={14} />
              {copied ? '✓ Copied!' : 'Copy Form Text'}
            </button>

            <button
              type="button"
              disabled={isExportingPdf}
              onClick={handleDownloadPdf}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download size={14} />
              <span>{isExportingPdf ? 'Exporting...' : 'Download PDF'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Close
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-5 py-2 rounded-lg text-xs font-black bg-emerald-700 hover:bg-emerald-800 text-white shadow-md flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Printer size={15} />
              Print Official Form (Single A4 Page)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
