import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Printer,
  Trophy,
  Eraser,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Search,
  X
} from 'lucide-react';
import {
  Student,
  MarksRecord,
  StudentClass,
  ExamTerm,
  SubjectItem,
  InstitutionalSettings
} from '../types';
import { ALL_CLASSES, ALL_TERMS, calculateGrade, triggerPrint } from '../lib/utils';
import { SchoolLogo } from '../components/SchoolLogo';

interface ResultManagementViewProps {
  students: Student[];
  marksRecords: MarksRecord[];
  subjects: SubjectItem[];
  settings: InstitutionalSettings;
  onGenerateReportCard: (studentId: string) => void;
  onSaveMarks: (records: MarksRecord[]) => void;
  canDeleteRecords?: boolean;
}

function isDummy75Score(totalMarks: number, obtainedMarks: number): boolean {
  if (obtainedMarks === 75) return true;
  if (totalMarks > 0 && obtainedMarks === Math.floor(totalMarks * 0.75)) return true;
  return false;
}

export const ResultManagementView: React.FC<ResultManagementViewProps> = ({
  students,
  marksRecords,
  subjects,
  settings,
  onGenerateReportCard,
  onSaveMarks,
  canDeleteRecords = true
}) => {
  const [selectedTerm, setSelectedTerm] = useState<ExamTerm>('Annual Examination');
  const [selectedClass, setSelectedClass] = useState<StudentClass | 'ALL'>('Class 8');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [rowsPerPageMode, setRowsPerPageMode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('gbels_gazette_rows_per_page_v1');
      if (saved) return saved;
    } catch {}
    return 'auto';
  });
  const [customRowsPerPage, setCustomRowsPerPage] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('gbels_gazette_custom_rows_v1'));
      if (Number.isFinite(saved) && saved >= 1 && saved <= 50) return Math.round(saved);
    } catch {}
    return 20;
  });
  const [toast, setToast] = useState<{ type: 'success' | 'warning'; message: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    mode: 'clear_dummy' | 'delete_single' | 'delete_bulk';
    targetRecordIds: string[];
    studentName?: string;
    dummyScoreCount?: number;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('gbels_gazette_rows_per_page_v1', rowsPerPageMode);
    } catch {}
  }, [rowsPerPageMode]);

  useEffect(() => {
    try {
      localStorage.setItem('gbels_gazette_custom_rows_v1', String(customRowsPerPage));
    } catch {}
  }, [customRowsPerPage]);

  const selectedClassLabel = selectedClass === 'ALL' ? 'All Classes' : selectedClass;

  const studentById = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach(s => map.set(s.id, s));
    return map;
  }, [students]);

  const classSubjects = useMemo(() => {
    const applicable =
      selectedClass === 'ALL'
        ? subjects
        : subjects.filter(sub => sub.applicableClasses.includes(selectedClass));
    try {
      const raw = localStorage.getItem('gbels_exam_grid_subjects_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        const key = `${selectedTerm}::${selectedClass}`;
        const allKey = `${selectedTerm}::ALL`;
        const chosenIds = Array.isArray(parsed?.[key])
          ? parsed[key]
          : Array.isArray(parsed?.[allKey])
          ? parsed[allKey]
          : null;
        if (chosenIds && chosenIds.length > 0) {
          const idSet = new Set<string>(chosenIds);
          const filtered = applicable.filter(sub => idSet.has(sub.id));
          if (filtered.length > 0) return filtered;
        }
      }
    } catch {}
    return applicable;
  }, [subjects, selectedClass, selectedTerm, marksRecords]);

  // Get marks for selected class (or all classes) and term, sorted top-to-bottom by obtained marks
  const termMarks = useMemo(
    () =>
      marksRecords
        .filter(
          m =>
            m.examTerm === selectedTerm &&
            (selectedClass === 'ALL' || m.studentClass === selectedClass)
        )
        .sort((a, b) => {
          const aHasScores = a.subjectScores.length > 0 && a.totalMaxMarks > 0;
          const bHasScores = b.subjectScores.length > 0 && b.totalMaxMarks > 0;
          if (aHasScores !== bHasScores) return aHasScores ? -1 : 1;

          const obtainedDiff = (Number(b.totalObtainedMarks) || 0) - (Number(a.totalObtainedMarks) || 0);
          if (obtainedDiff !== 0) return obtainedDiff;

          const pctDiff = (Number(b.percentage) || 0) - (Number(a.percentage) || 0);
          if (pctDiff !== 0) return pctDiff;

          const stA = studentById.get(a.studentId);
          const stB = studentById.get(b.studentId);
          return (stA?.name || '').localeCompare(stB?.name || '');
        }),
    [marksRecords, selectedTerm, selectedClass, studentById]
  );

  // Keep selections scoped to current visible term/class records
  useEffect(() => {
    setSelectedStudentIds(new Set());
    setSearchQuery('');
  }, [selectedTerm, selectedClass]);

  // Visible rows on screen after optional search filter
  const visibleTermMarks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return termMarks;
    return termMarks.filter(rec => {
      const st = studentById.get(rec.studentId);
      if (!st) return false;
      return (
        st.name.toLowerCase().includes(q) ||
        st.fatherName.toLowerCase().includes(q) ||
        String(st.rollNo).includes(q) ||
        (st.grNo || '').toLowerCase().includes(q) ||
        rec.studentClass.toLowerCase().includes(q)
      );
    });
  }, [termMarks, searchQuery, studentById]);

  const scoredMarks = useMemo(
    () => termMarks.filter(m => m.subjectScores.length > 0 && m.totalMaxMarks > 0),
    [termMarks]
  );

  // Top 3 rank holders (only among records that actually have subject marks)
  const topPositions =
    selectedClass === 'ALL'
      ? scoredMarks.slice(0, 3)
      : scoredMarks.filter(m => m.position && m.position <= 3).slice(0, 3);

  const totalAppeared = scoredMarks.length;
  const totalPassed = scoredMarks.filter(m => m.isPassed).length;
  const passPercentage = totalAppeared > 0 ? Math.round((totalPassed / totalAppeared) * 100) : null;

  // Count dummy 75 scores in target scope (selected students if checked, else all in class+term)
  const dummyStats = useMemo(() => {
    const scope =
      selectedStudentIds.size > 0
        ? termMarks.filter(m => selectedStudentIds.has(m.studentId))
        : termMarks;

    let recordCount = 0;
    let scoreCount = 0;
    const recordIds: string[] = [];

    scope.forEach(rec => {
      const hits = rec.subjectScores.filter(sc => isDummy75Score(sc.totalMarks, sc.obtainedMarks));
      if (hits.length > 0) {
        recordCount += 1;
        scoreCount += hits.length;
        recordIds.push(rec.id);
      }
    });

    return { recordCount, scoreCount, recordIds };
  }, [termMarks, selectedStudentIds]);

  const showToastMessage = (type: 'success' | 'warning', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const recomputePositionsForClassTerm = (records: MarksRecord[]): MarksRecord[] => {
    const next = [...records];
    const groups = new Map<StudentClass, { rec: MarksRecord; idx: number }[]>();

    next.forEach((rec, idx) => {
      if (rec.examTerm !== selectedTerm) return;
      if (selectedClass !== 'ALL' && rec.studentClass !== selectedClass) return;
      const list = groups.get(rec.studentClass) || [];
      list.push({ rec, idx });
      groups.set(rec.studentClass, list);
    });

    groups.forEach(targetIndices => {
      targetIndices.sort((a, b) => b.rec.totalObtainedMarks - a.rec.totalObtainedMarks);
      let rank = 1;
      targetIndices.forEach(item => {
        const rec = next[item.idx];
        const hasScores = rec.subjectScores.length > 0 && rec.totalMaxMarks > 0;
        if (hasScores && rec.isPassed) {
          next[item.idx] = { ...rec, position: rank };
          rank += 1;
        } else {
          const { position: _unused, ...rest } = rec;
          next[item.idx] = rest;
        }
      });
    });

    return next;
  };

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

  const allVisibleSelected =
    visibleTermMarks.length > 0 &&
    visibleTermMarks.every(rec => selectedStudentIds.has(rec.studentId));

  const handleToggleSelectAllVisible = () => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleTermMarks.forEach(rec => next.delete(rec.studentId));
      } else {
        visibleTermMarks.forEach(rec => next.add(rec.studentId));
      }
      return next;
    });
  };

  const handleRequestClearDummy = () => {
    if (dummyStats.recordIds.length === 0) {
      showToastMessage('warning', 'No dummy 75 marks found in the selected scope.');
      return;
    }
    setConfirmAction({
      mode: 'clear_dummy',
      targetRecordIds: dummyStats.recordIds,
      dummyScoreCount: dummyStats.scoreCount
    });
  };

  const handleRequestDeleteSingle = (rec: MarksRecord, studentName?: string) => {
    if (!canDeleteRecords) {
      showToastMessage('warning', 'Only Admin (or authorized teachers) can delete saved marks records.');
      return;
    }
    setConfirmAction({
      mode: 'delete_single',
      targetRecordIds: [rec.id],
      studentName: studentName || 'this student'
    });
  };

  const handleRequestDeleteBulk = () => {
    if (!canDeleteRecords) {
      showToastMessage('warning', 'Only Admin (or authorized teachers) can delete saved marks records.');
      return;
    }
    const targetIds = termMarks
      .filter(rec => selectedStudentIds.has(rec.studentId))
      .map(rec => rec.id);
    if (targetIds.length === 0) return;

    setConfirmAction({
      mode: 'delete_bulk',
      targetRecordIds: targetIds
    });
  };

  const handleConfirmAction = () => {
    if (!confirmAction) return;
    const targetSet = new Set(confirmAction.targetRecordIds);

    if (confirmAction.mode === 'clear_dummy') {
      const updated = marksRecords.map(rec => {
        if (!targetSet.has(rec.id)) return rec;

        const remainingScores = rec.subjectScores.filter(
          sc => !isDummy75Score(sc.totalMarks, sc.obtainedMarks)
        );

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
        const isPassedAllSubjects = remainingScores.every(sc => {
          const subMeta = subjects.find(s => s.id === sc.subjectId);
          const passingMarks = subMeta?.passingMarks ?? Math.ceil((sc.totalMarks || 100) * 0.33);
          return sc.obtainedMarks >= passingMarks;
        });

        return {
          ...rec,
          subjectScores: remainingScores,
          totalMaxMarks,
          totalObtainedMarks,
          percentage,
          grade,
          isPassed: isPassedAllSubjects && percentage >= 33,
          remarks
        };
      });

      const withPositions = recomputePositionsForClassTerm(updated);
      onSaveMarks(withPositions);
      showToastMessage(
        'success',
        `Cleared ${confirmAction.dummyScoreCount || 0} dummy 75 subject score(s) across ${confirmAction.targetRecordIds.length} student(s).`
      );
      setConfirmAction(null);
      return;
    }

    // Delete single or bulk records
    const remaining = marksRecords.filter(rec => !targetSet.has(rec.id));
    const withPositions = recomputePositionsForClassTerm(remaining);
    onSaveMarks(withPositions);

    // Prune deleted students from selection
    setSelectedStudentIds(prev => {
      const deletedStudentIds = new Set(
        marksRecords.filter(r => targetSet.has(r.id)).map(r => r.studentId)
      );
      const next = new Set(prev);
      deletedStudentIds.forEach(id => next.delete(id));
      return next;
    });

    showToastMessage(
      'success',
      confirmAction.mode === 'delete_single'
        ? `Deleted marks record for ${confirmAction.studentName}.`
        : `Deleted ${confirmAction.targetRecordIds.length} marks record(s) permanently.`
    );
    setConfirmAction(null);
  };

  // Exact ordered list of records that will print (honors checkbox selection if any)
  const printableRecords = useMemo(
    () =>
      selectedStudentIds.size > 0
        ? termMarks.filter(rec => selectedStudentIds.has(rec.studentId))
        : termMarks,
    [termMarks, selectedStudentIds]
  );

  // Effective rows per printed A4 landscape page
  const effectiveRowsPerPage = useMemo(() => {
    if (rowsPerPageMode === 'auto') {
      const total = printableRecords.length;
      if (total <= 0) return 20;
      if (total <= 25) return total;
      const pages = Math.ceil(total / 22);
      return Math.ceil(total / pages);
    }
    if (rowsPerPageMode === 'custom') {
      const n = Math.round(Number(customRowsPerPage) || 20);
      return Math.max(1, Math.min(50, n));
    }
    const parsed = Math.round(Number(rowsPerPageMode) || 20);
    return Math.max(1, Math.min(50, parsed));
  }, [rowsPerPageMode, customRowsPerPage, printableRecords.length]);

  // Pre-chunk records into exact printed pages so zero rows ever split/cut mid-page
  const printPages = useMemo(() => {
    if (printableRecords.length === 0) return [[] as MarksRecord[]];
    const pages: MarksRecord[][] = [];
    for (let i = 0; i < printableRecords.length; i += effectiveRowsPerPage) {
      pages.push(printableRecords.slice(i, i + effectiveRowsPerPage));
    }
    return pages;
  }, [printableRecords, effectiveRowsPerPage]);

  const subjCount = classSubjects.length;
  const printLayout = useMemo(() => {
    const fixed = {
      serial: 2.8,
      pos: 2.8,
      roll: 3.6,
      gr: 6.0,
      pupil: subjCount >= 12 ? 16 : subjCount >= 9 ? 18 : subjCount >= 7 ? 20 : 23,
      total: 6.6,
      pct: 4.4,
      grade: 3.8,
      result: 5.0,
    };
    const fixedTotal =
      fixed.serial +
      fixed.pos +
      fixed.roll +
      fixed.gr +
      fixed.pupil +
      fixed.total +
      fixed.pct +
      fixed.grade +
      fixed.result;
    const subject = subjCount > 0 ? Number(((100 - fixedTotal) / subjCount).toFixed(3)) : 0;

    // Exact A4 landscape height budget: 210mm - 4mm (2mm top + 2mm bottom) = 206mm -> target 202mm safe
    const headerMm = effectiveRowsPerPage <= 15 ? 23 : effectiveRowsPerPage <= 25 ? 19 : 16;
    const theadMm = effectiveRowsPerPage <= 15 ? 8.5 : effectiveRowsPerPage <= 25 ? 7.2 : 6.2;
    const footerMm = effectiveRowsPerPage <= 15 ? 15.5 : effectiveRowsPerPage <= 25 ? 13 : 11;
    const bufferMm = 3.5;
    const availableRowsMm = 202 - headerMm - theadMm - footerMm - bufferMm;

    const rawRowHeightMm = availableRowsMm / Math.max(1, effectiveRowsPerPage);
    const rowHeightMm = Number(Math.max(3.4, Math.min(16, rawRowHeightMm)).toFixed(2));
    const singleLinePupil = rowHeightMm < 7.2;

    // Height-safe font size (1pt = 0.3528mm) so text NEVER clips vertically
    const heightFontPt = singleLinePupil
      ? ((rowHeightMm - 0.7) * 0.56) / 0.3528
      : ((rowHeightMm - 1.1) * 0.33) / 0.3528;

    // Width-safe font size based on number of subject columns so NOTHING clips horizontally
    const widthFontPt =
      subjCount >= 12 ? 6.4 : subjCount >= 10 ? 7.2 : subjCount >= 8 ? 8.0 : subjCount >= 6 ? 9.0 : 10.0;

    const fontPt = Number(Math.max(4.8, Math.min(10.0, Math.min(heightFontPt, widthFontPt))).toFixed(1));
    const headerFontPt = Number(Math.max(4.6, Math.min(8.5, fontPt * 0.92)).toFixed(1));
    const subFontPt = Number(Math.max(4.4, fontPt - 0.8).toFixed(1));
    const cellPadY = rowHeightMm >= 10 ? 3 : rowHeightMm >= 7 ? 2 : rowHeightMm >= 5 ? 1 : 0.4;
    const logoSize = effectiveRowsPerPage <= 15 ? 44 : effectiveRowsPerPage <= 25 ? 36 : 28;
    const sigPadPx = effectiveRowsPerPage <= 15 ? 24 : effectiveRowsPerPage <= 25 ? 18 : 14;

    return {
      ...fixed,
      subject,
      rowHeightMm,
      singleLinePupil,
      fontPt,
      headerFontPt,
      subFontPt,
      cellPadY,
      logoSize,
      sigPadPx,
      headerMm,
      theadMm,
      footerMm,
    };
  }, [subjCount, effectiveRowsPerPage]);

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`no-print fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl border flex items-center gap-2.5 text-xs font-semibold ${
            toast.type === 'success'
              ? 'bg-slate-900 text-white border-slate-700'
              : 'bg-amber-50 text-amber-950 border-amber-300'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle size={16} className="text-amber-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="no-print bg-white border border-slate-200 p-6 rounded-xl shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Award className="text-blue-600" size={22} />
            Master Tabulation Sheet & Result Gazette
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Consolidated examination gazette, student rankings, pass/fail analytics, and merit awards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRequestClearDummy}
            disabled={dummyStats.recordIds.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 disabled:opacity-45 disabled:cursor-not-allowed text-amber-900 border border-amber-300 font-semibold text-xs shadow-xs transition-colors cursor-pointer"
            title="Clear dummy 75 marks from students in this class & term"
          >
            <Eraser size={15} className="text-amber-700" />
            <span>
              {selectedStudentIds.size > 0
                ? `Clear Dummy 75 (${dummyStats.recordCount})`
                : `Clear Dummy 75 Marks${dummyStats.recordCount > 0 ? ` (${dummyStats.recordCount})` : ''}`}
            </span>
          </button>

          {selectedStudentIds.size > 0 && (
            <button
              type="button"
              onClick={handleRequestDeleteBulk}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-semibold text-xs shadow-xs transition-colors cursor-pointer"
              title="Delete marks records for checked students"
            >
              <Trash2 size={15} className="text-rose-600" />
              <span>Delete Selected ({selectedStudentIds.size})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => triggerPrint('landscape', '2mm')}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Printer size={16} />
            <span>
              {selectedStudentIds.size > 0
                ? `Print Selected (${selectedStudentIds.size})`
                : 'Print Gazette Sheet'}
            </span>
          </button>
        </div>
      </div>

      {/* Selectors & Filters */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Term:</label>
          <select
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)}
            className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-3 py-2.5 shadow-xs focus:ring-2 focus:ring-blue-500"
          >
            {ALL_TERMS.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Class:</label>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value as StudentClass | 'ALL')}
            className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-3 py-2.5 shadow-xs focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Classes (سڀئي ڪلاس)</option>
            {ALL_CLASSES.map(cls => (
              <option key={cls} value={cls}>{cls}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Rows / Page (Print):
            <span className="ml-1 font-normal text-slate-500 tabular-nums">
              {printableRecords.length > 0
                ? `(${printPages.length} ${printPages.length === 1 ? 'page' : 'pages'} • ${printLayout.fontPt}pt)`
                : ''}
            </span>
          </label>
          <div className="flex items-center gap-1.5">
            <select
              value={rowsPerPageMode}
              onChange={(e) => setRowsPerPageMode(e.target.value)}
              className="flex-1 min-w-0 bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-2.5 py-2.5 shadow-xs focus:ring-2 focus:ring-blue-500"
            >
              <option value="auto">Auto Fit ({effectiveRowsPerPage}/pg)</option>
              <option value="8">8 Rows / Page</option>
              <option value="10">10 Rows / Page</option>
              <option value="12">12 Rows / Page</option>
              <option value="15">15 Rows / Page</option>
              <option value="18">18 Rows / Page</option>
              <option value="20">20 Rows / Page</option>
              <option value="25">25 Rows / Page</option>
              <option value="30">30 Rows / Page</option>
              <option value="35">35 Rows / Page</option>
              <option value="40">40 Rows / Page</option>
              <option value="custom">Custom...</option>
            </select>
            {rowsPerPageMode === 'custom' && (
              <input
                type="number"
                min={1}
                max={50}
                value={customRowsPerPage}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val)) {
                    setCustomRowsPerPage(Math.max(1, Math.min(50, val)));
                  } else if (e.target.value === '') {
                    setCustomRowsPerPage(1);
                  }
                }}
                aria-label="Custom rows per page"
                className="w-16 bg-white border border-slate-300 text-slate-900 text-xs font-mono font-bold rounded-lg px-2 py-2.5 text-center shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 p-2.5 rounded-xl text-xs flex justify-between items-center shadow-xs">
          <span className="text-slate-500 font-medium">Total Appeared:</span>
          <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">{totalAppeared}</span>
        </div>

        <div className="bg-white border border-slate-200 p-2.5 rounded-xl text-xs flex justify-between items-center shadow-xs">
          <span className="text-slate-500 font-medium">Overall Pass Rate:</span>
          <span className="font-mono font-bold text-emerald-600 text-sm tabular-nums">
            {passPercentage !== null ? `${passPercentage}%` : '—'}
          </span>
        </div>
      </div>

      {/* Student Selection & Search Toolbar for Print / Clear / Delete */}
      {termMarks.length > 0 && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student by Name, Father, Roll, or GR No..."
              className="w-full pl-8 pr-8 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-600 font-medium tabular-nums">
              {selectedStudentIds.size > 0
                ? `Selected ${selectedStudentIds.size} of ${termMarks.length} — Print will include only selected students`
                : `Showing ${visibleTermMarks.length} of ${termMarks.length} students (check boxes to print specific students)`}
            </span>
            <button
              type="button"
              onClick={handleToggleSelectAllVisible}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer"
            >
              {allVisibleSelected ? 'Unselect All' : 'Select All'}
            </button>
            {selectedStudentIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedStudentIds(new Set())}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 font-semibold cursor-pointer"
              >
                Clear Selection
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top 3 Positions Podium (Hidden on print) */}
      {topPositions.length > 0 && (
        <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-3">
          {topPositions.map((pos, idx) => {
            const student = studentById.get(pos.studentId);
            const badgeBg = idx === 0 ? 'bg-amber-100 text-amber-900 border-amber-300' :
                            idx === 1 ? 'bg-slate-100 text-slate-900 border-slate-300' :
                                        'bg-orange-100 text-orange-900 border-orange-300';
            return (
              <div
                key={pos.id}
                className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs relative overflow-hidden flex items-center justify-between"
              >
                <div>
                  <span className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${badgeBg}`}>
                    {idx === 0 ? '🥇 1st Position' : idx === 1 ? '🥈 2nd Position' : '🥉 3rd Position'}
                  </span>
                  <h4 className="font-bold text-sm text-slate-900 mt-2">{student?.name || 'Top Student'}</h4>
                  <p className="text-xs text-slate-500">S/O {student?.fatherName}</p>
                  <p className="text-[11px] font-mono mt-1 font-semibold text-blue-600 tabular-nums">
                    Score: {pos.totalObtainedMarks} / {pos.totalMaxMarks} ({pos.percentage}%)
                  </p>
                </div>
                <Trophy size={36} className="text-amber-400 shrink-0" />
              </div>
            );
          })}
        </div>
      )}

      {/* Dynamic Edge-to-Edge A4 Landscape Print Styles */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media screen {
          .print-gazette-pages {
            display: none !important;
          }
        }
        @media print {
          @page gazette-landscape {
            size: A4 landscape;
            margin: 2mm;
          }
          .screen-gazette-wrapper {
            display: none !important;
          }
          body[data-print-orientation="landscape"] .print-gazette-pages,
          .print-gazette-pages {
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          body[data-print-orientation="landscape"] .printable-area.gazette-page-sheet,
          .printable-area.landscape-print.gazette-page-sheet,
          .gazette-page-sheet {
            page: gazette-landscape;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            width: 100% !important;
            max-width: 100% !important;
            min-width: 0 !important;
            min-height: 202mm !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: #ffffff !important;
            overflow: visible !important;
            box-sizing: border-box !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: always !important;
            break-after: page !important;
          }
          .gazette-page-sheet:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
          .gazette-page-sheet .gazette-print-header {
            display: flex !important;
            align-items: center !important;
            gap: 8px !important;
            padding-bottom: 1.5mm !important;
            margin-bottom: 1.2mm !important;
            border-bottom: 1.25pt solid #0f172a !important;
            box-sizing: border-box !important;
          }
          .gazette-page-sheet .gazette-print-table {
            width: 100% !important;
            max-width: 100% !important;
            table-layout: fixed !important;
            border-collapse: collapse !important;
            margin: 0 !important;
            box-sizing: border-box !important;
            font-size: ${printLayout.fontPt}pt !important;
            line-height: 1.08 !important;
          }
          .gazette-page-sheet .gazette-print-table thead {
            display: table-header-group !important;
          }
          .gazette-page-sheet .gazette-print-table thead tr {
            height: ${printLayout.theadMm}mm !important;
          }
          .gazette-page-sheet .gazette-print-table tbody tr {
            height: ${printLayout.rowHeightMm}mm !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .gazette-page-sheet .gazette-print-table th,
          .gazette-page-sheet .gazette-print-table td {
            min-width: 0 !important;
            box-sizing: border-box !important;
            padding: ${printLayout.cellPadY}px 1.5px !important;
            border: 0.65pt solid #1e293b !important;
            font-size: ${printLayout.fontPt}pt !important;
            line-height: 1.08 !important;
            vertical-align: middle !important;
            overflow-wrap: break-word !important;
            word-break: break-word !important;
          }
          .gazette-page-sheet .gazette-print-table th {
            background-color: #f1f5f9 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            font-size: ${printLayout.headerFontPt}pt !important;
            font-weight: 800 !important;
            padding: 1.5px 1px !important;
          }
          .gazette-page-sheet th.gz-col-serial { width: ${printLayout.serial}% !important; }
          .gazette-page-sheet th.gz-col-pos { width: ${printLayout.pos}% !important; }
          .gazette-page-sheet th.gz-col-roll { width: ${printLayout.roll}% !important; }
          .gazette-page-sheet th.gz-col-gr { width: ${printLayout.gr}% !important; }
          .gazette-page-sheet th.gz-col-pupil { width: ${printLayout.pupil}% !important; }
          .gazette-page-sheet th.gz-col-subject {
            width: ${printLayout.subject}% !important;
            overflow-wrap: anywhere !important;
          }
          .gazette-page-sheet th.gz-col-total { width: ${printLayout.total}% !important; }
          .gazette-page-sheet th.gz-col-pct { width: ${printLayout.pct}% !important; }
          .gazette-page-sheet th.gz-col-grade { width: ${printLayout.grade}% !important; }
          .gazette-page-sheet th.gz-col-result { width: ${printLayout.result}% !important; }
          .gazette-page-sheet .gazette-num-cell {
            white-space: nowrap !important;
            overflow-wrap: normal !important;
            word-break: normal !important;
          }
          .gazette-page-sheet .gazette-pupil-name {
            font-size: ${printLayout.fontPt}pt !important;
            font-weight: 700 !important;
            line-height: 1.06 !important;
          }
          .gazette-page-sheet .gazette-pupil-sub {
            font-size: ${printLayout.subFontPt}pt !important;
            line-height: 1.04 !important;
          }
          .gazette-page-sheet .gazette-print-footer {
            margin-top: 1.5mm !important;
            padding-top: 1.5mm !important;
            border-top: 1pt solid #0f172a !important;
            box-sizing: border-box !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .gazette-page-sheet .gazette-print-footer .sig-line {
            padding-bottom: ${printLayout.sigPadPx}px !important;
          }
        }
      ` }} />

      {/* Interactive Screen Master Gazette Table */}
      <div className="screen-gazette-wrapper no-print bg-white text-slate-900 rounded-xl shadow-xs border border-slate-200 p-4 md:p-6">
        <div className="gazette-header relative flex items-center gap-4 pb-4 mb-4 border-b-2 border-slate-900">
          <SchoolLogo size={64} className="shadow-xs shrink-0" />
          <div className="flex-1 text-center">
            <p className="text-[11px] print:text-[9px] font-bold uppercase tracking-wider text-slate-700">
              Government of Sindh • School Education & Literacy Department
            </p>
            <h2 className="text-base md:text-xl print:text-base font-black text-slate-950 uppercase mt-0.5 print:mt-0">
              {settings.schoolName}
            </h2>
            <p className="text-xs print:text-[10px] font-semibold text-slate-800">
              {settings.sindhiUrduName}
            </p>
            <div className="flex flex-wrap justify-center gap-x-6 print:gap-x-4 text-xs print:text-[9.5px] text-slate-800 mt-2 print:mt-1 font-mono font-bold">
              <span>SEMIS: {settings.semisCode}</span>
              <span>EXAMINATION: {selectedTerm.toUpperCase()}</span>
              <span>CLASS: {selectedClass === 'ALL' ? 'ALL CLASSES' : selectedClass}</span>
              <span>SESSION: {settings.currentAcademicYear}</span>
            </div>
          </div>
        </div>
        <div className="gazette-banner-title text-center mb-4">
          <div className="inline-block px-4 py-0.5 bg-slate-900 text-white font-black text-xs print:text-[10px] uppercase tracking-widest rounded">
            MASTER TABULATION SHEET / RESULT GAZETTE
          </div>
        </div>

        <div className="gazette-table-wrap overflow-x-auto">
          <table className="w-full text-left text-[11px] border-collapse border border-slate-800">
            <thead className="bg-slate-100 text-slate-900 font-bold border-b border-slate-800 text-center">
              <tr>
                <th className="border border-slate-800 p-2 w-9 no-print">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={handleToggleSelectAllVisible}
                    className="rounded border-slate-400 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    aria-label="Select all visible students"
                  />
                </th>
                <th className="border border-slate-800 p-2 w-10 gz-col-serial">S#</th>
                <th className="border border-slate-800 p-2 w-10 gz-col-pos">Pos</th>
                <th className="border border-slate-800 p-2 w-12 gz-col-roll">Roll</th>
                <th className="border border-slate-800 p-2 w-16 gz-col-gr">GR No</th>
                <th className="border border-slate-800 p-2 text-left min-w-[140px] gz-col-pupil">Pupil & Father Name</th>
                {classSubjects.map(sub => (
                  <th key={sub.id} className="border border-slate-800 p-1 min-w-[55px] gz-col-subject">
                    <div>{sub.name.split(' ')[0]}</div>
                    <span className="text-[9px] print:text-[5.5pt] font-normal">({sub.totalMarks})</span>
                  </th>
                ))}
                <th className="border border-slate-800 p-1.5 w-16 bg-slate-200 gz-col-total">Total</th>
                <th className="border border-slate-800 p-1.5 w-14 bg-slate-200 gz-col-pct">%</th>
                <th className="border border-slate-800 p-1.5 w-14 bg-slate-200 gz-col-grade">Grade</th>
                <th className="border border-slate-800 p-1.5 w-16 gz-col-result">Result</th>
                <th className="border border-slate-800 p-1.5 w-28 no-print">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleTermMarks.length === 0 && (
                <tr className={selectedStudentIds.size > 0 ? 'no-print' : ''}>
                  <td colSpan={classSubjects.length + 11} className="text-center py-10 text-slate-500 font-semibold">
                    {termMarks.length === 0
                      ? `No result records found for ${selectedClassLabel} in ${selectedTerm}. Use "Marks Entry & Results" to input scores.`
                      : 'No students match your current search filter.'}
                  </td>
                </tr>
              )}
              {(() => {
                let screenSerial = 0;
                let printSerial = 0;
                return termMarks.map((rec) => {
                  const student = studentById.get(rec.studentId);
                  const isChecked = selectedStudentIds.has(rec.studentId);
                  const isVisibleOnScreen = visibleTermMarks.some(v => v.id === rec.id);
                  const showOnPrint = selectedStudentIds.size === 0 ? true : isChecked;
                  if (!isVisibleOnScreen && !showOnPrint) return null;

                  if (isVisibleOnScreen) screenSerial += 1;
                  if (showOnPrint) printSerial += 1;
                  const rowScreenSerial = screenSerial;
                  const rowPrintSerial = printSerial;

                  const hasScoredSubjects = rec.subjectScores.length > 0 && rec.totalMaxMarks > 0;
                  const rowVisibilityClass = !showOnPrint
                    ? 'no-print'
                    : !isVisibleOnScreen
                    ? 'hidden print:table-row'
                    : '';

                  return (
                    <tr
                      key={rec.id}
                      className={`border-b border-slate-800 text-center transition-colors ${
                        isChecked ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      } ${rowVisibilityClass}`}
                    >
                      <td className="border border-slate-800 p-2 no-print">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleStudent(rec.studentId)}
                          className="rounded border-slate-400 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          aria-label={`Select ${student?.name || 'student'}`}
                        />
                      </td>
                      <td className="border border-slate-800 p-2 font-mono font-bold text-slate-800 tabular-nums gazette-num-cell">
                        <span className="print:hidden">{rowScreenSerial}</span>
                        <span className="hidden print:inline">{rowPrintSerial}</span>
                      </td>
                      <td className="border border-slate-800 p-2 font-black font-mono text-slate-950 tabular-nums gazette-num-cell">
                        {rec.position ? (
                          <span className={`px-1.5 print:px-1 py-0.5 print:py-0 rounded font-black ${
                            rec.position === 1 ? 'bg-amber-300 text-amber-950' :
                            rec.position === 2 ? 'bg-slate-300 text-slate-900' :
                            rec.position === 3 ? 'bg-orange-300 text-orange-950' : ''
                          }`}>
                            {rec.position}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="border border-slate-800 p-2 font-mono tabular-nums gazette-num-cell">
                        #{student?.rollNo || '—'}
                      </td>
                      <td className="border border-slate-800 p-2 font-mono font-bold tabular-nums gazette-num-cell">
                        GR-{student?.grNo || '—'}
                      </td>
                      <td className="border border-slate-800 p-2 text-left gazette-pupil-cell">
                        <p className="font-bold text-slate-950 gazette-pupil-name">{student?.name || 'Student'}</p>
                        <p className="text-[10px] text-slate-600 gazette-pupil-sub">{student?.fatherName || '—'}</p>
                        {selectedClass === 'ALL' && (
                          <p className="text-[9.5px] font-semibold text-blue-700 gazette-pupil-sub">{rec.studentClass}</p>
                        )}
                      </td>
                      {classSubjects.map(sub => {
                        const score = rec.subjectScores.find(sc => sc.subjectId === sub.id);
                        const isFail = score ? score.obtainedMarks < sub.passingMarks : false;
                        return (
                          <td
                            key={sub.id}
                            className={`border border-slate-800 p-1 font-mono font-bold tabular-nums gazette-num-cell ${
                              isFail ? 'text-rose-700 bg-rose-50' : score ? '' : 'text-slate-400'
                            }`}
                          >
                            {score ? score.obtainedMarks : '—'}
                          </td>
                        );
                      })}
                      <td className="border border-slate-800 p-1.5 font-black font-mono text-slate-950 bg-slate-50 tabular-nums gazette-num-cell">
                        {hasScoredSubjects ? (
                          <>
                            {rec.totalObtainedMarks}
                            <span className="print:hidden"> / </span>
                            <span className="hidden print:inline">/</span>
                            {rec.totalMaxMarks}
                          </>
                        ) : '—'}
                      </td>
                      <td className="border border-slate-800 p-1.5 font-bold font-mono bg-slate-50 tabular-nums gazette-num-cell">
                        {hasScoredSubjects ? `${rec.percentage}%` : '—'}
                      </td>
                      <td className="border border-slate-800 p-1.5 font-black bg-slate-50 gazette-num-cell">
                        {hasScoredSubjects ? (
                          <span className={`font-black ${
                            rec.grade === 'A-1' ? 'text-emerald-800' :
                            rec.grade === 'A' ? 'text-emerald-700' :
                            rec.grade === 'B' ? 'text-blue-700' :
                            rec.grade === 'F' ? 'text-rose-700' : 'text-slate-800'
                          }`}>
                            {rec.grade}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="border border-slate-800 p-1.5 font-bold gazette-num-cell">
                        {hasScoredSubjects ? (
                          <span className={rec.isPassed ? 'text-emerald-800' : 'text-rose-700'}>
                            {rec.isPassed ? 'PASSED' : 'FAILED'}
                          </span>
                        ) : (
                          <span className="text-slate-500 font-medium">Cleared</span>
                        )}
                      </td>
                      <td className="border border-slate-800 p-1.5 no-print">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onGenerateReportCard(rec.studentId)}
                            className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[10px] transition-colors cursor-pointer"
                            title="Generate Single Student Mark Sheet"
                          >
                            Report Card
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteSingle(rec, student?.name)}
                            className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer"
                            title="Delete this student's marks record"
                            aria-label={`Delete marks for ${student?.name || 'student'}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        </div>

        {/* Official Gazette Signatures */}
        <div className="gazette-signatures mt-8 pt-6 border-t-2 border-slate-900 grid grid-cols-3 text-center text-xs print:text-[9.5px] font-bold text-slate-900">
          <div>
            <p className="sig-line border-b border-dotted border-slate-600 pb-8 mx-6"></p>
            <p className="mt-2 print:mt-1">Examination Incharge</p>
            <p className="text-[10px] print:text-[8px] text-slate-600 font-normal">Tabulation Controller</p>
          </div>
          <div>
            <p className="sig-line border-b border-dotted border-slate-600 pb-8 mx-6"></p>
            <p className="mt-2 print:mt-1">Class Teacher Signature</p>
            <p className="text-[10px] print:text-[8px] text-slate-600 font-normal">{selectedClassLabel} Incharge</p>
          </div>
          <div>
            <p className="sig-line border-b border-dotted border-slate-600 pb-8 mx-6"></p>
            <p className="mt-2 print:mt-1">{settings.headmasterName}</p>
            <p className="text-[10px] print:text-[8px] text-slate-600 font-normal">{settings.headmasterDesignation}</p>
          </div>
        </div>
      </div>

      {/* Dedicated Pre-Paginated Edge-to-Edge A4 Landscape Print Sheets */}
      <div className="print-gazette-pages">
        {printPages.map((pageRecords, pageIndex) => {
          const serialOffset = pageIndex * effectiveRowsPerPage;
          const totalPages = printPages.length;
          return (
            <div
              key={`gazette-page-${pageIndex}`}
              className="printable-area landscape-print gazette-page-sheet"
            >
              <div className="w-full">
                {/* Compact Official School Header */}
                <div className="gazette-print-header">
                  <SchoolLogo size={printLayout.logoSize} className="shrink-0" />
                  <div className="flex-1 text-center leading-tight">
                    <p
                      className="font-bold uppercase tracking-wider text-slate-700 m-0"
                      style={{ fontSize: `${effectiveRowsPerPage <= 15 ? 8 : effectiveRowsPerPage <= 25 ? 7 : 6.2}pt` }}
                    >
                      Government of Sindh • School Education & Literacy Department
                    </p>
                    <h2
                      className="font-black text-slate-950 uppercase m-0 leading-tight"
                      style={{ fontSize: `${effectiveRowsPerPage <= 15 ? 12.5 : effectiveRowsPerPage <= 25 ? 11 : 9.5}pt` }}
                    >
                      {settings.schoolName}
                    </h2>
                    <p
                      className="font-semibold text-slate-800 m-0"
                      style={{ fontSize: `${effectiveRowsPerPage <= 15 ? 8.5 : effectiveRowsPerPage <= 25 ? 7.5 : 6.5}pt` }}
                    >
                      {settings.sindhiUrduName}
                    </p>
                    <div
                      className="flex flex-wrap justify-center gap-x-4 text-slate-900 font-mono font-bold mt-0.5"
                      style={{ fontSize: `${effectiveRowsPerPage <= 15 ? 7.5 : effectiveRowsPerPage <= 25 ? 6.8 : 6}pt` }}
                    >
                      <span>SEMIS: {settings.semisCode}</span>
                      <span>EXAM: {selectedTerm.toUpperCase()}</span>
                      <span>CLASS: {selectedClass === 'ALL' ? 'ALL CLASSES' : selectedClass.toUpperCase()}</span>
                      <span>SESSION: {settings.currentAcademicYear}</span>
                      <span className="px-1.5 bg-slate-900 text-white rounded-xs uppercase">
                        Master Tabulation Gazette
                      </span>
                    </div>
                  </div>
                  <div
                    className="shrink-0 text-right font-mono font-bold text-slate-800 leading-tight"
                    style={{ fontSize: `${effectiveRowsPerPage <= 15 ? 7.5 : 6.5}pt` }}
                  >
                    <div>Page {pageIndex + 1} / {totalPages}</div>
                    <div className="font-normal text-slate-600">{printableRecords.length} Pupils</div>
                  </div>
                </div>

                {/* Exact-Width Edge-to-Edge Gazette Table */}
                <table className="gazette-print-table">
                  <thead>
                    <tr className="text-center text-slate-900">
                      <th className="gz-col-serial">S#</th>
                      <th className="gz-col-pos">Pos</th>
                      <th className="gz-col-roll">Roll</th>
                      <th className="gz-col-gr">GR No</th>
                      <th className="gz-col-pupil text-left">Pupil &amp; Father Name</th>
                      {classSubjects.map(sub => (
                        <th key={sub.id} className="gz-col-subject">
                          <div>{sub.name.split(' ')[0]}</div>
                          <span className="font-normal" style={{ fontSize: `${Math.max(4.2, printLayout.headerFontPt - 0.8)}pt` }}>
                            ({sub.totalMarks})
                          </span>
                        </th>
                      ))}
                      <th className="gz-col-total bg-slate-200">Total</th>
                      <th className="gz-col-pct bg-slate-200">%</th>
                      <th className="gz-col-grade bg-slate-200">Grade</th>
                      <th className="gz-col-result">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRecords.length === 0 ? (
                      <tr>
                        <td
                          colSpan={classSubjects.length + 9}
                          className="text-center text-slate-500 font-semibold"
                        >
                          No result records found for {selectedClassLabel} in {selectedTerm}.
                        </td>
                      </tr>
                    ) : (
                      pageRecords.map((rec, rowIdx) => {
                        const student = studentById.get(rec.studentId);
                        const serialNo = serialOffset + rowIdx + 1;
                        const hasScoredSubjects = rec.subjectScores.length > 0 && rec.totalMaxMarks > 0;
                        return (
                          <tr key={rec.id} className="text-center text-slate-900">
                            <td className="font-mono font-bold text-slate-800 tabular-nums gazette-num-cell">
                              {serialNo}
                            </td>
                            <td className="font-black font-mono text-slate-950 tabular-nums gazette-num-cell">
                              {rec.position ? (
                                <span
                                  className={`rounded font-black ${
                                    rec.position === 1
                                      ? 'bg-amber-300 text-amber-950 px-1'
                                      : rec.position === 2
                                      ? 'bg-slate-300 text-slate-900 px-1'
                                      : rec.position === 3
                                      ? 'bg-orange-300 text-orange-950 px-1'
                                      : ''
                                  }`}
                                >
                                  {rec.position}
                                </span>
                              ) : '—'}
                            </td>
                            <td className="font-mono tabular-nums gazette-num-cell">
                              #{student?.rollNo || '—'}
                            </td>
                            <td className="font-mono font-bold tabular-nums gazette-num-cell">
                              GR-{student?.grNo || '—'}
                            </td>
                            <td className="text-left">
                              {printLayout.singleLinePupil ? (
                                <div className="leading-none">
                                  <span className="gazette-pupil-name text-slate-950">
                                    {student?.name || 'Student'}
                                  </span>
                                  <span className="gazette-pupil-sub text-slate-600">
                                    {' '}— {student?.fatherName || '—'}
                                  </span>
                                  {selectedClass === 'ALL' && (
                                    <span className="gazette-pupil-sub font-semibold text-blue-700">
                                      {' '}({rec.studentClass})
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <>
                                  <p className="gazette-pupil-name text-slate-950 m-0">
                                    {student?.name || 'Student'}
                                  </p>
                                  <p className="gazette-pupil-sub text-slate-600 m-0">
                                    {student?.fatherName || '—'}
                                  </p>
                                  {selectedClass === 'ALL' && (
                                    <p className="gazette-pupil-sub font-semibold text-blue-700 m-0">
                                      {rec.studentClass}
                                    </p>
                                  )}
                                </>
                              )}
                            </td>
                            {classSubjects.map(sub => {
                              const score = rec.subjectScores.find(sc => sc.subjectId === sub.id);
                              const isFail = score ? score.obtainedMarks < sub.passingMarks : false;
                              return (
                                <td
                                  key={sub.id}
                                  className={`font-mono font-bold tabular-nums gazette-num-cell ${
                                    isFail ? 'text-rose-700 bg-rose-50' : score ? '' : 'text-slate-400'
                                  }`}
                                >
                                  {score ? score.obtainedMarks : '—'}
                                </td>
                              );
                            })}
                            <td className="font-black font-mono text-slate-950 bg-slate-50 tabular-nums gazette-num-cell">
                              {hasScoredSubjects ? `${rec.totalObtainedMarks}/${rec.totalMaxMarks}` : '—'}
                            </td>
                            <td className="font-bold font-mono bg-slate-50 tabular-nums gazette-num-cell">
                              {hasScoredSubjects ? `${rec.percentage}%` : '—'}
                            </td>
                            <td className="font-black bg-slate-50 gazette-num-cell">
                              {hasScoredSubjects ? (
                                <span
                                  className={`font-black ${
                                    rec.grade === 'A-1'
                                      ? 'text-emerald-800'
                                      : rec.grade === 'A'
                                      ? 'text-emerald-700'
                                      : rec.grade === 'B'
                                      ? 'text-blue-700'
                                      : rec.grade === 'F'
                                      ? 'text-rose-700'
                                      : 'text-slate-800'
                                  }`}
                                >
                                  {rec.grade}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="font-bold gazette-num-cell">
                              {hasScoredSubjects ? (
                                <span className={rec.isPassed ? 'text-emerald-800' : 'text-rose-700'}>
                                  {rec.isPassed ? 'PASSED' : 'FAILED'}
                                </span>
                              ) : (
                                <span className="text-slate-500 font-medium">Cleared</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Official Signature Footer Anchored to Bottom of Every Sheet */}
              <div
                className="gazette-print-footer grid grid-cols-3 text-center font-bold text-slate-900 w-full"
                style={{ fontSize: `${effectiveRowsPerPage <= 15 ? 8.5 : effectiveRowsPerPage <= 25 ? 7.5 : 6.8}pt` }}
              >
                <div>
                  <p className="sig-line border-b border-dotted border-slate-700 mx-8 m-0"></p>
                  <p className="mt-0.5 mb-0">Examination Incharge</p>
                  <p
                    className="text-slate-600 font-normal m-0"
                    style={{ fontSize: `${effectiveRowsPerPage <= 15 ? 7 : 6}pt` }}
                  >
                    Tabulation Controller
                  </p>
                </div>
                <div>
                  <p className="sig-line border-b border-dotted border-slate-700 mx-8 m-0"></p>
                  <p className="mt-0.5 mb-0">Class Teacher Signature</p>
                  <p
                    className="text-slate-600 font-normal m-0"
                    style={{ fontSize: `${effectiveRowsPerPage <= 15 ? 7 : 6}pt` }}
                  >
                    {selectedClassLabel} Incharge
                  </p>
                </div>
                <div>
                  <p className="sig-line border-b border-dotted border-slate-700 mx-8 m-0"></p>
                  <p className="mt-0.5 mb-0">{settings.headmasterName}</p>
                  <p
                    className="text-slate-600 font-normal m-0"
                    style={{ fontSize: `${effectiveRowsPerPage <= 15 ? 7 : 6}pt` }}
                  >
                    {settings.headmasterDesignation}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Confirmation Modal for Clear Dummy 75 / Delete */}
      {confirmAction && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {confirmAction.mode === 'clear_dummy'
                  ? 'Clear Dummy 75 Marks'
                  : confirmAction.mode === 'delete_single'
                  ? 'Delete Marks Record'
                  : 'Delete Selected Marks Records'}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Cancel confirmation"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 text-xs text-slate-700 space-y-2 leading-relaxed">
              {confirmAction.mode === 'clear_dummy' ? (
                <>
                  <p>
                    This will clear <strong className="text-slate-900">{confirmAction.dummyScoreCount}</strong> dummy 75% subject score(s) across{' '}
                    <strong className="text-slate-900">{confirmAction.targetRecordIds.length}</strong> student(s) in{' '}
                    <strong>{selectedClassLabel}</strong> ({selectedTerm}).
                  </p>
                  <p className="text-slate-500">
                    Any real marks entered for other subjects (such as Subjective Marks Box scores) will be kept untouched, and totals will recalculate automatically.
                  </p>
                </>
              ) : confirmAction.mode === 'delete_single' ? (
                <p>
                  Are you sure you want to permanently delete the <strong>{selectedTerm}</strong> marks record for{' '}
                  <strong className="text-slate-900">{confirmAction.studentName}</strong> ({selectedClassLabel})? This removes it from local storage and Cloud Firestore.
                </p>
              ) : (
                <p>
                  Are you sure you want to permanently delete marks records for{' '}
                  <strong className="text-slate-900">{confirmAction.targetRecordIds.length}</strong> selected student(s) in{' '}
                  <strong>{selectedClassLabel}</strong> ({selectedTerm})? This removes them from local storage and Cloud Firestore.
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-white text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAction}
                className={`px-4 py-2 rounded-lg text-white text-xs font-bold shadow-xs cursor-pointer ${
                  confirmAction.mode === 'clear_dummy'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {confirmAction.mode === 'clear_dummy' ? 'Yes, Clear Dummy Marks' : 'Yes, Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
