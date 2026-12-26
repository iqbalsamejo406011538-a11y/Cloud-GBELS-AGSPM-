import React, { useState, useEffect } from 'react';
import {
  CalendarDays,
  Plus,
  Trash2,
  Printer,
  Clock,
  User,
  BookOpen,
  Layout,
  Save,
  CheckCircle2,
  Calendar,
  Copy,
  Sparkles,
  Sliders,
  AlertCircle,
  Sun,
  Snowflake,
  Moon,
  Zap,
  Edit3,
  Layers,
  ChevronDown,
  Check,
  X
} from 'lucide-react';
import { 
  StudentClass, 
  Section, 
  Teacher, 
  SubjectItem, 
  InstitutionalSettings,
  TimetableEntry,
  WeeklyTimetable,
  CustomTimetableGrid
} from '../types';
import { ALL_CLASSES, triggerPrint } from '../lib/utils';
import { SchoolHeader } from '../components/SchoolHeader';
import { CustomTimetableStudio, buildDefaultCustomGrid } from '../components/CustomTimetableStudio';

interface TimetableManagementViewProps {
  teachers: Teacher[];
  subjects: SubjectItem[];
  settings: InstitutionalSettings;
  timetables: WeeklyTimetable[];
  onSaveTimetables: (timetables: WeeklyTimetable[]) => void;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

type TimetableCategory = 'Standard' | 'Summer' | 'Winter' | 'Ramadan' | 'Exam' | 'Friday' | 'Custom';

const CATEGORY_PRESETS: {
  category: TimetableCategory;
  label: string;
  sindhiLabel: string;
  icon: any;
  defaultStartTime: string;
  periodDuration: number;
  periodCount: number;
  recessAfterPeriod: number;
  recessDuration: number;
}[] = [
  {
    category: 'Standard',
    label: 'Standard Academic Schedule',
    sindhiLabel: 'عام تعليمي سال ٽائم ٽيبل',
    icon: CalendarDays,
    defaultStartTime: '08:00',
    periodDuration: 40,
    periodCount: 6,
    recessAfterPeriod: 4,
    recessDuration: 20
  },
  {
    category: 'Summer',
    label: 'Summer Timing (Early Morning)',
    sindhiLabel: 'گرمين جو ٽائم ٽيبل (صبح سوير)',
    icon: Sun,
    defaultStartTime: '07:30',
    periodDuration: 35,
    periodCount: 6,
    recessAfterPeriod: 4,
    recessDuration: 15
  },
  {
    category: 'Winter',
    label: 'Winter Timing',
    sindhiLabel: 'سياري جو ٽائم ٽيبل',
    icon: Snowflake,
    defaultStartTime: '08:30',
    periodDuration: 40,
    periodCount: 6,
    recessAfterPeriod: 4,
    recessDuration: 20
  },
  {
    category: 'Ramadan',
    label: 'Holy Ramadan Schedule',
    sindhiLabel: 'رمضان المبارڪ جو ٽائم ٽيبل',
    icon: Moon,
    defaultStartTime: '08:00',
    periodDuration: 30,
    periodCount: 6,
    recessAfterPeriod: 4,
    recessDuration: 10
  },
  {
    category: 'Friday',
    label: 'Friday Special Schedule',
    sindhiLabel: 'جمعو مبارڪ اسپيشل ٽائم ٽيبل',
    icon: Sparkles,
    defaultStartTime: '08:00',
    periodDuration: 35,
    periodCount: 4,
    recessAfterPeriod: 3,
    recessDuration: 15
  },
  {
    category: 'Custom',
    label: 'Custom Timetable',
    sindhiLabel: 'پنهنجي پسند جو ٽائم ٽيبل',
    icon: Sliders,
    defaultStartTime: '08:00',
    periodDuration: 40,
    periodCount: 6,
    recessAfterPeriod: 4,
    recessDuration: 20
  }
];

export const TimetableManagementView: React.FC<TimetableManagementViewProps> = ({
  teachers,
  subjects,
  settings,
  timetables,
  onSaveTimetables
}) => {
  // Ensure we have at least one timetable or create standard default
  const defaultInitialTimetable: WeeklyTimetable = {
    id: `tt-default-class-1`,
    name: `Standard Timetable - Class 1`,
    classId: 'Class 1',
    section: 'A',
    category: 'Standard',
    shift: 'Morning',
    description: 'General Academic Routine',
    entries: [],
    effectiveDate: new Date().toISOString().split('T')[0],
    isActive: true
  };

  const initialList = timetables.length > 0 ? timetables : [defaultInitialTimetable];

  // Active Selected Timetable ID
  const [activeTimetableId, setActiveTimetableId] = useState<string>(
    initialList.find(t => t.isActive)?.id || initialList[0]?.id || defaultInitialTimetable.id
  );

  // Active Timetable object
  const currentTimetable = initialList.find(t => t.id === activeTimetableId) || initialList[0] || defaultInitialTimetable;

  // View Mode: 'custom_matrix' | 'class_view' | 'teacher_view'
  const [viewMode, setViewMode] = useState<'custom_matrix' | 'class_view' | 'teacher_view'>('custom_matrix');

  // Modals
  const [isAddingEntry, setIsAddingEntry] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isAutoGenerateModalOpen, setIsAutoGenerateModalOpen] = useState(false);
  const [isEditTimetableModalOpen, setIsEditTimetableModalOpen] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // State for Creating a New Timetable
  const [newTimetableForm, setNewTimetableForm] = useState({
    name: '',
    category: 'Standard' as TimetableCategory,
    classId: 'Class 1' as StudentClass,
    section: 'A' as Section,
    shift: 'Morning' as 'Morning' | 'Afternoon' | 'Evening' | 'Full Day',
    description: '',
    effectiveDate: new Date().toISOString().split('T')[0],
    autoGeneratePeriods: true,
    customRowsCount: 6,
    customColsCount: 7
  });

