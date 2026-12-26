import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Contrast,
  Cpu,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Loader2,
  Plus,
  RotateCw,
  ScanLine,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import {
  DigitalArchiveEntry,
  InstitutionalSettings,
  NavigationTab,
  OutwardDakRecord,
  QuestionItem,
  SchoolRequirementEstimate,
  Student,
  StudentClass,
  Teacher,
  TextbookItem,
  WeeklyTimetable
} from '../types';
import { ALL_CLASSES } from '../lib/utils';
import { HolidayEntry, normalizeDateString, upsertHolidays } from '../lib/holidays';
import {
  PreparedScanAttachment,
  prepareSafeAttachment,
  runOfflineUpperOfficeScan,
  transformExistingImageAttachment,
  UpperOfficeScanData
} from '../lib/upperOfficeOfflineEngine';

export type TargetScanModule =
  | 'holidays'
  | 'outward_letters'
  | 'digital_archive'
  | 'students'
  | 'teachers'
  | 'timetables'
  | 'textbooks'
  | 'estimates'
  | 'questions';

const MODULE_OPTIONS: Array<{ id: TargetScanModule; label: string; navTab: NavigationTab; desc: string }> = [
  { id: 'digital_archive', label: 'Digital Archive Vault (Permanent Copy)', navTab: 'digital_archive', desc: 'Store full scan, letter ref, & extracted text permanently' },
  { id: 'outward_letters', label: 'Official Circulars & Dak Register', navTab: 'outward_register', desc: 'Log official DEO/TEO/Director circular & reference number' },
  { id: 'holidays', label: 'School Calendar & Holidays / Vacations', navTab: 'school_calendar', desc: 'Insert gazetted/vacation dates & notify parents' },
  { id: 'students', label: 'Students Directory & Admissions', navTab: 'students', desc: 'Insert scanned student roster or enrollment list' },
  { id: 'teachers', label: 'Faculty & Staff Records', navTab: 'teachers', desc: 'Insert scanned staff transfer/joining/roster details' },
  { id: 'timetables', label: 'Timetable Schedule Grid', navTab: 'timetable_management', desc: 'Insert period schedule directly into Timetable module' },
  { id: 'textbooks', label: 'Textbook & Free Stock Register', navTab: 'textbook_register', desc: 'Insert received books/stationery quantities' },
  { id: 'estimates', label: 'School Requirement Estimates', navTab: 'school_estimates', desc: 'Create estimate voucher from scanned bill/BOQ' },
  { id: 'questions', label: 'Exam Question Bank', navTab: 'question_bank', desc: 'Insert scanned MCQs/questions into Question Bank' }
];

export interface UpperOfficeInsertHandlers {
  onInsertStudents?: (newStudents: Student[]) => void;
  onInsertTeachers?: (newTeachers: Teacher[]) => void;
  onIssueOutward?: (record: Partial<OutwardDakRecord>) => void;
  onAddArchive?: (entry: DigitalArchiveEntry) => void;
  onAddTimetable?: (tt: WeeklyTimetable) => void;
  onAddTextbooks?: (items: TextbookItem[]) => void;
  onAddEstimate?: (est: SchoolRequirementEstimate) => void;
  onAddQuestions?: (items: QuestionItem[]) => void;
}

interface UpperOfficeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: InstitutionalSettings;
  handlers: UpperOfficeInsertHandlers;
  onNavigate?: (tab: NavigationTab) => void;
}

const DRAFT_STORAGE_KEY = 'gbels_upper_scanner_draft_v2';

function normalizeStudentClass(raw?: string): StudentClass {
  const s = String(raw || '').trim().toLowerCase();
  const matched = ALL_CLASSES.find(c => c.toLowerCase() === s || s.includes(c.toLowerCase()));
  if (matched) return matched;
  if (s.includes('kachi') || s.includes('prep')) return 'Kachi';
  if (s.includes('1')) return 'Class 1';
  if (s.includes('2')) return 'Class 2';
  if (s.includes('3')) return 'Class 3';
  if (s.includes('4')) return 'Class 4';
  if (s.includes('5')) return 'Class 5';
  if (s.includes('6')) return 'Class 6';
  if (s.includes('7')) return 'Class 7';
  if (s.includes('8')) return 'Class 8';
  return 'Class 1';
}

