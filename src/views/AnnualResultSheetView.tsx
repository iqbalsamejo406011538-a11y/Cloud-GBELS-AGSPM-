import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  AnnualResultStudent,
  DEFAULT_ANNUAL_RESULT_STUDENTS,
  RESULT_CLASSES,
  calculateClassSummary,
  recalculateAllStudentMetrics,
  generateRandomMarksForSpecificSubjects,
  mapEnrolledStudentsToAnnualResults,
  SubjectMarks
} from '../data/annualResultDefaultData';
import { Student, InstitutionalSettings, Teacher, DigitalArchiveEntry } from '../types';
import { SchoolLogo } from '../components/SchoolLogo';
import { createArchiveEntry } from '../lib/archiveService';
import { CLOUD_CONFIG_UPDATED_EVENT, syncSharedConfigDoc } from '../lib/firestoreSync';
import {
  Printer,
  Sparkles,
  RefreshCw,
  Download,
  Edit3,
  Search,
  Filter,
  CheckCircle,
  Layers,
  BookOpen,
  X,
  CheckSquare,
  Square,
  Users,
  Check,
  UserCheck,
  Archive
} from 'lucide-react';

interface AnnualResultSheetViewProps {
  settings: InstitutionalSettings;
  studentsList: Student[];
  teachersList?: Teacher[];
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entries: DigitalArchiveEntry | DigitalArchiveEntry[]) => void;
}

const ALL_SUBJECT_KEYS: { key: keyof SubjectMarks; label: string; primary: boolean; senior: boolean }[] = [
  { key: 'english', label: 'English', primary: true, senior: true },
  { key: 'mathematics', label: 'Mathematics', primary: true, senior: true },
  { key: 'science', label: 'General Science', primary: true, senior: true },
  { key: 'sindhi', label: 'Sindhi (Mother Tongue)', primary: true, senior: true },
  { key: 'socialStudy', label: 'Social Study / Pak Studies', primary: true, senior: true },
  { key: 'islamiyat', label: 'Islamiyat / Akhlaqiyat', primary: true, senior: true },
  { key: 'urdu', label: 'Urdu / Language', primary: false, senior: true },
  { key: 'computer', label: 'Computer Science', primary: false, senior: true },
  { key: 'arabic', label: 'Arabic / Drawing', primary: false, senior: true }
];

