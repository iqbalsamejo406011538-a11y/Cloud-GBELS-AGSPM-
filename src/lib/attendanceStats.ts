import {
  Student,
  Teacher,
  AttendanceRecord,
  TeacherAttendance,
  AttendanceStatus
} from '../types';
import {
  HolidaysMap,
  DateHolidayDetail,
  normalizeDateString,
  getStoredHolidays,
  getHolidayDetailsForDate
} from './holidays';

export const formatLocalYMD = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const getStudentAdmissionDate = (s: Student): string => {
  const raw = s.admissionDate || (s as any).dateOfAdmission || '';
  return normalizeDateString(raw);
};

export const isDateHoliday = (
  dateStr: string,
  holidaysMap: HolidaysMap
): { isHoliday: boolean; isSunday: boolean; label: string } => {
  const detail = getHolidayDetailsForDate(dateStr, holidaysMap);
  return {
    isHoliday: detail.isHoliday,
    isSunday: detail.isSunday,
    label: detail.title
  };
};

/**
 * Academic Year Cycle: 1st April (startYear-04-01) to Next Year 1st April ((startYear+1)-04-01).
 */
export const getAcademicYearForDate = (dateStr: string): number => {
  const norm = normalizeDateString(dateStr);
  const parts = norm.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) {
    const now = new Date();
    return now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
  }
  const [y, m] = parts;
  return m >= 4 ? y : y - 1;
};

export const getAcademicYearBounds = (sessionStartYear: number): { startStr: string; endStr: string; label: string } => {
  const nextYear = sessionStartYear + 1;
  return {
    startStr: `${sessionStartYear}-04-01`,
    endStr: `${nextYear}-04-01`,
    label: `01 Apr ${sessionStartYear} → 01 Apr ${nextYear}`
  };
};

/**
 * Weekly Range: Monday to Monday (weekStart = Monday, weekEnd = next Monday inclusive).
 */
