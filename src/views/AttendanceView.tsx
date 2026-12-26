import React, { useState, useMemo, useEffect } from 'react';
import {
  CalendarCheck2,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  Printer,
  Save,
  Users,
  AlertCircle,
  FileSpreadsheet,
  Plus,
  Trash2,
  Sparkles,
  Info,
  Layers,
  CheckCheck,
  QrCode,
  RotateCcw,
  X
} from 'lucide-react';
import { Student, Teacher, AttendanceRecord, TeacherAttendance, StudentClass, Section, AttendanceStatus, InstitutionalSettings } from '../types';
import { ALL_CLASSES, triggerPrint } from '../lib/utils';
import { SchoolHeader } from '../components/SchoolHeader';
import { SchoolLogo } from '../components/SchoolLogo';
import { DraggableSignatureStampOverlay } from '../components/DraggableSignatureStampOverlay';
import {
  getStoredHolidays,
  upsertHolidays,
  removeHolidayByDate,
  getHolidayDetailsForDate,
  getMonthNonSundayHolidays,
  normalizeDateString,
  HOLIDAYS_UPDATED_EVENT,
  HolidayEntry,
  HolidaysMap
} from '../lib/holidays';
import {
  formatLocalYMD,
  buildStudentAttendanceIndex,
  computeStudentMonthRegisterStats,
  getMonthCutoffDate
} from '../lib/attendanceStats';
import { PublicHolidaysRegisterList } from '../components/PublicHolidaysRegisterList';
import { OfflineQRAttendanceModal } from '../components/OfflineQRAttendanceModal';

interface AttendanceViewProps {
  students: Student[];
  teachers?: Teacher[];
  attendance: AttendanceRecord[];
  teacherAttendance?: TeacherAttendance[];
  onSaveAttendance: (records: AttendanceRecord[]) => void;
  onSaveTeacherAttendance?: (records: TeacherAttendance[]) => void;
  settings: InstitutionalSettings;
  onNavigateTab?: (tab: any) => void;
}

