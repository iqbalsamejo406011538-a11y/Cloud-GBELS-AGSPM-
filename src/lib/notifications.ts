import {
  Student,
  Teacher,
  AttendanceRecord,
  TeacherAttendance,
  LeaveRequest,
  InstitutionalSettings,
  NavigationTab
} from '../types';
import { getStoredHolidays, getHolidayDetailsForDate } from './holidays';

export type PendingNotificationSeverity = 'urgent' | 'warning' | 'info';

export interface PendingWorkNotification {
  id: string;
  category: 'student_attendance' | 'staff_attendance' | 'leave_requests';
  severity: PendingNotificationSeverity;
  title: string;
  description: string;
  dateKey?: string;
  actionTab: NavigationTab;
  actionLabel: string;
  countLabel?: string;
}

export interface WorkingHoursStatus {
  startHHMM: string;
  endHHMM: string;
  startLabel: string;
  endLabel: string;
  isWithinWorkingHours: boolean;
  isAfterStart: boolean;
  isTodayWorkingDay: boolean;
  todayHolidayTitle?: string;
  statusText: string;
}

export function formatTime12h(hhmm?: string, fallback = '08:00'): string {
  const val = (hhmm || fallback).trim();
  const match = val.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return val;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isNaN(h) || isNaN(m)) return val;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatReadableDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-PK', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function parseMinutes(hhmm: string, fallbackMinutes: number): number {
  const match = (hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isNaN(h) || isNaN(m)) return fallbackMinutes;
  return h * 60 + m;
}

export function getWorkingHoursStatus(
  settings?: InstitutionalSettings,
  now: Date = new Date()
): WorkingHoursStatus {
  const startHHMM = settings?.workingStartTime || '08:00';
  const endHHMM = settings?.workingEndTime || '14:00';
  const startLabel = formatTime12h(startHHMM, '08:00');
  const endLabel = formatTime12h(endHHMM, '14:00');

  const holidays = getStoredHolidays();
  const todayKey = toLocalDateKey(now);
  const holidayInfo = getHolidayDetailsForDate(todayKey, holidays);
  const isTodayWorkingDay = !holidayInfo.isHoliday && now.getDay() !== 0;

  const currentMin = now.getHours() * 60 + now.getMinutes();
  const startMin = parseMinutes(startHHMM, 8 * 60);
  const endMin = parseMinutes(endHHMM, 14 * 60);

  const isAfterStart = currentMin >= startMin;
  const isWithinWorkingHours =
    isTodayWorkingDay && currentMin >= startMin && currentMin <= endMin;

  let statusText = `${startLabel} – ${endLabel}`;
  if (!isTodayWorkingDay) {
    statusText = holidayInfo.title
      ? `Closed Today (${holidayInfo.title})`
      : 'Closed Today (Sunday)';
  } else if (currentMin < startMin) {
    statusText = `Starts at ${startLabel}`;
  } else if (currentMin <= endMin) {
    statusText = `School Open • ${startLabel} – ${endLabel}`;
  } else {
    statusText = `Hours Ended (${endLabel})`;
  }

  return {
    startHHMM,
    endHHMM,
    startLabel,
    endLabel,
    isWithinWorkingHours,
    isAfterStart,
    isTodayWorkingDay,
    todayHolidayTitle: holidayInfo.isHoliday ? holidayInfo.title : undefined,
    statusText
  };
}