export const getMondayToMondayRange = (refDateStr: string): { weekStartStr: string; weekEndStr: string } => {
  const norm = normalizeDateString(refDateStr);
  const parts = norm.split('-').map(Number);
  const now = new Date();
  const refObj =
    parts.length === 3 && !parts.some(isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = refObj.getDay(); // 0=Sun, 1=Mon..6=Sat
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const weekStartObj = new Date(refObj.getFullYear(), refObj.getMonth(), refObj.getDate() + diffToMon);
  const weekEndObj = new Date(weekStartObj.getFullYear(), weekStartObj.getMonth(), weekStartObj.getDate() + 7);
  return {
    weekStartStr: formatLocalYMD(weekStartObj),
    weekEndStr: formatLocalYMD(weekEndObj)
  };
};

export interface AttendanceLookupIndex {
  lookup: Map<string, AttendanceStatus>;
  datesWithRecords: Set<string>;
  monthsWithRecords: Set<string>;
  maxDateByMonth: Map<string, string>;
}

export const buildStudentAttendanceIndex = (attendance: AttendanceRecord[] = []): AttendanceLookupIndex => {
  const lookup = new Map<string, AttendanceStatus>();
  const datesWithRecords = new Set<string>();
  const monthsWithRecords = new Set<string>();
  const maxDateByMonth = new Map<string, string>();

  attendance.forEach(rec => {
    if (!rec.date || !rec.studentId) return;
    const normDate = normalizeDateString(rec.date);
    const id = rec.studentId.trim();
    if (!normDate || !id) return;

    lookup.set(`${normDate}_${id}`, rec.status);

    if (rec.status !== 'Holiday') {
      datesWithRecords.add(normDate);
      const monthKey = normDate.slice(0, 7);
      monthsWithRecords.add(monthKey);
      const prevMax = maxDateByMonth.get(monthKey);
      if (!prevMax || normDate > prevMax) {
        maxDateByMonth.set(monthKey, normDate);
      }
    }
  });

  return { lookup, datesWithRecords, monthsWithRecords, maxDateByMonth };
};

export const buildStaffAttendanceIndex = (teacherAttendance: TeacherAttendance[] = []): AttendanceLookupIndex => {
  const lookup = new Map<string, AttendanceStatus>();
  const datesWithRecords = new Set<string>();
  const monthsWithRecords = new Set<string>();
  const maxDateByMonth = new Map<string, string>();

  teacherAttendance.forEach(rec => {
    if (!rec.date || !rec.teacherId) return;
    const normDate = normalizeDateString(rec.date);
    const id = rec.teacherId.trim();
    if (!normDate || !id) return;

    lookup.set(`${normDate}_${id}`, rec.status);

    if (rec.status !== 'Holiday') {
      datesWithRecords.add(normDate);
      const monthKey = normDate.slice(0, 7);
      monthsWithRecords.add(monthKey);
      const prevMax = maxDateByMonth.get(monthKey);
      if (!prevMax || normDate > prevMax) {
        maxDateByMonth.set(monthKey, normDate);
      }
    }
  });

  return { lookup, datesWithRecords, monthsWithRecords, maxDateByMonth };
};

export const getMonthCutoffDate = (
  year: number,
  month: number,
  todayStr: string,
  maxRecordedDateInMonth?: string
): string => {
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthStartStr = `${year}-${String(month).padStart(2, '0')}-01`;
  const monthEndStr = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

  if (todayStr >= monthEndStr) {
    return monthEndStr;
  }
  if (todayStr < monthStartStr) {
    return maxRecordedDateInMonth || '';
  }
  if (maxRecordedDateInMonth && maxRecordedDateInMonth > todayStr) {
    return maxRecordedDateInMonth > monthEndStr ? monthEndStr : maxRecordedDateInMonth;
  }
  return todayStr;
};

export interface PersonMonthRegisterStats {
  eligible: boolean;
  present: number;
  late: number;
  absent: number;
  leave: number;
  unmarked: number;
  marked: number;
  workingDays: number;
  rate: number | null;
}

/**
 * Computes attendance register stats for a student within [rangeStartStr..rangeEndStr]
 * capped at cutoffDateStr. Strictly counts WORKING DAYS only (excludes Sundays,
 * School/Gazetted Holidays, and dates before student's admissionDate).
 */
export const computeStudentRangeRegisterStats = (
  student: Student,
  rangeStartStr: string,
  rangeEndStr: string,
  studentIndex: AttendanceLookupIndex,
  holidaysMap: HolidaysMap,
  cutoffDateStr: string
): PersonMonthRegisterStats => {
  const empty: PersonMonthRegisterStats = {
    eligible: false,
    present: 0,
    late: 0,
    absent: 0,
    leave: 0,
    unmarked: 0,
    marked: 0,
    workingDays: 0,
    rate: null
  };

  if (student.status !== 'Active') return empty;
  if (!cutoffDateStr || cutoffDateStr < rangeStartStr) return empty;

  const effectiveEnd = cutoffDateStr < rangeEndStr ? cutoffDateStr : rangeEndStr;
  const admDate = getStudentAdmissionDate(student);

  if (admDate && admDate > effectiveEnd) {
    return empty;
  }

  const [sy, sm, sd] = rangeStartStr.split('-').map(Number);
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);
  const startObj = new Date(sy, sm - 1, sd);
  const endObj = new Date(ey, em - 1, ed);

  let present = 0;
  let late = 0;
  let absent = 0;
  let leave = 0;
  let unmarked = 0;
  let workingDays = 0;
  const studentId = student.id.trim();

  for (let cur = new Date(startObj); cur <= endObj; cur.setDate(cur.getDate() + 1)) {
    const dateStr = formatLocalYMD(cur);
    if (admDate && dateStr < admDate) continue;
    if (isDateHoliday(dateStr, holidaysMap).isHoliday) continue;

    workingDays++;
    const status = studentIndex.lookup.get(`${dateStr}_${studentId}`);
    if (status === 'Present') {
      present++;
    } else if (status === 'Late') {
      present++;
      late++;
    } else if (status === 'Absent') {
      absent++;
    } else if (status === 'Leave') {
      leave++;
    } else {
      unmarked++;
    }
  }

  const marked = present + absent + leave;
  const rate = workingDays > 0 ? Math.round((present / workingDays) * 1000) / 10 : null;

  return {
    eligible: true,
    present,
    late,
    absent,
    leave,
    unmarked,
    marked,
    workingDays,
    rate
  };
};

export const computeStudentMonthRegisterStats = (
  student: Student,
  year: number,
  month: number,
  studentIndex: AttendanceLookupIndex,
  holidaysMap: HolidaysMap,
  cutoffDateStr: string
): PersonMonthRegisterStats => {
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  return computeStudentRangeRegisterStats(
    student,
    `${monthPrefix}-01`,
    `${monthPrefix}-${String(daysInMonth).padStart(2, '0')}`,
    studentIndex,
    holidaysMap,
    cutoffDateStr
  );
};

