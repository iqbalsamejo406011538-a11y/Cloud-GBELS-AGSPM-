import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Search,
  Save,
  X,
  RotateCcw,
  UserCheck,
  BookOpen,
  Calendar
} from 'lucide-react';
import {
  ExamTerm,
  InstitutionalSettings,
  MarksRecord,
  Student,
  StudentClass,
  SubjectItem
} from '../types';
import { ALL_CLASSES, ALL_TERMS, calculateGrade } from '../lib/utils';
import {
  AnnualResultStudent,
  DEFAULT_ANNUAL_RESULT_STUDENTS
} from '../data/annualResultDefaultData';

interface QuickSeatMarksModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  subjects: SubjectItem[];
  marksRecords: MarksRecord[];
  onSaveMarks: (records: MarksRecord[]) => void;
  onSyncGridScore?: (studentId: string, subjectId: string, examTerm: ExamTerm, obtainedMarks: number) => void;
  settings: InstitutionalSettings;
  initialTerm?: ExamTerm;
}

interface SeatMatchCandidate {
  student: Student;
  seatNo?: string;
  matchSource: 'seat_no' | 'roll_no';
}

interface SessionUpdateEntry {
  id: string;
  seatInput: string;
  studentName: string;
  fatherName: string;
  studentClass: StudentClass;
  subjectName: string;
  examTerm: ExamTerm;
  obtainedMarks: number;
  totalMarks: number;
  updatedAt: string;
}

function normalizeNumToken(val: string | number | undefined | null): string {
  const raw = String(val ?? '').trim();
  if (!raw || raw === '-') return '';
  if (/^\d+$/.test(raw)) {
    return String(parseInt(raw, 10));
  }
  return raw.toLowerCase();
}

