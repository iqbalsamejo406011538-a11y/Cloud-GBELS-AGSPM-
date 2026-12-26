import { QRCodeSVG } from 'qrcode.react';
import React, { useState, useMemo } from 'react';
import {
  Student,
  StudentClass,
  ExamTerm,
  InstitutionalSettings,
  SubjectItem,
  Section,
  DigitalArchiveEntry
} from '../types';
import { ALL_CLASSES, ALL_TERMS, triggerPrint } from '../lib/utils';
import { createArchiveEntry } from '../lib/archiveService';
import { CLOUD_CONFIG_UPDATED_EVENT, syncSharedConfigDoc } from '../lib/firestoreSync';
import { SchoolLogo } from '../components/SchoolLogo';
import { SchoolHeader } from '../components/SchoolHeader';
import { BoardWatermark } from '../components/BoardWatermark';
import { DraggableSignatureStampOverlay } from '../components/DraggableSignatureStampOverlay';
import {
  Printer,
  Search,
  Filter,
  CheckSquare,
  Square,
  Calendar,
  Clock,
  MapPin,
  FileText,
  Sliders,
  Plus,
  Trash2,
  Users,
  Sparkles,
  Award,
  Layers,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
  Archive,
  CheckCircle2
} from 'lucide-react';

interface ExamSlipViewProps {
  students: Student[];
  subjects: SubjectItem[];
  settings: InstitutionalSettings;
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entries: DigitalArchiveEntry | DigitalArchiveEntry[]) => void;
}

export interface DateSheetItem {
  id: string;
  subjectName: string;
  date: string;
  day: string;
  time: string;
  maxMarks: number;
  roomNo: string;
}