export const computeStaffRangeRegisterStats = (
  teacher: Teacher,
  rangeStartStr: string,
  rangeEndStr: string,
  staffIndex: AttendanceLookupIndex,
  holidaysMap: HolidaysMap,
  cutoffDateStr: string
): PersonMonthRegisterStats => {
  const empty: PersonMonthRegisterStats = {
    eligible: false,
    present: 0,
    late: 0,
    absent: 0,
    leave: 0,
    unmarked: 0,
    marked: 0,
    workingDays: 0,
    rate: null
  };

  if (teacher.status !== 'Active') return empty;
  if (!cutoffDateStr || cutoffDateStr < rangeStartStr) return empty;

  const effectiveEnd = cutoffDateStr < rangeEndStr ? cutoffDateStr : rangeEndStr;
  const [sy, sm, sd] = rangeStartStr.split('-').map(Number);
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);
  const startObj = new Date(sy, sm - 1, sd);
  const endObj = new Date(ey, em - 1, ed);

  let present = 0;
  let late = 0;
  let absent = 0;
  let leave = 0;
  let unmarked = 0;
  let workingDays = 0;
  const teacherId = teacher.id.trim();

  for (let cur = new Date(startObj); cur <= endObj; cur.setDate(cur.getDate() + 1)) {
    const dateStr = formatLocalYMD(cur);
    if (isDateHoliday(dateStr, holidaysMap).isHoliday) continue;

    workingDays++;
    const status = staffIndex.lookup.get(`${dateStr}_${teacherId}`);
    if (status === 'Present') {
      present++;
    } else if (status === 'Late') {
      present++;
      late++;
    } else if (status === 'Absent') {
      absent++;
    } else if (status === 'Leave') {
      leave++;
    } else {
      unmarked++;
    }
  }

  const marked = present + absent + leave;
  const rate = workingDays > 0 ? Math.round((present / workingDays) * 1000) / 10 : null;

  return {
    eligible: true,
    present,
    late,
    absent,
    leave,
    unmarked,
    marked,
    workingDays,
    rate
  };
};

export const computeStaffMonthRegisterStats = (
  teacher: Teacher,
  year: number,
  month: number,
  staffIndex: AttendanceLookupIndex,
  holidaysMap: HolidaysMap,
  cutoffDateStr: string
): PersonMonthRegisterStats => {
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  return computeStaffRangeRegisterStats(
    teacher,
    `${monthPrefix}-01`,
    `${monthPrefix}-${String(daysInMonth).padStart(2, '0')}`,
    staffIndex,
    holidaysMap,
    cutoffDateStr
  );
};

export interface RegisterGroupSummary {
  present: number;
  late: number;
  absent: number;
  leave: number;
  marked: number;
  workingSlots: number;
  daysLogged: number;
  workingDaysCount?: number;
  rate: number | null;
}

export interface CombinedAttendanceScope {
  students: RegisterGroupSummary;
  staff: RegisterGroupSummary;
  holidayInfo?: DateHolidayDetail;
  overall: {
    present: number;
    absent: number;
    leave: number;
    marked: number;
    workingSlots: number;
    rate: number | null;
  };
}

const combineStudentAndStaff = (
  studentsStats: RegisterGroupSummary,
  staffStats: RegisterGroupSummary,
  holidayInfo?: DateHolidayDetail
): CombinedAttendanceScope => {
  let combinedPresent = 0;
  let combinedWorkingSlots = 0;

  if (studentsStats.marked > 0 && studentsStats.workingSlots > 0) {
    combinedPresent += studentsStats.present;
    combinedWorkingSlots += studentsStats.workingSlots;
  }
  if (staffStats.marked > 0 && staffStats.workingSlots > 0) {
    combinedPresent += staffStats.present;
    combinedWorkingSlots += staffStats.workingSlots;
  }

  const overallRate =
    combinedWorkingSlots > 0 ? Math.round((combinedPresent / combinedWorkingSlots) * 1000) / 10 : null;

  return {
    students: studentsStats,
    staff: staffStats,
    holidayInfo,
    overall: {
      present: studentsStats.present + staffStats.present,
      absent: studentsStats.absent + staffStats.absent,
      leave: studentsStats.leave + staffStats.leave,
      marked: studentsStats.marked + staffStats.marked,
      workingSlots: combinedWorkingSlots,
      rate: overallRate
    }
  };
};

/**
 * Exact Daily Attendance Register summary for a single date.
 * Excludes Sundays & School/Gazetted Holidays (returns rate: null on non-working days).
 */
