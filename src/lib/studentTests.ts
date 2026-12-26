import { MarksRecord, StudentTestRecord, StudentTestType } from '../types';

export function computeLetterGrade(percentage: number): string {
  if (percentage >= 80) return 'A-1';
  if (percentage >= 70) return 'A';
  if (percentage >= 60) return 'B';
  if (percentage >= 50) return 'C';
  if (percentage >= 40) return 'D';
  if (percentage >= 33) return 'E';
  return 'F';
}

export function getStudentCombinedTestRecords(
  studentId: string,
  studentTestRecords: StudentTestRecord[],
  marksRecords: MarksRecord[]
): StudentTestRecord[] {
  const direct = (studentTestRecords || []).filter(r => r.studentId === studentId);
  const coveredSourceIds = new Set(
    direct.map(r => r.sourceId).filter((v): v is string => Boolean(v))
  );

  const syntheticFromMarks: StudentTestRecord[] = [];
  (marksRecords || [])
    .filter(m => m.studentId === studentId && m.totalMaxMarks > 0)
    .forEach(m => {
      if (coveredSourceIds.has(m.id)) return;
      const pct = Number(((m.totalObtainedMarks / m.totalMaxMarks) * 100).toFixed(2));
      const fallbackDate = m.testDate || `${(m.academicYear || '2026').split('-')[0]}-01-01`;
      syntheticFromMarks.push({
        id: `marks-${m.id}`,
        studentId: m.studentId,
        testType: m.testType || (m.examTerm === 'Monthly Test' ? 'Monthly Test' : 'Term Exam'),
        testTitle: `${m.examTerm} (${m.academicYear})`,
        subjectName:
          m.subjectScores?.length === 1
            ? m.subjectScores[0].subjectName
            : `All Subjects (${m.subjectScores?.length || 0})`,
        testDate: fallbackDate,
        academicYear: m.academicYear,
        studentClass: m.studentClass,
        totalMarks: m.totalMaxMarks,
        obtainedMarks: m.totalObtainedMarks,
        percentage: pct,
        grade: m.grade || computeLetterGrade(pct),
        isPassed: m.isPassed,
        source: 'exam_grid',
        sourceId: m.id,
        remarks: m.remarks,
        createdAt: fallbackDate
      });
    });

  return [...direct, ...syntheticFromMarks].sort((a, b) => {
    const dateCmp = (a.testDate || '').localeCompare(b.testDate || '');
    if (dateCmp !== 0) return dateCmp;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

export interface StudentTestSummaryStats {
  totalTests: number;
  averagePercentage: number | null;
  highestPercentage: number | null;
  lowestPercentage: number | null;
  passedCount: number;
  latestRecord: StudentTestRecord | null;
  trendDelta: number | null;
}

export function summarizeStudentTests(records: StudentTestRecord[]): StudentTestSummaryStats {
  if (!records || records.length === 0) {
    return {
      totalTests: 0,
      averagePercentage: null,
      highestPercentage: null,
      lowestPercentage: null,
      passedCount: 0,
      latestRecord: null,
      trendDelta: null
    };
  }

  const pcts = records.map(r => Number(r.percentage) || 0);
  const sum = pcts.reduce((a, b) => a + b, 0);
  const avg = Number((sum / pcts.length).toFixed(1));
  const max = Number(Math.max(...pcts).toFixed(1));
  const min = Number(Math.min(...pcts).toFixed(1));
  const passedCount = records.filter(r => r.isPassed).length;
  const latestRecord = records[records.length - 1];
  const prevRecord = records.length >= 2 ? records[records.length - 2] : null;
  const trendDelta = prevRecord
    ? Number((latestRecord.percentage - prevRecord.percentage).toFixed(1))
    : null;

  return {
    totalTests: records.length,
    averagePercentage: avg,
    highestPercentage: max,
    lowestPercentage: min,
    passedCount,
    latestRecord,
    trendDelta
  };
}

export const TEST_TYPE_COLORS: Record<StudentTestType, { badge: string; dot: string }> = {
  'MCQ Test': { badge: 'bg-indigo-100 text-indigo-800 border-indigo-200', dot: '#4f46e5' },
  'Written Test': { badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: '#059669' },
  'Class Test': { badge: 'bg-amber-100 text-amber-800 border-amber-200', dot: '#d97706' },
  'Monthly Test': { badge: 'bg-purple-100 text-purple-800 border-purple-200', dot: '#7c3aed' },
  'OMR Test': { badge: 'bg-cyan-100 text-cyan-800 border-cyan-200', dot: '#0891b2' },
  'Term Exam': { badge: 'bg-slate-100 text-slate-800 border-slate-300', dot: '#334155' }
};