export const ExamSlipView: React.FC<ExamSlipViewProps> = ({
  students,
  subjects,
  settings,
  archive = [],
  onSaveArchive,
  onAutoArchive
}) => {
  // Filter & Generation State
  const [selectedClass, setSelectedClass] = useState<StudentClass | 'All'>(() => {
    try {
      const saved = localStorage.getItem('gbels_exam_slip_class_v2');
      if (saved && saved.trim()) return saved as StudentClass | 'All';
    } catch (e) {}
    return 'Class 8';
  });
  const [selectedSection, setSelectedSection] = useState<Section | 'All'>('All');
  const [selectedTerm, setSelectedTerm] = useState<ExamTerm>(() => {
    try {
      const saved = localStorage.getItem('gbels_exam_slip_term_v2');
      if (saved && saved.trim()) return saved as ExamTerm;
    } catch (e) {}
    return 'Annual Examination';
  });
  const [academicSession, setAcademicSession] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('gbels_exam_slip_session_v2');
      if (saved && saved.trim()) return saved;
    } catch (e) {}
    return '2025-2026';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'all' | 'single'>('all');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [archiveToast, setArchiveToast] = useState<string | null>(null);

  // Slip Configuration Customization (Persistent across refresh)
  const [examCenter, setExamCenter] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('gbels_exam_slip_exam_center_v2');
      if (saved && saved.trim()) return saved;
    } catch (e) {}
    return settings.schoolName || 'GBELS ABDUL GHAFOOR SAMEJO (MEHLANI)';
  });
  const [examStartTime, setExamStartTime] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('gbels_exam_slip_start_time_v2');
      if (saved && saved.trim()) return saved;
    } catch (e) {}
    return '09:00 AM - 12:00 PM';
  });
  const [examStartDate, setExamStartDate] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('gbels_exam_slip_start_date_v2');
      if (saved && saved.trim()) return saved;
    } catch (e) {}
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });
  const [slipsPerPage, setSlipsPerPage] = useState<'1' | '2'>('2');
  const [manualSlipHeight, setManualSlipHeight] = useState<number>(135); // mm for exactly 2 slips per A4 page without page spillover
  const [manualSlipWidth, setManualSlipWidth] = useState<number>(204); // mm
  const [manualSlipFontSize, setManualSlipFontSize] = useState<number>(10.5); // px base font
  const [showPhoto, setShowPhoto] = useState(true);
  const [showTimetable, setShowTimetable] = useState(true);
  const [showInstructions, setShowInstructions] = useState(true);
  const [showWatermark, setShowWatermark] = useState(true);
  const [showStampBox, setShowStampBox] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);

  // Selected students for printing (Set of IDs)
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [isStudentListOpen, setIsStudentListOpen] = useState(true);
  const [studentListSearch, setStudentListSearch] = useState('');
  const [studentListGenderFilter, setStudentListGenderFilter] = useState<'All' | 'Male' | 'Female'>('All');

  // Dynamic Date Sheet generator for the selected class
  const defaultSubjectsForClass = (cls: StudentClass | 'All'): string[] => {
    if (cls === 'Kachi' || cls === 'Nursery' || cls === 'ECE') {
      return ['General Knowledge & Oral', 'Sindhi Alphabet & Nazra', 'English Rhymes', 'Basic Mathematics'];
    }
    if (cls === 'Class 1' || cls === 'Class 2' || cls === 'Class 3') {
      return ['Sindhi (سندھي)', 'Urdu (اردو)', 'English', 'Mathematics (حساب)', 'General Knowledge (عام معلومات)', 'Islamiat / Nazra'];
    }
    if (cls === 'Class 4' || cls === 'Class 5') {
      return ['Sindhi (سندھي)', 'English Language', 'Mathematics (حساب)', 'General Science (سائنس)', 'Computer Education (ڪمپيوٽر)', 'Islamiat / Ethics', 'Urdu'];
    }
    return [
      'Sindhi Language (سندھي)',
      'English Language',
      'Mathematics (حساب / رياضي)',
      'General Science (سائنس)',
      'Computer Education (ڪمپيوٽر)',
      'Islamiat / Nazra Quran (اسلاميات)',
      'Drawing & Arts (ڊرائنگ)'
    ];
  };

  const generateDefaultDateSheet = (baseDateStr: string, cls: StudentClass | 'All'): DateSheetItem[] => {
    const subList = defaultSubjectsForClass(cls);
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const sheet: DateSheetItem[] = [];
    
    let curDate = new Date(baseDateStr);
    if (isNaN(curDate.getTime())) curDate = new Date();

    subList.forEach((sub, idx) => {
      // Skip Sunday
      if (curDate.getDay() === 0) {
        curDate.setDate(curDate.getDate() + 1);
      }
      
      const day = dayNames[curDate.getDay()];
      const yyyy = curDate.getFullYear();
      const mm = String(curDate.getMonth() + 1).padStart(2, '0');
      const dd = String(curDate.getDate()).padStart(2, '0');
      const formattedDate = `${yyyy}-${mm}-${dd}`;

      sheet.push({
        id: `ds-${idx + 1}`,
        subjectName: sub,
        date: formattedDate,
        day: day,
        time: examStartTime,
        maxMarks: sub.includes('Computer') || sub.includes('Drawing') ? 50 : 100,
        roomNo: 'Exam Hall # 1'
      });

      // Next exam day (+1 day or +2 days)
      curDate.setDate(curDate.getDate() + 1);
    });

    return sheet;
  };

  const [dateSheet, setDateSheet] = useState<DateSheetItem[]>(() => {
    try {
      const saved = localStorage.getItem('gbels_exam_slip_datesheet_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Error loading saved date sheet:', e);
    }
    return generateDefaultDateSheet(examStartDate, selectedClass);
  });

  // Automatically persist dateSheet to localStorage whenever edited or added
  React.useEffect(() => {
    try {
      if (dateSheet && dateSheet.length > 0) {
        localStorage.setItem('gbels_exam_slip_datesheet_v2', JSON.stringify(dateSheet));
      }
    } catch (e) {}
  }, [dateSheet]);

  React.useEffect(() => {
    try {
      localStorage.setItem('gbels_exam_slip_session_v2', academicSession);
    } catch (e) {}
  }, [academicSession]);

  React.useEffect(() => {
    try {
      localStorage.setItem('gbels_exam_slip_start_date_v2', examStartDate);
    } catch (e) {}
  }, [examStartDate]);

  React.useEffect(() => {
    try {
      localStorage.setItem('gbels_exam_slip_start_time_v2', examStartTime);
    } catch (e) {}
  }, [examStartTime]);

  React.useEffect(() => {
    try {
      localStorage.setItem('gbels_exam_slip_exam_center_v2', examCenter);
    } catch (e) {}
  }, [examCenter]);

  React.useEffect(() => {
    try {
      localStorage.setItem('gbels_exam_slip_term_v2', selectedTerm);
    } catch (e) {}
  }, [selectedTerm]);

  React.useEffect(() => {
    try {
      localStorage.setItem('gbels_exam_slip_class_v2', selectedClass);
    } catch (e) {}
  }, [selectedClass]);

  const skipExamSlipCloudPushRef = React.useRef(true);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      skipExamSlipCloudPushRef.current = false;
    }, 300);

    const onCloudUpdate = () => {
      skipExamSlipCloudPushRef.current = true;
      try {
        const savedDs = localStorage.getItem('gbels_exam_slip_datesheet_v2');
        if (savedDs) {
          const parsed = JSON.parse(savedDs);
          if (Array.isArray(parsed) && parsed.length > 0) setDateSheet(parsed);
        }
        const s = localStorage.getItem('gbels_exam_slip_session_v2');
        if (s !== null) setAcademicSession(s);
        const sd = localStorage.getItem('gbels_exam_slip_start_date_v2');
        if (sd !== null) setExamStartDate(sd);
        const st = localStorage.getItem('gbels_exam_slip_start_time_v2');
        if (st !== null) setExamStartTime(st);
        const ec = localStorage.getItem('gbels_exam_slip_exam_center_v2');
        if (ec !== null) setExamCenter(ec);
        const tm = localStorage.getItem('gbels_exam_slip_term_v2');
        if (tm !== null) setSelectedTerm(tm as ExamTerm);
        const cl = localStorage.getItem('gbels_exam_slip_class_v2');
        if (cl !== null) setSelectedClass(cl as StudentClass | 'All');
      } catch {}
      setTimeout(() => {
        skipExamSlipCloudPushRef.current = false;
      }, 250);
    };

    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    };
  }, []);

  React.useEffect(() => {
    if (skipExamSlipCloudPushRef.current) return;
    const timer = setTimeout(() => {
      syncSharedConfigDoc('exam_slips', 'exams', {
        dateSheet,
        session: academicSession,
        startDate: examStartDate,
        startTime: examStartTime,
        examCenter,
        term: selectedTerm,
        class: selectedClass,
      }).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [dateSheet, academicSession, examStartDate, examStartTime, examCenter, selectedTerm, selectedClass]);

  // Re-generate timetable only when explicitly confirmed by the user
  const handleRegenerateTimetable = () => {
    if (window.confirm('Reset timetable, dates, and subjects to standard institutional defaults? Any custom edits will be replaced. (ڇا اوهان واقعي ٽائم ٽيبل، مضمون ۽ تاريخون اصل ڊفالٽ تي ريسيٽ ڪرڻ چاهيو ٿا؟)')) {
      const fresh = generateDefaultDateSheet(examStartDate, selectedClass);
      setDateSheet(fresh);
      try {
        localStorage.setItem('gbels_exam_slip_datesheet_v2', JSON.stringify(fresh));
      } catch (e) {}
      setArchiveToast('✓ Timetable reset to institutional defaults (ٽائم ٽيبل اصل ڊفالٽ تي ريسيٽ ٿي ويو).');
      setTimeout(() => setArchiveToast(null), 3500);
    }
  };

  // Filter students
  const filteredStudents = useMemo(() => {
    return students
      .filter((s) => {
        if (s.status !== 'Active') return false;
        if (selectedClass !== 'All' && s.currentClass !== selectedClass) return false;
        if (selectedSection !== 'All' && s.section !== selectedSection) return false;
        if (searchQuery.trim() !== '') {
          const q = searchQuery.toLowerCase();
          const matchName = s.name.toLowerCase().includes(q);
          const matchFather = s.fatherName.toLowerCase().includes(q);
          const matchGr = s.grNo.toLowerCase().includes(q);
          const matchRoll = s.rollNo.toString().includes(q);
          if (!matchName && !matchFather && !matchGr && !matchRoll) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.currentClass !== b.currentClass) {
          return a.currentClass.localeCompare(b.currentClass);
        }
        return a.rollNo - b.rollNo;
      });
  }, [students, selectedClass, selectedSection, searchQuery]);

  // Initialize selection when class or section changes
  React.useEffect(() => {
    const classStudents = students.filter((s) => {
      if (selectedClass !== 'All' && s.currentClass !== selectedClass) return false;
      if (selectedSection !== 'All' && s.section !== selectedSection) return false;
      return true;
    });
    setSelectedStudentIds(new Set(classStudents.map((s) => s.id)));
    if (classStudents.length > 0) {
      setSelectedStudentId(classStudents[0].id);
    }
  }, [selectedClass, selectedSection, students]);

  // Students displayed inside the Student Selection List panel (with inner search and gender filter)
  const classStudentsList = useMemo(() => {
    return filteredStudents.filter((s) => {
      if (studentListGenderFilter !== 'All' && s.gender !== studentListGenderFilter) return false;
      if (studentListSearch.trim()) {
        const q = studentListSearch.toLowerCase().trim();
        return (
          s.name.toLowerCase().includes(q) ||
          s.fatherName.toLowerCase().includes(q) ||
          s.grNo.toLowerCase().includes(q) ||
          s.rollNo.toString().includes(q)
        );
      }
      return true;
    });
  }, [filteredStudents, studentListGenderFilter, studentListSearch]);

  // Toggle selection for a single student
  const toggleSelectStudent = (id: string) => {
    const next = new Set(selectedStudentIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedStudentIds(next);
  };

  // Toggle select all
  const toggleSelectAll = () => {
    if (selectedStudentIds.size === filteredStudents.length) {
      setSelectedStudentIds(new Set());
    } else {
      setSelectedStudentIds(new Set(filteredStudents.map((s) => s.id)));
    }
  };

  // Students to render in print / preview
  const displayStudents = useMemo(() => {
    if (viewMode === 'single') {
      const found = students.find((s) => s.id === selectedStudentId);
      return found ? [found] : (filteredStudents.slice(0, 1) || []);
    }
    return filteredStudents.filter((s) => selectedStudentIds.has(s.id));
  }, [viewMode, selectedStudentId, filteredStudents, selectedStudentIds, students]);

  // Instructions in English and Sindhi
  const candidateInstructions = [
    'Candidate must bring this original Roll Number Slip daily to the exam center.',
    'Mobile phones, smart devices, and unauthorized materials are strictly prohibited.',
    'Candidates must report to their assigned hall 15 minutes prior to paper start time.',
    'امتحاني هال ۾ هر ڏينهن اصل رول نمبر سلپ ۽ ضروري سامان گڏ کڻي اچڻ لازمي آهي.'
  ];

  const handleArchiveSlips = (showToast = false) => {
    try {
      const entriesToArchive: DigitalArchiveEntry[] = [];
      displayStudents.forEach(student => {
        const el = document.getElementById(`exam-slip-card-${student.id}`);
        const html = el ? el.outerHTML : '';
        const entry = createArchiveEntry({
          title: `Exam Roll No Slip - ${student.name} (Roll #${student.rollNo}, Class: ${student.currentClass})`,
          category: 'Exam Slip',
          studentId: student.id,
          studentName: student.name,
          grNo: student.grNo,
          fileName: `Exam_Slip_${student.rollNo}_${student.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`,
          htmlContent: html,
          metadata: {
            rollNo: student.rollNo,
            class: student.currentClass,
            term: selectedTerm,
            session: academicSession,
            center: examCenter || settings.schoolName,
            date: new Date().toISOString().split('T')[0]
          }
        });
        entriesToArchive.push(entry);
      });

      if (entriesToArchive.length > 0) {
        if (onAutoArchive) {
          onAutoArchive(entriesToArchive);
        } else if (onSaveArchive) {
          onSaveArchive([...entriesToArchive, ...(archive || [])]);
        }
        if (showToast) {
          setArchiveToast(`✓ Saved ${entriesToArchive.length} Exam Slip(s) to Digital Archive Vault!`);
          setTimeout(() => setArchiveToast(null), 4000);
        }
      }
    } catch (e) {
      console.warn('Auto archiving failed', e);
    }
  };

  const handlePrintAndArchive = () => {
    handleArchiveSlips(false);
    triggerPrint();
  };

  return (
    <div className="space-y-6">
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page {
            size: portrait;
            margin: 4mm;
          }
          body {
            background: white !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          .exam-slip-sheet {
            height: 288mm !important;
            max-height: 288mm !important;
            page-break-after: always;
            break-after: page;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .exam-slip-card {
            height: 135mm !important;
            max-height: 135mm !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      ` }} />
      {/* Top Header Card - Non-printable */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-600/10 text-blue-700 flex items-center justify-center font-bold">
              <FileText size={26} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  Exam Roll Number Slips / Admit Cards
                </h1>
                <span className="bg-emerald-100 text-emerald-800 text-xs font-extrabold px-2.5 py-0.5 rounded-full uppercase">
                  Auto Generator (رول نمبر سلپ)
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Generate, customize, and print official examination admit cards for every student automatically.
              </p>
            </div>
          </div>

          {/* Quick Print and Action Buttons */}
          <div className="flex items-center flex-wrap gap-2.5">
            <button
              onClick={() => handleArchiveSlips(true)}
              disabled={displayStudents.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-sm font-semibold shadow-xs transition-colors cursor-pointer"
              title="Save all selected slips into Digital Archive Vault"
            >
              <Archive size={17} />
              <span>Archive ({displayStudents.length})</span>
            </button>

            <button
              onClick={handlePrintAndArchive}
              disabled={displayStudents.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-lg text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Printer size={17} />
              <span>Print All Selected Slips ({displayStudents.length})</span>
            </button>
          </div>
        </div>

        {/* Archive Toast Alert */}
        {archiveToast && (
          <div className="mt-3 p-3 bg-emerald-100 border border-emerald-400 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{archiveToast}</span>
          </div>
        )}

        {/* Filter and Control Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 mt-5 pt-4 border-t border-slate-100">
          {/* Class Filter */}
          <div>
            <label className="block text-[1.1em] font-bold text-slate-700 uppercase mb-1">
              Class (ڪلاس)
            </label>
            <select
              value={selectedClass}
              onChange={(e) => {
                const val = e.target.value as StudentClass | 'All';
                setSelectedClass(val);
                // Keep user's custom dateSheet, subjects, dates, and marks intact!
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            >
              <option value="All">All Classes (سڀ ڪلاس)</option>
              {ALL_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Section Filter */}
          <div>
            <label className="block text-[1.1em] font-bold text-slate-700 uppercase mb-1">
              Section (سيڪشن)
            </label>
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value as Section | 'All')}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            >
              <option value="All">All Sections</option>
              <option value="A">Section A</option>
              <option value="B">Section B</option>
              <option value="C">Section C</option>
              <option value="General">General</option>
            </select>
          </div>

          {/* Exam Term */}
          <div>
            <label className="block text-[1.1em] font-bold text-slate-700 uppercase mb-1">
              Exam Term (امتحان)
            </label>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            >
              {ALL_TERMS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {/* Academic Session */}
          <div>
            <label className="block text-[1.1em] font-bold text-slate-700 uppercase mb-1">
              Session (سال)
            </label>
            <input
              type="text"
              value={academicSession}
              onChange={(e) => setAcademicSession(e.target.value)}
              placeholder="e.g. 2025-2026"
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          {/* Exam Start Date */}
          <div>
            <label className="block text-[1.1em] font-bold text-slate-700 uppercase mb-1">
              Start Date (شروعات)
            </label>
            <input
              type="date"
              value={examStartDate}
              onChange={(e) => {
                setExamStartDate(e.target.value);
                // Keep user's custom dateSheet intact!
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          {/* Search Input */}
          <div>
            <label className="block text-[1.1em] font-bold text-slate-700 uppercase mb-1">
              Search Student
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Name / GR / Roll..."
                className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-7 pr-2.5 py-1.5 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5" />
            </div>
          </div>
        </div>

        {/* View Mode & Toggles Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
            >
              {selectedStudentIds.size === filteredStudents.length ? (
                <CheckSquare size={14} className="text-blue-600" />
              ) : (
                <Square size={14} className="text-slate-500" />
              )}
              <span>
                {selectedStudentIds.size === filteredStudents.length ? 'Deselect All' : 'Select All'} ({filteredStudents.length})
              </span>
            </button>

            {/* Layout per page toggle */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                onClick={() => {
                  setSlipsPerPage('2');
                  setManualSlipHeight(135);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  slipsPerPage === '2' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                2 Slips / A4 Page (Standard)
              </button>
              <button
                onClick={() => {
                  setSlipsPerPage('1');
                  setManualSlipHeight(280);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  slipsPerPage === '1' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                1 Slip / A4 Page (Large)
              </button>
            </div>

            {slipsPerPage === '2' && (
              <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 flex-wrap">
                <span className="text-xs font-bold text-slate-700">Slip Height:</span>
                <input
                  type="range"
                  min="110"
                  max="145"
                  step="0.5"
                  value={manualSlipHeight}
                  onChange={(e) => setManualSlipHeight(Number(e.target.value))}
                  className="w-20 accent-blue-600 cursor-pointer"
                />
                <span className="font-mono font-bold text-slate-900 text-xs mr-2">{manualSlipHeight}mm</span>

                <span className="text-xs font-bold text-slate-700">Width:</span>
                <input
                  type="range"
                  min="170"
                  max="210"
                  value={manualSlipWidth}
                  onChange={(e) => setManualSlipWidth(Number(e.target.value))}
                  className="w-20 accent-blue-600 cursor-pointer"
                />
                <span className="font-mono font-bold text-slate-900 text-xs mr-2">{manualSlipWidth}mm</span>

                <span className="text-xs font-bold text-slate-700">Font Size:</span>
                <input
                  type="range"
                  min="9"
                  max="14"
                  step="0.5"
                  value={manualSlipFontSize}
                  onChange={(e) => setManualSlipFontSize(Number(e.target.value))}
                  className="w-20 accent-blue-600 cursor-pointer"
                />
                <span className="font-mono font-bold text-slate-900 text-xs">{manualSlipFontSize}px</span>
              </div>
            )}

            {/* Single vs All Mode */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                onClick={() => setViewMode('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  viewMode === 'all' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                All Slips Sheet ({displayStudents.length})
              </button>
              <button
                onClick={() => setViewMode('single')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  viewMode === 'single' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Single Student Focus
              </button>
            </div>
          </div>

          {/* Feature Checkbox Toggles */}
          <div className="flex items-center gap-4 flex-wrap text-slate-700 font-medium text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showTimetable}
                onChange={(e) => setShowTimetable(e.target.checked)}
                className="rounded text-blue-600 focus:ring-0"
              />
              <span>Date Sheet Table</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showPhoto}
                onChange={(e) => setShowPhoto(e.target.checked)}
                className="rounded text-blue-600 focus:ring-0"
              />
              <span>Student Photo</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showInstructions}
                onChange={(e) => setShowInstructions(e.target.checked)}
                className="rounded text-blue-600 focus:ring-0"
              />
              <span>Rules & Instructions</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showQrCode}
                onChange={(e) => setShowQrCode(e.target.checked)}
                className="rounded text-blue-600 focus:ring-0"
              />
              <span>Security QR & Barcode</span>
            </label>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* CLASS STUDENTS SELECTION LIST (ڪلاس جي شاگردن جي چونڊ لسٽ)                */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 print:hidden space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold shrink-0">
              <Users size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-slate-900">
                  Class Students Selection (شاگردن جي چونڊ لسٽ) — {selectedClass === 'All' ? 'All Classes' : selectedClass}
                </h2>
                <span className="bg-blue-100 text-blue-800 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full">
                  {selectedStudentIds.size} / {filteredStudents.length} Students Selected for Slips
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                ڪلاس مان جن شاگردن کي چونڊيندا، رڳو انهن جي ئي رول نمبر سلپ ٺهندي ۽ پرنٽ ٿيندي (Only checked students will have slips generated)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
            >
              {selectedStudentIds.size === filteredStudents.length ? (
                <>
                  <Square size={14} className="text-slate-500" />
                  <span>Deselect All (سڀ ختم)</span>
                </>
              ) : (
                <>
                  <CheckSquare size={14} className="text-blue-600" />
                  <span>Select All ({filteredStudents.length}) (سڀ چونڊيو)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsStudentListOpen(!isStudentListOpen)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
            >
              <span>{isStudentListOpen ? 'Collapse List ▲' : 'Show Student List ▼'}</span>
            </button>
          </div>
        </div>

        {isStudentListOpen && (
          <div className="space-y-3 animate-in fade-in">
            {/* Search and Quick Filters within Student Selection List */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 text-xs">
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={studentListSearch}
                  onChange={(e) => setStudentListSearch(e.target.value)}
                  placeholder="Quick search student name, GR, Roll..."
                  className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-end">
                {/* Gender quick filter */}
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setStudentListGenderFilter('All')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      studentListGenderFilter === 'All' ? 'bg-blue-600 text-white font-bold' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    All ({filteredStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentListGenderFilter('Male')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      studentListGenderFilter === 'Male' ? 'bg-blue-600 text-white font-bold' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Boys ({filteredStudents.filter(s => s.gender === 'Male').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentListGenderFilter('Female')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      studentListGenderFilter === 'Female' ? 'bg-blue-600 text-white font-bold' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Girls ({filteredStudents.filter(s => s.gender === 'Female').length})
                  </button>
                </div>

                {/* Quick Selection Presets */}
                <button
                  type="button"
                  onClick={() => {
                    const boys = filteredStudents.filter(s => s.gender === 'Male').map(s => s.id);
                    setSelectedStudentIds(new Set(boys));
                  }}
                  className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Pick Boys Only
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const girls = filteredStudents.filter(s => s.gender === 'Female').map(s => s.id);
                    setSelectedStudentIds(new Set(girls));
                  }}
                  className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Pick Girls Only
                </button>
                <button
                  type="button"
                  onClick={() => {
                    // Invert selection
                    const next = new Set<string>();
                    filteredStudents.forEach(s => {
                      if (!selectedStudentIds.has(s.id)) next.add(s.id);
                    });
                    setSelectedStudentIds(next);
                  }}
                  className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 cursor-pointer"
                  title="Invert current student selection"
                >
                  Invert
                </button>
              </div>
            </div>

            {/* Students Grid */}
            {classStudentsList.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                <p className="text-xs font-bold text-slate-600">No students matched the search or filter in {selectedClass}.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-80 overflow-y-auto p-1 border border-slate-100 rounded-lg">
                {classStudentsList.map((st) => {
                  const isChecked = selectedStudentIds.has(st.id);
                  return (
                    <div
                      key={st.id}
                      onClick={() => toggleSelectStudent(st.id)}
                      className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all cursor-pointer select-none ${
                        isChecked
                          ? 'bg-blue-50/90 border-blue-400 shadow-2xs ring-1 ring-blue-300/60'
                          : 'bg-white border-slate-200 hover:border-slate-300 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}} // handled by row container
                        className="rounded text-blue-600 focus:ring-0 w-4 h-4 cursor-pointer shrink-0"
                      />

                      {/* Student Avatar / Photo */}
                      <div className="w-8 h-8 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center font-bold text-slate-600 text-xs">
                        {st.photoUrl ? (
                          <img
                            src={st.photoUrl}
                            alt={st.name}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span>{st.name.charAt(0)}</span>
                        )}
                      </div>

                      {/* Student Details */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-900 text-xs truncate">
                            {st.name}
                          </span>
                          <span className="font-mono text-[10px] font-black text-blue-800 bg-blue-100 px-1 py-0.2 rounded shrink-0">
                            #{st.rollNo}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium truncate mt-0.5">
                          <span className="truncate">S/D: {st.fatherName}</span>
                          <span className="font-mono text-[9.5px] text-slate-600 shrink-0">GR-{st.grNo}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Date Sheet Timetable Customizer (Collapsible / Editable) */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 flex-wrap">
            <Calendar size={18} className="text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Exam Date Sheet & Schedule ({selectedTerm} - {selectedClass})
            </h2>
            <span className="text-xs text-slate-500">({dateSheet.length} Papers Scheduled)</span>
            <span className="bg-emerald-100 text-emerald-800 text-[10.5px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
              <ShieldCheck size={12} className="text-emerald-600" />
              <span>Persistent &amp; Auto-Saved (محفوظ ٿيل)</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRegenerateTimetable}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md cursor-pointer transition-colors"
              title="Only reset if you want to restore original default timetable"
            >
              <RefreshCw size={13} />
              <span>Reset to Defaults</span>
            </button>
            <button
              onClick={() => {
                if (dateSheet.length >= 9) {
                  alert('Maximum 9 papers allowed to fit perfectly on admit card slips without data cutoff.');
                  return;
                }
                const newId = `ds-${Date.now()}`;
                setDateSheet((prev) => [
                  ...prev,
                  {
                    id: newId,
                    subjectName: 'Additional Paper / Practical',
                    date: examStartDate,
                    day: 'Monday',
                    time: examStartTime,
                    maxMarks: 100,
                    roomNo: 'Exam Hall'
                  }
                ]);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer"
            >
              <Plus size={13} />
              <span>Add Paper</span>
            </button>
          </div>
        </div>

        {/* Timetable Editable Grid */}
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100/75 text-slate-700 font-bold border-b border-slate-200">
                <th className="py-2 px-3 w-8">#</th>
                <th className="py-2 px-3 min-w-48">Subject Name (مضمون)</th>
                <th className="py-2 px-3 min-w-32">Date (تاريخ)</th>
                <th className="py-2 px-3 min-w-24">Day (ڏينهن)</th>
                <th className="py-2 px-3 min-w-36">Timing (وقت)</th>
                <th className="py-2 px-3 w-20">Max Marks</th>
                <th className="py-2 px-3 w-28">Hall / Room</th>
                <th className="py-2 px-2 w-10 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dateSheet.slice(0, 9).map((ds, idx) => (
                <tr key={ds.id} className="hover:bg-slate-50">
                  <td className="py-1.5 px-3 font-mono font-bold text-slate-400">{idx + 1}</td>
                  <td className="py-1.5 px-3">
                    <input
                      type="text"
                      value={ds.subjectName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDateSheet((prev) =>
                          prev.map((item) => (item.id === ds.id ? { ...item, subjectName: val } : item))
                        );
                      }}
                      className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-3">
                    <input
                      type="date"
                      value={ds.date}
                      onChange={(e) => {
                        const val = e.target.value;
                        const d = new Date(val);
                        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                        const dayName = !isNaN(d.getTime()) ? dayNames[d.getDay()] : ds.day;
                        setDateSheet((prev) =>
                          prev.map((item) =>
                            item.id === ds.id ? { ...item, date: val, day: dayName } : item
                          )
                        );
                      }}
                      className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-xs text-slate-800 focus:ring-1 focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-3">
                    <input
                      type="text"
                      value={ds.day}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDateSheet((prev) =>
                          prev.map((item) => (item.id === ds.id ? { ...item, day: val } : item))
                        );
                      }}
                      className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-xs text-slate-800 focus:ring-1 focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-3">
                    <input
                      type="text"
                      value={ds.time}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDateSheet((prev) =>
                          prev.map((item) => (item.id === ds.id ? { ...item, time: val } : item))
                        );
                      }}
                      className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-xs text-slate-800 focus:ring-1 focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-3">
                    <input
                      type="number"
                      value={ds.maxMarks}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDateSheet((prev) =>
                          prev.map((item) => (item.id === ds.id ? { ...item, maxMarks: val } : item))
                        );
                      }}
                      className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-xs font-mono font-bold text-slate-800 text-center focus:ring-1 focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-3">
                    <input
                      type="text"
                      value={ds.roomNo}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDateSheet((prev) =>
                          prev.map((item) => (item.id === ds.id ? { ...item, roomNo: val } : item))
                        );
                      }}
                      className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-xs text-slate-800 focus:ring-1 focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-2 text-center">
                    <button
                      onClick={() => setDateSheet((prev) => prev.filter((item) => item.id !== ds.id))}
                      className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50"
                      title="Remove Subject"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Main Print Container & Slips Display */}
      {displayStudents.length === 0 ? (
        <div className="bg-white rounded-xl p-12 text-center border border-slate-200">
          <Users size={40} className="mx-auto text-slate-300 mb-3" />
          <h3 className="text-base font-bold text-slate-800">No Students Selected or Found</h3>
          <p className="text-xs text-slate-500 mt-1">
            Try adjusting your search query, class filter, or click "Select All" to load students.
          </p>
        </div>
      ) : (
        <div className="space-y-6 print:space-y-0 print-container">
          {(() => {
            const chunkSize = slipsPerPage === '2' ? 2 : 1;
            const pages: Student[][] = [];
            for (let i = 0; i < displayStudents.length; i += chunkSize) {
              pages.push(displayStudents.slice(i, i + chunkSize));
            }

            return pages.map((pageStudents, pageIdx) => {
              if (slipsPerPage === '2') {
                return (
                  <div
                    key={`page-${pageIdx}`}
                    className="exam-slip-sheet bg-white border border-slate-200 print:border-none rounded-xl p-3 print:p-0 mx-auto my-6 print:my-0 shadow-md print:shadow-none flex flex-col justify-between"
                    style={{
                      width: `${manualSlipWidth}mm`,
                      maxWidth: `${manualSlipWidth}mm`,
                      height: '290mm',
                      maxHeight: '290mm',
                      boxSizing: 'border-box'
                    }}
                  >
                    {pageStudents.map((student, slipIdx) => (
                      <React.Fragment key={student.id}>
                        <div
                          id={`exam-slip-card-${student.id}`}
                          className="exam-slip-card relative bg-white border-2 border-slate-900 rounded-md p-1 text-slate-950 font-serif overflow-hidden flex flex-col justify-between"
                          style={{
                            height: `${manualSlipHeight}mm`,
                            maxHeight: `${manualSlipHeight}mm`,
                            fontSize: `${manualSlipFontSize}px`,
                            boxSizing: 'border-box'
                          }}
                        >
                          {/* Interactive Draggable Signature & Stamp Overlay */}
                          <DraggableSignatureStampOverlay
                            settings={settings}
                            defaultSigPos={{ x: 74, y: 88, width: 120 }}
                            defaultStampPos={{ x: 8, y: 86, width: 85 }}
                          />

                          {/* Background Watermark */}
                          {showWatermark && (
                            <div className="absolute inset-0 opacity-[0.035] pointer-events-none select-none flex items-center justify-center">
                              <SchoolLogo size={200} schoolNameText={settings.schoolName} semisCodeText={settings.semisCode} />
                            </div>
                          )}

                          {/* Double Border Frame */}
                          <div className="border border-slate-800 p-1 h-full flex flex-col justify-between relative z-10 box-border">
                            {/* Header: Sindh Govt & Institution Title */}
                            <SchoolHeader
                              settings={settings}
                              title="EXAMINATION ADMIT CARD / ROLL NUMBER SLIP"
                              sindhiTitle="امتحاني رول نمبر سلپ"
                              session={academicSession}
                              logoSize={48}
                              className="pb-0.5"
                              rightElement={
                                showQrCode ? (
                                  <div className="shrink-0 text-center">
                                    <QRCodeSVG
                                      value={
                                        `ROLL-NO-SLIP:${student.rollNo}|GR:${student.grNo}|NAME:${student.name}|CLASS:${student.currentClass}|TERM:${selectedTerm}|${settings.schoolName}`
                                      }
                                      className="w-8 h-8 border border-slate-900 p-0.5 bg-white"
                                    />
                                    <span className="block text-[7px] font-mono font-bold text-slate-600 mt-0.5">VERIFIED</span>
                                  </div>
                                ) : undefined
                              }
                            />

                            {/* Admit Card Banner Heading */}
                            <div className="my-0.5 flex items-center justify-between bg-slate-900 text-white px-2 py-0.5 rounded-xs text-[9.5px]">
                              <div className="font-sans font-bold uppercase tracking-wider text-slate-200">
                                SESSION: <span className="text-amber-400 font-extrabold">{academicSession}</span>
                              </div>
                              <div className="text-center font-black uppercase text-[10.5px] tracking-wider text-amber-300">
                                {selectedTerm}
                              </div>
                              <div className="font-sans font-bold uppercase tracking-wider text-slate-200 truncate max-w-[200px]">
                                CENTER: <span className="text-white font-bold">{examCenter || settings.schoolName}</span>
                              </div>
                            </div>

                            {/* Student Particulars & Photo Box - Non-overlapping 2-Column Grid */}
                            <div className="flex flex-row items-center gap-2 my-0.5 bg-slate-50/80 p-1.5 rounded border border-slate-300">
                              {/* 2-Column Student Details Grid */}
                              <div className="flex-1 font-sans">
                                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[9.5px]">
                                  {/* Row 1 - Left: Roll No & GR */}
                                  <div className="flex items-center gap-1 border-r border-slate-200 pr-1">
                                    <span className="font-bold text-slate-600 uppercase text-[8.5px] shrink-0">Roll No:</span>
                                    <span className="inline-block bg-slate-900 text-amber-300 font-mono font-black text-[10.5px] px-1.5 py-0.2 rounded-xs tracking-wider">
                                      {String(student.rollNo).padStart(2, '0')}
                                    </span>
                                    <span className="font-bold text-slate-500 uppercase text-[8px] ml-1">GR:</span>
                                    <span className="font-mono font-bold text-slate-950 text-[10px]">{student.grNo}</span>
                                  </div>

                                  {/* Row 1 - Right: Candidate Name */}
                                  <div className="flex items-center gap-1 truncate">
                                    <span className="font-bold text-slate-600 uppercase text-[8.5px] shrink-0">Candidate:</span>
                                    <span className="font-black text-slate-950 text-[10px] uppercase truncate">
                                      {student.name} {student.casteSurname ? `(${student.casteSurname})` : ''}
                                    </span>
                                  </div>

                                  {/* Row 2 - Left: Father Name */}
                                  <div className="flex items-center gap-1 border-r border-slate-200 pr-1 truncate">
                                    <span className="font-bold text-slate-600 uppercase text-[8.5px] shrink-0">Father:</span>
                                    <span className="font-bold text-slate-900 text-[9.5px] uppercase truncate">
                                      {student.fatherName}
                                    </span>
                                  </div>

                                  {/* Row 2 - Right: Class & Section */}
                                  <div className="flex items-center gap-1">
                                    <span className="font-bold text-slate-600 uppercase text-[8.5px] shrink-0">Class:</span>
                                    <span className="font-black text-blue-900 text-[9.5px] uppercase">
                                      {student.currentClass} - Sec {student.section}
                                    </span>
                                  </div>

                                  {/* Row 3 - Left: Gender & DOB */}
                                  <div className="flex items-center gap-1 border-r border-slate-200 pr-1">
                                    <span className="font-bold text-slate-600 uppercase text-[8.5px] shrink-0">Gen/DOB:</span>
                                    <span className="font-medium text-slate-800 text-[9px]">
                                      {student.gender} • {student.dob || 'N/A'}
                                    </span>
                                  </div>

                                  {/* Row 3 - Right: Exam Center (safely inside col 2, never under photo) */}
                                  <div className="flex items-center gap-1 truncate">
                                    <span className="font-bold text-slate-600 uppercase text-[8.5px] shrink-0">Center:</span>
                                    <span className="font-bold text-slate-950 text-[9px] truncate" title={examCenter || settings.schoolName}>
                                      {examCenter || settings.schoolName}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Right: Student Photo Frame - Completely separated on the right */}
                              {showPhoto && (
                                <div className="shrink-0 pl-1.5 border-l border-slate-300 flex flex-col items-center justify-center">
                                  <div className="w-12 h-14 border border-slate-900 p-0.5 bg-white relative shadow-2xs flex items-center justify-center overflow-hidden">
                                    {student.photoUrl ? (
                                      <img
                                        src={student.photoUrl}
                                        alt={student.name}
                                        className="w-full h-full object-cover"
                                        referrerPolicy="no-referrer"
                                      />
                                    ) : (
                                      <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center text-center p-0.5">
                                        <Users size={14} className="text-slate-400" />
                                        <span className="text-[6.5px] font-sans font-bold text-slate-500 uppercase">
                                          Photo
                                        </span>
                                      </div>
                                    )}
                                    <div className="absolute -bottom-0.5 -right-0.5 bg-blue-900/90 text-white text-[6px] font-sans font-black px-0.5 py-0 uppercase tracking-wider">
                                      ATTESTED
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Examination Schedule - Exactly 2 Columns Side-by-Side with 4 Cells (#, Subject, Marks, Date+Day Centered) */}
                            {showTimetable && dateSheet.length > 0 && (() => {
                              const visiblePapers = dateSheet.slice(0, 9);
                              const midIndex = Math.ceil(visiblePapers.length / 2);
                              const col1Papers = visiblePapers.slice(0, midIndex);
                              const col2Papers = visiblePapers.slice(midIndex);

                              return (
                                <div className="my-0.5">
                                  <div className="bg-slate-800 text-white px-1.5 py-0.25 text-[8.5px] font-sans font-black uppercase tracking-wider flex items-center justify-between border-t border-b border-slate-600 rounded-t-xs">
                                    <span>EXAMINATION SCHEDULE ({visiblePapers.length} PAPERS - MORNING SHIFT {examStartTime})</span>
                                    <span>MAX 9 PAPERS</span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-1 bg-white border border-slate-400 p-0.5 rounded-b-xs">
                                    {/* Column 1 Table */}
                                    <table className="w-full text-left text-[8px] font-sans border-collapse">
                                      <thead>
                                        <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                                          <th className="py-0.25 px-1 border-r border-slate-300 w-4 text-center">#</th>
                                          <th className="py-0.25 px-1 border-r border-slate-300">Subject / Paper</th>
                                          <th className="py-0.25 px-1 border-r border-slate-300 w-8 text-center">Marks</th>
                                          <th className="py-0.25 px-1 text-center">Date & Day</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-200">
                                        {col1Papers.map((item, idx) => (
                                          <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                            <td className="py-0.25 px-1 border-r border-slate-300 font-mono text-center font-bold text-slate-500">
                                              {idx + 1}
                                            </td>
                                            <td className="py-0.25 px-1 border-r border-slate-300 font-bold text-slate-900 truncate max-w-[80px]">
                                              {item.subjectName}
                                            </td>
                                            <td className="py-0.25 px-1 border-r border-slate-300 font-mono text-center font-bold text-slate-800">
                                              {item.maxMarks}
                                            </td>
                                            <td className="py-0.25 px-1 font-mono text-center text-slate-800 whitespace-nowrap">
                                              {item.date} <span className="font-sans text-[7px] text-slate-600 font-semibold">({item.day?.slice(0, 3)})</span>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>

                                    {/* Column 2 Table */}
                                    <table className="w-full text-left text-[8px] font-sans border-collapse">
                                      <thead>
                                        <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                                          <th className="py-0.25 px-1 border-r border-slate-300 w-4 text-center">#</th>
                                          <th className="py-0.25 px-1 border-r border-slate-300">Subject / Paper</th>
                                          <th className="py-0.25 px-1 border-r border-slate-300 w-8 text-center">Marks</th>
                                          <th className="py-0.25 px-1 text-center">Date & Day</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-200">
                                        {col2Papers.map((item, idx) => (
                                          <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                            <td className="py-0.25 px-1 border-r border-slate-300 font-mono text-center font-bold text-slate-500">
                                              {midIndex + idx + 1}
                                            </td>
                                            <td className="py-0.25 px-1 border-r border-slate-300 font-bold text-slate-900 truncate max-w-[80px]">
                                              {item.subjectName}
                                            </td>
                                            <td className="py-0.25 px-1 border-r border-slate-300 font-mono text-center font-bold text-slate-800">
                                              {item.maxMarks}
                                            </td>
                                            <td className="py-0.25 px-1 font-mono text-center text-slate-800 whitespace-nowrap">
                                              {item.date} <span className="font-sans text-[7px] text-slate-600 font-semibold">({item.day?.slice(0, 3)})</span>
                                            </td>
                                          </tr>
                                        ))}
                                        {Array.from({ length: Math.max(0, col1Papers.length - col2Papers.length) }).map((_, i) => (
                                          <tr key={`pad-${i}`}>
                                            <td className="py-0.25 px-1 border-r border-slate-200 text-transparent select-none">-</td>
                                            <td className="py-0.25 px-1 border-r border-slate-200 text-transparent select-none">-</td>
                                            <td className="py-0.25 px-1 border-r border-slate-200 text-transparent select-none">-</td>
                                            <td className="py-0.25 px-1 text-transparent select-none">-</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Bottom Section: Instructions and Official Signatures (Full Visibility Guaranteed) */}
                            <div className="grid grid-cols-12 gap-2 items-end pt-1 border-t border-slate-300 mt-0.5">
                              {/* Left: Instructions */}
                              <div className="col-span-7 font-sans text-left">
                                {showInstructions && (
                                  <div className="bg-slate-50 border border-slate-300 rounded p-1 text-[7.5px] leading-tight text-slate-800">
                                    <p className="font-black uppercase text-slate-950 tracking-wider text-[8px] border-b border-slate-300 pb-0.25 mb-0.5 flex items-center justify-between">
                                      <span>IMPORTANT INSTRUCTIONS FOR CANDIDATES</span>
                                      <span className="text-[7.5px] text-blue-900 font-bold">(امتحاني هدايتون)</span>
                                    </p>
                                    <ol className="list-decimal pl-2.5 space-y-0.25 text-slate-700 text-[7.5px]">
                                      {candidateInstructions.map((inst, i) => (
                                        <li key={i}>{inst}</li>
                                      ))}
                                    </ol>
                                  </div>
                                )}
                                <div className="mt-1 flex items-center gap-2 text-[8px] font-sans">
                                  <span className="font-bold text-slate-600">Candidate's Sign:</span>
                                  <span className="border-b border-dotted border-slate-600 w-24 inline-block"></span>
                                </div>
                              </div>

                              {/* Right: Official Head Master Signature and Seal */}
                              <div className="col-span-5 flex justify-end">
                                <div className="text-center min-w-36 max-w-44 space-y-0.5 font-sans">
                                  <div className="relative">
                                    <p className="border-b border-dotted border-slate-500 pb-3 mx-1"></p>
                                    {showStampBox && (
                                      <div className="absolute top-0 left-1 w-9 h-9 border border-dashed border-slate-400 rounded-full flex flex-col items-center justify-center text-center -rotate-12 pointer-events-none select-none">
                                        <span className="text-[5px] text-slate-400 font-bold uppercase">Official</span>
                                        <span className="text-[6px] text-slate-400 font-black uppercase">Seal & Stamp</span>
                                      </div>
                                    )}
                                  </div>

                                  <div className="pt-0.5 leading-tight">
                                    <p className="font-black text-slate-950 text-[9.5px] uppercase tracking-wider">
                                      HEAD MASTER
                                    </p>
                                    <p className="font-bold text-slate-950 text-[8.5px] uppercase tracking-tight">
                                      {settings.schoolName || 'GBELS ABDUL GHAFOOR SAMEJO'}
                                    </p>
                                    <p className="font-bold text-slate-900 text-[8px] uppercase">
                                      {settings.unionCouncil} TALUKA {settings.taluka}
                                    </p>
                                    <p className="font-black text-slate-950 text-[8px] uppercase tracking-wider">
                                      DISTRICT {settings.district}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Cut / Perforation Line between slip 1 and slip 2 */}
                        {slipIdx === 0 && pageStudents.length === 2 && (
                          <div className="flex items-center justify-center gap-2 py-0.5 text-[8.5px] font-mono text-slate-400 select-none">
                            <span className="truncate">----------------------------------------------------</span>
                            <span className="shrink-0 uppercase font-sans font-bold text-slate-500">✂ FOLD / CUT HERE</span>
                            <span className="truncate">----------------------------------------------------</span>
                          </div>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                );
              } else {
                // 1 Slip Per Page (Large Layout)
                const student = pageStudents[0];
                return (
                  <div
                    key={student.id}
                    id={`exam-slip-card-${student.id}`}
                    className="printable-page relative bg-white border-2 border-slate-900 rounded-md p-4 text-slate-950 font-serif shadow-md print:shadow-none mx-auto my-6 print:my-0 overflow-hidden flex flex-col justify-between"
                    style={{
                      width: `${manualSlipWidth}mm`,
                      maxWidth: `${manualSlipWidth}mm`,
                      minHeight: '290mm',
                      fontSize: `${manualSlipFontSize}px`,
                      boxSizing: 'border-box'
                    }}
                  >
                    {/* Interactive Draggable Signature & Stamp Overlay */}
                    <DraggableSignatureStampOverlay
                      settings={settings}
                      defaultSigPos={{ x: 74, y: 88, width: 130 }}
                      defaultStampPos={{ x: 8, y: 86, width: 95 }}
                    />

                    {showWatermark && (
                      <div className="absolute inset-0 opacity-[0.035] pointer-events-none select-none flex items-center justify-center">
                        <SchoolLogo size={260} schoolNameText={settings.schoolName} semisCodeText={settings.semisCode} />
                      </div>
                    )}

                    <div className="border border-slate-800 p-3 h-full flex flex-col justify-between relative z-10 box-border">
                      <SchoolHeader
                        settings={settings}
                        title="EXAMINATION ADMIT CARD / ROLL NUMBER SLIP"
                        sindhiTitle="امتحاني رول نمبر سلپ"
                        session={academicSession}
                        logoSize={60}
                        className="pb-1"
                        rightElement={
                          showQrCode ? (
                            <div className="shrink-0 text-center">
                              <QRCodeSVG
                                value={
                                  `ROLL-NO-SLIP:${student.rollNo}|GR:${student.grNo}|NAME:${student.name}|CLASS:${student.currentClass}|TERM:${selectedTerm}|${settings.schoolName}`
                                }
                                className="w-10 h-10 border border-slate-900 p-0.5 bg-white"
                              />
                              <span className="block text-[8px] font-mono font-bold text-slate-600 mt-0.5">VERIFIED</span>
                            </div>
                          ) : undefined
                        }
                      />

                      <div className="my-1.5 flex items-center justify-between bg-slate-900 text-white px-3 py-1 rounded-xs text-xs">
                        <div className="font-sans font-bold uppercase tracking-wider text-slate-200">
                          SESSION: <span className="text-amber-400 font-extrabold">{academicSession}</span>
                        </div>
                        <div className="text-center font-black uppercase text-sm tracking-wider text-amber-300">
                          {selectedTerm}
                        </div>
                        <div className="font-sans font-bold uppercase tracking-wider text-slate-200 truncate max-w-[260px]">
                          CENTER: <span className="text-white font-bold">{examCenter || settings.schoolName}</span>
                        </div>
                      </div>

                      {/* Student Particulars & Photo Grid in 2 Columns - No Overlap */}
                      <div className="flex flex-row items-center gap-4 my-2 bg-slate-50/80 p-2.5 rounded border border-slate-300">
                        {/* 2-Column Student Details Grid */}
                        <div className="flex-1 font-sans">
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                            {/* Row 1 - Left: Roll & GR */}
                            <div className="flex items-center gap-1.5 border-r border-slate-200 pr-2">
                              <span className="font-bold text-slate-600 uppercase text-[11px] shrink-0">Roll No:</span>
                              <span className="inline-block bg-slate-900 text-amber-300 font-mono font-black text-xs px-2 py-0.5 rounded-xs tracking-wider">
                                {String(student.rollNo).padStart(2, '0')}
                              </span>
                              <span className="font-bold text-slate-500 uppercase text-[10px] ml-1.5">GR:</span>
                              <span className="font-mono font-bold text-slate-950 text-xs">{student.grNo}</span>
                            </div>

                            {/* Row 1 - Right: Candidate Name */}
                            <div className="flex items-center gap-1.5 truncate">
                              <span className="font-bold text-slate-600 uppercase text-[11px] shrink-0">Candidate:</span>
                              <span className="font-black text-slate-950 text-xs uppercase truncate">
                                {student.name} {student.casteSurname ? `(${student.casteSurname})` : ''}
                              </span>
                            </div>

                            {/* Row 2 - Left: Father's Name */}
                            <div className="flex items-center gap-1.5 border-r border-slate-200 pr-2 truncate">
                              <span className="font-bold text-slate-600 uppercase text-[11px] shrink-0">Father:</span>
                              <span className="font-bold text-slate-900 text-xs uppercase truncate">
                                {student.fatherName}
                              </span>
                            </div>

                            {/* Row 2 - Right: Class & Section */}
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-600 uppercase text-[11px] shrink-0">Class:</span>
                              <span className="font-black text-blue-900 text-xs uppercase">
                                {student.currentClass} - Section {student.section}
                              </span>
                            </div>

                            {/* Row 3 - Left: Gender & DOB */}
                            <div className="flex items-center gap-1.5 border-r border-slate-200 pr-2">
                              <span className="font-bold text-slate-600 uppercase text-[11px] shrink-0">Gen/DOB:</span>
                              <span className="font-medium text-slate-800 text-[11px]">
                                {student.gender} • {student.dob || 'N/A'}
                              </span>
                            </div>

                            {/* Row 3 - Right: Exam Center (cleanly inside column 2, never under photo) */}
                            <div className="flex items-center gap-1.5 truncate">
                              <span className="font-bold text-slate-600 uppercase text-[11px] shrink-0">Center:</span>
                              <span className="font-bold text-slate-950 text-[11px] truncate" title={examCenter || settings.schoolName}>
                                {examCenter || settings.schoolName}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Student Photo - Separated on right */}
                        {showPhoto && (
                          <div className="shrink-0 pl-3 border-l border-slate-300 flex flex-col items-center justify-center">
                            <div className="w-16 h-20 border-2 border-slate-900 p-0.5 bg-white relative shadow-xs flex items-center justify-center overflow-hidden">
                              {student.photoUrl ? (
                                <img
                                  src={student.photoUrl}
                                  alt={student.name}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center text-center p-1">
                                  <Users size={20} className="text-slate-400 mb-0.5" />
                                  <span className="text-[8px] font-sans font-bold text-slate-500 uppercase">Photo</span>
                                </div>
                              )}
                              <div className="absolute -bottom-1 -right-1 bg-blue-900/90 text-white text-[7px] font-sans font-black px-1 py-0.5 uppercase tracking-wider">
                                ATTESTED
                              </div>
                            </div>
                            <span className="text-[8px] font-sans font-semibold text-slate-500 mt-0.5">Stamp over Photo</span>
                          </div>
                        )}
                      </div>

                      {/* Examination Schedule in 2 Columns Side-by-Side (Max 9 Papers, 3 Cells per Row) */}
                      {showTimetable && dateSheet.length > 0 && (() => {
                        const visiblePapers = dateSheet.slice(0, 9);
                        const midIndex = Math.ceil(visiblePapers.length / 2);
                        const col1Papers = visiblePapers.slice(0, midIndex);
                        const col2Papers = visiblePapers.slice(midIndex);

                        return (
                          <div className="my-2">
                            <div className="bg-slate-800 text-white px-2 py-1 text-xs font-sans font-black uppercase tracking-wider flex items-center justify-between border-t border-b border-slate-600 rounded-t-xs">
                              <span>EXAMINATION SCHEDULE ({visiblePapers.length} PAPERS - MORNING SHIFT {examStartTime})</span>
                              <span>MAX 9 PAPERS</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 bg-white border border-slate-400 p-1 rounded-b-xs">
                              {/* Column 1 Table */}
                              <table className="w-full text-left text-xs font-sans border-collapse">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                                    <th className="py-1 px-1.5 border-r border-slate-300 w-6 text-center">#</th>
                                    <th className="py-1 px-1.5 border-r border-slate-300">Subject / Paper</th>
                                    <th className="py-1 px-1.5 border-r border-slate-300 w-12 text-center">Marks</th>
                                    <th className="py-1 px-1.5 text-center">Date & Day</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                  {col1Papers.map((item, idx) => (
                                    <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                      <td className="py-1 px-1.5 border-r border-slate-300 font-mono text-center font-bold text-slate-500">
                                        {idx + 1}
                                      </td>
                                      <td className="py-1 px-1.5 border-r border-slate-300 font-bold text-slate-900">
                                        {item.subjectName}
                                      </td>
                                      <td className="py-1 px-1.5 border-r border-slate-300 font-mono text-center font-bold text-slate-800">
                                        {item.maxMarks}
                                      </td>
                                      <td className="py-1 px-1.5 font-mono text-center text-slate-800 whitespace-nowrap">
                                        {item.date} <span className="font-sans text-[10px] text-slate-600 font-semibold">({item.day?.slice(0, 3)})</span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>

                              {/* Column 2 Table */}
                              <table className="w-full text-left text-xs font-sans border-collapse">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                                    <th className="py-1 px-1.5 border-r border-slate-300 w-6 text-center">#</th>
                                    <th className="py-1 px-1.5 border-r border-slate-300">Subject / Paper</th>
                                    <th className="py-1 px-1.5 border-r border-slate-300 w-12 text-center">Marks</th>
                                    <th className="py-1 px-1.5 text-center">Date & Day</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                  {col2Papers.map((item, idx) => (
                                    <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                      <td className="py-1 px-1.5 border-r border-slate-300 font-mono text-center font-bold text-slate-500">
                                        {midIndex + idx + 1}
                                      </td>
                                      <td className="py-1 px-1.5 border-r border-slate-300 font-bold text-slate-900">
                                        {item.subjectName}
                                      </td>
                                      <td className="py-1 px-1.5 border-r border-slate-300 font-mono text-center font-bold text-slate-800">
                                        {item.maxMarks}
                                      </td>
                                      <td className="py-1 px-1.5 font-mono text-center text-slate-800 whitespace-nowrap">
                                        {item.date} <span className="font-sans text-[10px] text-slate-600 font-semibold">({item.day?.slice(0, 3)})</span>
                                      </td>
                                    </tr>
                                  ))}
                                  {Array.from({ length: Math.max(0, col1Papers.length - col2Papers.length) }).map((_, i) => (
                                    <tr key={`pad-lg-${i}`}>
                                      <td className="py-1 px-1.5 border-r border-slate-200 text-transparent select-none">-</td>
                                      <td className="py-1 px-1.5 border-r border-slate-200 text-transparent select-none">-</td>
                                      <td className="py-1 px-1.5 border-r border-slate-200 text-transparent select-none">-</td>
                                      <td className="py-1 px-1.5 text-transparent select-none">-</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-12 gap-3 items-end pt-2 border-t border-slate-300 mt-2">
                        <div className="col-span-7 font-sans text-left">
                          {showInstructions && (
                            <div className="bg-slate-50 border border-slate-300 rounded p-2 text-xs leading-tight text-slate-800">
                              <p className="font-black uppercase text-slate-950 tracking-wider text-xs border-b border-slate-300 pb-0.5 mb-1 flex items-center justify-between">
                                <span>IMPORTANT INSTRUCTIONS FOR CANDIDATES</span>
                                <span className="text-[10px] text-blue-900 font-bold">(امتحاني هدايتون)</span>
                              </p>
                              <ol className="list-decimal pl-3 space-y-0.5 text-slate-700 text-[10px]">
                                {candidateInstructions.map((inst, i) => (
                                  <li key={i}>{inst}</li>
                                ))}
                              </ol>
                            </div>
                          )}
                          <div className="mt-2 flex items-center gap-2 text-xs font-sans">
                            <span className="font-bold text-slate-700">Candidate's Sign:</span>
                            <span className="border-b border-dotted border-slate-600 w-32 inline-block"></span>
                          </div>
                        </div>

                        <div className="col-span-5 flex justify-end">
                          <div className="text-center min-w-44 max-w-56 space-y-1 font-sans">
                            <div className="relative">
                              <p className="border-b border-dotted border-slate-500 pb-4 mx-2"></p>
                              {showStampBox && (
                                <div className="absolute top-0 left-2 w-12 h-12 border border-dashed border-slate-400 rounded-full flex flex-col items-center justify-center text-center -rotate-12 pointer-events-none select-none">
                                  <span className="text-[6px] text-slate-400 font-bold uppercase">Official</span>
                                  <span className="text-[7.5px] text-slate-400 font-black uppercase">Seal & Stamp</span>
                                </div>
                              )}
                            </div>

                            <div className="pt-1 leading-tight">
                              <p className="font-black text-slate-950 text-xs uppercase tracking-wider">HEAD MASTER</p>
                              <p className="font-bold text-slate-950 text-[11px] uppercase tracking-tight">{settings.schoolName || 'GBELS ABDUL GHAFOOR SAMEJO'}</p>
                              <p className="font-bold text-slate-900 text-[10px] uppercase">{settings.unionCouncil} TALUKA {settings.taluka}</p>
                              <p className="font-black text-slate-950 text-[10px] uppercase tracking-wider">DISTRICT {settings.district}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }
            });
          })()}
        </div>
      )}
    </div>
  );
};