export const computeDailyRegisterScope = (
  dateStr: string,
  students: Student[],
  teachers: Teacher[],
  studentIndex: AttendanceLookupIndex,
  staffIndex: AttendanceLookupIndex,
  holidaysMap: HolidaysMap
): CombinedAttendanceScope => {
  const normDate = normalizeDateString(dateStr);
  const holidayInfo = getHolidayDetailsForDate(normDate, holidaysMap);

  if (holidayInfo.isHoliday) {
    const emptyGroup: RegisterGroupSummary = {
      present: 0,
      late: 0,
      absent: 0,
      leave: 0,
      marked: 0,
      workingSlots: 0,
      daysLogged: 0,
      workingDaysCount: 0,
      rate: null
    };
    return combineStudentAndStaff({ ...emptyGroup }, { ...emptyGroup }, holidayInfo);
  }

  const activeStudents = students.filter(s => {
    if (s.status !== 'Active') return false;
    const admDate = getStudentAdmissionDate(s);
    if (admDate && admDate > normDate) return false;
    return true;
  });
  const activeTeachers = teachers.filter(t => t.status === 'Active');

  let sPresent = 0;
  let sLate = 0;
  let sAbsent = 0;
  let sLeave = 0;
  activeStudents.forEach(s => {
    const st = studentIndex.lookup.get(`${normDate}_${s.id.trim()}`);
    if (st === 'Present') sPresent++;
    else if (st === 'Late') { sPresent++; sLate++; }
    else if (st === 'Absent') sAbsent++;
    else if (st === 'Leave') sLeave++;
  });
  const sMarked = sPresent + sAbsent + sLeave;
  const sWorkingSlots = sMarked > 0 ? activeStudents.length : 0;
  const studentsSummary: RegisterGroupSummary = {
    present: sPresent,
    late: sLate,
    absent: sAbsent,
    leave: sLeave,
    marked: sMarked,
    workingSlots: sWorkingSlots,
    daysLogged: sMarked > 0 ? 1 : 0,
    workingDaysCount: 1,
    rate: sWorkingSlots > 0 ? Math.round((sPresent / sWorkingSlots) * 1000) / 10 : null
  };

  let tPresent = 0;
  let tLate = 0;
  let tAbsent = 0;
  let tLeave = 0;
  activeTeachers.forEach(t => {
    const st = staffIndex.lookup.get(`${normDate}_${t.id.trim()}`);
    if (st === 'Present') tPresent++;
    else if (st === 'Late') { tPresent++; tLate++; }
    else if (st === 'Absent') tAbsent++;
    else if (st === 'Leave') tLeave++;
  });
  const tMarked = tPresent + tAbsent + tLeave;
  const tWorkingSlots = tMarked > 0 ? activeTeachers.length : 0;
  const staffSummary: RegisterGroupSummary = {
    present: tPresent,
    late: tLate,
    absent: tAbsent,
    leave: tLeave,
    marked: tMarked,
    workingSlots: tWorkingSlots,
    daysLogged: tMarked > 0 ? 1 : 0,
    workingDaysCount: 1,
    rate: tWorkingSlots > 0 ? Math.round((tPresent / tWorkingSlots) * 1000) / 10 : null
  };

  return combineStudentAndStaff(studentsSummary, staffSummary, holidayInfo);
};

/**
 * Exact Weekly Attendance Register summary (Monday to Monday),
 * strictly counting ONLY working days (Sundays & Public/School Holidays excluded).
 */
