import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Archive,
  Search,
  Filter,
  Sliders,
  Plus,
  Trash2,
  RotateCcw,
  CheckCircle2,
  Sparkles,
  Layers,
  Maximize2,
  Type,
  Check,
  Award,
  BookOpen,
  Calendar,
  Building2,
  HelpCircle,
  FileDown,
  RefreshCw,
  Edit3,
  Upload,
  Download,
  AlertTriangle,
  FileText,
  X,
  FileCheck,
  CheckCircle,
  TrendingUp
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  Student,
  StudentClass,
  InstitutionalSettings,
  DigitalArchiveEntry,
  MCQSubjectConfig,
  MCQStudentScore,
  MCQTestRecord,
  StudentTestRecord
} from '../types';
import { triggerPrint } from '../lib/utils';
import { computeLetterGrade } from '../lib/studentTests';
import { SchoolLogo } from '../components/SchoolLogo';
import { createArchiveEntry } from '../lib/archiveService';
import { savePermanentRecord, loadPermanentRecord } from '../lib/indexedDBStorage';
import { CLOUD_CONFIG_UPDATED_EVENT, syncSharedConfigDoc } from '../lib/firestoreSync';

// Standard Grade Scale Helper
export const calculateGrade = (pct: number): string => {
  if (pct >= 80) return 'A-1';
  if (pct >= 70) return 'A';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  if (pct >= 33) return 'E';
  return 'Fail';
};

interface MCQMarksheetViewProps {
  students: Student[];
  settings: InstitutionalSettings;
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entry: DigitalArchiveEntry) => void;
  onUpsertStudentTestRecords?: (records: StudentTestRecord[]) => void;
}

const DEFAULT_SUBJECTS: MCQSubjectConfig[] = [
  { id: 'sub-sindhi', name: 'Sindhi (سنڌي)', code: 'SND', maxMarks: 20 },
  { id: 'sub-eng', name: 'English', code: 'ENG', maxMarks: 20 },
  { id: 'sub-math', name: 'Mathematics', code: 'MATH', maxMarks: 20 },
  { id: 'sub-sci', name: 'General Science', code: 'SCI', maxMarks: 20 },
  { id: 'sub-cmp', name: 'Computer (ڪمپيوٽر)', code: 'CMP', maxMarks: 20 },
  { id: 'sub-isl', name: 'Islamiat / Ethics', code: 'ISL', maxMarks: 20 },
  { id: 'sub-urdu', name: 'Urdu', code: 'URD', maxMarks: 20 },
  { id: 'sub-gk', name: 'General Knowledge', code: 'GK', maxMarks: 20 }
];

const ALL_CLASSES: StudentClass[] = [
  'ECE',
  'Kachi',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8'
];