  // State for Editing Current Timetable Meta
  const [editTimetableForm, setEditTimetableForm] = useState({
    name: currentTimetable.name,
    category: currentTimetable.category || 'Standard',
    classId: currentTimetable.classId,
    section: currentTimetable.section,
    shift: currentTimetable.shift || 'Morning',
    description: currentTimetable.description || '',
    effectiveDate: currentTimetable.effectiveDate
  });

  // Update edit form whenever currentTimetable changes
  useEffect(() => {
    setEditTimetableForm({
      name: currentTimetable.name,
      category: currentTimetable.category || 'Standard',
      classId: currentTimetable.classId,
      section: currentTimetable.section,
      shift: currentTimetable.shift || 'Morning',
      description: currentTimetable.description || '',
      effectiveDate: currentTimetable.effectiveDate
    });
  }, [currentTimetable.id]);

  // State for Add Entry Modal
  const [newEntry, setNewEntry] = useState<Partial<TimetableEntry>>({
    day: 'Monday',
    startTime: '08:00',
    endTime: '08:40',
    subjectId: '',
    teacherId: '',
    roomNo: ''
  });

  // State for Auto-Generator
  const [generatorSettings, setGeneratorSettings] = useState({
    startTime: '08:00',
    periodDuration: 40,
    periodCount: 6,
    recessAfterPeriod: 4,
    recessDuration: 20,
    includeSaturday: true,
    autoAssignSubjects: true
  });

  // Helper to calculate End Time from Start Time + Minutes
  const addMinutes = (timeStr: string, mins: number): string => {
    const [h, m] = timeStr.split(':').map(Number);
    const totalMins = h * 60 + m + mins;
    const endH = Math.floor(totalMins / 60) % 24;
    const endM = totalMins % 60;
    return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
  };

  // --- SAVE TIMETABLES TO GLOBAL STATE ---
  const persistTimetables = (newList: WeeklyTimetable[], message = 'Timetables saved!') => {
    onSaveTimetables(newList);
    setSaveSuccess(true);
    showToast(message);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  // --- CREATE NEW TIMETABLE ---
  const handleCreateTimetable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTimetableForm.name.trim()) {
      alert('Please provide a name for the timetable.');
      return;
    }

    const preset = CATEGORY_PRESETS.find(p => p.category === newTimetableForm.category) || CATEGORY_PRESETS[0];

    // Generate slots if requested
    let generatedEntries: TimetableEntry[] = [];
    if (newTimetableForm.autoGeneratePeriods) {
      const daysToUse = newTimetableForm.category === 'Friday' 
        ? ['Friday'] as const 
        : DAYS;
      
      const applicableSubjects = subjects.filter(s => s.applicableClasses.includes(newTimetableForm.classId));

      daysToUse.forEach(day => {
        let curTime = preset.defaultStartTime;
        for (let i = 1; i <= preset.periodCount; i++) {
          const nextTime = addMinutes(curTime, preset.periodDuration);
          
          // Pick subject cyclically if available
          const sub = applicableSubjects.length > 0 ? applicableSubjects[(i - 1) % applicableSubjects.length] : undefined;
          const assignedTeacher = teachers.length > 0 ? teachers[(i - 1) % teachers.length] : undefined;

          generatedEntries.push({
            id: `entry-${Date.now()}-${day}-${i}-${Math.random().toString(36).substr(2, 4)}`,
            day,
            startTime: curTime,
            endTime: nextTime,
            subjectId: sub ? sub.id : (subjects[0]?.id || ''),
            teacherId: assignedTeacher ? assignedTeacher.id : (teachers[0]?.id || ''),
            classId: newTimetableForm.classId,
            section: newTimetableForm.section,
            roomNo: `Room ${newTimetableForm.classId.replace(/[^0-9]/g, '') || '1'}`
          });

          curTime = nextTime;
          // Add recess break
          if (i === preset.recessAfterPeriod) {
            curTime = addMinutes(curTime, preset.recessDuration);
          }
        }
      });
    }