export const computeWeeklyRegisterScope = (
  weekStartStr: string,
  weekEndStr: string,
  todayStr: string,
  students: Student[],
  teachers: Teacher[],
  studentIndex: AttendanceLookupIndex,
  staffIndex: AttendanceLookupIndex,
  holidaysMap: HolidaysMap
): CombinedAttendanceScope => {
  let maxRecordedInWeek = '';
  studentIndex.datesWithRecords.forEach(d => {
    if (d >= weekStartStr && d <= weekEndStr && d > maxRecordedInWeek) maxRecordedInWeek = d;
  });
  staffIndex.datesWithRecords.forEach(d => {
    if (d >= weekStartStr && d <= weekEndStr && d > maxRecordedInWeek) maxRecordedInWeek = d;
  });

  const effectiveCutoff =
    todayStr >= weekEndStr
      ? weekEndStr
      : maxRecordedInWeek && maxRecordedInWeek > todayStr
      ? maxRecordedInWeek
      : todayStr;

  const [sy, sm, sd] = weekStartStr.split('-').map(Number);
  const [ey, em, ed] = weekEndStr.split('-').map(Number);
  const startObj = new Date(sy, sm - 1, sd);
  const endObj = new Date(ey, em - 1, ed);

  const activeStudents = students.filter(s => s.status === 'Active');
  const activeTeachers = teachers.filter(t => t.status === 'Active');

  let sPresent = 0;
  let sLate = 0;
  let sAbsent = 0;
  let sLeave = 0;
  let sWorkingSlots = 0;
  let sDaysLogged = 0;

  let tPresent = 0;
  let tLate = 0;
  let tAbsent = 0;
  let tLeave = 0;
  let tWorkingSlots = 0;
  let tDaysLogged = 0;
  let workingDaysCount = 0;

  for (let cur = new Date(startObj); cur <= endObj; cur.setDate(cur.getDate() + 1)) {
    const dateStr = formatLocalYMD(cur);
    if (dateStr > effectiveCutoff) break;
    // Strictly exclude Sundays and School/Gazetted Holidays
    if (isDateHoliday(dateStr, holidaysMap).isHoliday) continue;

    workingDaysCount++;

    let dayStudentMarked = false;
    activeStudents.forEach(s => {
      const admDate = getStudentAdmissionDate(s);
      if (admDate && admDate > dateStr) return;
      sWorkingSlots++;
      const st = studentIndex.lookup.get(`${dateStr}_${s.id.trim()}`);
      if (st === 'Present') { sPresent++; dayStudentMarked = true; }
      else if (st === 'Late') { sPresent++; sLate++; dayStudentMarked = true; }
      else if (st === 'Absent') { sAbsent++; dayStudentMarked = true; }
      else if (st === 'Leave') { sLeave++; dayStudentMarked = true; }
    });
    if (dayStudentMarked) sDaysLogged++;

    let dayStaffMarked = false;
    activeTeachers.forEach(t => {
      tWorkingSlots++;
      const st = staffIndex.lookup.get(`${dateStr}_${t.id.trim()}`);
      if (st === 'Present') { tPresent++; dayStaffMarked = true; }
      else if (st === 'Late') { tPresent++; tLate++; dayStaffMarked = true; }
      else if (st === 'Absent') { tAbsent++; dayStaffMarked = true; }
      else if (st === 'Leave') { tLeave++; dayStaffMarked = true; }
    });
    if (dayStaffMarked) tDaysLogged++;
  }

  const sMarked = sPresent + sAbsent + sLeave;
  const tMarked = tPresent + tAbsent + tLeave;

  const studentsSummary: RegisterGroupSummary = {
    present: sPresent,
    late: sLate,
    absent: sAbsent,
    leave: sLeave,
    marked: sMarked,
    workingSlots: sMarked > 0 ? sWorkingSlots : 0,
    daysLogged: sDaysLogged,
    workingDaysCount,
    rate: sMarked > 0 && sWorkingSlots > 0 ? Math.round((sPresent / sWorkingSlots) * 1000) / 10 : null
  };

  const staffSummary: RegisterGroupSummary = {
    present: tPresent,
    late: tLate,
    absent: tAbsent,
    leave: tLeave,
    marked: tMarked,
    workingSlots: tMarked > 0 ? tWorkingSlots : 0,
    daysLogged: tDaysLogged,
    workingDaysCount,
    rate: tMarked > 0 && tWorkingSlots > 0 ? Math.round((tPresent / tWorkingSlots) * 1000) / 10 : null
  };

  return combineStudentAndStaff(studentsSummary, staffSummary);
};

/**
 * Computes Monthly Attendance Register summary for a given month (working days only).
 */
export const computeMonthlyRegisterScope = (
  year: number,
  month: number,
  todayStr: string,
  students: Student[],
  teachers: Teacher[],
  studentIndex: AttendanceLookupIndex,
  staffIndex: AttendanceLookupIndex,
  holidaysMap: HolidaysMap
): CombinedAttendanceScope => {
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const studentCutoff = getMonthCutoffDate(year, month, todayStr, studentIndex.maxDateByMonth.get(monthKey));
  const staffCutoff = getMonthCutoffDate(year, month, todayStr, staffIndex.maxDateByMonth.get(monthKey));

  let sPresent = 0;
  let sLate = 0;
  let sAbsent = 0;
  let sLeave = 0;
  let sWorkingSlots = 0;

  students.forEach(s => {
    const res = computeStudentMonthRegisterStats(s, year, month, studentIndex, holidaysMap, studentCutoff);
    if (!res.eligible) return;
    sPresent += res.present;
    sLate += res.late;
    sAbsent += res.absent;
    sLeave += res.leave;
    sWorkingSlots += res.workingDays;
  });

  let tPresent = 0;
  let tLate = 0;
  let tAbsent = 0;
  let tLeave = 0;
  let tWorkingSlots = 0;

  teachers.forEach(t => {
    const res = computeStaffMonthRegisterStats(t, year, month, staffIndex, holidaysMap, staffCutoff);
    if (!res.eligible) return;
    tPresent += res.present;
    tLate += res.late;
    tAbsent += res.absent;
    tLeave += res.leave;
    tWorkingSlots += res.workingDays;
  });

  const sMarked = sPresent + sAbsent + sLeave;
  const tMarked = tPresent + tAbsent + tLeave;

  let sDaysLogged = 0;
  studentIndex.datesWithRecords.forEach(d => {
    if (d.startsWith(`${monthKey}-`) && !isDateHoliday(d, holidaysMap).isHoliday) sDaysLogged++;
  });
  let tDaysLogged = 0;
  staffIndex.datesWithRecords.forEach(d => {
    if (d.startsWith(`${monthKey}-`) && !isDateHoliday(d, holidaysMap).isHoliday) tDaysLogged++;
  });

  const studentsSummary: RegisterGroupSummary = {
    present: sPresent,
    late: sLate,
    absent: sAbsent,
    leave: sLeave,
    marked: sMarked,
    workingSlots: sMarked > 0 ? sWorkingSlots : 0,
    daysLogged: sDaysLogged,
    rate: sMarked > 0 && sWorkingSlots > 0 ? Math.round((sPresent / sWorkingSlots) * 1000) / 10 : null
  };

  const staffSummary: RegisterGroupSummary = {
    present: tPresent,
    late: tLate,
    absent: tAbsent,
    leave: tLeave,
    marked: tMarked,
    workingSlots: tMarked > 0 ? tWorkingSlots : 0,
    daysLogged: tDaysLogged,
    rate: tMarked > 0 && tWorkingSlots > 0 ? Math.round((tPresent / tWorkingSlots) * 1000) / 10 : null
  };

  return combineStudentAndStaff(studentsSummary, staffSummary);
};