export const MCQMarksheetView: React.FC<MCQMarksheetViewProps> = ({
  students,
  settings,
  archive,
  onSaveArchive,
  onAutoArchive,
  onUpsertStudentTestRecords
}) => {
  // Test Details State
  const [testTitle, setTestTitle] = useState<string>('Monthly MCQ Test / Diagnostic Assessment Sheet');
  const [testDate, setTestDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL'); // 'ALL' or specific class
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Dynamic Subject Selection
  const [availableSubjects, setAvailableSubjects] = useState<MCQSubjectConfig[]>(DEFAULT_SUBJECTS);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<Set<string>>(
    new Set(['sub-sindhi', 'sub-eng', 'sub-math', 'sub-sci', 'sub-cmp'])
  );

  // Student Scores: studentId -> { subjectId: score }
  const [scores, setScores] = useState<Record<string, Record<string, number | null>>>({});

  // Student Selection & Sorting State
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [sortMode, setSortMode] = useState<'marks_desc' | 'marks_asc' | 'roll_asc' | 'name_asc' | 'name_desc'>('marks_desc');
  const [filterSelectedOnly, setFilterSelectedOnly] = useState<boolean>(false);

  // Layout & Print Controls
  const [isControlsOpen, setIsControlsOpen] = useState<boolean>(true);
  const [marksheetLayoutMode, setMarksheetLayoutMode] = useState<'class_wise' | 'unified_merit'>('class_wise');
  const [fontSize, setFontSize] = useState<number>(8.5); // 7 to 12 pt
  const [rowDensity, setRowDensity] = useState<'compact' | 'standard' | 'relaxed' | 'roomy'>('standard');
  const [tableWidthPercent, setTableWidthPercent] = useState<number>(100);
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [rowsPerPage, setRowsPerPage] = useState<number>(0); // 0 = Auto, >0 = strict rows per page
  const [breakPerClass, setBreakPerClass] = useState<boolean>(false);
  const [showLogo, setShowLogo] = useState<boolean>(true);
  const [showSindhiName, setShowSindhiName] = useState<boolean>(true);
  const [showSurnameColumn, setShowSurnameColumn] = useState<boolean>(true);
  const [showFatherNameColumn, setShowFatherNameColumn] = useState<boolean>(true);
  const [showGradeColumn, setShowGradeColumn] = useState<boolean>(true);
  const [showPositionColumn, setShowPositionColumn] = useState<boolean>(true);
  const [showRemarksColumn, setShowRemarksColumn] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string>('');

  // Excel Template & Import State
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState<boolean>(false);
  const [templateClass, setTemplateClass] = useState<string>('ALL');
  const [templateSubjects, setTemplateSubjects] = useState<Set<string>>(
    new Set(['sub-sindhi', 'sub-eng', 'sub-math', 'sub-sci', 'sub-cmp'])
  );

  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [importSearchQuery, setImportSearchQuery] = useState<string>('');
  const [importPreviewData, setImportPreviewData] = useState<{
    headers: string[];
    rows: Array<{
      serial: number | string;
      className?: string;
      rollNo: number | string;
      grNo: string;
      name: string;
      fatherName: string;
      surname: string;
      matchedStudentId: string | null;
      matchedStudent?: Student;
      scores: Record<string, number | null>;
      totalObtained: number;
      percentage: number;
      grade: string;
      hasErrors?: boolean;
    }>;
    matchedSubjects: Array<{ id: string; name: string; colName: string }>;
    totalRows: number;
    matchedCount: number;
  } | null>(null);

  const excelFileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // Helper to apply parsed state safely
  const applyParsedState = (parsed: any) => {
    if (!parsed) return;
    if (parsed.testTitle) setTestTitle(parsed.testTitle);
    if (parsed.testDate) setTestDate(parsed.testDate);
    if (parsed.availableSubjects) {
      const migratedSubs = (parsed.availableSubjects as MCQSubjectConfig[]).map(s => {
        if (s.id === 'sub-sst' || s.name?.toLowerCase().includes('social studies') || s.code === 'SST') {
          return { id: 'sub-cmp', name: 'Computer (ڪمپيوٽر)', code: 'CMP', maxMarks: s.maxMarks || 20 };
        }
        return s;
      });
      setAvailableSubjects(migratedSubs);
    }
    if (parsed.selectedSubjectIds) {
      const migratedIds = (parsed.selectedSubjectIds as string[]).map(id => id === 'sub-sst' ? 'sub-cmp' : id);
      setSelectedSubjectIds(new Set(migratedIds));
    }
    if (parsed.scores) {
      // Migrate student scores from sub-sst to sub-cmp
      const migratedScores: Record<string, Record<string, number | null>> = {};
      Object.entries(parsed.scores as Record<string, Record<string, number | null>>).forEach(([stId, subScores]) => {
        migratedScores[stId] = {};
        Object.entries(subScores || {}).forEach(([subId, scoreVal]) => {
          const targetSubId = subId === 'sub-sst' ? 'sub-cmp' : subId;
          migratedScores[stId][targetSubId] = scoreVal;
        });
      });
      setScores(migratedScores);
    }
    if (parsed.fontSize) setFontSize(parsed.fontSize);
    if (parsed.rowDensity) setRowDensity(parsed.rowDensity);
    if (parsed.tableWidthPercent) setTableWidthPercent(parsed.tableWidthPercent);
    if (parsed.orientation) setOrientation(parsed.orientation);
    if (parsed.rowsPerPage !== undefined) setRowsPerPage(parsed.rowsPerPage);
    if (parsed.breakPerClass !== undefined) setBreakPerClass(parsed.breakPerClass);
    if (parsed.showLogo !== undefined) setShowLogo(parsed.showLogo);
    if (parsed.showSindhiName !== undefined) setShowSindhiName(parsed.showSindhiName);
    if (parsed.showSurnameColumn !== undefined) setShowSurnameColumn(parsed.showSurnameColumn);
    if (parsed.showGradeColumn !== undefined) setShowGradeColumn(parsed.showGradeColumn);
    if (parsed.showPositionColumn !== undefined) setShowPositionColumn(parsed.showPositionColumn);
    if (parsed.showRemarksColumn !== undefined) setShowRemarksColumn(parsed.showRemarksColumn);
    if (parsed.marksheetLayoutMode) setMarksheetLayoutMode(parsed.marksheetLayoutMode);
    if (parsed.sortMode) setSortMode(parsed.sortMode);
  };

  // Function to load/reload saved test config & scores from localStorage & IndexedDB Vault
  const loadSavedState = async (preferCloudLocalStorage = false) => {
    let parsed: any = null;
    try {
      const saved = localStorage.getItem('mcq_test_marksheet_state');
      if (saved) {
        parsed = JSON.parse(saved);
        applyParsedState(parsed);
        if (preferCloudLocalStorage) {
          savePermanentRecord('mcq_test_marksheet_state', parsed).catch(() => {});
          return;
        }
      }
    } catch (e) {
      console.warn('Could not load saved MCQ test state from localStorage', e);
    }

    // Rehydrate from permanent vault in IndexedDB on normal mount (ensures zero data loss across refresh)
    try {
      const vaultState = await loadPermanentRecord<any>('mcq_test_marksheet_state');
      if (vaultState && vaultState.scores && Object.keys(vaultState.scores).length > 0) {
        applyParsedState(vaultState);
      }
    } catch (err) {
      console.warn('Could not load from permanent vault:', err);
    }
  };

  // Load saved state on mount and listen to real-time OMR & Cloud Firestore sync events
  useEffect(() => {
    loadSavedState(false);

    const handleStorageUpdate = () => {
      loadSavedState(false);
    };
    const handleCloudUpdate = () => {
      loadSavedState(true);
    };

    window.addEventListener('storage', handleStorageUpdate);
    window.addEventListener('mcq_marksheet_updated', handleStorageUpdate);
    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, handleCloudUpdate);

    return () => {
      window.removeEventListener('storage', handleStorageUpdate);
      window.removeEventListener('mcq_marksheet_updated', handleStorageUpdate);
      window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, handleCloudUpdate);
    };
  }, []);

  // Initialize selectedStudentIds with all active students if empty
  useEffect(() => {
    if (students.length > 0 && selectedStudentIds.size === 0) {
      const activeIds = students
        .filter(s => s.status !== 'Struck Off' && s.status !== 'Transferred')
        .map(s => s.id);
      setSelectedStudentIds(new Set(activeIds));
    }
  }, [students]);

  // Auto-save state to both permanent IndexedDB Vault and LocalStorage
  const persistState = (override?: Record<string, any>) => {
    try {
      const stateToSave = {
        testTitle,
        testDate,
        availableSubjects,
        selectedSubjectIds: Array.from(selectedSubjectIds),
        scores,
        fontSize,
        rowDensity,
        tableWidthPercent,
        orientation,
        rowsPerPage,
        breakPerClass,
        showLogo,
        showSindhiName,
        showSurnameColumn,
        showGradeColumn,
        showPositionColumn,
        showRemarksColumn,
        marksheetLayoutMode,
        sortMode,
        ...override
      };
      
      // 1. Permanently save into IndexedDB Vault (survives any storage limits or quota issues)
      savePermanentRecord('mcq_test_marksheet_state', stateToSave).catch(e => console.warn('Vault save error for mcq state:', e));

      // 2. Cache into localStorage & push to Cloud Firestore
      localStorage.setItem('mcq_test_marksheet_state', JSON.stringify(stateToSave));
      window.dispatchEvent(new Event('mcq_marksheet_updated'));
      syncSharedConfigDoc('mcq_marksheet', 'exams', { state: stateToSave }).catch(() => {});
    } catch (e) {
      console.warn('LocalStorage save notice for mcq state:', e);
    }
  };

  // Active Selected Subjects
  const activeSubjects = useMemo(() => {
    return availableSubjects.filter(sub => selectedSubjectIds.has(sub.id));
  }, [availableSubjects, selectedSubjectIds]);

  // Total Max Marks of selected subjects
  const totalMaxMarks = useMemo(() => {
    return activeSubjects.reduce((acc, s) => acc + (Number(s.maxMarks) || 0), 0);
  }, [activeSubjects]);

  // Handle Score Input
  const handleScoreChange = (studentId: string, subjectId: string, valueStr: string) => {
    const val = valueStr === '' ? null : Math.max(0, Number(valueStr));
    setScores(prev => {
      const studentMap = { ...(prev[studentId] || {}) };
      if (val === null) {
        delete studentMap[subjectId];
      } else {
        studentMap[subjectId] = val;
      }
      const next = { ...prev, [studentId]: studentMap };
      persistState({ scores: next });
      return next;
    });
  };

  // Toggle Subject Selection
  const toggleSubject = (subId: string) => {
    setSelectedSubjectIds(prev => {
      const next = new Set(prev);
      if (next.has(subId)) {
        if (next.size > 1) next.delete(subId); // keep at least 1
      } else {
        next.add(subId);
      }
      persistState({ selectedSubjectIds: Array.from(next) });
      return next;
    });
  };

  // Update Max Marks for a subject
  const updateSubjectMaxMarks = (subId: string, maxMarks: number) => {
    setAvailableSubjects(prev => {
      const next = prev.map(s => s.id === subId ? { ...s, maxMarks: Math.max(1, maxMarks) } : s);
      persistState({ availableSubjects: next });
      return next;
    });
  };

  // Set Uniform Max Marks for all subjects
  const handleSetUniformMaxMarks = (marks: number) => {
    setAvailableSubjects(prev => {
      const next = prev.map(s => ({ ...s, maxMarks: marks }));
      persistState({ availableSubjects: next });
      return next;
    });
    setToastMessage(`Set max marks for all subjects to ${marks}.`);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Quick Sample Marks Generator
  const handleGenerateSampleMarks = () => {
    const nextScores: Record<string, Record<string, number | null>> = {};
    students.forEach(std => {
      nextScores[std.id] = {};
      activeSubjects.forEach(sub => {
        const max = sub.maxMarks || 20;
        // Random score between 50% and 100% of max
        const randomScore = Math.floor(max * (0.5 + Math.random() * 0.5));
        nextScores[std.id][sub.id] = randomScore;
      });
    });
    setScores(nextScores);
    persistState({ scores: nextScores });
    setToastMessage('Generated sample marks for all enrolled students!');
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Clear All Marks
  const handleClearAllMarks = () => {
    if (window.confirm('Are you sure you want to clear all entered student marks?')) {
      setScores({});
      persistState({ scores: {} });
      showToast('Cleared all marks.');
    }
  };

  // Excel Template Download Function
  const handleDownloadExcelTemplate = (targetClass: string = templateClass, subjectIds: Set<string> = templateSubjects) => {
    const targetStudents = (targetClass === 'ALL'
      ? students
      : students.filter(s => s.currentClass === targetClass)
    ).filter(s => s.status !== 'Struck Off' && s.status !== 'Transferred');

    if (targetStudents.length === 0) {
      showToast('⚠️ No active students found for the selected class filter.');
      return;
    }

    const activeSubList = availableSubjects.filter(s => subjectIds.has(s.id));
    if (activeSubList.length === 0) {
      showToast('⚠️ Please select at least one subject for the template.');
      return;
    }

    // Header row with explicit Class, Roll No, and GR No columns:
    // Serial No | Class | Roll No | GR No | Name | Father's Name | Surname | Subjects (choice mutabik)
    const headers = [
      'Serial No',
      'Class',
      'Roll No',
      'GR No',
      'Name',
      "Father's Name",
      'Surname',
      ...activeSubList.map(s => `${s.name} (Max: ${s.maxMarks})`)
    ];

    const dataRows = targetStudents.map((st, idx) => {
      const row: (string | number)[] = [
        idx + 1,
        st.currentClass || '',
        st.rollNo || (idx + 1),
        st.grNo || '',
        st.name || '',
        st.fatherName || '',
        st.casteSurname || ''
      ];

      activeSubList.forEach(sub => {
        const sc = scores[st.id]?.[sub.id];
        row.push(sc !== undefined && sc !== null ? sc : '');
      });

      return row;
    });

    const worksheetData = [headers, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(worksheetData);

    const colWidths = headers.map((h, i) => {
      let maxLen = h.length;
      dataRows.forEach(r => {
        const valStr = String(r[i] ?? '');
        if (valStr.length > maxLen) maxLen = valStr.length;
      });
      return { wch: Math.max(maxLen + 3, 11) };
    });
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MCQ Marks Entry');

    const instructionData = [
      ['MCQ TEST MARKS TEMPLATE - TEACHER GUIDELINES / هدايتون'],
      ['1. Enter the marks obtained by each student under each Subject column.'],
      ['2. Leave the cell empty or blank for absent students.'],
      ['3. Do NOT modify the "Class", "Roll No", "GR No", or "Name" header titles.'],
      ['4. Total Obtained Marks, Percentage, Grade, and Position are AUTOMATICALLY calculated upon import in the system.'],
      ['5. Click "Import Excel Marks" in the software to import this filled file.']
    ];
    const wsInstr = XLSX.utils.aoa_to_sheet(instructionData);
    wsInstr['!cols'] = [{ wch: 85 }];
    XLSX.utils.book_append_sheet(wb, wsInstr, 'Instructions');

    const cleanClass = targetClass === 'ALL' ? 'All_Classes' : targetClass.replace(/\s+/g, '_');
    const fileName = `MCQ_Marks_Template_${cleanClass}_${new Date().toISOString().split('T')[0]}.xlsx`;

    XLSX.writeFile(wb, fileName);
    setIsTemplateModalOpen(false);
    showToast(`✓ Excel template downloaded: ${fileName}`);
  };

  // Handle Excel File Selection & Parse
  const handleExcelFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      const sheet = wb.Sheets[firstSheetName];

      if (!sheet) {
        showToast('⚠️ No sheet found in the selected Excel file.');
        return;
      }

      const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      if (rawRows.length < 2) {
        showToast('⚠️ The Excel file is empty or missing data rows.');
        return;
      }

      let headerRowIndex = 0;
      for (let i = 0; i < Math.min(6, rawRows.length); i++) {
        const rowStr = rawRows[i].map((c: any) => String(c).toLowerCase()).join(' ');
        if (rowStr.includes('roll') || rowStr.includes('name') || rowStr.includes('serial') || rowStr.includes('s#') || rowStr.includes('gr') || rowStr.includes('class')) {
          headerRowIndex = i;
          break;
        }
      }

      const headerRow = rawRows[headerRowIndex].map((c: any) => String(c).trim());

      const findColIdx = (exactMatches: string[], partialKeywords: string[]) => {
        const exact = headerRow.findIndex(h => {
          const lower = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return exactMatches.some(k => lower === k.replace(/[^a-z0-9]/g, ''));
        });
        if (exact >= 0) return exact;

        return headerRow.findIndex(h => {
          const lower = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return partialKeywords.some(k => lower.includes(k.replace(/[^a-z0-9]/g, '')));
        });
      };

      const serialIdx = findColIdx(['serialno', 'serial', 'srno', 'sr', 'sno', 's#', 'no'], ['serial', 'sr#', 's#']);
      const classIdx = findColIdx(['class', 'currentclass', 'grade', 'standard', 'darja', 'jamaat'], ['class', 'grade', 'darja']);
      const rollIdx = findColIdx(['rollno', 'rollnumber', 'roll', 'seatno', 'seatnumber'], ['rollno', 'roll', 'seat']);
      const grIdx = findColIdx(['grno', 'grnumber', 'gr', 'admissionno', 'regno', 'regnumber'], ['grno', 'gr', 'admission', 'reg']);
      const fatherIdx = findColIdx(['fathername', 'fathersname', 'fname', 'father'], ['father', 'fname']);
      const surnameIdx = findColIdx(['surname', 'caste', 'tribe', 'cast'], ['surname', 'caste', 'tribe']);
      
      const nameIdx = headerRow.findIndex((h, idx) => {
        if (idx === fatherIdx) return false;
        const lower = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        return ['studentname', 'pupilname', 'candidatename', 'name', 'student'].includes(lower) ||
               (lower.includes('student') || (lower.includes('name') && !lower.includes('father') && !lower.includes('school')));
      });

      const metaCols = new Set([serialIdx, classIdx, rollIdx, grIdx, nameIdx, fatherIdx, surnameIdx].filter(idx => idx >= 0));

      const matchedSubjectCols: Array<{
        colIndex: number;
        headerName: string;
        subject: MCQSubjectConfig;
      }> = [];

      headerRow.forEach((colName, colIdx) => {
        if (metaCols.has(colIdx) || !colName) return;
        const cleanName = colName.replace(/\(.*?\)/g, '').replace(/\[.*?\]/g, '').trim().toLowerCase();

        const match = availableSubjects.find(sub => {
          const subLower = sub.name.toLowerCase();
          const codeLower = (sub.code || '').toLowerCase();
          return (
            subLower.includes(cleanName) ||
            cleanName.includes(subLower) ||
            (codeLower && cleanName.includes(codeLower))
          );
        });

        if (match) {
          matchedSubjectCols.push({
            colIndex: colIdx,
            headerName: colName,
            subject: match
          });
        }
      });

      if (matchedSubjectCols.length === 0) {
        showToast('⚠️ No matching subject columns found in Excel. Please check headers.');
        return;
      }

      const parsedRows: any[] = [];
      let matchCount = 0;

      for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
        const row = rawRows[r];
        if (!row || row.every((c: any) => c === '' || c === null || c === undefined)) continue;

        const serialVal = serialIdx >= 0 ? row[serialIdx] : r - headerRowIndex;
        const classVal = classIdx >= 0 ? String(row[classIdx]).trim() : '';
        const rollVal = rollIdx >= 0 ? String(row[rollIdx]).trim() : '';
        const grVal = grIdx >= 0 ? String(row[grIdx]).trim() : '';
        const nameVal = nameIdx >= 0 ? String(row[nameIdx]).trim() : '';
        const fatherVal = fatherIdx >= 0 ? String(row[fatherIdx]).trim() : '';
        const surnameVal = surnameIdx >= 0 ? String(row[surnameIdx]).trim() : '';

        // Normalize class from row if available
        let rowClass = '';
        if (classVal) {
          const lowerCls = classVal.toLowerCase().replace(/[^a-z0-9]/g, '');
          const matched = ALL_CLASSES.find(c => {
            const cClean = c.toLowerCase().replace(/[^a-z0-9]/g, '');
            const numOnly = c.replace(/[^0-9]/g, '');
            return cClean === lowerCls || (numOnly && lowerCls === numOnly) || lowerCls.includes(cClean);
          });
          if (matched) rowClass = matched;
        }
        if (!rowClass && selectedClassFilter !== 'ALL') {
          rowClass = selectedClassFilter;
        }

        let matchedStudent: Student | undefined = undefined;

        // 1. Try matching by exact GR number
        if (grVal) {
          const cleanGr = grVal.replace(/[^0-9a-zA-Z]/g, '').toLowerCase();
          const numGr = parseInt(cleanGr, 10);
          matchedStudent = students.find(s => {
            const sCleanGr = (s.grNo || '').toString().replace(/[^0-9a-zA-Z]/g, '').toLowerCase();
            if (sCleanGr === cleanGr) return true;
            if (!isNaN(numGr) && parseInt(sCleanGr, 10) === numGr) return true;
            return false;
          });
        }

        // 2. Try matching by Class + exact Roll number + Name validation (NEVER endsWith!)
        if (!matchedStudent && rollVal) {
          const cleanRoll = rollVal.replace(/[^0-9]/g, '');
          const numRoll = parseInt(cleanRoll, 10);
          if (!isNaN(numRoll) && cleanRoll.length > 0) {
            // Find all students with this exact roll number
            const exactRollMatches = students.filter(s => parseInt(String(s.rollNo).replace(/[^0-9]/g, ''), 10) === numRoll);

            if (rowClass) {
              // We have a class constraint! Match student in this specific class
              const classMatches = exactRollMatches.filter(s => s.currentClass === rowClass);
              if (classMatches.length === 1) {
                matchedStudent = classMatches[0];
              } else if (classMatches.length > 1 && nameVal) {
                // Disambiguate by name if multiple
                const cleanInputName = nameVal.toLowerCase().replace(/[^a-z0-9]/g, '');
                matchedStudent = classMatches.find(s => {
                  const sName = s.name.toLowerCase().replace(/[^a-z0-9]/g, '');
                  return sName.includes(cleanInputName) || cleanInputName.includes(sName);
                }) || classMatches[0];
              } else if (classMatches.length === 0 && nameVal) {
                // If no exact roll match in target class, check if student with matching name is in this class
                const cleanInputName = nameVal.toLowerCase().replace(/[^a-z0-9]/g, '');
                const cleanInputFather = fatherVal.toLowerCase().replace(/[^a-z0-9]/g, '');
                matchedStudent = students.find(s => {
                  if (s.currentClass !== rowClass) return false;
                  const sName = s.name.toLowerCase().replace(/[^a-z0-9]/g, '');
                  const sFather = (s.fatherName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                  if (cleanInputFather && sFather) {
                    return (sName.includes(cleanInputName) || cleanInputName.includes(sName)) &&
                           (sFather.includes(cleanInputFather) || cleanInputFather.includes(sFather));
                  }
                  return sName.includes(cleanInputName) || cleanInputName.includes(sName);
                });
              }
            } else {
              // No class constraint given
              if (exactRollMatches.length === 1 && !nameVal) {
                matchedStudent = exactRollMatches[0];
              } else if (exactRollMatches.length > 0 && nameVal) {
                // Match the student whose name or father name aligns
                const cleanInputName = nameVal.toLowerCase().replace(/[^a-z0-9]/g, '');
                const cleanInputFather = fatherVal.toLowerCase().replace(/[^a-z0-9]/g, '');
                matchedStudent = exactRollMatches.find(s => {
                  const sName = s.name.toLowerCase().replace(/[^a-z0-9]/g, '');
                  const sFather = (s.fatherName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                  if (cleanInputFather && sFather && (sFather.includes(cleanInputFather) || cleanInputFather.includes(sFather))) {
                    return true;
                  }
                  return sName.includes(cleanInputName) || cleanInputName.includes(sName);
                });
                if (!matchedStudent && exactRollMatches.length === 1) {
                  matchedStudent = exactRollMatches[0];
                }
              }
            }
          }
        }

        // 3. Try matching by Name + Father Name (within rowClass if known)
        if (!matchedStudent && nameVal) {
          const cleanInputName = nameVal.toLowerCase().replace(/[^a-z0-9]/g, '');
          const cleanInputFather = fatherVal.toLowerCase().replace(/[^a-z0-9]/g, '');
          const pool = rowClass ? students.filter(s => s.currentClass === rowClass) : students;
          matchedStudent = pool.find(s => {
            const sName = s.name.toLowerCase().replace(/[^a-z0-9]/g, '');
            const sFather = (s.fatherName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            if (cleanInputFather && sFather) {
              return (sName.includes(cleanInputName) || cleanInputName.includes(sName)) &&
                     (sFather.includes(cleanInputFather) || cleanInputFather.includes(sFather));
            }
            return sName === cleanInputName || (cleanInputName.length > 3 && sName.includes(cleanInputName));
          });
        }

        if (matchedStudent) matchCount++;

        const studentScores: Record<string, number | null> = {};
        let totalObt = 0;
        let subMaxSum = 0;
        let hasAnyScore = false;

        matchedSubjectCols.forEach(({ colIndex, subject }) => {
          const rawCell = row[colIndex];
          if (rawCell !== '' && rawCell !== null && rawCell !== undefined) {
            const num = Number(rawCell);
            if (!isNaN(num)) {
              const clamped = Math.max(0, num);
              studentScores[subject.id] = clamped;
              totalObt += clamped;
              subMaxSum += subject.maxMarks;
              hasAnyScore = true;
            } else {
              studentScores[subject.id] = null;
            }
          } else {
            studentScores[subject.id] = null;
          }
        });

        const pct = subMaxSum > 0 ? (totalObt / subMaxSum) * 100 : 0;
        const grade = hasAnyScore ? calculateGrade(pct) : '—';

        parsedRows.push({
          serial: serialVal,
          className: rowClass || (matchedStudent ? matchedStudent.currentClass : ''),
          rollNo: rollVal,
          grNo: grVal,
          name: nameVal || (matchedStudent ? matchedStudent.name : 'Unknown'),
          fatherName: fatherVal || (matchedStudent ? matchedStudent.fatherName : ''),
          surname: surnameVal || (matchedStudent ? matchedStudent.casteSurname : ''),
          matchedStudentId: matchedStudent ? matchedStudent.id : null,
          matchedStudent,
          scores: studentScores,
          totalObtained: totalObt,
          percentage: pct,
          grade,
          hasErrors: !matchedStudent
        });
      }

      setImportPreviewData({
        headers: headerRow,
        rows: parsedRows,
        matchedSubjects: matchedSubjectCols.map(m => ({
          id: m.subject.id,
          name: m.subject.name,
          colName: m.headerName
        })),
        totalRows: parsedRows.length,
        matchedCount: matchCount
      });

      setIsImportModalOpen(true);
    } catch (err) {
      console.error('Failed to parse Excel file:', err);
      showToast('❌ Error reading Excel file. Please ensure it is a valid .xlsx or .xls file.');
    }

    if (e.target) e.target.value = '';
  };

  // Re-link or update matched student for a specific row in import preview
  const handleUpdateRowMatchedStudent = (rowIndex: number, studentId: string) => {
    setImportPreviewData(prev => {
      if (!prev) return null;
      const targetStudent = students.find(s => s.id === studentId);
      const updatedRows = prev.rows.map((row, idx) => {
        if (idx !== rowIndex) return row;
        return {
          ...row,
          matchedStudentId: studentId || null,
          matchedStudent: targetStudent,
          hasErrors: !targetStudent
        };
      });
      const newMatchCount = updatedRows.filter(r => !!r.matchedStudentId).length;
      return {
        ...prev,
        rows: updatedRows,
        matchedCount: newMatchCount
      };
    });
  };

  // Confirm and Apply Imported Marks into System
  const handleConfirmImport = () => {
    if (!importPreviewData) return;

    let appliedStudentsCount = 0;
    const nextScores = { ...scores };

    importPreviewData.rows.forEach(row => {
      if (!row.matchedStudentId) return;

      if (!nextScores[row.matchedStudentId]) {
        nextScores[row.matchedStudentId] = {};
      }

      Object.entries(row.scores).forEach(([subId, val]) => {
        if (val !== null && val !== undefined) {
          nextScores[row.matchedStudentId][subId] = val;
        }
      });

      appliedStudentsCount++;
    });

    const newSelectedSubIds = new Set(selectedSubjectIds);
    importPreviewData.matchedSubjects.forEach(sub => {
      newSelectedSubIds.add(sub.id);
    });

    // Ensure all subjects exist in availableSubjects list
    const existingSubMap = new Map(availableSubjects.map(s => [s.id, s]));
    importPreviewData.matchedSubjects.forEach(sub => {
      if (!existingSubMap.has(sub.id)) {
        existingSubMap.set(sub.id, {
          id: sub.id,
          name: sub.name,
          code: sub.name.substring(0, 4).toUpperCase(),
          maxMarks: 20
        });
      }
    });
    const nextAvailableSubs = Array.from(existingSubMap.values());

    setAvailableSubjects(nextAvailableSubs);
    setSelectedSubjectIds(newSelectedSubIds);
    setScores(nextScores);

    // Save directly and atomically to localStorage
    persistState({
      scores: nextScores,
      availableSubjects: nextAvailableSubs,
      selectedSubjectIds: Array.from(newSelectedSubIds)
    });

    setIsImportModalOpen(false);
    setImportPreviewData(null);

    showToast(`✓ Successfully imported and saved marks for ${appliedStudentsCount} students across ${importPreviewData.matchedSubjects.length} subjects!`);
  };

  // Filter and Group Students Class-Wise with Z-A Sorting and Auto Serial Numbering
  const activeClassList = useMemo(() => {
    if (selectedClassFilter !== 'ALL') {
      return [selectedClassFilter as StudentClass];
    }
    // Find all classes that have students
    const classesPresent = new Set(students.map(s => s.currentClass));
    const sorted = ALL_CLASSES.filter(c => classesPresent.has(c));
    return sorted.length > 0 ? sorted : ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'] as StudentClass[];
  }, [students, selectedClassFilter]);

  // Computed Student Results per Class with Positions and Sort Mode
  const classGroupedData = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    return activeClassList.map(className => {
      const classStudents = students.filter(s => {
        if (s.currentClass !== className) return false;
        if (s.status === 'Struck Off' || s.status === 'Transferred') return false;
        if (!query) return true;
        const nameMatch = (s.name || '').toLowerCase().includes(query);
        const fatherMatch = (s.fatherName || '').toLowerCase().includes(query);
        const casteMatch = (s.casteSurname || '').toLowerCase().includes(query);
        const grMatch = (s.grNo || '').toLowerCase().includes(query);
        return nameMatch || fatherMatch || casteMatch || grMatch;
      });

      // Calculate totals, percentages, and grades for sorting & positions
      const evaluated = classStudents.map(std => {
        const stdScores = scores[std.id] || {};
        let obtained = 0;
        let hasAnyScore = false;

        activeSubjects.forEach(sub => {
          const score = stdScores[sub.id];
          if (score !== null && score !== undefined) {
            obtained += Number(score);
            hasAnyScore = true;
          }
        });

        const percentage = totalMaxMarks > 0 ? (obtained / totalMaxMarks) * 100 : 0;
        const grade = hasAnyScore ? calculateGrade(percentage) : '—';
        const isSelected = selectedStudentIds.has(std.id);

        return {
          student: std,
          stdScores,
          obtained,
          percentage,
          grade,
          hasAnyScore,
          isSelected
        };
      });

      // Sort students by obtained marks descending to calculate positions (1st, 2nd, 3rd)
      const sortedByMarksForPos = [...evaluated].sort((a, b) => b.obtained - a.obtained);

      // Assign position (1st, 2nd, 3rd, etc.)
      const positionMap = new Map<string, string>();
      let currentPos = 1;

      sortedByMarksForPos.forEach((item, index) => {
        if (!item.hasAnyScore) {
          positionMap.set(item.student.id, '—');
          return;
        }
        if (index > 0 && item.obtained === sortedByMarksForPos[index - 1].obtained) {
          // Tie
          positionMap.set(item.student.id, positionMap.get(sortedByMarksForPos[index - 1].student.id) || `${currentPos}`);
        } else {
          currentPos = index + 1;
          const posSuffix = currentPos === 1 ? '1st' : currentPos === 2 ? '2nd' : currentPos === 3 ? '3rd' : `${currentPos}th`;
          positionMap.set(item.student.id, posSuffix);
        }
      });

      // Apply User-Selected Sorting (Default: Z-A / Highest Marks to Lowest Marks)
      const sortedList = [...evaluated].sort((a, b) => {
        if (sortMode === 'marks_desc') {
          // Z-A by marks (Highest marks first)
          if (b.obtained !== a.obtained) return b.obtained - a.obtained;
          return (Number(a.student.rollNo) || 0) - (Number(b.student.rollNo) || 0);
        } else if (sortMode === 'marks_asc') {
          // A-Z by marks (Lowest marks first)
          if (a.obtained !== b.obtained) return a.obtained - b.obtained;
          return (Number(a.student.rollNo) || 0) - (Number(b.student.rollNo) || 0);
        } else if (sortMode === 'roll_asc') {
          return (Number(a.student.rollNo) || 0) - (Number(b.student.rollNo) || 0);
        } else if (sortMode === 'name_asc') {
          return (a.student.name || '').localeCompare(b.student.name || '');
        } else if (sortMode === 'name_desc') {
          return (b.student.name || '').localeCompare(a.student.name || '');
        }
        return 0;
      });

      // Map back with position string and dynamic S# index for selected items
      let sequentialSerial = 1;
      const finalStudents = sortedList.map(item => {
        const serialNo = item.isSelected ? sequentialSerial++ : null;
        return {
          ...item,
          position: positionMap.get(item.student.id) || '—',
          serialNumber: serialNo
        };
      });

      const selectedCount = finalStudents.filter(f => f.isSelected).length;

      return {
        className,
        students: finalStudents,
        totalEnrolled: finalStudents.length,
        selectedCount,
        classMaxMarks: totalMaxMarks,
        classAverage: finalStudents.length > 0 
          ? (finalStudents.reduce((a, b) => a + b.percentage, 0) / finalStudents.length).toFixed(1)
          : '0.0'
      };
    });
  }, [students, activeClassList, scores, activeSubjects, totalMaxMarks, searchQuery, sortMode, selectedStudentIds]);

  // Unified Overall Merit List across all classes (ranked top-to-bottom by obtained marks)
  const unifiedMeritStudents = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const filtered = students.filter(s => {
      if (s.status === 'Struck Off' || s.status === 'Transferred') return false;
      if (selectedClassFilter !== 'ALL' && s.currentClass !== selectedClassFilter) return false;
      if (!query) return true;
      const nameMatch = (s.name || '').toLowerCase().includes(query);
      const fatherMatch = (s.fatherName || '').toLowerCase().includes(query);
      const casteMatch = (s.casteSurname || '').toLowerCase().includes(query);
      const grMatch = (s.grNo || '').toLowerCase().includes(query);
      const classMatch = (s.currentClass || '').toLowerCase().includes(query);
      return nameMatch || fatherMatch || casteMatch || grMatch || classMatch;
    });

    const evaluated = filtered.map(std => {
      const stdScores = scores[std.id] || {};
      let obtained = 0;
      let hasAnyScore = false;

      activeSubjects.forEach(sub => {
        const score = stdScores[sub.id];
        if (score !== null && score !== undefined) {
          obtained += Number(score);
          hasAnyScore = true;
        }
      });

      const percentage = totalMaxMarks > 0 ? (obtained / totalMaxMarks) * 100 : 0;
      const grade = hasAnyScore ? calculateGrade(percentage) : '—';
      const isSelected = selectedStudentIds.has(std.id);

      return {
        student: std,
        stdScores,
        obtained,
        percentage,
        grade,
        hasAnyScore,
        isSelected
      };
    });

    // Default: Sort by obtained marks descending (Z-A / Top to Bottom)
    const sorted = [...evaluated].sort((a, b) => {
      if (sortMode === 'marks_asc') {
        if (a.obtained !== b.obtained) return a.obtained - b.obtained;
      } else if (sortMode === 'roll_asc') {
        return (Number(a.student.rollNo) || 0) - (Number(b.student.rollNo) || 0);
      } else if (sortMode === 'name_asc') {
        return (a.student.name || '').localeCompare(b.student.name || '');
      } else if (sortMode === 'name_desc') {
        return (b.student.name || '').localeCompare(a.student.name || '');
      } else {
        // marks_desc: Highest marks to Lowest marks
        if (b.obtained !== a.obtained) return b.obtained - a.obtained;
      }
      return (Number(a.student.rollNo) || 0) - (Number(b.student.rollNo) || 0);
    });

    let currentPos = 1;
    let sequentialSerial = 1;
    return sorted.map((item, idx) => {
      let pos = '—';
      if (item.hasAnyScore) {
        if (idx > 0 && item.obtained === sorted[idx - 1].obtained) {
          pos = `${currentPos}`;
        } else {
          currentPos = idx + 1;
          const posSuffix = currentPos === 1 ? '1st' : currentPos === 2 ? '2nd' : currentPos === 3 ? '3rd' : `${currentPos}th`;
          pos = posSuffix;
        }
      }
      const serialNo = item.isSelected ? sequentialSerial++ : null;
      return {
        ...item,
        position: pos,
        serialNumber: serialNo
      };
    });
  }, [students, scores, activeSubjects, totalMaxMarks, searchQuery, sortMode, selectedStudentIds, selectedClassFilter]);

  // Total Students Displayed & Selected
  const totalStudentsCount = useMemo(() => {
    return classGroupedData.reduce((acc, c) => acc + c.students.length, 0);
  }, [classGroupedData]);

  const totalSelectedCount = useMemo(() => {
    return classGroupedData.reduce((acc, c) => acc + c.selectedCount, 0);
  }, [classGroupedData]);

  // Selection Action Handlers
  const handleToggleStudent = (studentId: string) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    const allIds = students
      .filter(s => s.status !== 'Struck Off' && s.status !== 'Transferred')
      .map(s => s.id);
    setSelectedStudentIds(new Set(allIds));
    setToastMessage(`Selected all ${allIds.length} students`);
    setTimeout(() => setToastMessage(''), 2000);
  };

  const handleDeselectAll = () => {
    setSelectedStudentIds(new Set());
    setToastMessage('Deselected all students');
    setTimeout(() => setToastMessage(''), 2000);
  };

  const handleSelectOnlyWithMarks = () => {
    const withMarksIds = students.filter(s => {
      const stdScores = scores[s.id];
      if (!stdScores) return false;
      return Object.values(stdScores).some(v => v !== null && v !== undefined);
    }).map(s => s.id);

    setSelectedStudentIds(new Set(withMarksIds));
    setToastMessage(`Selected ${withMarksIds.length} students with marks`);
    setTimeout(() => setToastMessage(''), 2500);
  };

  const handleToggleClassSelection = (className: string) => {
    const classGroup = classGroupedData.find(g => g.className === className);
    if (!classGroup) return;

    const classStdIds = classGroup.students.map(s => s.student.id);
    const allSelected = classStdIds.every(id => selectedStudentIds.has(id));

    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      if (allSelected) {
        classStdIds.forEach(id => next.delete(id));
      } else {
        classStdIds.forEach(id => next.add(id));
      }
      return next;
    });
  };

  // Row Density Styling
  const getRowPaddingClass = () => {
    switch (rowDensity) {
      case 'compact': return 'py-1 px-1.5 leading-tight';
      case 'relaxed': return 'py-3 px-3 leading-normal';
      case 'roomy': return 'py-4 px-3.5 leading-relaxed';
      case 'standard':
      default: return 'py-2 px-2 leading-snug';
    }
  };

  const getPrintPaddingCss = () => {
    switch (rowDensity) {
      case 'compact': return '2px 3px';
      case 'relaxed': return '6px 6px';
      case 'roomy': return '8px 8px';
      case 'standard':
      default: return '4px 4px';
    }
  };

  // Dynamic Column Count Calculation
  const totalColumns = useMemo(() => {
    let count = 1; // S#
    if (marksheetLayoutMode === 'unified_merit') count += 1; // Class column
    count += 1; // Student Name
    if (showFatherNameColumn) count += 1;
    if (showSurnameColumn) count += 1;
    count += activeSubjects.length; // Subjects
    count += 1; // Total Marks
    count += 1; // Obtained Marks
    count += 1; // Percentage
    if (showGradeColumn) count += 1; // Grade
    if (showPositionColumn) count += 1;
    if (showRemarksColumn) count += 1;
    return count;
  }, [marksheetLayoutMode, showFatherNameColumn, showSurnameColumn, activeSubjects.length, showGradeColumn, showPositionColumn, showRemarksColumn]);

  // Sync entered MCQ scores to permanent per-student history
  const syncMCQToPermanentHistory = (showFeedback: boolean = false) => {
    if (!onUpsertStudentTestRecords || totalMaxMarks <= 0) return 0;
    const cleanDate = testDate || new Date().toISOString().split('T')[0];
    const cleanTitle = (testTitle || 'MCQ Test').trim();
    const subjSummary = activeSubjects.map(s => s.code || s.name.split(' ')[0]).join(', ');
    const newRecords: StudentTestRecord[] = [];

    students.forEach(student => {
      const stdScores = scores[student.id];
      if (!stdScores) return;
      const hasAnyScore = activeSubjects.some(sub => {
        const val = stdScores[sub.id];
        return val !== null && val !== undefined;
      });
      if (!hasAnyScore) return;

      const obtained = activeSubjects.reduce((acc, sub) => acc + (Number(stdScores[sub.id]) || 0), 0);
      const pct = totalMaxMarks > 0 ? Number(((obtained / totalMaxMarks) * 100).toFixed(2)) : 0;
      const sourceId = `mcq-${cleanDate}-${cleanTitle}-${student.id}`.toLowerCase().replace(/\s+/g, '_');

      newRecords.push({
        id: `strec-${Date.now()}-${student.id}`,
        studentId: student.id,
        testType: 'MCQ Test',
        testTitle: cleanTitle,
        subjectName: subjSummary || 'MCQ Subjects',
        testDate: cleanDate,
        academicYear: settings.currentAcademicYear,
        studentClass: student.currentClass,
        totalMarks: totalMaxMarks,
        obtainedMarks: obtained,
        percentage: pct,
        grade: computeLetterGrade(pct),
        isPassed: pct >= 33,
        source: 'mcq_marksheet',
        sourceId,
        createdAt: new Date().toISOString()
      });
    });

    if (newRecords.length > 0) {
      onUpsertStudentTestRecords(newRecords);
    }
    if (showFeedback) {
      setToastMessage(
        newRecords.length > 0
          ? `Saved ${newRecords.length} MCQ test records (${cleanDate}) to permanent Student History!`
          : 'Enter at least one student score before saving to test history.'
      );
      setTimeout(() => setToastMessage(''), 3500);
    }
    return newRecords.length;
  };

  // Archive & Print Handlers
  const handlePrintAndArchive = (printAfter: boolean = true) => {
    syncMCQToPermanentHistory(false);
    if (onAutoArchive) {
      const el = document.getElementById('mcq-marksheet-printable-table');
      const htmlContent = el ? el.outerHTML : '';
      const entry = createArchiveEntry({
        title: `${testTitle} - ${selectedClassFilter === 'ALL' ? 'All Classes' : selectedClassFilter} (${totalStudentsCount} Students)`,
        category: 'Result',
        fileName: `MCQ_Marksheet_${selectedClassFilter}_${Date.now()}.html`,
        htmlContent,
        metadata: {
          testTitle,
          testDate,
          totalStudents: totalStudentsCount,
          selectedClass: selectedClassFilter,
          subjectsCount: activeSubjects.length,
          totalMaxMarks,
          academicYear: settings.currentAcademicYear
        }
      });
      onAutoArchive(entry);
      setToastMessage(`✓ Saved high-fidelity copy of MCQ Marksheet to Digital Archive Vault!`);
      setTimeout(() => setToastMessage(''), 4000);
    }
    if (printAfter) {
      triggerPrint();
    }
  };

  return (
    <div className="space-y-5">
      {/* High-Precision Print Stylesheet */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page {
            size: A4 ${orientation} !important;
            margin: ${orientation === 'landscape' ? '3mm 3mm 3mm 3mm' : '4mm 4mm 4mm 4mm'} !important;
          }
          html, body {
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print,
          nav, aside, header, .sidebar, button, input[type="checkbox"], input[type="text"]:not(.allow-print) {
            display: none !important;
          }
          .mcq-printable-container {
            width: ${tableWidthPercent}% !important;
            max-width: 100% !important;
            margin: 0 auto !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            background: #ffffff !important;
            overflow: visible !important;
            display: block !important;
          }
          .overflow-x-auto {
            overflow: visible !important;
            width: 100% !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
            font-size: ${fontSize}pt !important;
            table-layout: auto !important;
            border: 1.5px solid #0f172a !important;
          }
          thead {
            display: table-header-group !important;
          }
          tbody tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          th {
            padding: ${getPrintPaddingCss()} !important;
            background-color: #f1f5f9 !important;
            -webkit-print-color-adjust: exact !important;
            border: 1px solid #0f172a !important;
            color: #0f172a !important;
            font-size: ${Math.max(7.5, fontSize * 0.95)}pt !important;
          }
          td {
            padding: ${getPrintPaddingCss()} !important;
            border: 1px solid #0f172a !important;
            font-size: ${fontSize}pt !important;
            color: #0f172a !important;
            word-wrap: break-word !important;
            overflow-wrap: break-word !important;
            white-space: normal !important;
          }
          .print-header-repeat th {
            border: none !important;
            border-bottom: 2px solid #0f172a !important;
            background-color: #ffffff !important;
            padding: 4px 6px 8px 6px !important;
          }
          .print-meta-subbar th {
            border: 1px solid #0f172a !important;
            background-color: #f8fafc !important;
            padding: 3px 6px !important;
          }
          .class-merged-banner {
            background-color: #e2e8f0 !important;
            -webkit-print-color-adjust: exact !important;
            border: 1.5px solid #0f172a !important;
            font-weight: 900 !important;
            font-size: ${fontSize * 1.15}pt !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          ${breakPerClass ? `
            .class-section-wrapper {
              page-break-before: always !important;
              break-before: page !important;
            }
            .class-section-wrapper:first-child {
              page-break-before: auto !important;
              break-before: auto !important;
            }
          ` : ''}
          ${rowsPerPage > 0 ? `
            .row-page-break {
              page-break-after: always !important;
              break-after: page !important;
            }
          ` : ''}
        }
      `}} />

      {/* Top Header & Action Card */}
      <div className="no-print bg-white border border-slate-200 p-5 rounded-2xl shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-xs">
            <FileSpreadsheet size={24} />
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-black text-slate-900 flex items-center gap-2">
              MCQ Test & Assessment Marks Sheet
              <span className="text-xs font-mono font-bold bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full border border-indigo-200">
                Class-Wise Award List
              </span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Multi-subject MCQ evaluation, dynamic columns, auto-percentage & class positions with edge-to-edge printing.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Customizer Toggle */}
          <button
            onClick={() => setIsControlsOpen(!isControlsOpen)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              isControlsOpen
                ? 'bg-indigo-50 border-indigo-300 text-indigo-700 shadow-2xs'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Sliders size={14} className={isControlsOpen ? 'text-indigo-600' : 'text-slate-500'} />
            <span>{isControlsOpen ? 'Hide Controls' : 'Layout & Print Controls'}</span>
          </button>

          {/* Excel Template Download Button */}
          <button
            onClick={() => {
              setTemplateClass(selectedClassFilter);
              setTemplateSubjects(new Set(selectedSubjectIds));
              setIsTemplateModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-300 text-teal-800 text-xs font-bold transition-colors cursor-pointer shadow-2xs"
            title="Download formatted Excel template for entering student marks"
          >
            <FileSpreadsheet size={14} className="text-teal-600" />
            <span>Excel Template (ٽيمپليٽ)</span>
          </button>

          {/* Import Marks from Excel */}
          <button
            onClick={() => excelFileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition-all cursor-pointer"
            title="Upload filled Excel sheet to automatically import marks into system"
          >
            <Upload size={14} />
            <span>Import Excel Marks (امپورٽ)</span>
          </button>
          <input
            type="file"
            ref={excelFileInputRef}
            accept=".xlsx, .xls, .csv"
            onChange={handleExcelFileSelect}
            className="hidden"
          />

          {/* Quick Demo Sample Fill */}
          <button
            onClick={handleGenerateSampleMarks}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-xs font-bold transition-colors cursor-pointer"
            title="Auto-fill sample MCQ marks for quick demonstration"
          >
            <Sparkles size={14} className="text-amber-600" />
            <span>Fill Demo Marks</span>
          </button>

          {/* Clear Marks */}
          <button
            onClick={handleClearAllMarks}
            className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-slate-600 hover:text-rose-700 text-xs font-bold transition-colors cursor-pointer"
            title="Clear all student marks"
          >
            <RotateCcw size={13} />
          </button>

          {/* Save to Permanent Student Test History */}
          {onUpsertStudentTestRecords && (
            <button
              onClick={() => syncMCQToPermanentHistory(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-800 text-xs font-bold transition-colors cursor-pointer shadow-2xs"
              title="Save entered MCQ scores permanently to every student's test history & graph"
            >
              <TrendingUp size={14} className="text-indigo-700" />
              <span>Save Test History</span>
            </button>
          )}

          {/* Save to Vault */}
          <button
            onClick={() => handlePrintAndArchive(false)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs font-bold transition-colors cursor-pointer shadow-2xs"
          >
            <Archive size={14} className="text-emerald-700" />
            <span>Save to Archive</span>
          </button>

          {/* Primary Print Button */}
          <button
            onClick={() => handlePrintAndArchive(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
          >
            <Printer size={15} />
            <span>Print Marksheet</span>
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="no-print bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Interactive Controls Drawer */}
      {isControlsOpen && (
        <div className="no-print bg-gradient-to-r from-slate-50 via-indigo-50/30 to-slate-50 border border-indigo-200/80 p-4.5 rounded-2xl shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between border-b border-indigo-100 pb-3 gap-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                ⚙️
              </span>
              <h3 className="font-bold text-xs text-slate-900">
                Sheet Layout, Subject Picker, Font & Row Controls (سائيز، مضامين، ۽ قطارن جا ڪنٽرول)
              </h3>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Quick Max Marks:</span>
              {[10, 20, 25, 50, 100].map(m => (
                <button
                  key={m}
                  onClick={() => handleSetUniformMaxMarks(m)}
                  className="px-2 py-0.5 rounded bg-white hover:bg-indigo-50 text-indigo-700 font-bold border border-slate-200 text-[11px] transition-colors cursor-pointer"
                >
                  {m} Marks
                </button>
              ))}
            </div>
          </div>

          {/* Test Metadata Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-700 font-bold mb-1">Assessment / Test Title</label>
              <input
                type="text"
                value={testTitle}
                onChange={(e) => {
                  setTestTitle(e.target.value);
                  persistState({ testTitle: e.target.value });
                }}
                placeholder="e.g. Monthly MCQ Test / Diagnostic Assessment"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Test Date</label>
              <input
                type="date"
                value={testDate}
                onChange={(e) => {
                  setTestDate(e.target.value);
                  persistState({ testDate: e.target.value });
                }}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-mono text-slate-900 focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Print Orientation</label>
              <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
                <button
                  onClick={() => { setOrientation('landscape'); persistState({ orientation: 'landscape' }); }}
                  className={`flex-1 py-1 rounded text-center font-bold text-[11px] transition-all cursor-pointer ${
                    orientation === 'landscape' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  A4 Landscape (Wide)
                </button>
                <button
                  onClick={() => { setOrientation('portrait'); persistState({ orientation: 'portrait' }); }}
                  className={`flex-1 py-1 rounded text-center font-bold text-[11px] transition-all cursor-pointer ${
                    orientation === 'portrait' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  A4 Portrait (Tall)
                </button>
              </div>
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Print Layout Mode</label>
              <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
                <button
                  onClick={() => { setMarksheetLayoutMode('class_wise'); persistState({ marksheetLayoutMode: 'class_wise' }); }}
                  className={`flex-1 py-1 rounded text-center font-bold text-[10.5px] transition-all cursor-pointer ${
                    marksheetLayoutMode === 'class_wise' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                  title="Group students by Class with individual class banners and headers"
                >
                  📑 Class-Wise
                </button>
                <button
                  onClick={() => { setMarksheetLayoutMode('unified_merit'); persistState({ marksheetLayoutMode: 'unified_merit' }); }}
                  className={`flex-1 py-1 rounded text-center font-bold text-[10.5px] transition-all cursor-pointer ${
                    marksheetLayoutMode === 'unified_merit' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                  title="Print all selected students from top to bottom by marks without class separation"
                >
                  🏆 Top-to-Bottom
                </button>
              </div>
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Rows Per Page Break</label>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setRowsPerPage(val);
                  persistState({ rowsPerPage: val });
                }}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500"
              >
                <option value={0}>Auto Flow (Natural Flow)</option>
                <option value={10}>Strict 10 Rows / Page</option>
                <option value={12}>Strict 12 Rows / Page</option>
                <option value={15}>Strict 15 Rows / Page</option>
                <option value={18}>Strict 18 Rows / Page</option>
                <option value={20}>Strict 20 Rows / Page</option>
                <option value={25}>Strict 25 Rows / Page</option>
              </select>
            </div>
          </div>

          {/* Dynamic Subject Picker with Max Marks Inputs */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                <BookOpen size={14} className="text-indigo-600" />
                <span>Select Subjects for MCQ Table (Check to Add Column):</span>
              </label>
              <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                {activeSubjects.length} Subjects Active • Total Max Marks: {totalMaxMarks}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-8 gap-2">
              {availableSubjects.map(sub => {
                const isSelected = selectedSubjectIds.has(sub.id);
                return (
                  <div
                    key={sub.id}
                    className={`p-2 rounded-xl border transition-all flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'bg-indigo-50/70 border-indigo-300 ring-1 ring-indigo-200'
                        : 'bg-slate-50/60 border-slate-200 opacity-60'
                    }`}
                  >
                    <label className="flex items-start gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSubject(sub.id)}
                        className="w-3.5 h-3.5 mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                      <span className="font-bold text-[11px] text-slate-900 leading-tight">
                        {sub.name}
                      </span>
                    </label>

                    {isSelected && (
                      <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-indigo-100">
                        <span>Max:</span>
                        <input
                          type="number"
                          min="1"
                          max="500"
                          value={sub.maxMarks}
                          onChange={(e) => updateSubjectMaxMarks(sub.id, Number(e.target.value))}
                          className="w-12 bg-white border border-indigo-200 rounded px-1 py-0.5 text-center font-bold text-indigo-900 text-[10.5px]"
                          title="Set max marks for this subject"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Granular Sliders: Font, Row Density, Table Width, Column Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {/* Font Size */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 flex items-center gap-1">
                  <Type size={13} className="text-indigo-600" />
                  <span>Font Size:</span>
                </span>
                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded text-[11px]">
                  {fontSize} pt
                </span>
              </div>
              <input
                type="range"
                min="7"
                max="11"
                step="0.5"
                value={fontSize}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setFontSize(val);
                  persistState({ fontSize: val });
                }}
                className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                <span>Compact (7.5pt)</span>
                <span>Standard (8.5pt)</span>
                <span>Large (10pt)</span>
              </div>
            </div>

            {/* Row Density */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 flex items-center gap-1">
                  <Layers size={13} className="text-indigo-600" />
                  <span>Row Height:</span>
                </span>
                <span className="font-bold text-indigo-700 uppercase text-[10px] bg-indigo-50 px-1.5 py-0.5 rounded">
                  {rowDensity}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['compact', 'standard', 'relaxed', 'roomy'] as const).map(d => (
                  <button
                    key={d}
                    onClick={() => { setRowDensity(d); persistState({ rowDensity: d }); }}
                    className={`py-1 text-[10.5px] font-bold rounded capitalize border transition-all cursor-pointer ${
                      rowDensity === d
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {d === 'compact' ? 'Tight' : d === 'standard' ? 'Normal' : d === 'relaxed' ? 'Roomy' : 'Tall'}
                  </button>
                ))}
              </div>
            </div>

            {/* Table Width */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 flex items-center gap-1">
                  <Maximize2 size={13} className="text-indigo-600" />
                  <span>Table Width:</span>
                </span>
                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded text-[11px]">
                  {tableWidthPercent}% (Edge)
                </span>
              </div>
              <div className="flex gap-1">
                {[100, 98, 95].map(w => (
                  <button
                    key={w}
                    onClick={() => { setTableWidthPercent(w); persistState({ tableWidthPercent: w }); }}
                    className={`flex-1 py-1 text-[10.5px] font-bold rounded border transition-all cursor-pointer ${
                      tableWidthPercent === w
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {w === 100 ? '100% (Edges)' : `${w}%`}
                  </button>
                ))}
              </div>
            </div>

            {/* Column Toggles */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/80 space-y-1.5">
              <span className="font-bold text-slate-800 block text-xs">Toggle Extra Columns:</span>
              <div className="grid grid-cols-2 gap-1 text-[10.5px]">
                <button
                  onClick={() => { setShowSurnameColumn(!showSurnameColumn); persistState({ showSurnameColumn: !showSurnameColumn }); }}
                  className={`px-2 py-1 rounded font-semibold border flex items-center justify-between cursor-pointer ${
                    showSurnameColumn ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span>Surname</span>
                  {showSurnameColumn && <Check size={11} className="text-emerald-600 shrink-0" />}
                </button>
                <button
                  onClick={() => { setShowGradeColumn(!showGradeColumn); persistState({ showGradeColumn: !showGradeColumn }); }}
                  className={`px-2 py-1 rounded font-semibold border flex items-center justify-between cursor-pointer ${
                    showGradeColumn ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span>Grade (گريڊ)</span>
                  {showGradeColumn && <Check size={11} className="text-emerald-600 shrink-0" />}
                </button>
                <button
                  onClick={() => { setShowPositionColumn(!showPositionColumn); persistState({ showPositionColumn: !showPositionColumn }); }}
                  className={`px-2 py-1 rounded font-semibold border flex items-center justify-between cursor-pointer ${
                    showPositionColumn ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span>Position</span>
                  {showPositionColumn && <Check size={11} className="text-emerald-600 shrink-0" />}
                </button>
                <button
                  onClick={() => { setBreakPerClass(!breakPerClass); persistState({ breakPerClass: !breakPerClass }); }}
                  className={`px-2 py-1 rounded font-semibold border flex items-center justify-between cursor-pointer ${
                    breakPerClass ? 'bg-indigo-50 text-indigo-800 border-indigo-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span>Class Page Break</span>
                  {breakPerClass && <Check size={11} className="text-indigo-600 shrink-0" />}
                </button>
                <button
                  onClick={() => { setShowRemarksColumn(!showRemarksColumn); persistState({ showRemarksColumn: !showRemarksColumn }); }}
                  className={`px-2 py-1 rounded font-semibold border flex items-center justify-between cursor-pointer ${
                    showRemarksColumn ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span>Remarks</span>
                  {showRemarksColumn && <Check size={11} className="text-emerald-600 shrink-0" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Class Filter Bar, Sorting, Selection & Search */}
      <div className="no-print bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-3">
        {/* Top Row: Class Tabs & Search */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Class Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto w-full md:w-auto">
            <button
              onClick={() => setSelectedClassFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                selectedClassFilter === 'ALL'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Classes ({students.length})
            </button>
            {ALL_CLASSES.map(cls => {
              const count = students.filter(s => s.currentClass === cls && s.status !== 'Struck Off').length;
              if (count === 0 && selectedClassFilter !== cls) return null;
              return (
                <button
                  key={cls}
                  onClick={() => setSelectedClassFilter(cls)}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                    selectedClassFilter === cls
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cls} ({count})
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div className="w-full md:w-64 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Student, Father, Caste..."
              className="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl pl-8.5 pr-3 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Bottom Row: Selection Actions & Z-A Sorting Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 text-xs">
          {/* Student Selection Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-700 flex items-center gap-1 mr-1">
              <span>Selected for Print:</span>
              <span className="font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full border border-indigo-200 text-[11px] font-bold">
                {totalSelectedCount} / {totalStudentsCount}
              </span>
            </span>

            <button
              onClick={handleSelectAll}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] transition-colors cursor-pointer"
            >
              Select All
            </button>
            <button
              onClick={handleDeselectAll}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] transition-colors cursor-pointer"
            >
              Deselect All
            </button>
            <button
              onClick={handleSelectOnlyWithMarks}
              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-[11px] transition-colors cursor-pointer"
            >
              Only With Marks
            </button>
          </div>

          {/* Quick Layout Mode & Sort Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Layout Toggle: Class-Wise vs Unified Top-to-Bottom */}
            <div className="flex items-center rounded-xl border border-slate-300 bg-slate-100 p-0.5">
              <button
                onClick={() => { setMarksheetLayoutMode('class_wise'); persistState({ marksheetLayoutMode: 'class_wise' }); }}
                className={`px-2.5 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer flex items-center gap-1 ${
                  marksheetLayoutMode === 'class_wise' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-700 hover:text-slate-900'
                }`}
                title="Class-wise grouping with separate headers"
              >
                <span>📑 Class-Wise</span>
              </button>
              <button
                onClick={() => { setMarksheetLayoutMode('unified_merit'); persistState({ marksheetLayoutMode: 'unified_merit' }); }}
                className={`px-2.5 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer flex items-center gap-1 ${
                  marksheetLayoutMode === 'unified_merit' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-700 hover:text-slate-900'
                }`}
                title="Print all selected students from top to bottom by marks without class separation"
              >
                <span>🏆 Top-to-Bottom (No Class Split)</span>
              </button>
            </div>

            {/* Sort Selector: Default Z-A by Marks */}
            <div className="flex items-center gap-1.5">
              <label className="font-bold text-slate-700 text-xs">
                <span>Sort:</span>
              </label>
              <select
                value={sortMode}
                onChange={(e) => {
                  const mode = e.target.value as any;
                  setSortMode(mode);
                  persistState({ sortMode: mode });
                }}
                className="bg-indigo-50/70 border border-indigo-200 text-indigo-950 font-bold text-xs rounded-xl px-2.5 py-1 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="marks_desc">🏆 Marks: Highest to Lowest (Z-A)</option>
                <option value="marks_asc">📉 Marks: Lowest to Highest (A-Z)</option>
                <option value="roll_asc">🔢 Roll / GR Number</option>
                <option value="name_asc">🔤 Student Name (A-Z)</option>
                <option value="name_desc">🔠 Student Name (Z-A)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Printable Area - Designed for Full-Bleed Edge-to-Edge Printing with Zero Cutoffs */}
      <div
        id="mcq-marksheet-printable-table"
        className="mcq-printable-container bg-white text-slate-900 rounded-2xl overflow-hidden shadow-xs border border-slate-300"
        style={{ width: `${tableWidthPercent}%`, margin: '0 auto' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse border border-slate-900">
            {/* THEAD: Repeated automatically on EVERY printed page by browser print engine! */}
            <thead>
              {/* Top Repeating School Header Row */}
              <tr className="print-header-repeat bg-white text-slate-950">
                <th colSpan={totalColumns} className="p-3 bg-white border-b-2 border-slate-900 text-left font-normal">
                  <div className="flex items-center justify-between gap-3">
                    {/* Left: School Emblem Monogram */}
                    {showLogo && (
                      <div className="shrink-0">
                        <SchoolLogo
                          size={72}
                          schoolNameText={settings.schoolName}
                          semisCodeText={`SEMIS: ${settings.semisCode}`}
                          className="shadow-2xs border border-amber-400"
                        />
                      </div>
                    )}

                    {/* Center: Official School & Government Identity */}
                    <div className="flex-1 text-center px-2">
                      <p className="text-[10px] md:text-[11px] font-black uppercase tracking-wider text-slate-800 leading-tight">
                        Government of Sindh • School Education & Literacy Department
                      </p>

                      <h1 className="font-black uppercase tracking-tight text-slate-950 mt-0.5 font-serif text-sm md:text-base lg:text-lg leading-tight">
                        {settings.schoolName}
                      </h1>

                      {showSindhiName && settings.sindhiUrduName && (
                        <p className="text-xs md:text-sm font-bold text-slate-900 mt-0.5 font-sans leading-tight" dir="rtl">
                          {settings.sindhiUrduName}
                        </p>
                      )}

                      <p className="text-[10px] md:text-[10.5px] text-slate-700 font-mono mt-0.5 font-semibold">
                        SEMIS Code: <strong>{settings.semisCode}</strong>
                        {settings.taluka && <> • Taluka: <strong>{settings.taluka}</strong></>}
                        {settings.district && <> • District: <strong>{settings.district}</strong></>}
                        {settings.headmasterName && <> • Headmaster: <strong>{settings.headmasterName}</strong></>}
                      </p>

                      <div className="inline-block mt-1 bg-slate-900 text-white px-3.5 py-0.5 rounded font-bold text-[11px] uppercase tracking-wide">
                        {testTitle.toUpperCase()}
                      </div>
                    </div>

                    {/* Right: Date, Academic Year & Verification */}
                    <div className="shrink-0 text-right text-[10px] font-mono font-semibold space-y-0.5 border-l border-slate-300 pl-3">
                      <div className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-300 font-bold">
                        YEAR: {settings.currentAcademicYear || new Date().getFullYear()}
                      </div>
                      <div className="text-slate-600">
                        Date: {new Date(testDate).toLocaleDateString('en-GB')}
                      </div>
                      <div className="text-[9px] text-indigo-800 font-bold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                        Max Marks: {totalMaxMarks}
                      </div>
                    </div>
                  </div>
                </th>
              </tr>

              {/* Sub-Header: Filter summary */}
              <tr className="print-meta-subbar bg-slate-100 text-slate-800 text-[10px] font-mono border-b border-slate-900">
                <th colSpan={totalColumns} className="py-1 px-3 bg-slate-100 border border-slate-900">
                  <div className="flex justify-between items-center text-[10px] font-mono font-bold text-slate-800">
                    <span>
                      {marksheetLayoutMode === 'unified_merit' ? (
                        <>LAYOUT: <strong>COMBINED MERIT LIST (TOP-TO-BOTTOM)</strong></>
                      ) : (
                        <>CLASS FILTER: <strong>{selectedClassFilter === 'ALL' ? 'ALL CLASSES' : selectedClassFilter.toUpperCase()}</strong></>
                      )}
                    </span>
                    <span>
                      TOTAL: <strong>{totalSelectedCount} CANDIDATES</strong>
                      <span className="no-print text-slate-500 font-normal"> (of {totalStudentsCount} enrolled)</span>
                    </span>
                    <span>PAGE ORIENTATION: <strong>A4 {orientation.toUpperCase()} (EDGE-TO-EDGE)</strong></span>
                  </div>
                </th>
              </tr>

              {/* Column Headers */}
              <tr className="bg-slate-200 text-slate-950 font-bold border-b-2 border-slate-900 text-center text-[10.5px]">
                <th className="border border-slate-900 p-1.5 w-14 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <input
                      type="checkbox"
                      checked={totalSelectedCount > 0 && totalSelectedCount === totalStudentsCount}
                      onChange={(e) => {
                        if (e.target.checked) handleSelectAll();
                        else handleDeselectAll();
                      }}
                      title="Select / Deselect All for Print"
                      className="no-print rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span>S#</span>
                  </div>
                </th>
                <th className="border border-slate-900 p-2 min-w-[140px] text-left">
                  Student's Name<br/>
                  <span className="text-[8.5px] font-normal">شاگرد جو نالو</span>
                </th>
                {showFatherNameColumn && (
                  <th className="border border-slate-900 p-2 min-w-[130px] text-left">
                    Father's Name<br/>
                    <span className="text-[8.5px] font-normal">پيءُ جو نالو</span>
                  </th>
                )}
                {marksheetLayoutMode === 'unified_merit' && (
                  <th className="border border-slate-900 p-2 min-w-[75px] text-center bg-slate-100">
                    Class<br/>
                    <span className="text-[8.5px] font-normal">ڪلاس</span>
                  </th>
                )}
                {showSurnameColumn && (
                  <th className="border border-slate-900 p-2 min-w-[100px] text-left">
                    Surname<br/>
                    <span className="text-[8.5px] font-normal">ذات / قوم</span>
                  </th>
                )}

                {/* Dynamic Subject Columns */}
                {activeSubjects.map(sub => (
                  <th key={sub.id} className="border border-slate-900 p-1.5 min-w-[60px] text-center bg-slate-100">
                    <div className="font-bold text-[10.5px] truncate" title={sub.name}>{sub.code || sub.name}</div>
                    <div className="text-[8.5px] font-mono text-slate-600 font-semibold">({sub.maxMarks})</div>
                  </th>
                ))}

                <th className="border border-slate-900 p-1.5 w-16 text-center bg-blue-50/70">
                  Total<br/>
                  <span className="text-[8.5px] font-mono font-semibold">({totalMaxMarks})</span>
                </th>
                <th className="border border-slate-900 p-1.5 w-16 text-center bg-indigo-50/70 font-extrabold text-indigo-950">
                  Obt.<br/>
                  <span className="text-[8.5px] font-normal">حاصل مارڪون</span>
                </th>
                <th className="border border-slate-900 p-1.5 w-16 text-center bg-emerald-50/70 font-extrabold text-emerald-950">
                  %<br/>
                  <span className="text-[8.5px] font-normal">فيصد</span>
                </th>
                {showGradeColumn && (
                  <th className="border border-slate-900 p-1.5 w-14 text-center bg-purple-50/70 font-extrabold text-purple-950">
                    Grade<br/>
                    <span className="text-[8.5px] font-normal">گريڊ</span>
                  </th>
                )}
                {showPositionColumn && (
                  <th className="border border-slate-900 p-1.5 w-16 text-center bg-amber-50/70 font-extrabold text-amber-950">
                    Position<br/>
                    <span className="text-[8.5px] font-normal">پوزيشن</span>
                  </th>
                )}
                {showRemarksColumn && (
                  <th className="border border-slate-900 p-1.5 min-w-[100px] text-left">
                    Remarks / Sign<br/>
                    <span className="text-[8.5px] font-normal">رمارڪس</span>
                  </th>
                )}
              </tr>
            </thead>

            {/* TBODY: Either Unified Top-to-Bottom Merit List or Class-Wise Grouped Rows */}
            <tbody className="divide-y divide-slate-800 text-slate-900">
              {marksheetLayoutMode === 'unified_merit' ? (
                /* Unified Merit List (Top-to-Bottom by Marks across all classes) */
                unifiedMeritStudents.length === 0 ? (
                  <tr>
                    <td colSpan={totalColumns} className="text-center py-12 text-slate-400 font-medium">
                      No students found matching current filters.
                    </td>
                  </tr>
                ) : (
                  unifiedMeritStudents.map((item, stdIdx) => {
                    const isEven = stdIdx % 2 === 0;
                    const isRowBreak = rowsPerPage > 0 && item.serialNumber !== null && (item.serialNumber % rowsPerPage === 0);

                    return (
                      <tr
                        key={item.student.id}
                        className={`border-b border-slate-800 transition-colors ${
                          !item.isSelected ? 'print:hidden opacity-60 bg-slate-100/60' : isEven ? 'bg-white' : 'bg-slate-50/50'
                        } ${isRowBreak ? 'row-page-break' : ''}`}
                      >
                        {/* S# and Selection Checkbox */}
                        <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-bold text-center text-slate-950`}>
                          <div className="flex items-center justify-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={item.isSelected}
                              onChange={() => handleToggleStudent(item.student.id)}
                              title={item.isSelected ? "Included in print & marksheet" : "Excluded from print"}
                              className="no-print rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                            <span className="font-mono font-bold">
                              {item.serialNumber !== null ? item.serialNumber : '—'}
                            </span>
                          </div>
                        </td>

                        {/* Student Name */}
                        <td className={`border border-slate-900 ${getRowPaddingClass()} font-bold text-slate-950 break-words`}>
                          <div className="flex items-center justify-between gap-1">
                            <span>{item.student.name}</span>
                            {item.student.grNo && (
                              <span className="no-print text-[9px] font-mono font-semibold text-slate-400">
                                GR-{item.student.grNo}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Father's Name */}
                        {showFatherNameColumn && (
                          <td className={`border border-slate-900 ${getRowPaddingClass()} text-slate-900 font-medium break-words`}>
                            {item.student.fatherName || '—'}
                          </td>
                        )}

                        {/* Class Column in Unified Mode */}
                        <td className={`border border-slate-900 ${getRowPaddingClass()} text-center font-bold text-slate-900 bg-slate-50/60`}>
                          {item.student.currentClass}
                        </td>

                        {/* Surname */}
                        {showSurnameColumn && (
                          <td className={`border border-slate-900 ${getRowPaddingClass()} font-medium text-slate-800 break-words`}>
                            {item.student.casteSurname || '—'}
                          </td>
                        )}

                        {/* Dynamic Subject Marks Inputs */}
                        {activeSubjects.map(sub => {
                          const scoreVal = item.stdScores[sub.id];
                          const isOverMax = scoreVal !== null && scoreVal !== undefined && scoreVal > sub.maxMarks;

                          return (
                            <td key={sub.id} className={`border border-slate-900 ${getRowPaddingClass()} text-center font-mono`}>
                              <span className="hidden print:inline font-bold">
                                {scoreVal !== null && scoreVal !== undefined ? scoreVal : '—'}
                              </span>
                              <input
                                type="number"
                                min="0"
                                max={sub.maxMarks}
                                value={scoreVal !== null && scoreVal !== undefined ? scoreVal : ''}
                                onChange={(e) => handleScoreChange(item.student.id, sub.id, e.target.value)}
                                placeholder="—"
                                className={`no-print w-full max-w-[50px] text-center font-mono font-bold py-0.5 rounded border transition-colors ${
                                  isOverMax
                                    ? 'bg-rose-100 border-rose-400 text-rose-800'
                                    : scoreVal !== null && scoreVal !== undefined
                                    ? 'bg-indigo-50/80 border-indigo-200 text-indigo-950'
                                    : 'bg-transparent border-slate-200 hover:border-slate-300 text-slate-500'
                                }`}
                              />
                            </td>
                          );
                        })}

                        {/* Total Marks */}
                        <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-bold text-center text-slate-700 bg-slate-50/40`}>
                          {totalMaxMarks}
                        </td>

                        {/* Obtained Marks */}
                        <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-black text-center text-indigo-950 bg-indigo-50/40`}>
                          {item.hasAnyScore ? item.obtained : '—'}
                        </td>

                        {/* Percentage */}
                        <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-black text-center text-slate-900 bg-emerald-50/30`}>
                          {item.hasAnyScore ? `${item.percentage.toFixed(1)}%` : '—'}
                        </td>

                        {/* Grade */}
                        {showGradeColumn && (
                          <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-black text-center bg-purple-50/30`}>
                            {item.hasAnyScore ? (
                              <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                                item.grade === 'A-1' ? 'bg-emerald-100 text-emerald-800' :
                                item.grade === 'A' ? 'bg-blue-100 text-blue-800' :
                                item.grade === 'B' ? 'bg-teal-100 text-teal-800' :
                                item.grade === 'C' ? 'bg-amber-100 text-amber-800' :
                                item.grade === 'D' ? 'bg-orange-100 text-orange-800' :
                                item.grade === 'E' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-rose-100 text-rose-800'
                              }`}>
                                {item.grade}
                              </span>
                            ) : '—'}
                          </td>
                        )}

                        {/* Position */}
                        {showPositionColumn && (
                          <td className={`border border-slate-900 ${getRowPaddingClass()} font-bold text-center bg-amber-50/40`}>
                            {item.position === '1st' ? (
                              <span className="font-black text-amber-900 bg-amber-200/90 px-1.5 py-0.5 rounded text-[11px] shadow-2xs">
                                🥇 1st
                              </span>
                            ) : item.position === '2nd' ? (
                              <span className="font-black text-slate-900 bg-slate-200 px-1.5 py-0.5 rounded text-[11px]">
                                🥈 2nd
                              </span>
                            ) : item.position === '3rd' ? (
                              <span className="font-black text-amber-950 bg-amber-100 px-1.5 py-0.5 rounded text-[11px]">
                                🥉 3rd
                              </span>
                            ) : (
                              <span className="font-mono text-slate-700 font-bold">{item.position}</span>
                            )}
                          </td>
                        )}

                        {/* Remarks */}
                        {showRemarksColumn && (
                          <td className={`border border-slate-900 ${getRowPaddingClass()} text-slate-800 text-[11px]`}>
                            {item.percentage >= 80 ? (
                              <span className="text-emerald-700 font-bold">Outstanding</span>
                            ) : item.percentage >= 60 ? (
                              <span className="text-indigo-700 font-bold">Good</span>
                            ) : item.percentage >= 40 ? (
                              <span className="text-slate-700 font-semibold">Pass</span>
                            ) : item.hasAnyScore ? (
                              <span className="text-rose-700 font-bold">Needs Focus</span>
                            ) : (
                              <div className="h-4 border-b border-dotted border-slate-400"></div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )
              ) : (
                /* Class-Wise Grouped Rows with Headers Repeating Under Each Class */
                classGroupedData.length === 0 || totalStudentsCount === 0 ? (
                  <tr>
                    <td colSpan={totalColumns} className="text-center py-12 text-slate-400 font-medium">
                      No active students found matching the selected class or search filter.
                    </td>
                  </tr>
                ) : (
                  classGroupedData.map((classGroup, groupIdx) => {
                    if (classGroup.students.length === 0) return null;

                    return (
                      <React.Fragment key={classGroup.className}>
                        {/* Merged Prominent Class Header Banner Row */}
                        <tr className={`class-merged-banner bg-slate-200 text-slate-950 font-black border-y-2 border-slate-900 ${
                          classGroup.selectedCount === 0 ? 'print:hidden' : ''
                        }`}>
                          <td colSpan={totalColumns} className="py-2 px-3 bg-slate-200 border border-slate-900">
                            <div className="flex flex-wrap items-center justify-between text-xs md:text-sm font-black text-slate-950 uppercase tracking-wide">
                              <div className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={classGroup.selectedCount === classGroup.totalEnrolled && classGroup.totalEnrolled > 0}
                                  onChange={() => handleToggleClassSelection(classGroup.className)}
                                  title={`Toggle all in ${classGroup.className}`}
                                  className="no-print rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                />
                                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 inline-block"></span>
                                <span>CLASS: {classGroup.className.toUpperCase()}</span>
                                <span className="text-[11px] font-mono font-bold bg-white text-slate-800 px-2 py-0.5 rounded border border-slate-400">
                                  <span>{classGroup.selectedCount} STUDENTS</span>
                                  <span className="no-print"> / {classGroup.totalEnrolled} TOTAL</span>
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-[11px] font-mono font-bold text-slate-800">
                                <span>MAX MARKS: {classGroup.classMaxMarks}</span>
                                <span>CLASS AVG: {classGroup.classAverage}%</span>
                                <span className="text-emerald-800 font-black">✓ OFFICIAL EVALUATION</span>
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* Repeated Column Headers Under Each Class Banner */}
                        <tr className={`bg-slate-100 text-slate-950 font-bold border-b border-slate-900 text-center text-[10px] ${
                          classGroup.selectedCount === 0 ? 'print:hidden' : ''
                        }`}>
                          <th className="border border-slate-900 p-1 w-14 text-center">S#</th>
                          <th className="border border-slate-900 p-1.5 text-left">
                            Student's Name <span className="text-[8px] font-normal">(شاگرد جو نالو)</span>
                          </th>
                          {showFatherNameColumn && (
                            <th className="border border-slate-900 p-1.5 text-left">
                              Father's Name <span className="text-[8px] font-normal">(پيءُ جو نالو)</span>
                            </th>
                          )}
                          {showSurnameColumn && (
                            <th className="border border-slate-900 p-1.5 text-left">
                              Surname <span className="text-[8px] font-normal">(ذات)</span>
                            </th>
                          )}
                          {activeSubjects.map(sub => (
                            <th key={sub.id} className="border border-slate-900 p-1 min-w-[50px] text-center bg-slate-50">
                              <div>{sub.code || sub.name}</div>
                              <div className="text-[8px] font-mono text-slate-600">({sub.maxMarks})</div>
                            </th>
                          ))}
                          <th className="border border-slate-900 p-1 w-14 text-center bg-blue-50/70">
                            Total ({totalMaxMarks})
                          </th>
                          <th className="border border-slate-900 p-1 w-14 text-center bg-indigo-50/70 font-extrabold">
                            Obt.
                          </th>
                          <th className="border border-slate-900 p-1 w-14 text-center bg-emerald-50/70 font-extrabold">
                            %
                          </th>
                          {showGradeColumn && (
                            <th className="border border-slate-900 p-1 w-12 text-center bg-purple-50/70">
                              Grade
                            </th>
                          )}
                          {showPositionColumn && (
                            <th className="border border-slate-900 p-1 w-14 text-center bg-amber-50/70">
                              Position
                            </th>
                          )}
                          {showRemarksColumn && (
                            <th className="border border-slate-900 p-1 min-w-[90px] text-left">
                              Remarks
                            </th>
                          )}
                        </tr>

                        {/* Student Data Rows for this Class */}
                        {classGroup.students.map((item, stdIdx) => {
                          const isEven = stdIdx % 2 === 0;
                          const isRowBreak = rowsPerPage > 0 && item.serialNumber !== null && (item.serialNumber % rowsPerPage === 0);

                          return (
                            <tr
                              key={item.student.id}
                              className={`border-b border-slate-800 transition-colors ${
                                !item.isSelected ? 'print:hidden opacity-60 bg-slate-100/60' : isEven ? 'bg-white' : 'bg-slate-50/50'
                              } ${isRowBreak ? 'row-page-break' : ''}`}
                            >
                              {/* S# and Selection Checkbox */}
                              <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-bold text-center text-slate-950`}>
                                <div className="flex items-center justify-center gap-1.5">
                                  <input
                                    type="checkbox"
                                    checked={item.isSelected}
                                    onChange={() => handleToggleStudent(item.student.id)}
                                    title={item.isSelected ? "Included in print & marksheet" : "Excluded from print"}
                                    className="no-print rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                  />
                                  <span className="font-mono font-bold">
                                    {item.serialNumber !== null ? item.serialNumber : '—'}
                                  </span>
                                </div>
                              </td>

                              {/* Student Name */}
                              <td className={`border border-slate-900 ${getRowPaddingClass()} font-bold text-slate-950 break-words`}>
                                <div className="flex items-center justify-between gap-1">
                                  <span>{item.student.name}</span>
                                  {item.student.grNo && (
                                    <span className="no-print text-[9px] font-mono font-semibold text-slate-400">
                                      GR-{item.student.grNo}
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* Father's Name */}
                              {showFatherNameColumn && (
                                <td className={`border border-slate-900 ${getRowPaddingClass()} text-slate-900 font-medium break-words`}>
                                  {item.student.fatherName || '—'}
                                </td>
                              )}

                              {/* Surname */}
                              {showSurnameColumn && (
                                <td className={`border border-slate-900 ${getRowPaddingClass()} font-medium text-slate-800 break-words`}>
                                  {item.student.casteSurname || '—'}
                                </td>
                              )}

                              {/* Dynamic Subject Marks Inputs */}
                              {activeSubjects.map(sub => {
                                const scoreVal = item.stdScores[sub.id];
                                const isOverMax = scoreVal !== null && scoreVal !== undefined && scoreVal > sub.maxMarks;

                                return (
                                  <td key={sub.id} className={`border border-slate-900 ${getRowPaddingClass()} text-center font-mono`}>
                                    <span className="hidden print:inline font-bold">
                                      {scoreVal !== null && scoreVal !== undefined ? scoreVal : '—'}
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      max={sub.maxMarks}
                                      value={scoreVal !== null && scoreVal !== undefined ? scoreVal : ''}
                                      onChange={(e) => handleScoreChange(item.student.id, sub.id, e.target.value)}
                                      placeholder="—"
                                      className={`no-print w-full max-w-[50px] text-center font-mono font-bold py-0.5 rounded border transition-colors ${
                                        isOverMax
                                          ? 'bg-rose-100 border-rose-400 text-rose-800'
                                          : scoreVal !== null && scoreVal !== undefined
                                          ? 'bg-indigo-50/80 border-indigo-200 text-indigo-950'
                                          : 'bg-transparent border-slate-200 hover:border-slate-300 text-slate-500'
                                      }`}
                                    />
                                  </td>
                                );
                              })}

                              {/* Total Marks Column */}
                              <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-bold text-center text-slate-700 bg-slate-50/40`}>
                                {totalMaxMarks}
                              </td>

                              {/* Obtained Marks Column */}
                              <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-black text-center text-indigo-950 bg-indigo-50/40`}>
                                {item.hasAnyScore ? item.obtained : '—'}
                              </td>

                              {/* Percentage Column */}
                              <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-black text-center text-slate-900 bg-emerald-50/30`}>
                                {item.hasAnyScore ? `${item.percentage.toFixed(1)}%` : '—'}
                              </td>

                              {/* Grade Column */}
                              {showGradeColumn && (
                                <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-black text-center bg-purple-50/30`}>
                                  {item.hasAnyScore ? (
                                    <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                                      item.grade === 'A-1' ? 'bg-emerald-100 text-emerald-800' :
                                      item.grade === 'A' ? 'bg-blue-100 text-blue-800' :
                                      item.grade === 'B' ? 'bg-teal-100 text-teal-800' :
                                      item.grade === 'C' ? 'bg-amber-100 text-amber-800' :
                                      item.grade === 'D' ? 'bg-orange-100 text-orange-800' :
                                      item.grade === 'E' ? 'bg-yellow-100 text-yellow-800' :
                                      'bg-rose-100 text-rose-800'
                                    }`}>
                                      {item.grade}
                                    </span>
                                  ) : '—'}
                                </td>
                              )}

                              {/* Position Column */}
                              {showPositionColumn && (
                                <td className={`border border-slate-900 ${getRowPaddingClass()} font-bold text-center bg-amber-50/40`}>
                                  {item.position === '1st' ? (
                                    <span className="font-black text-amber-900 bg-amber-200/90 px-1.5 py-0.5 rounded text-[11px] shadow-2xs">
                                      🥇 1st
                                    </span>
                                  ) : item.position === '2nd' ? (
                                    <span className="font-black text-slate-900 bg-slate-200 px-1.5 py-0.5 rounded text-[11px]">
                                      🥈 2nd
                                    </span>
                                  ) : item.position === '3rd' ? (
                                    <span className="font-black text-amber-950 bg-amber-100 px-1.5 py-0.5 rounded text-[11px]">
                                      🥉 3rd
                                    </span>
                                  ) : (
                                    <span className="font-mono text-slate-700 font-bold">{item.position}</span>
                                  )}
                                </td>
                              )}

                              {/* Remarks / Peon Signature */}
                              {showRemarksColumn && (
                                <td className={`border border-slate-900 ${getRowPaddingClass()} text-slate-800 text-[11px]`}>
                                  {item.percentage >= 80 ? (
                                    <span className="text-emerald-700 font-bold">Outstanding</span>
                                  ) : item.percentage >= 60 ? (
                                    <span className="text-indigo-700 font-bold">Good</span>
                                  ) : item.percentage >= 40 ? (
                                    <span className="text-slate-700 font-semibold">Pass</span>
                                  ) : item.hasAnyScore ? (
                                    <span className="text-rose-700 font-bold">Needs Focus</span>
                                  ) : (
                                    <div className="h-4 border-b border-dotted border-slate-400"></div>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })
                )
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Excel Template Generation & Download Modal */}
      {isTemplateModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-teal-700 to-emerald-700 p-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                  <FileSpreadsheet size={20} className="text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Download MCQ Marks Excel Template</h3>
                  <p className="text-[11px] text-teal-100">ايڪسل مارڪس ٽيمپليٽ ڊائون لوڊ ڪريو</p>
                </div>
              </div>
              <button
                onClick={() => setIsTemplateModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer text-white"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              {/* Target Class Selector */}
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  1. Select Target Class / ڪلاس چونڊيو:
                </label>
                <select
                  value={templateClass}
                  onChange={(e) => setTemplateClass(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-hidden"
                >
                  <option value="ALL">All Classes / سمورا ڪلاس ({students.length} Students)</option>
                  {ALL_CLASSES.map(cls => {
                    const count = students.filter(s => s.currentClass === cls && s.status !== 'Struck Off').length;
                    return (
                      <option key={cls} value={cls}>
                        {cls} ({count} Students)
                      </option>
                    );
                  })}
                </select>
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Students enrolled in this class will be pre-filled with Serial No, Roll No, GR No, and Names.
                </p>
              </div>

              {/* Subject Selection (User's choice of subjects) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-slate-800">
                    2. Select Subjects to Include in Template / مضمون چونڊيو:
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTemplateSubjects(new Set(availableSubjects.map(s => s.id)))}
                      className="text-[11px] text-teal-700 hover:text-teal-900 font-bold cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (availableSubjects.length > 0) {
                          setTemplateSubjects(new Set([availableSubjects[0].id]));
                        }
                      }}
                      className="text-[11px] text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  {availableSubjects.map(sub => {
                    const isChecked = templateSubjects.has(sub.id);
                    return (
                      <label
                        key={sub.id}
                        className={`flex items-center gap-2 p-2 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-teal-50/90 border-teal-300 text-teal-900 shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            setTemplateSubjects(prev => {
                              const next = new Set(prev);
                              if (next.has(sub.id)) {
                                if (next.size > 1) next.delete(sub.id);
                              } else {
                                next.add(sub.id);
                              }
                              return next;
                            });
                          }}
                          className="rounded text-teal-600 focus:ring-teal-500"
                        />
                        <div className="truncate">
                          <div className="truncate">{sub.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">Max: {sub.maxMarks}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Template Columns Info Box */}
              <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 text-amber-900">
                <div className="font-bold flex items-center gap-1.5 text-amber-950 mb-1">
                  <Sparkles size={14} className="text-amber-700 shrink-0" />
                  <span>Excel Columns Structure (ايڪسل ڪالمز):</span>
                </div>
                <div className="text-[11px] text-amber-800 space-y-1">
                  <p>
                    <span className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">Serial No</span> •{' '}
                    <span className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">Roll No</span> •{' '}
                    <span className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">GR No</span> •{' '}
                    <span className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">Name</span> •{' '}
                    <span className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">Father's Name</span> •{' '}
                    <span className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">Surname</span> •{' '}
                    <span className="font-mono font-bold bg-teal-100 text-teal-900 px-1 py-0.5 rounded">Chosen Subjects ({templateSubjects.size})</span>
                  </p>
                  <p className="pt-1 text-[10.5px] text-amber-900 font-medium">
                    ⚡ <strong>Auto-Calculation:</strong> Total Obtained Marks, Percentage, Grade (A-1, A, B, C, D, E, Fail), and Class Positions are automatically calculated inside the software upon import.
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 transition-colors cursor-pointer text-xs"
              >
                Cancel / رد ڪريو
              </button>
              <button
                type="button"
                onClick={() => handleDownloadExcelTemplate(templateClass, templateSubjects)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold shadow-sm transition-all cursor-pointer text-xs"
              >
                <Download size={15} />
                <span>Download Excel Template (.xlsx)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Excel Import Preview & Verification Modal */}
      {isImportModalOpen && importPreviewData && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 md:p-6">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-indigo-700 via-blue-700 to-indigo-800 p-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                  <FileCheck size={22} className="text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-sm md:text-base">Verify & Confirm Excel Marks Import</h3>
                  <p className="text-[11px] text-blue-100">ايڪسل مارڪس جي پڙتال ۽ تصديق ڪريو</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportPreviewData(null);
                }}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer text-white"
              >
                <X size={18} />
              </button>
            </div>

            {/* Stat Cards Banner */}
            <div className="bg-slate-50 border-b border-slate-200 p-3 shrink-0 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-100 text-blue-900 font-bold">
                  <FileText size={14} className="text-blue-700" />
                  <span>Total Rows: {importPreviewData.totalRows}</span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                  <CheckCircle size={14} className="text-emerald-700" />
                  <span>Matched Students: {importPreviewData.matchedCount}</span>
                </div>
                {importPreviewData.totalRows > importPreviewData.matchedCount && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 font-bold">
                    <AlertTriangle size={14} className="text-amber-700" />
                    <span>Unmatched: {importPreviewData.totalRows - importPreviewData.matchedCount}</span>
                  </div>
                )}
              </div>

              {/* Matched Subject Columns List */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-slate-600 text-[11px]">Subjects ({importPreviewData.matchedSubjects.length}):</span>
                {importPreviewData.matchedSubjects.map(sub => (
                  <span key={sub.id} className="px-2 py-0.5 rounded-md bg-white border border-slate-300 text-indigo-900 font-bold text-[10px]">
                    {sub.name}
                  </span>
                ))}
              </div>
            </div>

            {/* Search Filter in Modal */}
            <div className="p-3 border-b border-slate-200 bg-white shrink-0 flex items-center gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter preview by name, roll, or GR..."
                  value={importSearchQuery}
                  onChange={(e) => setImportSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="text-[11px] text-slate-500 hidden sm:block">
                💡 Calculations for Total, Percentage, and Grade are generated automatically below.
              </div>
            </div>

            {/* Scrollable Preview Table */}
            <div className="flex-1 overflow-auto p-3">
              <table className="w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                    <th className="p-2 border border-slate-300 text-center w-10">S#</th>
                    <th className="p-2 border border-slate-300 text-center w-20">Class</th>
                    <th className="p-2 border border-slate-300 text-center w-14">Roll No</th>
                    <th className="p-2 border border-slate-300 text-center w-14">GR No</th>
                    <th className="p-2 border border-slate-300 text-left min-w-[130px]">Excel Student Name</th>
                    <th className="p-2 border border-slate-300 text-left min-w-[110px]">Father's Name</th>
                    <th className="p-2 border border-slate-300 text-left min-w-[90px]">Surname</th>
                    {importPreviewData.matchedSubjects.map(sub => (
                      <th key={sub.id} className="p-2 border border-slate-300 text-center min-w-[70px] bg-slate-200/70">
                        {sub.name}
                      </th>
                    ))}
                    <th className="p-2 border border-slate-300 text-center w-16 bg-blue-50 text-blue-900">Total Obt</th>
                    <th className="p-2 border border-slate-300 text-center w-14 bg-emerald-50 text-emerald-900">%</th>
                    <th className="p-2 border border-slate-300 text-center w-14 bg-purple-50 text-purple-900">Grade</th>
                    <th className="p-2 border border-slate-300 text-left min-w-[170px]">System Profile Match</th>
                  </tr>
                </thead>
                <tbody>
                  {importPreviewData.rows
                    .filter(r => {
                      if (!importSearchQuery) return true;
                      const q = importSearchQuery.toLowerCase();
                      return (
                        r.name.toLowerCase().includes(q) ||
                        r.fatherName.toLowerCase().includes(q) ||
                        String(r.rollNo).includes(q) ||
                        r.grNo.includes(q) ||
                        (r.className && r.className.toLowerCase().includes(q))
                      );
                    })
                    .map((row, idx) => {
                      const isMatched = !!row.matchedStudentId;
                      return (
                        <tr
                          key={idx}
                          className={`border-b border-slate-200 transition-colors ${
                            !isMatched ? 'bg-amber-50/70' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'
                          }`}
                        >
                          <td className="p-1.5 border border-slate-300 text-center font-mono font-semibold">
                            {row.serial}
                          </td>
                          <td className="p-1.5 border border-slate-300 text-center font-semibold text-slate-700">
                            {row.className || row.matchedStudent?.currentClass || '—'}
                          </td>
                          <td className="p-1.5 border border-slate-300 text-center font-mono font-bold">
                            {row.rollNo || '—'}
                          </td>
                          <td className="p-1.5 border border-slate-300 text-center font-mono text-slate-600">
                            {row.grNo || '—'}
                          </td>
                          <td className="p-1.5 border border-slate-300 font-bold text-slate-900">
                            {row.name}
                          </td>
                          <td className="p-1.5 border border-slate-300 text-slate-700">
                            {row.fatherName || '—'}
                          </td>
                          <td className="p-1.5 border border-slate-300 text-slate-600">
                            {row.surname || '—'}
                          </td>

                          {/* Subject marks columns */}
                          {importPreviewData.matchedSubjects.map(sub => {
                            const sc = row.scores[sub.id];
                            return (
                              <td key={sub.id} className="p-1.5 border border-slate-300 text-center font-mono font-bold">
                                {sc !== null && sc !== undefined ? (
                                  <span className="text-indigo-900 bg-indigo-50 px-1.5 py-0.5 rounded">
                                    {sc}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-normal">—</span>
                                )}
                              </td>
                            );
                          })}

                          {/* Auto Total Obtained */}
                          <td className="p-1.5 border border-slate-300 text-center font-mono font-black text-blue-950 bg-blue-50/50">
                            {row.totalObtained}
                          </td>

                          {/* Auto Percentage */}
                          <td className="p-1.5 border border-slate-300 text-center font-mono font-bold text-emerald-950 bg-emerald-50/50">
                            {row.percentage > 0 ? `${row.percentage.toFixed(1)}%` : '—'}
                          </td>

                          {/* Auto Grade */}
                          <td className="p-1.5 border border-slate-300 text-center font-mono font-bold bg-purple-50/50">
                            {row.grade !== '—' ? (
                              <span className={`px-1.5 py-0.5 rounded text-[10.5px] ${
                                row.grade === 'A-1' ? 'bg-emerald-100 text-emerald-800' :
                                row.grade === 'A' ? 'bg-blue-100 text-blue-800' :
                                row.grade === 'B' ? 'bg-teal-100 text-teal-800' :
                                row.grade === 'C' ? 'bg-amber-100 text-amber-800' :
                                row.grade === 'D' ? 'bg-orange-100 text-orange-800' :
                                row.grade === 'E' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-rose-100 text-rose-800'
                              }`}>
                                {row.grade}
                              </span>
                            ) : '—'}
                          </td>

                          {/* System Profile Match */}
                          <td className="p-1.5 border border-slate-300 text-left">
                            {isMatched && row.matchedStudent ? (
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1 font-bold text-emerald-800 text-[11px]">
                                  <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                                  <span className="truncate">{row.matchedStudent.name}</span>
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {row.matchedStudent.currentClass} • Roll: {row.matchedStudent.rollNo} • GR: {row.matchedStudent.grNo}
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  <AlertTriangle size={10} /> Unmatched
                                </span>
                                <select
                                  value={row.matchedStudentId || ''}
                                  onChange={(e) => handleUpdateRowMatchedStudent(idx, e.target.value)}
                                  className="w-full text-[10px] py-1 px-1.5 rounded border border-amber-300 bg-white focus:ring-1 focus:ring-amber-500 font-sans"
                                >
                                  <option value="">Select Student...</option>
                                  {students
                                    .filter(s => s.status !== 'Struck Off' && s.status !== 'Transferred')
                                    .sort((a, b) => a.name.localeCompare(b.name))
                                    .map(s => (
                                      <option key={s.id} value={s.id}>
                                        {s.name} ({s.currentClass} - Roll: {s.rollNo} - GR: {s.grNo})
                                      </option>
                                    ))}
                                </select>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportPreviewData(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 transition-colors cursor-pointer text-xs"
              >
                Cancel / منسوخ ڪريو
              </button>

              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-600 font-semibold hidden sm:inline">
                  Ready to import marks for <strong>{importPreviewData.matchedCount}</strong> students
                </span>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={importPreviewData.matchedCount === 0}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white font-bold shadow-sm transition-all cursor-pointer text-xs"
                >
                  <CheckCircle2 size={16} />
                  <span>Confirm & Import Marks ({importPreviewData.matchedCount})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
