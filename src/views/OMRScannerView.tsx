import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ScanLine,
  Camera,
  Upload,
  CheckCircle2,
  XCircle,
  Sparkles,
  Award,
  RefreshCw,
  Printer,
  FileText,
  Settings,
  UserCheck,
  LayoutTemplate,
  Play,
  Square,
  Zap,
  HelpCircle,
  Check,
  Minus,
  Trash2,
  Edit3,
  Search,
  Filter,
  BookOpen,
  Sliders,
  Archive,
  Download,
  Eye,
  AlertCircle,
  ListOrdered,
  FileSpreadsheet,
  Hash,
  Columns,
  Plus,
  ArrowRight,
  BarChart3,
  Layers,
  GraduationCap,
  ClipboardCheck,
  LayoutGrid,
  RotateCcw,
  ChevronRight,
  ArrowLeft,
  Maximize2,
  Minimize2
} from 'lucide-react';
import {
  Student,
  StudentClass,
  InstitutionalSettings,
  DigitalArchiveEntry,
  OMRSubjectSection,
  OMRSubjectScore,
  SavedOMRExam,
  StudentTestRecord
} from '../types';
import { ALL_CLASSES, triggerPrint } from '../lib/utils';
import { computeLetterGrade } from '../lib/studentTests';
import { SchoolLogo } from '../components/SchoolLogo';
import { createArchiveEntry } from '../lib/archiveService';
import { CLOUD_CONFIG_UPDATED_EVENT, syncSharedConfigDoc } from '../lib/firestoreSync';
import {
  processOfflineOMRSheet,
  OMRQuestionResult,
  OfflineOMREvaluationResult,
  OMRTemplateGeometry,
  OMROverlayBubblePoint,
  OMROverlayRollPoint,
  measureOMRTemplateFromDOM,
  evaluateAnswersAgainstKey,
  normalizeOptionLabel
} from '../lib/offlineOMRScanner';
import { OMRVisualOverlay } from '../components/OMRVisualOverlay';

interface OMRScannerViewProps {
  students: Student[];
  settings: InstitutionalSettings;
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entry: DigitalArchiveEntry) => void;
  archive?: DigitalArchiveEntry[];
  onUpsertStudentTestRecords?: (records: StudentTestRecord[]) => void;
}

const PRESET_SUBJECTS = [
  { name: 'Mathematics', sindhiName: 'رياضي', code: 'MATH', mcqSubjectId: 'sub-math' },
  { name: 'English', sindhiName: 'انگريزي', code: 'ENG', mcqSubjectId: 'sub-eng' },
  { name: 'General Science', sindhiName: 'سائنس', code: 'SCI', mcqSubjectId: 'sub-sci' },
  { name: 'Sindhi', sindhiName: 'سنڌي', code: 'SND', mcqSubjectId: 'sub-sindhi' },
  { name: 'Computer Education', sindhiName: 'ڪمپيوٽر تعليم', code: 'CMP', mcqSubjectId: 'sub-cmp' },
  { name: 'Islamiat / Ethics', sindhiName: 'اسلاميات / اخلاقيات', code: 'ISL', mcqSubjectId: 'sub-isl' },
  { name: 'Urdu', sindhiName: 'اردو', code: 'URD', mcqSubjectId: 'sub-urdu' },
  { name: 'General Knowledge / Computer', sindhiName: 'جنرل ناليج / ڪمپيوٽر', code: 'GK', mcqSubjectId: 'sub-gk' }
];

