import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  CheckCircle2,
  Filter,
  Save,
  Check,
  Tag,
  Sparkles,
  Edit2,
  X,
  AlertCircle,
  School,
  Building,
  Calendar,
  CheckSquare,
  Square,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { Student, StudentClass, Section, Gender } from '../types';
import { ALL_CLASSES } from '../lib/utils';

export const COMMON_SINDHI_SURNAMES = [
  'Samejo',
  'Rahimoon',
  'Bajeer',
  'Nohri',
  'Charan',
  'Meghwar',
  'Khoso',
  'Junejo',
  'Soomro',
  'Mahar',
  'Lund',
  'Chandio',
  'Memon',
  'Shah',
  'Mangrio',
  'Dars',
  'Kolhi',
  'Bhil',
  'Lohar',
  'Kumbhar',
  'Suthar',
  'Wassan',
  'Solangi',
  'Shar',
  'Rind',
  'Pali',
  'Hingorjo',
  'Arisar',
  'Halepoto',
  'Panhwar',
  'Talpur',
  'Kalhoro',
  'Bhangar',
  'Mallah',
  'Channa',
  'Qureshi',
  'Syed',
  'Bhatti',
  'Alvi',
  'Thebo'
];

interface BulkProfileUpdaterProps {
  students: Student[];
  onSaveStudents: (students: Student[]) => void;
  onToast: (msg: string) => void;
}