// Helper to extract normalized admission date
export const getStudentAdmissionDate = (s: Student): string => {
  const raw = s.admissionDate || (s as any).dateOfAdmission || '';
  return normalizeDateString(raw);
};

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  students,
  teachers = [],
  attendance,
  teacherAttendance = [],
  onSaveAttendance,
  onSaveTeacherAttendance,
  settings,
  onNavigateTab
}) => {
  const todayLocalStr = formatLocalYMD(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayLocalStr);
  const [selectedClass, setSelectedClass] = useState<StudentClass | 'ALL'>('Class 8');
  const [selectedSection, setSelectedSection] = useState<Section>('A');
  const [viewMode, setViewMode] = useState<'daily' | 'monthly'>('daily');
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  // Monthly view state
  const currentDateObj = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(currentDateObj.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(currentDateObj.getMonth() + 1); // 1-12
  const [customHolidays, setCustomHolidays] = useState<HolidaysMap>(() => getStoredHolidays());
  useEffect(() => {
    const sync = () => setCustomHolidays(getStoredHolidays());
    window.addEventListener(HOLIDAYS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(HOLIDAYS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const [newHolidayDate, setNewHolidayDate] = useState<string>(todayLocalStr);
  const [newHolidayReason, setNewHolidayReason] = useState<string>('');
  const [newHolidaySindhi, setNewHolidaySindhi] = useState<string>('');
  const [newHolidayCategory, setNewHolidayCategory] = useState<string>('Gazetted Public Holiday');
  const [newHolidayNotification, setNewHolidayNotification] = useState<string>('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Fast & accurate normalized attendance index & lookup map by `${normDate}_${studentId}`
  const studentAttendanceIndex = useMemo(
    () => buildStudentAttendanceIndex(attendance),
    [attendance]
  );
  const attendanceLookup = studentAttendanceIndex.lookup;

  // Days in selected month (28, 29, 30, or 31)
  const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
  const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const getDayShortName = (day: number) => {
    const d = new Date(selectedYear, selectedMonth - 1, day);
    const shortDays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    return shortDays[d.getDay()];
  };

  const getDayType = (day: number) => {
    const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const altKey = `${selectedYear}-${selectedMonth}-${day}`;
    const holVal = customHolidays[dateStr] || customHolidays[altKey];
    if (holVal) {
      const label = typeof holVal === 'string' ? holVal : holVal.title;
      return { isHoliday: true, label, isSunday: false };
    }
    const d = new Date(selectedYear, selectedMonth - 1, day);
    if (d.getDay() === 0) {
      return { isHoliday: true, label: 'SUNDAY PUBLIC HOLIDAY', isSunday: true };
    }
    return { isHoliday: false, label: '', isSunday: false };
  };

  // Get active non-Sunday public holidays for the selected month (Sunday ky elawa)
  const monthNonSundayHolidays = getMonthNonSundayHolidays(selectedYear, selectedMonth, customHolidays);

  const handleAddCustomHoliday = () => {
    if (!newHolidayReason.trim()) {
      alert('Please enter a holiday reason / title (مهرباني ڪري موڪل جو عنوان يا سبب لکو).');
      return;
    }
    const rawDate = newHolidayDate || `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
    const normalizedDate = normalizeDateString(rawDate);
    const entry: HolidayEntry = {
      date: normalizedDate,
      title: newHolidayReason.trim(),
      sindhiTitle: newHolidaySindhi.trim() || undefined,
      category: newHolidayCategory as any,
      notificationRef: newHolidayNotification.trim() || undefined
    };
    const updated = upsertHolidays([entry]);
    setCustomHolidays(updated);

    // If added date is in a different year/month, switch view to it so the user sees it immediately
    const parts = normalizedDate.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!isNaN(y) && !isNaN(m) && (y !== selectedYear || m !== selectedMonth)) {
        setSelectedYear(y);
        setSelectedMonth(m);
      }
    }

    setNewHolidayReason('');
    setNewHolidaySindhi('');
    setNewHolidayNotification('');
    setSaveSuccessMsg(`Public Holiday "${entry.title}" (${normalizedDate}) permanently saved to register & calendar!`);
    setTimeout(() => setSaveSuccessMsg(null), 5000);
  };

  const handleDeleteHoliday = (dateKey: string) => {
    const updated = removeHolidayByDate(dateKey);
    setCustomHolidays(updated);
    setSaveSuccessMsg(`Holiday removed for ${normalizeDateString(dateKey)}.`);
    setTimeout(() => setSaveSuccessMsg(null), 4000);
  };

  const normalizedSelectedDate = useMemo(() => normalizeDateString(selectedDate), [selectedDate]);
  const selectedDateHolidayInfo = useMemo(
    () => getHolidayDetailsForDate(normalizedSelectedDate, customHolidays),
    [normalizedSelectedDate, customHolidays]
  );

  // Filter students for daily marking based on class, section, active status, and admission date
  const { classStudents, excludedStudentsCount } = useMemo(() => {
    let excludedCount = 0;
    const filtered = students.filter(s => {
      const matchesClass = selectedClass === 'ALL' || s.currentClass === selectedClass;
      const matchesSection = selectedSection === 'General' || !s.section || s.section === selectedSection;
      if (s.status !== 'Active') return false;
      if (!matchesClass || !matchesSection) return false;

      // Filter out students whose admission date is AFTER selectedDate
      const admDate = getStudentAdmissionDate(s);
      if (admDate && normalizedSelectedDate && admDate > normalizedSelectedDate) {
        excludedCount++;
        return false;
      }

      return true;
    }).sort((a, b) => {
      if (a.currentClass !== b.currentClass) {
        return ALL_CLASSES.indexOf(a.currentClass) - ALL_CLASSES.indexOf(b.currentClass);
      }
      return a.rollNo - b.rollNo;
    });

    return { classStudents: filtered, excludedStudentsCount: excludedCount };
  }, [students, selectedClass, selectedSection, normalizedSelectedDate]);

  const [localAttendance, setLocalAttendance] = useState<{ [studentId: string]: AttendanceStatus | undefined }>({});

  // Sync daily state when date, class or section changes
  useEffect(() => {
    const initialMap: { [studentId: string]: AttendanceStatus | undefined } = {};
    const normSelDate = normalizeDateString(selectedDate);
    classStudents.forEach(s => {
      const existing = attendanceLookup.get(`${normSelDate}_${s.id.trim()}`);
      if (existing) {
        initialMap[s.id] = existing;
      }
      // If no previously saved record for this date, leave undefined (unmarked) - DO NOT pre-mark!
    });
    setLocalAttendance(initialMap);
  }, [selectedDate, selectedClass, selectedSection, classStudents, attendanceLookup]);

  const handleStatusChange = (studentId: string, status: AttendanceStatus) => {
    setLocalAttendance(prev => {
      // If clicking already marked status, toggle off to unmark
      if (prev[studentId] === status) {
        const next = { ...prev };
        delete next[studentId];
        return next;
      }
      return { ...prev, [studentId]: status };
    });
  };

  const handleMarkAll = (status: AttendanceStatus) => {
    const updated: { [studentId: string]: AttendanceStatus } = {};
    classStudents.forEach(s => {
      updated[s.id] = status;
    });
    setLocalAttendance(updated);
  };

  const handleClearAll = () => {
    setLocalAttendance({});
  };

  const handleMarkClassAll = (clsName: StudentClass, status: AttendanceStatus) => {
    const updated = { ...localAttendance };
    classStudents.filter(s => s.currentClass === clsName).forEach(s => {
      updated[s.id] = status;
    });
    setLocalAttendance(updated);
  };

  const handleClearClass = (clsName: StudentClass) => {
    const updated = { ...localAttendance };
    classStudents.filter(s => s.currentClass === clsName).forEach(s => {
      delete updated[s.id];
    });
    setLocalAttendance(updated);
  };

  const handleSaveAttendance = () => {
    const currentStudentIds = new Set(classStudents.map(s => s.id.trim()));

    // Also identify students in current class scope who are excluded due to admission date > selectedDate
    const excludedStudentIds = new Set(
      students
        .filter(s => {
          const matchesClass = selectedClass === 'ALL' || s.currentClass === selectedClass;
          const matchesSection = selectedSection === 'General' || !s.section || s.section === selectedSection;
          if (!matchesClass || !matchesSection) return false;
          const admDate = getStudentAdmissionDate(s);
          return Boolean(admDate && normalizedSelectedDate && admDate > normalizedSelectedDate);
        })
        .map(s => s.id.trim())
    );

    const markedStudents = classStudents.filter(student => localAttendance[student.id]);
    const unmarkedStudents = classStudents.filter(student => !localAttendance[student.id]);

    if (markedStudents.length === 0) {
      if (!window.confirm('No students have been marked for attendance (ڪنهن شاگرد جي به حاضري ناهي لڳل). Do you want to clear/save zero records for this date?')) {
        return;
      }
    } else if (unmarkedStudents.length > 0) {
      const proceed = window.confirm(
        `Notice: ${unmarkedStudents.length} student(s) are still unmarked (غير اندراج شدہ).\n\nOnly the ${markedStudents.length} explicitly marked students will be saved. Continue?`
      );
      if (!proceed) return;
    }

    const targetLabel = selectedClass === 'ALL' ? 'All Classes (سڀ ڪلاس)' : selectedClass;
    const confirmSave = window.confirm(
      `Confirm Attendance Save:\n\nAre you sure you want to save attendance records for ${targetLabel} (${selectedSection}) on ${selectedDate}?\nTotal marked students: ${markedStudents.length}.`
    );
    if (!confirmSave) return;

    // Clean up old records for today for eligible students AND any excluded students (using normalized dates to prevent duplicates)
    const targetNormDate = normalizedSelectedDate || selectedDate.trim();
    const otherRecords = attendance.filter((a) => {
      const recNormDate = normalizeDateString(a.date) || String(a.date || '').trim();
      const sid = String(a.studentId || '').trim();
      return !(recNormDate === targetNormDate && (currentStudentIds.has(sid) || excludedStudentIds.has(sid)));
    });

    const newRecords: AttendanceRecord[] = markedStudents.map(student => ({
      id: `att-${targetNormDate}-${student.id.trim()}`,
      date: targetNormDate,
      studentId: student.id.trim(),
      studentClass: student.currentClass,
      section: student.section || 'A',
      status: localAttendance[student.id]!,
      markedBy: settings.headmasterName
    }));

    const updatedAll = [...otherRecords, ...newRecords];
    onSaveAttendance(updatedAll);

    setSaveSuccessMsg(`Success! Attendance for ${targetLabel} on ${selectedDate} has been confirmed and saved successfully! (${markedStudents.length} marked)`);
    setTimeout(() => setSaveSuccessMsg(null), 5000);
  };

  // Stats for today in Daily Mode
  const totalInClass = classStudents.length;
  const presentCount = Object.values(localAttendance).filter(s => s === 'Present' || s === 'Late').length;
  const absentCount = Object.values(localAttendance).filter(s => s === 'Absent').length;
  const leaveCount = Object.values(localAttendance).filter(s => s === 'Leave').length;
  const unmarkedCount = classStudents.filter(s => !localAttendance[s.id]).length;
  const attendanceRate = totalInClass > 0 ? Math.round((presentCount / totalInClass) * 100) : 0;

  // Monthly Register: Group students by class (excluding students admitted in future months)
  const monthlyClassGroups = useMemo(() => {
    const monthEndStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

    const filterStudentForMonth = (s: Student, cls: StudentClass) => {
      const matchesClass = s.currentClass === cls;
      const matchesSection = selectedSection === 'General' || !s.section || s.section === selectedSection;
      if (!matchesClass || !matchesSection || s.status !== 'Active') return false;

      // If student was admitted AFTER this entire month ended, they were not enrolled yet in this month
      const admDate = getStudentAdmissionDate(s);
      if (admDate && admDate > monthEndStr) {
        return false;
      }
      return true;
    };

    if (selectedClass === 'ALL') {
      return ALL_CLASSES.map(cls => ({
        cls,
        students: students.filter(s => filterStudentForMonth(s, cls)).sort((a, b) => a.rollNo - b.rollNo)
      })).filter(g => g.students.length > 0);
    } else {
      const clsStudents = students.filter(s => filterStudentForMonth(s, selectedClass)).sort((a, b) => a.rollNo - b.rollNo);

      return [{
        cls: selectedClass,
        students: clsStudents
      }];
    }
  }, [students, selectedClass, selectedSection, selectedYear, selectedMonth, daysInMonth]);

  const totalMonthlyStudents = useMemo(() => {
    return monthlyClassGroups.reduce((acc, g) => acc + g.students.length, 0);
  }, [monthlyClassGroups]);

  // Exact Monthly Cutoff & Register Summary matching Dashboard analytics
  const monthlyCutoffDate = useMemo(() => {
    const monthKey = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    return getMonthCutoffDate(
      selectedYear,
      selectedMonth,
      todayLocalStr,
      studentAttendanceIndex.maxDateByMonth.get(monthKey)
    );
  }, [selectedYear, selectedMonth, todayLocalStr, studentAttendanceIndex]);

  const monthlyRegisterSummary = useMemo(() => {
    let totalPresent = 0;
    let totalAbsent = 0;
    let totalLeave = 0;
    let totalWorkingSlots = 0;
    let totalMarked = 0;

    monthlyClassGroups.forEach(group => {
      group.students.forEach(s => {
        const st = computeStudentMonthRegisterStats(
          s,
          selectedYear,
          selectedMonth,
          studentAttendanceIndex,
          customHolidays,
          monthlyCutoffDate
        );
        if (!st.eligible) return;
        totalPresent += st.present;
        totalAbsent += st.absent;
        totalLeave += st.leave;
        totalWorkingSlots += st.workingDays;
        totalMarked += st.marked;
      });
    });

    const rate =
      totalMarked > 0 && totalWorkingSlots > 0
        ? Math.round((totalPresent / totalWorkingSlots) * 1000) / 10
        : null;

    return {
      totalPresent,
      totalAbsent,
      totalLeave,
      totalWorkingSlots,
      totalMarked,
      rate
    };
  }, [monthlyClassGroups, selectedYear, selectedMonth, studentAttendanceIndex, customHolidays, monthlyCutoffDate]);

  return (
    <div className="space-y-6">
      {/* Top Attendance Mode Selector (Student vs Staff) */}
      <div className="no-print flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-300">
        <button
          className="flex-1 min-w-[200px] flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-blue-600 text-white font-bold text-xs shadow-xs border border-blue-700 transition-all"
        >
          <CalendarCheck2 size={16} />
          <span>Student Attendance Register (حاضري شاگردن)</span>
        </button>
        {onNavigateTab && (
          <button
            onClick={() => onNavigateTab('teacher_attendance')}
            className="flex-1 min-w-[200px] flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs border border-slate-300 hover:border-slate-400 shadow-2xs transition-all"
          >
            <Clock size={16} className="text-orange-600" />
            <span>Staff / Teacher Attendance Register (عملي جي حاضري)</span>
          </button>
        )}
      </div>

      {/* Header & Control Bar */}
      <div className="no-print bg-white border border-slate-200 p-6 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarCheck2 className="text-blue-600" size={22} />
            Student Attendance Register
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Mark daily attendance, calculate calendar days (28-31 days), Sundays, and manual custom holidays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setViewMode(viewMode === 'daily' ? 'monthly' : 'daily')}
            className={`px-3.5 py-2 rounded-lg font-semibold text-xs transition-colors flex items-center gap-1.5 ${
              viewMode === 'monthly'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <FileSpreadsheet size={15} />
            <span>{viewMode === 'daily' ? 'Monthly Register View' : 'Daily Marking View'}</span>
          </button>
          
          {viewMode === 'monthly' && (
            <button
              onClick={() => setSelectedClass(selectedClass === 'ALL' ? 'Class 8' : 'ALL')}
              className={`px-3 py-2 rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 border ${
                selectedClass === 'ALL'
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-600 shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
              }`}
              title="Toggle between single class or all classes continuous print"
            >
              <Layers size={15} />
              <span>{selectedClass === 'ALL' ? 'All Classes Mode Active (گڏيل)' : 'Print All Classes (سڀ ڪلاس گڏيل)'}</span>
            </button>
          )}

          <button
            onClick={() => setIsQrModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
            title="Scan Student / Teacher ID Card QR for instant offline attendance"
          >
            <QrCode size={16} />
            <span>📷 Scan ID Card QR (حاضري اسڪينر)</span>
          </button>

          <button
            onClick={() => triggerPrint(viewMode === 'monthly' ? 'landscape' : 'portrait')}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Printer size={16} />
            <span>Print Sheet</span>
          </button>
        </div>
      </div>

      {/* Save Success Toast */}
      {saveSuccessMsg && (
        <div className="no-print bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{saveSuccessMsg}</span>
          </div>
          <button
            onClick={() => setSaveSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            ×
          </button>
        </div>
      )}

      {/* Date & Class Selectors */}
      <div className="no-print bg-white p-4 rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {viewMode === 'daily' ? (
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Attendance Date:</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        ) : (
          <>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Select Month:</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-semibold"
              >
                {[
                  { m: 1, name: 'January (31 Days)' },
                  { m: 2, name: `February (${new Date(selectedYear, 2, 0).getDate()} Days)` },
                  { m: 3, name: 'March (31 Days)' },
                  { m: 4, name: 'April (30 Days)' },
                  { m: 5, name: 'May (31 Days)' },
                  { m: 6, name: 'June (30 Days)' },
                  { m: 7, name: 'July (31 Days)' },
                  { m: 8, name: 'August (31 Days)' },
                  { m: 9, name: 'September (30 Days)' },
                  { m: 10, name: 'October (31 Days)' },
                  { m: 11, name: 'November (30 Days)' },
                  { m: 12, name: 'December (31 Days)' }
                ].map(item => (
                  <option key={item.m} value={item.m}>{item.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Select Year:</label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-mono font-semibold"
              >
                {[2025, 2026, 2027, 2028].map(yr => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>
            </div>
          </>
        )}

        {/* Class Selector */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            {viewMode === 'monthly' ? 'Class / Register Mode:' : 'Class Scope:'}
          </label>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value as any)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL" className="font-bold text-blue-700 bg-blue-50">
              ★ All Classes Combined (سڀ ڪلاس گڏيل)
            </option>
            {ALL_CLASSES.map(cls => (
              <option key={cls} value={cls}>{cls}</option>
            ))}
          </select>
        </div>

        {/* Section Selector */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Section:</label>
          <select
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value as Section)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="A">Section A</option>
            <option value="B">Section B</option>
            <option value="General">General / All</option>
          </select>
        </div>

        {viewMode === 'daily' && (
          <div className="flex flex-wrap items-center gap-2 sm:col-span-3 md:col-span-4 pt-1">
            <button
              type="button"
              onClick={() => handleMarkAll('Present')}
              className="py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Mark All Present (سڀ حاضر)"
            >
              <CheckCheck size={14} className="text-emerald-600" />
              <span>All Present (سڀ حاضر)</span>
            </button>
            <button
              type="button"
              onClick={() => handleMarkAll('Absent')}
              className="py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Mark All Absent (سڀ غيرحاضر)"
            >
              <XCircle size={14} className="text-rose-600" />
              <span>All Absent (سڀ غيرحاضر)</span>
            </button>
            <button
              type="button"
              onClick={() => handleMarkAll('Leave')}
              className="py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Mark All Leave (سڀ رخصت / موڪل)"
            >
              <Clock size={14} className="text-amber-600" />
              <span>All Leave (سڀ موڪل)</span>
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Clear / Unmark All (سڀ غير اندراج ٿيل ڪريو)"
            >
              <RotateCcw size={14} className="text-slate-500" />
              <span>Clear All (سڀ خالي ڪريو)</span>
            </button>
          </div>
        )}
      </div>

      {/* Manual Custom Holiday / Leave Manager */}
      {viewMode === 'monthly' && (
        <div className="no-print bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <CalendarCheck2 size={16} className="text-blue-600" />
                <h4 className="font-bold text-xs text-slate-900 uppercase">
                  Gazetted Public Holidays & Official Closures Manager (Sunday کانسواءِ عام موڪلون)
                </h4>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Add gazetted holidays or official closures for this month. They will be highlighted as <strong>'H'</strong> in the table and detailed in the official schedule box below the register before signatures.
              </p>
            </div>
            <span className="text-[10.5px] font-mono font-bold px-2.5 py-1 rounded bg-blue-100/70 text-blue-800 border border-blue-200">
              Active in Month: {monthNonSundayHolidays.length} Public Holidays (excluding Sundays)
            </span>
          </div>

          {/* Form Input Row */}
          <div className="flex flex-wrap items-center gap-2 bg-white p-2.5 rounded-lg border border-slate-200">
            <div className="flex flex-col">
              <label className="text-[9px] font-bold uppercase text-slate-500 mb-0.5">Date / تاريخ</label>
              <input
                type="date"
                value={newHolidayDate}
                onChange={(e) => setNewHolidayDate(e.target.value)}
                className="bg-slate-50 border border-slate-300 text-slate-900 text-xs rounded-md px-2.5 py-1.5 font-mono focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div className="flex flex-col flex-1 min-w-[180px]">
              <label className="text-[9px] font-bold uppercase text-slate-500 mb-0.5">Holiday Reason / تفصيل</label>
              <input
                type="text"
                placeholder="e.g. Independence Day (يوم آزادي)"
                value={newHolidayReason}
                onChange={(e) => setNewHolidayReason(e.target.value)}
                className="bg-slate-50 border border-slate-300 text-slate-900 text-xs rounded-md px-3 py-1.5 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div className="flex flex-col min-w-[130px]">
              <label className="text-[9px] font-bold uppercase text-slate-500 mb-0.5">Sindhi Detail (سنڌي)</label>
              <input
                type="text"
                placeholder="سنڌي عنوان / وضاحت"
                value={newHolidaySindhi}
                onChange={(e) => setNewHolidaySindhi(e.target.value)}
                className="bg-slate-50 border border-slate-300 text-slate-900 text-xs rounded-md px-2.5 py-1.5 font-serif focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div className="flex flex-col min-w-[140px]">
              <label className="text-[9px] font-bold uppercase text-slate-500 mb-0.5">Category</label>
              <select
                value={newHolidayCategory}
                onChange={(e) => setNewHolidayCategory(e.target.value)}
                className="bg-slate-50 border border-slate-300 text-slate-900 text-xs rounded-md px-2 py-1.5 font-medium"
              >
                <option value="Gazetted Public Holiday">Gazetted Public Holiday</option>
                <option value="Sindh Provincial Holiday">Sindh Provincial Holiday</option>
                <option value="Religious Holiday">Religious Holiday</option>
                <option value="Educational Closure">Educational Closure</option>
                <option value="Local / School Holiday">Local / School Holiday</option>
              </select>
            </div>
            <div className="flex flex-col min-w-[120px]">
              <label className="text-[9px] font-bold uppercase text-slate-500 mb-0.5">Order / Ref (Opt)</label>
              <input
                type="text"
                placeholder="Notification No."
                value={newHolidayNotification}
                onChange={(e) => setNewHolidayNotification(e.target.value)}
                className="bg-slate-50 border border-slate-300 text-slate-900 text-xs rounded-md px-2.5 py-1.5 focus:bg-white"
              />
            </div>
            <div className="flex items-end self-end">
              <button
                type="button"
                onClick={handleAddCustomHoliday}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Plus size={14} /> Add Public Holiday
              </button>
            </div>
          </div>

          {/* Active Month Public Holidays Chips */}
          {monthNonSundayHolidays.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span className="text-[10px] font-bold text-slate-600 uppercase">Public Holidays in this month:</span>
              {monthNonSundayHolidays.map((hol) => (
                <div
                  key={hol.dateKey}
                  className="inline-flex items-center gap-1.5 bg-white border border-rose-200 text-rose-900 px-2.5 py-1 rounded-md text-xs font-medium shadow-2xs"
                >
                  <span className="font-mono font-bold text-rose-700">{hol.dateKey.slice(8)}th:</span>
                  <span>{hol.title}</span>
                  <span className="text-slate-400 font-serif">({hol.dayName})</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteHoliday(hol.dateKey)}
                    className="ml-1 text-slate-400 hover:text-rose-600 transition-colors p-0.5 cursor-pointer"
                    title="Remove this holiday"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Summary KPI Counters (Daily Mode) */}
      {viewMode === 'daily' && (
        <div className="no-print grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[10px] text-slate-500 font-semibold uppercase">Total Strength</p>
              <p className="text-xl font-bold text-slate-900 mt-0.5">{totalInClass}</p>
            </div>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
              <Users size={18} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[10px] text-slate-500 font-semibold uppercase">Present</p>
              <p className="text-xl font-bold text-emerald-600 mt-0.5">{presentCount}</p>
            </div>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={18} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[10px] text-slate-500 font-semibold uppercase">Absent</p>
              <p className="text-xl font-bold text-rose-600 mt-0.5">{absentCount}</p>
            </div>
            <div className="p-2 rounded-lg bg-rose-50 text-rose-600">
              <XCircle size={18} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[10px] text-slate-500 font-semibold uppercase">On Leave</p>
              <p className="text-xl font-bold text-amber-600 mt-0.5">{leaveCount}</p>
            </div>
            <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
              <Clock size={18} />
            </div>
          </div>

          <div className={`border p-3.5 rounded-xl shadow-xs flex items-center justify-between ${
            unmarkedCount > 0 ? 'bg-amber-50/60 border-amber-300' : 'bg-white border-slate-200'
          }`}>
            <div>
              <p className="text-[10px] text-slate-500 font-semibold uppercase">Not Marked (باقي)</p>
              <p className={`text-xl font-bold mt-0.5 ${unmarkedCount > 0 ? 'text-amber-700' : 'text-slate-400'}`}>
                {unmarkedCount}
              </p>
            </div>
            <div className={`p-2 rounded-lg ${unmarkedCount > 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-400'}`}>
              <AlertCircle size={18} />
            </div>
          </div>
        </div>
      )}

      {/* Attendance Roster Table */}
      {viewMode === 'daily' ? (
        <div className="printable-area bg-white text-slate-900 rounded-xl overflow-hidden shadow-xs border border-slate-200">
          <div className="p-4 bg-white border-b border-slate-200">
            <SchoolHeader
              settings={settings}
              title={`DAILY ATTENDANCE REGISTER — ${selectedClass === 'ALL' ? 'ALL CLASSES COMBINED' : selectedClass} (${selectedSection})`}
              sindhiTitle="حاضري رجسٽر"
              date={selectedDate}
              logoSize={56}
            />
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs">
              <span className="font-semibold text-slate-700">
                Class Scope: <strong>{selectedClass === 'ALL' ? 'All Classes (سڀ ڪلاس)' : selectedClass} ({selectedSection})</strong> • Date: <strong className="font-mono">{selectedDate}</strong>
              </span>
              <span className="text-xs font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200 px-3 py-0.5 rounded-lg">
                PRESENT: {presentCount} / {totalInClass} ({attendanceRate}%)
              </span>
            </div>
            {selectedDateHolidayInfo.isHoliday && (
              <div className="mt-2 flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
                <Calendar size={15} className="text-rose-700 shrink-0" />
                <span>
                  Holiday / Closure on {normalizedSelectedDate} ({selectedDateHolidayInfo.dayName}): <strong>{selectedDateHolidayInfo.title}</strong>
                  {selectedDateHolidayInfo.details ? ` — ${selectedDateHolidayInfo.details}` : ''}
                </span>
              </div>
            )}
            {excludedStudentsCount > 0 && (
              <div className="no-print mt-2 flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
                <Info size={15} className="text-amber-700 shrink-0" />
                <span>
                  <strong>{excludedStudentsCount} student(s)</strong> are hidden for {selectedDate} because their admission date is after this date. Attendance for each student only starts from their actual admission date. (شاگردن جي حاضري سندن داخلا تاريخ کان شروع ٿيندي).
                </span>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse border border-slate-300">
              <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-2.5 px-3 w-16 text-center border border-slate-300 font-black">G.R. No</th>
                  {selectedClass === 'ALL' && (
                    <th className="py-2.5 px-3 border border-slate-300 font-bold text-center">Class</th>
                  )}
                  <th className="py-2.5 px-4 border border-slate-300 font-bold">Student Name (شاگرد جو نالو)</th>
                  <th className="py-2.5 px-4 border border-slate-300 font-bold">Father Name (والد جو نالو)</th>
                  <th className="py-2.5 px-3 text-center border border-slate-300 font-bold">Attendance Status (حاضري حالت)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={selectedClass === 'ALL' ? 5 : 4} className="text-center py-10 text-slate-400 font-medium border border-slate-300">
                      No active students found in {selectedClass === 'ALL' ? 'All Classes' : selectedClass}.
                    </td>
                  </tr>
                ) : (
                  classStudents.map((student, idx) => {
                    const currentStatus = localAttendance[student.id];
                    const isNewClassHeader = selectedClass === 'ALL' && (idx === 0 || classStudents[idx - 1].currentClass !== student.currentClass);

                    return (
                      <React.Fragment key={student.id}>
                        {isNewClassHeader && (
                          <tr className="bg-blue-100/80 text-blue-950 font-black text-xs">
                            <td colSpan={5} className="py-2 px-4 border border-slate-400 bg-blue-100/90">
                              <div className="flex items-center justify-between">
                                <span className="uppercase tracking-wider font-extrabold text-blue-900 flex items-center gap-2">
                                  <span>★ {student.currentClass}</span>
                                </span>
                                <div className="no-print flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleMarkClassAll(student.currentClass, 'Present')}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10.5px] font-bold shadow-2xs transition-colors cursor-pointer"
                                  >
                                    Class Present
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMarkClassAll(student.currentClass, 'Absent')}
                                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10.5px] font-bold shadow-2xs transition-colors cursor-pointer"
                                  >
                                    Class Absent
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMarkClassAll(student.currentClass, 'Leave')}
                                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-[10.5px] font-bold shadow-2xs transition-colors cursor-pointer"
                                  >
                                    Class Leave
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleClearClass(student.currentClass)}
                                    className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded text-[10.5px] font-bold shadow-2xs transition-colors cursor-pointer"
                                  >
                                    Clear Class
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                        <tr className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono font-bold text-center text-slate-900 border border-slate-300 bg-slate-50/50">
                            {student.grNo}
                          </td>
                          {selectedClass === 'ALL' && (
                            <td className="py-2.5 px-3 font-bold text-center text-blue-900 border border-slate-300 bg-blue-50/40 text-[11px]">
                              {student.currentClass}
                            </td>
                          )}
                          <td className="py-2.5 px-4 font-semibold text-slate-900 border border-slate-300">
                            <div className="flex items-center gap-1.5">
                              <span>{student.name}</span>
                              {getStudentAdmissionDate(student) === normalizedSelectedDate && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  ★ Admitted Today
                                </span>
                              )}
                            </div>
                            {student.admissionDate && (
                              <div className="text-[10px] text-slate-500 font-mono font-normal">
                                Adm: {student.admissionDate}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 border border-slate-300">
                            <div>{student.fatherName}</div>
                            {student.casteSurname && (
                              <div className="text-[10px] text-slate-400 font-normal">
                                {student.casteSurname}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center border border-slate-300">
                            <div className="inline-flex items-center gap-1.5 no-print">
                              {(['Present', 'Absent', 'Leave', 'Late'] as AttendanceStatus[]).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => handleStatusChange(student.id, st)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                    currentStatus === st
                                      ? st === 'Present'
                                        ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-300 scale-105'
                                        : st === 'Absent'
                                        ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-300 scale-105'
                                        : st === 'Leave'
                                        ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-300 scale-105'
                                        : 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-300 scale-105'
                                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                  }`}
                                  title={`Click to mark ${st}, click again to unmark`}
                                >
                                  {st}
                                </button>
                              ))}

                              {currentStatus ? (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(student.id, currentStatus)}
                                  className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Clear / Unmark (ناهي لڳل)"
                                >
                                  <X size={13} />
                                </button>
                              ) : (
                                <span className="text-[10px] font-semibold text-slate-400 italic px-1 bg-slate-50 py-0.5 rounded border border-dashed border-slate-200">
                                  Not Marked
                                </span>
                              )}
                            </div>

                            <span className="print-only inline-block font-bold uppercase text-[11px] text-slate-900">
                              {currentStatus || '-'}
                            </span>
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Save Button (Hidden on Print) */}
          <div className="no-print p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
            <button
              onClick={handleSaveAttendance}
              className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <Save size={16} />
              <span>Save & Submit Attendance (حاضري محفوظ ڪريو)</span>
            </button>
          </div>
        </div>
      ) : (
        /* Monthly Calendar Register Matrix View - Streamlined, Edge-to-Edge Print Layout */
        <div
          className="printable-area landscape-print bg-white text-slate-900 rounded-xl p-4 sm:p-6 print:p-0 shadow-xs border border-slate-200 relative"
          data-print-mode="landscape"
        >
          {/* Interactive Draggable Signature & Stamp Overlay */}
          <DraggableSignatureStampOverlay
            settings={settings}
            defaultSigPos={{ x: 76, y: 92, width: 130 }}
            defaultStampPos={{ x: 58, y: 90, width: 90 }}
          />

          {/* Institutional School Header */}
          <SchoolHeader
            settings={settings}
            title={
              selectedClass === 'ALL'
                ? `MONTHLY ATTENDANCE REGISTER (${selectedMonth}/${selectedYear}) — ALL CLASSES (CONTINUOUS COMBINED)`
                : `MONTHLY ATTENDANCE REGISTER (${selectedMonth}/${selectedYear}) — ${selectedClass} (${selectedSection})`
            }
            sindhiTitle={selectedClass === 'ALL' ? "سڀني ڪلاسن جو ماھوار گڏيل حاضري گوشوارو" : "ماھوار حاضري جو گوشوارو"}
            logoSize={84}
            variant="compact"
          />

          {/* Meta Info Bar (Non-repeating document subheader) */}
          <div className="flex flex-wrap items-center justify-between mt-2 pb-2 border-b border-slate-200 text-xs gap-2">
            <span className="font-semibold text-slate-700 flex flex-wrap items-center gap-2">
              <span>
                Total Calendar Days in Month: <strong className="font-mono text-blue-600">{daysInMonth} Days</strong> • Total Active Students: <strong className="font-mono text-slate-900">{totalMonthlyStudents}</strong>
              </span>
              {selectedClass === 'ALL' && (
                <span className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  All Classes Combined Register ({monthlyClassGroups.length} Classes)
                </span>
              )}
              <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Register Rate: {monthlyRegisterSummary.rate !== null ? `${monthlyRegisterSummary.rate}% (${monthlyRegisterSummary.totalPresent}/${monthlyRegisterSummary.totalWorkingSlots})` : 'No Entries'}
              </span>
            </span>
            <div className="flex items-center gap-2.5 text-[11px] flex-wrap">
              <span className="flex items-center gap-1 text-slate-700">
                <span className="inline-block px-1.5 py-0.2 bg-slate-100 border border-slate-300 rounded text-[9px] font-normal text-slate-800">P</span>
                <span>Present (حاضر)</span>
              </span>
              <span className="flex items-center gap-1 text-slate-700">
                <span className="inline-block px-1.5 py-0.2 bg-slate-100 border border-slate-300 rounded text-[9px] font-black text-rose-700">A</span>
                <span className="font-bold text-rose-700">Absent (غير حاضر)</span>
              </span>
              <span className="flex items-center gap-1 text-slate-700">
                <span className="inline-block px-1.5 py-0.2 bg-slate-100 border border-slate-300 rounded text-[9px] font-black text-amber-800">L</span>
                <span className="font-bold text-amber-800">Leave (رخصت)</span>
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <span className="inline-block px-1.5 py-0.2 bg-amber-100 border border-amber-300 rounded text-[9px] font-black text-amber-900">S</span>
                <span>Sunday (آچر)</span>
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <span className="inline-block px-1.5 py-0.2 bg-rose-100 border border-rose-300 rounded text-[9px] font-black text-rose-800">H</span>
                <span>Public Holiday (عام موڪل)</span>
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <span className="inline-block px-1.5 py-0.2 bg-slate-100 border border-slate-300 rounded text-[9px] font-black text-slate-500">-</span>
                <span>Before Admission (داخلہ کان اڳ)</span>
              </span>
            </div>
          </div>

          {/* Full-width Edge-to-Edge Attendance Matrix */}
          <div className="overflow-x-auto print:overflow-visible mt-2">
            <table className="w-full text-[9px] print:text-[8.5px] border border-slate-400 text-center font-mono border-collapse">
              <thead className="bg-slate-100 text-slate-800 font-bold uppercase">
                {/* Document Banner - Automatically repeats at the top of every printed page! */}
                <tr className="bg-slate-900 text-white text-[9.5px] print:text-[9px]">
                  <th colSpan={daysArray.length + 6} className="py-1 px-2 text-center font-bold tracking-wider">
                    <div className="flex items-center justify-between">
                      <span className="font-serif font-black uppercase text-amber-300 text-left">
                        {settings.schoolName} — {selectedClass === 'ALL' ? 'ALL CLASSES (CONTINUOUS REGISTER)' : `CLASS ${selectedClass} (${selectedSection})`}
                      </span>
                      <span className="font-sans font-bold">
                        MONTHLY ATTENDANCE REGISTER • {selectedMonth}/{selectedYear} • SEMIS: {settings.semisCode}
                      </span>
                      <span className="text-right text-[8.5px] text-slate-300 font-normal">
                        Students: {totalMonthlyStudents} • Month: {selectedMonth}/{selectedYear}
                      </span>
                    </div>
                  </th>
                </tr>
                {/* Column Headers */}
                <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-400">
                  <th className="border border-slate-400 p-0.5 w-8 min-w-[30px] text-center font-black">G.R. No</th>
                  <th className="border border-slate-400 p-1 text-left min-w-[120px] max-w-[140px] font-sans font-bold">
                    Student Name / Father's Name (شاگرد ۽ والد جو نالو)
                  </th>
                  {daysArray.map((day) => {
                    const dayInfo = getDayType(day);
                    const shortDay = getDayShortName(day);
                    return (
                      <th
                        key={day}
                        className={`border border-slate-400 p-0.5 w-[22px] min-w-[21px] max-w-[23px] text-center ${
                          dayInfo.isHoliday
                            ? dayInfo.isSunday
                              ? 'bg-amber-200 text-amber-950 font-black'
                              : 'bg-rose-200 text-rose-950 font-black'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                        title={dayInfo.isHoliday ? dayInfo.label : `Day ${day} (${shortDay})`}
                      >
                        <div className="flex flex-col items-center justify-center leading-tight py-0.5">
                          <span className={`text-[7px] print:text-[6px] font-sans font-black tracking-tight ${dayInfo.isSunday ? 'text-amber-900' : dayInfo.isHoliday ? 'text-rose-950' : 'text-slate-700'}`}>
                            {shortDay}
                          </span>
                          <span className="text-[9px] print:text-[8px] font-mono font-black">
                            {day}
                          </span>
                        </div>
                      </th>
                    );
                  })}
                  <th className="border border-slate-400 p-0.5 bg-slate-200 w-8 font-black text-emerald-900 text-center text-[9px] print:text-[8.5px]">P</th>
                  <th className="border border-slate-400 p-0.5 bg-slate-200 w-8 font-black text-rose-900 text-center text-[9px] print:text-[8.5px]">A</th>
                  <th className="border border-slate-400 p-0.5 bg-slate-200 w-8 font-black text-amber-950 text-center text-[9px] print:text-[8.5px]">L</th>
                  <th className="border border-slate-400 p-0.5 bg-slate-200 w-10 font-black text-blue-950 text-center text-[9px] print:text-[8.5px]">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {monthlyClassGroups.length === 0 || totalMonthlyStudents === 0 ? (
                  <tr>
                    <td colSpan={daysArray.length + 6} className="border border-slate-400 p-8 text-center text-slate-500 font-sans text-xs">
                      No active students found in the selected register scope.
                    </td>
                  </tr>
                ) : (
                  monthlyClassGroups.map((group) => (
                    <React.Fragment key={group.cls}>
                      {/* Bold Class Title Row when in ALL mode or multi-class view */}
                      {(selectedClass === 'ALL' || monthlyClassGroups.length > 1) && (
                        <tr className="bg-slate-800 text-white font-bold print:bg-slate-800 print:text-white break-inside-avoid">
                          <td colSpan={daysArray.length + 6} className="py-1.5 px-3 text-left border border-slate-600">
                            <div className="flex items-center justify-between text-[10.5px] print:text-[9.5px]">
                              <span className="font-serif font-black uppercase tracking-wider text-amber-300">
                                ✦ {group.cls.toUpperCase()} ({selectedSection === 'General' ? 'ALL SECTIONS' : `SECTION ${selectedSection}`}) — {group.students.length} Students
                              </span>
                              <span className="font-sans font-bold text-slate-200 text-[10px] print:text-[9px]">
                                ڪلاس: {group.cls} • گوشوارو
                              </span>
                            </div>
                          </td>
                        </tr>
                      )}

                      {/* Repeating Sub-header row with column titles under every class title */}
                      <tr className="bg-slate-200 text-slate-900 font-bold border-b border-slate-400 break-inside-avoid text-[8.5px] print:text-[7.5px]">
                        <th className="border border-slate-400 p-0.5 w-8 min-w-[30px] text-center font-black">G.R. No</th>
                        <th className="border border-slate-400 p-1 text-left min-w-[120px] max-w-[140px] font-sans font-bold">
                          Student Name / Father's Name (شاگرد ۽ والد جو نالو)
                        </th>
                        {daysArray.map((day) => {
                          const dayInfo = getDayType(day);
                          const shortDay = getDayShortName(day);
                          return (
                            <th
                              key={day}
                              className={`border border-slate-400 p-0.5 w-[22px] min-w-[21px] max-w-[23px] text-center ${
                                dayInfo.isHoliday
                                  ? dayInfo.isSunday
                                    ? 'bg-amber-200 text-amber-950 font-black'
                                    : 'bg-rose-200 text-rose-950 font-black'
                                  : 'bg-slate-200 text-slate-800'
                              }`}
                            >
                              <div className="flex flex-col items-center justify-center leading-tight">
                                <span className={`text-[6.5px] print:text-[5.5px] font-sans font-black tracking-tight ${dayInfo.isSunday ? 'text-amber-900' : dayInfo.isHoliday ? 'text-rose-950' : 'text-slate-700'}`}>
                                  {shortDay}
                                </span>
                                <span className="text-[8.5px] print:text-[7.5px] font-mono font-black">{day}</span>
                              </div>
                            </th>
                          );
                        })}
                        <th className="border border-slate-400 p-0.5 w-8 text-emerald-900 bg-slate-200 font-black text-center text-[9px] print:text-[8px]">P</th>
                        <th className="border border-slate-400 p-0.5 w-8 text-rose-900 bg-slate-200 font-black text-center text-[9px] print:text-[8px]">A</th>
                        <th className="border border-slate-400 p-0.5 w-8 text-amber-950 bg-slate-200 font-black text-center text-[9px] print:text-[8px]">L</th>
                        <th className="border border-slate-400 p-0.5 w-10 text-blue-950 bg-slate-200 font-black text-center text-[9px] print:text-[8px]">%</th>
                      </tr>

                      {/* Student rows for this class */}
                      {group.students.map((s) => {
                        const rowStats = computeStudentMonthRegisterStats(
                          s,
                          selectedYear,
                          selectedMonth,
                          studentAttendanceIndex,
                          customHolidays,
                          monthlyCutoffDate
                        );

                        return (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="border border-slate-400 p-0.5 font-bold text-slate-900 font-mono text-[9px] print:text-[8px] text-center bg-slate-50/40">
                              {s.grNo}
                            </td>
                            <td className="border border-slate-400 p-1 text-left font-semibold text-slate-900 font-sans min-w-[120px] max-w-[140px] text-[9px] print:text-[8px] leading-tight">
                              <div className="font-bold text-slate-950 truncate">{s.name}</div>
                              <div className="flex items-center justify-between text-[8px] print:text-[7px] text-slate-600 truncate font-normal">
                                <span>{s.fatherName ? `s/o ${s.fatherName}` : ''}</span>
                                {s.admissionDate && (
                                  <span className="font-mono text-slate-500 font-medium ml-1">
                                    Adm: {s.admissionDate}
                                  </span>
                                )}
                              </div>
                            </td>
                            {daysArray.map((day) => {
                              const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                              const admDate = getStudentAdmissionDate(s);
                              const isBeforeAdmission = Boolean(admDate && dateStr < admDate);

                              // If date is before student's admission date, strictly render dash (-)
                              if (isBeforeAdmission) {
                                return (
                                  <td
                                    key={day}
                                    className="border border-slate-400 p-0 text-center align-middle w-[21px] min-w-[20px] max-w-[22px] font-black text-[10px] print:text-[8.5px] bg-slate-100/60 text-slate-400 select-none"
                                    title={`Admitted on ${s.admissionDate || (s as any).dateOfAdmission} (Not yet enrolled on this date)`}
                                  >
                                    -
                                  </td>
                                );
                              }

                              const dayInfo = getDayType(day);
                              if (dayInfo.isHoliday) {
                                const isSun = dayInfo.isSunday;
                                return (
                                  <td
                                    key={day}
                                    className={`border border-slate-400 p-0 text-center align-middle w-[21px] min-w-[20px] max-w-[22px] font-black text-[9px] print:text-[8px] ${
                                      isSun
                                        ? 'bg-amber-100/70 text-amber-950'
                                        : 'bg-rose-100/70 text-rose-950'
                                    }`}
                                    title={dayInfo.label || (isSun ? 'Sunday' : 'Public Holiday')}
                                  >
                                    {isSun ? 'S' : 'H'}
                                  </td>
                                );
                              }

                              // Strictly match daily attendance entry if logged
                              const recordedStatus = attendanceLookup.get(`${dateStr}_${s.id.trim()}`);

                              const symbol = recordedStatus === 'Present' || recordedStatus === 'Late'
                                ? 'P' 
                                : recordedStatus === 'Leave' 
                                  ? 'L' 
                                  : recordedStatus === 'Absent'
                                    ? 'A'
                                    : '-';

                              // Same uniform cell background color across Present, Absent, and Leave.
                              // Absent (A) and Leave (L) letters are bolder than Present (P). Unmarked is dash.
                              const fontClass = symbol === 'P' 
                                ? 'text-slate-700 font-medium text-[8.5px] print:text-[7.5px]' 
                                : symbol === 'L' 
                                  ? 'text-amber-800 font-black text-[9.5px] print:text-[8.5px]' 
                                  : symbol === 'A'
                                    ? 'text-rose-700 font-black text-[9.5px] print:text-[8.5px]'
                                    : 'text-slate-300 font-normal text-[8px]';

                              return (
                                <td
                                  key={day}
                                  className={`border border-slate-400 p-0 text-center align-middle w-[21px] min-w-[20px] max-w-[22px] bg-white ${fontClass}`}
                                >
                                  {symbol}
                                </td>
                              );
                            })}
                            <td className="border border-slate-400 p-0.5 font-bold text-slate-900 bg-slate-50/70 text-center font-mono text-[9px] print:text-[8px]">{rowStats.present}</td>
                            <td className="border border-slate-400 p-0.5 font-black text-rose-700 bg-slate-50/70 text-center font-mono text-[9.5px] print:text-[8.5px]">{rowStats.absent}</td>
                            <td className="border border-slate-400 p-0.5 font-black text-amber-800 bg-slate-50/70 text-center font-mono text-[9.5px] print:text-[8.5px]">{rowStats.leave}</td>
                            <td
                              className="border border-slate-400 p-0.5 font-black text-blue-950 bg-slate-100 text-center font-mono text-[9px] print:text-[8px]"
                              title={`${rowStats.present} / ${rowStats.workingDays} working days`}
                            >
                              {rowStats.rate !== null ? `${Math.round(rowStats.rate)}%` : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Public Holidays & Official Closures Details (Sunday ky elawa) - Rendered once at the very end of all classes */}
          <PublicHolidaysRegisterList
            monthHolidays={monthNonSundayHolidays}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            variant="student"
          />

          {/* Notes, Legend & Official Signatures with generous stamping space */}
          <div className="mt-4 pt-3 border-t border-slate-300 space-y-4 break-inside-avoid print:mt-3 print:pt-2">
            {/* Legend bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] text-slate-700 font-sans">
              <div className="bg-slate-50 px-3 py-1.5 rounded border border-slate-200">
                <span className="font-bold text-slate-900">Attendance Codes (حاضري اشارا):</span>{' '}
                <strong className="text-emerald-700">P</strong> = Present (حاضر),{' '}
                <strong className="text-rose-600">A</strong> = Absent (غير حاضر),{' '}
                <strong className="text-amber-700">L</strong> = Leave (رخصت),{' '}
                <strong className="text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded font-bold">S</strong> = Sunday (آچر),{' '}
                <strong className="text-rose-950 bg-rose-100 px-1.5 py-0.5 rounded font-bold">H</strong> = Gazetted Holiday (عام موڪل).
              </div>
              <div className="text-[9.5px] text-slate-600 italic">
                * Monthly attendance record maintained under Sindh School Education & Literacy Department regulations.
              </div>
            </div>

            {/* Official Signatures with Dedicated Stamp / Seal Placement Space */}
            <div className="pt-8 sm:pt-10 print:pt-10 grid grid-cols-3 gap-8 items-end text-center">
              {/* Class Teacher */}
              <div className="flex flex-col items-center">
                <div className="h-12 w-full flex items-end justify-center mb-1">
                  <span className="text-[9px] text-slate-400 font-mono italic print:hidden opacity-50">
                    [ Physical Signature Area ]
                  </span>
                </div>
                <div className="w-full max-w-[210px] border-b-2 border-slate-700 mb-1"></div>
                <span className="font-bold text-[10.5px] text-slate-900 uppercase tracking-wide">
                  Class Teacher Signature
                </span>
                <span className="text-[9px] text-slate-600 font-serif">
                  دستخط ڪلاس ٽيچر
                </span>
              </div>

              {/* Exam / Register Incharge */}
              <div className="flex flex-col items-center">
                <div className="h-12 w-full flex items-end justify-center mb-1">
                  <span className="text-[9px] text-slate-400 font-mono italic print:hidden opacity-50">
                    [ Verified By Incharge ]
                  </span>
                </div>
                <div className="w-full max-w-[210px] border-b-2 border-slate-700 mb-1"></div>
                <span className="font-bold text-[10.5px] text-slate-900 uppercase tracking-wide">
                  Register / Exam Incharge
                </span>
                <span className="text-[9px] text-slate-600 font-serif">
                  انچارج رجسٽر / امتحانات
                </span>
              </div>

              {/* Headmaster / Principal Signature & Official Stamp */}
              <div className="flex flex-col items-center">
                <div className="h-12 w-full flex items-end justify-center mb-1">
                  <div className="border border-dashed border-slate-300 rounded px-2.5 py-0.5 text-[8.5px] text-slate-400 print:border-slate-400 print:text-slate-500">
                    Official Stamp & Seal / سرڪاري مهر
                  </div>
                </div>
                <div className="w-full max-w-[230px] border-b-2 border-slate-900 mb-1"></div>
                <span className="font-black text-[11px] text-slate-950 uppercase tracking-wide">
                  Headmaster / Principal
                </span>
                <span className="text-[9px] text-slate-700 font-serif font-medium">
                  دستخط هيڊماستر ۽ سرڪاري مهر
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Offline QR ID Card Attendance Modal */}
      <OfflineQRAttendanceModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        students={students}
        teachers={teachers}
        studentAttendance={attendance}
        teacherAttendance={teacherAttendance}
        onSaveStudentAttendance={onSaveAttendance}
        onSaveTeacherAttendance={onSaveTeacherAttendance || (() => {})}
        settings={settings}
        defaultMode="students"
      />
    </div>
  );
};