    const baseNewTimetable: WeeklyTimetable = {
      id: `tt-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      name: newTimetableForm.name.trim(),
      category: newTimetableForm.category,
      classId: newTimetableForm.classId,
      section: newTimetableForm.section,
      shift: newTimetableForm.shift,
      description: newTimetableForm.description,
      effectiveDate: newTimetableForm.effectiveDate,
      isActive: timetables.length === 0,
      mode: newTimetableForm.category === 'Custom' ? 'custom_grid' : 'standard',
      entries: generatedEntries
    };

    if (newTimetableForm.category === 'Custom') {
      const customGrid = buildDefaultCustomGrid(
        baseNewTimetable,
        subjects,
        teachers,
        preset.defaultStartTime,
        'blank'
      );
      const rCount = Math.max(1, Math.min(20, Number(newTimetableForm.customRowsCount) || 6));
      const cCount = Math.max(1, Math.min(15, Number(newTimetableForm.customColsCount) || 7));
      customGrid.rows = Array.from({ length: rCount }, (_, i) => ({
        id: `row-${Date.now().toString(36)}-${i}`,
        label: `Row ${i + 1}`,
        subLabel: ''
      }));
      customGrid.columns = Array.from({ length: cCount }, (_, i) => ({
        id: `col-${Date.now().toString(36)}-${i}`,
        label: `Period ${i + 1}`,
        subLabel: ''
      }));
      baseNewTimetable.customGrid = customGrid;
    }

    const updatedList = [...(timetables.length > 0 ? timetables : [defaultInitialTimetable]), baseNewTimetable];
    persistTimetables(updatedList, `Timetable "${baseNewTimetable.name}" created successfully!`);
    setActiveTimetableId(baseNewTimetable.id);
    if (baseNewTimetable.mode === 'custom_grid') {
      setViewMode('custom_matrix');
    }
    setIsCreateModalOpen(false);

    // Reset form
    setNewTimetableForm({
      name: '',
      category: 'Standard',
      classId: 'Class 1',
      section: 'A',
      shift: 'Morning',
      description: '',
      effectiveDate: new Date().toISOString().split('T')[0],
      autoGeneratePeriods: true,
      customRowsCount: 6,
      customColsCount: 7
    });
  };

  // --- UPDATE CUSTOM MATRIX GRID ---
  const handleUpdateCustomGrid = (nextGrid: CustomTimetableGrid) => {
    const baseList = timetables.length > 0 ? timetables : [defaultInitialTimetable];
    const updatedList = baseList.map(t =>
      t.id === currentTimetable.id
        ? { ...t, mode: 'custom_grid' as const, customGrid: nextGrid }
        : t
    );
    onSaveTimetables(updatedList);
  };

  // --- DUPLICATE TIMETABLE ---
  const handleDuplicateTimetable = () => {
    const copyName = `${currentTimetable.name} (Copy)`;
    const newTimetable: WeeklyTimetable = {
      ...currentTimetable,
      id: `tt-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      name: copyName,
      isActive: false,
      entries: currentTimetable.entries.map(e => ({
        ...e,
        id: `entry-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`
      }))
    };

