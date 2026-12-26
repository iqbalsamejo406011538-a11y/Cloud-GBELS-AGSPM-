import React, { useState, useEffect } from 'react';
import {
  Clock,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Save,
  Printer,
  Briefcase,
  FileSpreadsheet,
  Plus,
  Trash2,
  PenTool,
  RotateCcw,
  CheckCheck,
  QrCode,
  X,
  Users
} from 'lucide-react';
import { Teacher, TeacherAttendance, Student, AttendanceRecord, AttendanceStatus, InstitutionalSettings } from '../types';
import { triggerPrint, getStaffCategory } from '../lib/utils';
import { SchoolHeader } from '../components/SchoolHeader';
import { SchoolLogo } from '../components/SchoolLogo';
import { DraggableSignatureStampOverlay } from '../components/DraggableSignatureStampOverlay';
import { TeacherSignatureStampCell } from '../components/TeacherSignatureStampCell';
import {
  getStoredHolidays,
  upsertHolidays,
  removeHolidayByDate,
  getMonthNonSundayHolidays,
  normalizeDateString,
  HOLIDAYS_UPDATED_EVENT,
  HolidayEntry,
  HolidaysMap
} from '../lib/holidays';
import { formatLocalYMD, getMonthCutoffDate } from '../lib/attendanceStats';
import { PublicHolidaysRegisterList } from '../components/PublicHolidaysRegisterList';
import { OfflineQRAttendanceModal } from '../components/OfflineQRAttendanceModal';

interface TeacherAttendanceViewProps {
  teachers: Teacher[];
  students?: Student[];
  attendance: TeacherAttendance[];
  studentAttendance?: AttendanceRecord[];
  onSaveAttendance: (records: TeacherAttendance[]) => void;
  onSaveStudentAttendance?: (records: AttendanceRecord[]) => void;
  settings: InstitutionalSettings;
  onNavigateTab?: (tab: any) => void;
}