export const BulkProfileUpdater: React.FC<BulkProfileUpdaterProps> = ({
  students,
  onSaveStudents,
  onToast
}) => {
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [classFilter, setClassFilter] = useState<StudentClass | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [missingSurnameOnly, setMissingSurnameOnly] = useState(false);
  const [targetField, setTargetField] = useState<
    'casteSurname' | 'guardianPhone' | 'address' | 'currentClass' | 'section' | 'gender' | 'admissionDate' | 'bloodGroup'
  >('casteSurname');
  const [updateValue, setUpdateValue] = useState('Samejo');
  const [inlineEditingStudentId, setInlineEditingStudentId] = useState<string | null>(null);
  const [inlineSurnameValue, setInlineSurnameValue] = useState('');

  // Filter students based on Class, Search Query, and Missing Surname toggle
  const filteredStudents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return students.filter(s => {
      if (s.status === 'Struck Off' || s.status === 'Transferred') return false;
      if (classFilter !== 'All' && s.currentClass !== classFilter) return false;
      if (missingSurnameOnly && s.casteSurname && s.casteSurname.trim() !== '') return false;
      if (!q) return true;

      const nameMatch = (s.name || '').toLowerCase().includes(q);
      const fatherMatch = (s.fatherName || '').toLowerCase().includes(q);
      const rollMatch = (s.rollNo || '').toString().includes(q);
      const grMatch = (s.grNo || '').toString().toLowerCase().includes(q);
      const casteMatch = (s.casteSurname || '').toLowerCase().includes(q);
      const addrMatch = (s.address || '').toLowerCase().includes(q);

      return nameMatch || fatherMatch || rollMatch || grMatch || casteMatch || addrMatch;
    });
  }, [students, classFilter, searchQuery, missingSurnameOnly]);

  // Surnames distribution among currently active students
  const surnameStats = useMemo(() => {
    const map = new Map<string, number>();
    students.forEach(s => {
      if (s.status === 'Struck Off' || s.status === 'Transferred') return;
      const c = (s.casteSurname || '').trim();
      const val = c ? c.charAt(0).toUpperCase() + c.slice(1) : 'Not Specified';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [students]);

  // List of all currently selected student objects across entire school
  const selectedStudentsList = useMemo(() => {
    return students.filter(s => selectedStudentIds.has(s.id));
  }, [students, selectedStudentIds]);

  // Count of selected students not currently visible in filtered table
  const hiddenSelectedCount = useMemo(() => {
    const visibleIdSet = new Set(filteredStudents.map(s => s.id));
    return selectedStudentsList.filter(s => !visibleIdSet.has(s.id)).length;
  }, [selectedStudentsList, filteredStudents]);

  // Toggle single student selection
  const handleToggleStudent = (studentId: string) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  };

  // Remove single student from selection
  const handleRemoveFromSelection = (studentId: string) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      next.delete(studentId);
      return next;
    });
  };

  // Select all filtered students
  const handleSelectAllFiltered = () => {
    setSelectedStudentIds(new Set(filteredStudents.map(s => s.id)));
  };

  // Deselect all
  const handleDeselectAll = () => {
    setSelectedStudentIds(new Set());
  };

  // Remove all selected students who are outside current filter
  const handleRemoveHiddenSelected = () => {
    const visibleIdSet = new Set(filteredStudents.map(s => s.id));
    setSelectedStudentIds(prev => {
      const next = new Set<string>();
      prev.forEach(id => {
        if (visibleIdSet.has(id)) next.add(id);
      });
      return next;
    });
  };

  // Select all students who have a specific surname
  const handleSelectBySurname = (surname: string) => {
    const matched = filteredStudents.filter(s => {
      if (!surname) return !s.casteSurname || s.casteSurname.trim() === '';
      return (s.casteSurname || '').toLowerCase() === surname.toLowerCase();
    });
    setSelectedStudentIds(new Set(matched.map(s => s.id)));
  };

  // Execute Bulk Profile Update
  const handleApplyBulkUpdate = () => {
    const count = selectedStudentIds.size;
    if (count === 0) {
      onToast('⚠️ Please select at least one student to update.');
      return;
    }

    const val = updateValue.trim();
    if (!val) {
      onToast('⚠️ Please enter or select a value to update.');
      return;
    }

    // 1. Build next students array with the update applied
    const nextStudents = students.map(s => {
      if (selectedStudentIds.has(s.id)) {
        return {
          ...s,
          [targetField]: val
        };
      }
      return s;
    });

    // 2. Update React application state, LocalStorage, IndexedDB vault, and Cloud Sync
    onSaveStudents(nextStudents);

    // 4. CRITICAL FIX: Clear selection immediately after applying!
    // This guarantees previous students cannot be accidentally overwritten when selecting next batch!
    setSelectedStudentIds(new Set());

    const fieldLabel =
      targetField === 'casteSurname' ? `Surname to "${val}"` :
      targetField === 'guardianPhone' ? `Parents Mobile No to "${val}"` :
      targetField === 'address' ? `Village/Address to "${val}"` :
      targetField === 'currentClass' ? `Class to "${val}"` :
      targetField === 'section' ? `Section to "${val}"` :
      targetField === 'gender' ? `Gender to "${val}"` :
      `${targetField} to "${val}"`;

    onToast(`✓ Successfully updated ${fieldLabel} for ${count} students! Profiles permanently locked in vault. Selection cleared for next batch.`);
  };

  // Quick single-student inline surname save
  const handleSaveInlineSurname = (studentId: string) => {
    const val = inlineSurnameValue.trim();
    const nextStudents = students.map(s => {
      if (s.id === studentId) {
        return {
          ...s,
          casteSurname: val
        };
      }
      return s;
    });
    onSaveStudents(nextStudents);
    setInlineEditingStudentId(null);
    onToast(`✓ Permanently updated Surname to "${val}" for student!`);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Top Banner Card */}
      <div className="bg-gradient-to-r from-amber-900 via-amber-800 to-amber-950 text-white p-5 rounded-2xl shadow-md border border-amber-700">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Users size={24} className="text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  Bulk Student Profile & Caste/Surname Updater
                </h2>
                <span className="bg-amber-400/20 text-amber-200 border border-amber-400/40 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                  شاگرد پروفائل ۽ ذات اپڊيٽر
                </span>
              </div>
              <p className="text-xs text-amber-100/80 mt-1 max-w-2xl leading-relaxed">
                هڪ ئي ڪلڪ سان چونڊيل شاگردن جي ذات (Surname: Samejo, Rahimoon, Bajeer...) يا ڳوٺ ۽ ٻي معلومات سڀني جي پروفائل ۾ گڏيل طور تي محفوظ ڪريو.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 bg-amber-950/60 p-2 rounded-xl border border-amber-700/60 text-xs">
            <div className="text-center px-3 py-1 bg-amber-900/40 rounded-lg">
              <span className="block font-black text-amber-300 text-sm">{students.length}</span>
              <span className="text-[10px] text-amber-200 uppercase font-semibold">Total Students</span>
            </div>
            <div className="text-center px-3 py-1 bg-amber-400 text-slate-950 rounded-lg font-black shadow-xs">
              <span className="block text-sm leading-tight">{selectedStudentIds.size}</span>
              <span className="text-[10px] uppercase font-bold leading-tight">Selected</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bulk Action Configurator Box */}
      <div className="bg-white border-2 border-amber-200 p-4 sm:p-5 rounded-2xl shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-amber-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-amber-600 text-white flex items-center justify-center font-bold text-xs">
              ⚡
            </span>
            <h3 className="font-black text-slate-900 text-sm">
              Bulk Update Configurator (هڪ ئي وقت ڊيٽا لکڻ وارو باڪس)
            </h3>
          </div>
          <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
            {selectedStudentIds.size} of {filteredStudents.length} Students Selected
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* 1. Target Field */}
          <div className="md:col-span-3 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              1. Field to Update / ڪهڙي معلومات بدلائڻي آهي:
            </label>
            <select
              value={targetField}
              onChange={(e) => {
                const f = e.target.value as any;
                setTargetField(f);
                if (f === 'casteSurname') setUpdateValue('Samejo');
                else if (f === 'guardianPhone') setUpdateValue('03');
                else if (f === 'address') setUpdateValue('Village ');
                else if (f === 'currentClass') setUpdateValue('Class 1');
                else if (f === 'section') setUpdateValue('A');
                else if (f === 'gender') setUpdateValue('Male');
                else if (f === 'bloodGroup') setUpdateValue('O+');
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 cursor-pointer"
            >
              <option value="casteSurname">🏷️ Caste / Surname (ذات / قوم)</option>
              <option value="guardianPhone">📱 Parents Mobile No (والدين موبائل نمبر)</option>
              <option value="address">📍 Village / Address (ڳوٺ / رهائش)</option>
              <option value="currentClass">🏫 Current Class (ڪلاس)</option>
              <option value="section">🔤 Section (سيڪشن)</option>
              <option value="gender">🚻 Gender (جنس)</option>
              <option value="admissionDate">📅 Admission Date (داخل تاريخ)</option>
              <option value="bloodGroup">🩸 Blood Group (بلڊ گروپ)</option>
            </select>
          </div>

          {/* 2. New Value Input & Quick Selector */}
          <div className="md:col-span-6 space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              2. New Common Value / نئون قدر (جيڪو سڀني تي لڳائڻو آهي):
            </label>

            {targetField === 'gender' ? (
              <div className="flex gap-2">
                {(['Male', 'Female'] as Gender[]).map(g => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setUpdateValue(g)}
                    className={`flex-1 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer border ${
                      updateValue === g
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {g === 'Male' ? '👦 Male (ڇوڪرو)' : '👧 Female (ڇوڪري)'}
                  </button>
                ))}
              </div>
            ) : targetField === 'currentClass' ? (
              <select
                value={updateValue}
                onChange={(e) => setUpdateValue(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500"
              >
                {ALL_CLASSES.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            ) : targetField === 'section' ? (
              <div className="flex gap-2">
                {(['A', 'B', 'C', 'General'] as Section[]).map(sec => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setUpdateValue(sec)}
                    className={`flex-1 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer border ${
                      updateValue === sec
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    Section {sec}
                  </button>
                ))}
              </div>
            ) : targetField === 'admissionDate' ? (
              <input
                type="date"
                value={updateValue}
                onChange={(e) => setUpdateValue(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 font-mono"
              >
              </input>
            ) : (
              <div className="space-y-2">
                <input
                  type={targetField === 'guardianPhone' ? 'tel' : 'text'}
                  value={updateValue}
                  onChange={(e) => setUpdateValue(e.target.value)}
                  placeholder={
                    targetField === 'casteSurname'
                      ? 'Type surname e.g. Samejo, Rahimoon, Bajeer...'
                      : targetField === 'guardianPhone'
                      ? 'Type parent mobile e.g. 0349-1434794'
                      : 'Type village or address e.g. Village Mithrio Charan...'
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-base sm:text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500"
                />

                {/* Quick Chips for Common Surnames */}
                {targetField === 'casteSurname' && (
                  <div className="space-y-1">
                    <span className="text-[10.5px] font-bold text-slate-500">
                      Quick Surnames / مشهور ذاتيون (ڪلڪ ڪريو):
                    </span>
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1 bg-slate-50 rounded-xl border border-slate-200">
                      {COMMON_SINDHI_SURNAMES.map(surname => (
                        <button
                          key={surname}
                          type="button"
                          onClick={() => setUpdateValue(surname)}
                          className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                            updateValue.toLowerCase() === surname.toLowerCase()
                              ? 'bg-amber-600 text-white shadow-2xs'
                              : 'bg-white text-slate-700 border border-slate-200 hover:border-amber-400 hover:text-amber-800'
                          }`}
                        >
                          {surname}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Execute Button */}
          <div className="md:col-span-3 flex flex-col justify-end">
            <button
              type="button"
              onClick={handleApplyBulkUpdate}
              disabled={selectedStudentIds.size === 0 || !updateValue.trim()}
              className="w-full py-3 px-4 rounded-xl font-black text-xs text-white shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800"
            >
              <Save size={16} />
              <span>
                Update {selectedStudentIds.size} Students Profiles (اپڊيٽ ڪريو)
              </span>
            </button>
            <p className="text-[10px] text-center text-slate-500 mt-1 font-semibold">
              Persisted permanently into IndexedDB Vault
            </p>
          </div>
        </div>
      </div>

      {/* Filter Bar & Student Selection Controls */}
      <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-xs space-y-3">
        {/* Row 1: Class Tabs & Search */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Class Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto w-full md:w-auto">
            <button
              onClick={() => setClassFilter('All')}
              className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                classFilter === 'All'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Classes ({students.length})
            </button>
            {ALL_CLASSES.map(cls => {
              const count = students.filter(s => s.currentClass === cls && s.status !== 'Struck Off').length;
              if (count === 0 && classFilter !== cls) return null;
              return (
                <button
                  key={cls}
                  onClick={() => setClassFilter(cls)}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                    classFilter === cls
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cls} ({count})
                </button>
              );
            })}
          </div>

          {/* Search Box */}
          <div className="w-full md:w-72 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Student, Father, Roll, Caste..."
              className="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl pl-8.5 pr-3 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-amber-500 font-medium"
            />
          </div>
        </div>

        {/* Row 2: Selection Actions & Missing Surname Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSelectAllFiltered}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <CheckSquare size={13} className="text-amber-600" />
              <span>Select All Filtered ({filteredStudents.length})</span>
            </button>
            <button
              onClick={handleDeselectAll}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold transition-colors cursor-pointer"
            >
              Deselect All
            </button>
            <button
              onClick={() => setMissingSurnameOnly(!missingSurnameOnly)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer border flex items-center gap-1.5 ${
                missingSurnameOnly
                  ? 'bg-rose-50 text-rose-800 border-rose-300 ring-1 ring-rose-200'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <AlertCircle size={13} className={missingSurnameOnly ? 'text-rose-600' : 'text-slate-400'} />
              <span>Only Missing Surname (جن جي ذات ناهي لکيل)</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-slate-600 font-semibold">
            <span>Showing: <strong className="text-slate-900">{filteredStudents.length}</strong></span>
            <span>•</span>
            <span className="text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-md font-bold border border-amber-200">
              {selectedStudentIds.size} Selected
            </span>
          </div>
        </div>

        {/* Warning if selected students belong to other classes / are hidden */}
        {hiddenSelectedCount > 0 && (
          <div className="bg-amber-50 border border-amber-300 p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="text-amber-600 shrink-0" />
              <span>
                <strong>{hiddenSelectedCount} students</strong> from other classes or hidden by search are currently selected.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRemoveHiddenSelected}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-[11px] cursor-pointer"
              >
                Deselect Hidden ({hiddenSelectedCount})
              </button>
              <button
                type="button"
                onClick={handleDeselectAll}
                className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-bold text-[11px] cursor-pointer"
              >
                Clear All Selection
              </button>
            </div>
          </div>
        )}

        {/* Selected Students Chips Bar */}
        {selectedStudentsList.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-xl space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700 flex items-center gap-1.5 text-[11px]">
                <Users size={13} className="text-amber-600" />
                <span>Currently Selected for Bulk Update ({selectedStudentsList.length}):</span>
              </span>
              <button
                type="button"
                onClick={handleDeselectAll}
                className="text-rose-600 hover:text-rose-800 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={12} />
                <span>Clear All Selection</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1 bg-white rounded-lg border border-slate-200">
              {selectedStudentsList.map(s => (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 bg-amber-50 text-amber-950 border border-amber-300 text-[10.5px] font-bold px-2 py-0.5 rounded-md"
                >
                  <span>{s.name} ({s.currentClass}{s.casteSurname ? ` - ${s.casteSurname}` : ''})</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveFromSelection(s.id)}
                    className="text-amber-700 hover:text-rose-700 p-0.5 rounded cursor-pointer"
                    title={`Remove ${s.name} from selection`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Student List Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200 text-left">
                <th className="p-3 w-12 text-center">
                  <input
                    type="checkbox"
                    checked={filteredStudents.length > 0 && selectedStudentIds.size === filteredStudents.length}
                    onChange={(e) => {
                      if (e.target.checked) handleSelectAllFiltered();
                      else handleDeselectAll();
                    }}
                    className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer w-4 h-4"
                  />
                </th>
                <th className="p-3 w-12 text-center font-mono">S#</th>
                <th className="p-3 w-20 text-center font-mono">Roll / GR</th>
                <th className="p-3 min-w-[150px]">Student Name (شاگرد جو نالو)</th>
                <th className="p-3 min-w-[140px]">Father's Name (پيءُ جو نالو)</th>
                <th className="p-3 min-w-[100px] text-center">Class & Sec</th>
                <th className="p-3 min-w-[140px]">Current Caste / Surname (موجوده ذات)</th>
                <th className="p-3 min-w-[150px]">Village / Address (ڳوٺ / پتو)</th>
                <th className="p-3 w-24 text-center">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-400 font-medium">
                    No students found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((std, idx) => {
                  const isSelected = selectedStudentIds.has(std.id);
                  const isInlineEditing = inlineEditingStudentId === std.id;

                  return (
                    <tr
                      key={std.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-amber-50/70 hover:bg-amber-100/60' : idx % 2 === 0 ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/40 hover:bg-slate-100/60'
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleStudent(std.id)}
                          className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer w-4 h-4"
                        />
                      </td>

                      {/* S# */}
                      <td className="p-3 text-center font-mono font-bold text-slate-500">
                        {idx + 1}
                      </td>

                      {/* Roll & GR */}
                      <td className="p-3 text-center font-mono text-[11px]">
                        <span className="font-bold text-slate-900">R-{std.rollNo}</span>
                        {std.grNo && (
                          <span className="block text-[9.5px] text-slate-400">GR-{std.grNo}</span>
                        )}
                      </td>

                      {/* Student Name */}
                      <td className="p-3 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          {std.photoUrl ? (
                            <img
                              src={std.photoUrl}
                              alt={std.name}
                              className="w-7 h-7 rounded-full object-cover border border-slate-300 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-[10px] shrink-0">
                              {std.name.charAt(0)}
                            </div>
                          )}
                          <span>{std.name}</span>
                        </div>
                      </td>

                      {/* Father Name */}
                      <td className="p-3 text-slate-700 font-medium">
                        {std.fatherName || '—'}
                      </td>

                      {/* Class & Section */}
                      <td className="p-3 text-center font-semibold text-slate-800">
                        <span className="bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 text-[11px]">
                          {std.currentClass} {std.section ? `(${std.section})` : ''}
                        </span>
                      </td>

                      {/* Current Caste / Surname */}
                      <td className="p-3">
                        {isInlineEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={inlineSurnameValue}
                              onChange={(e) => setInlineSurnameValue(e.target.value)}
                              placeholder="Surname"
                              className="w-24 bg-white border border-amber-400 rounded px-2 py-1 text-xs font-bold focus:ring-1 focus:ring-amber-500"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveInlineSurname(std.id)}
                              className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                              title="Save"
                            >
                              <Check size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEditingStudentId(null)}
                              className="p-1 rounded bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
                              title="Cancel"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ) : std.casteSurname ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-amber-900 bg-amber-100/90 border border-amber-300/80 px-2 py-0.5 rounded-md text-[11px]">
                              {std.casteSurname}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setInlineEditingStudentId(std.id);
                                setInlineSurnameValue(std.casteSurname || '');
                              }}
                              className="text-slate-400 hover:text-amber-700 p-0.5 cursor-pointer"
                              title="Edit Surname"
                            >
                              <Edit2 size={11} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setInlineEditingStudentId(std.id);
                              setInlineSurnameValue(updateValue || '');
                            }}
                            className="text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded text-[10.5px] font-bold hover:bg-rose-100 cursor-pointer flex items-center gap-1"
                          >
                            <span>+ Set Surname</span>
                          </button>
                        )}
                      </td>

                      {/* Address / Village */}
                      <td className="p-3 text-slate-600 font-medium truncate max-w-[160px]" title={std.address}>
                        {std.address || '—'}
                      </td>

                      {/* Quick Action Button */}
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            // Quick apply currently selected updateValue to this student WITHOUT modifying selectedStudentIds
                            const nextStudents = students.map(s => {
                              if (s.id === std.id) {
                                return {
                                  ...s,
                                  [targetField]: updateValue.trim()
                                };
                              }
                              return s;
                            });
                            onSaveStudents(nextStudents);
                            onToast(`✓ Permanently updated ${targetField} for ${std.name}!`);
                          }}
                          className="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[10.5px] transition-colors cursor-pointer"
                          title={`Apply "${updateValue}" directly to this student`}
                        >
                          Apply "{updateValue.length > 8 ? updateValue.slice(0, 8) + '...' : updateValue}"
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
