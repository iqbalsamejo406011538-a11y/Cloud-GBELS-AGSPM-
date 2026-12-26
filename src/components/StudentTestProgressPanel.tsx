import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  Plus,
  Trash2,
  Calendar,
  Award,
  ArrowUp,
  ArrowDown,
  BookOpen,
  X,
  CheckCircle2,
  SlidersHorizontal
} from 'lucide-react';
import {
  InstitutionalSettings,
  MarksRecord,
  Student,
  StudentTestRecord,
  StudentTestType,
  SubjectItem
} from '../types';
import {
  computeLetterGrade,
  getStudentCombinedTestRecords,
  summarizeStudentTests,
  TEST_TYPE_COLORS
} from '../lib/studentTests';

interface StudentTestProgressPanelProps {
  student: Student;
  studentTestRecords: StudentTestRecord[];
  marksRecords: MarksRecord[];
  subjects?: SubjectItem[];
  settings: InstitutionalSettings;
  onAddTestRecord?: (record: StudentTestRecord) => void;
  onDeleteTestRecord?: (recordId: string) => void;
}

const TEST_TYPES: StudentTestType[] = [
  'MCQ Test',
  'Written Test',
  'Class Test',
  'Monthly Test',
  'OMR Test',
  'Term Exam'
];

export const StudentTestProgressPanel: React.FC<StudentTestProgressPanelProps> = ({
  student,
  studentTestRecords,
  marksRecords,
  subjects = [],
  settings,
  onAddTestRecord,
  onDeleteTestRecord
}) => {
  const [typeFilter, setTypeFilter] = useState<StudentTestType | 'ALL'>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [graphPosition, setGraphPosition] = useState<'top' | 'bottom'>('top');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);

  // Quick Add Test Record form state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newTestType, setNewTestType] = useState<StudentTestType>('Class Test');
  const [newTestTitle, setNewTestTitle] = useState('');
  const [newSubjectName, setNewSubjectName] = useState(
    subjects[0]?.name || 'General Science'
  );
  const [newTestDate, setNewTestDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [newObtainedMarks, setNewObtainedMarks] = useState('18');
  const [newTotalMarks, setNewTotalMarks] = useState('20');
  const [newRemarks, setNewRemarks] = useState('');
  const [formNotice, setFormNotice] = useState<string | null>(null);

  // Combined permanent records (direct StudentTestRecord + Term MarksRecord fallback)
  const combinedRecords = useMemo(
    () => getStudentCombinedTestRecords(student.id, studentTestRecords, marksRecords),
    [student.id, studentTestRecords, marksRecords]
  );

  const distinctSubjects = useMemo(() => {
    const set = new Set<string>();
    combinedRecords.forEach(r => {
      if (r.subjectName) set.add(r.subjectName);
    });
    return Array.from(set);
  }, [combinedRecords]);

  // Filtered chronological records (oldest -> newest for chart X-axis)
  const filteredRecords = useMemo(() => {
    return combinedRecords.filter(rec => {
      if (typeFilter !== 'ALL' && rec.testType !== typeFilter) return false;
      if (subjectFilter !== 'ALL' && rec.subjectName !== subjectFilter) return false;
      return true;
    });
  }, [combinedRecords, typeFilter, subjectFilter]);

  const stats = useMemo(() => summarizeStudentTests(filteredRecords), [filteredRecords]);

  // Point inspected on graph (defaults to latest)
  const inspectedRecord = useMemo(() => {
    if (filteredRecords.length === 0) return null;
    return (
      filteredRecords.find(r => r.id === selectedPointId) ||
      filteredRecords[filteredRecords.length - 1]
    );
  }, [filteredRecords, selectedPointId]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddTestRecord) return;
    const total = Math.max(1, Number(newTotalMarks) || 20);
    const obtained = Math.min(total, Math.max(0, Number(newObtainedMarks) || 0));
    const pct = Number(((obtained / total) * 100).toFixed(2));
    const matchedSub = subjects.find(s => s.name === newSubjectName);

    const record: StudentTestRecord = {
      id: `strec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studentId: student.id,
      testType: newTestType,
      testTitle: newTestTitle.trim() || `${newTestType} (${newSubjectName})`,
      subjectId: matchedSub?.id,
      subjectName: newSubjectName.trim() || 'General',
      testDate: newTestDate || new Date().toISOString().split('T')[0],
      academicYear: settings.currentAcademicYear,
      studentClass: student.currentClass,
      totalMarks: total,
      obtainedMarks: obtained,
      percentage: pct,
      grade: computeLetterGrade(pct),
      isPassed: pct >= 33,
      source: 'manual',
      remarks: newRemarks.trim() || undefined,
      createdAt: new Date().toISOString()
    };

    onAddTestRecord(record);
    setNewTestTitle('');
    setNewRemarks('');
    setIsAddOpen(false);
    setSelectedPointId(record.id);
    setFormNotice(`Saved ${record.testType}: ${obtained}/${total} (${pct}%) on ${record.testDate}`);
    window.setTimeout(() => setFormNotice(null), 3500);
  };

  // --- SVG Chart Section ---
  const renderTrendGraph = () => {
    const svgW = 720;
    const svgH = 225;
    const padL = 44;
    const padR = 24;
    const padT = 22;
    const padB = 42;
    const chartW = svgW - padL - padR;
    const chartH = svgH - padT - padB;

    const getX = (idx: number, count: number) => {
      if (count <= 1) return padL + chartW / 2;
      return padL + (idx / (count - 1)) * chartW;
    };

    const getY = (pct: number) => {
      const clamped = Math.max(0, Math.min(100, pct));
      return padT + chartH - (clamped / 100) * chartH;
    };

    const points = filteredRecords.map((rec, idx) => ({
      rec,
      x: getX(idx, filteredRecords.length),
      y: getY(rec.percentage)
    }));

    const linePath =
      points.length > 0
        ? points
            .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
            .join(' ')
        : '';

    const areaPath =
      points.length > 1
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + chartH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + chartH).toFixed(1)} Z`
        : '';

    const passY = getY(33);

    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-blue-600" />
            <h4 className="font-bold text-xs text-slate-900">
              Performance Trend Graph ({filteredRecords.length} Test{filteredRecords.length === 1 ? '' : 's'})
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-600">
            {TEST_TYPES.map(t => (
              <span key={t} className="inline-flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: TEST_TYPE_COLORS[t].dot }}
                />
                {t.replace(' Test', '')}
              </span>
            ))}
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="h-44 rounded-xl bg-slate-50 border border-dashed border-slate-200 flex flex-col items-center justify-center text-center p-4">
            <Award size={28} className="text-slate-300 mb-1.5" />
            <p className="text-xs font-bold text-slate-600">
              No Test Records Found Yet
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 max-w-md">
              Add a Class Test, Written Test, MCQ Test, or Term Exam mark entry to build this student&apos;s permanent academic progress graph.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-8 overflow-x-auto">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full min-w-[440px] h-auto select-none"
                role="img"
                aria-label={`Test score trend chart for ${student.name}`}
              >
                <defs>
                  <linearGradient id="studentScoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Horizontal Y-Axis Gridlines */}
                {[0, 25, 50, 75, 100].map(val => {
                  const y = getY(val);
                  return (
                    <g key={val}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="10"
                        fill="#64748b"
                        fontFamily="monospace"
                      >
                        {val}%
                      </text>
                    </g>
                  );
                })}

                {/* 33% Pass Threshold Dashed Line */}
                <line
                  x1={padL}
                  y1={passY}
                  x2={svgW - padR}
                  y2={passY}
                  stroke="#ef4444"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <text
                  x={svgW - padR}
                  y={passY - 4}
                  textAnchor="end"
                  fontSize="9"
                  fontWeight="bold"
                  fill="#dc2626"
                >
                  Pass 33%
                </text>

                {/* Area Fill */}
                {areaPath && <path d={areaPath} fill="url(#studentScoreGrad)" />}

                {/* Trend Line */}
                {points.length > 1 && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Data Points & X-Axis Labels */}
                {points.map(({ rec, x, y }, idx) => {
                  const isActive = inspectedRecord?.id === rec.id;
                  const dotColor = TEST_TYPE_COLORS[rec.testType]?.dot || '#2563eb';
                  const shortDate = rec.testDate ? rec.testDate.slice(5) : `#${idx + 1}`;
                  const showLabel =
                    points.length <= 10 ||
                    idx === 0 ||
                    idx === points.length - 1 ||
                    idx % Math.ceil(points.length / 8) === 0;

                  return (
                    <g
                      key={rec.id}
                      onMouseEnter={() => setSelectedPointId(rec.id)}
                      onClick={() => setSelectedPointId(rec.id)}
                      className="cursor-pointer"
                    >
                      {isActive && (
                        <circle
                          cx={x}
                          cy={y}
                          r={11}
                          fill={dotColor}
                          fillOpacity="0.18"
                        />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r={isActive ? 6 : 4.5}
                        fill={dotColor}
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                      <text
                        x={x}
                        y={y - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="bold"
                        fill="#0f172a"
                        fontFamily="monospace"
                      >
                        {Math.round(rec.percentage)}%
                      </text>
                      {showLabel && (
                        <text
                          x={x}
                          y={svgH - 12}
                          textAnchor="middle"
                          fontSize="9.5"
                          fill="#475569"
                          fontFamily="monospace"
                        >
                          {shortDate}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Active Point Detail Inspector Card */}
            {inspectedRecord && (
              <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      TEST_TYPE_COLORS[inspectedRecord.testType]?.badge ||
                      'bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                  >
                    {inspectedRecord.testType}
                  </span>
                  <span className="font-mono text-[10.5px] font-bold text-slate-500 tabular-nums">
                    {inspectedRecord.testDate}
                  </span>
                </div>

                <div>
                  <p className="font-bold text-slate-900 text-xs leading-snug">
                    {inspectedRecord.testTitle}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Subject: <strong>{inspectedRecord.subjectName}</strong>
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Marks</span>
                    <span className="font-mono font-black text-slate-900 text-sm tabular-nums">
                      {inspectedRecord.obtainedMarks} / {inspectedRecord.totalMarks}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Percentage</span>
                    <span
                      className={`font-mono font-black text-sm tabular-nums ${
                        inspectedRecord.isPassed ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {inspectedRecord.percentage.toFixed(1)}% ({inspectedRecord.grade || computeLetterGrade(inspectedRecord.percentage)})
                    </span>
                  </div>
                </div>

                {inspectedRecord.remarks && (
                  <p className="text-[10.5px] text-slate-600 italic border-t border-slate-200 pt-1.5">
                    {inspectedRecord.remarks}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // --- Permanent Chronological Table Section ---
  const renderTestTable = () => {
    const newestFirst = [...filteredRecords].reverse();
    return (
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen size={15} className="text-indigo-600" />
            <h4 className="font-bold text-xs text-slate-900">
              Permanent Student Test Log ({newestFirst.length} Entries)
            </h4>
          </div>
          <span className="text-[10.5px] text-slate-500 font-medium">
            GR-{student.grNo} • {student.currentClass}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100/80 text-slate-700 uppercase text-[10px] font-bold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Test Type</th>
                <th className="py-2.5 px-3">Test Title</th>
                <th className="py-2.5 px-3">Subject</th>
                <th className="py-2.5 px-3 text-center">Marks</th>
                <th className="py-2.5 px-3 text-center">%</th>
                <th className="py-2.5 px-3 text-center">Grade</th>
                {onDeleteTestRecord && <th className="py-2.5 px-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {newestFirst.length === 0 ? (
                <tr>
                  <td
                    colSpan={onDeleteTestRecord ? 8 : 7}
                    className="py-8 text-center text-slate-400 text-xs font-medium"
                  >
                    No tests logged matching current filters.
                  </td>
                </tr>
              ) : (
                newestFirst.map(rec => {
                  const isSelected = inspectedRecord?.id === rec.id;
                  const canDelete = Boolean(onDeleteTestRecord && !rec.id.startsWith('marks-'));
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => setSelectedPointId(rec.id)}
                      className={`transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-700 whitespace-nowrap tabular-nums">
                        {rec.testDate}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            TEST_TYPE_COLORS[rec.testType]?.badge ||
                            'bg-slate-100 text-slate-800 border-slate-200'
                          }`}
                        >
                          {rec.testType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {rec.testTitle}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{rec.subjectName}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-900 tabular-nums">
                        {rec.obtainedMarks} / {rec.totalMarks}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-black tabular-nums">
                        <span className={rec.isPassed ? 'text-emerald-700' : 'text-rose-700'}>
                          {rec.percentage.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            rec.isPassed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {rec.grade || computeLetterGrade(rec.percentage)}
                        </span>
                      </td>
                      {onDeleteTestRecord && (
                        <td
                          className="py-2.5 px-3 text-right"
                          onClick={e => e.stopPropagation()}
                        >
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() => onDeleteTestRecord(rec.id)}
                              className="p-1 rounded-md text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer"
                              title="Remove test entry"
                            >
                              <Trash2 size={13} />
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400">Exam Grid</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Filter & Graph Placement Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
            <SlidersHorizontal size={13} className="text-blue-600" />
            <span>Filter:</span>
          </div>
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value as StudentTestType | 'ALL')}
            className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Test Types</option>
            {TEST_TYPES.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={subjectFilter}
            onChange={e => setSubjectFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Subjects</option>
            {distinctSubjects.map(sub => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Graph Top / Bottom Position Toggle */}
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setGraphPosition('top')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                graphPosition === 'top'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowUp size={11} />
              Graph Above
            </button>
            <button
              type="button"
              onClick={() => setGraphPosition('bottom')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                graphPosition === 'bottom'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowDown size={11} />
              Graph Below
            </button>
          </div>

          {onAddTestRecord && (
            <button
              type="button"
              onClick={() => setIsAddOpen(!isAddOpen)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              {isAddOpen ? <X size={13} /> : <Plus size={13} />}
              <span>{isAddOpen ? 'Close Form' : 'Log Test Marks'}</span>
            </button>
          )}
        </div>
      </div>

      {formNotice && (
        <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 size={14} className="text-emerald-600" />
          {formNotice}
        </div>
      )}

      {/* Quick Inline Add Test Form */}
      {isAddOpen && onAddTestRecord && (
        <form
          onSubmit={handleAddSubmit}
          className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3 text-xs"
        >
          <h4 className="font-bold text-emerald-950 flex items-center gap-1.5">
            <Calendar size={14} className="text-emerald-700" />
            Add Permanent Test Score for {student.name}
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Test Type</label>
              <select
                value={newTestType}
                onChange={e => setNewTestType(e.target.value as StudentTestType)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 font-bold text-slate-900"
              >
                {TEST_TYPES.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Subject</label>
              <select
                value={newSubjectName}
                onChange={e => setNewSubjectName(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 font-bold text-slate-900"
              >
                {subjects.map(s => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
                <option value="All Subjects">All Subjects</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Test Date</label>
              <input
                type="date"
                required
                value={newTestDate}
                onChange={e => setNewTestDate(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 font-mono font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Test Title</label>
              <input
                type="text"
                placeholder="e.g. Unit 3 Weekly Test"
                value={newTestTitle}
                onChange={e => setNewTestTitle(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Obtained</label>
              <input
                type="number"
                min="0"
                step="0.5"
                required
                value={newObtainedMarks}
                onChange={e => setNewObtainedMarks(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 font-mono font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Total Marks</label>
              <input
                type="number"
                min="1"
                step="0.5"
                required
                value={newTotalMarks}
                onChange={e => setNewTotalMarks(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 font-mono font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <input
              type="text"
              placeholder="Optional teacher remarks..."
              value={newRemarks}
              onChange={e => setNewRemarks(e.target.value)}
              className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-800"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs cursor-pointer shrink-0"
            >
              Save to Permanent Record
            </button>
          </div>
        </form>
      )}

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <span className="text-[10px] font-bold uppercase text-slate-500">Tests Taken</span>
          <p className="text-xl font-black text-slate-900 font-mono tabular-nums mt-0.5">
            {stats.totalTests}
          </p>
          <span className="text-[10px] text-slate-500 font-medium">
            {stats.passedCount} Passed
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <span className="text-[10px] font-bold uppercase text-blue-700">Average Score</span>
          <p className="text-xl font-black text-blue-950 font-mono tabular-nums mt-0.5">
            {stats.averagePercentage !== null ? `${stats.averagePercentage}%` : '—'}
          </p>
          <span className="text-[10px] text-slate-500 font-medium">Across filtered tests</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <span className="text-[10px] font-bold uppercase text-emerald-700">Best Score</span>
          <p className="text-xl font-black text-emerald-950 font-mono tabular-nums mt-0.5">
            {stats.highestPercentage !== null ? `${stats.highestPercentage}%` : '—'}
          </p>
          <span className="text-[10px] text-slate-500 font-medium">Personal Peak</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <span className="text-[10px] font-bold uppercase text-purple-700">Latest Score</span>
          <div className="flex items-baseline gap-2 mt-0.5">
            <p className="text-xl font-black text-purple-950 font-mono tabular-nums">
              {stats.latestRecord ? `${stats.latestRecord.percentage.toFixed(1)}%` : '—'}
            </p>
            {stats.trendDelta !== null && (
              <span
                className={`text-[10px] font-bold font-mono tabular-nums ${
                  stats.trendDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {stats.trendDelta >= 0 ? `+${stats.trendDelta}%` : `${stats.trendDelta}%`}
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-500 font-medium truncate block">
            {stats.latestRecord ? stats.latestRecord.testDate : 'No tests yet'}
          </span>
        </div>
      </div>

      {/* Conditional Placement: Graph Above OR Below Table */}
      {graphPosition === 'top' ? (
        <>
          {renderTrendGraph()}
          {renderTestTable()}
        </>
      ) : (
        <>
          {renderTestTable()}
          {renderTrendGraph()}
        </>
      )}
    </div>
  );
};