export const UpperOfficeScannerModal: React.FC<UpperOfficeScannerModalProps> = ({
  isOpen,
  onClose,
  settings,
  handlers,
  onNavigate
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [pages, setPages] = useState<PreparedScanAttachment[]>(() => {
    try {
      const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.pages)) return parsed.pages;
      }
    } catch {
      // Ignore draft restore failure
    }
    return [];
  });

  const [targetModule, setTargetModule] = useState<TargetScanModule>('digital_archive');
  const [engineMode, setEngineMode] = useState<'auto' | 'offline' | 'online'>('auto');
  const [customNotes, setCustomNotes] = useState('');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [isPreparingFiles, setIsPreparingFiles] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStageText, setScanStageText] = useState('');
  const [scanElapsedMs, setScanElapsedMs] = useState<number | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedResult, setScannedResult] = useState<UpperOfficeScanData | null>(null);

  // Editable review fields before permanent insert
  const [editTitle, setEditTitle] = useState('');
  const [editOffice, setEditOffice] = useState('');
  const [editLetterNo, setEditLetterNo] = useState('');
  const [editDate, setEditDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [editSummary, setEditSummary] = useState('');
  const [editFullText, setEditFullText] = useState('');
  const [showFullTextDrawer, setShowFullTextDrawer] = useState(false);
  const [alsoArchiveCopy, setAlsoArchiveCopy] = useState(true);
  const [triggerHolidaySms, setTriggerHolidaySms] = useState(true);
  const [savedNotice, setSavedNotice] = useState<{ text: string; navTab: NavigationTab } | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Save compact draft into sessionStorage so switching to Android Camera/Gallery never drops pages
  useEffect(() => {
    try {
      const totalChars = pages.reduce((acc, p) => acc + (p.base64Data?.length || 0), 0);
      if (pages.length === 0) {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } else if (totalChars < 2_400_000) {
        window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ pages }));
      }
    } catch {
      // Ignore quota exceeded
    }
  }, [pages]);

  if (!isOpen) return null;

  const ingestFiles = async (fileList: FileList | File[], append = false) => {
    const arr = Array.from(fileList || []);
    if (arr.length === 0) return;

    setIsPreparingFiles(true);
    setScanError(null);
    setSavedNotice(null);

    try {
      const prepared: PreparedScanAttachment[] = [];
      for (const f of arr.slice(0, 8)) {
        const item = await prepareSafeAttachment(f, { maxDim: 1550, quality: 0.85 });
        prepared.push(item);
      }
      setPages(prev => (append ? [...prev, ...prepared].slice(0, 8) : prepared));
      setScannedResult(null);
    } catch (err: any) {
      setScanError(err?.message || 'Unable to process selected image or file.');
    } finally {
      setIsPreparingFiles(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>, append = false) => {
    e.stopPropagation();
    const files = e.target.files;
    if (files && files.length > 0) {
      await ingestFiles(files, append);
    }
    e.target.value = '';
  };

  const handleRotatePage = async (pageId: string) => {
    const target = pages.find(p => p.id === pageId);
    if (!target) return;
    const updated = await transformExistingImageAttachment(target, 90, undefined);
    setPages(prev => prev.map(p => (p.id === pageId ? updated : p)));
    setScannedResult(null);
  };

  const handleToggleBwPage = async (pageId: string) => {
    const target = pages.find(p => p.id === pageId);
    if (!target) return;
    const nextBw = !target.enhanceBw;
    const updated = await transformExistingImageAttachment(target, 0, nextBw);
    setPages(prev => prev.map(p => (p.id === pageId ? updated : p)));
    setScannedResult(null);
  };

  const handleRemovePage = (pageId: string) => {
    setPages(prev => prev.filter(p => p.id !== pageId));
    setScannedResult(null);
  };

  const applyScannedResult = (d: UpperOfficeScanData) => {
    setScannedResult(d);
    setEditTitle(d.documentTitle || d.subject || pages[0]?.name || 'Upper Office Document');
    setEditOffice(d.officeSource || 'DEO / TEO / Directorate');
    setEditLetterNo(d.letterNo || '');
    setEditDate(normalizeDateString(d.issueDate || '') || new Date().toISOString().split('T')[0]);
    setEditSummary(d.summary || '');
    setEditFullText(d.fullExtractedText || d.summary || '');

    const rec = String(d.recommendedModule || '') as TargetScanModule;
    if (MODULE_OPTIONS.some(m => m.id === rec) && targetModule === 'digital_archive') {
      setTargetModule(rec);
    }
  };

  const handleScanDocument = async () => {
    if (pages.length === 0) {
      setScanError('Please upload or capture at least one Picture, PDF, Word (.docx), or Excel (.xlsx) file.');
      return;
    }

    const startedAt = performance.now();
    setIsScanning(true);
    setScanError(null);
    setSavedNotice(null);
    setScanElapsedMs(null);

    try {
      const shouldRunOfflineOnly = engineMode === 'offline' || (engineMode === 'auto' && !isOnline);

      if (shouldRunOfflineOnly) {
        setScanStageText('Running 100% Offline Exact Local Engine (No Internet Needed)...');
        const offlineData = await runOfflineUpperOfficeScan(pages, targetModule);
        applyScannedResult(offlineData);
        setScanElapsedMs(Math.round(performance.now() - startedAt));
        return;
      }

      // Fast Cloud AI with clean timeout + automatic fallback to Offline Local Engine if network fails
      setScanStageText('Scanning with Fast AI Vision (Multi-Page Exact Mode)...');
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 22000);

      try {
        const res = await fetch('/api/scan-upper-office-doc', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            fileName: pages[0].name,
            mimeType: pages[0].mimeType,
            base64Data: pages[0].base64Data,
            pages: pages.map(p => ({
              fileName: p.name,
              mimeType: p.mimeType,
              base64Data: p.base64Data
            })),
            targetModuleHint: targetModule,
            customNotes
          })
        });
        window.clearTimeout(timeoutId);

        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          throw new Error(json?.error || `Scanner returned ${res.status}`);
        }

        applyScannedResult({
          ...json.data,
          engineUsed: 'online_ai',
          engineNote: 'Fast Cloud AI Exact Extraction'
        });
        setScanElapsedMs(Math.round(performance.now() - startedAt));
      } catch (cloudErr: any) {
        window.clearTimeout(timeoutId);
        if (engineMode === 'online') {
          throw cloudErr;
        }
        // Seamless auto-fallback to Offline Local Engine on network drop/timeout
        setScanStageText('Network slow/offline — switching automatically to Offline Exact Engine...');
        const fallbackData = await runOfflineUpperOfficeScan(pages, targetModule);
        applyScannedResult({
          ...fallbackData,
          engineNote: `Offline Auto-Fallback (${cloudErr?.name === 'AbortError' ? 'Timeout avoided' : 'Offline ready'})`
        });
        setScanElapsedMs(Math.round(performance.now() - startedAt));
      }
    } catch (err: any) {
      setScanError(err?.message || 'Failed to analyze document.');
    } finally {
      setIsScanning(false);
      setScanStageText('');
    }
  };

  const removeExtractedItem = (
    field: 'holidays' | 'students' | 'teachers' | 'textbooks' | 'estimateItems' | 'timetableRows' | 'questions',
    idx: number
  ) => {
    if (!scannedResult) return;
    const arr = Array.isArray((scannedResult as any)[field]) ? [...(scannedResult as any)[field]] : [];
    arr.splice(idx, 1);
    setScannedResult({ ...scannedResult, [field]: arr });
  };

  const buildArchiveEntry = (overrideCategory?: DigitalArchiveEntry['category']): DigitalArchiveEntry => {
    const primary = pages[0];
    const dataUri = primary ? `data:${primary.mimeType};base64,${primary.base64Data}` : '';
    return {
      id: `arch-scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: editTitle || scannedResult?.subject || primary?.name || 'Upper Office Document',
      category: overrideCategory || 'Official Document',
      fileName: primary?.name || 'scanned-document',
      fileUrl: dataUri,
      fileType: primary?.mimeType || 'text/plain',
      fileSize: primary?.size || 0,
      uploadedAt: new Date().toISOString(),
      metadata: {
        refNo: editLetterNo || undefined,
        date: editDate,
        subject: editTitle,
        officeSource: editOffice
      },
      htmlContent: `<div style="font-family:sans-serif;padding:24px;line-height:1.6;">
        <h2>${editTitle || 'Official Document'}</h2>
        <p><strong>Issuing Office:</strong> ${editOffice || 'Upper Education Office'}<br/>
        <strong>Ref / Letter No:</strong> ${editLetterNo || '—'} &nbsp;|&nbsp; <strong>Date:</strong> ${editDate}</p>
        <hr/>
        <p><strong>Summary:</strong> ${editSummary || '—'}</p>
        <pre style="white-space:pre-wrap;background:#f8fafc;padding:12px;border:1px solid #cbd5e1;border-radius:8px;">${
          editFullText || scannedResult?.fullExtractedText || editSummary || ''
        }</pre>
      </div>`
    };
  };

  const handleInsertPermanent = () => {
    if (!scannedResult || pages.length === 0) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const selectedOpt = MODULE_OPTIONS.find(m => m.id === targetModule) || MODULE_OPTIONS[0];
    let savedMsg = '';

    if (targetModule === 'holidays') {
      const rawHols = Array.isArray(scannedResult.holidays) ? scannedResult.holidays : [];
      const entries: HolidayEntry[] =
        rawHols.length > 0
          ? rawHols
              .map((h: any) => ({
                date: normalizeDateString(h.date || editDate) || editDate,
                title: h.title || editTitle || 'Official Holiday',
                sindhiTitle: h.sindhiTitle || undefined,
                category: (h.category as HolidayEntry['category']) || 'Sindh Provincial Holiday',
                notificationRef: h.notificationRef || editLetterNo || undefined,
                details: h.details || editSummary || undefined
              }))
              .filter(h => Boolean(h.date))
          : [
              {
                date: editDate || todayStr,
                title: editTitle || 'Official Holiday Notification',
                category: 'Sindh Provincial Holiday',
                notificationRef: editLetterNo || undefined,
                details: editSummary || undefined
              }
            ];

      upsertHolidays(entries);

      if (triggerHolidaySms && entries.length > 0 && typeof window !== 'undefined') {
        const sortedDates = entries.map(e => e.date).sort();
        window.dispatchEvent(
          new CustomEvent('gbels-vacation-sms-trigger', {
            detail: {
              startDate: sortedDates[0],
              endDate: sortedDates[sortedDates.length - 1],
              title: entries[0].title,
              sindhiTitle: entries[0].sindhiTitle,
              details: entries[0].details
            }
          })
        );
      }
      savedMsg = `Inserted ${entries.length} holiday entry(s) into School Calendar Vault permanently.`;
    } else if (targetModule === 'outward_letters') {
      const letters = Array.isArray(scannedResult.outwardLetters) ? scannedResult.outwardLetters : [];
      const item = letters[0] || {};
      handlers.onIssueOutward?.({
        dispatchDate: normalizeDateString(item.dispatchDate || editDate) || todayStr,
        date: normalizeDateString(item.dispatchDate || editDate) || todayStr,
        subject: editTitle || item.subject || scannedResult.subject,
        recipient: item.recipient || editOffice || 'DEO / TEO Office',
        category: (item.category as any) || 'Circular',
        referenceNo: editLetterNo || item.referenceNo || undefined,
        remarks: editSummary || item.remarks || 'Scanned via Upper Office Document Scanner'
      });
      savedMsg = `Saved circular "${editTitle}" into Official Dak & Letters Register permanently.`;
    } else if (targetModule === 'students') {
      const rawStudents = Array.isArray(scannedResult.students) ? scannedResult.students : [];
      if (rawStudents.length === 0) {
        setScanError('No student rows detected in this scan. Try selecting Digital Archive or Official Circular instead.');
        return;
      }
      const formatted: Student[] = rawStudents.map((st: any, idx: number) => ({
        id: `stu-scan-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        grNo: String(st.grNo || `NEW-${Date.now().toString().slice(-4)}-${idx + 1}`),
        rollNo: idx + 1,
        name: String(st.name || 'Student').trim(),
        fatherName: String(st.fatherName || '').trim(),
        casteSurname: String(st.casteSurname || 'Samejo').trim(),
        gender: String(st.gender || '').toLowerCase().includes('f') ? 'Female' : 'Male',
        currentClass: normalizeStudentClass(st.currentClass),
        section: 'A',
        dob: normalizeDateString(st.dob || '2016-01-01') || '2016-01-01',
        bFormNo: String(st.bFormNo || '').trim(),
        fatherCnic: String(st.fatherCnic || '').trim(),
        guardianPhone: String(st.guardianPhone || '').trim(),
        address: String(st.address || settings.unionCouncil || settings.schoolAddress || '').trim(),
        admissionDate: editDate || todayStr,
        admissionClass: normalizeStudentClass(st.currentClass),
        conduct: 'Good',
        status: 'Active',
        remarks: `Imported from ${editOffice || 'Upper Office'} scan (${editLetterNo || pages[0]?.name || ''})`
      }));
      handlers.onInsertStudents?.(formatted);
      savedMsg = `Inserted ${formatted.length} student record(s) into Students Directory permanently.`;
    } else if (targetModule === 'teachers') {
      const rawTeachers = Array.isArray(scannedResult.teachers) ? scannedResult.teachers : [];
      if (rawTeachers.length === 0) {
        setScanError('No staff/teacher rows detected in this scan. Choose Digital Archive or Letters instead.');
        return;
      }
      const formatted: Teacher[] = rawTeachers.map((t: any, idx: number) => ({
        id: `tchr-scan-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        personalNo: String(t.personalNo || `PID-${Date.now().toString().slice(-4)}-${idx + 1}`),
        name: String(t.name || 'Staff Member').trim(),
        fatherName: String(t.fatherName || '').trim(),
        designation: (t.designation as any) || 'PST',
        staffCategory: 'Teaching',
        bpsGrade: Number(t.bpsGrade) || 14,
        cnic: String(t.cnic || '').trim(),
        mobile: String(t.mobile || '').trim(),
        email: '',
        qualification: String(t.qualification || 'B.A / B.Ed').trim(),
        joiningDate: normalizeDateString(t.joiningDate || editDate) || todayStr,
        currentSchoolJoiningDate: normalizeDateString(t.joiningDate || editDate) || todayStr,
        assignedClasses: [],
        assignedSubjects: [],
        status: 'Active',
        address: settings.taluka || ''
      }));
      handlers.onInsertTeachers?.(formatted);
      savedMsg = `Inserted ${formatted.length} staff member(s) into Faculty Portal permanently.`;
    } else if (targetModule === 'timetables') {
      const rows = Array.isArray(scannedResult.timetableRows) ? scannedResult.timetableRows : [];
      const rowDefs =
        rows.length > 0
          ? rows.map((r: any, idx: number) => ({
              id: `row-${idx + 1}`,
              label: r.periodLabel || `Period ${idx + 1}`,
              subLabel: r.timeLabel || ''
            }))
          : [{ id: 'row-1', label: 'Period 1', subLabel: '08:00 - 08:40' }];
      const colDefs = [
        { id: 'mon', label: 'Monday' },
        { id: 'tue', label: 'Tuesday' },
        { id: 'wed', label: 'Wednesday' },
        { id: 'thu', label: 'Thursday' },
        { id: 'fri', label: 'Friday' },
        { id: 'sat', label: 'Saturday' }
      ];
      const cells: Record<string, any> = {};
      rows.forEach((r: any, idx: number) => {
        const rid = `row-${idx + 1}`;
        cells[`${rid}__mon`] = { primaryText: r.monday || '' };
        cells[`${rid}__tue`] = { primaryText: r.tuesday || '' };
        cells[`${rid}__wed`] = { primaryText: r.wednesday || '' };
        cells[`${rid}__thu`] = { primaryText: r.thursday || '' };
        cells[`${rid}__fri`] = { primaryText: r.friday || '' };
        cells[`${rid}__sat`] = { primaryText: r.saturday || '' };
      });
      const newTt: WeeklyTimetable = {
        id: `tt-scan-${Date.now()}`,
        name: editTitle || 'Scanned Upper Office Timetable',
        classId: 'Class 1',
        section: 'A',
        entries: [],
        effectiveDate: editDate || todayStr,
        isActive: true,
        category: 'Custom',
        description: editSummary || `Imported from ${editOffice}`,
        mode: 'custom_grid',
        customGrid: {
          cornerLabel: 'Period / Time',
          rows: rowDefs,
          columns: colDefs,
          cells,
          tableTheme: 'classic',
          orientation: 'landscape'
        }
      };
      handlers.onAddTimetable?.(newTt);
      savedMsg = `Inserted timetable "${newTt.name}" permanently into Timetable Management.`;
    } else if (targetModule === 'textbooks') {
      const rawBooks = Array.isArray(scannedResult.textbooks) ? scannedResult.textbooks : [];
      if (rawBooks.length === 0) {
        setScanError('No textbook/stock items detected in this scan.');
        return;
      }
      const items: TextbookItem[] = rawBooks.map((b: any, idx: number) => ({
        id: `tb-scan-${Date.now()}-${idx}`,
        bookName: String(b.bookName || 'Textbook / Item').trim(),
        subjectOrCategory: String(b.subjectOrCategory || 'General').trim(),
        classLevel: normalizeStudentClass(b.classLevel),
        totalStock: Number(b.totalStock) || 0,
        distributedCount: 0
      }));
      handlers.onAddTextbooks?.(items);
      savedMsg = `Added ${items.length} textbook/stock item(s) permanently.`;
    } else if (targetModule === 'estimates') {
      const rawItems = Array.isArray(scannedResult.estimateItems) ? scannedResult.estimateItems : [];
      const items = rawItems.map((it: any, idx: number) => {
        const qty = Number(it.quantity) || 1;
        const price = Number(it.unitPrice) || 0;
        return {
          id: `est-it-${Date.now()}-${idx}`,
          srNo: idx + 1,
          itemName: String(it.itemName || 'Requirement Item'),
          itemDetails: String(it.itemDetails || ''),
          quantity: qty,
          unit: String(it.unit || 'Nos'),
          unitPrice: price,
          amount: qty * price,
          remarks: String(it.remarks || '')
        };
      });
      const subtotal = items.reduce((s: number, it: any) => s + it.amount, 0);
      const est: SchoolRequirementEstimate = {
        id: `est-scan-${Date.now()}`,
        estimateNo: editLetterNo || `EST-${Date.now().toString().slice(-4)}`,
        title: editTitle || 'Upper Office Scanned Estimate',
        category: 'General School Requirements',
        department: 'School Education & Literacy Department Govt. of Sindh',
        addressedToTitle: editOffice || 'District Education Officer',
        addressedToOffice: settings.district,
        dated: editDate || todayStr,
        preparedByName: settings.headmasterName,
        preparedByDesignation: settings.headmasterDesignation,
        showMonogram: true,
        showSindhLogo: true,
        showDualLogos: true,
        logoSize: 64,
        showWatermark: false,
        showItemDetails: true,
        showUnitColumn: true,
        showRemarksColumn: true,
        showSignatures: true,
        showPreparedBy: true,
        showVerifiedBy: true,
        showCountersigned: true,
        paperOrientation: 'portrait',
        fontSize: 12,
        items,
        subtotal,
        taxOrContingencyPercent: 0,
        taxOrContingencyAmount: 0,
        taxOrContingencyLabel: 'Contingency',
        grandTotal: subtotal,
        grandTotalInWords: `PKR ${subtotal.toLocaleString()} Only`,
        notes: editSummary ? [editSummary] : [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'Draft'
      };
      handlers.onAddEstimate?.(est);
      savedMsg = `Inserted estimate "${est.title}" permanently into School Estimates.`;
    } else if (targetModule === 'questions') {
      const rawQs = Array.isArray(scannedResult.questions) ? scannedResult.questions : [];
      if (rawQs.length === 0) {
        setScanError('No exam questions detected in this document.');
        return;
      }
      const qItems: QuestionItem[] = rawQs.map((q: any, idx: number) => ({
        id: `q-scan-${Date.now()}-${idx}`,
        questionText: String(q.questionText || ''),
        type: (['mcq', 'short', 'long', 'true_false', 'fill_blank'].includes(q.questionType)
          ? q.questionType
          : 'mcq') as any,
        subjectId: String(q.subject || 'General'),
        classLevel: normalizeStudentClass(q.classLevel),
        chapter: editTitle || 'Upper Office Paper',
        marks: 1,
        options: Array.isArray(q.options) ? q.options.map(String) : undefined,
        correctAnswer: q.correctAnswer ? String(q.correctAnswer) : undefined,
        difficulty: 'Medium'
      }));
      handlers.onAddQuestions?.(qItems);
      savedMsg = `Inserted ${qItems.length} question(s) permanently into Question Bank.`;
    } else {
      handlers.onAddArchive?.(buildArchiveEntry('Official Document'));
      savedMsg = `Saved "${editTitle}" permanently in Digital Archive Vault.`;
    }

    if (alsoArchiveCopy && targetModule !== 'digital_archive') {
      handlers.onAddArchive?.(
        buildArchiveEntry(targetModule === 'outward_letters' ? 'Official Letter' : 'Official Document')
      );
    }

    try {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setSavedNotice({ text: savedMsg, navTab: selectedOpt.navTab });
  };

  const renderPreviewRows = () => {
    if (!scannedResult) return null;
    if (targetModule === 'students' && scannedResult.students?.length > 0) {
      return (
        <div className="overflow-x-auto max-h-48 border border-slate-200 rounded-xl bg-white">
          <table className="w-full text-[11px] text-left">
            <thead className="bg-slate-100 text-slate-700 sticky top-0">
              <tr>
                <th className="px-2.5 py-1.5">GR</th>
                <th className="px-2.5 py-1.5">Student Name</th>
                <th className="px-2.5 py-1.5">Father Name</th>
                <th className="px-2.5 py-1.5">Class</th>
                <th className="px-2.5 py-1.5">Mobile</th>
                <th className="px-2 py-1.5 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scannedResult.students.map((s, idx) => (
                <tr key={idx}>
                  <td className="px-2.5 py-1.5 font-mono">{s.grNo || 'Auto'}</td>
                  <td className="px-2.5 py-1.5 font-semibold">{s.name}</td>
                  <td className="px-2.5 py-1.5">{s.fatherName}</td>
                  <td className="px-2.5 py-1.5">{s.currentClass}</td>
                  <td className="px-2.5 py-1.5 font-mono">{s.guardianPhone || '—'}</td>
                  <td className="px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => removeExtractedItem('students', idx)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (targetModule === 'holidays' && scannedResult.holidays?.length > 0) {
      return (
        <div className="overflow-x-auto max-h-44 border border-slate-200 rounded-xl bg-white">
          <table className="w-full text-[11px] text-left">
            <thead className="bg-slate-100 text-slate-700 sticky top-0">
              <tr>
                <th className="px-2.5 py-1.5">Date</th>
                <th className="px-2.5 py-1.5">Title</th>
                <th className="px-2.5 py-1.5">Category</th>
                <th className="px-2 py-1.5 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scannedResult.holidays.map((h, idx) => (
                <tr key={idx}>
                  <td className="px-2.5 py-1.5 font-mono">{h.date}</td>
                  <td className="px-2.5 py-1.5 font-semibold">{h.title}</td>
                  <td className="px-2.5 py-1.5">{h.category}</td>
                  <td className="px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => removeExtractedItem('holidays', idx)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (targetModule === 'teachers' && scannedResult.teachers?.length > 0) {
      return (
        <div className="overflow-x-auto max-h-44 border border-slate-200 rounded-xl bg-white">
          <table className="w-full text-[11px] text-left">
            <thead className="bg-slate-100 text-slate-700 sticky top-0">
              <tr>
                <th className="px-2.5 py-1.5">PID</th>
                <th className="px-2.5 py-1.5">Staff Name</th>
                <th className="px-2.5 py-1.5">Desig / BPS</th>
                <th className="px-2.5 py-1.5">Mobile</th>
                <th className="px-2 py-1.5 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scannedResult.teachers.map((t, idx) => (
                <tr key={idx}>
                  <td className="px-2.5 py-1.5 font-mono">{t.personalNo || 'Auto'}</td>
                  <td className="px-2.5 py-1.5 font-semibold">{t.name}</td>
                  <td className="px-2.5 py-1.5">{t.designation} (BPS-{t.bpsGrade || 14})</td>
                  <td className="px-2.5 py-1.5 font-mono">{t.mobile || '—'}</td>
                  <td className="px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => removeExtractedItem('teachers', idx)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    return null;
  };

  return (
    <div
      className="no-print fixed inset-0 z-[9998] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
      onDragOver={e => e.preventDefault()}
      onDrop={e => {
        e.preventDefault();
        if (e.dataTransfer?.files?.length) {
          ingestFiles(e.dataTransfer.files, pages.length > 0);
        }
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-600 text-white shrink-0">
              <ScanLine size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold truncate">
                  Advanced Upper Office Document Scanner
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    isOnline ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {isOnline ? <Wifi size={10} /> : <WifiOff size={10} />}
                  {isOnline ? 'Online + Offline Ready' : '100% Offline Active'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                Multi-Page Camera / Gallery / PDF / Word / Excel -&gt; Fast Exact Extraction -&gt; Permanent Save
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50">
          {/* Step 1: Safe Multi-Page Upload / Camera Capture & Engine Options */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  1. Upload or Capture Upper Office Document(s)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Auto-compresses mobile photos safely (no app reload) · supports Multi-Page images, PDF, Word (.docx), Excel (.xlsx/.csv).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.docx,.xlsx,.xls,.csv,.txt"
                  onChange={e => handleFilePick(e, pages.length > 0)}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={e => handleFilePick(e, pages.length > 0)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isPreparingFiles}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  <Camera size={14} />
                  {pages.length > 0 ? '+ Camera Page' : 'Camera Scan'}
                </button>
                <button
                  type="button"
                  disabled={isPreparingFiles}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold cursor-pointer"
                >
                  {isPreparingFiles ? <Loader2 size={14} className="animate-spin" /> : pages.length > 0 ? <Plus size={14} /> : <Upload size={14} />}
                  {isPreparingFiles ? 'Preparing...' : pages.length > 0 ? 'Add More Pages' : 'Choose File / Picture'}
                </button>
              </div>
            </div>

            {pages.length > 0 && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {pages.map((pg, idx) => (
                    <div
                      key={pg.id}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {pg.previewUrl ? (
                          <img
                            src={pg.previewUrl}
                            alt={pg.name}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-300 shrink-0"
                          />
                        ) : pg.name.toLowerCase().endsWith('.xlsx') || pg.name.toLowerCase().endsWith('.xls') ? (
                          <FileSpreadsheet size={28} className="text-emerald-600 shrink-0" />
                        ) : (
                          <FileText size={28} className="text-blue-600 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {pages.length > 1 ? `Page ${idx + 1}: ` : ''}{pg.name}
                          </p>
                          <p className="text-[10.5px] font-mono text-slate-500">
                            {(pg.size / 1024).toFixed(0)} KB · {pg.enhanceBw ? 'B&W Crisp' : 'Color'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {pg.mimeType.startsWith('image/') && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleRotatePage(pg.id)}
                              title="Rotate 90°"
                              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                            >
                              <RotateCw size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBwPage(pg.id)}
                              title="Toggle Crisp B&W Document Contrast"
                              className={`p-1.5 rounded-lg border cursor-pointer ${
                                pg.enhanceBw
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <Contrast size={13} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePage(pg.id)}
                          title="Remove page"
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <Cpu size={13} className="text-slate-500" />
                    <span className="font-semibold text-slate-600">Scan Engine:</span>
                    <select
                      value={engineMode}
                      onChange={e => setEngineMode(e.target.value as any)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800 text-[11px]"
                    >
                      <option value="auto">Auto (Fast Cloud AI + Offline Auto-Fallback)</option>
                      <option value="offline">100% Offline Local Engine (Zero Internet)</option>
                      <option value="online">Fast Cloud AI Only</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleScanDocument}
                    disabled={isScanning}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer shrink-0 shadow-xs"
                  >
                    {isScanning ? <Loader2 size={15} className="animate-spin" /> : <ScanLine size={15} />}
                    {isScanning ? scanStageText || 'Scanning...' : `Fast Scan & Extract (${pages.length} file${pages.length > 1 ? 's' : ''})`}
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Target Module / File to Insert Into
                </label>
                <select
                  value={targetModule}
                  onChange={e => setTargetModule(e.target.value as TargetScanModule)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white font-semibold text-slate-800"
                >
                  {MODULE_OPTIONS.map(opt => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Optional Extraction Instruction
                </label>
                <input
                  type="text"
                  value={customNotes}
                  onChange={e => setCustomNotes(e.target.value)}
                  placeholder="e.g. Extract summer vacation dates / Class 6 students list..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                />
              </div>
            </div>
          </div>

          {scanError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={16} className="text-rose-600 shrink-0" />
              <span>{scanError}</span>
            </div>
          )}

          {savedNotice && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
                <span>{savedNotice.text}</span>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate(savedNotice.navTab);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer shrink-0"
                >
                  Open Module <ExternalLink size={13} />
                </button>
              )}
            </div>
          )}

          {/* Step 2: Review Extracted Metadata, Structured Table Rows, Full Text & Save */}
          {scannedResult && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-900">
                      2. Review Extracted Data &amp; Save Permanently
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {scannedResult.engineNote || (scannedResult.engineUsed === 'offline_local' ? 'Offline Local Scan' : 'Fast Cloud AI')}
                      {scanElapsedMs ? ` · ${(scanElapsedMs / 1000).toFixed(1)}s` : ''}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Recommended Module:{' '}
                    <strong className="text-emerald-700">
                      {MODULE_OPTIONS.find(m => m.id === scannedResult.recommendedModule)?.label ||
                        scannedResult.recommendedModule}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFullTextDrawer(v => !v)}
                  className="text-[11px] font-bold text-slate-700 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer shrink-0"
                >
                  {showFullTextDrawer ? 'Hide Raw Extracted Text' : 'Inspect / Edit Full Text'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Document Title / Subject
                  </label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Issuing Office (DEO / TEO / Director)
                  </label>
                  <input
                    type="text"
                    value={editOffice}
                    onChange={e => setEditOffice(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Letter / Order No. &amp; Date
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={editLetterNo}
                      onChange={e => setEditLetterNo(e.target.value)}
                      placeholder="Ref No."
                      className="w-1/2 px-2.5 py-2 border border-slate-300 rounded-xl font-mono"
                    />
                    <input
                      type="date"
                      value={editDate}
                      onChange={e => setEditDate(e.target.value)}
                      className="w-1/2 px-2 py-2 border border-slate-300 rounded-xl font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Extracted Summary &amp; Details
                </label>
                <textarea
                  rows={2}
                  value={editSummary}
                  onChange={e => setEditSummary(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>

              {showFullTextDrawer && (
                <div className="text-xs">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Full OCR / Extracted Document Text (Editable)
                  </label>
                  <textarea
                    rows={6}
                    value={editFullText}
                    onChange={e => setEditFullText(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-[11px] bg-slate-50"
                  />
                </div>
              )}

              {/* Detected Counts + Quick Module Switch */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2.5">
                <p className="font-bold text-slate-800">
                  Detected Structured Records (click a pill with counts to target that module):
                </p>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                  {[
                    { id: 'holidays' as TargetScanModule, label: 'Holidays', count: scannedResult.holidays?.length || 0 },
                    { id: 'outward_letters' as TargetScanModule, label: 'Circulars', count: scannedResult.outwardLetters?.length || 0 },
                    { id: 'students' as TargetScanModule, label: 'Students', count: scannedResult.students?.length || 0 },
                    { id: 'teachers' as TargetScanModule, label: 'Teachers', count: scannedResult.teachers?.length || 0 },
                    { id: 'timetables' as TargetScanModule, label: 'Timetable', count: scannedResult.timetableRows?.length || 0 },
                    { id: 'textbooks' as TargetScanModule, label: 'Textbooks', count: scannedResult.textbooks?.length || 0 },
                    { id: 'estimates' as TargetScanModule, label: 'Estimates', count: scannedResult.estimateItems?.length || 0 },
                    { id: 'questions' as TargetScanModule, label: 'Questions', count: scannedResult.questions?.length || 0 }
                  ].map(chip => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setTargetModule(chip.id)}
                      className={`px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                        targetModule === chip.id
                          ? 'bg-slate-900 text-white border-slate-900 font-bold'
                          : chip.count > 0
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200 font-semibold'
                          : 'bg-white text-slate-500 border-slate-200'
                      }`}
                    >
                      {chip.label}: {chip.count}
                    </button>
                  ))}
                </div>

                {renderPreviewRows()}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="space-y-1.5 text-xs">
                  {targetModule !== 'digital_archive' && (
                    <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alsoArchiveCopy}
                        onChange={e => setAlsoArchiveCopy(e.target.checked)}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <FolderArchive size={14} className="text-slate-500" />
                      Also save original document permanently in Digital Archive
                    </label>
                  )}
                  {targetModule === 'holidays' && (
                    <label className="flex items-center gap-2 font-semibold text-emerald-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={triggerHolidaySms}
                        onChange={e => setTriggerHolidaySms(e.target.checked)}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Auto-prepare Sindhi Holiday SMS for Parents (via SIM 03491434794)</span>
                    </label>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleInsertPermanent}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  <CheckCircle2 size={16} />
                  Insert into Selected Module &amp; Save Permanently
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