const DEFAULT_SUBJECT_SECTIONS: OMRSubjectSection[] = [
  { id: 'sec-1', name: 'Mathematics', sindhiName: 'رياضي', code: 'MATH', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-math' },
  { id: 'sec-2', name: 'English', sindhiName: 'انگريزي', code: 'ENG', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-eng' },
  { id: 'sec-3', name: 'General Science', sindhiName: 'سائنس', code: 'SCI', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-sci' },
  { id: 'sec-4', name: 'Sindhi', sindhiName: 'سنڌي', code: 'SND', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-sindhi' }
];

const DEFAULT_SAVED_EXAMS: SavedOMRExam[] = [
  {
    id: 'exam-monthly-diagnostic',
    title: 'Monthly Diagnostic & MCQ Assessment',
    examDate: new Date().toISOString().split('T')[0],
    targetClass: 'Class 8',
    subjectSections: DEFAULT_SUBJECT_SECTIONS,
    totalQuestions: 100,
    totalMarks: 100,
    optionsCount: 4,
    answerKey: (() => {
      const k: Record<number, string> = {};
      const opts = ['A', 'B', 'C', 'D'];
      for (let i = 1; i <= 100; i++) k[i] = opts[(i - 1) % 4];
      return k;
    })(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

export const OMRScannerView: React.FC<OMRScannerViewProps> = ({
  students,
  settings,
  onSaveArchive,
  onAutoArchive,
  onUpsertStudentTestRecords
}) => {
  // Navigation Tabs (EvalBee Hub, Live Scanner, View Reports, Master Answer Key, Bubble Sheet Print)
  const [activeTab, setActiveTab] = useState<'hub' | 'scan' | 'reports' | 'answer_key' | 'generate'>('scan');

  // --- EXAM & ANSWER KEY PERSISTENCE STATE ---
  const [savedExams, setSavedExams] = useState<SavedOMRExam[]>(() => {
    try {
      const raw = localStorage.getItem('omr_saved_exams');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_SAVED_EXAMS;
  });

  const [activeExamId, setActiveExamId] = useState<string>(() => {
    try {
      const savedActiveId = localStorage.getItem('omr_active_exam_id');
      const raw = localStorage.getItem('omr_saved_exams');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (savedActiveId && parsed.some((e: SavedOMRExam) => e.id === savedActiveId)) {
            return savedActiveId;
          }
          return parsed[0].id;
        }
      }
      if (savedActiveId) return savedActiveId;
    } catch (e) {}
    return 'exam-monthly-diagnostic';
  });

  // --- TAB 1: GENERATE BUBBLE SHEET STATE ---
  const [selectedClass, setSelectedClass] = useState<StudentClass | 'ALL'>('Class 8');
  const [sheetMode, setSheetMode] = useState<'individual' | 'blank'>('individual');
  const [printTarget, setPrintTarget] = useState<'single' | 'batch' | 'blank'>('single');
  const [examTitle, setExamTitle] = useState<string>('Monthly Diagnostic & MCQ Assessment');
  const [examDate, setExamDate] = useState<string>(new Date().toISOString().split('T')[0]);
  
  // Subject Sections & Exact Template Layout Configuration
  const [subjectSections, setSubjectSections] = useState<OMRSubjectSection[]>(DEFAULT_SUBJECT_SECTIONS);
  const [optionsCount, setOptionsCount] = useState<number>(4); // 4 (A,B,C,D) or 5 (A,B,C,D,E)
  const [fontSize, setFontSize] = useState<number>(9.5);
  const [bubbleSize, setBubbleSize] = useState<number>(19); // 16 to 24 px
  const [negativeMarks, setNegativeMarks] = useState<number>(0);
  const [showInstructions, setShowInstructions] = useState<boolean>(true);
  const [showFiducials, setShowFiducials] = useState<boolean>(true);
  const [selectedStudentForPreview, setSelectedStudentForPreview] = useState<string>('');
  const [canonicalTemplateGeometry, setCanonicalTemplateGeometry] = useState<OMRTemplateGeometry | null>(null);
  const canonicalSheetRef = useRef<HTMLDivElement>(null);

  // Total questions derived from subject sections
  const totalQuestions = useMemo(() => {
    return subjectSections.reduce((sum, sec) => sum + (Number(sec.questionCount) || 0), 0);
  }, [subjectSections]);

  // Derived subject section ranges (Start Q to End Q)
  const sectionRanges = useMemo(() => {
    let currentStart = 1;
    return subjectSections.map(sec => {
      const qCount = Number(sec.questionCount) || 0;
      const startQ = currentStart;
      const endQ = currentStart + qCount - 1;
      currentStart += qCount;
      return {
        ...sec,
        startQ,
        endQ,
        totalMarks: qCount * (Number(sec.marksPerQuestion) || 1)
      };
    });
  }, [subjectSections]);

  // Printable columns for OMR sheet: balances questions so up to 100 Qs fit cleanly across columns (max 25 rows per column)
  const printableColumns = useMemo(() => {
    const cols: Array<{
      colKey: string;
      secId: string;
      secName: string;
      sindhiName?: string;
      secCode: string;
      secTotalMarks: number;
      secQuestionCount: number;
      subColLabel?: string;
      questions: number[];
    }> = [];

    sectionRanges.forEach((sec) => {
      const qList: number[] = [];
      for (let q = sec.startQ; q <= sec.endQ; q++) {
        qList.push(q);
      }

      // If section question count is <= 25, keep as single column
      // If section question count is > 25, partition into chunks of max 25 questions per column
      const maxQPerCol = Math.max(15, Math.ceil(qList.length / Math.ceil(qList.length / 25)));
      const chunks: number[][] = [];
      for (let i = 0; i < qList.length; i += maxQPerCol) {
        chunks.push(qList.slice(i, i + maxQPerCol));
      }

      chunks.forEach((chunk, cIdx) => {
        cols.push({
          colKey: `${sec.id}-col-${cIdx}`,
          secId: sec.id,
          secName: sec.name,
          sindhiName: sec.sindhiName,
          secCode: sec.code,
          secTotalMarks: sec.totalMarks,
          secQuestionCount: sec.questionCount,
          subColLabel: chunks.length > 1 ? `(${cIdx + 1}/${chunks.length})` : undefined,
          questions: chunk
        });
      });
    });

    return cols;
  }, [sectionRanges]);

  // --- TAB 3: ANSWER KEY STATE (Dynamic to exact totalQuestions) ---
  const [answerKey, setAnswerKey] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    const opts = ['A', 'B', 'C', 'D'];
    for (let i = 1; i <= 100; i++) {
      initial[i] = opts[(i - 1) % 4];
    }
    return initial;
  });

  // Quick Paste Answer Key Modal / Input
  const [showPasteKeyModal, setShowPasteKeyModal] = useState<boolean>(false);
  const [pasteKeyText, setPasteKeyText] = useState<string>('');

  // --- TAB 2: SCANNER & COMPUTER VISION STATE ---
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);

  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraPermissionError, setCameraPermissionError] = useState<string | null>(null);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [continuousScanMode, setContinuousScanMode] = useState<boolean>(true);
  const [isAutoScanActive, setIsAutoScanActive] = useState<boolean>(false);
  const [isTorchOn, setIsTorchOn] = useState<boolean>(false);
  const [isFullScreenViewfinder, setIsFullScreenViewfinder] = useState<boolean>(true);
  const [savedToastVisible, setSavedToastVisible] = useState<boolean>(false);
  const [uploadedImageSrc, setUploadedImageSrc] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [scanStatusMsg, setScanStatusMsg] = useState<string>('');
  const [scanSensitivity, setScanSensitivity] = useState<'low' | 'normal' | 'high'>('normal');
  const [scanEngine, setScanEngine] = useState<'ai_vision' | 'offline_cv'>('offline_cv');
  const [lastEngineUsed, setLastEngineUsed] = useState<string>('Precision CV OMR Engine');
  const [scanDiagnostics, setScanDiagnostics] = useState<{
    scanQuality: 'High' | 'Medium' | 'Low';
    alignmentMethod: string;
    alignmentScore: number;
    fiducialsFound: number;
    scanWarnings: string[];
    uncertainQuestions: number[];
    missingKeyQuestions: number[];
    unreadableQuestions: number[];
    rectifiedImageSrc?: string;
    overlayBubbles?: OMROverlayBubblePoint[];
    overlayRollBubbles?: OMROverlayRollPoint[];
  } | null>(null);
  
  // Evaluation Result State
  const [detectedRollNo, setDetectedRollNo] = useState<string>('');
  const [matchedStudent, setMatchedStudent] = useState<Student | null>(null);
  const [detectedAnswers, setDetectedAnswers] = useState<Record<number, string>>({});
  const [questionResults, setQuestionResults] = useState<Record<number, OMRQuestionResult>>({});
  const [showManualOverrideTable, setShowManualOverrideTable] = useState<boolean>(false);
  const [showSingleStudentPrintModal, setShowSingleStudentPrintModal] = useState<boolean>(false);
  const [evaluationResult, setEvaluationResult] = useState<{
    totalQuestions: number;
    attempted: number;
    correct: number;
    wrong: number;
    skipped: number;
    doubleMarked: number;
    uncertain?: number;
    totalMarks: number;
    obtainedMarks: number;
    percentage: number;
    grade: string;
    subjectScores: OMRSubjectScore[];
    questionResults?: Record<number, OMRQuestionResult>;
  } | null>(null);

  // EVALBEE WORKFLOW STATES
  const [showOverwriteModal, setShowOverwriteModal] = useState<{ show: boolean; rollNo: string; onConfirm: () => void }>({
    show: false,
    rollNo: '',
    onConfirm: () => {}
  });
  const [showEditScanModal, setShowEditScanModal] = useState<boolean>(false);
  const [editFormRollNo, setEditFormRollNo] = useState<string>('');
  const [editFormAnswers, setEditFormAnswers] = useState<Record<number, string>>({});
  const [viewingReportStudentId, setViewingReportStudentId] = useState<string | null>(null);
  const [searchReportQuery, setSearchReportQuery] = useState<string>('');

  // Scan next student sheet reset (EvalBee continuous workflow)
  const handleScanNextStudent = (keepCamera: boolean = true) => {
    setUploadedImageSrc(null);
    setEvaluationResult(null);
    setScanDiagnostics(null);
    setMatchedStudent(null);
    setDetectedRollNo('');
    setDetectedAnswers({});
    setQuestionResults({});
    setScanStatusMsg('Ready for next student sheet. Position sheet within frame.');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (keepCamera && !isCameraActive) {
      startCamera(selectedCameraId, cameraFacingMode);
    }
  };

  // --- TAB 4: EVALUATION LOGS ---
  const [evaluationLogs, setEvaluationLogs] = useState<Array<{
    id: string;
    timestamp: string;
    studentId?: string;
    studentName: string;
    fatherName: string;
    surname: string;
    currentClass: string;
    rollNo: string;
    totalQuestions: number;
    correct: number;
    wrong: number;
    skipped: number;
    doubleMarked?: number;
    obtainedMarks: number;
    totalMarks: number;
    percentage: number;
    grade: string;
    answers: Record<number, string>;
    subjectScores: OMRSubjectScore[];
    scannedImage?: string;
  }>>([]);

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<string>('');

  // EVALBEE WORKFLOW ACTIONS: CANCEL, EDIT, SAVE
  const handleEvalBeeCancel = () => {
    handleScanNextStudent();
  };

  const handleEvalBeeEdit = () => {
    if (!evaluationResult) return;
    setEditFormRollNo(detectedRollNo || (matchedStudent ? String(matchedStudent.rollNo) : ''));
    setEditFormAnswers({ ...detectedAnswers });
    setShowEditScanModal(true);
  };

  const handleSaveEditedScan = () => {
    const rollTrimmed = editFormRollNo.trim();
    const cleanRoll = rollTrimmed.replace(/\D/g, '');
    const foundStudent = students.find(s => {
      const sRoll = String(s.rollNo ?? '').replace(/\D/g, '');
      const sGr = String(s.grNo ?? '').replace(/\D/g, '');
      return (
        (rollTrimmed && (String(s.rollNo) === rollTrimmed || String(s.grNo) === rollTrimmed)) ||
        (cleanRoll && ((sRoll && sRoll === cleanRoll) || (sGr && sGr === cleanRoll)))
      );
    });

    const candidateStudent: Student = foundStudent || {
      id: `guest-${rollTrimmed || Date.now()}`,
      rollNo: parseInt(rollTrimmed, 10) || 0,
      grNo: `GR-${rollTrimmed || '0'}`,
      name: matchedStudent?.name || (rollTrimmed ? `Candidate #${rollTrimmed}` : 'Unassigned Candidate'),
      fatherName: matchedStudent?.fatherName || '—',
      casteSurname: matchedStudent?.casteSurname || '',
      currentClass: selectedClass === 'ALL' ? 'Class 8' : selectedClass,
      section: 'A',
      status: 'Active' as const,
      gender: 'Male' as const,
      dob: '',
      bFormNo: '',
      fatherCnic: '',
      guardianPhone: '',
      address: '',
      admissionDate: '',
      admissionClass: '',
      conduct: 'Good'
    };

    const evaluated = evaluateAnswersAgainstKey(
      editFormAnswers,
      totalQuestions,
      subjectSections,
      answerKey,
      optionsCount,
      negativeMarks,
      questionResults
    );

    setDetectedRollNo(rollTrimmed);
    setMatchedStudent(candidateStudent);
    setDetectedAnswers(editFormAnswers);
    setQuestionResults(evaluated.questionResults);
    setScanDiagnostics(prev =>
      prev
        ? {
            ...prev,
            uncertainQuestions: evaluated.uncertainQuestions,
            missingKeyQuestions: evaluated.missingKeyQuestions
          }
        : prev
    );

    setEvaluationResult({
      totalQuestions,
      attempted: evaluated.attempted,
      correct: evaluated.correct,
      wrong: evaluated.wrong,
      skipped: evaluated.skipped,
      doubleMarked: evaluated.doubleMarked,
      uncertain: evaluated.uncertain,
      totalMarks: evaluated.totalMarks,
      obtainedMarks: evaluated.obtainedMarks,
      percentage: evaluated.percentage,
      grade: evaluated.grade,
      subjectScores: evaluated.subjectScores,
      questionResults: evaluated.questionResults
    });

    setShowEditScanModal(false);
    setToastMessage('✓ Scan details updated and recalculated accurately!');
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleEvalBeeSave = () => {
    if (!evaluationResult) return;
    if ((evaluationResult.uncertain || 0) > 0) {
      setToastMessage(`⚠️ Please review and resolve ${evaluationResult.uncertain} uncertain answer(s) before saving!`);
      setTimeout(() => setToastMessage(''), 4000);
      return;
    }
    const targetStudent: Student = matchedStudent || {
      id: `guest-${detectedRollNo || Date.now()}`,
      rollNo: parseInt(detectedRollNo, 10) || 0,
      grNo: detectedRollNo || 'N/A',
      name: detectedRollNo ? `Candidate (Roll #${detectedRollNo})` : 'Unassigned Candidate',
      fatherName: '—',
      casteSurname: '',
      gender: 'Male',
      currentClass: selectedClass === 'ALL' ? 'Class 8' : selectedClass,
      section: 'A',
      dob: '',
      bFormNo: '',
      fatherCnic: '',
      guardianPhone: '',
      address: '',
      admissionDate: '',
      admissionClass: '',
      conduct: 'Good',
      status: 'Active'
    };
    const roll = detectedRollNo || String(targetStudent.rollNo);
    const existing = Boolean(roll && evaluationLogs.some(l => l.rollNo === roll));

    const executeSave = () => {
      const newLogEntry = {
        id: `eval-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        timestamp: new Date().toISOString(),
        studentId: targetStudent.id,
        studentName: targetStudent.name,
        fatherName: targetStudent.fatherName,
        surname: targetStudent.casteSurname || '',
        currentClass: targetStudent.currentClass,
        rollNo: roll,
        totalQuestions,
        correct: evaluationResult.correct,
        wrong: evaluationResult.wrong,
        skipped: evaluationResult.skipped,
        doubleMarked: evaluationResult.doubleMarked || 0,
        obtainedMarks: evaluationResult.obtainedMarks,
        totalMarks: evaluationResult.totalMarks,
        percentage: evaluationResult.percentage,
        grade: evaluationResult.grade,
        answers: detectedAnswers,
        subjectScores: evaluationResult.subjectScores,
        scannedImage: scanDiagnostics?.rectifiedImageSrc || uploadedImageSrc || ''
      };

      setEvaluationLogs(prev => {
        const next = [newLogEntry, ...prev.filter(l => l.rollNo !== roll)];
        localStorage.setItem('omr_evaluation_logs', JSON.stringify(next));
        return next;
      });

      // Auto-Sync Marks directly to the MCQs Test & Mark Sheet module
      try {
        const raw = localStorage.getItem('mcq_test_marksheet_state');
        let mcqState = raw ? JSON.parse(raw) : {
          testTitle: examTitle || 'Monthly MCQ Test / Diagnostic Assessment Sheet',
          testDate: examDate || new Date().toISOString().split('T')[0],
          availableSubjects: [],
          selectedSubjectIds: [],
          scores: {}
        };

        if (!mcqState.scores) mcqState.scores = {};
        if (!mcqState.scores[targetStudent.id]) mcqState.scores[targetStudent.id] = {};

        const currentAvailable = mcqState.availableSubjects || [];
        const currentSelectedIds = new Set(mcqState.selectedSubjectIds || []);

        evaluationResult.subjectScores.forEach(sub => {
          let matchingSub = currentAvailable.find(
            (a: any) =>
              a.id === sub.mcqSubjectId ||
              a.code?.toLowerCase() === sub.code.toLowerCase() ||
              a.name?.toLowerCase() === sub.name.toLowerCase()
          );

          let subId = matchingSub?.id || sub.mcqSubjectId || `sub-${sub.code.toLowerCase()}`;

          if (!matchingSub) {
            currentAvailable.push({
              id: subId,
              name: sub.name,
              code: sub.code,
              maxMarks: sub.totalMarks
            });
          }

          currentSelectedIds.add(subId);
          mcqState.scores[targetStudent.id][subId] = sub.obtainedMarks;
        });

        mcqState.availableSubjects = currentAvailable;
        mcqState.selectedSubjectIds = Array.from(currentSelectedIds);
        localStorage.setItem('mcq_test_marksheet_state', JSON.stringify(mcqState));
        syncSharedConfigDoc('mcq_marksheet', 'exams', { state: mcqState }).catch(() => {});

        // Dispatch storage update events
        window.dispatchEvent(new CustomEvent('mcq_marksheet_updated', { detail: { studentId: targetStudent.id } }));
        window.dispatchEvent(new Event('storage'));
      } catch (e) {
        console.warn('Could not auto sync marks to MCQ marksheet:', e);
      }

      setToastMessage('✓ Saved & Added to MCQ Marksheet');
      setSavedToastVisible(true);
      setTimeout(() => {
        setToastMessage('');
        setSavedToastVisible(false);
      }, 2500);

      // Auto-reset and return to live scanner ready for next student (EvalBee behavior)
      handleScanNextStudent();
      setShowOverwriteModal({ show: false, rollNo: '', onConfirm: () => {} });
    };

    if (existing) {
      setShowOverwriteModal({
        show: true,
        rollNo: roll,
        onConfirm: executeSave
      });
    } else {
      executeSave();
    }
  };

  // CSV Export
  const handleExportReportsCSV = () => {
    if (evaluationLogs.length === 0) return;
    const headers = ['Rank', 'Roll No', 'Student Name', 'Father Name', 'Class', 'Total Marks', 'Obtained Marks', 'Percentage', 'Grade', 'Correct', 'Wrong', 'Skipped', 'Double Marked', 'Timestamp'];
    const rows = evaluationLogs.map((log, idx) => [
      idx + 1,
      log.rollNo,
      `"${log.studentName}"`,
      `"${log.fatherName}"`,
      `"${log.currentClass}"`,
      log.totalMarks,
      log.obtainedMarks,
      `${log.percentage.toFixed(1)}%`,
      log.grade,
      log.correct,
      log.wrong,
      log.skipped,
      log.doubleMarked || 0,
      `"${log.timestamp}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `OMR_Report_${examTitle.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Load initial active exam details + saved template settings
  useEffect(() => {
    try {
      const activeExam = savedExams.find(e => e.id === activeExamId) || savedExams[0];
      if (activeExam) {
        setExamTitle(activeExam.title);
        setExamDate(activeExam.examDate || new Date().toISOString().split('T')[0]);
        if (activeExam.targetClass) setSelectedClass(activeExam.targetClass);
        if (activeExam.subjectSections && activeExam.subjectSections.length > 0) {
          setSubjectSections(activeExam.subjectSections);
        }
        if (activeExam.optionsCount) setOptionsCount(activeExam.optionsCount);
        if (typeof activeExam.bubbleSize === 'number') setBubbleSize(activeExam.bubbleSize);
        if (typeof activeExam.fontSize === 'number') setFontSize(activeExam.fontSize);
        if (typeof activeExam.showInstructions === 'boolean') setShowInstructions(activeExam.showInstructions);
        if (typeof activeExam.showFiducials === 'boolean') setShowFiducials(activeExam.showFiducials);
        if (typeof activeExam.negativeMarks === 'number') setNegativeMarks(activeExam.negativeMarks);
        if (activeExam.templateGeometry) setCanonicalTemplateGeometry(activeExam.templateGeometry);
        if (activeExam.answerKey && Object.keys(activeExam.answerKey).length > 0) {
          setAnswerKey(activeExam.answerKey);
        }
      }

      const savedLogs = localStorage.getItem('omr_evaluation_logs');
      if (savedLogs) {
        setEvaluationLogs(JSON.parse(savedLogs));
      }
    } catch (e) {}
  }, []);

  const skipOmrCloudPushRef = useRef(true);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      skipOmrCloudPushRef.current = false;
    }, 500);

    const onCloudUpdate = () => {
      skipOmrCloudPushRef.current = true;
      try {
        const rawExams = localStorage.getItem('omr_saved_exams');
        if (rawExams) {
          const parsedExams = JSON.parse(rawExams);
          if (Array.isArray(parsedExams) && parsedExams.length > 0) {
            setSavedExams(parsedExams);
            const matched = parsedExams.find((e: SavedOMRExam) => e.id === activeExamId) || parsedExams[0];
            if (matched) {
              setExamTitle(matched.title);
              if (matched.examDate) setExamDate(matched.examDate);
              if (matched.targetClass) setSelectedClass(matched.targetClass);
              if (Array.isArray(matched.subjectSections) && matched.subjectSections.length > 0) {
                setSubjectSections(matched.subjectSections);
              }
              if (matched.answerKey && Object.keys(matched.answerKey).length > 0) {
                setAnswerKey(matched.answerKey);
              }
            }
          }
        }
        const rawSections = localStorage.getItem('omr_subject_sections');
        if (rawSections) {
          const parsedSections = JSON.parse(rawSections);
          if (Array.isArray(parsedSections) && parsedSections.length > 0) {
            setSubjectSections(parsedSections);
          }
        }
        const rawKey = localStorage.getItem('omr_saved_answer_key');
        if (rawKey) {
          const parsedKey = JSON.parse(rawKey);
          if (parsedKey && typeof parsedKey === 'object') {
            setAnswerKey(parsedKey);
          }
        }
        const rawLogs = localStorage.getItem('omr_evaluation_logs');
        if (rawLogs) {
          const parsedLogs = JSON.parse(rawLogs);
          if (Array.isArray(parsedLogs)) {
            setEvaluationLogs(parsedLogs);
          }
        }
      } catch {}
      setTimeout(() => {
        skipOmrCloudPushRef.current = false;
      }, 300);
    };

    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    };
  }, [activeExamId]);

  useEffect(() => {
    if (skipOmrCloudPushRef.current) return;
    const timer = setTimeout(() => {
      syncSharedConfigDoc('omr_config', 'exams', {
        savedExams,
        evaluationLogs: evaluationLogs.slice(0, 100),
        savedAnswerKey: answerKey,
        subjectSections,
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [savedExams, subjectSections, evaluationLogs, answerKey]);

  // Measure canonical offscreen DOM OMR sheet whenever template configuration changes
  // Guarantees 1:1 pixel-accurate coordinates between printed sheet & scanner
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const el = canonicalSheetRef.current;
      if (!el) return;
      const measured = measureOMRTemplateFromDOM(el, {
        examId: activeExamId,
        optionsCount,
        totalQuestions,
        bubbleSizePx: bubbleSize,
        fontSizePt: fontSize,
        showInstructions
      });
      if (measured) {
        setCanonicalTemplateGeometry(measured);
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [
    activeExamId,
    subjectSections,
    optionsCount,
    totalQuestions,
    bubbleSize,
    fontSize,
    showInstructions,
    examTitle,
    settings.schoolName,
    settings.sindhiUrduName,
    activeTab
  ]);

  // Filter students for generate tab
  const classStudents = useMemo(() => {
    if (selectedClass === 'ALL') return students.filter(s => s.status === 'Active');
    return students.filter(s => s.currentClass === selectedClass && s.status === 'Active');
  }, [students, selectedClass]);

  useEffect(() => {
    if (classStudents.length > 0 && !selectedStudentForPreview) {
      setSelectedStudentForPreview(classStudents[0].id);
    }
  }, [classStudents, selectedStudentForPreview]);

  // --- EXAM SELECTION & UNIFIED SAVING LOGIC ---
  const handleSelectExam = (examId: string) => {
    const exam = savedExams.find(e => e.id === examId);
    if (!exam) return;
    setActiveExamId(examId);
    localStorage.setItem('omr_active_exam_id', examId);
    setExamTitle(exam.title);
    setExamDate(exam.examDate || new Date().toISOString().split('T')[0]);
    if (exam.targetClass) setSelectedClass(exam.targetClass);
    if (exam.subjectSections && exam.subjectSections.length > 0) {
      setSubjectSections(exam.subjectSections);
    }
    if (exam.optionsCount) setOptionsCount(exam.optionsCount);
    setBubbleSize(typeof exam.bubbleSize === 'number' ? exam.bubbleSize : 19);
    setFontSize(typeof exam.fontSize === 'number' ? exam.fontSize : 9.5);
    setShowInstructions(typeof exam.showInstructions === 'boolean' ? exam.showInstructions : true);
    setShowFiducials(typeof exam.showFiducials === 'boolean' ? exam.showFiducials : true);
    setNegativeMarks(typeof exam.negativeMarks === 'number' ? exam.negativeMarks : 0);
    setCanonicalTemplateGeometry(exam.templateGeometry || null);
    setAnswerKey(exam.answerKey ? { ...exam.answerKey } : {});
    setEvaluationResult(null);
    setScanDiagnostics(null);
    setToastMessage(`✓ Loaded Exam: "${exam.title}" with its exact Template & Saved Answer Key (${Object.keys(exam.answerKey || {}).length} Qs)!`);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleSaveCurrentExam = () => {
    const sanitizedKey: Record<number, string> = {};
    for (let i = 1; i <= totalQuestions; i++) {
      const norm = normalizeOptionLabel(answerKey[i] ?? (answerKey as any)[String(i)], optionsCount);
      if (norm && ['A', 'B', 'C', 'D', 'E'].includes(norm)) {
        sanitizedKey[i] = norm;
      }
    }

    const computedTotalMarks = subjectSections.reduce(
      (sum, sec) => sum + (Number(sec.questionCount) || 0) * (Number(sec.marksPerQuestion) || 1),
      0
    );

    const updatedExam: SavedOMRExam = {
      id: activeExamId || `exam-${Date.now()}`,
      title: examTitle || 'Monthly Diagnostic & MCQ Assessment',
      examDate: examDate,
      targetClass: selectedClass,
      subjectSections: subjectSections,
      totalQuestions: totalQuestions,
      totalMarks: computedTotalMarks,
      optionsCount: optionsCount,
      answerKey: sanitizedKey,
      bubbleSize,
      fontSize,
      showInstructions,
      showFiducials,
      negativeMarks,
      templateGeometry: canonicalTemplateGeometry || undefined,
      createdAt: savedExams.find(e => e.id === activeExamId)?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const existingIdx = savedExams.findIndex(e => e.id === updatedExam.id);
    let nextExams: SavedOMRExam[] = [];
    if (existingIdx >= 0) {
      nextExams = savedExams.map((e, idx) => idx === existingIdx ? updatedExam : e);
    } else {
      nextExams = [...savedExams, updatedExam];
    }
    setSavedExams(nextExams);
    setActiveExamId(updatedExam.id);
    localStorage.setItem('omr_active_exam_id', updatedExam.id);
    localStorage.setItem('omr_saved_exams', JSON.stringify(nextExams));
    localStorage.setItem('omr_subject_sections', JSON.stringify(subjectSections));
    localStorage.setItem('omr_saved_answer_key', JSON.stringify(sanitizedKey));
    setToastMessage(`✓ Exam "${updatedExam.title}" (${Object.keys(sanitizedKey).length}/${totalQuestions} keys) & Sheet Template saved permanently!`);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleCreateNewExam = () => {
    const newId = `exam-${Date.now()}`;
    const newExam: SavedOMRExam = {
      id: newId,
      title: `Assessment ${savedExams.length + 1} (${selectedClass})`,
      examDate: new Date().toISOString().split('T')[0],
      targetClass: selectedClass,
      subjectSections: DEFAULT_SUBJECT_SECTIONS,
      totalQuestions: 100,
      totalMarks: 100,
      optionsCount: 4,
      bubbleSize: 19,
      fontSize: 9.5,
      showInstructions: true,
      showFiducials: true,
      negativeMarks: 0,
      answerKey: (() => {
        const k: Record<number, string> = {};
        const opts = ['A', 'B', 'C', 'D'];
        for (let i = 1; i <= 100; i++) k[i] = opts[(i - 1) % 4];
        return k;
      })(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const nextExams = [...savedExams, newExam];
    setSavedExams(nextExams);
    setActiveExamId(newId);
    localStorage.setItem('omr_active_exam_id', newId);
    setExamTitle(newExam.title);
    setSubjectSections(newExam.subjectSections);
    setOptionsCount(4);
    setBubbleSize(19);
    setFontSize(9.5);
    setShowInstructions(true);
    setShowFiducials(true);
    setNegativeMarks(0);
    setAnswerKey(newExam.answerKey);
    localStorage.setItem('omr_saved_exams', JSON.stringify(nextExams));
    setToastMessage(`✓ Created new Exam: "${newExam.title}"! Configure sections & answer key.`);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleDeleteExam = (examId: string) => {
    if (savedExams.length <= 1) {
      alert('You must have at least one exam configuration saved.');
      return;
    }
    if (!window.confirm('Are you sure you want to delete this saved exam configuration and its answer key?')) return;
    const nextExams = savedExams.filter(e => e.id !== examId);
    setSavedExams(nextExams);
    localStorage.setItem('omr_saved_exams', JSON.stringify(nextExams));
    if (activeExamId === examId && nextExams.length > 0) {
      handleSelectExam(nextExams[0].id);
    }
  };

  // Helper function to persist subject sections & keep active exam in sync
  const updateSubjectSections = (updated: OMRSubjectSection[]) => {
    setSubjectSections(updated);
    localStorage.setItem('omr_subject_sections', JSON.stringify(updated));
    const newTotalQs = updated.reduce((sum, sec) => sum + (Number(sec.questionCount) || 0), 0);
    const newTotalMarks = updated.reduce(
      (sum, sec) => sum + (Number(sec.questionCount) || 0) * (Number(sec.marksPerQuestion) || 1),
      0
    );
    setSavedExams(prev => {
      const next = prev.map(e =>
        e.id === activeExamId
          ? { ...e, subjectSections: updated, totalQuestions: newTotalQs, totalMarks: newTotalMarks, updatedAt: new Date().toISOString() }
          : e
      );
      localStorage.setItem('omr_saved_exams', JSON.stringify(next));
      return next;
    });
  };

  // Add a new subject section
  const handleAddSubjectSection = () => {
    const nextIdx = subjectSections.length + 1;
    const defaultPreset = PRESET_SUBJECTS[(nextIdx - 1) % PRESET_SUBJECTS.length];
    const newSection: OMRSubjectSection = {
      id: `sec-${Date.now()}`,
      name: defaultPreset.name,
      sindhiName: defaultPreset.sindhiName,
      code: defaultPreset.code,
      questionCount: 25,
      marksPerQuestion: 1,
      mcqSubjectId: defaultPreset.mcqSubjectId
    };
    updateSubjectSections([...subjectSections, newSection]);
  };

  // Remove a subject section
  const handleRemoveSubjectSection = (id: string) => {
    if (subjectSections.length <= 1) {
      alert('You must have at least one subject section in the OMR bubble sheet.');
      return;
    }
    updateSubjectSections(subjectSections.filter(s => s.id !== id));
  };

  // Update a subject section property
  const handleUpdateSection = (id: string, field: keyof OMRSubjectSection, value: any) => {
    const updated = subjectSections.map(sec => {
      if (sec.id !== id) return sec;
      return { ...sec, [field]: value };
    });
    updateSubjectSections(updated);
  };

  // Quick Preset Layouts
  const handleApplyPresetLayout = (layoutType: '4_subjects_100' | '4_subjects_50' | '2_subjects_50' | '1_subject_25' | '5_subjects_100') => {
    if (layoutType === '4_subjects_100') {
      updateSubjectSections([
        { id: 'sec-1', name: 'Mathematics', sindhiName: 'رياضي', code: 'MATH', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-math' },
        { id: 'sec-2', name: 'English', sindhiName: 'انگريزي', code: 'ENG', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-eng' },
        { id: 'sec-3', name: 'General Science', sindhiName: 'سائنس', code: 'SCI', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-sci' },
        { id: 'sec-4', name: 'Sindhi', sindhiName: 'سنڌي', code: 'SND', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-sindhi' }
      ]);
    } else if (layoutType === '4_subjects_50') {
      updateSubjectSections([
        { id: 'sec-1', name: 'Mathematics', sindhiName: 'رياضي', code: 'MATH', questionCount: 15, marksPerQuestion: 1, mcqSubjectId: 'sub-math' },
        { id: 'sec-2', name: 'English', sindhiName: 'انگريزي', code: 'ENG', questionCount: 15, marksPerQuestion: 1, mcqSubjectId: 'sub-eng' },
        { id: 'sec-3', name: 'General Science', sindhiName: 'سائنس', code: 'SCI', questionCount: 10, marksPerQuestion: 1, mcqSubjectId: 'sub-sci' },
        { id: 'sec-4', name: 'Sindhi', sindhiName: 'سنڌي', code: 'SND', questionCount: 10, marksPerQuestion: 1, mcqSubjectId: 'sub-sindhi' }
      ]);
    } else if (layoutType === '2_subjects_50') {
      updateSubjectSections([
        { id: 'sec-1', name: 'Mathematics', sindhiName: 'رياضي', code: 'MATH', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-math' },
        { id: 'sec-2', name: 'English', sindhiName: 'انگريزي', code: 'ENG', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-eng' }
      ]);
    } else if (layoutType === '1_subject_25') {
      updateSubjectSections([
        { id: 'sec-1', name: 'General Science', sindhiName: 'سائنس', code: 'SCI', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-sci' }
      ]);
    } else if (layoutType === '5_subjects_100') {
      updateSubjectSections([
        { id: 'sec-1', name: 'Mathematics', sindhiName: 'رياضي', code: 'MATH', questionCount: 20, marksPerQuestion: 1, mcqSubjectId: 'sub-math' },
        { id: 'sec-2', name: 'English', sindhiName: 'انگريزي', code: 'ENG', questionCount: 20, marksPerQuestion: 1, mcqSubjectId: 'sub-eng' },
        { id: 'sec-3', name: 'General Science', sindhiName: 'سائنس', code: 'SCI', questionCount: 20, marksPerQuestion: 1, mcqSubjectId: 'sub-sci' },
        { id: 'sec-4', name: 'Sindhi', sindhiName: 'سنڌي', code: 'SND', questionCount: 20, marksPerQuestion: 1, mcqSubjectId: 'sub-sindhi' },
        { id: 'sec-5', name: 'Computer Education', sindhiName: 'ڪمپيوٽر تعليم', code: 'CMP', questionCount: 20, marksPerQuestion: 1, mcqSubjectId: 'sub-cmp' }
      ]);
    }
    setToastMessage('✓ Subject sections preset applied!');
    setTimeout(() => setToastMessage(''), 2500);
  };

  // Save Answer Key (normalizes strictly by question number, never invents missing entries)
  const saveAnswerKey = (newKey: Record<number, string>, silent: boolean = false) => {
    const sanitizedKey: Record<number, string> = {};
    for (let i = 1; i <= totalQuestions; i++) {
      const norm = normalizeOptionLabel(newKey[i] ?? (newKey as any)[String(i)], optionsCount);
      if (norm && ['A', 'B', 'C', 'D', 'E'].includes(norm)) {
        sanitizedKey[i] = norm;
      }
    }
    setAnswerKey(sanitizedKey);
    localStorage.setItem('omr_saved_answer_key', JSON.stringify(sanitizedKey));

    // Auto-update active saved exam with the new answer key
    setSavedExams(prev => {
      const updated = prev.map(e =>
        e.id === activeExamId ? { ...e, answerKey: sanitizedKey, totalQuestions, updatedAt: new Date().toISOString() } : e
      );
      localStorage.setItem('omr_saved_exams', JSON.stringify(updated));
      return updated;
    });

    if (!silent) {
      setToastMessage(`✓ Answer Key saved for ${Object.keys(sanitizedKey).length}/${totalQuestions} Questions across ${subjectSections.length} Subjects!`);
      setTimeout(() => setToastMessage(''), 3000);
    }
  };

  // Quick Paste Answer Key Parser
  const handleParsePastedAnswerKey = () => {
    if (!pasteKeyText.trim()) return;
    const text = pasteKeyText.toUpperCase();
    const newKey = { ...answerKey };

    // Format 1: "1:A 2:B 3:C" or "1.A 2.B" or "1-A, 2-B"
    const matchPairs = text.match(/(\d+)\s*[:.\-=)\/]\s*([A-E])/g);
    if (matchPairs && matchPairs.length > 0) {
      matchPairs.forEach(pair => {
        const parts = pair.match(/(\d+)\s*[:.\-=)\/]\s*([A-E])/);
        if (parts) {
          const qNum = parseInt(parts[1], 10);
          const opt = parts[2];
          if (qNum >= 1 && qNum <= totalQuestions) {
            newKey[qNum] = opt;
          }
        }
      });
    } else {
      // Format 2: Sequence of letters like "ABCDABCD..." or "A B C D A B C D"
      const letters = text.replace(/[^A-E]/g, '').split('');
      letters.forEach((letter, idx) => {
        const qNum = idx + 1;
        if (qNum <= totalQuestions) {
          newKey[qNum] = letter;
        }
      });
    }

    saveAnswerKey(newKey);
    setShowPasteKeyModal(false);
    setPasteKeyText('');
    setToastMessage('✓ Master Answer Key successfully imported from pasted text!');
    setTimeout(() => setToastMessage(''), 3500);
  };

  // Manual override / uncertainty resolution for detected student answers
  const handleManualAnswerOverride = (qNum: number, choice: string) => {
    const normChoice = normalizeOptionLabel(choice, optionsCount) || 'SKIPPED';
    const updatedAnswers = { ...detectedAnswers, [qNum]: normChoice };
    setDetectedAnswers(updatedAnswers);

    const evaluated = evaluateAnswersAgainstKey(
      updatedAnswers,
      totalQuestions,
      subjectSections,
      answerKey,
      optionsCount,
      negativeMarks,
      questionResults
    );

    setQuestionResults(evaluated.questionResults);
    setScanDiagnostics(prev =>
      prev
        ? {
            ...prev,
            uncertainQuestions: evaluated.uncertainQuestions,
            missingKeyQuestions: evaluated.missingKeyQuestions
          }
        : prev
    );

    setEvaluationResult({
      totalQuestions,
      attempted: evaluated.attempted,
      correct: evaluated.correct,
      wrong: evaluated.wrong,
      skipped: evaluated.skipped,
      doubleMarked: evaluated.doubleMarked,
      uncertain: evaluated.uncertain,
      totalMarks: evaluated.totalMarks,
      obtainedMarks: evaluated.obtainedMarks,
      percentage: evaluated.percentage,
      grade: evaluated.grade,
      subjectScores: evaluated.subjectScores,
      questionResults: evaluated.questionResults
    });
  };

  // Set all answer keys for a specific subject section
  const handleSetSectionKeys = (startQ: number, endQ: number, opt: string) => {
    const next = { ...answerKey };
    for (let q = startQ; q <= endQ; q++) {
      next[q] = opt;
    }
    saveAnswerKey(next);
  };

  // --- ROBUST MULTI-FALLBACK CAMERA MANAGEMENT (EVALBEE COMPATIBLE) ---
  const startCamera = async (deviceId?: string, facing?: 'environment' | 'user') => {
    try {
      setIsCameraActive(true);
      setCameraPermissionError(null);
      setScanStatusMsg('Opening camera viewfinder...');

      // Stop any existing stream tracks first
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }

      const targetFacing = facing || cameraFacingMode;
      let stream: MediaStream | null = null;

      // Tier 1: Try device ID if specified, or high-res facingMode
      try {
        const constraints: MediaStreamConstraints = deviceId
          ? {
              video: {
                deviceId: { exact: deviceId },
                width: { ideal: 1920 },
                height: { ideal: 1080 }
              },
              audio: false
            }
          : {
              video: {
                facingMode: { ideal: targetFacing },
                width: { ideal: 1920 },
                height: { ideal: 1080 }
              },
              audio: false
            };
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (tier1Err) {
        console.warn('Camera Tier 1 constraint failed, attempting Tier 2 (basic facingMode)...', tier1Err);
        // Tier 2: Try basic facing mode without resolution constraint
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: targetFacing },
            audio: false
          });
        } catch (tier2Err) {
          console.warn('Camera Tier 2 failed, attempting Tier 3 (generic video)...', tier2Err);
          // Tier 3: Any video device available
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
          });
        }
      }

      if (!stream) {
        throw new Error('Could not obtain video stream from device camera.');
      }

      setCameraStream(stream);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        videoRef.current.playsInline = true;
        videoRef.current.autoplay = true;

        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play().catch(playErr => {
            console.log('Video play error (handled):', playErr);
          });
        };
      }

      // Enumerate cameras for device switch dropdown
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter(d => d.kind === 'videoinput');
        setAvailableCameras(videoInputs);
        if (deviceId) {
          setSelectedCameraId(deviceId);
        } else if (videoInputs.length > 0 && !selectedCameraId) {
          setSelectedCameraId(videoInputs[0].deviceId);
        }
      } catch (enumErr) {
        console.log('Camera enumerate warning:', enumErr);
      }

      setScanStatusMsg('📷 Live Camera Active. Align 4 corner black boxes of OMR sheet inside guide corners.');
    } catch (err: any) {
      console.error('Camera access error:', err);
      setIsCameraActive(false);
      const isPermDenied =
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError' ||
        (err?.message && (
          err.message.toLowerCase().includes('permission') ||
          err.message.toLowerCase().includes('denied') ||
          err.message.toLowerCase().includes('not allowed')
        ));

      if (isPermDenied) {
        setCameraPermissionError('Camera permission was denied in your browser. You can allow camera in browser site settings or tap "📸 Native Phone Camera" below to take a photo directly.');
        setScanStatusMsg('❌ Camera permission denied. Please allow camera in browser settings or use "📸 Native Phone Camera" to capture directly.');
      } else {
        setCameraPermissionError(err?.message || 'Camera is in use or unavailable.');
        setScanStatusMsg(`❌ Camera could not be opened: ${err?.message || 'Camera is in use or unavailable.'} You can capture or upload a sheet photo directly.`);
      }
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setIsCameraActive(false);
    setScanStatusMsg('Camera closed.');
  };

  // Flip camera between Rear (environment) and Front (user)
  const handleFlipCamera = () => {
    const nextFacing = cameraFacingMode === 'environment' ? 'user' : 'environment';
    setCameraFacingMode(nextFacing);
    startCamera(undefined, nextFacing);
  };

  // Toggle Flashlight / Torch for scanning in low light
  const handleToggleTorch = async () => {
    if (!cameraStream) return;
    const track = cameraStream.getVideoTracks()[0];
    if (!track) return;
    try {
      const capabilities = (track.getCapabilities && track.getCapabilities()) as any;
      if (capabilities && capabilities.torch) {
        const nextTorch = !isTorchOn;
        await (track as any).applyConstraints({
          advanced: [{ torch: nextTorch }]
        });
        setIsTorchOn(nextTorch);
        setToastMessage(nextTorch ? '⚡ Flashlight ON' : 'Flashlight OFF');
        setTimeout(() => setToastMessage(''), 2000);
      } else {
        setToastMessage('Flashlight/Torch is not supported on this device/camera.');
        setTimeout(() => setToastMessage(''), 2500);
      }
    } catch (err: any) {
      console.warn('Torch toggle warning:', err);
      setToastMessage('Torch error: ' + (err?.message || 'Unsupported'));
      setTimeout(() => setToastMessage(''), 2500);
    }
  };

  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [cameraStream]);

  // Handle Photo File Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        const base64 = event.target.result as string;
        setUploadedImageSrc(base64);
        processOMRImage(base64);
      }
    };
    reader.readAsDataURL(file);
  };

  // Capture frame from live camera
  const captureCameraFrame = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    setUploadedImageSrc(dataUrl);
    processOMRImage(dataUrl);
  };

  // Helper to compute subject-wise scores from detected answers (single source of truth)
  const computeSubjectScores = (answersMap: Record<number, string>): OMRSubjectScore[] => {
    return evaluateAnswersAgainstKey(
      answersMap,
      totalQuestions,
      subjectSections,
      answerKey,
      optionsCount,
      negativeMarks,
      questionResults
    ).subjectScores;
  };

  // --- MANUAL ANSWER OVERRIDE HANDLER (Teacher can adjust student marks interactively) ---
  const handleOverrideStudentAnswer = (qNum: number, newOption: string) => {
    handleManualAnswerOverride(qNum, newOption);
  };

  // Helper to auto-sync scanned marks directly into the MCQ Test & Mark Sheet module in real-time
  const syncScannedResultToMCQMarksheet = (student: Student, subjectScores: OMRSubjectScore[]) => {
    try {
      const raw = localStorage.getItem('mcq_test_marksheet_state');
      let mcqState = raw ? JSON.parse(raw) : {
        testTitle: examTitle || 'Monthly MCQ Test / Diagnostic Assessment Sheet',
        testDate: examDate || new Date().toISOString().split('T')[0],
        availableSubjects: [],
        selectedSubjectIds: [],
        scores: {}
      };

      if (!mcqState.scores) mcqState.scores = {};
      if (!mcqState.scores[student.id]) mcqState.scores[student.id] = {};

      const currentAvailable = Array.isArray(mcqState.availableSubjects) ? mcqState.availableSubjects : [];
      const currentSelectedIds = new Set(Array.isArray(mcqState.selectedSubjectIds) ? mcqState.selectedSubjectIds : []);

      subjectScores.forEach(sub => {
        let matchingSub = currentAvailable.find(
          (a: any) =>
            a.id === sub.mcqSubjectId ||
            (a.code && a.code.toLowerCase() === sub.code.toLowerCase()) ||
            (a.name && a.name.toLowerCase() === sub.name.toLowerCase())
        );

        let subId = matchingSub?.id || sub.mcqSubjectId || `sub-${sub.code.toLowerCase()}`;

        if (!matchingSub) {
          currentAvailable.push({
            id: subId,
            name: sub.name,
            code: sub.code,
            maxMarks: sub.totalMarks
          });
        }

        currentSelectedIds.add(subId);
        mcqState.scores[student.id][subId] = sub.obtainedMarks;
      });

      mcqState.availableSubjects = currentAvailable;
      mcqState.selectedSubjectIds = Array.from(currentSelectedIds);
      localStorage.setItem('mcq_test_marksheet_state', JSON.stringify(mcqState));

      window.dispatchEvent(new CustomEvent('mcq_marksheet_updated', { detail: { studentId: student.id } }));
      window.dispatchEvent(new Event('storage'));
    } catch (e) {
      console.warn('Could not auto-sync marks to MCQ marksheet:', e);
    }
  };

  // --- DETERMINISTIC COMPUTER VISION & TEMPLATE-LOCKED OMR SCANNER ENGINE ---
  const processOMRImage = async (imageSrc: string) => {
    setIsProcessing(true);
    setScanDiagnostics(null);

    const activeExam = savedExams.find(e => e.id === activeExamId);
    const effectiveAnswerKey =
      answerKey && Object.keys(answerKey).length > 0 ? answerKey : activeExam?.answerKey || {};
    const templateToUse = canonicalTemplateGeometry || activeExam?.templateGeometry || null;

    // Optional AI Vision mode (never uses Answer Key to guess student answers; evaluates deterministically via evaluateAnswersAgainstKey)
    if (scanEngine === 'ai_vision') {
      setScanStatusMsg(`🌟 Scanning with Vision Assist + Deterministic Key Evaluation for ${totalQuestions} questions...`);

      try {
        const response = await fetch('/api/omr-scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image: imageSrc,
            numQuestions: totalQuestions,
            expectedSections: subjectSections,
            positiveMarks: 1,
            negativeMarks: negativeMarks
          })
        });

        if (response.ok) {
          const data = await response.json();
          if (data.success && data.result) {
            const r = data.result;

            if (!r.isValidSheet) {
              setIsProcessing(false);
              setEvaluationResult(null);
              setMatchedStudent(null);
              setDetectedRollNo('');
              setScanStatusMsg(`❌ No valid OMR Bubble Sheet detected: ${r.errorReason || 'Please ensure the photo clearly contains a printed OMR bubble answer sheet.'}`);
              return;
            }

            const studentRoll = String(r.rollNo || '').trim();
            const cleanRoll = studentRoll.replace(/\D/g, '');
            const studentName = String(r.studentName || '').trim();

            const foundStudent = students.find(s =>
              (studentRoll && (String(s.rollNo) === studentRoll || String(s.grNo) === studentRoll)) ||
              (cleanRoll && ((String(s.rollNo).replace(/\D/g, '') === cleanRoll) || (String(s.grNo || '').replace(/\D/g, '') === cleanRoll))) ||
              (studentName && s.name.toLowerCase().trim() === studentName.toLowerCase())
            ) || null;

            const studentAnswersMap: Record<number, string> = {};
            for (let q = 1; q <= totalQuestions; q++) {
              const rawAns = r.answers ? (r.answers[q] ?? r.answers[String(q)]) : '';
              studentAnswersMap[q] = normalizeOptionLabel(rawAns, optionsCount) || 'SKIPPED';
            }

            const evaluated = evaluateAnswersAgainstKey(
              studentAnswersMap,
              totalQuestions,
              subjectSections,
              effectiveAnswerKey,
              optionsCount,
              negativeMarks
            );

            setDetectedRollNo(studentRoll || (foundStudent ? String(foundStudent.rollNo) : ''));
            setMatchedStudent(foundStudent);
            setDetectedAnswers(studentAnswersMap);
            setQuestionResults(evaluated.questionResults);
            setLastEngineUsed('AI Vision + Exact Key Match');
            setScanDiagnostics({
              scanQuality: evaluated.uncertain > 3 || evaluated.missingKeyQuestions.length > 0 ? 'Medium' : 'High',
              alignmentMethod: 'ai-vision-assisted',
              alignmentScore: 0.9,
              fiducialsFound: 4,
              scanWarnings: evaluated.missingKeyQuestions.length > 0
                ? [`Missing saved answer key for ${evaluated.missingKeyQuestions.length} question(s).`]
                : [],
              uncertainQuestions: evaluated.uncertainQuestions,
              missingKeyQuestions: evaluated.missingKeyQuestions,
              unreadableQuestions: []
            });

            setEvaluationResult({
              totalQuestions,
              attempted: evaluated.attempted,
              correct: evaluated.correct,
              wrong: evaluated.wrong,
              skipped: evaluated.skipped,
              doubleMarked: evaluated.doubleMarked,
              uncertain: evaluated.uncertain,
              totalMarks: evaluated.totalMarks,
              obtainedMarks: evaluated.obtainedMarks,
              percentage: evaluated.percentage,
              grade: evaluated.grade,
              subjectScores: evaluated.subjectScores,
              questionResults: evaluated.questionResults
            });

            setIsProcessing(false);
            setScanStatusMsg(
              `✓ Scan Complete! ${foundStudent ? `${foundStudent.name} (Roll #${studentRoll || foundStudent.rollNo})` : 'Verify candidate roll below'} — Score: ${evaluated.obtainedMarks}/${evaluated.totalMarks} (${evaluated.percentage.toFixed(1)}%)`
            );
            return;
          }
        }
      } catch (aiErr) {
        console.warn('AI Vision Scan failed, auto-falling back to deterministic CV engine...', aiErr);
      }
    }

    // DETERMINISTIC COMPUTER VISION ENGINE (4-Fiducial Homography + Adaptive Lighting + Exact Template)
    setScanStatusMsg(`🎯 Running Precision CV Alignment & Optical Bubble Analysis (${totalQuestions} Qs · ${printableColumns.length} Cols)...`);

    try {
      const offlineResult: OfflineOMREvaluationResult = await processOfflineOMRSheet(
        imageSrc,
        totalQuestions,
        subjectSections,
        effectiveAnswerKey,
        students,
        {
          sensitivity: scanSensitivity,
          optionsCount: optionsCount,
          negativeMarks: negativeMarks,
          templateGeometry: templateToUse,
          bubbleSizePx: bubbleSize,
          fontSizePt: fontSize,
          showInstructions,
          examId: activeExamId
        }
      );

      if (!offlineResult.isValidSheet) {
        setIsProcessing(false);
        setEvaluationResult(null);
        setScanDiagnostics(null);
        setMatchedStudent(null);
        setDetectedRollNo('');
        setScanStatusMsg(`❌ Sheet Alignment / Quality Check Failed: ${offlineResult.errorReason || 'Please ensure the full printed OMR sheet and all 4 corner marks are visible.'}`);
        return;
      }

      setDetectedRollNo(offlineResult.rollNo);
      setMatchedStudent(offlineResult.matchedStudent);
      setDetectedAnswers(offlineResult.answers);
      setQuestionResults(offlineResult.questionResults);
      setLastEngineUsed(`Precision CV (${offlineResult.alignmentMethod})`);
      setScanDiagnostics({
        scanQuality: offlineResult.scanQuality,
        alignmentMethod: offlineResult.alignmentMethod,
        alignmentScore: offlineResult.alignmentScore,
        fiducialsFound: offlineResult.fiducialsFound,
        scanWarnings: offlineResult.scanWarnings,
        uncertainQuestions: offlineResult.uncertainQuestions,
        missingKeyQuestions: offlineResult.missingKeyQuestions,
        unreadableQuestions: offlineResult.unreadableQuestions,
        rectifiedImageSrc: offlineResult.rectifiedImageSrc,
        overlayBubbles: offlineResult.overlayBubbles,
        overlayRollBubbles: offlineResult.overlayRollBubbles
      });

      setEvaluationResult({
        totalQuestions: offlineResult.totalQuestions,
        attempted: offlineResult.attempted,
        correct: offlineResult.correct,
        wrong: offlineResult.wrong,
        skipped: offlineResult.skipped,
        doubleMarked: offlineResult.doubleMarked,
        uncertain: offlineResult.uncertain,
        totalMarks: offlineResult.totalMarks,
        obtainedMarks: offlineResult.obtainedMarks,
        percentage: offlineResult.percentage,
        grade: offlineResult.grade,
        subjectScores: offlineResult.subjectScores,
        questionResults: offlineResult.questionResults
      });

      setIsProcessing(false);
      const rollLabel = offlineResult.rollNo ? `Roll #${offlineResult.rollNo}` : 'Unmatched Roll';
      const studentLabel = offlineResult.matchedStudent?.name || 'Select/Verify Student';
      setScanStatusMsg(
        `${offlineResult.uncertain > 0 ? '⚠️' : '✓'} Precision CV Scan Complete (${offlineResult.scanQuality} Quality, ${offlineResult.fiducialsFound}/4 Fiducials)! ${rollLabel} (${studentLabel}) — Score: ${offlineResult.obtainedMarks}/${offlineResult.totalMarks} (${offlineResult.percentage.toFixed(1)}%)${
          offlineResult.uncertain > 0 ? ` • ${offlineResult.uncertain} Uncertain to Review` : ''
        }`
      );

      // Only auto-log/sync immediately if roll matched AND there are zero uncertain/missing-key issues;
      // otherwise let the teacher verify/resolve uncertain bubbles first before clicking Save!
      if (offlineResult.matchedStudent && offlineResult.uncertain === 0 && offlineResult.missingKeyQuestions.length === 0) {
        const newLogEntry = {
          id: `eval-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          timestamp: new Date().toISOString(),
          studentId: offlineResult.matchedStudent.id,
          studentName: offlineResult.matchedStudent.name,
          fatherName: offlineResult.matchedStudent.fatherName,
          surname: offlineResult.matchedStudent.casteSurname || '',
          currentClass: offlineResult.matchedStudent.currentClass,
          rollNo: offlineResult.rollNo || String(offlineResult.matchedStudent.rollNo),
          totalQuestions: offlineResult.totalQuestions,
          correct: offlineResult.correct,
          wrong: offlineResult.wrong,
          skipped: offlineResult.skipped,
          doubleMarked: offlineResult.doubleMarked,
          obtainedMarks: offlineResult.obtainedMarks,
          totalMarks: offlineResult.totalMarks,
          percentage: offlineResult.percentage,
          grade: offlineResult.grade,
          answers: offlineResult.answers,
          subjectScores: offlineResult.subjectScores,
          scannedImage: offlineResult.rectifiedImageSrc || imageSrc
        };

        setEvaluationLogs(prev => {
          const next = [newLogEntry, ...prev.filter(l => l.rollNo !== newLogEntry.rollNo || l.studentName !== newLogEntry.studentName)];
          localStorage.setItem('omr_evaluation_logs', JSON.stringify(next));
          return next;
        });

        syncScannedResultToMCQMarksheet(offlineResult.matchedStudent, offlineResult.subjectScores);
        setToastMessage(`✓ Scanned & Evaluated: ${offlineResult.matchedStudent.name} (Roll #${newLogEntry.rollNo})`);
        setTimeout(() => setToastMessage(''), 3500);
      } else {
        setToastMessage(
          offlineResult.uncertain > 0
            ? `⚠️ ${offlineResult.uncertain} uncertain bubble(s) flagged — please verify before saving.`
            : 'ℹ️ Verify student roll number below and click Save to record marks.'
        );
        setTimeout(() => setToastMessage(''), 4000);
      }
    } catch (err: any) {
      console.error('OMR Scan Error:', err);
      setIsProcessing(false);
      setScanStatusMsg(`⚠️ Scanning error: ${err.message || 'Please ensure image clarity and retry.'}`);
    }
  };

  // Test with sample demo scan
  const handleRunDemoScan = () => {
    setIsProcessing(true);
    setScanStatusMsg(`Running precision demo evaluation for ${totalQuestions} questions across ${subjectSections.length} subjects...`);
    setTimeout(() => {
      const std = classStudents.find(s => s.id === selectedStudentForPreview) || classStudents[0] || students[0];
      setMatchedStudent(std || null);
      setDetectedRollNo(std ? String(std.rollNo || '40601') : '');

      const studentAnswersMap: Record<number, string> = {};
      const opts = ['A', 'B', 'C', 'D', 'E'].slice(0, optionsCount);

      for (let q = 1; q <= totalQuestions; q++) {
        const savedKey = normalizeOptionLabel(answerKey[q] ?? (answerKey as any)[String(q)], optionsCount);
        const simTarget = savedKey || opts[(q - 1) % opts.length];
        const rand = Math.random();

        if (rand < 0.78) {
          studentAnswersMap[q] = simTarget;
        } else if (rand < 0.88) {
          const wrongOpts = opts.filter(o => o !== simTarget);
          studentAnswersMap[q] = wrongOpts.length > 0 ? wrongOpts[Math.floor(Math.random() * wrongOpts.length)] : 'B';
        } else if (rand < 0.95) {
          studentAnswersMap[q] = 'SKIPPED';
        } else {
          studentAnswersMap[q] = 'DOUBLE';
        }
      }

      const evaluated = evaluateAnswersAgainstKey(
        studentAnswersMap,
        totalQuestions,
        subjectSections,
        answerKey,
        optionsCount,
        negativeMarks
      );

      setDetectedAnswers(studentAnswersMap);
      setQuestionResults(evaluated.questionResults);
      setLastEngineUsed('Precision Demo Evaluation');
      setScanDiagnostics({
        scanQuality: evaluated.missingKeyQuestions.length > 0 ? 'Medium' : 'High',
        alignmentMethod: 'demo-exact-key',
        alignmentScore: 1,
        fiducialsFound: 4,
        scanWarnings: evaluated.missingKeyQuestions.length > 0
          ? [`Missing saved answer key for ${evaluated.missingKeyQuestions.length} question(s).`]
          : [],
        uncertainQuestions: evaluated.uncertainQuestions,
        missingKeyQuestions: evaluated.missingKeyQuestions,
        unreadableQuestions: []
      });

      setEvaluationResult({
        totalQuestions,
        attempted: evaluated.attempted,
        correct: evaluated.correct,
        wrong: evaluated.wrong,
        skipped: evaluated.skipped,
        doubleMarked: evaluated.doubleMarked,
        uncertain: evaluated.uncertain,
        totalMarks: evaluated.totalMarks,
        obtainedMarks: evaluated.obtainedMarks,
        percentage: evaluated.percentage,
        grade: evaluated.grade,
        subjectScores: evaluated.subjectScores,
        questionResults: evaluated.questionResults
      });

      setIsProcessing(false);
      setScanStatusMsg(
        `✓ Demo Complete! Scanned Roll #${std?.rollNo || 'N/A'} (${std?.name || 'Candidate'}) — Score: ${evaluated.obtainedMarks}/${evaluated.totalMarks} (${evaluated.percentage.toFixed(1)}%)${
          evaluated.doubleMarked > 0 ? ` [${evaluated.doubleMarked} Double-Marked]` : ''
        }`
      );

      if (std && evaluated.missingKeyQuestions.length === 0) {
        const newLog = {
          id: `eval-${Date.now()}`,
          timestamp: new Date().toISOString(),
          studentId: std.id,
          studentName: std.name,
          fatherName: std.fatherName,
          surname: std.casteSurname || '',
          currentClass: std.currentClass,
          rollNo: String(std.rollNo),
          totalQuestions,
          correct: evaluated.correct,
          wrong: evaluated.wrong,
          skipped: evaluated.skipped,
          doubleMarked: evaluated.doubleMarked,
          obtainedMarks: evaluated.obtainedMarks,
          totalMarks: evaluated.totalMarks,
          percentage: evaluated.percentage,
          grade: evaluated.grade,
          answers: studentAnswersMap,
          subjectScores: evaluated.subjectScores
        };

        setEvaluationLogs(prev => {
          const updated = [newLog, ...prev.filter(l => l.rollNo !== String(std.rollNo))];
          localStorage.setItem('omr_evaluation_logs', JSON.stringify(updated));
          return updated;
        });

        syncScannedResultToMCQMarksheet(std, evaluated.subjectScores);
        if (onUpsertStudentTestRecords && evaluated.totalMarks > 0) {
          onUpsertStudentTestRecords([
            {
              id: `strec-omr-${Date.now()}-${std.id}`,
              studentId: std.id,
              testType: 'OMR Test',
              testTitle: examTitle || 'OMR Test',
              subjectName: evaluated.subjectScores.map(s => s.code).join(', ') || 'OMR Subjects',
              testDate: examDate || new Date().toISOString().split('T')[0],
              academicYear: settings.currentAcademicYear,
              studentClass: std.currentClass,
              totalMarks: evaluated.totalMarks,
              obtainedMarks: evaluated.obtainedMarks,
              percentage: Number(evaluated.percentage.toFixed(2)),
              grade: evaluated.grade || computeLetterGrade(evaluated.percentage),
              isPassed: evaluated.percentage >= 33,
              source: 'omr_scanner',
              sourceId: `omr-${examDate}-${examTitle}-${std.id}`.toLowerCase().replace(/\s+/g, '_'),
              createdAt: new Date().toISOString()
            }
          ]);
        }
        setToastMessage(`✓ Evaluated & Synced: ${std.name} (Roll #${std.rollNo})!`);
        setTimeout(() => setToastMessage(''), 3500);
      }
    }, 350);
  };

  // Save Scanned Result to MCQ Test Marksheet State with FULL SUBJECT-WISE SCORES
  const handleSaveToMCQMarksheet = () => {
    if (!evaluationResult || !matchedStudent) {
      alert('Please scan or evaluate an OMR sheet first before saving.');
      return;
    }

    try {
      const existingRaw = localStorage.getItem('mcq_test_marksheet_state');
      let mcqState = existingRaw ? JSON.parse(existingRaw) : {
        testTitle: examTitle,
        testDate: examDate,
        availableSubjects: [],
        selectedSubjectIds: [],
        scores: {}
      };

      if (!mcqState.scores) mcqState.scores = {};
      if (!mcqState.scores[matchedStudent.id]) mcqState.scores[matchedStudent.id] = {};

      const currentAvailable = mcqState.availableSubjects || [];
      const currentSelectedIds = new Set(mcqState.selectedSubjectIds || []);

      // Map each OMR subject score directly into MCQ Marksheet subject scores
      evaluationResult.subjectScores.forEach(subScore => {
        const subId = subScore.mcqSubjectId || `sub-${subScore.code.toLowerCase()}`;

        // Ensure subject exists in MCQ Marksheet
        if (!currentAvailable.some((a: any) => a.id === subId)) {
          currentAvailable.push({
            id: subId,
            name: subScore.name,
            code: subScore.code,
            maxMarks: subScore.totalMarks
          });
        }

        currentSelectedIds.add(subId);
        mcqState.scores[matchedStudent.id][subId] = subScore.obtainedMarks;
      });

      mcqState.availableSubjects = currentAvailable;
      mcqState.selectedSubjectIds = Array.from(currentSelectedIds);
      localStorage.setItem('mcq_test_marksheet_state', JSON.stringify(mcqState));

      // Also create a high-fidelity Archive Slip with complete subject breakdown
      if (onAutoArchive) {
        const subjectRowsHtml = evaluationResult.subjectScores.map(sub => `
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 6px 8px; font-weight: bold;">${sub.name} (${sub.code})</td>
            <td style="padding: 6px 8px; text-align: center;">Q${sub.startQ} - Q${sub.endQ}</td>
            <td style="padding: 6px 8px; text-align: center; color: #059669; font-weight: bold;">${sub.correct}</td>
            <td style="padding: 6px 8px; text-align: center; color: #dc2626;">${sub.wrong}</td>
            <td style="padding: 6px 8px; text-align: center; color: #64748b;">${sub.skipped}</td>
            <td style="padding: 6px 8px; text-align: right; font-weight: bold;">${sub.obtainedMarks} / ${sub.totalMarks}</td>
            <td style="padding: 6px 8px; text-align: right; font-weight: bold; color: #1e1b4b;">${sub.percentage.toFixed(1)}%</td>
          </tr>
        `).join('');

        const archiveEntry = createArchiveEntry({
          title: `OMR Subject Result Slip - ${matchedStudent.name} (Roll: ${matchedStudent.rollNo})`,
          category: 'Result',
          fileName: `OMR_Result_${matchedStudent.rollNo}_${Date.now()}.html`,
          studentId: matchedStudent.id,
          studentName: matchedStudent.name,
          grNo: matchedStudent.grNo,
          metadata: {
            rollNo: matchedStudent.rollNo,
            totalQuestions: evaluationResult.totalQuestions,
            correct: evaluationResult.correct,
            wrong: evaluationResult.wrong,
            skipped: evaluationResult.skipped,
            obtainedMarks: evaluationResult.obtainedMarks,
            percentage: evaluationResult.percentage,
            grade: evaluationResult.grade,
            examTitle,
            examDate,
            subjectCount: evaluationResult.subjectScores.length
          },
          htmlContent: `
            <div style="font-family: sans-serif; padding: 20px; max-width: 650px; margin: 0 auto; border: 2px solid #0f172a; border-radius: 8px; background: #ffffff;">
              <h2 style="text-align: center; margin: 0; color: #1e1b4b; text-transform: uppercase;">${settings.schoolName}</h2>
              <p style="text-align: center; margin: 4px 0; color: #475569; font-size: 12px; font-weight: bold;">
                OMR DIAGNOSTIC EVALUATION SLIP • ${examTitle}
              </p>
              <hr style="margin: 12px 0; border: 1px solid #cbd5e1;" />
              
              <table style="width: 100%; font-size: 13px; line-height: 1.8; margin-bottom: 12px;">
                <tr><td><strong>Candidate Name:</strong></td><td>${matchedStudent.name}</td><td><strong>5-Digit Roll No:</strong></td><td><span style="font-family: monospace; font-weight: bold; background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${matchedStudent.rollNo}</span></td></tr>
                <tr><td><strong>Father's Name:</strong></td><td>${matchedStudent.fatherName}</td><td><strong>Class & Section:</strong></td><td>${matchedStudent.currentClass} (${matchedStudent.section || 'A'})</td></tr>
                <tr><td><strong>Caste / Surname:</strong></td><td>${matchedStudent.casteSurname || '—'}</td><td><strong>Date of Assessment:</strong></td><td>${examDate}</td></tr>
              </table>

              <h4 style="margin: 12px 0 6px 0; font-size: 13px; color: #0f172a; text-transform: uppercase; border-bottom: 2px solid #0f172a; padding-bottom: 4px;">
                Subject-Wise Performance Breakdown
              </h4>
              <table style="width: 100%; font-size: 12px; border-collapse: collapse; text-align: left;">
                <thead>
                  <tr style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1;">
                    <th style="padding: 6px 8px;">Subject</th>
                    <th style="padding: 6px 8px; text-align: center;">Range</th>
                    <th style="padding: 6px 8px; text-align: center;">Correct</th>
                    <th style="padding: 6px 8px; text-align: center;">Wrong</th>
                    <th style="padding: 6px 8px; text-align: center;">Skip</th>
                    <th style="padding: 6px 8px; text-align: right;">Marks</th>
                    <th style="padding: 6px 8px; text-align: right;">Percentage</th>
                  </tr>
                </thead>
                <tbody>
                  ${subjectRowsHtml}
                </tbody>
              </table>

              <div style="margin-top: 15px; padding: 12px; background: #f8fafc; border-radius: 6px; border: 1.5px solid #0f172a; display: flex; justify-content: space-between; align-items: center; font-size: 14px; font-weight: bold;">
                <div>Total Score: <span style="color: #4338ca;">${evaluationResult.obtainedMarks} / ${evaluationResult.totalMarks}</span></div>
                <div>Percentage: <span style="color: #059669;">${evaluationResult.percentage.toFixed(1)}%</span></div>
                <div>Grade: <span style="background: #0f172a; color: #ffffff; padding: 2px 8px; border-radius: 4px;">${evaluationResult.grade}</span></div>
              </div>
            </div>
          `
        });
        onAutoArchive(archiveEntry);
      }

      if (onUpsertStudentTestRecords && evaluationResult.totalMarks > 0 && !matchedStudent.id.startsWith('guest-')) {
        onUpsertStudentTestRecords([
          {
            id: `strec-omr-${Date.now()}-${matchedStudent.id}`,
            studentId: matchedStudent.id,
            testType: 'OMR Test',
            testTitle: examTitle || 'OMR Assessment',
            subjectName: evaluationResult.subjectScores.map(s => s.code).join(', ') || 'OMR Subjects',
            testDate: examDate || new Date().toISOString().split('T')[0],
            academicYear: settings.currentAcademicYear,
            studentClass: matchedStudent.currentClass,
            totalMarks: evaluationResult.totalMarks,
            obtainedMarks: evaluationResult.obtainedMarks,
            percentage: Number(evaluationResult.percentage.toFixed(2)),
            grade: evaluationResult.grade || computeLetterGrade(evaluationResult.percentage),
            isPassed: evaluationResult.percentage >= 33,
            source: 'omr_scanner',
            sourceId: `omr-${examDate}-${examTitle}-${matchedStudent.id}`.toLowerCase().replace(/\s+/g, '_'),
            createdAt: new Date().toISOString()
          }
        ]);
      }

      const subSummary = evaluationResult.subjectScores.map(s => `${s.code}: ${s.obtainedMarks}/${s.totalMarks}`).join(', ');
      setToastMessage(`✓ Successfully saved all subjects (${subSummary}) to MCQ Marksheet and Digital Archive Vault!`);
      setTimeout(() => setToastMessage(''), 4500);
    } catch (e) {
      console.error(e);
      alert('Could not save to MCQ Marksheet: ' + String(e));
    }
  };

  // Shared OMR sheet DOM renderer (used for BOTH printable sheets AND exact offscreen template measurement)
  const renderOMRSheetDocument = (
    studentItem: Student | null,
    optsConfig?: {
      sheetRef?: React.RefObject<HTMLDivElement | null>;
      forceVisible?: boolean;
      key?: string;
    }
  ) => {
    const isScreenVisible =
      optsConfig?.forceVisible ||
      sheetMode === 'blank' ||
      studentItem === null ||
      printTarget === 'single' ||
      studentItem.id === selectedStudentForPreview;
    const studentRollStr = studentItem ? String(studentItem.rollNo || '40601').padStart(5, '0') : '     ';
    const colCount = Math.max(1, printableColumns.length);
    const bubbleOpts = optionsCount === 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];

    return (
      <div
        key={optsConfig?.key || (studentItem ? studentItem.id : 'blank-sheet')}
        ref={optsConfig?.sheetRef as any}
        className={`omr-sheet-page bg-white text-slate-900 mx-auto rounded-xl shadow-md border-2 border-slate-900 p-3 md:p-3.5 relative max-w-[210mm] min-h-[288mm] max-h-[288mm] flex flex-col justify-between ${
          !isScreenVisible ? 'hidden print:flex' : 'flex'
        }`}
        style={{
          fontSize: `${fontSize}pt`,
          fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
          boxSizing: 'border-box'
        }}
      >
        {/* Four Corner Optical Fiducials */}
        {showFiducials && (
          <>
            <div data-fiducial="tl" className="fiducial-mark absolute top-2 left-2 w-3.5 h-3.5 bg-black"></div>
            <div data-fiducial="tr" className="fiducial-mark absolute top-2 right-2 w-3.5 h-3.5 bg-black"></div>
            <div data-fiducial="bl" className="fiducial-mark absolute bottom-2 left-2 w-3.5 h-3.5 bg-black"></div>
            <div data-fiducial="br" className="fiducial-mark absolute bottom-2 right-2 w-3.5 h-3.5 bg-black"></div>
          </>
        )}

        {/* Header Section */}
        <div className="space-y-1.5 border-b-2 border-slate-900 pb-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2.5">
            <div className="shrink-0">
              <SchoolLogo
                size={44}
                schoolNameText={settings.schoolName}
                semisCodeText={`SEMIS: ${settings.semisCode}`}
                className="border border-amber-400"
              />
            </div>

            <div className="flex-1 text-center px-1">
              <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-800 leading-tight">
                Government of Sindh • School Education & Literacy Department
              </p>
              <h2 className="font-black uppercase tracking-tight text-slate-950 font-serif text-xs sm:text-sm leading-tight">
                {settings.schoolName}
              </h2>
              {settings.sindhiUrduName && (
                <p className="text-[10px] font-bold text-slate-900 font-sans leading-tight" dir="rtl">
                  {settings.sindhiUrduName}
                </p>
              )}
              <p className="text-[8px] text-slate-700 font-mono font-bold">
                SEMIS: <strong>{settings.semisCode}</strong> • Taluka: <strong>{settings.taluka}</strong> • District: <strong>{settings.district}</strong>
              </p>
            </div>

            <div className="shrink-0 text-right text-[8.5px] font-mono font-bold border-l border-slate-300 pl-2">
              <div className="bg-slate-900 text-white px-2 py-0.5 rounded text-[8px] uppercase font-black">
                OMR ANSWER SHEET
              </div>
              <div className="mt-0.5 text-slate-700 font-bold">Date: {examDate}</div>
              <div className="text-purple-900 font-black">Total Qs: {totalQuestions}</div>
            </div>
          </div>

          {/* Assessment & Subject Ribbon */}
          <div className="bg-slate-100 border border-slate-900 py-0.5 px-2 rounded flex flex-wrap justify-between items-center text-[9px] font-black">
            <span>EXAM: <strong>{examTitle.toUpperCase()}</strong></span>
            <span className="flex items-center gap-1.5">
              <span>SUBJECTS:</span>
              {sectionRanges.map(sec => (
                <span key={sec.id} className="bg-white border border-slate-400 px-1.5 py-0.2 rounded text-[8px] font-bold">
                  {sec.code} ({sec.questionCount}Q)
                </span>
              ))}
            </span>
            <span>TOTAL MARKS: <strong>{totalQuestions}</strong></span>
          </div>
        </div>

        {/* Student Details & 5-Digit Roll Number Bubble Section */}
        <div className="grid grid-cols-12 gap-2.5 border-1.5 border-slate-900 p-2 rounded-lg bg-slate-50/50 my-1 shrink-0">
          {/* Left: Student Metadata */}
          <div className="col-span-7 space-y-1 text-[9.5px]">
            <div className="flex items-center gap-1.5">
              <span className="w-24 font-black text-slate-950 shrink-0">Student Name:</span>
              <div className="flex-1 border-b-1.5 border-slate-900 font-black text-slate-950 px-1 text-[11px] truncate">
                {studentItem ? studentItem.name : ''}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-24 font-black text-slate-950 shrink-0">Father's Name:</span>
              <div className="flex-1 border-b-1.5 border-slate-900 font-bold text-slate-900 px-1 text-[10px] truncate">
                {studentItem ? studentItem.fatherName : ''}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-24 font-black text-slate-950 shrink-0">Caste / Surname:</span>
              <div className="flex-1 border-b-1.5 border-slate-900 font-bold text-slate-900 px-1 text-[10px] truncate">
                {studentItem ? (studentItem.casteSurname || '—') : ''}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <div className="flex items-center gap-1">
                <span className="font-black text-slate-950">Class:</span>
                <span className="border-b-1.5 border-slate-900 flex-1 font-black text-[10px]">
                  {studentItem ? studentItem.currentClass : ''}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <span className="font-black text-slate-950">Section:</span>
                <span className="border-b-1.5 border-slate-900 flex-1 font-black text-[10px]">
                  {studentItem ? (studentItem.section || 'A') : 'A'}
                </span>
              </div>
            </div>

            {showInstructions && (
              <div className="bg-amber-50 border border-amber-300 p-1 rounded text-[8px] text-amber-950 leading-tight font-medium">
                <strong>INSTRUCTIONS:</strong> Use black/blue ballpoint. Fill bubble completely (●). Do not tick (✓) or cross (✗). Multiple marks = invalid.
              </div>
            )}
          </div>

          {/* Right: 5-Digit Roll Number Bubble Grid */}
          <div className="col-span-5 border-l-1.5 border-slate-900 pl-2.5 flex flex-col items-center justify-center">
            <div className="text-center font-black text-[9px] uppercase tracking-wide text-slate-950 mb-1">
              5-Digit Roll Number (رول نمبر)
            </div>

            {/* 5 Digit Top Boxes */}
            <div className="flex gap-1.5 mb-1">
              {[0, 1, 2, 3, 4].map(colIdx => {
                const char = studentRollStr[colIdx] || '';
                return (
                  <div
                    key={colIdx}
                    className="w-5.5 h-5.5 border-2 border-slate-900 bg-white font-mono font-black text-xs flex items-center justify-center text-slate-950 shadow-2xs"
                  >
                    {char.trim()}
                  </div>
                );
              })}
            </div>

            {/* 5 Columns of 10 Bubbles (0 to 9) */}
            <div className="flex gap-1.5 bg-white p-1 rounded border border-slate-400">
              {[0, 1, 2, 3, 4].map(colIdx => (
                <div key={colIdx} className="flex flex-col gap-[1px] items-center">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(digit => (
                    <div
                      key={digit}
                      data-roll-col={colIdx}
                      data-roll-digit={digit}
                      className="w-3.5 h-3.5 rounded-full border border-slate-900 font-mono text-[7.5px] font-black flex items-center justify-center text-slate-950 bg-white"
                    >
                      {digit}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* MULTI-SUBJECT QUESTION ANSWER BUBBLE COLUMNS (EXPANDING TO FULL HEIGHT) */}
        <div
          className="omr-subjects-grid my-1 flex-1"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
            gap: '4.5px'
          }}
        >
          {printableColumns.map((col, colIdx) => (
            <div
              key={col.colKey}
              data-omr-col={colIdx}
              data-omr-start-q={col.questions[0]}
              data-omr-end-q={col.questions[col.questions.length - 1]}
              data-omr-row-count={col.questions.length}
              className="border-1.5 border-slate-900 rounded overflow-hidden bg-white shadow-2xs flex flex-col justify-between h-full"
            >
              {/* Subject Header Banner */}
              <div className="bg-slate-950 text-white font-black text-[9px] py-1 px-1.5 text-center uppercase tracking-wide flex items-center justify-between shrink-0">
                <span className="font-mono bg-white text-slate-950 px-1 rounded text-[7.5px] font-black">
                  {String.fromCharCode(65 + (colIdx % 26))}
                </span>
                <span className="truncate px-0.5 font-black text-white text-[9px]">
                  {col.secName} {col.sindhiName ? `(${col.sindhiName})` : ''} {col.subColLabel || ''}
                </span>
                <span className="font-mono text-[8px] text-amber-300 font-bold">
                  Q{col.questions[0]}-{col.questions[col.questions.length - 1]}
                </span>
              </div>

              <div className="p-1 flex flex-col justify-between flex-1 divide-y divide-slate-100 bg-white">
                {col.questions.map((qNum) => (
                  <div
                    key={qNum}
                    className="flex items-center justify-between py-[1.5px] px-1 hover:bg-slate-50 transition-colors"
                  >
                    <span className="font-mono font-black text-slate-950 w-6 text-left text-[10px]">
                      {String(qNum).padStart(2, '0')}.
                    </span>

                    <div className="flex items-center gap-1.5">
                      {bubbleOpts.map(opt => (
                        <div
                          key={opt}
                          data-omr-q={qNum}
                          data-omr-opt={opt}
                          style={{
                            width: `${bubbleSize}px`,
                            height: `${bubbleSize}px`,
                            minWidth: `${bubbleSize}px`,
                            minHeight: `${bubbleSize}px`
                          }}
                          className="rounded-full border-[1.5px] border-slate-900 font-black flex items-center justify-center text-slate-950 bg-white shadow-2xs"
                        >
                          <span
                            style={{ fontSize: `${Math.max(9, Math.round(bubbleSize * 0.53))}px` }}
                            className="font-black leading-none"
                          >
                            {opt}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-slate-100 border-t border-slate-300 py-0.5 px-1 text-[8px] font-mono text-center text-slate-900 font-black shrink-0">
                {col.secCode} • {col.questions.length} Qs ({col.secTotalMarks} Marks)
              </div>
            </div>
          ))}
        </div>

        {/* Official Footer Verification Signatures */}
        <div className="border-t-1.5 border-slate-900 pt-1.5 grid grid-cols-3 gap-3 text-[8.5px] mt-1 shrink-0">
          <div className="text-center">
            <p className="font-bold text-slate-900">Candidate Signature</p>
            <div className="border-b border-slate-500 mt-3"></div>
          </div>
          <div className="text-center">
            <p className="font-bold text-slate-900">Invigilator Signature</p>
            <div className="border-b border-slate-500 mt-3"></div>
          </div>
          <div className="text-center">
            <p className="font-bold text-slate-900">Headmaster Signature & Stamp</p>
            <div className="border-b border-slate-500 mt-3"></div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Offscreen Canonical OMR Template Sheet (always mounted so exact geometry is measured in real time) */}
      <div
        className="fixed -left-[9999px] top-0 w-[210mm] h-[288mm] opacity-0 pointer-events-none select-none no-print"
        aria-hidden="true"
      >
        {renderOMRSheetDocument(null, {
          sheetRef: canonicalSheetRef,
          forceVisible: true,
          key: 'canonical-template-measure'
        })}
      </div>

      {/* High-Precision Print Stylesheet for A4 Portrait OMR Sheet */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page {
            size: A4 portrait !important;
            margin: 3.5mm 3.5mm 3.5mm 3.5mm !important;
          }
          html, body {
            width: 100% !important;
            height: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print,
          nav, aside, header, .sidebar, button, input[type="file"], select {
            display: none !important;
          }
          .omr-sheet-page {
            width: 100% !important;
            max-width: 100% !important;
            height: 288mm !important;
            max-height: 288mm !important;
            min-height: 288mm !important;
            page-break-before: auto !important;
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            box-sizing: border-box !important;
            padding: 3.5mm 4mm !important;
            border: 1.5px solid #000000 !important;
            background: #ffffff !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            overflow: hidden !important;
          }
          .omr-sheet-page:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
          .fiducial-mark {
            display: block !important;
            background-color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
          }
          .omr-subjects-grid {
            display: grid !important;
            flex: 1 1 auto !important;
            min-height: 0 !important;
            gap: 4.5px !important;
          }
        }
      `}} />

      {/* Top Header Card & Exam Package Manager */}
      <div className="no-print bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-700 text-white shadow-xs">
              <ScanLine size={24} />
            </div>
            <div>
              <h1 className="text-lg md:text-xl font-black text-slate-900 flex items-center gap-2">
                Optical Mark Recognition (OMR) & Multi-Subject Bubble Sheet
                <span className="text-xs font-mono font-bold bg-purple-50 text-purple-700 px-2.5 py-0.5 rounded-full border border-purple-200">
                  {subjectSections.length} Subjects • {totalQuestions} Qs
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Multi-subject bubble sheets with 100% precision AI Vision scanning, candidate detection, linked answer keys, and automatic sync with MCQ Marksheet.
              </p>
            </div>
          </div>

          {/* Tab Navigation Pill */}
          <div className="flex flex-wrap bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold shrink-0 gap-1">
            <button
              onClick={() => setActiveTab('hub')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'hub'
                  ? 'bg-purple-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 bg-white/60'
              }`}
            >
              <LayoutGrid size={14} />
              <span>Exam Hub</span>
            </button>
            <button
              onClick={() => setActiveTab('scan')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'scan'
                  ? 'bg-purple-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 bg-white/60'
              }`}
            >
              <Camera size={14} />
              <span>Scan Sheet</span>
            </button>
            <button
              onClick={() => setActiveTab('reports')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'reports'
                  ? 'bg-purple-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 bg-white/60'
              }`}
            >
              <BarChart3 size={14} />
              <span>View Reports ({evaluationLogs.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('answer_key')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'answer_key'
                  ? 'bg-purple-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 bg-white/60'
              }`}
            >
              <Sparkles size={14} />
              <span>Answer Key</span>
            </button>
            <button
              onClick={() => setActiveTab('generate')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'generate'
                  ? 'bg-purple-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 bg-white/60'
              }`}
            >
              <Printer size={14} />
              <span>Bubble Sheet Print</span>
            </button>
          </div>
        </div>

        {/* UNIFIED SAVED EXAM & MASTER ANSWER KEY MANAGER BAR */}
        <div className="bg-gradient-to-r from-purple-50 via-indigo-50 to-slate-50 border border-indigo-100 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 font-bold text-indigo-900">
              <BookOpen size={15} className="text-indigo-600" />
              <span>Active Exam & Answer Key Package:</span>
            </div>

            <select
              value={activeExamId}
              onChange={(e) => handleSelectExam(e.target.value)}
              className="bg-white border border-indigo-300 text-slate-900 font-bold px-3 py-1.5 rounded-lg shadow-2xs focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {savedExams.map(ex => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} ({ex.targetClass || 'All Classes'} • {ex.totalQuestions} Qs)
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSaveCurrentExam}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-2xs cursor-pointer transition-all"
              title="Save current exam configuration and answer key together"
            >
              <Check size={14} />
              <span>Save Exam & Answer Key</span>
            </button>

            <button
              onClick={handleCreateNewExam}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-lg font-bold shadow-2xs cursor-pointer transition-all"
              title="Create new exam preset"
            >
              <Plus size={14} />
              <span>New Exam</span>
            </button>

            {savedExams.length > 1 && (
              <button
                onClick={() => handleDeleteExam(activeExamId)}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg font-bold cursor-pointer transition-all"
                title="Delete this saved exam"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="no-print bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: GENERATE & PRINT MULTI-SUBJECT BUBBLE SHEETS */}
      {/* ========================================================================= */}
      {activeTab === 'generate' && (
        <div className="space-y-5">
          {/* Controls Bar */}
          <div className="no-print bg-gradient-to-r from-slate-50 via-indigo-50/20 to-slate-50 border border-slate-200 p-4 rounded-2xl shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Sliders size={16} className="text-indigo-600" />
                <h3 className="font-bold text-xs text-slate-900">
                  OMR Bubble Sheet Print & Section Configuration ({subjectSections.length} Subjects • {totalQuestions} Questions)
                </h3>
              </div>

              {/* DEDICATED PRINT ACTIONS */}
              <div className="flex flex-wrap items-center gap-2">
                {sheetMode === 'individual' ? (
                  <>
                    <button
                      onClick={() => {
                        setPrintTarget('single');
                        setTimeout(() => triggerPrint(), 150);
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
                      title="Print only this single student's 1-page sheet"
                    >
                      <Printer size={14} />
                      <span>Print Selected Student (1 Page Only)</span>
                    </button>
                    <button
                      onClick={() => {
                        setPrintTarget('batch');
                        setTimeout(() => triggerPrint(), 150);
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
                      title="Print all students in this class, 1 sheet per page"
                    >
                      <Printer size={14} />
                      <span>Print All {classStudents.length} Students (Batch)</span>
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      setPrintTarget('blank');
                      setTimeout(() => triggerPrint(), 150);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
                  >
                    <Printer size={14} />
                    <span>Print Blank OMR Sheet (1 Page)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Test Metadata Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              {/* Sheet Mode */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Sheet Mode</label>
                <select
                  value={sheetMode}
                  onChange={(e) => setSheetMode(e.target.value as any)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900"
                >
                  <option value="individual">Individual Student (Auto Filled Data & Roll No)</option>
                  <option value="blank">Blank Sheet (Candidate Fills All Details)</option>
                </select>
              </div>

              {/* Class Selector */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Target Class</label>
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value as any)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900"
                >
                  <option value="ALL">All Classes ({students.length})</option>
                  {ALL_CLASSES.map(cls => (
                    <option key={cls} value={cls}>
                      {cls} ({students.filter(s => s.currentClass === cls).length})
                    </option>
                  ))}
                </select>
              </div>

              {/* Assessment Title */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Assessment / Exam Title</label>
                <input
                  type="text"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-900"
                />
              </div>

              {/* Exam Date */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Date of Exam</label>
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-900"
                />
              </div>
            </div>

            {/* Quick Layout Presets */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs pt-2 border-t border-slate-200">
              <span className="font-bold text-slate-600 mr-1 flex items-center gap-1">
                <Layers size={13} className="text-indigo-600" />
                <span>Subject Presets:</span>
              </span>
              <button
                onClick={() => handleApplyPresetLayout('4_subjects_100')}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px] cursor-pointer"
              >
                4 Subjects (100 Qs: Math 25, Eng 25, Sci 25, Sindhi 25)
              </button>
              <button
                onClick={() => handleApplyPresetLayout('4_subjects_50')}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px] cursor-pointer"
              >
                4 Subjects (50 Qs: Math 15, Eng 15, Sci 10, Sindhi 10)
              </button>
              <button
                onClick={() => handleApplyPresetLayout('5_subjects_100')}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px] cursor-pointer"
              >
                5 Subjects (100 Qs: 20 Qs each)
              </button>
              <button
                onClick={() => handleApplyPresetLayout('2_subjects_50')}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px] cursor-pointer"
              >
                2 Subjects (50 Qs: Math 25, Eng 25)
              </button>
              <button
                onClick={() => handleApplyPresetLayout('1_subject_25')}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px] cursor-pointer"
              >
                Single Subject (25 Qs)
              </button>
            </div>

            {/* SUBJECT SECTIONS BUILDER (Dynamic Add / Edit / Remove) */}
            <div className="bg-white p-3 rounded-xl border border-indigo-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen size={15} className="text-indigo-600" />
                  <span className="font-black text-slate-900 text-xs uppercase tracking-wide">
                    Active Subject Sections ({subjectSections.length})
                  </span>
                </div>

                <button
                  onClick={handleAddSubjectSection}
                  className="flex items-center gap-1 px-3 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold cursor-pointer transition-colors"
                >
                  <Plus size={14} />
                  <span>Add Subject Section</span>
                </button>
              </div>

              {/* Subject Sections Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {sectionRanges.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-indigo-50/30 transition-all space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] flex items-center justify-center font-mono">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>Section {String.fromCharCode(65 + idx)}</span>
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="bg-indigo-100 text-indigo-800 font-mono font-bold text-[10px] px-1.5 py-0.5 rounded">
                          Q{sec.startQ} - Q{sec.endQ}
                        </span>
                        {subjectSections.length > 1 && (
                          <button
                            onClick={() => handleRemoveSubjectSection(sec.id)}
                            className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 cursor-pointer"
                            title="Remove this subject section"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {/* Preset selector or custom name */}
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Subject</label>
                        <select
                          value={sec.name}
                          onChange={(e) => {
                            const found = PRESET_SUBJECTS.find(p => p.name === e.target.value);
                            if (found) {
                              const updated = subjectSections.map(s => s.id === sec.id ? {
                                ...s,
                                name: found.name,
                                sindhiName: found.sindhiName,
                                code: found.code,
                                mcqSubjectId: found.mcqSubjectId
                              } : s);
                              updateSubjectSections(updated);
                            }
                          }}
                          className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-bold text-slate-900 text-[11px]"
                        >
                          {PRESET_SUBJECTS.map(preset => (
                            <option key={preset.code} value={preset.name}>
                              {preset.name} ({preset.sindhiName})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Question Count & Code */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Questions (تعداد)</label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={sec.questionCount}
                            onChange={(e) => {
                              const val = Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 1));
                              handleUpdateSection(sec.id, 'questionCount', val);
                            }}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-black text-slate-900 text-center font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Subject Code</label>
                          <input
                            type="text"
                            value={sec.code}
                            onChange={(e) => handleUpdateSection(sec.id, 'code', e.target.value.toUpperCase())}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono font-bold text-slate-900 text-center uppercase"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Granular Appearance Controls */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200">
                <span className="font-bold text-slate-700">Bubble Size:</span>
                <div className="flex items-center gap-1">
                  {[16, 18, 19, 21, 23].map(sz => (
                    <button
                      key={sz}
                      onClick={() => setBubbleSize(sz)}
                      className={`px-2 py-0.5 rounded font-bold text-[10.5px] cursor-pointer transition-all ${
                        bubbleSize === sz ? 'bg-indigo-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200">
                <span className="font-bold text-slate-700">Font Size:</span>
                <div className="flex items-center gap-1">
                  {[8.5, 9.5, 10.5, 11.5].map(fs => (
                    <button
                      key={fs}
                      onClick={() => setFontSize(fs)}
                      className={`px-2 py-0.5 rounded font-bold text-[10.5px] cursor-pointer transition-all ${
                        fontSize === fs ? 'bg-indigo-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {fs}pt
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200">
                <span className="font-bold text-slate-700">Instructions:</span>
                <button
                  onClick={() => setShowInstructions(!showInstructions)}
                  className={`px-2.5 py-0.5 rounded font-bold text-[10.5px] cursor-pointer ${
                    showInstructions ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {showInstructions ? 'Visible' : 'Hidden'}
                </button>
              </div>

              <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200">
                <span className="font-bold text-slate-700">Fiducial Marks:</span>
                <button
                  onClick={() => setShowFiducials(!showFiducials)}
                  className={`px-2.5 py-0.5 rounded font-bold text-[10.5px] cursor-pointer ${
                    showFiducials ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {showFiducials ? 'Active' : 'Off'}
                </button>
              </div>
            </div>
          </div>

          {/* Student Selector for Single Student Preview & Print */}
          {sheetMode === 'individual' && classStudents.length > 0 && (
            <div className="no-print bg-white p-3.5 rounded-xl border border-indigo-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800">
                  Select Student to View & Print Separately:
                </span>
                <select
                  value={selectedStudentForPreview}
                  onChange={(e) => setSelectedStudentForPreview(e.target.value)}
                  className="bg-indigo-50/50 border border-indigo-300 rounded-lg px-3 py-1.5 font-bold text-slate-900 min-w-[280px]"
                >
                  {classStudents.map(std => (
                    <option key={std.id} value={std.id}>
                      Roll: {std.rollNo} • {std.name} s/o {std.fatherName} ({std.casteSurname || ''}) - {std.currentClass}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setPrintTarget('single');
                    setTimeout(() => triggerPrint(), 150);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-all"
                >
                  <Printer size={13} />
                  <span>Print This Student Only (1 Page)</span>
                </button>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* PRINTABLE MULTI-SUBJECT OMR SHEETS CANVAS (A4 PORTRAIT - EXACTLY 1 PAGE) */}
          {/* ========================================================================= */}
          <div className="space-y-8">
            {(() => {
              // Determine which students to render for printing and screen preview
              let targetList: (Student | null)[] = [];
              if (sheetMode === 'blank' || printTarget === 'blank') {
                targetList = [null];
              } else if (printTarget === 'single') {
                const currentStd = classStudents.find(s => s.id === selectedStudentForPreview) || classStudents[0] || students[0] || null;
                targetList = [currentStd];
              } else {
                // Batch print all class students
                targetList = classStudents.length > 0 ? classStudents : [students[0] || null];
              }

              return targetList.map((studentItem, sheetIdx) =>
                renderOMRSheetDocument(studentItem, {
                  key: studentItem ? studentItem.id : `blank-${sheetIdx}`
                })
              );
            })()}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: EVALBEE MAIN EXAM HUB */}
      {/* ========================================================================= */}
      {activeTab === 'hub' && (
        <div className="space-y-6 animate-in fade-in">
          {/* EvalBee Exam Summary Top Header */}
          <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="bg-purple-500/30 border border-purple-400/40 text-purple-200 text-xs font-mono font-bold px-2.5 py-1 rounded-full uppercase tracking-wider">
                  EvalBee Exam Dashboard
                </span>
                <h2 className="text-xl md:text-2xl font-black mt-2 tracking-tight">
                  {examTitle}
                </h2>
                <div className="flex flex-wrap items-center gap-4 text-xs text-purple-200 mt-2">
                  <span>Class: <strong className="text-white">{selectedClass}</strong></span>
                  <span>•</span>
                  <span>Total Questions: <strong className="text-white">{totalQuestions} Qs</strong></span>
                  <span>•</span>
                  <span>Total Marks: <strong className="text-white">{totalQuestions} Marks</strong></span>
                  <span>•</span>
                  <span>Date: <strong className="text-white">{examDate}</strong></span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 bg-white/10 backdrop-blur-md p-4 rounded-xl border border-white/15">
                <div className="text-center sm:text-right">
                  <div className="text-[11px] text-purple-200 font-bold uppercase tracking-wider">Sheet Scanned</div>
                  <div className="text-2xl font-black font-mono text-emerald-300">
                    {evaluationLogs.length} <span className="text-xs text-purple-200 font-normal">/ {students.length}</span>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('reports')}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-black shadow-sm cursor-pointer transition-all hover:scale-105"
                >
                  View Reports
                </button>
              </div>
            </div>
          </div>

          {/* 6 Quick Action Grid Tiles (EvalBee Action Suite) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {/* Tile 1: Answer Key */}
            <button
              onClick={() => setActiveTab('answer_key')}
              className="p-6 bg-white border border-slate-200 hover:border-purple-500 rounded-2xl shadow-xs hover:shadow-md transition-all text-left group cursor-pointer flex flex-col justify-between space-y-4"
            >
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-110 transition-all">
                <Sparkles size={24} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-base group-hover:text-purple-600 transition-colors">
                  Answer Key
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Configure correct choices (A, B, C, D) for {totalQuestions} questions across {subjectSections.length} subjects.
                </p>
              </div>
              <div className="text-xs font-bold text-purple-600 flex items-center gap-1">
                <span>Manage Answer Key</span>
                <span>→</span>
              </div>
            </button>

            {/* Tile 2: Scan Sheet */}
            <button
              onClick={() => setActiveTab('scan')}
              className="p-6 bg-gradient-to-br from-purple-600 to-indigo-700 text-white rounded-2xl shadow-md hover:shadow-lg transition-all text-left group cursor-pointer flex flex-col justify-between space-y-4"
            >
              <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center group-hover:scale-110 transition-all">
                <Camera size={24} className="text-white" />
              </div>
              <div>
                <h3 className="font-black text-white text-base">
                  Scan Sheet
                </h3>
                <p className="text-xs text-purple-100 mt-1">
                  Live scanner with instant green/red overlay feedback, roll detection, and continuous next scan workflow.
                </p>
              </div>
              <div className="text-xs font-black text-emerald-300 flex items-center gap-1">
                <span>Launch Scanner Now</span>
                <span>→</span>
              </div>
            </button>

            {/* Tile 3: View Reports */}
            <button
              onClick={() => setActiveTab('reports')}
              className="p-6 bg-white border border-slate-200 hover:border-indigo-500 rounded-2xl shadow-xs hover:shadow-md transition-all text-left group cursor-pointer flex flex-col justify-between space-y-4"
            >
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-110 transition-all">
                <BarChart3 size={24} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-base group-hover:text-indigo-600 transition-colors">
                  View Reports
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Browse {evaluationLogs.length} evaluated student results, rankings, subject performance, and visual cards.
                </p>
              </div>
              <div className="text-xs font-bold text-indigo-600 flex items-center gap-1">
                <span>View All Ranked Reports</span>
                <span>→</span>
              </div>
            </button>

            {/* Tile 4: OMR / Bubble Sheet Print */}
            <button
              onClick={() => setActiveTab('generate')}
              className="p-6 bg-white border border-slate-200 hover:border-slate-400 rounded-2xl shadow-xs hover:shadow-md transition-all text-left group cursor-pointer flex flex-col justify-between space-y-4"
            >
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center group-hover:scale-110 transition-all">
                <Printer size={24} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-base">
                  OMR / Bubble Sheet
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Generate and print full-page 100 questions OMR sheets customized with student roll numbers or blank for exam.
                </p>
              </div>
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1">
                <span>Print Bubble Sheets</span>
                <span>→</span>
              </div>
            </button>

            {/* Tile 5: Export / Download CSV */}
            <button
              onClick={handleExportReportsCSV}
              disabled={evaluationLogs.length === 0}
              className={`p-6 border rounded-2xl shadow-xs transition-all text-left group flex flex-col justify-between space-y-4 ${
                evaluationLogs.length > 0
                  ? 'bg-white border-slate-200 hover:border-emerald-500 hover:shadow-md cursor-pointer'
                  : 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-all">
                <Download size={24} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-base group-hover:text-emerald-600 transition-colors">
                  Download (Excel / CSV)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Export complete student marks, percentages, grades, and right/wrong counts to Excel spreadsheet.
                </p>
              </div>
              <div className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                <span>Download Report ({evaluationLogs.length})</span>
                <span>↓</span>
              </div>
            </button>

            {/* Tile 6: Clear History / Reset */}
            <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl shadow-xs text-left flex flex-col justify-between space-y-4">
              <div className="w-12 h-12 rounded-xl bg-slate-200 text-slate-600 flex items-center justify-center">
                <RotateCcw size={24} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-base">
                  Exam Reset & History
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Total {evaluationLogs.length} student sheets scanned for this assessment package.
                </p>
              </div>
              {evaluationLogs.length > 0 && (
                <button
                  onClick={() => {
                    if (window.confirm('Are you sure you want to clear all scanned reports for this exam?')) {
                      setEvaluationLogs([]);
                      localStorage.removeItem('omr_evaluation_logs');
                      setToastMessage('Reports cleared');
                      setTimeout(() => setToastMessage(''), 2000);
                    }
                  }}
                  className="text-xs font-bold text-red-600 hover:text-red-800 cursor-pointer text-left"
                >
                  Clear All Scanned Sheets
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: LIVE SCANNER & SUBJECT-WISE EVALUATOR */}
      {/* ========================================================================= */}
      {activeTab === 'scan' && (
        <div className="space-y-6">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/*"
            className="hidden"
          />
          <input
            type="file"
            ref={nativeCameraInputRef}
            onChange={handleFileUpload}
            accept="image/*"
            capture="environment"
            className="hidden"
          />
          <canvas ref={canvasRef} className="hidden" />

          {/* Scanner Header Controls */}
          <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <Camera className="text-purple-600" size={20} />
                    <span>OMR Optical Mark Recognition Scanner</span>
                  </h2>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                    scanEngine === 'offline_cv'
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : 'bg-purple-100 text-purple-900 border-purple-300'
                  }`}>
                    {scanEngine === 'offline_cv'
                      ? '🎯 Precision CV Engine (Exact Template + 4-Fiducial Alignment)'
                      : '🌟 AI Vision Assist + Exact Key Match'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reads exact printed template coordinates with perspective skew & lighting correction across {totalQuestions} questions ({subjectSections.length} subjects). Saves key verification strictly by question number.
                </p>
              </div>

              {/* Scan Engine Switcher */}
              <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
                <button
                  onClick={() => setScanEngine('offline_cv')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    scanEngine === 'offline_cv'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Deterministic computer-vision OMR scanner locked to the exact generated template"
                >
                  <Zap size={13} />
                  <span>Precision CV (Exact Template)</span>
                </button>
                <button
                  onClick={() => setScanEngine('ai_vision')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    scanEngine === 'ai_vision'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Optional AI Vision extraction evaluated against saved answer key"
                >
                  <Sparkles size={13} />
                  <span>AI Vision Assist</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                {/* Sensitivity Selector for Precision CV mode */}
                {scanEngine === 'offline_cv' && (
                  <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
                    <span className="text-[11px] font-bold text-slate-500 px-2">Sensitivity:</span>
                    {(['low', 'normal', 'high'] as const).map((sens) => (
                      <button
                        key={sens}
                        onClick={() => setScanSensitivity(sens)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase cursor-pointer transition-all ${
                          scanSensitivity === sens
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {sens === 'low' ? 'Strict' : sens === 'normal' ? 'Normal' : 'High'}
                      </button>
                    ))}
                  </div>
                )}

                {/* Negative Marking Selector */}
                <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
                  <span className="text-[11px] font-bold text-slate-500 px-2">Negative:</span>
                  {[0, 0.25, 0.33, 0.5].map((neg) => (
                    <button
                      key={neg}
                      onClick={() => setNegativeMarks(neg)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold font-mono cursor-pointer transition-all ${
                        Math.abs(negativeMarks - neg) < 0.01
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {neg === 0 ? 'None' : `-${neg}`}
                    </button>
                  ))}
                </div>

                {!isCameraActive ? (
                  <button
                    onClick={() => startCamera()}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <Camera size={15} />
                    <span>Start Live Camera</span>
                  </button>
                ) : (
                  <button
                    onClick={stopCamera}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <Square size={15} />
                    <span>Stop Camera</span>
                  </button>
                )}

                {/* Direct Native Phone Camera (Works even when browser inline camera permission is blocked) */}
                <button
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
                  title="Opens your device camera directly to snap an OMR sheet and scan"
                >
                  <Camera size={15} />
                  <span>📸 Native Phone Camera</span>
                </button>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
                >
                  <Upload size={15} />
                  <span>Upload Sheet Image</span>
                </button>

                <button
                  onClick={handleRunDemoScan}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                  title="Run simulated demo scan"
                >
                  <Sparkles size={15} className="text-purple-600" />
                  <span>Test Demo Scan</span>
                </button>
              </div>

              <div className="text-[11px] text-slate-500 font-mono">
                Active Key: <strong>{totalQuestions} Questions</strong> ({subjectSections.length} Subjects)
              </div>
            </div>

            {/* Camera Permission Recovery Banner */}
            {cameraPermissionError && (
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-amber-900">
                    <span className="text-base">⚠️</span>
                    <span>Camera Permission Blocked or Denied</span>
                  </div>
                  <button
                    onClick={() => setCameraPermissionError(null)}
                    className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <p className="text-amber-800 leading-relaxed">
                  Browser ya app iframe mein camera permission block ho gayi hai. Aap in mein se koi bhi tareeqa use kar sakte hain:
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => nativeCameraInputRef.current?.click()}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer shadow-xs flex items-center gap-1.5"
                  >
                    <Camera size={14} />
                    <span>📸 Take Photo with Native Camera</span>
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5"
                  >
                    <Upload size={14} />
                    <span>📁 Choose from Gallery</span>
                  </button>
                  <button
                    onClick={() => startCamera()}
                    className="px-3 py-1.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-400 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    🔄 Try Camera Again
                  </button>
                </div>
                <div className="text-[11px] text-slate-500 bg-white/70 p-2 rounded-lg border border-amber-200">
                  💡 <strong>Browser Permission Kaise Allow Karen:</strong> Browser address bar mein 🔒 icon par click karein → Permissions → <strong>Camera: Allow</strong> par set karein aur page refresh karein.
                </div>
              </div>
            )}

            {/* Status notification bar */}
            {scanStatusMsg && (
              <div className={`p-3 border rounded-xl text-xs font-bold flex items-center gap-2 ${
                scanStatusMsg.startsWith('❌') 
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : scanStatusMsg.startsWith('✓')
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-purple-50 border-purple-200 text-purple-900'
              }`}>
                <Zap size={15} className={`shrink-0 ${isProcessing ? 'animate-pulse text-purple-600' : ''}`} />
                <span className="flex-1">{scanStatusMsg}</span>
              </div>
            )}
          </div>

          {/* Camera Viewport & Capture (EvalBee Full-Screen Mobile Viewfinder) */}
          {isCameraActive && (
            <div className={`${
              isFullScreenViewfinder 
                ? 'fixed inset-0 z-50 bg-black flex flex-col justify-between text-white' 
                : 'bg-slate-950 p-4 md:p-5 rounded-2xl border-2 border-blue-500 shadow-2xl space-y-4'
            }`}>
              {/* Viewfinder Top Bar (EvalBee Navigation Header) */}
              <div className="bg-slate-900/90 backdrop-blur-md px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 z-10">
                {/* Back Arrow & Exam Title */}
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={stopCamera}
                    className="p-2 -ml-1 text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-xl cursor-pointer transition-all shrink-0"
                    title="Exit Camera"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <div className="truncate">
                    <h3 className="text-sm font-black text-white truncate leading-tight">
                      {examTitle || 'OMR Exam Assessment'}
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      Class: <strong className="text-slate-200">{selectedClass}</strong> • {totalQuestions} Qs • {subjectSections.length} Subjects
                    </p>
                  </div>
                </div>

                {/* Right Action Icons: Flashlight, Flip Camera, Camera Switcher, Fullscreen Toggle */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Torch / Flashlight Toggle */}
                  <button
                    onClick={handleToggleTorch}
                    className={`p-2 rounded-xl text-xs font-bold border cursor-pointer transition-all shadow-xs ${
                      isTorchOn 
                        ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-amber-400/40 shadow-md' 
                        : 'bg-slate-800 text-slate-300 hover:text-white border-slate-700'
                    }`}
                    title={isTorchOn ? 'Turn Flashlight OFF' : 'Turn Flashlight ON'}
                  >
                    <Zap size={16} className={isTorchOn ? 'fill-current' : ''} />
                  </button>

                  {/* Camera Flip Button */}
                  <button
                    onClick={handleFlipCamera}
                    className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold border border-slate-700 cursor-pointer shadow-xs transition-all active:scale-95"
                    title="Flip Camera (Rear / Front)"
                  >
                    <RefreshCw size={16} className="text-blue-400" />
                  </button>

                  {/* Device Select if multiple cameras */}
                  {availableCameras.length > 1 && (
                    <select
                      value={selectedCameraId}
                      onChange={(e) => {
                        setSelectedCameraId(e.target.value);
                        startCamera(e.target.value);
                      }}
                      aria-label="Select Camera Device"
                      className="px-2 py-1.5 bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-bold max-w-[100px] truncate"
                    >
                      {availableCameras.map((cam, idx) => (
                        <option key={cam.deviceId || idx} value={cam.deviceId}>
                          {cam.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  )}

                  {/* Fullscreen vs Inline Toggle */}
                  <button
                    onClick={() => setIsFullScreenViewfinder(!isFullScreenViewfinder)}
                    className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold border border-slate-700 cursor-pointer transition-all"
                    title={isFullScreenViewfinder ? 'Switch to Compact View' : 'Switch to Full-Screen View'}
                  >
                    <Maximize2 size={16} />
                  </button>
                </div>
              </div>

              {/* Viewfinder Video Frame with EvalBee 4-Corner Blue Alignment HUD & Green Dots */}
              <div className={`relative flex-1 bg-black flex items-center justify-center overflow-hidden ${
                isFullScreenViewfinder ? 'w-full h-full' : 'aspect-[3/4] sm:aspect-[4/3] max-w-xl mx-auto rounded-2xl border-2 border-slate-800'
              }`}>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover sm:object-contain"
                />

                {/* EvalBee 4 Corner Blue Alignment Boxes with Bright Green Confirmation Dots */}
                <div className="absolute inset-4 sm:inset-8 pointer-events-none flex flex-col justify-between">
                  {/* Top Row Corners */}
                  <div className="flex justify-between items-start">
                    {/* Top-Left Blue Corner Box */}
                    <div className="w-14 h-14 sm:w-20 sm:h-20 border-2 border-blue-500 bg-blue-500/10 rounded-sm flex items-center justify-center shadow-[0_0_12px_rgba(59,130,246,0.6)]">
                      <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 bg-emerald-500 rounded-xs shadow-[0_0_8px_rgba(34,197,94,0.9)] animate-pulse"></div>
                    </div>
                    
                    {/* Top Center Status Pill */}
                    <div className="bg-black/75 backdrop-blur-xs border border-blue-400/60 text-blue-300 font-mono text-[11px] font-black px-3 py-1 rounded-full shadow-md text-center">
                      Align 4 Corner Boxes
                    </div>

                    {/* Top-Right Blue Corner Box */}
                    <div className="w-14 h-14 sm:w-20 sm:h-20 border-2 border-blue-500 bg-blue-500/10 rounded-sm flex items-center justify-center shadow-[0_0_12px_rgba(59,130,246,0.6)]">
                      <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 bg-emerald-500 rounded-xs shadow-[0_0_8px_rgba(34,197,94,0.9)] animate-pulse"></div>
                    </div>
                  </div>

                  {/* Center Scanning Guide & Target Circle */}
                  <div className="flex-1 flex flex-col items-center justify-center pointer-events-none my-2">
                    <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full border border-dashed border-blue-400/50 flex items-center justify-center animate-spin-slow">
                      <div className="w-2 h-2 rounded-full bg-blue-400 animate-ping"></div>
                    </div>
                    <div className="mt-2 text-center text-[10px] font-mono text-blue-300 font-bold bg-black/60 px-3 py-0.5 rounded-full border border-blue-500/30">
                      {totalQuestions} Questions • {subjectSections.length} Subject Sections
                    </div>
                  </div>

                  {/* Bottom Row Corners */}
                  <div className="flex justify-between items-end">
                    {/* Bottom-Left Blue Corner Box */}
                    <div className="w-14 h-14 sm:w-20 sm:h-20 border-2 border-blue-500 bg-blue-500/10 rounded-sm flex items-center justify-center shadow-[0_0_12px_rgba(59,130,246,0.6)]">
                      <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 bg-emerald-500 rounded-xs shadow-[0_0_8px_rgba(34,197,94,0.9)] animate-pulse"></div>
                    </div>
                    
                    {/* Bottom Center Indicator */}
                    <div className="bg-black/75 backdrop-blur-xs border border-emerald-500/60 text-emerald-400 font-mono text-[10px] font-bold px-3.5 py-1 rounded-full shadow-md text-center">
                      Hold Still & Center Sheet
                    </div>

                    {/* Bottom-Right Blue Corner Box */}
                    <div className="w-14 h-14 sm:w-20 sm:h-20 border-2 border-blue-500 bg-blue-500/10 rounded-sm flex items-center justify-center shadow-[0_0_12px_rgba(59,130,246,0.6)]">
                      <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 bg-emerald-500 rounded-xs shadow-[0_0_8px_rgba(34,197,94,0.9)] animate-pulse"></div>
                    </div>
                  </div>
                </div>

                {/* Floating Saved Toast Indicator (EvalBee 0:24, 0:34) */}
                {savedToastVisible && (
                  <div className="absolute bottom-20 z-20 bg-emerald-600 text-white font-black font-mono text-sm px-6 py-2 rounded-full shadow-2xl border border-emerald-400 flex items-center gap-2 animate-bounce">
                    <CheckCircle2 size={18} />
                    <span>✓ Saved</span>
                  </div>
                )}
              </div>

              {/* Viewfinder Bottom Shutter Bar */}
              <div className="bg-slate-900/95 backdrop-blur-md px-4 py-3.5 border-t border-slate-800 flex items-center justify-center gap-3 z-10">
                <button
                  onClick={captureCameraFrame}
                  disabled={isProcessing}
                  className="flex-1 max-w-sm flex items-center justify-center gap-2.5 px-6 py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-2xl font-black text-sm shadow-xl shadow-blue-500/20 cursor-pointer transform active:scale-95 transition-all disabled:opacity-50"
                >
                  <Camera size={18} className={isProcessing ? 'animate-spin' : 'animate-pulse'} />
                  <span>{isProcessing ? 'Processing Sheet...' : 'Scan & Evaluate Sheet'}</span>
                </button>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 px-4 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-2xl text-xs font-bold cursor-pointer transition-all"
                  title="Upload sheet image from device"
                >
                  <Upload size={16} />
                  <span className="hidden sm:inline">Upload Photo</span>
                </button>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* EVALUATION RESULT DISPLAY WITH VISUAL OVERLAY & UNCERTAINTY REVIEW */}
          {/* ========================================================================= */}
          {evaluationResult && (
            <div className="bg-white border-2 border-indigo-600 rounded-2xl p-4 md:p-6 shadow-md space-y-5 animate-in fade-in">
              {/* Verification Top Bar (Roll No, Student Match Selector & Marks) */}
              <div className="bg-slate-900 text-white p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="bg-blue-600 text-white font-black font-mono px-3.5 py-1.5 rounded-lg text-base shadow-sm">
                    Roll No : {detectedRollNo || matchedStudent?.rollNo || 'Not Shaded'}
                  </div>
                  {matchedStudent ? (
                    <div>
                      <h3 className="text-sm font-black text-white">
                        {matchedStudent.name}
                      </h3>
                      <div className="text-[11px] text-slate-300">
                        s/o {matchedStudent.fatherName} • Class: {matchedStudent.currentClass}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-amber-300">Select Student:</span>
                      <select
                        value=""
                        onChange={(e) => {
                          const found = students.find(s => s.id === e.target.value) || null;
                          setMatchedStudent(found);
                          if (found) setDetectedRollNo(String(found.rollNo));
                        }}
                        className="bg-slate-800 border border-slate-600 text-white text-xs font-bold rounded-lg px-2.5 py-1.5 max-w-[230px]"
                      >
                        <option value="">-- Assign Candidate --</option>
                        {(classStudents.length > 0 ? classStudents : students).map(s => (
                          <option key={s.id} value={s.id}>
                            #{s.rollNo} • {s.name} ({s.currentClass})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-xs text-slate-300 font-bold uppercase">Marks</div>
                    <div className="text-2xl font-black font-mono text-emerald-400">
                      {Number.isInteger(evaluationResult.obtainedMarks) ? `${evaluationResult.obtainedMarks}.0` : evaluationResult.obtainedMarks.toFixed(2)}{' '}
                      <span className="text-xs font-normal text-slate-300">/ {evaluationResult.totalMarks}</span>
                    </div>
                  </div>
                  <div className="px-2.5 py-1 bg-white/10 border border-white/20 rounded-lg text-xs font-mono font-bold text-amber-300">
                    {evaluationResult.percentage.toFixed(1)}% • Grade {evaluationResult.grade}
                  </div>
                </div>
              </div>

              {/* Scan Quality & Uncertain/Missing-Key Review Panel */}
              {scanDiagnostics && (
                scanDiagnostics.scanWarnings.length > 0 ||
                scanDiagnostics.uncertainQuestions.length > 0 ||
                scanDiagnostics.missingKeyQuestions.length > 0
              ) && (
                <div className={`border rounded-xl p-3.5 text-xs space-y-2.5 ${
                  scanDiagnostics.uncertainQuestions.length > 0 || scanDiagnostics.missingKeyQuestions.length > 0
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-blue-50 border-blue-200 text-blue-950'
                }`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-black flex items-center gap-1.5">
                      <AlertCircle size={15} className="text-amber-600 shrink-0" />
                      <span>
                        Scan Diagnostics: {scanDiagnostics.scanQuality} Quality • {scanDiagnostics.fiducialsFound}/4 Corners • {Math.round(scanDiagnostics.alignmentScore * 100)}% Alignment
                      </span>
                    </div>
                    {scanDiagnostics.missingKeyQuestions.length > 0 && (
                      <button
                        onClick={() => setActiveTab('answer_key')}
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-[11px] cursor-pointer"
                      >
                        Fix {scanDiagnostics.missingKeyQuestions.length} Missing Answer Key(s)
                      </button>
                    )}
                  </div>

                  {scanDiagnostics.scanWarnings.length > 0 && (
                    <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                      {scanDiagnostics.scanWarnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}

                  {scanDiagnostics.uncertainQuestions.length > 0 && (
                    <div className="bg-white/90 border border-amber-300 rounded-lg p-2.5 space-y-2">
                      <div className="font-bold text-amber-900">
                        ⚠️ Review Uncertain / Partially Filled Question(s) Before Saving:
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {scanDiagnostics.uncertainQuestions.map(qNum => {
                          const qr = (evaluationResult.questionResults || questionResults)[qNum];
                          const reviewOpts = ['A', 'B', 'C', 'D', 'E'].slice(0, optionsCount);
                          return (
                            <div key={qNum} className="bg-amber-50/70 border border-amber-200 rounded-lg p-2 space-y-1">
                              <div className="flex items-center justify-between font-mono text-[11px]">
                                <span className="font-black text-slate-900">Q{qNum}</span>
                                <span className="text-amber-800 font-bold">
                                  {qr?.suggestedChoice ? `Suggested: ${qr.suggestedChoice}` : 'Unclear'}
                                </span>
                              </div>
                              {qr?.uncertainReason && (
                                <div className="text-[10px] text-slate-600 truncate" title={qr.uncertainReason}>
                                  {qr.uncertainReason}
                                </div>
                              )}
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {reviewOpts.map(opt => (
                                  <button
                                    key={opt}
                                    onClick={() => handleManualAnswerOverride(qNum, opt)}
                                    className="px-2 py-0.5 bg-white hover:bg-indigo-600 hover:text-white border border-slate-300 rounded text-[10px] font-mono font-black cursor-pointer"
                                  >
                                    {opt}
                                  </button>
                                ))}
                                <button
                                  onClick={() => handleManualAnswerOverride(qNum, 'SKIPPED')}
                                  className="px-1.5 py-0.5 bg-slate-200 hover:bg-slate-800 hover:text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  Blank
                                </button>
                                <button
                                  onClick={() => handleManualAnswerOverride(qNum, 'DOUBLE')}
                                  className="px-1.5 py-0.5 bg-purple-100 hover:bg-purple-700 hover:text-white text-purple-900 rounded text-[10px] font-bold cursor-pointer"
                                >
                                  Double
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Partition Classification Metrics Bar (Zero Double-Counting) */}
              <div className={`grid grid-cols-2 ${(evaluationResult.uncertain || 0) > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-2 text-center text-xs`}>
                <div className="bg-emerald-50 border border-emerald-300 p-2.5 rounded-xl">
                  <div className="text-lg font-black text-emerald-700 font-mono">{evaluationResult.correct}</div>
                  <div className="text-[11px] font-bold text-emerald-950">✓ Right / Correct</div>
                </div>
                <div className="bg-red-50 border border-red-300 p-2.5 rounded-xl">
                  <div className="text-lg font-black text-red-700 font-mono">{evaluationResult.wrong}</div>
                  <div className="text-[11px] font-bold text-red-950">✗ Wrong / Incorrect</div>
                </div>
                <div className="bg-purple-50 border border-purple-300 p-2.5 rounded-xl">
                  <div className="text-lg font-black text-purple-700 font-mono">{evaluationResult.doubleMarked || 0}</div>
                  <div className="text-[11px] font-bold text-purple-950">⚏ Double (Invalid)</div>
                </div>
                {(evaluationResult.uncertain || 0) > 0 && (
                  <div className="bg-amber-50 border border-amber-300 p-2.5 rounded-xl">
                    <div className="text-lg font-black text-amber-700 font-mono">{evaluationResult.uncertain}</div>
                    <div className="text-[11px] font-bold text-amber-950">⚠️ Uncertain (Review)</div>
                  </div>
                )}
                <div className="bg-slate-100 border border-slate-300 p-2.5 rounded-xl">
                  <div className="text-lg font-black text-slate-700 font-mono">{evaluationResult.skipped}</div>
                  <div className="text-[11px] font-bold text-slate-950">⚪ Blank / Skipped</div>
                </div>
              </div>

              {/* VISUAL BUBBLE OVERLAY ON RECTIFIED SCANNED SHEET */}
              {(scanDiagnostics?.rectifiedImageSrc || uploadedImageSrc) && (
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 shadow-inner">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                    <span className="font-bold flex items-center gap-1.5 text-blue-300">
                      <Sparkles size={14} />
                      <span>Visual Bubble Verification (Green = Right, Red = Wrong, Purple = Double, Amber = Uncertain)</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {totalQuestions} Questions Evaluated • {lastEngineUsed}
                    </span>
                  </div>

                  <OMRVisualOverlay
                    imageSrc={uploadedImageSrc || scanDiagnostics?.rectifiedImageSrc || ''}
                    rectifiedImageSrc={scanDiagnostics?.rectifiedImageSrc}
                    totalQuestions={totalQuestions}
                    optionsCount={optionsCount}
                    columnsCount={printableColumns.length}
                    answerKey={answerKey}
                    questionResults={evaluationResult.questionResults || questionResults}
                    overlayBubbles={scanDiagnostics?.overlayBubbles}
                    overlayRollBubbles={scanDiagnostics?.overlayRollBubbles}
                    detectedRollNo={detectedRollNo || String(matchedStudent?.rollNo || '')}
                  />
                </div>
              )}

              {/* SUBJECT-WISE SCORE BREAKDOWN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                {evaluationResult.subjectScores.map(sub => (
                  <div key={sub.sectionId} className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex flex-col justify-between">
                    <div className="flex justify-between items-center text-xs font-bold text-slate-900 mb-1">
                      <span className="truncate">{sub.name}</span>
                      <span className="bg-indigo-100 text-indigo-800 text-[10px] font-mono px-1.5 py-0.5 rounded">{sub.code}</span>
                    </div>
                    <div className="flex items-baseline justify-between text-xs font-mono mb-1">
                      <span className="text-base font-black text-slate-900">{sub.obtainedMarks}/{sub.totalMarks}</span>
                      <span className="font-bold text-emerald-600">{sub.percentage.toFixed(0)}%</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono border-t border-slate-200 pt-1">
                      <span className="text-emerald-700">✓ {sub.correct}</span>
                      <span className="text-red-600">✗ {sub.wrong}</span>
                      <span>⚪ {sub.skipped}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* PRIMARY 3-BUTTON ACTION TOOLBAR (CANCEL, EDIT, SAVE) */}
              <div className="bg-slate-100 p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs text-slate-600 font-bold flex items-center gap-1.5">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  <span>
                    {matchedStudent
                      ? `Verified candidate #${detectedRollNo || matchedStudent.rollNo} (${matchedStudent.name}). Choose action below:`
                      : 'Verify candidate roll/answers above before saving:'}
                  </span>
                </div>

                {/* THE 3 ACTION BUTTONS (CANCEL, EDIT, SAVE) */}
                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                  <button
                    onClick={handleEvalBeeCancel}
                    className="flex-1 sm:flex-none px-5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-black cursor-pointer transition-all shadow-xs"
                    title="Discard current scan and return to camera"
                  >
                    Cancel
                  </button>

                  <button
                    onClick={handleEvalBeeEdit}
                    className="flex-1 sm:flex-none px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black cursor-pointer transition-all shadow-xs"
                    title="Edit roll number or individual question answers"
                  >
                    Edit
                  </button>

                  <button
                    onClick={handleEvalBeeSave}
                    className="flex-1 sm:flex-none px-7 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black cursor-pointer transition-all shadow-md hover:scale-105"
                    title="Save student report and immediately prepare scanner for next student"
                  >
                    Save
                  </button>

                  <button
                    onClick={() => setShowSingleStudentPrintModal(true)}
                    className="px-3 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                    title="Print student report slip"
                  >
                    <Printer size={15} />
                  </button>
                </div>
              </div>

              {/* SINGLE STUDENT PRINTABLE RESULT CARD MODAL */}
              {showSingleStudentPrintModal && evaluationResult && (() => {
                const printStdName = matchedStudent?.name || (detectedRollNo ? `Candidate (Roll #${detectedRollNo})` : 'Unassigned Candidate');
                const printFatherName = matchedStudent?.fatherName || '—';
                const printClass = matchedStudent?.currentClass || (selectedClass === 'ALL' ? '—' : selectedClass);
                const printSection = matchedStudent?.section || 'A';
                const printSurname = matchedStudent?.casteSurname || '—';
                const printRoll = detectedRollNo || (matchedStudent ? String(matchedStudent.rollNo) : '—');
                return (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
                  <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                      <div className="flex items-center gap-2">
                        <Printer size={20} className="text-indigo-600" />
                        <h3 className="font-black text-slate-900 text-base">
                          Student OMR Assessment Result Card (شاگرد رزلٽ سلپ)
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => window.print()}
                          className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 flex items-center gap-1 cursor-pointer"
                        >
                          <Printer size={14} />
                          <span>Print Now</span>
                        </button>
                        <button
                          onClick={() => setShowSingleStudentPrintModal(false)}
                          className="text-slate-400 hover:text-slate-600 font-bold text-sm px-2 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* PRINTABLE SLIP CONTENT */}
                    <div className="p-4 border-2 border-slate-900 rounded-xl space-y-3 bg-white text-slate-900">
                      {/* School & Exam Header */}
                      <div className="text-center border-b-2 border-slate-900 pb-2">
                        <h2 className="text-sm font-black tracking-wide uppercase">
                          GOVERNMENT BOYS ELEMENTARY LOWER SECONDARY SCHOOL
                        </h2>
                        <h3 className="text-xs font-bold text-slate-700">
                          {examTitle || 'MONTHLY DIAGNOSTIC & MCQ ASSESSMENT'}
                        </h3>
                        <p className="text-[10px] text-slate-600">
                          Academic Session: 2025–2026 • Class: <strong>{printClass}</strong> • Section: <strong>{printSection}</strong>
                        </p>
                      </div>

                      {/* Student Details Grid */}
                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-300">
                        <div>
                          <p className="text-slate-500 text-[10px]">Student Name / شاگرد جو نالو:</p>
                          <p className="font-black text-sm text-slate-900">{printStdName}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-[10px]">Father's Name / والد جو نالو:</p>
                          <p className="font-black text-sm text-slate-900">{printFatherName}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-[10px]">5-Digit Roll No / رول نمبر:</p>
                          <p className="font-mono font-black text-indigo-900">{printRoll}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-[10px]">Caste / Surname / ذات:</p>
                          <p className="font-bold text-slate-800">{printSurname}</p>
                        </div>
                      </div>

                      {/* Overall Marks & Grade Banner */}
                      <div className="flex items-center justify-between p-3 bg-slate-900 text-white rounded-xl">
                        <div>
                          <div className="text-[10px] uppercase font-bold text-slate-300">Total Marks Obtained</div>
                          <div className="text-2xl font-black font-mono">
                            {evaluationResult.obtainedMarks} <span className="text-sm font-normal text-slate-400">/ {evaluationResult.totalMarks}</span>
                          </div>
                        </div>
                        <div className="text-center">
                          <div className="text-[10px] uppercase font-bold text-slate-300">Percentage</div>
                          <div className="text-xl font-black font-mono text-emerald-400">
                            {evaluationResult.percentage.toFixed(1)}%
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] uppercase font-bold text-slate-300">Grade & Result</div>
                          <div className="text-xl font-black font-mono text-amber-300">
                            Grade {evaluationResult.grade} ({evaluationResult.percentage >= 40 ? 'PASS' : 'FAIL'})
                          </div>
                        </div>
                      </div>

                      {/* 4 Classification Metrics */}
                      <div className="grid grid-cols-4 gap-2 text-center text-xs">
                        <div className="p-1.5 bg-emerald-50 border border-emerald-300 rounded-lg">
                          <div className="font-black text-emerald-800 font-mono text-base">{evaluationResult.correct}</div>
                          <div className="text-[9px] font-bold text-emerald-950">Right (صحيح)</div>
                        </div>
                        <div className="p-1.5 bg-red-50 border border-red-300 rounded-lg">
                          <div className="font-black text-red-800 font-mono text-base">{evaluationResult.wrong}</div>
                          <div className="text-[9px] font-bold text-red-950">Wrong (غلط)</div>
                        </div>
                        <div className="p-1.5 bg-purple-50 border border-purple-300 rounded-lg">
                          <div className="font-black text-purple-800 font-mono text-base">{evaluationResult.doubleMarked || 0}</div>
                          <div className="text-[9px] font-bold text-purple-950">Double (ڊبل)</div>
                        </div>
                        <div className="p-1.5 bg-slate-100 border border-slate-300 rounded-lg">
                          <div className="font-black text-slate-800 font-mono text-base">{evaluationResult.skipped}</div>
                          <div className="text-[9px] font-bold text-slate-950">Blank (خالي)</div>
                        </div>
                      </div>

                      {/* Subject-Wise Table */}
                      <table className="w-full text-left text-xs border border-slate-300">
                        <thead className="bg-slate-100 border-b border-slate-300 text-[10px] font-bold uppercase text-slate-700">
                          <tr>
                            <th className="p-1.5">Subject / مضمون</th>
                            <th className="p-1.5 text-center">Questions</th>
                            <th className="p-1.5 text-center">Right</th>
                            <th className="p-1.5 text-center">Wrong</th>
                            <th className="p-1.5 text-center">Marks</th>
                            <th className="p-1.5 text-right">%</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-[11px]">
                          {evaluationResult.subjectScores.map(sub => (
                            <tr key={sub.sectionId}>
                              <td className="p-1.5 font-bold text-slate-900">{sub.name}</td>
                              <td className="p-1.5 text-center font-mono">{sub.questionCount}</td>
                              <td className="p-1.5 text-center font-mono text-emerald-700 font-bold">{sub.correct}</td>
                              <td className="p-1.5 text-center font-mono text-red-600">{sub.wrong}</td>
                              <td className="p-1.5 text-center font-mono font-black">{sub.obtainedMarks}/{sub.totalMarks}</td>
                              <td className="p-1.5 text-right font-mono font-bold">{sub.percentage.toFixed(0)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      {/* Verification Signature */}
                      <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs font-bold text-slate-800">
                        <div>
                          <div className="border-b border-slate-400 pb-1 mb-1"></div>
                          <span>Examiner / Teacher Signature</span>
                        </div>
                        <div>
                          <div className="border-b border-slate-400 pb-1 mb-1"></div>
                          <span>Headmaster Official Seal & Signature</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                );
              })()}
            </div>
          )}

          {/* DUPLICATE OVERWRITE MODAL (EVALBEE WORKFLOW 0:32 & 1:06) */}
          {showOverwriteModal.show && (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-center animate-in zoom-in-95">
                <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                  <AlertCircle size={26} />
                </div>
                <h3 className="font-black text-slate-900 text-base">
                  Roll Number Exists
                </h3>
                <p className="text-xs text-slate-600 font-medium">
                  <strong>{showOverwriteModal.rollNo}</strong> roll number already exist, Do you want to overwrite report?
                </p>
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setShowOverwriteModal({ show: false, rollNo: '', onConfirm: () => {} })}
                    className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
                  >
                    No
                  </button>
                  <button
                    onClick={showOverwriteModal.onConfirm}
                    className="px-6 py-2 bg-purple-600 hover:bg-purple-700 text-white font-black rounded-xl text-xs cursor-pointer shadow-sm"
                  >
                    Yes
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* EDIT SCAN MODAL (EVALBEE WORKFLOW) */}
          {showEditScanModal && (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <h3 className="font-black text-slate-900 text-base flex items-center gap-2">
                    <Edit3 size={18} className="text-amber-500" />
                    <span>Edit Scanned Result & Student Marks</span>
                  </h3>
                  <button
                    onClick={() => setShowEditScanModal(false)}
                    className="text-slate-400 hover:text-slate-600 font-bold text-sm cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">5-Digit Roll Number:</label>
                    <input
                      type="text"
                      value={editFormRollNo}
                      onChange={(e) => setEditFormRollNo(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-mono font-bold text-slate-900 focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  <div>
                    <div className="font-bold text-slate-700 mb-1 flex justify-between">
                      <span>Questions Answers ({totalQuestions} Qs):</span>
                      <span className="text-slate-400 font-normal">Click options to adjust</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-60 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-200">
                      {Array.from({ length: totalQuestions }).map((_, idx) => {
                        const q = idx + 1;
                        const current = editFormAnswers[q] || 'SKIPPED';
                        const key = normalizeOptionLabel(answerKey[q] ?? (answerKey as any)[String(q)], optionsCount) || '—';
                        const opts = ['A', 'B', 'C', 'D', 'E'].slice(0, optionsCount);

                        return (
                          <div key={q} className="bg-white p-2 rounded-lg border border-slate-200 flex flex-col items-center">
                            <div className="flex justify-between w-full font-mono text-[10px] text-slate-500">
                              <span>Q{q}</span>
                              <span className="font-bold text-slate-700">Key: {key}</span>
                            </div>
                            <div className="flex gap-1 mt-1">
                              {opts.map(opt => (
                                <button
                                  key={opt}
                                  onClick={() => setEditFormAnswers(prev => ({ ...prev, [q]: opt }))}
                                  className={`w-5 h-5 rounded text-[9px] font-mono font-bold cursor-pointer ${
                                    current === opt
                                      ? 'bg-purple-600 text-white shadow-2xs'
                                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                              <button
                                onClick={() => setEditFormAnswers(prev => ({ ...prev, [q]: 'SKIPPED' }))}
                                className={`w-5 h-5 rounded text-[8px] font-mono font-bold cursor-pointer ${
                                  current === 'SKIPPED' || !current
                                    ? 'bg-slate-800 text-white'
                                    : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                }`}
                                title="Blank"
                              >
                                —
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    onClick={() => setShowEditScanModal(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveEditedScan}
                    className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black cursor-pointer shadow-sm"
                  >
                    Apply Changes
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: EVALBEE REPORTS DASHBOARD & DETAILED STUDENT REPORT */}
      {/* ========================================================================= */}
      {activeTab === 'reports' && (
        <div className="space-y-5 animate-in fade-in">
          {!viewingReportStudentId ? (
            /* REPORTS LIST VIEW */
            <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
              {/* Reports Top Summary Bar (EvalBee 0:36) */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <BarChart3 className="text-purple-600" size={20} />
                    <span>Evaluation Reports ({evaluationLogs.length} Students)</span>
                  </h2>
                  <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 font-mono">
                    <span>Marks: <strong className="text-slate-800">{totalQuestions}.0</strong></span>
                    <span>•</span>
                    <span>Reports: <strong className="text-slate-800">{evaluationLogs.length}</strong></span>
                    <span>•</span>
                    <span>Exam: <strong className="text-slate-800">{examTitle}</strong></span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setActiveTab('scan')}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer transition-all"
                  >
                    <Camera size={14} />
                    <span>Scan Sheet</span>
                  </button>

                  <button
                    onClick={handleExportReportsCSV}
                    disabled={evaluationLogs.length === 0}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold shadow-xs cursor-pointer transition-all disabled:opacity-50"
                  >
                    <Download size={14} />
                    <span>Download CSV</span>
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                <Search size={16} className="text-slate-400 mr-2 shrink-0" />
                <input
                  type="text"
                  placeholder="Search student by name or roll number..."
                  value={searchReportQuery}
                  onChange={(e) => setSearchReportQuery(e.target.value)}
                  className="bg-transparent w-full focus:outline-none text-slate-800"
                />
              </div>

              {/* Ranked Student Reports List (EvalBee 0:38) */}
              {evaluationLogs.length === 0 ? (
                <div className="text-center py-16 text-slate-400 space-y-3">
                  <ScanLine size={48} className="mx-auto opacity-40 text-purple-600" />
                  <p className="font-bold text-sm text-slate-700">No student sheets evaluated yet</p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Scan OMR sheets in the "Scan Sheet" tab. Each verified sheet will appear here with rank and breakdown.
                  </p>
                  <button
                    onClick={() => setActiveTab('scan')}
                    className="px-4 py-2 bg-purple-600 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer mt-2"
                  >
                    Start Scanning Sheets
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {evaluationLogs
                    .filter(log => {
                      if (!searchReportQuery) return true;
                      const q = searchReportQuery.toLowerCase();
                      return log.studentName.toLowerCase().includes(q) || log.rollNo.includes(q) || log.fatherName.toLowerCase().includes(q);
                    })
                    .map((log, idx) => {
                      const initials = log.studentName
                        .split(' ')
                        .map(n => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase();

                      return (
                        <div
                          key={log.id}
                          onClick={() => setViewingReportStudentId(log.id)}
                          className="py-3 px-2 flex items-center justify-between hover:bg-purple-50/50 rounded-xl cursor-pointer transition-all group"
                        >
                          {/* Left: Avatar & Name */}
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-purple-100 text-purple-700 font-bold text-xs flex items-center justify-center border border-purple-200 shrink-0">
                              {initials || 'ST'}
                            </div>

                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 text-sm group-hover:text-purple-700 transition-colors">
                                  {log.studentName}
                                </span>
                                <span className="text-xs text-slate-500">
                                  S/o {log.fatherName}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 font-mono flex items-center gap-2 mt-0.5">
                                <span>Roll: <strong>{log.rollNo}</strong></span>
                                <span>•</span>
                                <span>Class: <strong>{log.currentClass}</strong></span>
                              </div>
                            </div>
                          </div>

                          {/* Right: Score & Status Badges */}
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-2 font-mono text-xs">
                              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-bold">
                                ✓ {log.correct}
                              </span>
                              <span className="bg-red-50 text-red-600 border border-red-200 px-2 py-0.5 rounded">
                                ✗ {log.wrong}
                              </span>
                              <span className="bg-slate-100 text-slate-600 border border-slate-200 px-2 py-0.5 rounded">
                                ⚪ {log.skipped}
                              </span>
                            </div>

                            <div className="text-right min-w-[70px]">
                              <div className="text-sm font-black font-mono text-slate-900">
                                Σ {log.obtainedMarks}.0
                              </div>
                              <div className="text-[10px] font-bold text-emerald-600">
                                {log.percentage.toFixed(0)}% • {log.grade}
                              </div>
                            </div>

                            <ChevronRight size={18} className="text-slate-400 group-hover:text-purple-600 group-hover:translate-x-0.5 transition-all" />
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          ) : (
            /* DETAILED STUDENT REPORT VIEW (EvalBee 0:42 - 0:51) */
            (() => {
              const currentIdx = evaluationLogs.findIndex(l => l.id === viewingReportStudentId);
              const report = evaluationLogs[currentIdx] || evaluationLogs[0];
              if (!report) return null;

              return (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-6 animate-in fade-in">
                  {/* Detailed Report Top Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setViewingReportStudentId(null)}
                        className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-all"
                        title="Back to Reports List"
                      >
                        <ArrowLeft size={16} />
                      </button>
                      <div>
                        <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                          <span>Roll No : {report.rollNo}</span>
                          <span className="bg-purple-100 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded font-mono">
                            {report.currentClass}
                          </span>
                        </h2>
                        <p className="text-xs text-slate-500">
                          {report.studentName} S/o {report.fatherName}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => window.print()}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        <Printer size={14} />
                        <span>Print</span>
                      </button>

                      <button
                        onClick={() => {
                          if (window.confirm(`Delete report for Roll #${report.rollNo}?`)) {
                            setEvaluationLogs(prev => {
                              const next = prev.filter(l => l.id !== report.id);
                              localStorage.setItem('omr_evaluation_logs', JSON.stringify(next));
                              return next;
                            });
                            setViewingReportStudentId(null);
                          }
                        }}
                        className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-xl border border-red-200 cursor-pointer"
                        title="Delete Report"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Summary Marks Table (EvalBee 0:43) */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border border-slate-200 rounded-xl overflow-hidden">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                        <tr>
                          <th className="p-2.5">Marks</th>
                          <th className="p-2.5 text-center">Percentage</th>
                          <th className="p-2.5 text-center">Grade</th>
                          <th className="p-2.5 text-center">Correct</th>
                          <th className="p-2.5 text-center">Wrong</th>
                          <th className="p-2.5 text-center">Skipped</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono text-xs">
                        <tr>
                          <td className="p-2.5 font-bold text-slate-900 text-sm">
                            {report.obtainedMarks} / {report.totalMarks}
                          </td>
                          <td className="p-2.5 text-center font-bold text-emerald-600">
                            {report.percentage.toFixed(1)}%
                          </td>
                          <td className="p-2.5 text-center font-bold">
                            {report.grade}
                          </td>
                          <td className="p-2.5 text-center font-bold text-emerald-700">
                            {report.correct}
                          </td>
                          <td className="p-2.5 text-center font-bold text-red-600">
                            {report.wrong}
                          </td>
                          <td className="p-2.5 text-center text-slate-500">
                            {report.skipped}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Scanned Image with Visual Overlay */}
                  {report.scannedImage && (
                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                      <h4 className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                        <Sparkles size={14} />
                        <span>Scanned Sheet with Evaluated Bubbles</span>
                      </h4>
                      <OMRVisualOverlay
                        imageSrc={report.scannedImage}
                        totalQuestions={report.totalQuestions}
                        optionsCount={optionsCount}
                        columnsCount={printableColumns.length}
                        answerKey={answerKey}
                        questionResults={(() => {
                          const evaluated = evaluateAnswersAgainstKey(
                            report.answers || {},
                            report.totalQuestions,
                            subjectSections,
                            answerKey,
                            optionsCount,
                            negativeMarks
                          );
                          return evaluated.questionResults;
                        })()}
                        detectedRollNo={report.rollNo}
                      />
                    </div>
                  )}

                  {/* Subject-Wise Performance Table */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                      Subject Performance Breakdown
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(report.subjectScores || []).map(s => (
                        <div key={s.sectionId} className="bg-slate-50 border border-slate-200 p-2.5 rounded-xl">
                          <div className="flex justify-between items-center text-xs font-bold text-slate-800">
                            <span>{s.name}</span>
                            <span className="font-mono text-[10px] text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded">{s.code}</span>
                          </div>
                          <div className="flex justify-between items-baseline font-mono text-xs mt-1">
                            <span className="font-black text-slate-900">{s.obtainedMarks}/{s.totalMarks}</span>
                            <span className="text-emerald-600 font-bold">{s.percentage.toFixed(0)}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Detailed Question Matrix Table (EvalBee 0:45) */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                      Question-by-Question Matrix ({report.totalQuestions} Qs)
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                      {Array.from({ length: report.totalQuestions }).map((_, idx) => {
                        const q = idx + 1;
                        const rawAns = report.answers ? (report.answers[q] ?? (report.answers as any)[String(q)]) : '';
                        const studentChoice = normalizeOptionLabel(rawAns, optionsCount) || 'SKIPPED';
                        const key = normalizeOptionLabel(answerKey[q] ?? (answerKey as any)[String(q)], optionsCount);
                        const isSkip = studentChoice === 'SKIPPED' || !studentChoice;
                        const isDouble = studentChoice === 'DOUBLE';
                        const isUncertain = studentChoice === 'UNCERTAIN';
                        const isRight = Boolean(key && !isSkip && !isDouble && !isUncertain && studentChoice === key);

                        return (
                          <div
                            key={q}
                            className={`p-2 rounded-lg border text-center text-xs font-mono flex flex-col justify-between ${
                              isSkip
                                ? 'bg-slate-100 border-slate-300 text-slate-600'
                                : isRight
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                                : isDouble
                                ? 'bg-purple-50 border-purple-300 text-purple-900'
                                : isUncertain
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-red-50 border-red-300 text-red-900 font-bold'
                            }`}
                          >
                            <div className="flex justify-between text-[10px] text-slate-500 border-b border-slate-200 pb-0.5">
                              <span>Q{q}</span>
                              <span>Key:{key || '—'}</span>
                            </div>
                            <div className="my-1 text-sm font-black">
                              {isSkip ? '—' : isDouble ? '⚏' : isUncertain ? '?' : studentChoice}
                            </div>
                            <div className="text-[9px]">
                              {!key ? 'No Key' : isRight ? '✓ +1' : isSkip ? '0' : negativeMarks > 0 && !isUncertain ? `✗ -${negativeMarks}` : '✗ 0'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bottom Navigator (EvalBee 0:49) */}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                    <button
                      onClick={() => {
                        if (currentIdx > 0) {
                          setViewingReportStudentId(evaluationLogs[currentIdx - 1].id);
                        }
                      }}
                      disabled={currentIdx === 0}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
                    >
                      ← Previous Student
                    </button>

                    <div className="text-xs font-mono font-bold text-slate-600">
                      Report {currentIdx + 1} of {evaluationLogs.length}
                    </div>

                    <button
                      onClick={() => {
                        if (currentIdx < evaluationLogs.length - 1) {
                          setViewingReportStudentId(evaluationLogs[currentIdx + 1].id);
                        }
                      }}
                      disabled={currentIdx >= evaluationLogs.length - 1}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
                    >
                      Next Student →
                    </button>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: SUBJECT-WISE MASTER ANSWER KEY MATRIX */}
      {/* ========================================================================= */}
      {activeTab === 'answer_key' && (
        <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Sparkles className="text-indigo-600" size={20} />
                <span>Multi-Subject Master Answer Key Matrix ({totalQuestions} Questions)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Set correct answers (A, B, C, D) for each subject section. The scanner matches detected student marks with this key.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowPasteKeyModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold shadow-xs cursor-pointer transition-all"
                title="Paste answer key text string"
              >
                <ClipboardCheck size={15} />
                <span>Quick Paste Text Key</span>
              </button>

              <button
                onClick={handleSaveCurrentExam}
                className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer transition-all"
              >
                <Check size={15} />
                <span>Save Master Key to Exam</span>
              </button>
            </div>
          </div>

          {/* QUICK PASTE ANSWER KEY MODAL */}
          {showPasteKeyModal && (
            <div className="p-4 bg-purple-50/60 border-2 border-purple-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-xs text-purple-900 flex items-center gap-1.5">
                  <ClipboardCheck size={15} className="text-purple-600" />
                  <span>Paste Raw Answer Key String</span>
                </h4>
                <button
                  onClick={() => setShowPasteKeyModal(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <p className="text-[11px] text-slate-600">
                Paste your answer key in any format, e.g. <code className="bg-purple-100 px-1 py-0.5 rounded font-mono">1:A 2:B 3:C</code> or just a plain sequence like <code className="bg-purple-100 px-1 py-0.5 rounded font-mono">ABCDABCD...</code>:
              </p>

              <textarea
                value={pasteKeyText}
                onChange={(e) => setPasteKeyText(e.target.value)}
                placeholder="1:A 2:B 3:C 4:D 5:A... or ABCDABCDABCD..."
                rows={3}
                className="w-full bg-white border border-purple-300 rounded-lg p-2.5 text-xs font-mono focus:ring-2 focus:ring-purple-500"
              />

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowPasteKeyModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleParsePastedAnswerKey}
                  className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Import & Apply to Master Key
                </button>
              </div>
            </div>
          )}

          {/* Subject-Wise Answer Key Cards */}
          <div className="space-y-6">
            {sectionRanges.map((sec, secIdx) => {
              const opts = optionsCount === 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];

              return (
                <div key={sec.id} className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                  {/* Subject Section Header & Quick Fill */}
                  <div className="bg-slate-900 text-white p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="bg-indigo-500 text-white px-2 py-0.5 rounded font-mono font-bold text-xs">
                        Section {String.fromCharCode(65 + secIdx)}
                      </span>
                      <span className="font-bold text-sm">
                        {sec.name} {sec.sindhiName ? `(${sec.sindhiName})` : ''}
                      </span>
                      <span className="text-slate-400 font-mono text-xs">
                        • Q{sec.startQ} to Q{sec.endQ} ({sec.questionCount} Questions)
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-300 text-[11px] mr-1">Quick Fill {sec.code}:</span>
                      {opts.map(opt => (
                        <button
                          key={opt}
                          onClick={() => handleSetSectionKeys(sec.startQ, sec.endQ, opt)}
                          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-mono font-bold text-[10.5px] border border-slate-700"
                        >
                          All {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Question Key Grid */}
                  <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-5 gap-2.5">
                    {Array.from({ length: sec.questionCount }).map((__, rowIdx) => {
                      const qNum = sec.startQ + rowIdx;
                      const currentVal = normalizeOptionLabel(answerKey[qNum] ?? (answerKey as any)[String(qNum)], optionsCount) || '';

                      return (
                        <div
                          key={qNum}
                          className={`p-2 rounded-lg border shadow-2xs flex items-center justify-between ${
                            currentVal ? 'bg-white border-slate-200' : 'bg-amber-50 border-amber-300'
                          }`}
                        >
                          <span className="font-mono font-black text-slate-800 text-xs">
                            Q{String(qNum).padStart(2, '0')}:
                          </span>

                          <div className="flex items-center gap-1">
                            {opts.map(opt => (
                              <button
                                key={opt}
                                onClick={() => {
                                  const updated = { ...answerKey, [qNum]: opt };
                                  saveAnswerKey(updated, true);
                                }}
                                className={`w-6 h-6 rounded-full font-mono text-xs font-black transition-all cursor-pointer ${
                                  currentVal === opt
                                    ? 'bg-indigo-600 text-white shadow-2xs scale-105'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
};

const DEFAULT_SUBJECTS_SECTIONS_INIT: OMRSubjectSection[] = [
  { id: 'sec-1', name: 'Mathematics', sindhiName: 'رياضي', code: 'MATH', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-math' },
  { id: 'sec-2', name: 'English', sindhiName: 'انگريزي', code: 'ENG', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-eng' },
  { id: 'sec-3', name: 'General Science', sindhiName: 'سائنس', code: 'SCI', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-sci' },
  { id: 'sec-4', name: 'Sindhi', sindhiName: 'سنڌي', code: 'SND', questionCount: 25, marksPerQuestion: 1, mcqSubjectId: 'sub-sindhi' }
];