interface AcademicSlice {
  year: number;
  month: number;
  startStr: string;
  endStr: string;
  monthKey: string;
}

const getAcademicYearSlices = (sessionStartYear: number): AcademicSlice[] => {
  const slices: AcademicSlice[] = [];
  // Apr..Dec of sessionStartYear
  for (let m = 4; m <= 12; m++) {
    const days = new Date(sessionStartYear, m, 0).getDate();
    const mk = `${sessionStartYear}-${String(m).padStart(2, '0')}`;
    slices.push({
      year: sessionStartYear,
      month: m,
      startStr: `${mk}-01`,
      endStr: `${mk}-${String(days).padStart(2, '0')}`,
      monthKey: mk
    });
  }
  // Jan..Mar of sessionStartYear + 1
  const nextYear = sessionStartYear + 1;
  for (let m = 1; m <= 3; m++) {
    const days = new Date(nextYear, m, 0).getDate();
    const mk = `${nextYear}-${String(m).padStart(2, '0')}`;
    slices.push({
      year: nextYear,
      month: m,
      startStr: `${mk}-01`,
      endStr: `${mk}-${String(days).padStart(2, '0')}`,
      monthKey: mk
    });
  }
  // 1st April of next year ((sessionStartYear + 1)-04-01)
  const apr1Key = `${nextYear}-04-01`;
  slices.push({
    year: nextYear,
    month: 4,
    startStr: apr1Key,
    endStr: apr1Key,
    monthKey: `${nextYear}-04`
  });
  return slices;
};

/**
 * Exact Yearly Attendance Register summary from 1st April (sessionStartYear-04-01)
 * to next year 1st April ((sessionStartYear + 1)-04-01) inclusive,
 * strictly calculating working days only (excluding Sundays & School/Gazetted Holidays).
 */