    const updatedList = [...timetables, newTimetable];
    persistTimetables(updatedList, `Duplicated as "${copyName}"!`);
    setActiveTimetableId(newTimetable.id);
  };

  // --- SET ACTIVE TIMETABLE ---
  const handleSetActiveTimetable = () => {
    const updatedList = timetables.map(t => ({
      ...t,
      isActive: t.id === currentTimetable.id
    }));
    persistTimetables(updatedList, `"${currentTimetable.name}" marked as Active School Timetable!`);
  };

  // --- DELETE TIMETABLE ---
  const handleDeleteTimetable = () => {
    if (timetables.length <= 1) {
      alert('You must have at least one timetable in the school.');
      return;
    }
    if (!window.confirm(`Are you sure you want to permanently delete "${currentTimetable.name}"?`)) {
      return;
    }

    const updatedList = timetables.filter(t => t.id !== currentTimetable.id);
    const nextActive = updatedList[0].id;
    setActiveTimetableId(nextActive);
    persistTimetables(updatedList, `Timetable deleted.`);
  };

  // --- EDIT TIMETABLE META ---
  const handleUpdateTimetableMeta = (e: React.FormEvent) => {
    e.preventDefault();
    const updatedList = timetables.map(t => {
      if (t.id === currentTimetable.id) {
        return {
          ...t,
          ...editTimetableForm
        };
      }
      return t;
    });
    persistTimetables(updatedList, `Timetable details updated!`);
    setIsEditTimetableModalOpen(false);
  };

  // --- AUTO-GENERATE PERIODS FOR CURRENT TIMETABLE ---
  const handleRunAutoGenerator = () => {
    const targetDays = generatorSettings.includeSaturday 
      ? DAYS 
      : DAYS.filter(d => d !== 'Saturday');

    const applicableSubjects = subjects.filter(s => s.applicableClasses.includes(currentTimetable.classId));
    const generated: TimetableEntry[] = [];

    targetDays.forEach(day => {
      let curTime = generatorSettings.startTime;
      for (let i = 1; i <= generatorSettings.periodCount; i++) {
        const nextTime = addMinutes(curTime, generatorSettings.periodDuration);
        const sub = applicableSubjects.length > 0 ? applicableSubjects[(i - 1) % applicableSubjects.length] : undefined;
        const teacher = teachers.length > 0 ? teachers[(i - 1) % teachers.length] : undefined;

        generated.push({
          id: `entry-${Date.now()}-${day}-${i}-${Math.random().toString(36).substr(2, 4)}`,
          day,
          startTime: curTime,
          endTime: nextTime,
          subjectId: sub ? sub.id : (subjects[0]?.id || ''),
          teacherId: teacher ? teacher.id : (teachers[0]?.id || ''),
          classId: currentTimetable.classId,
          section: currentTimetable.section,
          roomNo: `Room ${currentTimetable.classId.replace(/[^0-9]/g, '') || '1'}`
        });

        curTime = nextTime;
        if (i === generatorSettings.recessAfterPeriod) {
          curTime = addMinutes(curTime, generatorSettings.recessDuration);
        }
      }
    });

    const updatedList = timetables.map(t => {
      if (t.id === currentTimetable.id) {
        return {
          ...t,
          entries: generated
        };
      }
      return t;
    });

    persistTimetables(updatedList, `Generated ${generated.length} weekly periods for ${currentTimetable.name}!`);
    setIsAutoGenerateModalOpen(false);
  };

  // --- COPY DAY SCHEDULE (e.g. Monday -> Tue, Wed, Thu, Fri, Sat) ---
  const handleCopyDaySchedule = (fromDay: string) => {
    const dayEntries = currentTimetable.entries.filter(e => e.day === fromDay);
    if (dayEntries.length === 0) {
      alert(`No entries found for ${fromDay} to copy.`);
      return;
    }

    if (!window.confirm(`Copy all periods of ${fromDay} to all other days of the week? Existing periods on other days will be replaced.`)) {
      return;
    }

    const otherDays = DAYS.filter(d => d !== fromDay);
    const newCopies: TimetableEntry[] = [];

    otherDays.forEach(day => {
      dayEntries.forEach(entry => {
        newCopies.push({
          ...entry,
          id: `entry-${Date.now()}-${day}-${Math.random().toString(36).substr(2, 5)}`,
          day: day as any
        });
      });
    });

    const combinedEntries = [...dayEntries, ...newCopies].sort((a, b) => a.startTime.localeCompare(b.startTime));

    const updatedList = timetables.map(t => {
      if (t.id === currentTimetable.id) {
        return { ...t, entries: combinedEntries };
      }
      return t;
    });

    persistTimetables(updatedList, `Copied ${fromDay}'s schedule across the entire week!`);
  };

  // --- ADD SINGLE ENTRY ---
  const handleAddEntry = () => {
    if (!newEntry.subjectId || !newEntry.teacherId) {
      alert('Please select both a Subject and a Teacher.');
      return;
    }

    const entry: TimetableEntry = {
      id: `entry-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      day: newEntry.day as any,
      startTime: newEntry.startTime!,
      endTime: newEntry.endTime!,
      subjectId: newEntry.subjectId!,
      teacherId: newEntry.teacherId!,
      classId: currentTimetable.classId,
      section: currentTimetable.section,
      roomNo: newEntry.roomNo || ''
    };

    const updatedEntries = [...currentTimetable.entries, entry].sort((a, b) => a.startTime.localeCompare(b.startTime));
    const updatedList = timetables.map(t => t.id === currentTimetable.id ? { ...t, entries: updatedEntries } : t);

    persistTimetables(updatedList, 'Period slot added!');
    setIsAddingEntry(false);
  };

  // --- REMOVE ENTRY ---
  const removeEntry = (id: string) => {
    const updatedEntries = currentTimetable.entries.filter(e => e.id !== id);
    const updatedList = timetables.map(t => t.id === currentTimetable.id ? { ...t, entries: updatedEntries } : t);
    persistTimetables(updatedList, 'Period slot removed');
  };

  const getEntriesForDay = (day: string) => {
    return currentTimetable.entries
      .filter(e => e.day === day)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  };

  // Unique time slots across the current timetable
  const distinctTimeSlots = Array.from(
    new Set(currentTimetable.entries.map(e => `${e.startTime} - ${e.endTime}`))
  ).sort();

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Main Header */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-600/10 text-blue-600 flex items-center justify-center shrink-0">
            <CalendarDays size={26} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">
                School Timetable Management (اسڪول ٽائم ٽيبل)
              </h1>
              <span className="bg-blue-100 text-blue-800 text-[10.5px] font-black px-2.5 py-0.5 rounded-full">
                {timetables.length} Timetable{timetables.length > 1 ? 's' : ''} Created
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Create, configure, and switch between Summer, Winter, Ramadan, Friday, or custom timetables.
            </p>
          </div>
        </div>

        {/* Global Header Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Create New Timetable Button */}
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-md shadow-blue-600/20 transition-all cursor-pointer"
          >
            <Plus size={15} />
            <span>New Timetable (+ نئون ٽائم ٽيبل)</span>
          </button>

          {/* Print Button */}
          <button
            onClick={() => triggerPrint()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Printer size={15} />
            <span>Print Timetable</span>
          </button>
        </div>
      </div>

      {/* --- TIMETABLE SWITCHER & PROFILE SELECTOR TABS --- */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Layers size={18} className="text-slate-500" />
            <span className="text-xs font-black text-slate-800 uppercase tracking-wide">
              Select Timetable (ٽائم ٽيبل چونڊيو):
            </span>
          </div>

          {/* Quick Actions on Currently Selected Timetable */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Set as Active */}
            {!currentTimetable.isActive ? (
              <button
                onClick={handleSetActiveTimetable}
                className="px-2.5 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold hover:bg-emerald-100 transition-colors flex items-center gap-1 cursor-pointer"
                title="Mark this as the current active timetable for the school"
              >
                <Check size={13} />
                <span>Set as Active</span>
              </button>
            ) : (
              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-[10px] font-black flex items-center gap-1">
                <CheckCircle2 size={13} className="text-emerald-700" />
                <span>Active School Timetable</span>
              </span>
            )}

            {/* Duplicate */}
            <button
              onClick={handleDuplicateTimetable}
              className="px-2.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
              title="Duplicate this timetable to modify without changing original"
            >
              <Copy size={13} />
              <span>Duplicate</span>
            </button>

            {/* Edit Meta */}
            <button
              onClick={() => setIsEditTimetableModalOpen(true)}
              className="px-2.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Edit3 size={13} />
              <span>Rename / Edit</span>
            </button>

            {/* Delete */}
            <button
              onClick={handleDeleteTimetable}
              disabled={timetables.length <= 1}
              className="px-2.5 py-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-40 border border-rose-200 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Timetable Cards / Switcher List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {timetables.map(tt => {
            const isSelected = tt.id === activeTimetableId;
            const categoryIcon = tt.category === 'Summer' ? '☀️' :
              tt.category === 'Winter' ? '❄️' :
              tt.category === 'Ramadan' ? '🌙' :
              tt.category === 'Friday' ? '🕌' :
              tt.category === 'Exam' ? '📝' : '📅';

            return (
              <div
                key={tt.id}
                onClick={() => setActiveTimetableId(tt.id)}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-blue-50/70 border-blue-500 shadow-xs ring-2 ring-blue-500/20'
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-1 mb-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm">{categoryIcon}</span>
                    <span className="text-xs font-black text-slate-900 truncate max-w-[140px]">
                      {tt.name}
                    </span>
                  </div>
                  {tt.isActive && (
                    <span className="text-[9px] bg-emerald-600 text-white font-black px-1.5 py-0.5 rounded">
                      ACTIVE
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-[10.5px] text-slate-500 font-medium">
                  <span>{tt.classId} (Sec {tt.section})</span>
                  <span className="font-mono font-bold text-slate-700">
                    {tt.customGrid
                      ? `${tt.customGrid.rows.length}×${tt.customGrid.columns.length} Matrix`
                      : `${tt.entries.length} Slots`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* View Mode Switcher & Tools Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setViewMode('custom_matrix')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'custom_matrix'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Custom Matrix Studio (Rows &amp; Cols)
            </button>
            <button
              onClick={() => setViewMode('class_view')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'class_view'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Period Cards View
            </button>
            <button
              onClick={() => setViewMode('teacher_view')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'teacher_view'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Teacher Duty &amp; Free Periods
            </button>
          </div>

          {/* Quick Generators */}
          {viewMode !== 'custom_matrix' && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsAutoGenerateModalOpen(true)}
                className="px-3 py-1.5 bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Zap size={14} className="text-amber-600" />
                <span>Auto-Generate Slots (خودڪار جنريٽر)</span>
              </button>

              <button
                onClick={() => setIsAddingEntry(true)}
                className="px-3 py-1.5 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} className="text-emerald-600" />
                <span>Add Period Slot</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* --- TIMETABLE DISPLAY CONTENT --- */}
      {viewMode === 'custom_matrix' && (
        <CustomTimetableStudio
          timetable={currentTimetable}
          teachers={teachers}
          subjects={subjects}
          settings={settings}
          onUpdateGrid={handleUpdateCustomGrid}
        />
      )}

      {viewMode === 'class_view' && (
        <div className="printable-area bg-white border border-slate-300 rounded-2xl shadow-xs p-6 overflow-x-auto min-h-[500px]">
          <style dangerouslySetInnerHTML={{ __html: `
            @media print {
              @page { size: landscape; margin: 6mm; }
              .printable-area { max-width: 100% !important; padding: 4mm !important; border: none !important; }
              .no-print { display: none !important; }
            }
          ` }} />

          {/* Official Printable Header */}
          <div className="print-only mb-6">
            <SchoolHeader
              settings={settings}
              title={`OFFICIAL TIMETABLE: ${currentTimetable.name.toUpperCase()}`}
              sindhiTitle="اسڪول جو باضابطہ ٽائم ٽيبل"
              refNo={`REF: TT-${settings.semisCode}-${currentTimetable.classId.replace(/[^0-9]/g, '') || '01'}`}
              session={settings.currentAcademicYear}
              logoSize={78}
            />
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 mt-2 px-2 border-b border-slate-300 pb-1">
              <span>Category: <strong>{currentTimetable.category || 'Standard'}</strong></span>
              <span>Shift: <strong>{currentTimetable.shift || 'Morning'}</strong></span>
              <span>Effective From: <strong>{currentTimetable.effectiveDate}</strong></span>
              <span>Class & Sec: <strong>{currentTimetable.classId} ({currentTimetable.section})</strong></span>
            </div>
          </div>

          {/* Timetable Table Grid */}
          <div className="border border-slate-800 rounded-xl overflow-hidden">
            <div className="grid grid-cols-7 border-b border-slate-800">
              <div className="p-3 bg-slate-900 text-white font-black text-xs text-center border-r border-slate-800">
                Day / ڏينهن
              </div>
              <div className="col-span-6 p-3 bg-slate-100 font-black text-xs text-slate-800 uppercase tracking-widest flex items-center justify-between px-4">
                <span>Academic Schedule Slots ({currentTimetable.name})</span>
                <span className="text-[10px] text-slate-500 font-mono normal-case">
                  Effective: {currentTimetable.effectiveDate}
                </span>
              </div>
            </div>

            {DAYS.map(day => {
              const daySlots = getEntriesForDay(day);

              return (
                <div key={day} className="grid grid-cols-7 border-b border-slate-800 last:border-b-0 min-h-[90px]">
                  {/* Day Label Cell */}
                  <div className="p-3 bg-slate-50 font-black text-xs border-r border-slate-800 flex flex-col items-center justify-center text-center">
                    <span className="text-slate-900">{day}</span>
                    <span className="text-[9.5px] text-slate-500 font-mono mt-0.5">
                      {daySlots.length} Slots
                    </span>
                    {daySlots.length > 0 && (
                      <button
                        onClick={() => handleCopyDaySchedule(day)}
                        className="no-print mt-2 text-[9px] text-blue-600 hover:text-blue-800 font-bold hover:underline cursor-pointer"
                        title="Copy this day's periods to all other weekdays"
                      >
                        Copy to All
                      </button>
                    )}
                  </div>

                  {/* Day Periods Slots */}
                  <div className="col-span-6 p-2.5 bg-white flex flex-wrap gap-2 items-center">
                    {daySlots.length === 0 ? (
                      <div className="w-full flex items-center justify-center text-slate-400 italic text-xs py-4">
                        No periods scheduled for {day}
                      </div>
                    ) : (
                      daySlots.map(entry => {
                        const subject = subjects.find(s => s.id === entry.subjectId);
                        const teacher = teachers.find(t => t.id === entry.teacherId);

                        return (
                          <div
                            key={entry.id}
                            className="group relative bg-blue-50/70 border border-blue-200 rounded-xl p-2.5 min-w-[150px] max-w-[190px] shadow-xs hover:shadow-md transition-all"
                          >
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span className="text-[10px] font-black text-blue-800 bg-blue-100/80 px-2 py-0.5 rounded-md flex items-center gap-1">
                                <Clock size={10} />
                                {entry.startTime} - {entry.endTime}
                              </span>
                              <button
                                onClick={() => removeEntry(entry.id)}
                                className="no-print opacity-0 group-hover:opacity-100 text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer transition-opacity"
                                title="Delete this period slot"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>

                            <div className="font-bold text-xs text-slate-900 truncate">
                              {subject?.name || 'General Subject'}
                            </div>

                            <div className="text-[10px] text-slate-600 font-semibold mt-1 flex items-center gap-1">
                              <User size={10} className="text-slate-400" />
                              <span className="truncate">{teacher?.name || 'Assigned Teacher'}</span>
                            </div>

                            {entry.roomNo && (
                              <div className="text-[9px] text-slate-500 mt-0.5 font-mono">
                                {entry.roomNo}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Signatures Area for Print */}
          <div className="mt-10 grid grid-cols-3 text-center text-xs font-bold text-slate-800">
            <div>
              <div className="border-b border-slate-400 mx-auto w-36 mb-1 h-10"></div>
              <p>Class Teacher</p>
              <p className="text-[9px] text-slate-500 font-normal">ڪلاس ٽيچر</p>
            </div>
            <div>
              <div className="border-b border-slate-400 mx-auto w-36 mb-1 h-10"></div>
              <p>Timetable Incharge</p>
              <p className="text-[9px] text-slate-500 font-normal">ٽائم ٽيبل انچارج</p>
            </div>
            <div>
              <div className="border-b border-slate-400 mx-auto w-36 mb-1 h-10"></div>
              <p>Head Master / Incharge</p>
              <p className="text-[9px] text-slate-500 font-normal">{settings.headmasterName || 'هيڊ ماستر'}</p>
            </div>
          </div>
        </div>
      )}

      {/* --- TEACHER DUTY & FREE PERIODS ANALYSIS VIEW --- */}
      {viewMode === 'teacher_view' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-black text-sm text-slate-900">
                Teacher Workload & Free Periods Analysis
              </h3>
              <p className="text-xs text-slate-500">
                Check teacher period allocation and identify free periods or schedule clashes.
              </p>
            </div>
            <span className="text-xs font-bold bg-purple-50 text-purple-800 border border-purple-200 px-3 py-1 rounded-xl">
              {teachers.length} Faculty Members
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-black border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Teacher Name</th>
                  <th className="py-2.5 px-3">Designation</th>
                  <th className="py-2.5 px-2 text-center">Total Assigned Slots</th>
                  {DAYS.map(d => (
                    <th key={d} className="py-2.5 px-2 text-center">{d.slice(0, 3)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map(teacher => {
                  const teacherSlots = currentTimetable.entries.filter(e => e.teacherId === teacher.id);

                  return (
                    <tr key={teacher.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-bold text-slate-900">{teacher.name}</td>
                      <td className="py-2.5 px-3 text-slate-500">{teacher.designation}</td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-blue-700">
                        {teacherSlots.length}
                      </td>
                      {DAYS.map(day => {
                        const daySlots = teacherSlots.filter(e => e.day === day);
                        return (
                          <td key={day} className="py-2.5 px-2 text-center font-mono">
                            {daySlots.length > 0 ? (
                              <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-1.5 py-0.5 rounded">
                                {daySlots.length} Period{daySlots.length > 1 ? 's' : ''}
                              </span>
                            ) : (
                              <span className="text-slate-300 text-[10px] italic">Free</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- CREATE NEW TIMETABLE MODAL --- */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="p-4 bg-blue-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarDays size={20} className="text-blue-200" />
                <h3 className="font-black text-sm">Create New Timetable (نئون ٽائم ٽيبل)</h3>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-blue-200 hover:text-white p-1 rounded-lg hover:bg-blue-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTimetable} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Timetable Title / Name (ٽائم ٽيبل جو نالو):
                </label>
                <input
                  type="text"
                  required
                  value={newTimetableForm.name}
                  onChange={(e) => setNewTimetableForm({ ...newTimetableForm, name: e.target.value })}
                  placeholder="e.g. Summer Timing 2026 / Class 8 Special / Morning Shift"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {/* Category Preset Picker */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1.5">
                  Select Schedule Category / Preset:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORY_PRESETS.map(preset => {
                    const isSelected = newTimetableForm.category === preset.category;
                    const Icon = preset.icon;

                    return (
                      <div
                        key={preset.category}
                        onClick={() => setNewTimetableForm({
                          ...newTimetableForm,
                          category: preset.category,
                          name: newTimetableForm.name || `${preset.label} - ${newTimetableForm.classId}`
                        })}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-500/20 text-blue-950 font-bold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <Icon size={14} className={isSelected ? 'text-blue-600' : 'text-slate-400'} />
                          <span className="text-[11px] font-bold truncate">{preset.label}</span>
                        </div>
                        <p className="text-[9.5px] text-slate-400">{preset.sindhiLabel}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Target Class:
                  </label>
                  <select
                    value={newTimetableForm.classId}
                    onChange={(e) => setNewTimetableForm({ ...newTimetableForm, classId: e.target.value as StudentClass })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    {ALL_CLASSES.map(cls => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Section:
                  </label>
                  <select
                    value={newTimetableForm.section}
                    onChange={(e) => setNewTimetableForm({ ...newTimetableForm, section: e.target.value as Section })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    <option value="A">Section A</option>
                    <option value="B">Section B</option>
                    <option value="C">Section C</option>
                    <option value="General">General</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Shift:
                  </label>
                  <select
                    value={newTimetableForm.shift}
                    onChange={(e) => setNewTimetableForm({ ...newTimetableForm, shift: e.target.value as any })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    <option value="Morning">Morning Shift (صبح شفٽ)</option>
                    <option value="Afternoon">Afternoon Shift (ٻپهرين شفٽ)</option>
                    <option value="Evening">Evening Shift (شام شفٽ)</option>
                    <option value="Full Day">Full Day</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Effective Date:
                  </label>
                  <input
                    type="date"
                    value={newTimetableForm.effectiveDate}
                    onChange={(e) => setNewTimetableForm({ ...newTimetableForm, effectiveDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              {/* Custom Matrix Dimensions (when Custom preset chosen) */}
              {newTimetableForm.category === 'Custom' ? (
                <div className="grid grid-cols-2 gap-3 p-3 bg-blue-50/60 border border-blue-200 rounded-xl">
                  <div>
                    <label className="block text-[11px] font-bold text-blue-900 uppercase mb-1">
                      Number of Rows:
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={newTimetableForm.customRowsCount}
                      onChange={e => setNewTimetableForm({ ...newTimetableForm, customRowsCount: Number(e.target.value) || 1 })}
                      className="w-full border border-blue-300 rounded-xl px-3 py-1.5 text-xs font-mono font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-blue-900 uppercase mb-1">
                      Number of Columns:
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={newTimetableForm.customColsCount}
                      onChange={e => setNewTimetableForm({ ...newTimetableForm, customColsCount: Number(e.target.value) || 1 })}
                      className="w-full border border-blue-300 rounded-xl px-3 py-1.5 text-xs font-mono font-bold bg-white"
                    />
                  </div>
                </div>
              ) : (
                <label className="flex items-center gap-2 p-3 bg-blue-50/60 border border-blue-200 rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newTimetableForm.autoGeneratePeriods}
                    onChange={(e) => setNewTimetableForm({ ...newTimetableForm, autoGeneratePeriods: e.target.checked })}
                    className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <div>
                    <span className="font-bold text-blue-900 block text-xs">
                      Auto-Generate Initial Periods for Week
                    </span>
                    <span className="text-[10px] text-blue-700">
                      Automatically generates recommended time slots and subjects based on chosen preset!
                    </span>
                  </div>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black shadow-md shadow-blue-600/20 cursor-pointer"
                >
                  Create Timetable
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- EDIT CURRENT TIMETABLE META MODAL --- */}
      {isEditTimetableModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-black text-sm">Edit Timetable Information</h3>
              <button
                onClick={() => setIsEditTimetableModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateTimetableMeta} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Timetable Name:
                </label>
                <input
                  type="text"
                  required
                  value={editTimetableForm.name}
                  onChange={(e) => setEditTimetableForm({ ...editTimetableForm, name: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Category:
                  </label>
                  <select
                    value={editTimetableForm.category}
                    onChange={(e) => setEditTimetableForm({ ...editTimetableForm, category: e.target.value as any })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    <option value="Standard">Standard</option>
                    <option value="Summer">Summer</option>
                    <option value="Winter">Winter</option>
                    <option value="Ramadan">Ramadan</option>
                    <option value="Friday">Friday</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Shift:
                  </label>
                  <select
                    value={editTimetableForm.shift}
                    onChange={(e) => setEditTimetableForm({ ...editTimetableForm, shift: e.target.value as any })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    <option value="Morning">Morning</option>
                    <option value="Afternoon">Afternoon</option>
                    <option value="Evening">Evening</option>
                    <option value="Full Day">Full Day</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Class:
                  </label>
                  <select
                    value={editTimetableForm.classId}
                    onChange={(e) => setEditTimetableForm({ ...editTimetableForm, classId: e.target.value as StudentClass })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    {ALL_CLASSES.map(cls => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Effective Date:
                  </label>
                  <input
                    type="date"
                    value={editTimetableForm.effectiveDate}
                    onChange={(e) => setEditTimetableForm({ ...editTimetableForm, effectiveDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEditTimetableModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white font-black shadow-md cursor-pointer"
                >
                  Update Details
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- AUTO-GENERATE PERIODS MODAL --- */}
      {isAutoGenerateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="p-4 bg-amber-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap size={20} className="text-amber-200" />
                <h3 className="font-black text-sm">Auto-Generate Period Slots</h3>
              </div>
              <button
                onClick={() => setIsAutoGenerateModalOpen(false)}
                className="text-amber-200 hover:text-white p-1 rounded-lg hover:bg-amber-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px]">
                This will automatically generate a structured period routine for <strong>{currentTimetable.name}</strong> based on your timing parameters.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Start Time:
                  </label>
                  <input
                    type="time"
                    value={generatorSettings.startTime}
                    onChange={(e) => setGeneratorSettings({ ...generatorSettings, startTime: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Period Duration:
                  </label>
                  <select
                    value={generatorSettings.periodDuration}
                    onChange={(e) => setGeneratorSettings({ ...generatorSettings, periodDuration: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold"
                  >
                    <option value={30}>30 Minutes</option>
                    <option value={35}>35 Minutes</option>
                    <option value={40}>40 Minutes</option>
                    <option value={45}>45 Minutes</option>
                    <option value={50}>50 Minutes</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Number of Periods:
                  </label>
                  <select
                    value={generatorSettings.periodCount}
                    onChange={(e) => setGeneratorSettings({ ...generatorSettings, periodCount: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold"
                  >
                    <option value={4}>4 Periods</option>
                    <option value={5}>5 Periods</option>
                    <option value={6}>6 Periods</option>
                    <option value={7}>7 Periods</option>
                    <option value={8}>8 Periods</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Recess / Break:
                  </label>
                  <select
                    value={generatorSettings.recessDuration}
                    onChange={(e) => setGeneratorSettings({ ...generatorSettings, recessDuration: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold"
                  >
                    <option value={0}>No Break</option>
                    <option value={15}>15 Minutes</option>
                    <option value={20}>20 Minutes</option>
                    <option value={30}>30 Minutes</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={generatorSettings.includeSaturday}
                  onChange={(e) => setGeneratorSettings({ ...generatorSettings, includeSaturday: e.target.checked })}
                  className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <span className="font-bold text-slate-800">Include Saturday in routine</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAutoGenerateModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRunAutoGenerator}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black shadow-md cursor-pointer"
                >
                  Generate All Slots
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- ADD PERIOD SLOT MODAL --- */}
      {isAddingEntry && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <Clock size={18} className="text-blue-600" />
                <span>Add Period Slot to {currentTimetable.name}</span>
              </h3>
              <button
                onClick={() => setIsAddingEntry(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Day</label>
                  <select
                    value={newEntry.day}
                    onChange={(e) => setNewEntry({ ...newEntry, day: e.target.value as any })}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Room / Lab</label>
                  <input
                    type="text"
                    value={newEntry.roomNo}
                    onChange={(e) => setNewEntry({ ...newEntry, roomNo: e.target.value })}
                    placeholder="e.g. Room 05"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Start Time</label>
                  <input
                    type="time"
                    value={newEntry.startTime}
                    onChange={(e) => setNewEntry({ ...newEntry, startTime: e.target.value })}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">End Time</label>
                  <input
                    type="time"
                    value={newEntry.endTime}
                    onChange={(e) => setNewEntry({ ...newEntry, endTime: e.target.value })}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Subject</label>
                <select
                  value={newEntry.subjectId}
                  onChange={(e) => setNewEntry({ ...newEntry, subjectId: e.target.value })}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                >
                  <option value="">Select Subject</option>
                  {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Teacher</label>
                <select
                  value={newEntry.teacherId}
                  onChange={(e) => setNewEntry({ ...newEntry, teacherId: e.target.value })}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                >
                  <option value="">Select Teacher</option>
                  {teachers.map(t => <option key={t.id} value={t.id}>{t.name} ({t.designation})</option>)}
                </select>
              </div>

              <button
                onClick={handleAddEntry}
                disabled={!newEntry.subjectId || !newEntry.teacherId}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-xl font-black text-xs shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus size={16} />
                <span>Add to Timetable</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