export const AnnualResultSheetView: React.FC<AnnualResultSheetViewProps> = ({
  settings,
  studentsList,
  teachersList = [],
  archive = [],
  onSaveArchive,
  onAutoArchive
}) => {
  // Data Source mode: auto from app enrolled students (default) or archive PDF sample
  const [dataSource, setDataSource] = useState<'app_enrolled' | 'pdf_189'>('app_enrolled');

  // State for result students (persisted in local storage)
  const [resultStudents, setResultStudents] = useState<AnnualResultStudent[]>(() => {
    try {
      const saved = localStorage.getItem('annual_result_students_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }

    // Auto load currently enrolled students from app if available
    if (studentsList && studentsList.length > 0) {
      return mapEnrolledStudentsToAnnualResults(studentsList, []);
    }
    return DEFAULT_ANNUAL_RESULT_STUDENTS;
  });

  // Auto-synchronize when app enrolled students list loads or updates
  useEffect(() => {
    if (dataSource === 'app_enrolled' && studentsList && studentsList.length > 0) {
      setResultStudents(prev => {
        return mapEnrolledStudentsToAnnualResults(studentsList, prev);
      });
    }
  }, [studentsList, dataSource]);

  const skipAnnualCloudPushRef = useRef(true);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      skipAnnualCloudPushRef.current = false;
    }, 400);

    const onCloudUpdate = () => {
      skipAnnualCloudPushRef.current = true;
      try {
        const saved = localStorage.getItem('annual_result_students_v2');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setResultStudents(parsed);
          }
        }
      } catch {}
      setTimeout(() => {
        skipAnnualCloudPushRef.current = false;
      }, 250);
    };

    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    };
  }, []);

  // Persist to local storage & Cloud Firestore
  useEffect(() => {
    try {
      localStorage.setItem('annual_result_students_v2', JSON.stringify(resultStudents));
    } catch {
      // Ignore
    }
    if (skipAnnualCloudPushRef.current) return;
    const timer = setTimeout(() => {
      syncSharedConfigDoc('annual_result_students', 'exams', {
        items: resultStudents,
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [resultStudents]);

  // Active view tab & filters
  const [activeTab, setActiveTab] = useState<'gazette' | 'cover' | 'class_view' | 'editor'>('gazette');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Pagination Configuration for Landscape Print (Default 11 rows for 100% no-cut fit with space for signature)
  const [rowsPerPage, setRowsPerPage] = useState<number>(11);
  const [pageLayoutMode, setPageLayoutMode] = useState<'continuous' | 'class_wise'>('continuous');

  // Bulk Generator State
  const [generatorTargetClass, setGeneratorTargetClass] = useState<string>('ALL_EVALUATION');
  const [selectedSubjects, setSelectedSubjects] = useState<(keyof SubjectMarks)[]>([
    'english',
    'mathematics',
    'science',
    'sindhi',
    'socialStudy',
    'islamiyat'
  ]);
  const [minMarksRange, setMinMarksRange] = useState<number>(50);
  const [maxMarksRange, setMaxMarksRange] = useState<number>(90);
  const [showRangeModal, setShowRangeModal] = useState<boolean>(false);
  const [generatorToast, setGeneratorToast] = useState<string | null>(null);

  // Edit Single Student Modal
  const [editingStudent, setEditingStudent] = useState<AnnualResultStudent | null>(null);

  // Examination header configuration
  const [examSession] = useState<string>(settings.academicYear || '2025-26');
  const [examTitle] = useState<string>('LOCAL ANNUAL EXAMINATION 2025-26');
  const [preparedByName, setPreparedByName] = useState<string>('Muhammad Rahim');
  const [checkedByName, setCheckedByName] = useState<string>('Amir Hassan');
  const [headMasterName, setHeadMasterName] = useState<string>(settings.headmasterName || 'Iqbal Ahmed Samejo');

  // Summary statistics for Cover Page
  const summaryStats = useMemo(() => {
    return calculateClassSummary(resultStudents);
  }, [resultStudents]);

  // Filtered students for Editor and Class-view
  const displayedStudents = useMemo(() => {
    return resultStudents.filter(s => {
      const matchesClass = selectedClassFilter === 'ALL' || s.studentClass === selectedClassFilter;
      const matchesSearch =
        searchTerm.trim() === '' ||
        s.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.fatherName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.grNo.includes(searchTerm) ||
        s.seatNo.includes(searchTerm);
      return matchesClass && matchesSearch;
    });
  }, [resultStudents, selectedClassFilter, searchTerm]);

  // Intelligent Landscape Pagination Chunking
  const gazettePages = useMemo(() => {
    const pages: AnnualResultStudent[][] = [];
    const targetPool =
      selectedClassFilter === 'ALL'
        ? resultStudents
        : resultStudents.filter(s => s.studentClass === selectedClassFilter);

    if (pageLayoutMode === 'continuous' && selectedClassFilter === 'ALL') {
      // Continuous chunking
      for (let i = 0; i < targetPool.length; i += rowsPerPage) {
        pages.push(targetPool.slice(i, i + rowsPerPage));
      }
    } else {
      // Class-wise chunking
      RESULT_CLASSES.forEach(cls => {
        const classStudents = targetPool.filter(s => s.studentClass === cls);
        if (classStudents.length === 0) return;

        for (let i = 0; i < classStudents.length; i += rowsPerPage) {
          pages.push(classStudents.slice(i, i + rowsPerPage));
        }
      });
    }

    if (pages.length === 0 && targetPool.length > 0) {
      for (let i = 0; i < targetPool.length; i += rowsPerPage) {
        pages.push(targetPool.slice(i, i + rowsPerPage));
      }
    }

    return pages;
  }, [resultStudents, selectedClassFilter, rowsPerPage, pageLayoutMode]);

  // Handle Bulk Marks Generation for Selected Class & Subjects
  const handleApplyRandomRange = () => {
    if (selectedSubjects.length === 0) {
      alert('Please select at least one subject to generate marks.');
      return;
    }

    const updated = generateRandomMarksForSpecificSubjects(
      resultStudents,
      generatorTargetClass,
      selectedSubjects,
      minMarksRange,
      maxMarksRange
    );

    const affectedCount = updated.filter(s =>
      generatorTargetClass === 'ALL'
        ? true
        : generatorTargetClass === 'ALL_EVALUATION'
        ? ['Class-IV', 'Class-V', 'Class-VI', 'Class-VII', 'Class-VIII'].includes(s.studentClass)
        : s.studentClass === generatorTargetClass
    ).length;

    setResultStudents(updated);
    setShowRangeModal(false);
    setGeneratorToast(
      `✓ Generated marks (${minMarksRange}-${maxMarksRange}) for ${affectedCount} students in ${generatorTargetClass} across ${selectedSubjects.length} subject(s)!`
    );
    setTimeout(() => setGeneratorToast(null), 5000);
  };

  // Toggle subject selection in generator
  const toggleSubject = (subjKey: keyof SubjectMarks) => {
    setSelectedSubjects(prev =>
      prev.includes(subjKey) ? prev.filter(k => k !== subjKey) : [...prev, subjKey]
    );
  };

  const selectAllSubjects = () => {
    setSelectedSubjects(ALL_SUBJECT_KEYS.map(s => s.key));
  };

  const selectPrimarySubjects = () => {
    setSelectedSubjects(ALL_SUBJECT_KEYS.filter(s => s.primary).map(s => s.key));
  };

  const clearAllSubjects = () => {
    setSelectedSubjects([]);
  };

  // Switch to App Enrolled Students
  const handleLoadAppEnrolled = () => {
    setDataSource('app_enrolled');
    if (studentsList && studentsList.length > 0) {
      const mapped = mapEnrolledStudentsToAnnualResults(studentsList, resultStudents);
      setResultStudents(mapped);
      setGeneratorToast(`✓ Loaded ${mapped.length} enrolled students from app database.`);
      setTimeout(() => setGeneratorToast(null), 4000);
    } else {
      alert('No enrolled students found in app database.');
    }
  };

  // Reset to default authentic 189 students sample from PDF
  const handleResetTo189PDF = () => {
    if (window.confirm('Do you want to load the 189-student PDF sample dataset?')) {
      setDataSource('pdf_189');
      setResultStudents(DEFAULT_ANNUAL_RESULT_STUDENTS);
      setGeneratorToast('✓ Loaded official 189-student PDF archive dataset.');
      setTimeout(() => setGeneratorToast(null), 4000);
    }
  };

  // Quick inline update for marks
  const handleInlineMarksChange = (studentId: string, subjectKey: keyof SubjectMarks, valueStr: string) => {
    const val = valueStr.trim() === '' ? null : Number(valueStr);
    const updated = resultStudents.map(s => {
      if (s.id !== studentId) return s;
      return {
        ...s,
        marks: {
          ...s.marks,
          [subjectKey]: val
        },
        isPolicyPromotion: false
      };
    });
    setResultStudents(recalculateAllStudentMetrics(updated));
  };

  // Save modal edit
  const handleSaveModalStudent = () => {
    if (!editingStudent) return;
    const updated = resultStudents.map(s => (s.id === editingStudent.id ? editingStudent : s));
    setResultStudents(recalculateAllStudentMetrics(updated));
    setEditingStudent(null);
  };

  // Export to CSV
  const handleExportCSV = () => {
    const headers = [
      'S NO.',
      'GR NO',
      'SEAT NO',
      'STUDENT NAME',
      'FATHER NAME',
      'GENDER',
      'CLASS',
      'ENGLISH',
      'MATHS',
      'SCIENCE',
      'SINDHI',
      'SOCIAL STUDY',
      'URDU',
      'ISLAMIYAT',
      'COMPUTER',
      'ARABIC',
      'TOTAL MARKS',
      'OBTAIN MARKS',
      'PERCENTAGE',
      'RANK',
      'REMARKS'
    ];

    const rows = resultStudents.map(s => [
      s.sNo,
      `"${s.grNo}"`,
      `"${s.seatNo}"`,
      `"${s.studentName}"`,
      `"${s.fatherName}"`,
      s.gender,
      s.studentClass,
      s.marks.english ?? '-',
      s.marks.mathematics ?? '-',
      s.marks.science ?? '-',
      s.marks.sindhi ?? '-',
      s.marks.socialStudy ?? '-',
      s.marks.urdu ?? '-',
      s.marks.islamiyat ?? '-',
      s.marks.computer ?? '-',
      s.marks.arabic ?? '-',
      s.totalMarks ?? '-',
      s.obtainMarks ?? '-',
      s.percentage !== null ? `${s.percentage}%` : '-',
      s.rank,
      `"${s.remarks}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Annual_Result_Gazette_${examSession.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleArchiveGazette = (showToast = true) => {
    try {
      const container = document.getElementById('annual-result-gazette-print-root');
      const htmlContent = container ? container.outerHTML : '';
      const entry = createArchiveEntry({
        title: `Annual Result Gazette - ${examSession} (${selectedClassFilter === 'ALL' ? 'All Classes' : selectedClassFilter})`,
        category: 'Result',
        fileName: `Annual_Result_Gazette_${examSession.replace(/[^a-zA-Z0-9_-]/g, '_')}_${selectedClassFilter}.html`,
        htmlContent,
        metadata: {
          session: examSession,
          class: selectedClassFilter,
          date: new Date().toISOString().split('T')[0],
          totalStudents: resultStudents.length,
          academicYear: settings.academicYear
        }
      });
      if (onAutoArchive) {
        onAutoArchive(entry);
      } else if (onSaveArchive) {
        onSaveArchive([entry, ...archive]);
      }
      if (showToast) {
        setGeneratorToast('✓ Annual Result Gazette auto-saved to Digital Archive Vault!');
        setTimeout(() => setGeneratorToast(null), 4000);
      }
    } catch (e) {
      console.warn('Auto archiving failed', e);
    }
  };

  const handlePrint = () => {
    handleArchiveGazette(false);
    window.print();
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 p-2 sm:p-4 md:p-6 print:p-0 print:bg-white print:text-black font-sans">
      {/* ========================================================================= */}
      {/* GLOBAL PRINT STYLES FOR EXACT A4 LANDSCAPE EDGE-TO-EDGE FIT */}
      {/* ========================================================================= */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape !important;
            margin: 0mm !important;
          }
          html, body {
            width: 297mm !important;
            height: 210mm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            font-weight: 800 !important;
          }
          .gazette-landscape-page {
            width: 297mm !important;
            height: 210mm !important;
            max-height: 210mm !important;
            min-height: 210mm !important;
            page-break-after: always !important;
            break-after: page !important;
            box-sizing: border-box !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            padding: 3.5mm 5mm 2.5mm 5mm !important;
            margin: 0 !important;
            overflow: hidden !important;
          }
          .gazette-landscape-page:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
            font-size: 11px !important;
            line-height: 1.25 !important;
          }
          th {
            border: 1.5px solid #000000 !important;
            padding: 5px 3px !important;
            font-size: 11px !important;
            font-weight: 900 !important;
            color: #000000 !important;
            background-color: #e2e8f0 !important;
          }
          td {
            border: 1.5px solid #000000 !important;
            padding: 5px 3.5px !important;
            font-size: 11px !important;
            font-weight: 800 !important;
            color: #000000 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* ========================================================================= */}
      {/* 1. TOP CONTROL BAR (HIDDEN IN PRINT) */}
      {/* ========================================================================= */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 mb-6 shadow-2xl print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Title & Info */}
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-600 via-amber-700 to-amber-900 flex items-center justify-center text-white shadow-lg shadow-amber-600/25 shrink-0 border border-amber-500/40">
              <SchoolLogo size={36} schoolNameText={settings.schoolName} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide">
                  Annual Result Gazette &amp; Tabulation Sheet
                </h1>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  Certificate Header
                </span>
                <span className="bg-blue-500/20 text-blue-300 border border-blue-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                  Landscape Edge-to-Edge Print
                </span>
                {dataSource === 'app_enrolled' ? (
                  <span className="bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    Live App Students ({resultStudents.length})
                  </span>
                ) : (
                  <span className="bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    PDF 189 Archive Sample
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Official Institutional Header • Full Landscape Width &amp; Height • Crisp Font &amp; Balanced Signatures
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Primary Action: Class & Multi-Subject Range Randomizer */}
            <button
              onClick={() => setShowRangeModal(true)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-black flex items-center gap-2 shadow-lg shadow-indigo-600/30 hover:scale-[1.02] transition-all cursor-pointer"
              title="Select Class, Multi-Select Subjects & Fill Marks in Range (e.g. 50 to 90)"
            >
              <Sparkles className="w-4 h-4 text-yellow-300 animate-pulse" />
              <span>Enter Marks by Class &amp; Range (50-90)</span>
            </button>

            {/* Sync App Students */}
            <button
              onClick={handleLoadAppEnrolled}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                dataSource === 'app_enrolled'
                  ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-600/60'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }`}
              title="Auto sync from active students enrolled in app"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
              <span>App Enrolled Students</span>
            </button>

            {/* Load 189 PDF Dataset */}
            <button
              onClick={handleResetTo189PDF}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                dataSource === 'pdf_189'
                  ? 'bg-purple-950/80 text-purple-300 border border-purple-600/60'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }`}
              title="Load the 189 students sample dataset from the PDF"
            >
              <Layers className="w-3.5 h-3.5 text-purple-400" />
              <span>189 PDF Sample</span>
            </button>

            {/* Export CSV */}
            <button
              onClick={handleExportCSV}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export CSV</span>
            </button>

            {/* Archive to Vault */}
            <button
              onClick={() => handleArchiveGazette(true)}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 shadow-lg shadow-indigo-600/30 hover:scale-[1.02] transition-all cursor-pointer"
              title="Save this Annual Result Gazette to Digital Archive Vault"
            >
              <Archive className="w-4 h-4" />
              <span>Archive to Vault</span>
            </button>

            {/* Print Gazette */}
            <button
              onClick={handlePrint}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-2 shadow-lg shadow-emerald-600/30 hover:scale-[1.02] transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Landscape Gazette</span>
            </button>
          </div>
        </div>

        {/* Toast Alert */}
        {generatorToast && (
          <div className="mt-3 p-2.5 bg-emerald-950/90 border border-emerald-600/80 text-emerald-200 text-xs font-bold rounded-xl flex items-center gap-2 animate-fadeIn">
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{generatorToast}</span>
          </div>
        )}

        {/* View Tabs Bar & Print Density Controls */}
        <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveTab('gazette')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'gazette'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Full Gazette ({gazettePages.length + 1} Landscape Pages)</span>
            </button>

            <button
              onClick={() => setActiveTab('cover')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'cover'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Cover &amp; Summary (Page 1)</span>
            </button>

            <button
              onClick={() => setActiveTab('class_view')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'class_view'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Class-Wise View</span>
            </button>

            <button
              onClick={() => setActiveTab('editor')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'editor'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Live Table Marks Editor</span>
            </button>
          </div>

          {/* Print Layout & Page Density Controls */}
          <div className="flex flex-wrap items-center gap-3 text-xs bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800">
            {/* Rows per page selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Rows / Page:</span>
              <select
                value={rowsPerPage}
                onChange={e => setRowsPerPage(Number(e.target.value))}
                className="bg-slate-950 text-white font-mono font-bold text-xs px-2 py-0.5 rounded border border-slate-700 focus:outline-hidden"
              >
                <option value={10}>10 Rows (Spacious - Big Signature Gap)</option>
                <option value={11}>11 Rows (Recommended Perfect Fit - No Cut)</option>
                <option value={12}>12 Rows (Standard Fit)</option>
                <option value={13}>13 Rows (Compact Fit)</option>
              </select>
            </div>

            <span className="text-slate-700">•</span>

            {/* Continuous vs Class-wise flow */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Layout:</span>
              <select
                value={pageLayoutMode}
                onChange={e => setPageLayoutMode(e.target.value as any)}
                className="bg-slate-950 text-white font-bold text-xs px-2 py-0.5 rounded border border-slate-700 focus:outline-hidden"
              >
                <option value="continuous">Continuous (Full Pages)</option>
                <option value="class_wise">Separate by Class</option>
              </select>
            </div>

            <span className="text-slate-700">•</span>

            <span className="text-slate-400">Total: <strong className="text-white font-mono">{summaryStats.grandTotal}</strong></span>
            <span className="text-blue-400">B: <strong className="font-mono">{summaryStats.totalBoys}</strong></span>
            <span className="text-pink-400">G: <strong className="font-mono">{summaryStats.totalGirls}</strong></span>
          </div>
        </div>

        {/* Signature Names Selection & Customization Panel */}
        <div className="mt-4 pt-4 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Prepared By Option */}
          <div className="bg-slate-900/40 border border-slate-800 p-3 rounded-xl space-y-1.5">
            <label className="text-slate-300 font-bold text-xs flex items-center gap-1 uppercase tracking-wider">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
              Prepared By Staff / PST
            </label>
            <div className="space-y-1.5">
              {teachersList && teachersList.length > 0 && (
                <select
                  value={teachersList.some(t => t.name === preparedByName) ? preparedByName : ""}
                  onChange={(e) => {
                    if (e.target.value) setPreparedByName(e.target.value);
                  }}
                  className="w-full bg-slate-950 text-slate-300 text-xs px-2.5 py-1.5 rounded-lg border border-slate-800 focus:outline-hidden"
                >
                  <option value="">-- Select from Staff --</option>
                  {teachersList.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name} ({t.designation})
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                placeholder="Prepared By Name..."
                value={preparedByName}
                onChange={(e) => setPreparedByName(e.target.value)}
                className="w-full bg-slate-950 text-white font-semibold text-xs px-2.5 py-1.5 rounded-lg border border-slate-700 focus:border-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Checked By Option */}
          <div className="bg-slate-900/40 border border-slate-800 p-3 rounded-xl space-y-1.5">
            <label className="text-slate-300 font-bold text-xs flex items-center gap-1 uppercase tracking-wider">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
              Checked By Staff / JEST
            </label>
            <div className="space-y-1.5">
              {teachersList && teachersList.length > 0 && (
                <select
                  value={teachersList.some(t => t.name === checkedByName) ? checkedByName : ""}
                  onChange={(e) => {
                    if (e.target.value) setCheckedByName(e.target.value);
                  }}
                  className="w-full bg-slate-950 text-slate-300 text-xs px-2.5 py-1.5 rounded-lg border border-slate-800 focus:outline-hidden"
                >
                  <option value="">-- Select from Staff --</option>
                  {teachersList.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name} ({t.designation})
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                placeholder="Checked By Name..."
                value={checkedByName}
                onChange={(e) => setCheckedByName(e.target.value)}
                className="w-full bg-slate-950 text-white font-semibold text-xs px-2.5 py-1.5 rounded-lg border border-slate-700 focus:border-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Head Master Option */}
          <div className="bg-slate-900/40 border border-slate-800 p-3 rounded-xl space-y-1.5">
            <label className="text-slate-300 font-bold text-xs flex items-center gap-1 uppercase tracking-wider">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
              Head Master / Incharge
            </label>
            <div className="space-y-1.5">
              {teachersList && teachersList.length > 0 && (
                <select
                  value={teachersList.some(t => t.name === headMasterName) ? headMasterName : ""}
                  onChange={(e) => {
                    if (e.target.value) setHeadMasterName(e.target.value);
                  }}
                  className="w-full bg-slate-950 text-slate-300 text-xs px-2.5 py-1.5 rounded-lg border border-slate-800 focus:outline-hidden"
                >
                  <option value="">-- Select from Staff --</option>
                  {teachersList.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name} ({t.designation})
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                placeholder="Head Master Name..."
                value={headMasterName}
                onChange={(e) => setHeadMasterName(e.target.value)}
                className="w-full bg-slate-950 text-white font-semibold text-xs px-2.5 py-1.5 rounded-lg border border-slate-700 focus:border-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. CLASS & MULTI-SUBJECT MARKS RANGE GENERATOR MODAL */}
      {/* ========================================================================= */}
      {showRangeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 sm:p-7 w-full max-w-2xl shadow-2xl text-slate-100 relative max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setShowRangeModal(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="flex items-center gap-3.5 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-purple-600/30 border border-purple-500/50 flex items-center justify-center text-purple-300 shrink-0">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black text-white">
                  Bulk Marks Entry by Class &amp; Subject Range
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Select a class, multi-select subjects, and specify min-max marks range (e.g. 50 to 90)
                </p>
              </div>
            </div>

            <div className="space-y-5 text-xs">
              {/* STEP 1: Target Class Selection */}
              <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-slate-200 font-bold text-xs flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] font-black">1</span>
                    Select Target Class
                  </label>
                  <span className="text-[11px] text-purple-400 font-mono">
                    {resultStudents.filter(s => generatorTargetClass === 'ALL' || s.studentClass === generatorTargetClass).length} Students in Scope
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setGeneratorTargetClass('ALL')}
                    className={`p-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      generatorTargetClass === 'ALL'
                        ? 'bg-purple-600 text-white border-purple-400 shadow-md shadow-purple-600/30'
                        : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    All Classes
                  </button>
                  <button
                    type="button"
                    onClick={() => setGeneratorTargetClass('ALL_EVALUATION')}
                    className={`p-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      generatorTargetClass === 'ALL_EVALUATION'
                        ? 'bg-purple-600 text-white border-purple-400 shadow-md shadow-purple-600/30'
                        : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    Class IV to VIII
                  </button>
                  {RESULT_CLASSES.map(cls => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => setGeneratorTargetClass(cls)}
                      className={`p-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        generatorTargetClass === cls
                          ? 'bg-purple-600 text-white border-purple-400 shadow-md shadow-purple-600/30'
                          : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {cls}
                    </button>
                  ))}
                </div>
              </div>

              {/* STEP 2: Multi-Select Subjects Matrix */}
              <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <label className="text-slate-200 font-bold text-xs flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] font-black">2</span>
                    Multi-Select Subjects ({selectedSubjects.length} selected)
                  </label>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectAllSubjects}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-purple-300 font-medium cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={selectPrimarySubjects}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-cyan-300 font-medium cursor-pointer"
                    >
                      Core 6
                    </button>
                    <button
                      type="button"
                      onClick={clearAllSubjects}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-400 font-medium cursor-pointer"
                    >
                      Deselect
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {ALL_SUBJECT_KEYS.map(subj => {
                    const isChecked = selectedSubjects.includes(subj.key);
                    return (
                      <div
                        key={subj.key}
                        onClick={() => toggleSubject(subj.key)}
                        className={`p-2.5 rounded-xl border flex items-center gap-2.5 cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-purple-900/40 border-purple-500/80 text-white shadow-xs'
                            : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-purple-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-600 shrink-0" />
                        )}
                        <span className="font-semibold text-xs">{subj.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* STEP 3: Min & Max Marks Range Controls */}
              <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                <label className="text-slate-200 font-bold text-xs flex items-center gap-1.5 mb-3">
                  <span className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] font-black">3</span>
                  Marks Range (Min &amp; Max)
                </label>

                <div className="grid grid-cols-2 gap-4 mb-3">
                  <div>
                    <label className="block text-slate-400 font-medium mb-1">Minimum Marks (From)</label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={minMarksRange}
                        onChange={e => setMinMarksRange(Number(e.target.value))}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-white font-mono text-base font-bold focus:border-purple-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-400 font-medium mb-1">Maximum Marks (To)</label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={maxMarksRange}
                        onChange={e => setMaxMarksRange(Number(e.target.value))}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-white font-mono text-base font-bold focus:border-purple-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
                  <span className="text-[11px] text-slate-400 font-semibold">Quick Presets:</span>
                  <button
                    type="button"
                    onClick={() => { setMinMarksRange(50); setMaxMarksRange(90); }}
                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg border border-purple-700/60 text-purple-300 text-[11px] font-mono cursor-pointer"
                  >
                    50 to 90 (Recommended)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMinMarksRange(60); setMaxMarksRange(95); }}
                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg border border-emerald-700/60 text-emerald-300 text-[11px] font-mono cursor-pointer"
                  >
                    60 to 95 (A+ / High)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMinMarksRange(40); setMaxMarksRange(85); }}
                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg border border-amber-700/60 text-amber-300 text-[11px] font-mono cursor-pointer"
                  >
                    40 to 85 (Standard)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMinMarksRange(33); setMaxMarksRange(75); }}
                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg border border-blue-700/60 text-blue-300 text-[11px] font-mono cursor-pointer"
                  >
                    33 to 75 (Pass Range)
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowRangeModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyRandomRange}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black flex items-center gap-2 shadow-lg shadow-purple-600/30 cursor-pointer hover:scale-[1.02] transition-all"
                >
                  <Sparkles className="w-4 h-4 text-yellow-300" />
                  <span>Apply Random Marks ({minMarksRange}–{maxMarksRange})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. EDIT SINGLE STUDENT MODAL */}
      {/* ========================================================================= */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 sm:p-7 w-full max-w-2xl shadow-2xl text-slate-100 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setEditingStudent(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="text-lg font-black text-white mb-1">
              Edit Student Result: {editingStudent.studentName}
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              GR#: {editingStudent.grNo} • Class: {editingStudent.studentClass} • Gender: {editingStudent.gender}
            </p>

            <div className="space-y-4 text-xs">
              {/* Basic Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Student Name</label>
                  <input
                    type="text"
                    value={editingStudent.studentName}
                    onChange={e => setEditingStudent({ ...editingStudent, studentName: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Father's Name</label>
                  <input
                    type="text"
                    value={editingStudent.fatherName}
                    onChange={e => setEditingStudent({ ...editingStudent, fatherName: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Seat / Roll No</label>
                  <input
                    type="text"
                    value={editingStudent.seatNo}
                    onChange={e => setEditingStudent({ ...editingStudent, seatNo: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              {/* Subject Marks Inputs */}
              <div>
                <label className="block text-slate-200 font-bold mb-2 text-sm border-b border-slate-800 pb-1">
                  Subject Marks (0 - 100)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {ALL_SUBJECT_KEYS.map(subj => (
                    <div key={subj.key}>
                      <label className="block text-slate-400 capitalize font-medium mb-1">
                        {subj.label}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editingStudent.marks[subj.key] ?? ''}
                        placeholder="-"
                        onChange={e => {
                          const val = e.target.value === '' ? null : Number(e.target.value);
                          setEditingStudent({
                            ...editingStudent,
                            marks: {
                              ...editingStudent.marks,
                              [subj.key]: val
                            },
                            isPolicyPromotion: false
                          });
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white font-mono text-center font-bold"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Custom Remarks */}
              <div>
                <label className="block text-slate-300 font-bold mb-1">Remarks</label>
                <input
                  type="text"
                  value={editingStudent.remarks}
                  onChange={e => setEditingStudent({ ...editingStudent, remarks: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              {/* Actions */}
              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveModalStudent}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                >
                  Save &amp; Recalculate
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. LIVE MARKS EDITOR TAB */}
      {/* ========================================================================= */}
      {activeTab === 'editor' && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 mb-6 shadow-2xl print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-black text-white">Live Student Marks Table Editor</h2>
              <span className="text-xs text-slate-400">
                Type directly into mark cells for instant recalculation of percentage and rank
              </span>
            </div>

            {/* Class Filter & Search */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedClassFilter}
                onChange={e => setSelectedClassFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-hidden"
              >
                <option value="ALL">All Classes ({resultStudents.length} Students)</option>
                {RESULT_CLASSES.map(cls => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Search name, GR#..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Tabular Editor */}
          <div className="overflow-x-auto border border-slate-800 rounded-xl max-h-[600px] overflow-y-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-900 text-slate-300 font-bold sticky top-0 z-20 border-b border-slate-800">
                <tr>
                  <th className="p-2.5 text-center w-10">S#</th>
                  <th className="p-2.5 w-14">GR#</th>
                  <th className="p-2.5 w-14">Seat#</th>
                  <th className="p-2.5 min-w-[140px]">Student Name</th>
                  <th className="p-2.5 min-w-[140px]">Father Name</th>
                  <th className="p-2.5 w-20">Class</th>
                  <th className="p-2.5 text-center w-14">Eng</th>
                  <th className="p-2.5 text-center w-14">Math</th>
                  <th className="p-2.5 text-center w-14">Sci</th>
                  <th className="p-2.5 text-center w-14">Sin</th>
                  <th className="p-2.5 text-center w-14">S.St</th>
                  <th className="p-2.5 text-center w-14">Isl</th>
                  <th className="p-2.5 text-center w-14">Comp</th>
                  <th className="p-2.5 text-center w-14">Arab</th>
                  <th className="p-2.5 text-center w-16 text-amber-400">Total</th>
                  <th className="p-2.5 text-center w-16 text-emerald-400">Obtain</th>
                  <th className="p-2.5 text-center w-16 text-cyan-400">%</th>
                  <th className="p-2.5 text-center w-14 text-yellow-400">Rank</th>
                  <th className="p-2.5 min-w-[160px]">Remarks</th>
                  <th className="p-2.5 text-center w-16">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-sans">
                {displayedStudents.map((std, idx) => (
                  <tr key={std.id} className="hover:bg-slate-900/60 transition-colors">
                    <td className="p-2.5 text-center text-slate-500 font-mono">{idx + 1}</td>
                    <td className="p-2.5 font-mono font-bold text-slate-200">{std.grNo}</td>
                    <td className="p-2.5 font-mono text-slate-400">{std.seatNo}</td>
                    <td className="p-2.5 font-bold text-white uppercase">{std.studentName}</td>
                    <td className="p-2.5 text-slate-300 uppercase">{std.fatherName}</td>
                    <td className="p-2.5 font-semibold text-amber-300">{std.studentClass}</td>

                    {/* Inline Subject Marks Cells */}
                    {(['english', 'mathematics', 'science', 'sindhi', 'socialStudy', 'islamiyat', 'computer', 'arabic'] as const).map(subj => {
                      const isSubjectApplicable =
                        ['Class-I', 'Class-II', 'Class-III'].includes(std.studentClass)
                          ? false
                          : ['computer', 'arabic'].includes(subj)
                          ? ['Class-VI', 'Class-VII', 'Class-VIII'].includes(std.studentClass)
                          : true;

                      if (!isSubjectApplicable) {
                        return (
                          <td key={subj} className="p-1 text-center text-slate-600 font-mono bg-slate-950/40">
                            -
                          </td>
                        );
                      }

                      return (
                        <td key={subj} className="p-1 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={std.marks[subj] ?? ''}
                            placeholder="-"
                            onChange={e => handleInlineMarksChange(std.id, subj, e.target.value)}
                            className="w-12 text-center bg-slate-900 border border-slate-700/80 rounded-md px-1 py-0.5 text-white font-mono text-xs focus:border-amber-500 focus:outline-hidden"
                          />
                        </td>
                      );
                    })}

                    <td className="p-2.5 text-center font-mono text-amber-300 font-bold">{std.totalMarks ?? '-'}</td>
                    <td className="p-2.5 text-center font-mono text-emerald-400 font-bold">{std.obtainMarks ?? '-'}</td>
                    <td className="p-2.5 text-center font-mono text-cyan-300 font-bold">
                      {std.percentage !== null ? `${std.percentage}%` : '-'}
                    </td>
                    <td className="p-2.5 text-center font-bold text-yellow-400">{std.rank}</td>
                    <td className="p-2.5 text-[11px] text-slate-300 italic">{std.remarks}</td>
                    <td className="p-2.5 text-center">
                      <button
                        onClick={() => setEditingStudent(std)}
                        className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-800 rounded-lg cursor-pointer"
                        title="Edit Student Details"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. PRINTABLE DOCUMENT WRAPPER (LANDSCAPE COVER + FULL GAZETTE PAGES) */}
      {/* ========================================================================= */}
      <div id="annual-result-gazette-print-root" className="w-full mx-auto space-y-8 print:space-y-0 print:m-0 print:w-full">
        {/* ----------------------------------------------------------------------- */}
        {/* PAGE 1: COVER PAGE / SUMMARY OF TOTAL STUDENTS (OFFICIAL CERTIFICATE HEADER) */}
        {/* ----------------------------------------------------------------------- */}
        {(activeTab === 'gazette' || activeTab === 'cover') && (
          <div
            id="result-sheet-cover-page"
            className="gazette-landscape-page bg-white text-slate-950 p-5 rounded-2xl shadow-2xl border-2 border-slate-900 print:border-none print:rounded-none print:shadow-none print:p-2 print:m-0"
          >
            {/* Inner Border Frame */}
            <div className="border-2 border-black p-4 h-full flex flex-col justify-between rounded-xl print:rounded-none print:border-2 print:p-3">
              {/* Top Header matching Certificate structure */}
              <div>
                <div className="flex items-start justify-between gap-3 pb-2.5 border-b-2 border-black">
                  {/* Left School Crest Logo */}
                  <div className="shrink-0 mt-0.5">
                    <SchoolLogo
                      size={80}
                      schoolNameText={settings.schoolName}
                      semisCodeText={`SEMIS CODE: ${settings.semisCode}`}
                    />
                  </div>

                  {/* Center Government & School Details - Exact Certificate Center Alignment */}
                  <div className="flex-1 text-center px-1">
                    <p className="text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-slate-900 leading-tight">
                      Government of Sindh • School Education &amp; Literacy Department
                    </p>
                    <h1 className="text-base sm:text-lg md:text-xl font-black uppercase tracking-tight text-slate-950 mt-0.5 font-serif leading-tight">
                      {settings.schoolName}
                    </h1>
                    {settings.sindhiUrduName && (
                      <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 font-sans leading-tight" dir="rtl">
                        {settings.sindhiUrduName}
                      </p>
                    )}
                    <p className="text-[10px] sm:text-[11px] text-slate-800 font-mono mt-0.5 font-semibold leading-tight">
                      SEMIS Code: <strong>{settings.semisCode}</strong>
                      {settings.unionCouncil && <> • UC: <strong>{settings.unionCouncil}</strong></>}
                      {settings.taluka && <> • Taluka: <strong>{settings.taluka.toUpperCase()}</strong></>}
                      {settings.district && <> • District: <strong>{settings.district.toUpperCase()}</strong></>}
                    </p>
                    {settings.helplineNumber && (
                      <p className="text-[9.5px] text-slate-600 font-mono mt-0.5 font-semibold">
                        Contact: <strong>{settings.helplineNumber}</strong>
                      </p>
                    )}
                  </div>

                  {/* Right Balance Area for Perfect Center Alignment */}
                  <div className="shrink-0 w-[60px] invisible" aria-hidden="true">
                    <div className="w-[60px] h-[60px]" />
                  </div>
                </div>

                {/* Main Exam Title Banner */}
                <div className="my-2.5 text-center bg-slate-100 border border-black py-1.5 px-4 rounded-lg">
                  <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-slate-950 font-serif">
                    {examTitle}
                  </h2>
                  <p className="text-xs font-bold text-slate-700 uppercase tracking-widest mt-0.5">
                    ACADEMIC SESSION: {examSession} • TABULATION REGISTER &amp; ENROLLMENT SUMMARY
                  </p>
                </div>
              </div>

              {/* Summary Table Matching Gazette Summary */}
              <div className="my-auto py-2">
                <h3 className="text-sm font-black uppercase tracking-wider text-center text-slate-900 mb-2.5 underline underline-offset-4">
                  CLASS-WISE STUDENT ENROLLMENT &amp; RESULT APPEARANCE
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-black text-center text-xs font-sans">
                    <thead>
                      <tr className="bg-slate-200 border-b border-black font-black uppercase tracking-wider text-slate-900">
                        <th className="border-r border-black p-2 w-16">S NO.</th>
                        <th className="border-r border-black p-2 text-left pl-6">CLASS</th>
                        <th className="border-r border-black p-2 w-32 text-center">BOYS</th>
                        <th className="border-r border-black p-2 w-32 text-center">GIRLS</th>
                        <th className="p-2 w-36 text-center bg-slate-300">TOTAL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black font-bold">
                      {summaryStats.classSummaries.map((item, idx) => (
                        <tr key={item.className} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                          <td className="border-r border-black p-1.5 font-mono text-sm">{item.sNo}</td>
                          <td className="border-r border-black p-1.5 text-left pl-6 uppercase font-extrabold text-slate-950 text-sm">
                            {item.className}
                          </td>
                          <td className="border-r border-black p-1.5 font-mono text-slate-900 text-sm">{item.boys}</td>
                          <td className="border-r border-black p-1.5 font-mono text-slate-900 text-sm">{item.girls}</td>
                          <td className="p-1.5 font-mono font-black text-slate-950 bg-slate-100 text-sm">{item.total}</td>
                        </tr>
                      ))}
                      {/* Grand Total Row */}
                      <tr className="bg-slate-300 border-t-2 border-black font-black text-slate-950 text-sm sm:text-base">
                        <td className="border-r border-black p-2.5" colSpan={2}>
                          GRAND TOTAL ENROLLMENT
                        </td>
                        <td className="border-r border-black p-2.5 font-mono">{summaryStats.totalBoys}</td>
                        <td className="border-r border-black p-2.5 font-mono">{summaryStats.totalGirls}</td>
                        <td className="p-2.5 font-mono bg-slate-400 text-slate-950">{summaryStats.grandTotal}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Bottom Signatures Box at Bottom Edge with Room for Physical Pen Signatures & Stamp */}
              <div className="mt-auto pt-2">
                <div className="grid grid-cols-3 gap-6 text-center font-bold text-xs text-black uppercase">
                  <div>
                    <div className="h-8 border-b border-dashed border-black mx-4 mb-1 flex items-end justify-center pb-0.5">
                      <span className="font-serif italic text-xs text-slate-800">{preparedByName}</span>
                    </div>
                    <p className="font-black text-[11px] leading-tight">PREPARED BY</p>
                    <p className="text-[9px] text-slate-700 font-normal leading-tight">Exam Incharge / PST</p>
                  </div>
                  <div>
                    <div className="h-8 border-b border-dashed border-black mx-4 mb-1 flex items-end justify-center pb-0.5">
                      <span className="font-serif italic text-xs text-slate-800">{checkedByName}</span>
                    </div>
                    <p className="font-black text-[11px] leading-tight">CHECKED BY</p>
                    <p className="text-[9px] text-slate-700 font-normal leading-tight">Senior Teacher / JEST</p>
                  </div>
                  <div>
                    <div className="h-8 border-b border-dashed border-black mx-4 mb-1 flex items-end justify-center pb-0.5 relative">
                      <span className="font-serif italic text-xs text-slate-800">{headMasterName}</span>
                      <span className="absolute -top-1 right-0 text-[7.5px] text-slate-400 border border-slate-300 rounded-full w-8 h-8 flex items-center justify-center font-mono opacity-50 no-print">
                        SEAL
                      </span>
                    </div>
                    <p className="font-black text-[11px] leading-tight">HEAD MASTER / INCHARGE</p>
                    <p className="text-[9px] text-slate-700 font-normal leading-tight">Seal &amp; Signature</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* PAGES 2+: TABULATION GAZETTE (LANDSCAPE EDGE-TO-EDGE PAGES) */}
        {/* ----------------------------------------------------------------------- */}
        {(activeTab === 'gazette' || activeTab === 'class_view') && (
          <div className="space-y-8 print:space-y-0">
            {gazettePages.map((pageRows, pageIndex) => {
              const pageNumber = pageIndex + 1;
              const totalGazettePages = gazettePages.length;

              return (
                <div
                  key={`gazette-page-${pageNumber}`}
                  className="gazette-landscape-page bg-white text-slate-950 p-4 sm:p-5 rounded-2xl shadow-2xl border border-slate-300 print:border-none print:rounded-none print:shadow-none print:p-2 print:m-0"
                >
                  {/* Page Top Official Document Header matching Certificate text layout */}
                  <div>
                    <div className="flex items-start justify-between gap-3 pb-2 border-b-2 border-black mb-1">
                      {/* Left School Emblem Logo */}
                      <div className="shrink-0 mt-0.5">
                        <SchoolLogo
                          size={70}
                          schoolNameText={settings.schoolName}
                          semisCodeText={`SEMIS: ${settings.semisCode}`}
                        />
                      </div>

                      {/* Center School Details - Exact Certificate Alignment */}
                      <div className="flex-1 text-center px-1">
                        <p className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-widest text-slate-900 leading-tight">
                          Government of Sindh • School Education &amp; Literacy Department
                        </p>
                        <h2 className="text-base sm:text-lg font-black uppercase text-slate-950 font-serif leading-tight mt-0.5">
                          {settings.schoolName}
                        </h2>
                        {settings.sindhiUrduName && (
                          <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 font-sans leading-tight" dir="rtl">
                            {settings.sindhiUrduName}
                          </p>
                        )}
                        <p className="text-[10px] text-slate-800 font-mono mt-0.5 font-semibold">
                          SEMIS Code: <strong>{settings.semisCode}</strong>
                          {settings.taluka && <> • TALUKA: <strong>{settings.taluka.toUpperCase()}</strong></>}
                          {settings.district && <> • DISTRICT: <strong>{settings.district.toUpperCase()}</strong></>}
                        </p>
                      </div>

                      {/* Right Page Indicator */}
                      <div className="shrink-0 text-right pt-0.5 min-w-[52px]">
                        <span className="text-[11px] font-mono font-black text-slate-900 block leading-tight">
                          Page {pageNumber} of {totalGazettePages}
                        </span>
                        <span className="text-[8.5px] text-slate-600 font-bold uppercase block mt-0.5">
                          Gazette Tabulation
                        </span>
                      </div>
                    </div>

                    {/* Dedicated Large Exam Title Banner Below School Name & Logo Header */}
                    <div className="my-1.5 text-center bg-slate-100 border border-black py-1 px-4 rounded">
                      <h3 className="text-sm sm:text-base md:text-lg font-black uppercase tracking-wider text-black font-serif">
                        {examTitle} ({examSession})
                      </h3>
                    </div>
                  </div>

                  {/* 20-Column Full-Width Table matching Official Gazette layout */}
                  <div className="flex-1 my-1 mb-4 sm:mb-6 overflow-hidden flex flex-col justify-start">
                    <table className="w-full border-collapse border-2 border-black text-[12px] leading-tight text-center font-sans">
                      <thead>
                        <tr className="bg-slate-200 border-b-2 border-black font-black uppercase text-black text-[12px]">
                          <th className="border border-black px-1 py-2 w-9 text-black font-black">S#</th>
                          <th className="border border-black px-1 py-2 w-12 text-black font-black">GR#</th>
                          <th className="border border-black px-1 py-2 w-12 text-black font-black">Seat#</th>
                          <th className="border border-black px-1.5 py-2 text-left min-w-[135px] w-[16%] text-black font-black">STUDENT NAME</th>
                          <th className="border border-black px-1.5 py-2 text-left min-w-[135px] w-[16%] text-black font-black">FATHER'S NAME</th>
                          <th className="border border-black px-1 py-2 w-14 text-black font-black">CLASS</th>
                          <th className="border border-black px-1 py-2 w-10 text-black font-black">ENG</th>
                          <th className="border border-black px-1 py-2 w-10 text-black font-black">MATH</th>
                          <th className="border border-black px-1 py-2 w-10 text-black font-black">SCI</th>
                          <th className="border border-black px-1 py-2 w-10 text-black font-black">SIN</th>
                          <th className="border border-black px-1 py-2 w-10 text-black font-black">S.ST</th>
                          <th className="border border-black px-1 py-2 w-10 text-black font-black">URDU</th>
                          <th className="border border-black px-1 py-2 w-10 text-black font-black">ISL</th>
                          <th className="border border-black px-1 py-2 w-10 text-black font-black">COMP</th>
                          <th className="border border-black px-1 py-2 w-10 text-black font-black">ARAB</th>
                          <th className="border border-black px-1 py-2 w-12 bg-slate-300 text-black font-black">TOTAL</th>
                          <th className="border border-black px-1 py-2 w-12 bg-slate-300 text-black font-black">OBT</th>
                          <th className="border border-black px-1 py-2 w-11 bg-slate-300 text-black font-black">%</th>
                          <th className="border border-black px-1 py-2 w-11 bg-slate-300 text-black font-black">RANK</th>
                          <th className="border border-black px-1.5 py-2 text-left min-w-[135px] w-[15%] text-black font-black">REMARKS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black font-bold text-black">
                        {pageRows.map((student: AnnualResultStudent, rowIdx) => {
                          if (!student) return null;

                          return (
                            <tr key={student.id || `row-${rowIdx}`} className="hover:bg-slate-100/80">
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.sNo}</td>
                              <td className="border border-black px-1 py-2 font-mono font-black text-[12px] text-black">{student.grNo}</td>
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.seatNo}</td>
                              <td className="border border-black px-1.5 py-2 text-left font-black uppercase text-[12px] text-black leading-tight break-words">
                                {student.studentName}
                              </td>
                              <td className="border border-black px-1.5 py-2 text-left font-bold uppercase text-[12px] text-black leading-tight break-words">
                                {student.fatherName}
                              </td>
                              <td className="border border-black px-1 py-2 font-black text-[12px] text-black">{student.studentClass}</td>

                              {/* Marks Columns */}
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.marks.english ?? '-'}</td>
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.marks.mathematics ?? '-'}</td>
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.marks.science ?? '-'}</td>
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.marks.sindhi ?? '-'}</td>
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.marks.socialStudy ?? '-'}</td>
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.marks.urdu ?? '-'}</td>
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.marks.islamiyat ?? '-'}</td>
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.marks.computer ?? '-'}</td>
                              <td className="border border-black px-1 py-2 font-mono font-bold text-[12px] text-black">{student.marks.arabic ?? '-'}</td>

                              {/* Calculated Metrics */}
                              <td className="border border-black px-1 py-2 font-mono font-black bg-slate-100 text-[12px] text-black">
                                {student.totalMarks ?? '-'}
                              </td>
                              <td className="border border-black px-1 py-2 font-mono font-black bg-slate-100 text-[12px] text-black">
                                {student.obtainMarks ?? '-'}
                              </td>
                              <td className="border border-black px-1 py-2 font-mono font-black bg-slate-100 text-[12px] text-black">
                                {student.percentage !== null ? `${student.percentage}%` : '-'}
                              </td>
                              <td className="border border-black px-1 py-2 font-black bg-slate-100 text-[12px] text-black">
                                {student.rank}
                              </td>
                              <td className="border border-black px-1.5 py-2 text-left text-[11.5px] font-semibold italic leading-tight whitespace-normal break-words text-black">
                                {student.remarks}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Page Footer Signatures at Bottom Edge with Room for Physical Signatures */}
                  <div className="pt-2 mt-auto">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase text-black px-8">
                      <div className="text-center">
                        <div className="h-8 border-b border-dashed border-black mx-2 mb-1 flex items-end justify-center pb-0.5 min-w-[150px]">
                          <span className="font-serif italic text-[11px] text-slate-800">{preparedByName}</span>
                        </div>
                        <p className="font-black leading-tight text-[11px]">PREPARED BY</p>
                        <p className="text-[9px] text-slate-700 font-normal leading-tight">Exam Incharge / PST</p>
                      </div>

                      <div className="text-center">
                        <div className="h-8 border-b border-dashed border-black mx-2 mb-1 flex items-end justify-center pb-0.5 min-w-[150px]">
                          <span className="font-serif italic text-[11px] text-slate-800">{checkedByName}</span>
                        </div>
                        <p className="font-black leading-tight text-[11px]">CHECKED BY</p>
                        <p className="text-[9px] text-slate-700 font-normal leading-tight">Senior Teacher / JEST</p>
                      </div>

                      <div className="text-center relative">
                        <div className="h-8 border-b border-dashed border-black mx-2 mb-1 flex items-end justify-center pb-0.5 min-w-[170px]">
                          <span className="font-serif italic text-[11px] text-slate-800">{headMasterName}</span>
                          <span className="absolute -top-1 right-0 text-[7.5px] text-slate-400 border border-slate-300 rounded-full w-8 h-8 flex items-center justify-center font-mono opacity-50 no-print">
                            SEAL
                          </span>
                        </div>
                        <p className="font-black leading-tight text-[11px]">HEAD MASTER / INCHARGE</p>
                        <p className="text-[9px] text-slate-700 font-normal leading-tight">Seal &amp; Signature</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
