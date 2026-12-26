import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet,
  Award,
  Save,
  Filter,
  Users,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Download,
  Upload,
  X,
  Check,
  HelpCircle,
  FileCheck,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Calendar,
  Trash2,
  Eraser,
  BookOpen
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  Student,
  StudentClass,
  ExamTerm,
  SubjectItem,
  MarksRecord,
  InstitutionalSettings,
  StudentTestRecord,
  StudentTestType
} from '../types';
import { ALL_CLASSES, ALL_TERMS, calculateGrade, triggerPrint } from '../lib/utils';
import { computeLetterGrade } from '../lib/studentTests';
import { QuickSeatMarksModal } from '../components/QuickSeatMarksModal';

interface ExamsMarksViewProps {
  students: Student[];
  subjects: SubjectItem[];
  marksRecords: MarksRecord[];
  onSaveMarks: (records: MarksRecord[]) => void;
  settings: InstitutionalSettings;
  onNavigateToTabulation?: () => void;
  studentTestRecords?: StudentTestRecord[];
  onUpsertStudentTestRecords?: (records: StudentTestRecord[]) => void;
  onDeleteStudentTestRecord?: (recordId: string) => void;
}

export const ExamsMarksView: React.FC<ExamsMarksViewProps> = ({
  students,
  subjects,
  marksRecords,
  onSaveMarks,
  settings,
  studentTestRecords = [],
  onUpsertStudentTestRecords,
  onDeleteStudentTestRecord
}) => {
  const ALL_CLASSES_OPTION = 'ALL' as const;
  type TargetClassSelection = StudentClass | typeof ALL_CLASSES_OPTION;

  const [entryMode, setEntryMode] = useState<'term_grid' | 'class_test'>('term_grid');
  const [selectedTerm, setSelectedTerm] = useState<ExamTerm>('Annual Examination');
  const [selectedClass, setSelectedClass] = useState<TargetClassSelection>('Class 8');
  const isCombinedAllClasses = selectedClass === ALL_CLASSES_OPTION;
  const selectedClassLabel = isCombinedAllClasses ? 'Combine All Classes (All Students)' : selectedClass;
  const [examDate, setExamDate] = useState<string>(new Date().toISOString().split('T')[0]);

  // Class / Written / MCQ Test Entry State
  const [testType, setTestType] = useState<StudentTestType>('Class Test');
  const [testTitle, setTestTitle] = useState<string>('Weekly Class Test');
  const [testSubjectId, setTestSubjectId] = useState<string>('');
  const [testDate, setTestDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [testMaxMarks, setTestMaxMarks] = useState<number>(20);
  const [testScores, setTestScores] = useState<Record<string, string>>({});
  const [testRemarks, setTestRemarks] = useState<Record<string, string>>({});

  const EXAM_GRID_SUBJECTS_KEY = 'gbels_exam_grid_subjects_v1';
  const CLEARED_DUMMY_GRID_KEY = 'gbels_cleared_dummy_grid_v1';
  const termClassKey = `${selectedTerm}::${selectedClass}`;

  const [selectedSubjectIdsByKey, setSelectedSubjectIdsByKey] = useState<Record<string, string[]>>(() => {
    try {
      const raw = localStorage.getItem(EXAM_GRID_SUBJECTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  });

  const [clearedDummyKeys, setClearedDummyKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CLEARED_DUMMY_GRID_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [isSubjectSelectorOpen, setIsSubjectSelectorOpen] = useState(true);
  const [isClearDummyConfirmOpen, setIsClearDummyConfirmOpen] = useState(false);

  // Applicable subjects for this class (or all configured subjects when combining all classes)
  const classSubjects = React.useMemo(
    () => (isCombinedAllClasses ? subjects : subjects.filter(sub => sub.applicableClasses.includes(selectedClass))),
    [subjects, selectedClass, isCombinedAllClasses]
  );

  // Selected subjects for the active term & class (defaults to all classSubjects if not customized)
  const activeSubjects = React.useMemo(() => {
    const customIds = selectedSubjectIdsByKey[termClassKey];
    if (!customIds) return classSubjects;
    const idSet = new Set(customIds);
    return classSubjects.filter(sub => idSet.has(sub.id));
  }, [classSubjects, selectedSubjectIdsByKey, termClassKey]);

  const classStudents = React.useMemo(() => {
    const filtered = isCombinedAllClasses
      ? students.filter(s => s.status === 'Active')
      : students.filter(s => s.currentClass === selectedClass && s.status === 'Active');

    return [...filtered].sort((a, b) => {
      if (isCombinedAllClasses && a.currentClass !== b.currentClass) {
        const idxA = ALL_CLASSES.indexOf(a.currentClass);
        const idxB = ALL_CLASSES.indexOf(b.currentClass);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        return a.currentClass.localeCompare(b.currentClass);
      }
      return a.rollNo - b.rollNo;
    });
  }, [students, selectedClass, isCombinedAllClasses]);

  // Local grid of marks for all students in class (supports blank '' when cleared)
  const [marksGrid, setMarksGrid] = useState<{
    [studentId: string]: { [subjectId: string]: number | '' };
  }>({});

  // Toast notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Template Modal State
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [selectedTemplateSubjectIds, setSelectedTemplateSubjectIds] = useState<string[]>([]);

  // Quick Seat Marks Update Box State
  const [isQuickSeatMarksOpen, setIsQuickSeatMarksOpen] = useState(false);

  // Import Modal & State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    totalRows: number;
    matchedStudents: number;
    matchedSubjects: Array<{ id: string; name: string; maxMarks: number; colHeader: string }>;
    parsedGrid: { [studentId: string]: { [subjectId: string]: number } };
    previewRows: Array<{
      rollNo: number;
      grNo: string;
      name: string;
      fatherName: string;
      casteSurname: string;
      matched: boolean;
      scores: Record<string, number>;
    }>;
  } | null>(null);

  const excelFileInputRef = useRef<HTMLInputElement>(null);

  const isDummy75Score = (totalMarks: number, val: number | '' | undefined): boolean => {
    if (typeof val !== 'number') return false;
    if (val === 75) return true;
    return totalMarks > 0 && val === Math.floor(totalMarks * 0.75);
  };

  // Persist subject selection map
  React.useEffect(() => {
    try {
      localStorage.setItem(EXAM_GRID_SUBJECTS_KEY, JSON.stringify(selectedSubjectIdsByKey));
    } catch {}
  }, [selectedSubjectIdsByKey]);

  // Persist cleared dummy keys
  React.useEffect(() => {
    try {
      localStorage.setItem(CLEARED_DUMMY_GRID_KEY, JSON.stringify(clearedDummyKeys));
    } catch {}
  }, [clearedDummyKeys]);

  // Sync marks on class or term change
  React.useEffect(() => {
    const isDummyClearedCombined = clearedDummyKeys.includes(termClassKey);
    const grid: { [studentId: string]: { [subjectId: string]: number | '' } } = {};
    classStudents.forEach(student => {
      grid[student.id] = {};
      const studentClassKey = `${selectedTerm}::${student.currentClass}`;
      const isDummyClearedForStudent =
        isDummyClearedCombined || clearedDummyKeys.includes(studentClassKey);
      const existing = marksRecords.find(
        m => m.studentId === student.id && m.examTerm === selectedTerm && m.studentClass === student.currentClass
      );
      classSubjects.forEach(sub => {
        const score = existing?.subjectScores.find(sc => sc.subjectId === sub.id);
        if (score) {
          grid[student.id][sub.id] = score.obtainedMarks;
        } else if (isCombinedAllClasses && !sub.applicableClasses.includes(student.currentClass)) {
          grid[student.id][sub.id] = '';
        } else {
          grid[student.id][sub.id] = isDummyClearedForStudent ? '' : Math.floor(sub.totalMarks * 0.75);
        }
      });
    });
    setMarksGrid(grid);
  }, [selectedTerm, selectedClass, students, isCombinedAllClasses, classSubjects]);

  // Sync template subjects when class/activeSubjects change
  React.useEffect(() => {
    setSelectedTemplateSubjectIds(activeSubjects.map(s => s.id));
    if (classSubjects.length > 0 && !classSubjects.some(s => s.id === testSubjectId)) {
      setTestSubjectId(classSubjects[0].id);
    }
  }, [selectedClass, selectedTerm, subjects, activeSubjects]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleToggleTermSubject = (subjectId: string) => {
    setSelectedSubjectIdsByKey(prev => {
      const current = prev[termClassKey] ?? classSubjects.map(s => s.id);
      const exists = current.includes(subjectId);
      const updated = exists
        ? current.filter(id => id !== subjectId)
        : classSubjects.filter(s => s.id === subjectId || current.includes(s.id)).map(s => s.id);
      return {
        ...prev,
        [termClassKey]: updated
      };
    });
  };

  const handleSelectAllTermSubjects = () => {
    setSelectedSubjectIdsByKey(prev => ({
      ...prev,
      [termClassKey]: classSubjects.map(s => s.id)
    }));
  };

  const handleClearAllTermSubjects = () => {
    setSelectedSubjectIdsByKey(prev => ({
      ...prev,
      [termClassKey]: []
    }));
  };

  const handleScoreChange = (
    studentId: string,
    subjectId: string,
    rawValue: string,
    max: number
  ) => {
    if (rawValue.trim() === '') {
      setMarksGrid(prev => ({
        ...prev,
        [studentId]: {
          ...prev[studentId],
          [subjectId]: ''
        }
      }));
      return;
    }
    const parsed = parseFloat(rawValue);
    const val = Number.isFinite(parsed) ? Math.min(Math.max(0, parsed), max) : 0;
    setMarksGrid(prev => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [subjectId]: val
      }
    }));
  };

  const handleSyncGridScore = (
    studentId: string,
    subjectId: string,
    examTerm: ExamTerm,
    obtainedMarks: number
  ) => {
    if (examTerm !== selectedTerm) return;
    setMarksGrid(prev => {
      if (!prev[studentId]) return prev;
      return {
        ...prev,
        [studentId]: {
          ...prev[studentId],
          [subjectId]: obtainedMarks
        }
      };
    });
  };

  const dummyGridSummary = React.useMemo(() => {
    let gridCellCount = 0;
    classStudents.forEach(student => {
      const row = marksGrid[student.id] || {};
      classSubjects.forEach(sub => {
        if (isDummy75Score(sub.totalMarks, row[sub.id])) {
          gridCellCount += 1;
        }
      });
    });

    let savedScoreCount = 0;
    let savedRecordCount = 0;
    marksRecords.forEach(rec => {
      if (rec.examTerm !== selectedTerm) return;
      if (!isCombinedAllClasses && rec.studentClass !== selectedClass) return;
      const hits = rec.subjectScores.filter(sc => isDummy75Score(sc.totalMarks, sc.obtainedMarks));
      if (hits.length > 0) {
        savedRecordCount += 1;
        savedScoreCount += hits.length;
      }
    });

    return { gridCellCount, savedScoreCount, savedRecordCount };
  }, [classStudents, classSubjects, marksGrid, marksRecords, selectedTerm, selectedClass, isCombinedAllClasses]);

  const handleConfirmClearDummyMarks = () => {
    // 1. Mark this term+class (and included classes when combined) as cleared so dummy 75 does not re-populate on refresh
    setClearedDummyKeys(prev => {
      const next = new Set(prev);
      next.add(termClassKey);
      if (isCombinedAllClasses) {
        classStudents.forEach(st => next.add(`${selectedTerm}::${st.currentClass}`));
      }
      return Array.from(next);
    });

    // 2. Clear dummy 75 cells in current grid (preserve any non-75 real scores)
    setMarksGrid(prev => {
      const next: { [studentId: string]: { [subjectId: string]: number | '' } } = {};
      classStudents.forEach(student => {
        const oldRow = prev[student.id] || {};
        const nextRow: { [subjectId: string]: number | '' } = { ...oldRow };
        classSubjects.forEach(sub => {
          if (isDummy75Score(sub.totalMarks, nextRow[sub.id])) {
            nextRow[sub.id] = '';
          }
        });
        next[student.id] = nextRow;
      });
      return next;
    });

    // 3. Also strip any saved dummy 75 scores from marksRecords for this class(es) & term
    if (dummyGridSummary.savedScoreCount > 0) {
      const updatedRecords = marksRecords.map(rec => {
        if (rec.examTerm !== selectedTerm) return rec;
        if (!isCombinedAllClasses && rec.studentClass !== selectedClass) return rec;
        const remainingScores = rec.subjectScores.filter(
          sc => !isDummy75Score(sc.totalMarks, sc.obtainedMarks)
        );
        if (remainingScores.length === rec.subjectScores.length) return rec;

        if (remainingScores.length === 0) {
          const { position: _unused, ...rest } = rec;
          return {
            ...rest,
            subjectScores: [],
            totalMaxMarks: 0,
            totalObtainedMarks: 0,
            percentage: 0,
            grade: '-',
            isPassed: false,
            remarks: 'Dummy marks cleared'
          };
        }

        const totalMaxMarks = remainingScores.reduce(
          (sum, sc) => sum + (Number(sc.totalMarks) || 0),
          0
        );
        const totalObtainedMarks = remainingScores.reduce(
          (sum, sc) => sum + (Number(sc.obtainedMarks) || 0),
          0
        );
        const percentage =
          totalMaxMarks > 0
            ? Number(((totalObtainedMarks / totalMaxMarks) * 100).toFixed(2))
            : 0;
        const { grade, remarks } = calculateGrade(percentage);
        const isPassedAll = remainingScores.every(sc => {
          const subMeta = subjects.find(s => s.id === sc.subjectId);
          const passMark = subMeta?.passingMarks ?? Math.ceil((sc.totalMarks || 100) * 0.33);
          return sc.obtainedMarks >= passMark;
        });

        return {
          ...rec,
          subjectScores: remainingScores,
          totalMaxMarks,
          totalObtainedMarks,
          percentage,
          grade,
          isPassed: isPassedAll && percentage >= 33,
          remarks
        };
      });

      // Recompute positions per class for remaining scored records in this term
      const rankedIndices = updatedRecords
        .map((rec, idx) => ({ rec, idx }))
        .filter(item => item.rec.examTerm === selectedTerm && (isCombinedAllClasses || item.rec.studentClass === selectedClass))
        .sort((a, b) => b.rec.totalObtainedMarks - a.rec.totalObtainedMarks);

      const rankByClass: Partial<Record<StudentClass, number>> = {};
      rankedIndices.forEach(item => {
        const rec = updatedRecords[item.idx];
        if (rec.subjectScores.length > 0 && rec.totalMaxMarks > 0 && rec.isPassed) {
          const nextRank = rankByClass[rec.studentClass] ?? 1;
          updatedRecords[item.idx] = { ...rec, position: nextRank };
          rankByClass[rec.studentClass] = nextRank + 1;
        } else {
          const { position: _unused, ...rest } = rec;
          updatedRecords[item.idx] = rest;
        }
      });

      onSaveMarks(updatedRecords);
    }

    setIsClearDummyConfirmOpen(false);
    showToast(`Cleared dummy 75 marks for ${selectedClassLabel} (${selectedTerm}). Ready for real marks.`);
  };

  const handleSaveMarks = () => {
    if (activeSubjects.length === 0) {
      showToast('Please select at least 1 subject before saving marks.');
      return;
    }

    // Compute marks for all students using ONLY activeSubjects and entered numeric scores
    const studentRecords: MarksRecord[] = [];
    classStudents.forEach(student => {
      const targetClass = student.currentClass;
      const studentScores = marksGrid[student.id] || {};
      const enteredSubjects = activeSubjects.filter(
        sub => typeof studentScores[sub.id] === 'number' && !Number.isNaN(studentScores[sub.id])
      );

      const existingRec = marksRecords.find(
        m => m.studentId === student.id && m.examTerm === selectedTerm && m.studentClass === targetClass
      );

      // Skip creating empty records for students who have zero entered marks
      if (enteredSubjects.length === 0 && !existingRec) {
        return;
      }

      if (enteredSubjects.length === 0 && existingRec) {
        studentRecords.push({
          id: existingRec.id,
          studentId: student.id,
          examTerm: selectedTerm,
          academicYear: settings.currentAcademicYear,
          studentClass: targetClass,
          testDate: examDate,
          testType: selectedTerm === 'Monthly Test' ? 'Monthly Test' : 'Term Exam',
          subjectScores: [],
          totalMaxMarks: 0,
          totalObtainedMarks: 0,
          percentage: 0,
          grade: '-',
          isPassed: false,
          remarks: 'Cleared'
        });
        return;
      }

      let totalMaxForStudent = 0;
      let totalObtained = 0;
      let isPassedAll = true;

      const subjectScores = enteredSubjects.map(sub => {
        const obtained = Number(studentScores[sub.id]);
        totalMaxForStudent += sub.totalMarks;
        totalObtained += obtained;
        if (obtained < sub.passingMarks) {
          isPassedAll = false;
        }
        return {
          subjectId: sub.id,
          subjectName: sub.name,
          totalMarks: sub.totalMarks,
          obtainedMarks: obtained,
          grade: calculateGrade(sub.totalMarks > 0 ? (obtained / sub.totalMarks) * 100 : 0).grade
        };
      });

      const percentage = totalMaxForStudent > 0 ? (totalObtained / totalMaxForStudent) * 100 : 0;
      const { grade, remarks } = calculateGrade(percentage);

      studentRecords.push({
        id: existingRec?.id || `mrk-${selectedTerm}-${student.id}`,
        studentId: student.id,
        examTerm: selectedTerm,
        academicYear: settings.currentAcademicYear,
        studentClass: targetClass,
        testDate: examDate,
        testType: selectedTerm === 'Monthly Test' ? 'Monthly Test' : 'Term Exam',
        subjectScores,
        totalMaxMarks: totalMaxForStudent,
        totalObtainedMarks: totalObtained,
        percentage: Number(percentage.toFixed(2)),
        grade,
        isPassed: isPassedAll && percentage >= 33,
        remarks
      });
    });

    // Assign positions per studentClass based on obtained marks among students with entered marks
    const sorted = [...studentRecords].sort((a, b) => b.totalObtainedMarks - a.totalObtainedMarks);
    const rankByClass: Partial<Record<StudentClass, number>> = {};
    const withPositions: MarksRecord[] = sorted.map(rec => {
      if (rec.subjectScores.length > 0 && rec.isPassed) {
        const nextRank = rankByClass[rec.studentClass] ?? 1;
        rankByClass[rec.studentClass] = nextRank + 1;
        return { ...rec, position: nextRank };
      }
      const { position: _unused, ...rest } = rec;
      return rest;
    });

    // Remove old records for this term and covered class(es)
    const coveredClasses = new Set(classStudents.map(s => s.currentClass));
    const savedIds = new Set(withPositions.map(r => r.id));
    const otherRecords = marksRecords.filter(m => {
      if (m.examTerm !== selectedTerm) return true;
      if (savedIds.has(m.id)) return false;
      if (isCombinedAllClasses) {
        return !coveredClasses.has(m.studentClass);
      }
      return m.studentClass !== selectedClass;
    });

    onSaveMarks([...otherRecords, ...withPositions]);

    // Mirror to permanent StudentTestRecord history (only students with scored subjects)
    const scoredWithPos = withPositions.filter(r => r.subjectScores.length > 0);
    if (onUpsertStudentTestRecords && scoredWithPos.length > 0) {
      const mirrorRecords: StudentTestRecord[] = scoredWithPos.map(rec => ({
        id: `strec-${rec.id}`,
        studentId: rec.studentId,
        testType: rec.examTerm === 'Monthly Test' ? 'Monthly Test' : 'Term Exam',
        testTitle: `${rec.examTerm} (${rec.academicYear})`,
        subjectName: `${rec.subjectScores.length} Subject(s)`,
        testDate: examDate || new Date().toISOString().split('T')[0],
        academicYear: rec.academicYear,
        studentClass: rec.studentClass,
        totalMarks: rec.totalMaxMarks,
        obtainedMarks: rec.totalObtainedMarks,
        percentage: rec.percentage,
        grade: rec.grade,
        isPassed: rec.isPassed,
        source: 'exam_grid',
        sourceId: rec.id,
        remarks: rec.remarks,
        createdAt: new Date().toISOString()
      }));
      onUpsertStudentTestRecords(mirrorRecords);
    }

    showToast(
      `Examination marks for ${selectedClassLabel} (${selectedTerm}) saved for ${activeSubjects.length} subject(s)!`
    );
  };

  const handleSaveClassTestMarks = () => {
    const selectedSubject =
      classSubjects.find(s => s.id === testSubjectId) ||
      subjects.find(s => s.id === testSubjectId);
    const subjectName = selectedSubject?.name || 'General';
    const maxVal = Math.max(1, Number(testMaxMarks) || 20);
    const cleanDate = testDate || new Date().toISOString().split('T')[0];
    const cleanTitle = testTitle.trim() || `${testType} (${subjectName})`;

    const newRecords: StudentTestRecord[] = [];
    classStudents.forEach(student => {
      const raw = testScores[student.id];
      if (raw === undefined || raw === '') return;
      const obt = Math.min(maxVal, Math.max(0, parseFloat(raw) || 0));
      const pct = Number(((obt / maxVal) * 100).toFixed(2));
      const targetClass = student.currentClass;
      const sourceId = `classtest-${targetClass}-${testType}-${cleanTitle}-${cleanDate}-${student.id}`
        .toLowerCase()
        .replace(/\s+/g, '_');

      newRecords.push({
        id: `strec-${Date.now()}-${student.id}`,
        studentId: student.id,
        testType,
        testTitle: cleanTitle,
        subjectId: selectedSubject?.id,
        subjectName,
        testDate: cleanDate,
        academicYear: settings.currentAcademicYear,
        studentClass: targetClass,
        totalMarks: maxVal,
        obtainedMarks: obt,
        percentage: pct,
        grade: computeLetterGrade(pct),
        isPassed: pct >= 33,
        source: 'class_test',
        sourceId,
        remarks: testRemarks[student.id]?.trim() || undefined,
        createdAt: new Date().toISOString()
      });
    });

    if (newRecords.length === 0) {
      showToast('Enter marks for at least one student before saving.');
      return;
    }

    if (onUpsertStudentTestRecords) {
      onUpsertStudentTestRecords(newRecords);
    }
    showToast(
      `Saved ${newRecords.length} permanent ${testType} score(s) for ${selectedClassLabel} (${cleanDate}).`
    );
  };

  // --- EXCEL TEMPLATE DOWNLOAD GENERATOR ---
  const handleDownloadExcelTemplate = () => {
    const templateSubjects = classSubjects.filter(s => selectedTemplateSubjectIds.includes(s.id));
    if (templateSubjects.length === 0) {
      alert('Please select at least one subject to include in the Excel template.');
      return;
    }

    // Build row data with required columns:
    // Serial number, Roll number, GR No, (Class when combined), Name, Father's Name, Surname, Subjects (chosen)
    const dataRows = classStudents.map((student, idx) => {
      const row: Record<string, any> = {
        'Serial No': idx + 1,
        'Roll No': student.rollNo,
        'GR No': student.grNo,
        ...(isCombinedAllClasses ? { 'Class': student.currentClass } : {}),
        'Name': student.name,
        "Father's Name": student.fatherName,
        'Surname': student.casteSurname || ''
      };

      templateSubjects.forEach(sub => {
        // Leave existing mark or empty for teacher entry
        const existingScore = marksGrid[student.id]?.[sub.id];
        row[`${sub.name} (Max: ${sub.totalMarks})`] =
          typeof existingScore === 'number' ? existingScore : '';
      });

      return row;
    });

    // Create Worksheet
    const worksheet = XLSX.utils.json_to_sheet(dataRows);

    // Auto-fit column widths
    const colWidths = [
      { wch: 10 }, // Serial No
      { wch: 10 }, // Roll No
      { wch: 12 }, // GR No
      ...(isCombinedAllClasses ? [{ wch: 14 }] : []),
      { wch: 24 }, // Name
      { wch: 24 }, // Father Name
      { wch: 16 }  // Surname
    ];
    templateSubjects.forEach(s => colWidths.push({ wch: Math.max(s.name.length + 12, 16) }));
    worksheet['!cols'] = colWidths;

    const workbook = XLSX.utils.book_new();
    const sheetTitle = (isCombinedAllClasses ? 'All Classes Marks' : `${selectedClass} Marks`).slice(0, 31);
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetTitle);

    // Instruction Sheet for Teachers
    const instructionsData = [
      { 'Marks Entry Guidelines': '1. Do NOT change or rename the column headers.' },
      { 'Marks Entry Guidelines': '2. Roll number or GR number is used to automatically map marks to each student.' },
      { 'Marks Entry Guidelines': '3. Enter marks under each subject column between 0 and maximum marks.' },
      { 'Marks Entry Guidelines': '4. Total, Percentage, Grades, and Positions are calculated AUTOMATICALLY by the app!' },
      { 'Marks Entry Guidelines': `5. Target Class: ${selectedClassLabel} | Term: ${selectedTerm} | Session: ${settings.currentAcademicYear}` }
    ];
    const instructionSheet = XLSX.utils.json_to_sheet(instructionsData);
    XLSX.utils.book_append_sheet(workbook, instructionSheet, 'Instructions');

    const cleanClassName = isCombinedAllClasses ? 'All_Classes' : selectedClass.replace(/\s+/g, '_');
    const cleanTerm = selectedTerm.replace(/\s+/g, '_');
    XLSX.writeFile(workbook, `Marks_Template_${cleanClassName}_${cleanTerm}.xlsx`);
    setIsTemplateModalOpen(false);
    showToast(`📥 Excel template for ${selectedClassLabel} downloaded successfully!`);
  };

  // --- EXCEL IMPORT PARSER ---
  const handleImportExcelFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        const workbook = XLSX.read(buffer, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });

        if (rows.length === 0) {
          alert('The uploaded Excel sheet contains no data rows.');
          return;
        }

        const headers = Object.keys(rows[0] || {});

        // Match subject columns
        const matchedSubjects: Array<{ id: string; name: string; maxMarks: number; colHeader: string }> = [];
        classSubjects.forEach(sub => {
          const subLower = sub.name.toLowerCase().trim();
          const colHeader = headers.find(h => {
            const hLower = h.toLowerCase().trim();
            return (
              hLower === subLower ||
              hLower.startsWith(subLower) ||
              hLower.includes(subLower) ||
              (sub.code && hLower.includes(sub.code.toLowerCase()))
            );
          });
          if (colHeader) {
            matchedSubjects.push({
              id: sub.id,
              name: sub.name,
              maxMarks: sub.totalMarks,
              colHeader
            });
          }
        });

        // Find identification columns (Roll No, GR No, Name)
        const rollHeader = headers.find(h => {
          const l = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return l === 'rollno' || l === 'roll' || l === 'rno' || l === 'rollnumber';
        });

        const grHeader = headers.find(h => {
          const l = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return l === 'grno' || l === 'gr' || l === 'grnumber' || l === 'regno';
        });

        const nameHeader = headers.find(h => {
          const l = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return l === 'name' || l === 'pupilname' || l === 'studentname';
        });

        const fatherHeader = headers.find(h => {
          const l = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return l.includes('father') || l.includes('parent');
        });

        const surnameHeader = headers.find(h => {
          const l = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return l.includes('surname') || l.includes('caste');
        });

        const classHeader = headers.find(h => {
          const l = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          return l === 'class' || l === 'studentclass' || l === 'classname';
        });

        // Map rows to students
        const parsedGrid: { [studentId: string]: { [subjectId: string]: number } } = {};
        let matchedCount = 0;

        const previewRows: any[] = [];

        rows.forEach(row => {
          const rowRoll = rollHeader ? parseInt(String(row[rollHeader]).replace(/[^0-9]/g, ''), 10) : NaN;
          const rowGr = grHeader ? String(row[grHeader]).trim() : '';
          const rowName = nameHeader ? String(row[nameHeader]).toLowerCase().trim() : '';
          const rowClass = classHeader ? String(row[classHeader]).toLowerCase().trim() : '';

          // Match by unique GR No first, then Class+Roll in combined mode, then Roll/Name
          const matchedStudent =
            (rowGr
              ? classStudents.find(s => s.grNo.toLowerCase().trim() === rowGr.toLowerCase())
              : undefined) ||
            (!isNaN(rowRoll) && rowClass
              ? classStudents.find(
                  s => s.currentClass.toLowerCase().trim() === rowClass && s.rollNo === rowRoll
                )
              : undefined) ||
            (!isCombinedAllClasses && !isNaN(rowRoll)
              ? classStudents.find(s => s.rollNo === rowRoll)
              : undefined) ||
            (rowName
              ? classStudents.find(
                  s =>
                    s.name.toLowerCase().trim() === rowName &&
                    (!rowClass || s.currentClass.toLowerCase().trim() === rowClass)
                )
              : undefined);

          const scores: Record<string, number> = {};

          if (matchedStudent) {
            matchedCount++;
            parsedGrid[matchedStudent.id] = parsedGrid[matchedStudent.id] || {};

            matchedSubjects.forEach(ms => {
              const rawVal = row[ms.colHeader];
              let val = 0;
              if (typeof rawVal === 'number') {
                val = rawVal;
              } else if (typeof rawVal === 'string') {
                const cleaned = rawVal.replace(/[^0-9.]/g, '');
                val = parseFloat(cleaned) || 0;
              }
              // Clamp between 0 and maxMarks
              val = Math.min(Math.max(0, val), ms.maxMarks);
              parsedGrid[matchedStudent.id][ms.id] = val;
              scores[ms.id] = val;
            });

            previewRows.push({
              rollNo: matchedStudent.rollNo,
              grNo: matchedStudent.grNo,
              name: matchedStudent.name,
              fatherName: matchedStudent.fatherName,
              casteSurname: matchedStudent.casteSurname,
              matched: true,
              scores
            });
          } else {
            previewRows.push({
              rollNo: !isNaN(rowRoll) ? rowRoll : 0,
              grNo: rowGr || 'N/A',
              name: (nameHeader && row[nameHeader]) || 'Unknown Student',
              fatherName: (fatherHeader && row[fatherHeader]) || '',
              casteSurname: (surnameHeader && row[surnameHeader]) || '',
              matched: false,
              scores
            });
          }
        });

        setImportSummary({
          totalRows: rows.length,
          matchedStudents: matchedCount,
          matchedSubjects,
          parsedGrid,
          previewRows
        });
        setIsImportModalOpen(true);
      } catch (err: any) {
        console.error('Error parsing Excel marks file:', err);
        alert(`Failed to read Excel file: ${err?.message || 'Invalid format'}`);
      } finally {
        if (excelFileInputRef.current) {
          excelFileInputRef.current.value = '';
        }
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleApplyImportedMarks = () => {
    if (!importSummary) return;

    setMarksGrid(prev => {
      const next: { [studentId: string]: { [subjectId: string]: number | '' } } = { ...prev };
      for (const studentId in importSummary.parsedGrid) {
        const scores = importSummary.parsedGrid[studentId];
        next[studentId] = {
          ...(next[studentId] || {}),
          ...scores
        };
      }
      return next;
    });

    setIsImportModalOpen(false);
    showToast(
      `✅ Successfully imported marks for ${importSummary.matchedStudents} students across ${importSummary.matchedSubjects.length} subjects! Automatic totals, percentages & grades calculated.`
    );
  };

  const totalPossible = activeSubjects.reduce((sum, s) => sum + s.totalMarks, 0);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Hidden Excel File Input for Import */}
      <input
        type="file"
        ref={excelFileInputRef}
        onChange={handleImportExcelFile}
        accept=".xlsx,.xls,.csv"
        className="hidden"
      />

      {/* Header Banner */}
      <div className="no-print bg-white border border-slate-200 p-5 sm:p-6 rounded-2xl shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-700 flex items-center justify-center font-bold">
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                Marks Entry & Examination Scoring Grid (امتحاني مارڪون)
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                Subject-wise score capture, Excel template generator, Excel auto-import, and automatic percentage & grading calculation.
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls: Quick Seat Box, Template, Import, Print, Save */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Clear Dummy 75 Marks Button */}
          {entryMode === 'term_grid' && (
            <button
              type="button"
              onClick={() => setIsClearDummyConfirmOpen(true)}
              disabled={dummyGridSummary.gridCellCount === 0 && dummyGridSummary.savedScoreCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-800 hover:bg-rose-100 disabled:opacity-45 disabled:cursor-not-allowed border border-rose-200 font-bold text-xs shadow-xs transition-colors cursor-pointer"
              title="Clear dummy 75% marks from the grid and saved records for this class and term"
            >
              <Eraser size={14} className="text-rose-600" />
              <span>Clear Dummy Marks</span>
            </button>
          )}

          {/* Quick Seat-Number Subjective Marks Box */}
          <button
            type="button"
            onClick={() => setIsQuickSeatMarksOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-300 font-bold text-xs shadow-xs transition-colors cursor-pointer"
            title="Open Seat Number Marks Update Box for fast subjective marks entry"
          >
            <Award size={14} className="text-amber-600" />
            <span>Marks Update Box (سيٽ نمبر مارڪون)</span>
          </button>

          {/* Download Excel Template Button */}
          <button
            onClick={() => setIsTemplateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 font-bold text-xs shadow-xs transition-colors cursor-pointer"
            title="Download formatted Excel template for easy offline marks entry"
          >
            <Download size={14} className="text-emerald-600" />
            <span>Excel Template (ٽيمپليٽ)</span>
          </button>

          {/* Import Marks from Excel Button */}
          <button
            onClick={() => excelFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-200 font-bold text-xs shadow-xs transition-colors cursor-pointer"
            title="Upload filled Excel sheet to automatically import student marks"
          >
            <Upload size={14} className="text-purple-600" />
            <span>Import Excel Marks (ايڪسل مان امپورٽ)</span>
          </button>

          {/* Print Award List */}
          <button
            onClick={() => triggerPrint()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
          >
            <Printer size={14} />
            <span>Print Award List</span>
          </button>

          {/* Save Marks Button */}
          <button
            onClick={handleSaveMarks}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-md shadow-blue-600/20 transition-all cursor-pointer"
          >
            <Save size={14} />
            <span>Save Marks & Positions</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher: Term Grid vs Class/Written/MCQ Test Entry */}
      <div className="no-print flex flex-wrap items-center gap-2 bg-slate-200/70 p-1.5 rounded-xl text-xs font-bold">
        <button
          type="button"
          onClick={() => setEntryMode('term_grid')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all cursor-pointer ${
            entryMode === 'term_grid'
              ? 'bg-white text-blue-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileSpreadsheet size={15} />
          <span>Term Examination Scoring Grid</span>
        </button>
        <button
          type="button"
          onClick={() => setEntryMode('class_test')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all cursor-pointer ${
            entryMode === 'class_test'
              ? 'bg-white text-emerald-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <TrendingUp size={15} />
          <span>Class / Written / MCQ Test Entry (Permanent Log)</span>
        </button>
      </div>

      {entryMode === 'class_test' ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase">Test Type</label>
                <select
                  value={testType}
                  onChange={e => setTestType(e.target.value as StudentTestType)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
                >
                  <option value="Class Test">Class Test</option>
                  <option value="Written Test">Written Test</option>
                  <option value="MCQ Test">MCQ Test</option>
                  <option value="Monthly Test">Monthly Test</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase">Class</label>
                <select
                  value={selectedClass}
                  onChange={e => setSelectedClass(e.target.value as TargetClassSelection)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
                >
                  <option value={ALL_CLASSES_OPTION}>Combine All Classes (سمورا ڪلاس)</option>
                  {ALL_CLASSES.map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase">Subject</label>
                <select
                  value={testSubjectId}
                  onChange={e => setTestSubjectId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
                >
                  {classSubjects.map(sub => (
                    <option key={sub.id} value={sub.id}>{sub.name}</option>
                  ))}
                  {classSubjects.length === 0 &&
                    subjects.map(sub => (
                      <option key={sub.id} value={sub.id}>{sub.name}</option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase">Test Title</label>
                <input
                  type="text"
                  value={testTitle}
                  onChange={e => setTestTitle(e.target.value)}
                  placeholder="e.g. Chapter 4 Written Test"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase">Test Date</label>
                <input
                  type="date"
                  value={testDate}
                  onChange={e => setTestDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase">Max Marks</label>
                <input
                  type="number"
                  min={1}
                  value={testMaxMarks}
                  onChange={e => setTestMaxMarks(Math.max(1, parseInt(e.target.value, 10) || 20))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 text-center w-14">Roll</th>
                    <th className="py-2.5 px-3 w-24">GR No</th>
                    {isCombinedAllClasses && <th className="py-2.5 px-3">Class</th>}
                    <th className="py-2.5 px-3">Student Name</th>
                    <th className="py-2.5 px-3 text-center">Obtained / {testMaxMarks}</th>
                    <th className="py-2.5 px-3 text-center">%</th>
                    <th className="py-2.5 px-3 text-center">Grade</th>
                    <th className="py-2.5 px-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classStudents.length === 0 ? (
                    <tr>
                      <td colSpan={isCombinedAllClasses ? 8 : 7} className="py-10 text-center text-slate-400">
                        No active students in {selectedClassLabel}.
                      </td>
                    </tr>
                  ) : (
                    classStudents.map(student => {
                      const raw = testScores[student.id] ?? '';
                      const num = raw === '' ? null : Math.min(testMaxMarks, Math.max(0, parseFloat(raw) || 0));
                      const pct = num !== null ? (num / testMaxMarks) * 100 : null;
                      const grade = pct !== null ? computeLetterGrade(pct) : '—';
                      return (
                        <tr key={student.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-center font-mono font-bold text-slate-600">#{student.rollNo}</td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-600">GR-{student.grNo}</td>
                          {isCombinedAllClasses && (
                            <td className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">{student.currentClass}</td>
                          )}
                          <td className="py-2 px-3">
                            <p className="font-bold text-slate-900">{student.name}</p>
                            <p className="text-[10px] text-slate-500">S/O {student.fatherName}</p>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <input
                              type="number"
                              min={0}
                              max={testMaxMarks}
                              step="0.5"
                              placeholder="—"
                              value={raw}
                              onChange={e =>
                                setTestScores(prev => ({
                                  ...prev,
                                  [student.id]: e.target.value
                                }))
                              }
                              className="w-20 border border-slate-300 rounded-lg px-2 py-1 text-center font-mono font-bold text-xs focus:ring-2 focus:ring-emerald-500"
                            />
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-bold tabular-nums">
                            {pct !== null ? `${pct.toFixed(1)}%` : '—'}
                          </td>
                          <td className="py-2 px-3 text-center font-bold">{grade}</td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              placeholder="Optional note..."
                              value={testRemarks[student.id] ?? ''}
                              onChange={e =>
                                setTestRemarks(prev => ({
                                  ...prev,
                                  [student.id]: e.target.value
                                }))
                              }
                              className="w-full border border-slate-200 rounded-lg px-2 py-1 text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <p className="text-[11px] text-slate-500">
                Each student&apos;s marks and test date are saved permanently into their individual progress record & graph.
              </p>
              <button
                type="button"
                onClick={handleSaveClassTestMarks}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 shadow-xs cursor-pointer self-end sm:self-auto"
              >
                <Save size={14} />
                Save to Permanent Student Record
              </button>
            </div>
          </div>

          {/* Recently Saved Class/Written/MCQ Test Records for Selected Class */}
          {studentTestRecords.filter(r => isCombinedAllClasses || r.studentClass === selectedClass).length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
              <h4 className="font-bold text-xs text-slate-900 flex items-center gap-2">
                <Calendar size={14} className="text-blue-600" />
                Saved Test Records for {selectedClassLabel} ({studentTestRecords.filter(r => isCombinedAllClasses || r.studentClass === selectedClass).length})
              </h4>
              <div className="max-h-64 overflow-y-auto overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Student</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Title & Subject</th>
                      <th className="py-2 px-3 text-center">Marks</th>
                      <th className="py-2 px-3 text-center">%</th>
                      {onDeleteStudentTestRecord && <th className="py-2 px-3 text-right">Remove</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...studentTestRecords]
                      .filter(r => isCombinedAllClasses || r.studentClass === selectedClass)
                      .sort((a, b) => (b.testDate || '').localeCompare(a.testDate || ''))
                      .slice(0, 40)
                      .map(rec => {
                        const st = students.find(s => s.id === rec.studentId);
                        return (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono font-bold text-slate-700">{rec.testDate}</td>
                            <td className="py-2 px-3 font-bold text-slate-900">
                              {st?.name || 'Student'}
                              {isCombinedAllClasses && (
                                <span className="ml-1.5 text-[10px] font-semibold text-slate-500">({rec.studentClass})</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-700 font-semibold">{rec.testType}</td>
                            <td className="py-2 px-3 text-slate-700">{rec.testTitle} — {rec.subjectName}</td>
                            <td className="py-2 px-3 text-center font-mono font-bold tabular-nums">{rec.obtainedMarks}/{rec.totalMarks}</td>
                            <td className="py-2 px-3 text-center font-mono font-bold text-emerald-700 tabular-nums">{rec.percentage.toFixed(1)}%</td>
                            {onDeleteStudentTestRecord && (
                              <td className="py-2 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => onDeleteStudentTestRecord(rec.id)}
                                  className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                  title="Delete entry"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
      {/* Selectors Bar */}
      <div className="no-print bg-white p-4 rounded-2xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
            Select Examination Term (امتحاني ٽرم):
          </label>
          <select
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 text-slate-900 font-bold text-xs rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500 outline-none"
          >
            {ALL_TERMS.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
            Target Class (ڪلاس):
          </label>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value as TargetClassSelection)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 text-slate-900 font-bold text-xs rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500 outline-none"
          >
            <option value={ALL_CLASSES_OPTION}>Combine All Classes (سمورا ڪلاس)</option>
            {ALL_CLASSES.map(cls => (
              <option key={cls} value={cls}>{cls}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
            Exam Date (تاريخ):
          </label>
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 text-slate-900 font-mono font-bold text-xs rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        <div className="flex items-end">
          <div className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs flex justify-between items-center text-slate-700">
            <div>
              <span className="font-bold block text-[10px] text-slate-500 uppercase">Total Maximum Marks</span>
              <span className="font-black text-slate-900 text-xs">
                {activeSubjects.length} of {classSubjects.length} Selected Subjects
              </span>
            </div>
            <span className="font-mono font-black text-blue-700 text-base tabular-nums">{totalPossible}</span>
          </div>
        </div>
      </div>

      {/* Subject Selection Panel for Customizing Term Subjects (e.g. 7 Subjects in Mid Term) */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <BookOpen size={15} className="text-blue-600 shrink-0" />
            <span className="font-bold text-slate-900">
              Subjects Included in {selectedTerm} ({selectedClassLabel}) Result:
            </span>
            <span className="font-mono font-bold text-blue-700 tabular-nums">
              {activeSubjects.length} / {classSubjects.length} subjects · Max {totalPossible}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold">
            <button
              type="button"
              onClick={handleSelectAllTermSubjects}
              className="text-blue-700 hover:underline cursor-pointer"
            >
              Select All
            </button>
            <span className="text-slate-300">·</span>
            <button
              type="button"
              onClick={handleClearAllTermSubjects}
              className="text-slate-500 hover:underline cursor-pointer"
            >
              Uncheck All
            </button>
            <span className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => setIsSubjectSelectorOpen(prev => !prev)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              {isSubjectSelectorOpen ? 'Hide Subjects' : 'Choose Subjects'}
            </button>
          </div>
        </div>

        {isSubjectSelectorOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {classSubjects.map(sub => {
              const isSelected = activeSubjects.some(s => s.id === sub.id);
              return (
                <label
                  key={sub.id}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50/70 border-blue-300 text-slate-900 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handleToggleTermSubject(sub.id)}
                    className="rounded border-slate-400 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span className="truncate flex-1">{sub.name}</span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                    ({sub.totalMarks})
                  </span>
                </label>
              );
            })}
          </div>
        )}

        {activeSubjects.length === 0 && (
          <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            Select at least 1 subject above to build the result grid for {selectedTerm}.
          </p>
        )}
      </div>

      {/* Interactive Marks Grid */}
      <div className="printable-area bg-white text-slate-900 rounded-2xl overflow-hidden shadow-xs border border-slate-200">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-black text-sm text-slate-900">
              {settings.schoolName} — Official Examination Award List
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Term: <strong className="text-slate-800">{selectedTerm}</strong> • Class: <strong className="text-slate-800">{selectedClassLabel}</strong> • Session: <strong className="font-mono text-slate-800">{settings.currentAcademicYear}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-700 tabular-nums">
            <span>Students: {classStudents.length}</span>
            <span aria-hidden="true">·</span>
            <span>Selected Subjects: {activeSubjects.length}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100/80 text-slate-700 uppercase text-[10.5px] font-black border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 w-12 text-center">Roll</th>
                <th className="py-2.5 px-3 w-20">GR No</th>
                {isCombinedAllClasses && <th className="py-2.5 px-3 min-w-[90px]">Class</th>}
                <th className="py-2.5 px-4 min-w-[150px]">Pupil Name</th>
                <th className="py-2.5 px-3 min-w-[100px]">Surname</th>
                {activeSubjects.map(sub => (
                  <th key={sub.id} className="py-2.5 px-2 text-center min-w-[75px]">
                    <div className="truncate font-bold">{sub.name.split(' ')[0]}</div>
                    <span className="text-[9px] text-slate-500 font-mono font-normal">({sub.totalMarks})</span>
                  </th>
                ))}
                <th className="py-2.5 px-3 text-center bg-slate-200/80 font-black text-slate-900">Total ({totalPossible})</th>
                <th className="py-2.5 px-2 text-center bg-slate-200/80 font-black text-slate-900">%</th>
                <th className="py-2.5 px-2 text-center bg-slate-200/80 font-black text-slate-900">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classStudents.length === 0 ? (
                <tr>
                  <td colSpan={activeSubjects.length + (isCombinedAllClasses ? 8 : 7)} className="text-center py-12 text-slate-400 font-medium">
                    No active students enrolled in {selectedClassLabel}.
                  </td>
                </tr>
              ) : activeSubjects.length === 0 ? (
                <tr>
                  <td colSpan={isCombinedAllClasses ? 8 : 7} className="text-center py-12 text-slate-400 font-medium">
                    Please select subjects above to enter marks and calculate results.
                  </td>
                </tr>
              ) : (
                classStudents.map((student) => {
                  const studentScores = marksGrid[student.id] || {};
                  let totalObt = 0;
                  let enteredMax = 0;
                  let hasAnyEntered = false;
                  activeSubjects.forEach(sub => {
                    const val = studentScores[sub.id];
                    if (typeof val === 'number' && !Number.isNaN(val)) {
                      hasAnyEntered = true;
                      totalObt += val;
                      enteredMax += sub.totalMarks;
                    }
                  });
                  const percentage = enteredMax > 0 ? (totalObt / enteredMax) * 100 : 0;
                  const { grade } = calculateGrade(percentage);

                  return (
                    <tr key={student.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-center text-slate-600">
                        #{student.rollNo}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-600">
                        GR-{student.grNo}
                      </td>
                      {isCombinedAllClasses && (
                        <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                          {student.currentClass}
                        </td>
                      )}
                      <td className="py-2.5 px-4">
                        <p className="font-bold text-slate-950 uppercase">{student.name}</p>
                        <p className="text-[10px] text-slate-500 font-medium">S/O {student.fatherName}</p>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-700">
                        {student.casteSurname || '—'}
                      </td>
                      {activeSubjects.map(sub => {
                        const score = studentScores[sub.id];
                        const hasNumber = typeof score === 'number' && !Number.isNaN(score);
                        const isFail = hasNumber && score < sub.passingMarks;
                        return (
                          <td key={sub.id} className="py-2.5 px-2 text-center">
                            <input
                              type="number"
                              min="0"
                              max={sub.totalMarks}
                              step="0.5"
                              placeholder="—"
                              value={hasNumber ? score : ''}
                              onChange={(e) => handleScoreChange(student.id, sub.id, e.target.value, sub.totalMarks)}
                              className={`w-16 border rounded-lg px-1.5 py-1 text-center font-mono font-bold text-xs tabular-nums no-print focus:ring-2 focus:ring-blue-500 ${
                                isFail ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-200 bg-slate-50'
                              }`}
                            />
                            <span className="hidden print:inline font-mono font-bold tabular-nums">
                              {hasNumber ? score : '—'}
                            </span>
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-center font-mono font-black text-slate-900 bg-slate-50/80 tabular-nums">
                        {hasAnyEntered ? totalObt : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-slate-700 bg-slate-50/80 tabular-nums">
                        {hasAnyEntered ? `${percentage.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold bg-slate-50/80">
                        {hasAnyEntered ? (
                          <span className={`px-2 py-0.5 rounded text-[10.5px] font-black ${
                            percentage >= 70 ? 'text-emerald-800 font-bold bg-emerald-100' :
                            percentage >= 40 ? 'text-blue-800 font-bold bg-blue-100' : 'text-rose-800 font-bold bg-rose-100'
                          }`}>
                            {grade}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Actions */}
        <div className="no-print p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-500 font-medium">
            💡 Marks entered or imported automatically recalculate totals, percentages, grades, and award list rankings.
          </p>
          <button
            onClick={handleSaveMarks}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Save size={15} />
            <span>Save Marks & Generate Positions</span>
          </button>
        </div>
      </div>
        </>
      )}

      {/* --- EXCEL TEMPLATE CONFIGURATION MODAL --- */}
      {isTemplateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="p-4 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet size={20} className="text-emerald-200" />
                <h3 className="font-black text-sm">Download Excel Marks Entry Template</h3>
              </div>
              <button
                onClick={() => setIsTemplateModalOpen(false)}
                className="text-emerald-200 hover:text-white p-1 rounded-lg hover:bg-emerald-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-emerald-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5 text-xs">
                  <CheckCircle2 size={15} className="text-emerald-700" />
                  Exact Columns Included as Requested:
                </p>
                <p className="text-[11px] text-emerald-800">
                  • <strong>Serial Number</strong> • <strong>Roll Number</strong> • <strong>GR Number</strong> • <strong>Name</strong> • <strong>Father's Name</strong> • <strong>Surname</strong> • <strong>Subject Marks Columns</strong>
                </p>
                <p className="text-[10px] text-emerald-700 mt-1 italic">
                  Note: Total marks, percentage, and grade are computed automatically when you import this template back into the app!
                </p>
              </div>

              {/* Class & Term Banner */}
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-slate-700">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Target Class</span>
                  <span className="font-black text-slate-900 text-xs">{selectedClassLabel}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Exam Term</span>
                  <span className="font-black text-slate-900 text-xs">{selectedTerm}</span>
                </div>
              </div>

              {/* Subject Selection Checkboxes */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="font-bold text-slate-800 uppercase text-[10.5px]">
                    Choose Subjects to Include (مضمون چونڊيو):
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTemplateSubjectIds(classSubjects.map(s => s.id))}
                      className="text-[10px] text-emerald-700 font-bold hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">•</span>
                    <button
                      type="button"
                      onClick={() => setSelectedTemplateSubjectIds([])}
                      className="text-[10px] text-slate-500 font-bold hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-1">
                  {classSubjects.map(sub => {
                    const isChecked = selectedTemplateSubjectIds.includes(sub.id);
                    return (
                      <label
                        key={sub.id}
                        className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950 font-bold'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedTemplateSubjectIds(prev => [...prev, sub.id]);
                            } else {
                              setSelectedTemplateSubjectIds(prev => prev.filter(id => id !== sub.id));
                            }
                          }}
                          className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                        <div className="truncate">
                          <span className="block truncate text-xs">{sub.name}</span>
                          <span className="text-[9.5px] text-slate-400 font-mono">Max: {sub.totalMarks}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsTemplateModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDownloadExcelTemplate}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs shadow-md shadow-emerald-700/20 flex items-center gap-2 cursor-pointer"
                >
                  <Download size={14} />
                  <span>Download .XLSX Template</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- EXCEL IMPORT PREVIEW & CONFIRMATION MODAL --- */}
      {isImportModalOpen && importSummary && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 flex flex-col max-h-[90vh]">
            <div className="p-4 bg-purple-700 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Upload size={20} className="text-purple-200" />
                <div>
                  <h3 className="font-black text-sm">Excel Marks Import Preview & Verification</h3>
                  <p className="text-[10px] text-purple-200">
                    Target: {selectedClassLabel} • Term: {selectedTerm}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsImportModalOpen(false)}
                className="text-purple-200 hover:text-white p-1 rounded-lg hover:bg-purple-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Metrics Bar */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-3 gap-3 text-xs shrink-0">
              <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                <span className="text-[10px] text-slate-500 font-bold uppercase block">Total Excel Rows</span>
                <span className="text-base font-black text-slate-900">{importSummary.totalRows}</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40">
                <span className="text-[10px] text-emerald-700 font-bold uppercase block">Matched Students</span>
                <span className="text-base font-black text-emerald-800">
                  {importSummary.matchedStudents} / {classStudents.length}
                </span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-purple-200 bg-purple-50/40">
                <span className="text-[10px] text-purple-700 font-bold uppercase block">Mapped Subjects</span>
                <span className="text-base font-black text-purple-800">
                  {importSummary.matchedSubjects.length} Subjects
                </span>
              </div>
            </div>

            {/* Subjects Mapping Badges */}
            <div className="px-4 py-2 bg-purple-50/50 border-b border-purple-100 flex flex-wrap items-center gap-1.5 shrink-0 text-xs">
              <span className="text-[10.5px] font-bold text-purple-900 mr-1">Detected Columns:</span>
              {importSummary.matchedSubjects.map(sub => (
                <span
                  key={sub.id}
                  className="bg-white text-purple-800 border border-purple-200 text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1"
                >
                  <Check size={10} className="text-emerald-600" />
                  <span>{sub.name} (Max {sub.maxMarks})</span>
                </span>
              ))}
            </div>

            {/* Preview Table */}
            <div className="p-4 overflow-y-auto flex-1">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-600 uppercase text-[9.5px] font-black sticky top-0">
                  <tr>
                    <th className="p-2 text-center">Status</th>
                    <th className="p-2 text-center">Roll</th>
                    <th className="p-2">Pupil Name</th>
                    <th className="p-2">Father Name</th>
                    <th className="p-2">Surname</th>
                    {importSummary.matchedSubjects.map(sub => (
                      <th key={sub.id} className="p-2 text-center">
                        {sub.name.split(' ')[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importSummary.previewRows.map((row, idx) => (
                    <tr
                      key={idx}
                      className={row.matched ? 'hover:bg-slate-50' : 'bg-rose-50/60 text-rose-900'}
                    >
                      <td className="p-2 text-center">
                        {row.matched ? (
                          <span className="bg-emerald-100 text-emerald-800 text-[9px] font-black px-1.5 py-0.5 rounded">
                            Matched
                          </span>
                        ) : (
                          <span className="bg-rose-200 text-rose-800 text-[9px] font-black px-1.5 py-0.5 rounded">
                            Unmatched
                          </span>
                        )}
                      </td>
                      <td className="p-2 font-mono font-bold text-center">#{row.rollNo || '—'}</td>
                      <td className="p-2 font-bold text-slate-900">{row.name}</td>
                      <td className="p-2 text-slate-600">{row.fatherName || '—'}</td>
                      <td className="p-2 text-slate-600">{row.casteSurname || '—'}</td>
                      {importSummary.matchedSubjects.map(sub => (
                        <td key={sub.id} className="p-2 text-center font-mono font-bold text-blue-700">
                          {row.scores[sub.id] !== undefined ? row.scores[sub.id] : '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom Actions */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <p className="text-[11px] text-slate-500">
                Clicking "Apply" will populate the interactive scoring grid with these marks.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyImportedMarks}
                  disabled={importSummary.matchedStudents === 0}
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-black text-xs shadow-md shadow-purple-700/20 flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles size={14} />
                  <span>Apply Imported Marks ({importSummary.matchedStudents})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- CLEAR DUMMY MARKS CONFIRMATION MODAL --- */}
      {isClearDummyConfirmOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Clear Dummy 75 Marks</h3>
              <button
                type="button"
                onClick={() => setIsClearDummyConfirmOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 text-xs text-slate-700 space-y-2 leading-relaxed">
              <p>
                This will clear <strong className="text-slate-900">{dummyGridSummary.gridCellCount}</strong> dummy 75% cell(s) in the{' '}
                <strong>{selectedClassLabel}</strong> ({selectedTerm}) scoring grid
                {dummyGridSummary.savedScoreCount > 0
                  ? ` and ${dummyGridSummary.savedScoreCount} saved dummy score(s) across ${dummyGridSummary.savedRecordCount} student record(s)`
                  : ''}.
              </p>
              <p className="text-slate-500">
                Any real marks you already entered will stay untouched, and cleared cells will stay blank even after refreshing.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsClearDummyConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-white text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearDummyMarks}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Yes, Clear Dummy Marks
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- QUICK SEAT-NUMBER SUBJECTIVE MARKS UPDATE BOX --- */}
      <QuickSeatMarksModal
        isOpen={isQuickSeatMarksOpen}
        onClose={() => setIsQuickSeatMarksOpen(false)}
        students={students}
        subjects={subjects}
        marksRecords={marksRecords}
        onSaveMarks={onSaveMarks}
        onSyncGridScore={handleSyncGridScore}
        settings={settings}
        initialTerm="Mid Term"
      />
    </div>
  );
};