export const computeYearlyRegisterScope = (
  sessionStartYear: number,
  todayStr: string,
  students: Student[],
  teachers: Teacher[],
  studentIndex: AttendanceLookupIndex,
  staffIndex: AttendanceLookupIndex,
  holidaysMap: HolidaysMap
): CombinedAttendanceScope => {
  const slices = getAcademicYearSlices(sessionStartYear);

  let sPresent = 0;
  let sLate = 0;
  let sAbsent = 0;
  let sLeave = 0;
  let sWorkingSlots = 0;
  let sDaysLogged = 0;

  let tPresent = 0;
  let tLate = 0;
  let tAbsent = 0;
  let tLeave = 0;
  let tWorkingSlots = 0;
  let tDaysLogged = 0;

  slices.forEach((slice) => {
    const isBoundaryDay = slice.startStr === slice.endStr;
    const hasStudentsInSlice = isBoundaryDay
      ? studentIndex.datesWithRecords.has(slice.startStr)
      : studentIndex.monthsWithRecords.has(slice.monthKey);
    const hasStaffInSlice = isBoundaryDay
      ? staffIndex.datesWithRecords.has(slice.startStr)
      : staffIndex.monthsWithRecords.has(slice.monthKey);

    if (!hasStudentsInSlice && !hasStaffInSlice) return;

    if (hasStudentsInSlice) {
      const sCutoff = isBoundaryDay
        ? slice.endStr
        : getMonthCutoffDate(slice.year, slice.month, todayStr, studentIndex.maxDateByMonth.get(slice.monthKey));
      let sliceMarked = 0;
      let slicePresent = 0;
      let sliceLate = 0;
      let sliceAbsent = 0;
      let sliceLeave = 0;
      let sliceWorking = 0;

      students.forEach(s => {
        const res = computeStudentRangeRegisterStats(
          s,
          slice.startStr,
          slice.endStr,
          studentIndex,
          holidaysMap,
          sCutoff
        );
        if (!res.eligible) return;
        slicePresent += res.present;
        sliceLate += res.late;
        sliceAbsent += res.absent;
        sliceLeave += res.leave;
        sliceWorking += res.workingDays;
        sliceMarked += res.marked;
      });

      if (sliceMarked > 0) {
        sPresent += slicePresent;
        sLate += sliceLate;
        sAbsent += sliceAbsent;
        sLeave += sliceLeave;
        sWorkingSlots += sliceWorking;
        studentIndex.datesWithRecords.forEach(d => {
          if (d >= slice.startStr && d <= slice.endStr && !isDateHoliday(d, holidaysMap).isHoliday) {
            sDaysLogged++;
          }
        });
      }
    }

    if (hasStaffInSlice) {
      const tCutoff = isBoundaryDay
        ? slice.endStr
        : getMonthCutoffDate(slice.year, slice.month, todayStr, staffIndex.maxDateByMonth.get(slice.monthKey));
      let sliceMarked = 0;
      let slicePresent = 0;
      let sliceLate = 0;
      let sliceAbsent = 0;
      let sliceLeave = 0;
      let sliceWorking = 0;

      teachers.forEach(t => {
        const res = computeStaffRangeRegisterStats(
          t,
          slice.startStr,
          slice.endStr,
          staffIndex,
          holidaysMap,
          tCutoff
        );
        if (!res.eligible) return;
        slicePresent += res.present;
        sliceLate += res.late;
        sliceAbsent += res.absent;
        sliceLeave += res.leave;
        sliceWorking += res.workingDays;
        sliceMarked += res.marked;
      });

      if (sliceMarked > 0) {
        tPresent += slicePresent;
        tLate += sliceLate;
        tAbsent += sliceAbsent;
        tLeave += sliceLeave;
        tWorkingSlots += sliceWorking;
        staffIndex.datesWithRecords.forEach(d => {
          if (d >= slice.startStr && d <= slice.endStr && !isDateHoliday(d, holidaysMap).isHoliday) {
            tDaysLogged++;
          }
        });
      }
    }
  });

  const sMarked = sPresent + sAbsent + sLeave;
  const tMarked = tPresent + tAbsent + tLeave;

  const studentsSummary: RegisterGroupSummary = {
    present: sPresent,
    late: sLate,
    absent: sAbsent,
    leave: sLeave,
    marked: sMarked,
    workingSlots: sWorkingSlots,
    daysLogged: sDaysLogged,
    rate: sMarked > 0 && sWorkingSlots > 0 ? Math.round((sPresent / sWorkingSlots) * 1000) / 10 : null
  };

  const staffSummary: RegisterGroupSummary = {
    present: tPresent,
    late: tLate,
    absent: tAbsent,
    leave: tLeave,
    marked: tMarked,
    workingSlots: tWorkingSlots,
    daysLogged: tDaysLogged,
    rate: tMarked > 0 && tWorkingSlots > 0 ? Math.round((tPresent / tWorkingSlots) * 1000) / 10 : null
  };

  return combineStudentAndStaff(studentsSummary, staffSummary);
};

export interface IndividualStudentDayCell {
  day: number;
  dateKey: string;
  status?: AttendanceStatus;
  isSunday: boolean;
  isHoliday: boolean;
  isBeforeAdmission: boolean;
  isFuture: boolean;
}

export interface IndividualStudentMonthBreakdown extends PersonMonthRegisterStats {
  month: number;
  year: number;
  name: string;
  shortName: string;
  hasRegisterData: boolean;
}