export function computePendingNotifications(params: {
  students: Student[];
  teachers: Teacher[];
  attendance: AttendanceRecord[];
  teacherAttendance: TeacherAttendance[];
  leaves: LeaveRequest[];
  settings?: InstitutionalSettings;
  now?: Date;
  lookbackDays?: number;
}): PendingWorkNotification[] {
  const {
    students,
    teachers,
    attendance,
    teacherAttendance,
    leaves,
    settings,
    now = new Date(),
    lookbackDays = 7
  } = params;

  const notifications: PendingWorkNotification[] = [];
  const holidays = getStoredHolidays();
  const workingStatus = getWorkingHoursStatus(settings, now);
  const todayKey = toLocalDateKey(now);

  const activeStudents = (students || []).filter(s => s.status === 'Active');
  const activeTeachers = (teachers || []).filter(t => t.status === 'Active');

  // Index attendance records by date
  const studentAttByDate = new Map<string, Set<string>>();
  (attendance || []).forEach(rec => {
    if (!rec.date) return;
    if (!studentAttByDate.has(rec.date)) {
      studentAttByDate.set(rec.date, new Set<string>());
    }
    studentAttByDate.get(rec.date)!.add(rec.studentId);
  });

  const teacherAttByDate = new Map<string, Set<string>>();
  (teacherAttendance || []).forEach(rec => {
    if (!rec.date) return;
    if (!teacherAttByDate.has(rec.date)) {
      teacherAttByDate.set(rec.date, new Set<string>());
    }
    teacherAttByDate.get(rec.date)!.add(rec.teacherId);
  });

  // Scan from today backwards up to lookbackDays for working days missing attendance
  if (activeStudents.length > 0 || activeTeachers.length > 0) {
    for (let offset = 0; offset < lookbackDays; offset++) {
      const checkDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const dateKey = toLocalDateKey(checkDate);
      const dayOfWeek = checkDate.getDay();
      if (dayOfWeek === 0) continue; // Sunday

      const holidayInfo = getHolidayDetailsForDate(dateKey, holidays);
      if (holidayInfo.isHoliday) continue;

      // For today: only trigger if school start time has arrived (or keep warning ready once school starts)
      const isToday = dateKey === todayKey;
      if (isToday && !workingStatus.isAfterStart) {
        continue;
      }

      // 1. Check Student Attendance for this working day
      if (activeStudents.length > 0) {
        const markedSet = studentAttByDate.get(dateKey) || new Set<string>();
        const missingStudents = activeStudents.filter(s => !markedSet.has(s.id));

        if (missingStudents.length > 0) {
          const missingClasses = Array.from(
            new Set(missingStudents.map(s => s.currentClass))
          );
          const allMissing = markedSet.size === 0;
          const dateLabel = isToday ? 'Today' : formatReadableDate(dateKey);

          notifications.push({
            id: `att-student-${dateKey}`,
            category: 'student_attendance',
            severity: isToday ? 'urgent' : 'warning',
            title: allMissing
              ? `Student Attendance Unmarked (${dateLabel})`
              : `Incomplete Student Attendance (${dateLabel})`,
            description: allMissing
              ? `All ${activeStudents.length} active students are unmarked for ${dateKey}. Mark attendance to clear this alert.`
              : `${missingStudents.length} of ${activeStudents.length} students unmarked (${missingClasses.slice(0, 4).join(', ')}${missingClasses.length > 4 ? ` +${missingClasses.length - 4}` : ''}).`,
            dateKey,
            actionTab: 'attendance',
            actionLabel: 'Mark Attendance',
            countLabel: `${missingStudents.length} Pending`
          });
        }
      }

      // 2. Check Staff Attendance for this working day (today + previous working day)
      if (activeTeachers.length > 0 && offset <= 2) {
        const markedStaffSet = teacherAttByDate.get(dateKey) || new Set<string>();
        const missingStaff = activeTeachers.filter(t => !markedStaffSet.has(t.id));

        if (missingStaff.length > 0) {
          const dateLabel = isToday ? 'Today' : formatReadableDate(dateKey);
          notifications.push({
            id: `att-staff-${dateKey}`,
            category: 'staff_attendance',
            severity: isToday ? 'warning' : 'info',
            title:
              markedStaffSet.size === 0
                ? `Staff Attendance Pending (${dateLabel})`
                : `Incomplete Staff Attendance (${dateLabel})`,
            description: `${missingStaff.length} of ${activeTeachers.length} active staff members have not been marked for ${dateKey}.`,
            dateKey,
            actionTab: 'teacher_attendance',
            actionLabel: 'Mark Staff',
            countLabel: `${missingStaff.length} Staff`
          });
        }
      }
    }
  }

  // 3. Pending Leave Requests
  const pendingLeaves = (leaves || []).filter(l => l.status === 'Pending');
  if (pendingLeaves.length > 0) {
    notifications.push({
      id: `leaves-pending-${pendingLeaves.length}`,
      category: 'leave_requests',
      severity: 'warning',
      title: `${pendingLeaves.length} Pending Leave Request${pendingLeaves.length > 1 ? 's' : ''}`,
      description: `Review & approve/reject pending leave application${pendingLeaves.length > 1 ? 's' : ''} (${pendingLeaves
        .slice(0, 2)
        .map(l => l.applicantName)
        .join(', ')}${pendingLeaves.length > 2 ? ` +${pendingLeaves.length - 2}` : ''}).`,
      actionTab: 'leave_management',
      actionLabel: 'Review Leaves',
      countLabel: `${pendingLeaves.length} Pending`
    });
  }

  return notifications;
}