function mapGazetteClassToStudentClass(rawClass: string): StudentClass | null {
  const c = (rawClass || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (c === 'classi' || c === 'class1') return 'Class 1';
  if (c === 'classii' || c === 'class2') return 'Class 2';
  if (c === 'classiii' || c === 'class3') return 'Class 3';
  if (c === 'classiv' || c === 'class4') return 'Class 4';
  if (c === 'classv' || c === 'class5') return 'Class 5';
  if (c === 'classvi' || c === 'class6') return 'Class 6';
  if (c === 'classvii' || c === 'class7') return 'Class 7';
  if (c === 'classviii' || c === 'class8') return 'Class 8';
  return null;
}

export const QuickSeatMarksModal: React.FC<QuickSeatMarksModalProps> = ({
  isOpen,
  onClose,
  students,
  subjects,
  marksRecords,
  onSaveMarks,
  onSyncGridScore,
  settings,
  initialTerm
}) => {
  // Persisted selections across updates (never reset automatically on update)
  const [selectedTerm, setSelectedTerm] = useState<ExamTerm>(() => {
    if (initialTerm && ALL_TERMS.includes(initialTerm)) return initialTerm;
    return 'Mid Term';
  });
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => subjects[0]?.id || '');
  const [classFilter, setClassFilter] = useState<StudentClass | 'ALL'>('ALL');

  // Auto-cleared inputs per student
  const [seatInput, setSeatInput] = useState<string>('');
  const [marksInput, setMarksInput] = useState<string>('');
  const [manualCandidateId, setManualCandidateId] = useState<string | null>(null);

  // Feedback & session log
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [sessionHistory, setSessionHistory] = useState<SessionUpdateEntry[]>([]);

  const seatInputRef = useRef<HTMLInputElement>(null);
  const marksInputRef = useRef<HTMLInputElement>(null);

  // Keep a synchronous ref of marksRecords so rapid sequential updates never lose previous saves
  const latestMarksRef = useRef<MarksRecord[]>(marksRecords);
  useEffect(() => {
    latestMarksRef.current = marksRecords;
  }, [marksRecords]);

  // Ensure selectedSubjectId stays valid if subjects list loads asynchronously
  useEffect(() => {
    if (subjects.length > 0 && !subjects.some(s => s.id === selectedSubjectId)) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [subjects, selectedSubjectId]);

  // Focus Seat Number input whenever modal opens
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        seatInputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Reset manual candidate disambiguation whenever seatInput or classFilter changes
  useEffect(() => {
    setManualCandidateId(null);
  }, [seatInput, classFilter]);

  // Load AnnualResultStudent seat numbers for accurate seatNo -> Student resolution
  const annualResultEntries = useMemo<AnnualResultStudent[]>(() => {
    try {
      const raw = localStorage.getItem('annual_result_students_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback to defaults below
    }
    return DEFAULT_ANNUAL_RESULT_STUDENTS;
  }, [isOpen]);

  const selectedSubject = useMemo(
    () => subjects.find(s => s.id === selectedSubjectId) || subjects[0],
    [subjects, selectedSubjectId]
  );

  // Build seat/roll match candidates from both Annual Result seatNo and Student rollNo
  const candidates = useMemo<SeatMatchCandidate[]>(() => {
    const token = normalizeNumToken(seatInput);
    if (!token) return [];

    const pool =
      classFilter === 'ALL'
        ? students
        : students.filter(s => s.currentClass === classFilter);

    const activeFirst = [...pool].sort((a, b) => {
      const aActive = a.status === 'Active' ? 0 : 1;
      const bActive = b.status === 'Active' ? 0 : 1;
      return aActive - bActive;
    });

    const matchedMap = new Map<string, SeatMatchCandidate>();

    // 1. Check Annual Result Seat Numbers (e.g. Seat No 1..123 mapped to live Student)
    annualResultEntries.forEach(entry => {
      const entrySeatToken = normalizeNumToken(entry.seatNo);
      if (!entrySeatToken || entrySeatToken !== token) return;

      const entryClassMapped = mapGazetteClassToStudentClass(entry.studentClass);
      const entryGrNorm = (entry.grNo || '').trim().toLowerCase();
      const entryNameNorm = (entry.studentName || '').trim().toLowerCase();
      const entryFatherNorm = (entry.fatherName || '').trim().toLowerCase();

      const liveStudent = activeFirst.find(s => {
        if (s.id === entry.id) return true;
        if (entryGrNorm && (s.grNo || '').trim().toLowerCase() === entryGrNorm) {
          if (!entryClassMapped || s.currentClass === entryClassMapped) return true;
        }
        if (
          entryNameNorm &&
          (s.name || '').trim().toLowerCase() === entryNameNorm &&
          (!entryFatherNorm || (s.fatherName || '').trim().toLowerCase() === entryFatherNorm)
        ) {
          return true;
        }
        return false;
      });

      if (liveStudent && !matchedMap.has(liveStudent.id)) {
        matchedMap.set(liveStudent.id, {
          student: liveStudent,
          seatNo: entry.seatNo,
          matchSource: 'seat_no'
        });
      }
    });

    // 2. Check Student Roll Numbers (Exam Slip Roll / Seat No)
    activeFirst.forEach(st => {
      const rollToken = normalizeNumToken(st.rollNo);
      if (rollToken && rollToken === token && !matchedMap.has(st.id)) {
        matchedMap.set(st.id, {
          student: st,
          seatNo: String(st.rollNo),
          matchSource: 'roll_no'
        });
      }
    });

    return Array.from(matchedMap.values());
  }, [seatInput, classFilter, students, annualResultEntries]);

  // Auto-select single candidate (or prefer unique seat_no match if unambiguous)
  const activeCandidate = useMemo<SeatMatchCandidate | null>(() => {
    if (candidates.length === 0) return null;
    if (manualCandidateId) {
      const picked = candidates.find(c => c.student.id === manualCandidateId);
      if (picked) return picked;
    }
    if (candidates.length === 1) return candidates[0];
    const seatNoMatches = candidates.filter(c => c.matchSource === 'seat_no');
    if (seatNoMatches.length === 1) return seatNoMatches[0];
    return null;
  }, [candidates, manualCandidateId]);

  // Existing saved marks for the matched student, selected term & selected subject
  const currentSavedSubjectScore = useMemo(() => {
    if (!activeCandidate || !selectedSubject) return null;
    const rec = latestMarksRef.current.find(
      m => m.studentId === activeCandidate.student.id && m.examTerm === selectedTerm
    );
    if (!rec) return null;
    const subjScore = rec.subjectScores.find(sc => sc.subjectId === selectedSubject.id);
    return subjScore ?? null;
  }, [activeCandidate, selectedSubject, selectedTerm, marksRecords, sessionHistory]);

  if (!isOpen) return null;

  const handleUpdateMarks = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!activeCandidate) {
      setFeedback({
        type: 'error',
        message:
          candidates.length > 1
            ? 'Multiple students match this number. Click the correct student below first.'
            : 'Enter a valid Seat Number to load Student Name and Father Name.'
      });
      seatInputRef.current?.focus();
      return;
    }

    if (!selectedSubject) {
      setFeedback({
        type: 'error',
        message: 'Please select a Subject before updating marks.'
      });
      return;
    }

    const trimmedMarks = marksInput.trim();
    if (trimmedMarks === '') {
      setFeedback({
        type: 'error',
        message: 'Please enter obtained marks before clicking Update.'
      });
      marksInputRef.current?.focus();
      return;
    }

    const numericMarks = Number(trimmedMarks);
    if (!Number.isFinite(numericMarks) || numericMarks < 0) {
      setFeedback({
        type: 'error',
        message: 'Marks must be 0 or greater.'
      });
      marksInputRef.current?.focus();
      return;
    }

    if (numericMarks > selectedSubject.totalMarks) {
      setFeedback({
        type: 'error',
        message: `Obtained marks (${numericMarks}) cannot exceed ${selectedSubject.totalMarks} for ${selectedSubject.name}.`
      });
      marksInputRef.current?.focus();
      return;
    }

    const student = activeCandidate.student;
    const allCurrentMarks = [...latestMarksRef.current];
    const targetAcademicYear = settings.currentAcademicYear || '2025-2026';

    // Match existing record for this student + examTerm (prefer current academicYear)
    const existingIndex = allCurrentMarks.findIndex(
      m =>
        m.studentId === student.id &&
        m.examTerm === selectedTerm &&
        (!m.academicYear || m.academicYear === targetAcademicYear)
    );
    const fallbackIndex =
      existingIndex >= 0
        ? existingIndex
        : allCurrentMarks.findIndex(
            m => m.studentId === student.id && m.examTerm === selectedTerm
          );

    const existingRec = fallbackIndex >= 0 ? allCurrentMarks[fallbackIndex] : null;
    const prevSubjectScores = existingRec ? [...existingRec.subjectScores] : [];

    const subjectPct =
      selectedSubject.totalMarks > 0
        ? (numericMarks / selectedSubject.totalMarks) * 100
        : 0;

    const updatedSubjEntry = {
      subjectId: selectedSubject.id,
      subjectName: selectedSubject.name,
      totalMarks: selectedSubject.totalMarks,
      obtainedMarks: numericMarks,
      grade: calculateGrade(subjectPct).grade
    };

    const existingSubjIdx = prevSubjectScores.findIndex(
      sc => sc.subjectId === selectedSubject.id
    );
    if (existingSubjIdx >= 0) {
      prevSubjectScores[existingSubjIdx] = updatedSubjEntry;
    } else {
      prevSubjectScores.push(updatedSubjEntry);
    }

    const totalMaxMarks = prevSubjectScores.reduce(
      (sum, sc) => sum + (Number(sc.totalMarks) || 0),
      0
    );
    const totalObtainedMarks = prevSubjectScores.reduce(
      (sum, sc) => sum + (Number(sc.obtainedMarks) || 0),
      0
    );
    const percentage =
      totalMaxMarks > 0
        ? Number(((totalObtainedMarks / totalMaxMarks) * 100).toFixed(2))
        : 0;
    const { grade, remarks } = calculateGrade(percentage);

    const isPassedAllSubjects = prevSubjectScores.every(sc => {
      const subMeta = subjects.find(s => s.id === sc.subjectId);
      const passMark = subMeta?.passingMarks ?? Math.ceil((sc.totalMarks || 100) * 0.33);
      return sc.obtainedMarks >= passMark;
    });

    const updatedRecord: MarksRecord = {
      id: existingRec?.id || `mrk-${selectedTerm}-${student.id}`,
      studentId: student.id,
      examTerm: selectedTerm,
      academicYear: existingRec?.academicYear || targetAcademicYear,
      studentClass: student.currentClass,
      testDate: existingRec?.testDate || new Date().toISOString().split('T')[0],
      testType: selectedTerm === 'Monthly Test' ? 'Monthly Test' : 'Term Exam',
      subjectScores: prevSubjectScores,
      totalMaxMarks,
      totalObtainedMarks,
      percentage,
      grade,
      isPassed: isPassedAllSubjects && percentage >= 33,
      remarks
    };

    if (fallbackIndex >= 0) {
      allCurrentMarks[fallbackIndex] = updatedRecord;
    } else {
      allCurrentMarks.push(updatedRecord);
    }

    // Recompute class positions for this studentClass + examTerm
    const classTermIndices = allCurrentMarks
      .map((rec, idx) => ({ rec, idx }))
      .filter(
        item =>
          item.rec.examTerm === selectedTerm &&
          item.rec.studentClass === student.currentClass
      )
      .sort((a, b) => b.rec.totalObtainedMarks - a.rec.totalObtainedMarks);

    classTermIndices.forEach((item, rankIdx) => {
      allCurrentMarks[item.idx] = {
        ...allCurrentMarks[item.idx],
        position: allCurrentMarks[item.idx].isPassed ? rankIdx + 1 : undefined
      };
    });

    // Sync ref immediately and save permanently (localStorage + IndexedDB + Cloud Firestore)
    latestMarksRef.current = allCurrentMarks;
    onSaveMarks(allCurrentMarks);

    if (onSyncGridScore) {
      onSyncGridScore(student.id, selectedSubject.id, selectedTerm, numericMarks);
    }

    // Append to session log
    const entry: SessionUpdateEntry = {
      id: `${Date.now()}-${student.id}`,
      seatInput: activeCandidate.seatNo || seatInput.trim(),
      studentName: student.name,
      fatherName: student.fatherName,
      studentClass: student.currentClass,
      subjectName: selectedSubject.name,
      examTerm: selectedTerm,
      obtainedMarks: numericMarks,
      totalMarks: selectedSubject.totalMarks,
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };
    setSessionHistory(prev => [entry, ...prev].slice(0, 25));

    setFeedback({
      type: 'success',
      message: `Saved ${numericMarks}/${selectedSubject.totalMarks} in ${selectedSubject.name} (${selectedTerm}) for ${student.name} S/O ${student.fatherName}. Ready for next Seat Number.`
    });

    // Auto-refresh ONLY Seat Number & Marks for the next student; keep Exam Term, Subject & Class Filter intact
    setSeatInput('');
    setMarksInput('');
    setManualCandidateId(null);

    setTimeout(() => {
      seatInputRef.current?.focus();
    }, 30);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-seat-marks-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="quick-seat-marks-title" className="text-sm sm:text-base font-bold truncate">
              Subjective Marks Update Box
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 truncate">
              Enter Seat No to view student details, enter marks, and update continuously without closing
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close marks update box"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleUpdateMarks} className="p-5 space-y-5">
          {/* Locked Exam Term, Subject, and Optional Class Filter */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="quick-marks-term"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
              >
                <Calendar size={13} className="text-blue-600 shrink-0" />
                <span>Exam Term (Locked)</span>
              </label>
              <select
                id="quick-marks-term"
                value={selectedTerm}
                onChange={e => setSelectedTerm(e.target.value as ExamTerm)}
                className="w-full min-h-[42px] bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                {ALL_TERMS.map(term => (
                  <option key={term} value={term}>
                    {term}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="quick-marks-subject"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
              >
                <BookOpen size={13} className="text-blue-600 shrink-0" />
                <span>Subject (Locked)</span>
              </label>
              <select
                id="quick-marks-subject"
                value={selectedSubjectId}
                onChange={e => setSelectedSubjectId(e.target.value)}
                className="w-full min-h-[42px] bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                {subjects.map(sub => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} (Max {sub.totalMarks})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="quick-marks-class"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
              >
                <span>Class Filter (Optional)</span>
              </label>
              <select
                id="quick-marks-class"
                value={classFilter}
                onChange={e => setClassFilter(e.target.value as StudentClass | 'ALL')}
                className="w-full min-h-[42px] bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="ALL">All Classes</option>
                {ALL_CLASSES.map(cls => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Seat Number Input */}
            <div>
              <label
                htmlFor="quick-seat-number-input"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                Seat Number / Roll No
              </label>
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  ref={seatInputRef}
                  id="quick-seat-number-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={seatInput}
                  onChange={e => {
                    setSeatInput(e.target.value);
                    if (feedback) setFeedback(null);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && activeCandidate && marksInput.trim() === '') {
                      e.preventDefault();
                      marksInputRef.current?.focus();
                    }
                  }}
                  placeholder="Type Seat No (e.g. 12)"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>
            </div>

            {/* Marks Input */}
            <div>
              <label
                htmlFor="quick-marks-obtained-input"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                Obtained Marks {selectedSubject ? `(Out of ${selectedSubject.totalMarks})` : ''}
              </label>
              <input
                ref={marksInputRef}
                id="quick-marks-obtained-input"
                type="number"
                min={0}
                max={selectedSubject?.totalMarks ?? 100}
                step="0.5"
                value={marksInput}
                onChange={e => {
                  setMarksInput(e.target.value);
                  if (feedback?.type === 'error') setFeedback(null);
                }}
                placeholder={selectedSubject ? `0 – ${selectedSubject.totalMarks}` : 'Enter marks'}
                className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          {/* Live Matched Student Preview */}
          {seatInput.trim() === '' ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              Type a student&apos;s Seat Number above to automatically load their Name, Father&apos;s Name, and existing {selectedTerm} score.
            </div>
          ) : candidates.length === 0 ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0 text-rose-600" />
              <span>
                No student found with Seat / Roll No <strong className="font-mono tabular-nums">{seatInput.trim()}</strong>
                {classFilter !== 'ALL' ? ` in ${classFilter}` : ''}.
              </span>
            </div>
          ) : !activeCandidate && candidates.length > 1 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-amber-900">
                Multiple students match number <span className="font-mono tabular-nums">{seatInput.trim()}</span>. Select the student:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                {candidates.map(cand => (
                  <button
                    key={cand.student.id}
                    type="button"
                    onClick={() => {
                      setManualCandidateId(cand.student.id);
                      marksInputRef.current?.focus();
                    }}
                    className="text-left p-2.5 rounded-lg bg-white border border-amber-300 hover:border-blue-500 hover:bg-blue-50/40 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold text-slate-900 truncate">{cand.student.name}</p>
                    <p className="text-[11px] text-slate-600 truncate">
                      S/O {cand.student.fatherName} · {cand.student.currentClass}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : activeCandidate ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mb-1">
                    <UserCheck size={14} />
                    <span>Student Verified</span>
                  </div>
                  <p className="text-base font-bold text-slate-950">
                    {activeCandidate.student.name}
                  </p>
                  <p className="text-xs font-medium text-slate-700 mt-0.5">
                    Father&apos;s Name: <strong className="text-slate-900">{activeCandidate.student.fatherName}</strong>
                  </p>
                </div>

                <div className="text-right text-xs text-slate-600 font-mono tabular-nums space-y-0.5">
                  <div>
                    {activeCandidate.student.currentClass} · Sec {activeCandidate.student.section}
                  </div>
                  <div>
                    Seat #{activeCandidate.seatNo || activeCandidate.student.rollNo} · GR-{activeCandidate.student.grNo}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  {selectedTerm} · {selectedSubject?.name}
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {currentSavedSubjectScore
                    ? `Current Saved Marks: ${currentSavedSubjectScore.obtainedMarks} / ${currentSavedSubjectScore.totalMarks}`
                    : 'Not entered yet for this subject'}
                </span>
              </div>

              {selectedSubject &&
                !selectedSubject.applicableClasses.includes(activeCandidate.student.currentClass) && (
                  <p className="text-[11px] text-amber-700">
                    Note: {selectedSubject.name} is listed for other classes, but marks will still save to {activeCandidate.student.currentClass}.
                  </p>
                )}
            </div>
          ) : null}

          {/* Feedback Message */}
          {feedback && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-medium flex items-start gap-2 border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setSeatInput('');
                setMarksInput('');
                setManualCandidateId(null);
                setFeedback(null);
                seatInputRef.current?.focus();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
            >
              <RotateCcw size={14} />
              <span>Clear Seat & Marks</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Save size={14} />
                <span>Update Marks</span>
              </button>
            </div>
          </div>
        </form>

        {/* Recent Updates in This Session */}
        {sessionHistory.length > 0 && (
          <div className="bg-slate-50 border-t border-slate-200 px-5 py-3.5">
            <div className="flex items-center justify-between mb-2 text-xs text-slate-700">
              <span className="font-semibold">
                Updated in This Session ({sessionHistory.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Permanently saved locally &amp; queued for cloud sync
              </span>
            </div>
            <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
              {sessionHistory.map(item => (
                <div
                  key={item.id}
                  className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-slate-800 tabular-nums mr-2">
                      #{item.seatInput}
                    </span>
                    <span className="font-semibold text-slate-900">{item.studentName}</span>
                    <span className="text-slate-500">
                      {' '}· S/O {item.fatherName} · {item.subjectName} · {item.examTerm}
                    </span>
                  </div>
                  <div className="shrink-0 font-mono font-bold tabular-nums text-emerald-700">
                    {item.obtainedMarks}/{item.totalMarks}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