export interface IndividualStudentAttendanceAnalytics {
  monthStats: PersonMonthRegisterStats & { hasRegisterData: boolean };
  yearStats: {
    present: number;
    late: number;
    absent: number;
    leave: number;
    marked: number;
    workingDays: number;
    activeMonths: number;
    rate: number | null;
  };
  dailyCells: IndividualStudentDayCell[];
  monthlyBreakdown: IndividualStudentMonthBreakdown[];
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Given an academic year sessionStartYear (1 Apr sessionStartYear -> 1 Apr sessionStartYear+1)
 * and a month (1-12), resolves the calendar year for that academic month:
 * Apr(4)..Dec(12) -> sessionStartYear; Jan(1)..Mar(3) -> sessionStartYear + 1.
 */
export const resolveCalendarYearForAcademicMonth = (sessionStartYear: number, month: number): number =>
  month >= 4 ? sessionStartYear : sessionStartYear + 1;

export const computeIndividualStudentAnalytics = (
  student: Student,
  sessionStartYear: number,
  month: number,
  todayStr: string,
  studentIndex: AttendanceLookupIndex,
  holidaysMap: HolidaysMap
): IndividualStudentAttendanceAnalytics => {
  const stdId = student.id.trim();
  const admDate = getStudentAdmissionDate(student);
  const activeCalYear = resolveCalendarYearForAcademicMonth(sessionStartYear, month);
  const selectedMonthKey = `${activeCalYear}-${String(month).padStart(2, '0')}`;
  const selectedCutoff = getMonthCutoffDate(
    activeCalYear,
    month,
    todayStr,
    studentIndex.maxDateByMonth.get(selectedMonthKey)
  );

  const rawMonthStats = computeStudentMonthRegisterStats(
    student,
    activeCalYear,
    month,
    studentIndex,
    holidaysMap,
    selectedCutoff
  );
  const selectedHasData = studentIndex.monthsWithRecords.has(selectedMonthKey);
  const monthStats = {
    ...rawMonthStats,
    hasRegisterData: selectedHasData,
    rate: selectedHasData || rawMonthStats.marked > 0 ? rawMonthStats.rate : null
  };

  // Day-by-day strip for selected month matching AttendanceView.tsx Monthly Register cells
  const daysInMonth = new Date(activeCalYear, month, 0).getDate();
  const dailyCells: IndividualStudentDayCell[] = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const dateKey = `${selectedMonthKey}-${String(day).padStart(2, '0')}`;
    const isBeforeAdmission = Boolean(admDate && dateKey < admDate);
    const holInfo = isDateHoliday(dateKey, holidaysMap);
    const recorded = studentIndex.lookup.get(`${dateKey}_${stdId}`);
    const isFuture = Boolean(!selectedCutoff || dateKey > selectedCutoff);

    return {
      day,
      dateKey,
      status: isBeforeAdmission
        ? undefined
        : holInfo.isHoliday
        ? ('Holiday' as AttendanceStatus)
        : recorded,
      isSunday: holInfo.isSunday,
      isHoliday: holInfo.isHoliday,
      isBeforeAdmission,
      isFuture
    };
  });

  // 12 Academic Months Breakdown (Apr -> Mar) + 1st April next year boundary
  const slices = getAcademicYearSlices(sessionStartYear);
  let yPresent = 0;
  let yLate = 0;
  let yAbsent = 0;
  let yLeave = 0;
  let yMarked = 0;
  let yWorkingDays = 0;
  let yActiveMonths = 0;

  const monthlyBreakdown: IndividualStudentMonthBreakdown[] = [];

  slices.forEach((slice) => {
    const isBoundaryDay = slice.startStr === slice.endStr;
    const hasRegisterData = isBoundaryDay
      ? studentIndex.datesWithRecords.has(slice.startStr)
      : studentIndex.monthsWithRecords.has(slice.monthKey);

    const cutoff = isBoundaryDay
      ? slice.endStr
      : getMonthCutoffDate(slice.year, slice.month, todayStr, studentIndex.maxDateByMonth.get(slice.monthKey));

    const stats = computeStudentRangeRegisterStats(
      student,
      slice.startStr,
      slice.endStr,
      studentIndex,
      holidaysMap,
      cutoff
    );

    const effectiveRate = hasRegisterData || stats.marked > 0 ? stats.rate : null;

    if ((hasRegisterData || stats.marked > 0) && stats.eligible && stats.workingDays > 0) {
      yPresent += stats.present;
      yLate += stats.late;
      yAbsent += stats.absent;
      yLeave += stats.leave;
      yMarked += stats.marked;
      yWorkingDays += stats.workingDays;
      if (!isBoundaryDay) yActiveMonths++;
    }

    if (!isBoundaryDay) {
      monthlyBreakdown.push({
        month: slice.month,
        year: slice.year,
        name: `${MONTH_NAMES[slice.month - 1]} ${slice.year}`,
        shortName: `${MONTH_SHORT[slice.month - 1]} ${String(slice.year).slice(-2)}`,
        hasRegisterData,
        ...stats,
        rate: effectiveRate
      });
    }
  });

  const yearRate = yWorkingDays > 0 ? Math.round((yPresent / yWorkingDays) * 1000) / 10 : null;

  return {
    monthStats,
    yearStats: {
      present: yPresent,
      late: yLate,
      absent: yAbsent,
      leave: yLeave,
      marked: yMarked,
      workingDays: yWorkingDays,
      activeMonths: yActiveMonths,
      rate: yearRate
    },
    dailyCells,
    monthlyBreakdown
  };
};

export const getDefaultHolidays = (): HolidaysMap => getStoredHolidays();