export const TeacherAttendanceView: React.FC<TeacherAttendanceViewProps> = ({
  teachers,
  students = [],
  attendance,
  studentAttendance = [],
  onSaveAttendance,
  onSaveStudentAttendance,
  settings,
  onNavigateTab
}) => {
  const todayLocalStr = formatLocalYMD(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayLocalStr);
  const [viewMode, setViewMode] = useState<'daily' | 'monthly'>('daily');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'Teaching' | 'Non-Teaching'>('all');
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  const activeTeachers = teachers.filter(t => t.status === 'Active');
  const visibleTeachers = activeTeachers.filter(t => selectedCategory === 'all' || getStaffCategory(t) === selectedCategory);
  const teachingStaffCount = activeTeachers.filter(t => getStaffCategory(t) === 'Teaching').length;
  const nonTeachingStaffCount = activeTeachers.filter(t => getStaffCategory(t) === 'Non-Teaching').length;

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
  const [holidayFeedbackMsg, setHolidayFeedbackMsg] = useState<string | null>(null);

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
    setHolidayFeedbackMsg(`Public Holiday "${entry.title}" (${normalizedDate}) permanently saved to register & calendar!`);
    setTimeout(() => setHolidayFeedbackMsg(null), 5000);
  };

  const handleDeleteHoliday = (dateKey: string) => {
    const updated = removeHolidayByDate(dateKey);
    setCustomHolidays(updated);
    setHolidayFeedbackMsg(`Holiday removed for ${normalizeDateString(dateKey)}.`);
    setTimeout(() => setHolidayFeedbackMsg(null), 4000);
  };

  // Daily attendance state
  const [localAttendance, setLocalAttendance] = useState<{
    [teacherId: string]: {
      status?: AttendanceStatus;
      timeIn: string;
      timeOut: string;
      remarks: string;
    };
  }>({});

  useEffect(() => {
    const normSelDate = normalizeDateString(selectedDate);
    const map: { [id: string]: { status?: AttendanceStatus; timeIn: string; timeOut: string; remarks: string } } = {};
    activeTeachers.forEach(t => {
      const existing = attendance.find(
        a => normalizeDateString(a.date) === normSelDate && a.teacherId.trim() === t.id.trim()
      );
      map[t.id] = {
        status: existing?.status, // DO NOT default to 'Present'! Left undefined/unmarked if not recorded
        timeIn: existing?.timeIn || '07:45 AM',
        timeOut: existing?.timeOut || '01:30 PM',
        remarks: existing?.remarks || ''
      };
    });
    setLocalAttendance(map);
  }, [selectedDate, teachers, attendance]);

  // Monthly interactive cell state: key is `${dateStr}_${teacherId}`
  const [monthlyGrid, setMonthlyGrid] = useState<{ [key: string]: AttendanceStatus }>({});

  useEffect(() => {
    const grid: { [key: string]: AttendanceStatus } = {};
    const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;

    // Populate from saved prop attendance records ONLY (with normalized dates)
    attendance.forEach(rec => {
      const normDate = normalizeDateString(rec.date);
      if (normDate.startsWith(monthPrefix)) {
        grid[`${normDate}_${rec.teacherId.trim()}`] = rec.status;
      }
    });

    // DO NOT force unrecorded days to 'Present'!
    setMonthlyGrid(grid);
  }, [selectedYear, selectedMonth, teachers, attendance]);

  const monthPrefixStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  let maxRecordedStaffDateInMonth = '';
  Object.keys(monthlyGrid).forEach(k => {
    const dPart = k.split('_')[0];
    if (dPart && dPart.startsWith(monthPrefixStr) && dPart > maxRecordedStaffDateInMonth) {
      maxRecordedStaffDateInMonth = dPart;
    }
  });
  const monthlyCutoffDate = getMonthCutoffDate(
    selectedYear,
    selectedMonth,
    todayLocalStr,
    maxRecordedStaffDateInMonth || undefined
  );

  // Live Staff Monthly Register summary matching Dashboard
  const staffMonthlySummary = (() => {
    let totalPresent = 0;
    let totalWorkingSlots = 0;
    let totalMarked = 0;
    visibleTeachers.forEach(t => {
      daysArray.forEach(day => {
        const dateStr = `${monthPrefixStr}-${String(day).padStart(2, '0')}`;
        if (!monthlyCutoffDate || dateStr > monthlyCutoffDate) return;
        if (getDayType(day).isHoliday) return;
        totalWorkingSlots++;
        const st = monthlyGrid[`${dateStr}_${t.id}`];
        if (st === 'Present' || st === 'Late') {
          totalPresent++;
          totalMarked++;
        } else if (st === 'Absent' || st === 'Leave') {
          totalMarked++;
        }
      });
    });
    const rate =
      totalMarked > 0 && totalWorkingSlots > 0
        ? Math.round((totalPresent / totalWorkingSlots) * 1000) / 10
        : null;
    return { totalPresent, totalWorkingSlots, totalMarked, rate };
  })();

  const handleUpdate = (teacherId: string, key: 'status' | 'timeIn' | 'timeOut' | 'remarks', value: any) => {
    setLocalAttendance(prev => {
      const current = prev[teacherId] || { timeIn: '07:45 AM', timeOut: '01:30 PM', remarks: '' };
      // If toggling the same status, unmark it!
      const nextVal = (key === 'status' && current.status === value) ? undefined : value;
      return {
        ...prev,
        [teacherId]: {
          ...current,
          [key]: nextVal
        }
      };
    });
  };

  const handleMarkDailyAll = (status: AttendanceStatus) => {
    const updated = { ...localAttendance };
    visibleTeachers.forEach(t => {
      updated[t.id] = {
        ...(updated[t.id] || { timeIn: '07:45 AM', timeOut: '01:30 PM', remarks: '' }),
        status
      };
    });
    setLocalAttendance(updated);
  };

  const handleClearDailyAll = () => {
    const updated = { ...localAttendance };
    visibleTeachers.forEach(t => {
      if (updated[t.id]) {
        updated[t.id] = {
          ...updated[t.id],
          status: undefined
        };
      }
    });
    setLocalAttendance(updated);
  };

  const handleSaveDaily = () => {
    const markedTeachers = visibleTeachers.filter(t => localAttendance[t.id]?.status);
    const unmarkedTeachers = visibleTeachers.filter(t => !localAttendance[t.id]?.status);

    if (markedTeachers.length === 0) {
      if (!window.confirm('No staff attendance has been marked (ڪنهن به اسٽاف جي حاضري ناهي لڳل). Do you want to clear/save zero records for this date?')) {
        return;
      }
    } else if (unmarkedTeachers.length > 0) {
      const proceed = window.confirm(
        `Notice: ${unmarkedTeachers.length} staff member(s) are still unmarked (غير اندراج شدہ).\n\nOnly the ${markedTeachers.length} explicitly marked staff members will be saved. Continue?`
      );
      if (!proceed) return;
    }

    const normSelectedDate = normalizeDateString(selectedDate);
    const otherRecords = attendance.filter(a => normalizeDateString(a.date) !== normSelectedDate);
    const newRecords: TeacherAttendance[] = markedTeachers.map(t => ({
      id: `t-att-${normSelectedDate}-${t.id}`,
      date: normSelectedDate,
      teacherId: t.id,
      status: localAttendance[t.id].status!,
      timeIn: localAttendance[t.id]?.timeIn || '07:45 AM',
      timeOut: localAttendance[t.id]?.timeOut || '01:30 PM',
      remarks: localAttendance[t.id]?.remarks || ''
    }));

    onSaveAttendance([...otherRecords, ...newRecords]);
    alert(`Staff Attendance for ${selectedDate} saved successfully! (${markedTeachers.length} marked)`);
  };

  // Toggle individual day cell for a teacher in the monthly register
  const handleToggleMonthlyCell = (teacherId: string, day: number) => {
    const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const key = `${dateStr}_${teacherId}`;
    const currentStatus = monthlyGrid[key];

    // Cycle: Unmarked -> Present -> Absent -> Leave -> Unmarked
    let nextStatus: AttendanceStatus | undefined = 'Present';
    if (!currentStatus) nextStatus = 'Present';
    else if (currentStatus === 'Present') nextStatus = 'Absent';
    else if (currentStatus === 'Absent') nextStatus = 'Leave';
    else if (currentStatus === 'Leave') nextStatus = undefined;
    else nextStatus = 'Present';

    setMonthlyGrid(prev => {
      const next = { ...prev };
      if (nextStatus) {
        next[key] = nextStatus;
      } else {
        delete next[key];
      }
      return next;
    });
  };

  // Bulk mark whole month present
  const handleMarkMonthAllPresent = () => {
    const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    const updated = { ...monthlyGrid };
    activeTeachers.forEach(t => {
      daysArray.forEach(day => {
        const dateStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
        const dayType = getDayType(day);
        if (!dayType.isHoliday) {
          updated[`${dateStr}_${t.id}`] = 'Present';
        }
      });
    });
    setMonthlyGrid(updated);
  };

  // Save full monthly register records
  const handleSaveMonthlyRegister = () => {
    const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    const otherRecords = attendance.filter(a => !normalizeDateString(a.date).startsWith(monthPrefix));
    const newMonthRecords: TeacherAttendance[] = [];

    activeTeachers.forEach(t => {
      daysArray.forEach(day => {
        const dateStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
        const dayType = getDayType(day);
        if (!dayType.isHoliday) {
          const key = `${dateStr}_${t.id}`;
          const status = monthlyGrid[key];
          if (status) {
            newMonthRecords.push({
              id: `t-att-${dateStr}-${t.id}`,
              date: dateStr,
              teacherId: t.id,
              status,
              timeIn: '07:45 AM',
              timeOut: '01:30 PM'
            });
          }
        }
      });
    });

    onSaveAttendance([...otherRecords, ...newMonthRecords]);
    alert(`Complete Monthly Attendance Register for ${selectedMonth}/${selectedYear} saved successfully!`);
  };

  const presentCount = Object.values(localAttendance).filter((v: any) => v?.status === 'Present' || v?.status === 'Late').length;
  const absentCount = Object.values(localAttendance).filter((v: any) => v?.status === 'Absent').length;
  const leaveCount = Object.values(localAttendance).filter((v: any) => v?.status === 'Leave').length;
  const unmarkedCount = visibleTeachers.filter(t => !localAttendance[t.id]?.status).length;

  return (
    <div className="space-y-6">
      {/* Top Attendance Mode Selector (Student vs Staff) */}
      <div className="no-print flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-300">
        {onNavigateTab && (
          <button
            onClick={() => onNavigateTab('attendance')}
            className="flex-1 min-w-[200px] flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs border border-slate-300 hover:border-slate-400 shadow-2xs transition-all cursor-pointer"
          >
            <Calendar size={16} className="text-blue-600" />
            <span>Student Attendance Register (حاضري شاگردن)</span>
          </button>
        )}
        <button
          className="flex-1 min-w-[200px] flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-blue-600 text-white font-bold text-xs shadow-xs border border-blue-700 transition-all cursor-pointer"
        >
          <Clock size={16} />
          <span>Staff / Teacher Attendance Register (عملي جي حاضري)</span>
        </button>
      </div>

      {/* Holiday Save Toast */}
      {holidayFeedbackMsg && (
        <div className="no-print bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{holidayFeedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setHolidayFeedbackMsg(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Header */}
      <div className="no-print bg-white border border-slate-200 p-6 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Clock className="text-blue-600" size={22} />
            Staff & Faculty Muster Roll Register
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Government muster roll with fitted vertical signatures for Present & bold vertical ABSENT for Absent entries.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsQrModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
            title="Scan Staff / Teacher ID Card QR for instant offline attendance"
          >
            <QrCode size={16} />
            <span>📷 Scan ID Card QR (حاضري اسڪينر)</span>
          </button>

          <button
            onClick={() => setViewMode(viewMode === 'daily' ? 'monthly' : 'daily')}
            className={`px-3.5 py-2 rounded-lg font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'monthly'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <FileSpreadsheet size={15} />
            <span>{viewMode === 'daily' ? 'Monthly Register View' : 'Daily Marking View'}</span>
          </button>
          <button
            onClick={() => triggerPrint(viewMode === 'monthly' ? 'landscape' : 'portrait')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors cursor-pointer"
          >
            <Printer size={15} />
            <span>Print Register</span>
          </button>
        </div>
      </div>

      {/* Staff Category Tabs (Teaching vs Non-Teaching) */}
      <div className="no-print flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          <span>All Faculty & Staff (سڀ اسٽاف)</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200 text-slate-800 font-mono font-bold">
            {activeTeachers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedCategory('Teaching')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            selectedCategory === 'Teaching'
              ? 'bg-emerald-600 text-white shadow-2xs'
              : 'text-emerald-800 hover:bg-emerald-100/80'
          }`}
        >
          <span>Teaching Staff (تدريسي اسٽاف)</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${selectedCategory === 'Teaching' ? 'bg-emerald-700 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
            {teachingStaffCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedCategory('Non-Teaching')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            selectedCategory === 'Non-Teaching'
              ? 'bg-purple-600 text-white shadow-2xs'
              : 'text-purple-800 hover:bg-purple-100/80'
          }`}
        >
          <span>Non-Teaching Staff (غير تدريسي اسٽاف)</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${selectedCategory === 'Non-Teaching' ? 'bg-purple-700 text-white' : 'bg-purple-100 text-purple-800'}`}>
            {nonTeachingStaffCount}
          </span>
        </button>
      </div>

      {/* Date or Month/Year Selectors */}
      <div className="no-print bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          {viewMode === 'daily' ? (
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Attendance Date:</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-mono font-semibold"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Select Month:</label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="bg-slate-50 border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-semibold cursor-pointer"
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
                  className="bg-slate-50 border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-mono font-semibold cursor-pointer"
                >
                  {[2025, 2026, 2027, 2028].map(yr => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        {viewMode === 'monthly' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleMarkMonthAllPresent}
              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Set all working days to Present with fitted signatures"
            >
              <CheckCheck size={14} className="text-emerald-600" />
              <span>Mark All Month Present</span>
            </button>
            <button
              onClick={handleSaveMonthlyRegister}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Save size={14} />
              <span>Save Monthly Register</span>
            </button>
          </div>
        )}

        {viewMode === 'daily' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleMarkDailyAll('Present')}
              className="py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Mark All Present (سڀ اسٽاف حاضر)"
            >
              <CheckCheck size={14} className="text-emerald-600" />
              <span>All Present (سڀ حاضر)</span>
            </button>
            <button
              type="button"
              onClick={() => handleMarkDailyAll('Absent')}
              className="py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Mark All Absent (سڀ غيرحاضر)"
            >
              <XCircle size={14} className="text-rose-600" />
              <span>All Absent (سڀ غيرحاضر)</span>
            </button>
            <button
              type="button"
              onClick={() => handleMarkDailyAll('Leave')}
              className="py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Mark All Leave (سڀ رخصت / موڪل)"
            >
              <Clock size={14} className="text-amber-600" />
              <span>All Leave (سڀ موڪل)</span>
            </button>
            <button
              type="button"
              onClick={handleClearDailyAll}
              className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Clear / Unmark All (سڀ خالي / غير اندراج)"
            >
              <RotateCcw size={14} className="text-slate-500" />
              <span>Clear All (سڀ خالي ڪريو)</span>
            </button>
          </div>
        )}
      </div>

      {/* Manual Custom Holiday Manager */}
      {viewMode === 'monthly' && (
        <div className="no-print bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <CalendarCheck2 size={16} className="text-blue-600" />
                <h4 className="font-bold text-xs text-slate-900 uppercase">
                  Staff Gazetted Public Holidays & Official Closures Manager (Sunday کانسواءِ عام موڪلون)
                </h4>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Add gazetted holidays or official school closures. Days will be marked as <strong>'HOL'</strong> in the table and detailed in the official schedule box below the register before signatures.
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

      {/* Roster Sheet */}
      {viewMode === 'daily' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 no-print">
          <div className="bg-white border border-slate-200 p-3.5 rounded-xl shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[10px] text-slate-500 font-semibold uppercase">Total Faculty</p>
              <p className="text-xl font-bold text-slate-900 mt-0.5">{visibleTeachers.length}</p>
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

      {viewMode === 'daily' ? (
        <div className="printable-area bg-white text-slate-900 rounded-xl overflow-hidden shadow-xs border border-slate-200">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                {settings.schoolName} — Faculty Daily Attendance & Signature Register
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Date: <strong className="font-mono">{selectedDate}</strong> • Present: <strong className="text-emerald-600">{presentCount}/{activeTeachers.length}</strong>
              </p>
            </div>
            <span className="text-xs font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-lg">
              DUTY ON: {presentCount} STAFF
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse border border-slate-300">
              <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-2.5 px-3 border border-slate-300 w-16">P#</th>
                  <th className="py-2.5 px-4 border border-slate-300 min-w-48">Staff Member & Designation</th>
                  <th className="py-2.5 px-3 border border-slate-300 w-28">Time In</th>
                  <th className="py-2.5 px-3 border border-slate-300 w-28">Time Out</th>
                  <th className="py-2.5 px-4 border border-slate-300 text-center min-w-48">Signature / Status</th>
                  <th className="py-2.5 px-3 border border-slate-300 min-w-44">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleTeachers.map((teacher) => {
                  const current = localAttendance[teacher.id] || { status: undefined, timeIn: '07:45 AM', timeOut: '01:30 PM', remarks: '' };
                  const teacherCat = getStaffCategory(teacher);
                  return (
                    <tr key={teacher.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-700 border border-slate-300">
                        P#{teacher.personalNo}
                      </td>
                      <td className="py-2.5 px-4 border border-slate-300">
                        <p className="font-semibold text-slate-900">{teacher.name}</p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] text-slate-500 font-medium">{teacher.designation} (BPS-{teacher.bpsGrade})</span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${
                            teacherCat === 'Teaching' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-purple-50 text-purple-800 border-purple-200'
                          }`}>
                            {teacherCat}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 border border-slate-300">
                        <input
                          type="text"
                          value={current.timeIn}
                          onChange={(e) => handleUpdate(teacher.id, 'timeIn', e.target.value)}
                          className="w-24 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono text-center no-print focus:ring-2 focus:ring-blue-500"
                        />
                        <span className="print-only font-mono">{current.timeIn}</span>
                      </td>
                      <td className="py-2.5 px-3 border border-slate-300">
                        <input
                          type="text"
                          value={current.timeOut}
                          onChange={(e) => handleUpdate(teacher.id, 'timeOut', e.target.value)}
                          className="w-24 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono text-center no-print focus:ring-2 focus:ring-blue-500"
                        />
                        <span className="print-only font-mono">{current.timeOut}</span>
                      </td>
                      <td className="py-2.5 px-3 text-center border border-slate-300">
                        {/* Live Signature / Status Preview */}
                        <div className="flex flex-col items-center gap-1.5">
                          <TeacherSignatureStampCell
                            teacher={teacher}
                            status={current.status}
                            settings={settings}
                            variant="daily-badge"
                          />

                          {/* Quick Change Action Buttons */}
                          <div className="inline-flex items-center gap-1 no-print mt-0.5">
                            {(['Present', 'Absent', 'Leave', 'Late'] as AttendanceStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => handleUpdate(teacher.id, 'status', st)}
                                className={`px-2 py-0.5 rounded text-[9.5px] font-bold transition-all cursor-pointer ${
                                  current.status === st
                                    ? st === 'Present'
                                      ? 'bg-emerald-600 text-white shadow-2xs'
                                      : st === 'Absent'
                                      ? 'bg-rose-600 text-white shadow-2xs'
                                      : st === 'Leave'
                                      ? 'bg-amber-600 text-white shadow-2xs'
                                      : 'bg-blue-600 text-white shadow-2xs'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                            {current.status && (
                              <button
                                type="button"
                                onClick={() => handleUpdate(teacher.id, 'status', current.status)}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Clear / Unmark (اڻ لڳل ڪريو)"
                              >
                                <X size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 border border-slate-300">
                        <input
                          type="text"
                          placeholder="Duty / Invigilation / Leave Type"
                          value={current.remarks}
                          onChange={(e) => handleUpdate(teacher.id, 'remarks', e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs no-print focus:ring-2 focus:ring-blue-500"
                        />
                        <span className="print-only text-[11px]">{current.remarks}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="no-print p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
            <button
              onClick={handleSaveDaily}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <Save size={15} />
              <span>Save Staff Attendance</span>
            </button>
          </div>
        </div>
      ) : (
        /* Monthly Calendar Register Matrix View (Teachers) - Streamlined, Edge-to-Edge Print Layout */
        <div
          className="printable-area landscape-print teacher-attendance-print-container bg-white text-slate-900 rounded-xl p-4 sm:p-6 print:p-0 shadow-xs border border-slate-200 relative"
          data-print-mode="landscape"
        >
          {/* Interactive Draggable Signature & Stamp Overlay with Real Ink Blend */}
          <DraggableSignatureStampOverlay
            settings={settings}
            defaultSigPos={{ x: 76, y: 92, width: 130 }}
            defaultStampPos={{ x: 58, y: 90, width: 90 }}
          />

          {/* Institutional School Header */}
          <SchoolHeader
            settings={settings}
            title={`STAFF MONTHLY ATTENDANCE MUSTER ROLL (${selectedMonth}/${selectedYear})`}
            sindhiTitle="استادن ۽ عملي جو ماھوار سرڪاري حاضري رجسٽر (دستخط گوشوارو)"
            logoSize={84}
            variant="compact"
          />

          {/* Meta Info Bar (Non-repeating document subheader) */}
          <div className="flex flex-wrap items-center justify-between mt-2.5 pb-2 border-b border-slate-200 text-xs gap-2">
            <span className="font-semibold text-slate-700 flex flex-wrap items-center gap-2">
              <span>
                Total Calendar Days in Month: <strong className="font-mono text-blue-600">{daysInMonth} Days</strong> • Total Faculty: <strong className="font-mono text-slate-900">{activeTeachers.length}</strong>
              </span>
              <span className="font-mono font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                Staff Rate: {staffMonthlySummary.rate !== null ? `${staffMonthlySummary.rate}% (${staffMonthlySummary.totalPresent}/${staffMonthlySummary.totalWorkingSlots})` : 'No Entries'}
              </span>
            </span>
            <div className="flex items-center gap-4 text-[11px]">
              <span className="flex items-center gap-1 text-slate-600">
                <span className="inline-block w-3.5 h-3.5 bg-emerald-50 border border-emerald-300 rounded text-[9px] text-center font-serif text-blue-900 italic font-bold">✍</span>
                <strong>Present:</strong> Teacher Signature (دستخط)
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <span className="inline-block px-1 bg-rose-100 border border-rose-300 rounded text-[8px] font-black text-rose-700">ABSENT</span>
                <strong>Absent:</strong> Vertical Red Ink (غير حاضر)
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <span className="inline-block px-1.5 py-0.2 bg-amber-100 border border-amber-300 rounded text-[9px] font-black text-amber-900">OFF</span>
                <span>Sunday (آچر)</span>
              </span>
            </div>
          </div>

          {/* Muster Roll Table */}
          <div className="overflow-x-auto print:overflow-visible mt-2">
            <table className="w-full text-[9px] print:text-[8.5px] border-collapse border border-slate-400 text-center font-mono">
              <thead className="bg-slate-100 text-slate-800 font-bold uppercase">
                {/* Document Banner - Automatically repeats at the top of every printed page! */}
                <tr className="bg-slate-900 text-white text-[9.5px] print:text-[9px]">
                  <th colSpan={daysArray.length + 5} className="py-1 px-2 text-center font-bold tracking-wider">
                    <div className="flex items-center justify-between">
                      <span className="font-serif font-black uppercase text-amber-300 text-left">
                        {settings.schoolName}
                      </span>
                      <span className="font-sans font-bold">
                        STAFF MONTHLY ATTENDANCE MUSTER ROLL • {selectedMonth}/{selectedYear} • SEMIS: {settings.semisCode}
                      </span>
                      <span className="text-right text-[8.5px] text-slate-300 font-normal">
                        Faculty: {activeTeachers.length} • Month: {selectedMonth}/{selectedYear}
                      </span>
                    </div>
                  </th>
                </tr>
                {/* Column Headers */}
                <tr className="bg-slate-100 text-slate-900 font-bold">
                  <th className="border border-slate-400 p-0.5 w-8 text-[8.5px]">P#</th>
                  <th className="border border-slate-400 p-1 text-left min-w-[110px] max-w-[130px] text-[9px] font-sans">Staff Name & Designation</th>
                  {daysArray.map((day) => {
                    const dayInfo = getDayType(day);
                    const shortDay = getDayShortName(day);
                    return (
                      <th
                        key={day}
                        className={`border border-slate-400 p-0.5 w-[22px] min-w-[21px] max-w-[23px] text-center text-[8.5px] ${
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
                  <th className="border border-slate-400 p-0.5 bg-slate-200 w-8 font-bold text-emerald-800 text-[8px] text-center">P</th>
                  <th className="border border-slate-400 p-0.5 bg-slate-200 w-8 font-black text-rose-800 text-[8px] text-center">A</th>
                  <th className="border border-slate-400 p-0.5 bg-slate-200 w-8 font-black text-amber-800 text-[8px] text-center">L</th>
                  <th className="border border-slate-400 p-0.5 bg-slate-200 w-9 font-bold text-blue-900 text-[8px] text-center">%</th>
                </tr>
              </thead>
              <tbody>
                {visibleTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={daysArray.length + 6} className="border border-slate-400 p-8 text-center text-slate-500 font-sans text-xs">
                      No active staff found for the selected category ({selectedCategory}).
                    </td>
                  </tr>
                ) : (
                  visibleTeachers.map((t) => {
                    let presentCount = 0;
                    let absentCount = 0;
                    let leaveCount = 0;
                    let workingDays = 0;

                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition-colors h-[40px]">
                        <td className="border border-slate-400 p-0.5 font-bold text-slate-800 bg-slate-50/50 text-[8.5px]">
                          P#{t.personalNo}
                        </td>
                        <td className="border border-slate-400 p-1 text-left font-semibold text-slate-900 font-sans truncate max-w-[130px]">
                          <div className="font-bold text-[10px] leading-tight truncate">{t.name}</div>
                          <div className="text-[7.5px] text-slate-500 font-medium truncate">{t.designation} (BPS-{t.bpsGrade})</div>
                        </td>

                        {daysArray.map((day) => {
                          const dayInfo = getDayType(day);
                          if (dayInfo.isHoliday) {
                            const isSun = dayInfo.isSunday;
                            return (
                              <td
                                key={day}
                                className={`border border-slate-400 p-0 text-center align-middle w-[21px] min-w-[20px] max-w-[22px] font-black text-[9px] print:text-[8px] ${
                                  isSun
                                    ? 'bg-amber-100/70 text-amber-950 italic'
                                    : 'bg-rose-100/70 text-rose-950 font-bold'
                                }`}
                                title={dayInfo.label || (isSun ? 'Sunday' : 'Public Holiday')}
                              >
                                {isSun ? 'OFF' : 'HOL'}
                              </td>
                            );
                          }

                          const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                          const isWithinCutoff = Boolean(monthlyCutoffDate && dateStr <= monthlyCutoffDate);
                          if (isWithinCutoff) {
                            workingDays++;
                          }
                          const key = `${dateStr}_${t.id}`;
                          const status = monthlyGrid[key];

                          if (isWithinCutoff) {
                            if (status === 'Present' || status === 'Late') {
                              presentCount++;
                            } else if (status === 'Absent') {
                              absentCount++;
                            } else if (status === 'Leave') {
                              leaveCount++;
                            }
                          }

                          return (
                            <td
                              key={day}
                              className="border border-slate-400 p-0 w-[21px] min-w-[20px] max-w-[22px] h-[40px] text-center overflow-hidden align-middle"
                            >
                              <TeacherSignatureStampCell
                                teacher={t}
                                status={status}
                                settings={settings}
                                variant="monthly-cell"
                                interactive={true}
                                onClick={() => handleToggleMonthlyCell(t.id, day)}
                              />
                            </td>
                          );
                        })}

                        <td className="border border-slate-400 p-0.5 font-bold text-emerald-800 bg-emerald-50/40 text-[9px] text-center">
                          {presentCount}
                        </td>
                        <td className="border border-slate-400 p-0.5 font-black text-rose-700 bg-rose-100/50 text-[9.5px] text-center">
                          {absentCount}
                        </td>
                        <td className="border border-slate-400 p-0.5 font-black text-amber-800 bg-amber-100/50 text-[9.5px] text-center">
                          {leaveCount}
                        </td>
                        <td
                          className="border border-slate-400 p-0.5 font-bold text-blue-900 bg-slate-100 text-[9px] text-center"
                          title={`${presentCount} / ${workingDays} working days`}
                        >
                          {workingDays > 0 ? `${Math.round((presentCount / workingDays) * 100)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Public Holidays & Official Closures Details (Sunday ky elawa) */}
          <PublicHolidaysRegisterList
            monthHolidays={monthNonSundayHolidays}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            variant="teacher"
          />

          {/* Certification & Official Signatures with Dedicated Stamp Space */}
          <div className="mt-4 pt-3 border-t border-slate-300 space-y-4 break-inside-avoid print:mt-3 print:pt-2">
            <div className="bg-slate-50 px-3 py-1.5 rounded border border-slate-200 text-[10px] text-slate-700 flex items-center justify-between">
              <div>
                <span className="font-bold text-slate-900">Certificate:</span> Certified that all entries above reflect genuine faculty muster roll attendance under Sindh Civil Servants & SELD service rules.
              </div>
              <div className="text-[9px] text-slate-500 font-mono hidden sm:block">
                GBELS Official Muster Roll
              </div>
            </div>

            {/* Signature & Stamp Boxes */}
            <div className="pt-8 sm:pt-10 print:pt-10 grid grid-cols-3 gap-8 items-end text-center">
              {/* Senior Teacher / Shift Incharge */}
              <div className="flex flex-col items-center">
                <div className="h-12 w-full flex items-end justify-center mb-1">
                  <span className="text-[9px] text-slate-400 font-mono italic print:hidden opacity-50">
                    [ Verified by Senior Teacher ]
                  </span>
                </div>
                <div className="w-full max-w-[210px] border-b-2 border-slate-700 mb-1"></div>
                <span className="font-bold text-[10.5px] text-slate-900 uppercase tracking-wide">
                  Senior Teacher / Incharge
                </span>
                <span className="text-[9px] text-slate-600 font-serif">
                  دستخط سينئر استاد / انچارج
                </span>
              </div>

              {/* DDO */}
              <div className="flex flex-col items-center">
                <div className="h-12 w-full flex items-end justify-center mb-1">
                  <span className="text-[9px] text-slate-400 font-mono italic print:hidden opacity-50">
                    [ Drawing & Disbursing Officer ]
                  </span>
                </div>
                <div className="w-full max-w-[210px] border-b-2 border-slate-700 mb-1"></div>
                <span className="font-bold text-[10.5px] text-slate-900 uppercase tracking-wide">
                  Drawing & Disbursing Officer (DDO)
                </span>
                <span className="text-[9px] text-slate-600 font-serif">
                  دستخط ڊي ڊي او (DDO)
                </span>
              </div>

              {/* Headmaster / Principal & Stamp */}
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
                  دستخط هيڊماستر ۽ اسڪول مهر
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
        studentAttendance={studentAttendance}
        teacherAttendance={attendance}
        onSaveStudentAttendance={onSaveStudentAttendance || (() => {})}
        onSaveTeacherAttendance={onSaveAttendance}
        settings={settings}
        defaultMode="teachers"
      />
    </div>
  );
};

