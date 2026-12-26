import React, { useState, useMemo, useEffect } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Edit3,
  Printer,
  RotateCcw,
  Search,
  CalendarCheck2,
  CheckCircle2,
  X
} from 'lucide-react';
import { InstitutionalSettings } from '../types';
import { triggerPrint } from '../lib/utils';
import { SchoolHeader } from '../components/SchoolHeader';
import {
  HolidayEntry,
  HolidaysMap,
  HOLIDAYS_UPDATED_EVENT,
  getStoredHolidays,
  upsertHolidays,
  removeHolidayByDate,
  resetDefaultHolidays,
  normalizeDateString,
  getHolidayDetailsForDate
} from '../lib/holidays';
import {
  formatLocalYMD,
  getAcademicYearForDate,
  getAcademicYearBounds
} from '../lib/attendanceStats';

interface SchoolCalendarViewProps {
  settings: InstitutionalSettings;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEK_COLUMNS = [
  { label: 'Mon', full: 'Monday' },
  { label: 'Tue', full: 'Tuesday' },
  { label: 'Wed', full: 'Wednesday' },
  { label: 'Thu', full: 'Thursday' },
  { label: 'Fri', full: 'Friday' },
  { label: 'Sat', full: 'Saturday' },
  { label: 'Sun', full: 'Sunday' }
];

const CATEGORIES: Array<HolidayEntry['category']> = [
  'Local / School Holiday',
  'Gazetted Public Holiday',
  'Sindh Provincial Holiday',
  'Religious Holiday',
  'Educational Closure'
];

export const SchoolCalendarView: React.FC<SchoolCalendarViewProps> = ({ settings }) => {
  const now = new Date();
  const todayStr = formatLocalYMD(now);

  const [viewYear, setViewYear] = useState<number>(now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(now.getMonth() + 1); // 1-12
  const [holidays, setHolidays] = useState<HolidaysMap>(() => getStoredHolidays());

  // Selected date & editor state
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [sindhiTitle, setSindhiTitle] = useState<string>('');
  const [category, setCategory] = useState<HolidayEntry['category']>('Local / School Holiday');
  const [notificationRef, setNotificationRef] = useState<string>('');
  const [details, setDetails] = useState<string>('');

  // List filters
  const [listScope, setListScope] = useState<'month' | 'academic_year' | 'all'>('academic_year');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [confirmRestoreDefaults, setConfirmRestoreDefaults] = useState<boolean>(false);
  const [autoSendHolidaySms, setAutoSendHolidaySms] = useState<boolean>(true);

  useEffect(() => {
    const syncHolidays = () => setHolidays(getStoredHolidays());
    window.addEventListener(HOLIDAYS_UPDATED_EVENT, syncHolidays);
    window.addEventListener('storage', syncHolidays);
    return () => {
      window.removeEventListener(HOLIDAYS_UPDATED_EVENT, syncHolidays);
      window.removeEventListener('storage', syncHolidays);
    };
  }, []);

  // Load selected date's existing holiday into editor when clicked
  const loadDateIntoForm = (dateStr: string) => {
    const norm = normalizeDateString(dateStr);
    setSelectedDate(norm);
    setEndDate('');
    const existing = holidays[norm];
    if (existing) {
      if (typeof existing === 'string') {
        setTitle(existing);
        setSindhiTitle('');
        setCategory('Local / School Holiday');
        setNotificationRef('');
        setDetails('');
      } else {
        setTitle(existing.title || '');
        setSindhiTitle(existing.sindhiTitle || '');
        setCategory(existing.category || 'Gazetted Public Holiday');
        setNotificationRef(existing.notificationRef || '');
        setDetails(existing.details || '');
      }
    } else {
      setTitle('');
      setSindhiTitle('');
      setCategory('Local / School Holiday');
      setNotificationRef('');
      setDetails('');
    }
  };

  const academicStartYear = useMemo(() => {
    const monthStr = `${viewYear}-${String(viewMonth).padStart(2, '0')}-01`;
    return getAcademicYearForDate(monthStr);
  }, [viewYear, viewMonth]);

  const academicBounds = useMemo(() => getAcademicYearBounds(academicStartYear), [academicStartYear]);

  // Calendar grid (Mon -> Sun) for viewYear/viewMonth
  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
    const firstDayDow = new Date(viewYear, viewMonth - 1, 1).getDay(); // 0=Sun..6=Sat
    const leadingBlanks = firstDayDow === 0 ? 6 : firstDayDow - 1; // Monday-first offset

    const cells: Array<{
      day: number | null;
      dateStr: string;
      isSunday: boolean;
      isToday: boolean;
      holiday?: HolidayEntry | null;
    }> = [];

    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ day: null, dateStr: `blank-pre-${i}`, isSunday: false, isToday: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(viewYear, viewMonth - 1, d).getDay();
      const raw = holidays[dateStr];
      const holidayObj: HolidayEntry | null = raw
        ? typeof raw === 'string'
          ? { date: dateStr, title: raw, category: 'Local / School Holiday' }
          : { ...raw, date: dateStr }
        : null;
      cells.push({
        day: d,
        dateStr,
        isSunday: dow === 0,
        isToday: dateStr === todayStr,
        holiday: holidayObj
      });
    }

    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateStr: `blank-post-${cells.length}`, isSunday: false, isToday: false });
    }

    return cells;
  }, [viewYear, viewMonth, holidays, todayStr]);

  // Month stats (working days vs Sundays vs holidays)
  const monthSummary = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
    let workingDays = 0;
    let sundays = 0;
    let schoolHolidays = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const info = getHolidayDetailsForDate(dateStr, holidays);
      if (info.isCustomHoliday) schoolHolidays++;
      if (info.isSunday) sundays++;
      if (!info.isHoliday) workingDays++;
    }

    return { daysInMonth, workingDays, sundays, schoolHolidays };
  }, [viewYear, viewMonth, holidays]);

  // Academic Year stats (1st Apr -> 1st Apr)
  const academicYearSummary = useMemo(() => {
    const [sy, sm, sd] = academicBounds.startStr.split('-').map(Number);
    const [ey, em, ed] = academicBounds.endStr.split('-').map(Number);
    const startObj = new Date(sy, sm - 1, sd);
    const endObj = new Date(ey, em - 1, ed);
    let workingDays = 0;
    let totalDays = 0;
    let sundays = 0;
    let customHolidaysCount = 0;

    for (let cur = new Date(startObj); cur <= endObj; cur.setDate(cur.getDate() + 1)) {
      totalDays++;
      const dStr = formatLocalYMD(cur);
      const info = getHolidayDetailsForDate(dStr, holidays);
      if (info.isCustomHoliday) customHolidaysCount++;
      if (info.isSunday) sundays++;
      if (!info.isHoliday) workingDays++;
    }
    return { totalDays, workingDays, sundays, customHolidaysCount };
  }, [academicBounds, holidays]);

  // Filtered Holiday List
  const holidayList = useMemo(() => {
    const monthPrefix = `${viewYear}-${String(viewMonth).padStart(2, '0')}-`;
    const q = searchQuery.trim().toLowerCase();

    const entries = Object.entries(holidays) as Array<[string, string | HolidayEntry | undefined]>;
    const items = entries
      .filter((entry): entry is [string, string | HolidayEntry] => Boolean(entry[1]))
      .map(([rawKey, val]) => {
        const dateKey = normalizeDateString(rawKey);
        const detail = getHolidayDetailsForDate(dateKey, holidays);
        const entry: HolidayEntry =
          typeof val === 'string'
            ? { date: dateKey, title: val, category: 'Local / School Holiday' }
            : { ...(val as HolidayEntry), date: dateKey };
        return {
          ...entry,
          dayName: detail.dayName,
          sindhiDayName: detail.sindhiDayName,
          isSunday: detail.isSunday
        };
      })
      .filter(item => {
        if (listScope === 'month' && !item.date.startsWith(monthPrefix)) return false;
        if (
          listScope === 'academic_year' &&
          (item.date < academicBounds.startStr || item.date > academicBounds.endStr)
        ) {
          return false;
        }
        if (!q) return true;
        return (
          item.date.includes(q) ||
          (item.title || '').toLowerCase().includes(q) ||
          (item.sindhiTitle || '').toLowerCase().includes(q) ||
          (item.details || '').toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    return items;
  }, [holidays, viewYear, viewMonth, listScope, academicBounds, searchQuery]);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedbackMsg({ text, type });
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handleSaveHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    const startNorm = normalizeDateString(selectedDate);
    if (!startNorm) {
      showToast('Please select a valid date.', 'error');
      return;
    }
    if (!title.trim()) {
      showToast('Please enter holiday title / reason (مهرباني ڪري موڪل جو عنوان لکو).', 'error');
      return;
    }

    const endNorm = endDate ? normalizeDateString(endDate) : startNorm;
    if (endNorm < startNorm) {
      showToast('End date cannot be earlier than start date.', 'error');
      return;
    }

    const [sy, sm, sd] = startNorm.split('-').map(Number);
    const [ey, em, ed] = endNorm.split('-').map(Number);
    const startObj = new Date(sy, sm - 1, sd);
    const endObj = new Date(ey, em - 1, ed);

    const diffDays = Math.round((endObj.getTime() - startObj.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    if (diffDays > 120) {
      showToast('Please select a range of 120 days or fewer at one time.', 'error');
      return;
    }

    const newEntries: HolidayEntry[] = [];
    for (let cur = new Date(startObj); cur <= endObj; cur.setDate(cur.getDate() + 1)) {
      const dStr = formatLocalYMD(cur);
      newEntries.push({
        date: dStr,
        title: title.trim(),
        sindhiTitle: sindhiTitle.trim() || undefined,
        category: category || 'Local / School Holiday',
        notificationRef: notificationRef.trim() || undefined,
        details: details.trim() || undefined
      });
    }

    const updated = upsertHolidays(newEntries);
    setHolidays(updated);
    setViewYear(sy);
    setViewMonth(sm);
    setEndDate('');

    if (autoSendHolidaySms && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('gbels-vacation-sms-trigger', {
          detail: {
            startDate: startNorm,
            endDate: endNorm,
            title: title.trim(),
            sindhiTitle: sindhiTitle.trim() || undefined,
            details: details.trim() || undefined
          }
        })
      );
    }

    showToast(
      newEntries.length > 1
        ? `${newEntries.length} holiday days saved (${startNorm} to ${endNorm})${autoSendHolidaySms ? ' & Sindhi Vacation SMS triggered!' : '.'}`
        : `Holiday "${title.trim()}" saved on ${startNorm}${autoSendHolidaySms ? ' & Sindhi Vacation SMS triggered!' : '.'}`
    );
  };

  const handleDeleteHoliday = (dateStr: string) => {
    const norm = normalizeDateString(dateStr);
    const updated = removeHolidayByDate(dateStr);
    setHolidays(updated);
    if (selectedDate === norm) {
      setTitle('');
      setSindhiTitle('');
      setNotificationRef('');
      setDetails('');
    }
    showToast(`Holiday permanently removed for ${norm}.`);
  };

  const handleResetDefaults = () => {
    const restored = resetDefaultHolidays();
    setHolidays(restored);
    setConfirmRestoreDefaults(false);
    showToast('Official Sindh & Pakistan public holidays restored.');
  };

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear(y => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear(y => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const todayHolidayInfo = getHolidayDetailsForDate(todayStr, holidays);
  const selectedDateInfo = getHolidayDetailsForDate(selectedDate, holidays);
  const isEditingExisting = Boolean(holidays[normalizeDateString(selectedDate)]);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays size={22} className="text-emerald-700" />
            <span>School Calendar & Holidays Register</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Fix school holidays, vacations, and Sindh Government gazetted closures with details. All saved holidays automatically sync with Attendance Rates and the Dashboard holiday notice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setViewYear(now.getFullYear());
              setViewMonth(now.getMonth() + 1);
              loadDateIntoForm(todayStr);
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Jump to Today
          </button>
          {confirmRestoreDefaults ? (
            <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-amber-900">Restore Govt. holidays?</span>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-2 py-1 rounded bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmRestoreDefaults(false)}
                className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmRestoreDefaults(true)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw size={14} />
              <span>Restore Govt. Defaults</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => triggerPrint('portrait')}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer size={14} />
            <span>Print Calendar</span>
          </button>
        </div>
      </div>

      {/* Feedback Toast */}
      {feedbackMsg && (
        <div
          className={`no-print px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between border ${
            feedbackMsg.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              size={16}
              className={`${feedbackMsg.type === 'error' ? 'text-rose-600' : 'text-emerald-600'} shrink-0`}
            />
            <span>{feedbackMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="p-1 cursor-pointer hover:opacity-75"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Academic Year & Month Summary Metrics (Tabular Numerals, Flat Surface) */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            {MONTH_NAMES[viewMonth - 1]} {viewYear} Working Days
          </p>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
            {monthSummary.workingDays}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Out of {monthSummary.daysInMonth} days
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            Month Holidays & Sundays
          </p>
          <p className="text-2xl font-bold text-rose-700 font-mono tabular-nums mt-1">
            {monthSummary.schoolHolidays + monthSummary.sundays}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {monthSummary.schoolHolidays} Holiday · {monthSummary.sundays} Sundays
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            Academic Year ({academicStartYear}–{String(academicStartYear + 1).slice(-2)})
          </p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {academicYearSummary.workingDays} Working
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {academicBounds.label}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Today Status ({todayStr})</p>
          <p className={`text-lg font-bold mt-1 truncate ${todayHolidayInfo.isHoliday ? 'text-rose-700' : 'text-emerald-700'}`}>
            {todayHolidayInfo.isHoliday ? todayHolidayInfo.title : 'School Working Day'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {todayHolidayInfo.dayName} · {todayHolidayInfo.sindhiDayName}
          </p>
        </div>
      </div>

      {/* Main Split Workspace: Interactive Calendar Grid + Fix Holiday Editor */}
      <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 Cols: Monthly Calendar Grid */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Month Navigation Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft size={16} />
              </button>

              <div className="flex items-center gap-2">
                <select
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-900 focus:outline-none"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx + 1}>{m}</option>
                  ))}
                </select>
                <select
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono font-bold text-slate-900 focus:outline-none"
                >
                  {[2024, 2025, 2026, 2027, 2028, 2029].map(yr => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span>Click any date to fix or edit a holiday</span>
            </div>
          </div>

          {/* 7-Column Weekday Grid (Mon -> Sun) */}
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100/70">
            {WEEK_COLUMNS.map(col => (
              <div
                key={col.label}
                className={`py-2.5 px-2 text-center text-xs font-bold border-r last:border-r-0 border-slate-200 ${
                  col.label === 'Sun' ? 'text-amber-800 bg-amber-50/70' : 'text-slate-700'
                }`}
              >
                {col.label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {calendarCells.map((cell, idx) => {
              if (cell.day === null) {
                return (
                  <div
                    key={cell.dateStr || idx}
                    className="min-h-[88px] border-b border-r border-slate-200 bg-slate-50/60"
                  />
                );
              }

              const isSelected = cell.dateStr === normalizeDateString(selectedDate);
              const hasHoliday = Boolean(cell.holiday);

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => loadDateIntoForm(cell.dateStr)}
                  className={`min-h-[88px] p-2 border-b border-r border-slate-200 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 ring-2 ring-inset ring-emerald-600'
                      : hasHoliday
                      ? 'bg-rose-50/80 hover:bg-rose-100/80'
                      : cell.isSunday
                      ? 'bg-amber-50/70 hover:bg-amber-100/60'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-sm font-mono font-bold tabular-nums ${
                        cell.isToday
                          ? 'bg-slate-900 text-white px-1.5 py-0.5 rounded'
                          : hasHoliday
                          ? 'text-rose-800'
                          : cell.isSunday
                          ? 'text-amber-800'
                          : 'text-slate-900'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {cell.isToday && (
                      <span className="text-[10px] font-bold text-slate-900">Today</span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-0.5 w-full">
                    {hasHoliday && cell.holiday && (
                      <p className="text-[11px] font-bold text-rose-800 leading-tight line-clamp-2">
                        {cell.holiday.title}
                      </p>
                    )}
                    {!hasHoliday && cell.isSunday && (
                      <p className="text-[11px] font-semibold text-amber-800 leading-tight">
                        Sunday Off
                      </p>
                    )}
                    {hasHoliday && cell.holiday?.details && (
                      <p className="text-[10px] text-rose-700/85 truncate">
                        {cell.holiday.details}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 4 Cols: Fix / Edit Holiday Form */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CalendarCheck2 size={18} className="text-emerald-700" />
              <span>{isEditingExisting ? 'Edit School Holiday' : 'Fix New School Holiday'}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedDateInfo.dayName} ({selectedDateInfo.sindhiDayName}) · {selectedDate}
            </p>
          </div>

          <form onSubmit={handleSaveHoliday} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => loadDateIntoForm(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-mono font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  End Date (Optional Range)
                </label>
                <input
                  type="date"
                  value={endDate}
                  min={selectedDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-mono font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Holiday Title / Reason
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Winter Vacation / Rain Holiday / Eid"
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sindhi / Urdu Title (Optional)
              </label>
              <input
                type="text"
                dir="rtl"
                value={sindhiTitle}
                onChange={(e) => setSindhiTitle(e.target.value)}
                placeholder="مثال: سياري جون موڪلون / برساتي موڪل"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-sans text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as HolidayEntry['category'])}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:outline-none"
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notification / Order No.
                </label>
                <input
                  type="text"
                  value={notificationRef}
                  onChange={(e) => setNotificationRef(e.target.value)}
                  placeholder="e.g. SO(G)SELD/2026"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Holiday Details & Instructions (Dashboard Banner & Calendar)
              </label>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Write complete holiday details, reopening date, or official order description..."
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 cursor-pointer text-xs text-emerald-950 font-semibold">
              <input
                type="checkbox"
                checked={autoSendHolidaySms}
                onChange={e => setAutoSendHolidaySms(e.target.checked)}
                className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <span>Auto-send Sindhi Vacation/Holiday SMS to Parents (03491434794)</span>
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={15} />
                <span>{isEditingExisting ? 'Update Holiday' : 'Fix Holiday in Calendar'}</span>
              </button>

              {isEditingExisting && (
                <button
                  type="button"
                  onClick={() => handleDeleteHoliday(selectedDate)}
                  className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Official Holiday Schedule Table (Visible on Screen & Printable Area) */}
      <div className="printable-area bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="print-only">
          <SchoolHeader
            settings={settings}
            title={`SCHOOL HOLIDAYS & ACADEMIC CALENDAR (${academicBounds.label})`}
            sindhiTitle="اسڪول جي سالياني موڪلن ۽ سرڪاري ڪئلينڊر جو شيڊول"
            logoSize={70}
            variant="compact"
          />
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Fixed Holidays & Closures Schedule
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {listScope === 'academic_year'
                ? `Academic Session: ${academicBounds.label} (${holidayList.length} holidays)`
                : listScope === 'month'
                ? `Month: ${MONTH_NAMES[viewMonth - 1]} ${viewYear} (${holidayList.length} holidays)`
                : `All Stored Holidays (${holidayList.length} entries)`}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setListScope('month')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  listScope === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => setListScope('academic_year')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  listScope === 'academic_year' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Academic Year (1 Apr–1 Apr)
              </button>
              <button
                type="button"
                onClick={() => setListScope('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  listScope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Years
              </button>
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter holiday or details..."
                className="bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {holidayList.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50">
            <p className="text-sm font-semibold text-slate-700">No fixed holidays found in this filter range.</p>
            <p className="text-xs text-slate-500 mt-1">
              Click any date on the calendar above to fix a school holiday with details.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 w-28">Date</th>
                  <th className="py-2.5 px-3 w-32">Day</th>
                  <th className="py-2.5 px-3">Holiday Title & Sindhi Name</th>
                  <th className="py-2.5 px-3">Category & Order Ref</th>
                  <th className="py-2.5 px-3">Details</th>
                  <th className="no-print py-2.5 px-3 text-right w-24">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {holidayList.map(item => (
                  <tr
                    key={item.date}
                    className={`hover:bg-slate-50 transition-colors ${
                      item.date === todayStr ? 'bg-amber-50/70' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                      <span className="font-semibold">{item.dayName}</span>
                      {item.sindhiDayName && (
                        <span className="text-slate-500 ml-1">({item.sindhiDayName})</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{item.title}</div>
                      {item.sindhiTitle && (
                        <div className="text-xs text-slate-600 font-sans mt-0.5" dir="rtl">
                          {item.sindhiTitle}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      <div className="font-medium text-slate-800">{item.category || 'Public Holiday'}</div>
                      {item.notificationRef && (
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          Ref: {item.notificationRef}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-xs">
                      {item.details ? (
                        <span>{item.details}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="no-print py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const parts = item.date.split('-').map(Number);
                            if (parts.length === 3) {
                              setViewYear(parts[0]);
                              setViewMonth(parts[1]);
                            }
                            loadDateIntoForm(item.date);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="p-1.5 rounded-md text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          title="Edit holiday"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(item.date)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                          title="Delete holiday"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
