import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpenCheck,
  Search,
  Filter,
  Printer,
  Download,
  Eye,
  Trash2,
  GraduationCap,
  Sparkles,
  AlertCircle,
  CheckCircle,
  Archive,
  UserPlus,
  ArrowRight,
  Baby,
  X,
  Save,
  Check,
  Upload
} from 'lucide-react';
import { Student, InstitutionalSettings, StudentClass, DigitalArchiveEntry } from '../types';
import { ALL_CLASSES, triggerPrint, formatDateToWords } from '../lib/utils';
import { autoHealImportedStudents } from '../lib/csvParser';
import { createArchiveEntry } from '../lib/archiveService';
import { SchoolLogo } from '../components/SchoolLogo';
import { SchoolHeader } from '../components/SchoolHeader';

interface GeneralRegisterViewProps {
  students: Student[];
  settings: InstitutionalSettings;
  onViewStudentProfile: (studentId: string) => void;
  onSaveStudents?: (students: Student[]) => void;
  onAutoArchive?: (entries: DigitalArchiveEntry | DigitalArchiveEntry[]) => void;
  initialRegister?: 'original' | 'kachi';
}

export const GeneralRegisterView: React.FC<GeneralRegisterViewProps> = ({
  students,
  settings,
  onViewStudentProfile,
  onSaveStudents,
  onAutoArchive,
  initialRegister = 'original'
}) => {
  const [activeRegisterTab, setActiveRegisterTab] = useState<'original' | 'kachi'>(initialRegister);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedGender, setSelectedGender] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());

  // Promotion feedback banner state
  const [promotionNotification, setPromotionNotification] = useState<{
    studentName?: string;
    count?: number;
    newGr?: string;
    prevGr?: string;
    startGr?: string;
    endGr?: string;
  } | null>(null);
  const [recentlyPromotedId, setRecentlyPromotedId] = useState<string | null>(null);

  // New Kachi Admission Modal state
  const [isNewKachiModalOpen, setIsNewKachiModalOpen] = useState(false);
  const [kachiFormData, setKachiFormData] = useState({
    kachiRegNo: '',
    name: '',
    fatherName: '',
    casteSurname: 'Samejo',
    gender: 'Male' as 'Male' | 'Female',
    dob: '2021-04-15',
    admissionDate: new Date().toISOString().split('T')[0],
    bFormNo: '43203-',
    fatherCnic: '43203-',
    guardianPhone: '0300-',
    address: 'Ali Goharabad (AGSPM), Larkana',
    conduct: 'Good' as 'Good' | 'Very Good' | 'Exemplary',
    photoUrl: ''
  });

  // Sync with initialRegister if prop changes
  useEffect(() => {
    if (initialRegister) {
      setActiveRegisterTab(initialRegister);
    }
  }, [initialRegister]);

  // Clear selections when switching register tabs
  useEffect(() => {
    setSelectedStudentIds(new Set());
    setSearchQuery('');
    setSelectedClass('all');
  }, [activeRegisterTab]);

  // Helper to determine if a pupil belongs to Kachi / Pre-Primary
  const isKachiStudent = (s: Student) => {
    const c = (s.currentClass || '').trim().toLowerCase();
    return c === 'kachi' || c === 'nursery' || c === 'ece' || c.includes('kachi');
  };

  // Split into Original Register (Class 1 to 8) vs Kachi Register (ECE / Pre-Primary)
  const originalStudents = useMemo(() => students.filter(s => !isKachiStudent(s)), [students]);
  const kachiStudents = useMemo(() => students.filter(isKachiStudent), [students]);

  // Calculate highest numeric G.R. number in the Original General Register
  const highestOriginalGrNo = useMemo(() => {
    let max = 0;
    for (const s of students) {
      if (!isKachiStudent(s) && s.grNo) {
        if (!s.grNo.toUpperCase().startsWith('K') && !s.grNo.toUpperCase().startsWith('ECE')) {
          const num = parseInt(s.grNo.replace(/\D/g, ''), 10);
          if (!isNaN(num) && num > max) {
            max = num;
          }
        }
      }
    }
    return max > 0 ? max : 100;
  }, [students]);

  // Next suggested Kachi registration number
  const nextKachiRegNo = useMemo(() => {
    let max = 0;
    for (const s of kachiStudents) {
      if (s.grNo) {
        const clean = s.grNo.replace(/^K-?/i, '').replace(/\D/g, '');
        const num = parseInt(clean, 10);
        if (!isNaN(num) && num > max) {
          max = num;
        }
      }
    }
    return `K-${max + 1}`;
  }, [kachiStudents]);

  // Base list for currently active register
  const currentRegisterBase = activeRegisterTab === 'original' ? originalStudents : kachiStudents;

  // Sorting
  const sortedStudents = useMemo(() => {
    if (activeRegisterTab === 'original') {
      return [...currentRegisterBase].sort((a, b) => {
        const numA = parseInt(a.grNo.replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(b.grNo.replace(/\D/g, ''), 10) || 0;
        return numA - numB;
      });
    } else {
      return [...currentRegisterBase].sort((a, b) => {
        const numA = parseInt(a.grNo.replace(/^K-?/i, '').replace(/\D/g, ''), 10) || a.rollNo || 0;
        const numB = parseInt(b.grNo.replace(/^K-?/i, '').replace(/\D/g, ''), 10) || b.rollNo || 0;
        return numA - numB;
      });
    }
  }, [currentRegisterBase, activeRegisterTab]);

  // Filtering
  const filteredStudents = useMemo(() => {
    return sortedStudents.filter(student => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        student.name.toLowerCase().includes(q) ||
        student.fatherName.toLowerCase().includes(q) ||
        student.grNo.toLowerCase().includes(q) ||
        student.casteSurname.toLowerCase().includes(q) ||
        (student.bFormNo && student.bFormNo.includes(q));

      const matchesClass =
        selectedClass === 'all' ||
        student.currentClass === selectedClass;

      const matchesGender =
        selectedGender === 'all' ||
        (student.gender || 'Male') === selectedGender;

      const matchesStatus =
        selectedStatus === 'all' ||
        student.status === selectedStatus;

      return matchesSearch && matchesClass && matchesGender && matchesStatus;
    });
  }, [sortedStudents, searchQuery, selectedClass, selectedGender, selectedStatus]);

  // Selection handlers
  const handleToggleSelectAll = () => {
    if (selectedStudentIds.size > 0 && selectedStudentIds.size === filteredStudents.length) {
      setSelectedStudentIds(new Set());
    } else {
      setSelectedStudentIds(new Set(filteredStudents.map(s => s.id)));
    }
  };

  const handleToggleSelectStudent = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Promote single Kachi student to Class 1
  const handlePromoteToClassOne = (studentId: string) => {
    if (!onSaveStudents) return;
    const student = students.find(s => s.id === studentId);
    if (!student) return;

    const lastGr = highestOriginalGrNo;
    const newGrNo = String(lastGr + 1);

    const confirmMsg = `🎓 Promote "${student.name}" to Class 1 (ڪلاس ون ۾ ترقي)?\n\n` +
      `• Student Name: ${student.name} S/D/O ${student.fatherName}\n` +
      `• Current Class: ${student.currentClass} (Kachi Reg: ${student.grNo})\n` +
      `• Promoted To: Class 1\n` +
      `• Auto-Assigned G.R. No: #${newGrNo} (Sequential next after #${lastGr})\n\n` +
      `This pupil will permanently enter the Original General Register. Proceed?`;

    if (window.confirm(confirmMsg)) {
      const today = new Date().toISOString().split('T')[0];
      const remarkNote = `Promoted from Kachi Class to Class 1 (Old Kachi Reg: ${student.grNo}) on ${today}`;

      const updated = students.map(s => {
        if (s.id !== studentId) return s;
        return {
          ...s,
          currentClass: 'Class 1' as const,
          admissionClass: s.admissionClass || 'Class 1',
          grNo: newGrNo,
          remarks: s.remarks ? `${s.remarks} | ${remarkNote}` : remarkNote
        };
      });

      onSaveStudents(updated);
      setRecentlyPromotedId(studentId);
      setActiveRegisterTab('original');
      setPromotionNotification({
        studentName: student.name,
        newGr: newGrNo,
        prevGr: student.grNo
      });
    }
  };

  // Bulk Promote Selected Kachi Pupils to Class 1
  const handleBulkPromoteToClassOne = () => {
    if (!onSaveStudents || selectedStudentIds.size === 0) return;
    const selectedList = students.filter(s => selectedStudentIds.has(s.id) && isKachiStudent(s));
    if (selectedList.length === 0) return;

    const lastGr = highestOriginalGrNo;
    let nextSeqGr = lastGr + 1;
    const startGr = nextSeqGr;
    const endGr = nextSeqGr + selectedList.length - 1;

    const confirmMsg = `🎓 Promote ${selectedList.length} selected Kachi pupils to Class 1?\n\n` +
      `• Auto Sequential G.R. Numbers: #${startGr} to #${endGr} (Continuing from last G.R. #${lastGr})\n` +
      `• All ${selectedList.length} pupils will be enrolled in Class 1 and entered into the Original General Register.\n\n` +
      `Proceed with batch promotion?`;

    if (window.confirm(confirmMsg)) {
      const today = new Date().toISOString().split('T')[0];
      const updated = students.map(s => {
        if (!selectedStudentIds.has(s.id) || !isKachiStudent(s)) return s;
        const assignedGr = String(nextSeqGr++);
        const remarkNote = `Promoted from Kachi Class to Class 1 (Old Kachi Reg: ${s.grNo}) on ${today}`;
        return {
          ...s,
          currentClass: 'Class 1' as const,
          admissionClass: s.admissionClass || 'Class 1',
          grNo: assignedGr,
          remarks: s.remarks ? `${s.remarks} | ${remarkNote}` : remarkNote
        };
      });

      onSaveStudents(updated);
      setSelectedStudentIds(new Set());
      setActiveRegisterTab('original');
      setPromotionNotification({
        count: selectedList.length,
        startGr: String(startGr),
        endGr: String(endGr)
      });
    }
  };

  // Delete handlers
  const handleDeleteSingle = (studentId: string) => {
    if (!onSaveStudents) return;
    const target = students.find(s => s.id === studentId);
    const regName = activeRegisterTab === 'kachi' ? 'Kachi Class Register' : 'Original General Register';
    if (window.confirm(`Are you sure you want to delete ${target?.name || 'this student'} from the ${regName}?`)) {
      const updated = students.filter(s => s.id !== studentId);
      onSaveStudents(updated);
      setSelectedStudentIds(prev => {
        const next = new Set(prev);
        next.delete(studentId);
        return next;
      });
    }
  };

  const handleDeleteSelected = () => {
    if (!onSaveStudents || selectedStudentIds.size === 0) return;
    const count = selectedStudentIds.size;
    const regName = activeRegisterTab === 'kachi' ? 'Kachi Class Register' : 'Original General Register';
    if (window.confirm(`Are you sure you want to permanently delete ${count} selected record${count > 1 ? 's' : ''} from the ${regName}?`)) {
      const updated = students.filter(s => !selectedStudentIds.has(s.id));
      onSaveStudents(updated);
      setSelectedStudentIds(new Set());
    }
  };

  // Auto heal placeholder names
  const handleRepairPlaceholderNames = () => {
    if (!onSaveStudents) return;
    const { healedStudents, healedCount } = autoHealImportedStudents(students);
    if (healedCount > 0) {
      onSaveStudents(healedStudents);
      alert(`✅ Successfully repaired ${healedCount} student records! Authentic names restored.`);
    } else {
      alert('All student names in General Register are already valid.');
    }
  };

  // Open New Kachi Admission modal
  const handleOpenNewKachiModal = () => {
    setKachiFormData({
      kachiRegNo: nextKachiRegNo,
      name: '',
      fatherName: '',
      casteSurname: 'Samejo',
      gender: 'Male',
      dob: '2021-04-15',
      admissionDate: new Date().toISOString().split('T')[0],
      bFormNo: '43203-',
      fatherCnic: '43203-',
      guardianPhone: '0300-',
      address: settings.schoolName ? `Village Mehlani, Dahli` : 'Tharparkar',
      conduct: 'Good',
      photoUrl: ''
    });
    setIsNewKachiModalOpen(true);
  };

  // Submit New Kachi Admission
  const handleSaveKachiAdmission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveStudents) return;
    if (!kachiFormData.name.trim() || !kachiFormData.fatherName.trim()) {
      alert('Please fill in pupil name and father name.');
      return;
    }

    const regNo = kachiFormData.kachiRegNo.trim() || nextKachiRegNo;
    const newKachiStudent: Student = {
      id: `std-${Date.now()}`,
      grNo: regNo,
      rollNo: kachiStudents.length + 1,
      name: kachiFormData.name.trim().toUpperCase(),
      fatherName: kachiFormData.fatherName.trim().toUpperCase(),
      casteSurname: kachiFormData.casteSurname.trim(),
      gender: kachiFormData.gender,
      currentClass: 'Kachi',
      section: 'A',
      dob: kachiFormData.dob,
      bFormNo: kachiFormData.bFormNo.trim(),
      fatherCnic: kachiFormData.fatherCnic.trim(),
      guardianPhone: kachiFormData.guardianPhone.trim(),
      address: kachiFormData.address.trim(),
      admissionDate: kachiFormData.admissionDate,
      admissionClass: 'Kachi',
      conduct: kachiFormData.conduct,
      status: 'Active',
      photoUrl: kachiFormData.photoUrl
    };

    onSaveStudents([...students, newKachiStudent]);
    setIsNewKachiModalOpen(false);
    setActiveRegisterTab('kachi');
    alert(`✅ Pupil "${newKachiStudent.name}" admitted successfully to Kachi Class!\n\n• Kachi Reg No: ${regNo}\n• They are now listed in the Kachi Class General Register.`);
  };

  // Print and Archive handler
  const handlePrintAndArchive = (printAfter: boolean = true) => {
    const isKachi = activeRegisterTab === 'kachi';
    const regTitle = isKachi
      ? `General Register (Kachi / ECE Class) - (${filteredStudents.length} Pupils)`
      : `General Register (G.R. Book Class 1-8) - (${filteredStudents.length} Students)`;

    if (onAutoArchive) {
      const el = document.getElementById('gr-printable-register');
      const htmlContent = el ? el.outerHTML : '';
      const entry = createArchiveEntry({
        title: regTitle,
        category: 'Official Letter',
        fileName: `General_Register_${isKachi ? 'Kachi' : 'Main'}_${Date.now()}.html`,
        htmlContent,
        metadata: {
          registerType: activeRegisterTab,
          class: selectedClass,
          totalStudents: filteredStudents.length,
          academicYear: settings.currentAcademicYear
        }
      });
      onAutoArchive(entry);
    }
    if (printAfter) {
      triggerPrint('landscape');
    } else {
      alert(`✅ ${regTitle} has been saved to the Digital Archive Vault!`);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Register Mode Switcher Tabs */}
      <div className="no-print bg-slate-100 p-2 rounded-2xl flex flex-col sm:flex-row gap-2 border border-slate-200 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveRegisterTab('original')}
          className={`flex-1 py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-3 transition-all cursor-pointer ${
            activeRegisterTab === 'original'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <BookOpenCheck size={20} className={activeRegisterTab === 'original' ? 'text-blue-100' : 'text-blue-600'} />
          <div className="text-left">
            <span className="block leading-tight">Original General Register (Class 1 - 8)</span>
            <span className={`text-[10px] block font-normal ${activeRegisterTab === 'original' ? 'text-blue-100' : 'text-slate-500'}`}>
              اصل جنرل داخلا ۽ خارجا رجسٽر (پرائمري ۽ ايلنمينٽري)
            </span>
          </div>
          <span className={`ml-auto px-2.5 py-1 rounded-full text-xs font-mono font-bold ${
            activeRegisterTab === 'original' ? 'bg-blue-800 text-white' : 'bg-slate-200 text-slate-800'
          }`}>
            {originalStudents.length} Enrolled
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveRegisterTab('kachi')}
          className={`flex-1 py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-3 transition-all cursor-pointer ${
            activeRegisterTab === 'kachi'
              ? 'bg-amber-600 text-white shadow-md'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Baby size={20} className={activeRegisterTab === 'kachi' ? 'text-amber-100' : 'text-amber-600'} />
          <div className="text-left">
            <span className="block leading-tight">Kachi Class General Register</span>
            <span className={`text-[10px] block font-normal ${activeRegisterTab === 'kachi' ? 'text-amber-100' : 'text-slate-500'}`}>
              ڪچي درجو جنرل داخلا رجسٽر (Early Childhood Education / ECE)
            </span>
          </div>
          <span className={`ml-auto px-2.5 py-1 rounded-full text-xs font-mono font-bold ${
            activeRegisterTab === 'kachi' ? 'bg-amber-800 text-white' : 'bg-amber-100 text-amber-900'
          }`}>
            {kachiStudents.length} Pupils
          </span>
        </button>
      </div>

      {/* 2. Promotion Success Banner */}
      {promotionNotification && (
        <div className="no-print bg-emerald-50 border-2 border-emerald-400 rounded-xl p-4 flex items-center justify-between gap-3 text-emerald-950 text-xs shadow-md animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <GraduationCap size={20} />
            </div>
            <div>
              <p className="font-black text-sm text-emerald-900 flex items-center gap-2">
                <span>🎉 Promotion to Class 1 Complete!</span>
                <span className="text-[10px] font-mono bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded-full font-bold">
                  SELD Standard
                </span>
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                {promotionNotification.studentName ? (
                  <>
                    Pupil <strong>{promotionNotification.studentName}</strong> was promoted to <strong>Class 1</strong> and assigned official <strong>G.R. No. #{promotionNotification.newGr}</strong> (sequential after #{highestOriginalGrNo - 1}).
                  </>
                ) : (
                  <>
                    <strong>{promotionNotification.count} pupils</strong> were promoted to <strong>Class 1</strong> and assigned sequential <strong>G.R. Numbers #{promotionNotification.startGr} to #{promotionNotification.endGr}</strong>.
                  </>
                )}
                {' '}They are now permanently recorded in the <strong>Original General Register</strong> below!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPromotionNotification(null)}
            className="p-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* 3. Auto Repair Banner if placeholder students exist */}
      {onSaveStudents && students.some(s => !s.name || s.name.toLowerCase().includes('imported pupil') || s.name.toLowerCase().startsWith('student ') || s.name.toLowerCase().startsWith('pupil ')) && (
        <div className="no-print bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-amber-900 text-xs shadow-xs">
          <div className="flex items-center gap-3">
            <AlertCircle className="text-amber-600 shrink-0" size={20} />
            <div>
              <p className="font-bold">
                Some students in the G.R. Register have placeholder names ("Imported Pupil").
              </p>
              <p className="text-[11px] text-amber-700">
                Click here to auto-restore their real names directly into the G.R. Book.
              </p>
            </div>
          </div>
          <button
            onClick={handleRepairPlaceholderNames}
            className="shrink-0 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles size={15} />
            <span>Auto-Repair Names (نالا درست ڪريو)</span>
          </button>
        </div>
      )}

      {/* 4. Bulk Actions Bar (Delete / Promote) */}
      {selectedStudentIds.size > 0 && onSaveStudents && (
        <div className="no-print bg-slate-900 text-white border border-slate-700 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xl sticky top-2 z-20">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-full bg-blue-500 text-white font-black flex items-center justify-center text-xs shadow-xs">
              {selectedStudentIds.size}
            </span>
            <div>
              <span className="font-bold block text-xs">
                {selectedStudentIds.size} {activeRegisterTab === 'kachi' ? 'Kachi Pupil' : 'G.R. Record'}{selectedStudentIds.size > 1 ? 's' : ''} Selected
              </span>
              <span className="text-[11px] text-slate-300">
                {activeRegisterTab === 'kachi'
                  ? `Promote in bulk to Class 1 with next auto G.R. numbers starting from #${highestOriginalGrNo + 1}`
                  : `Batch operations on selected general register entries.`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeRegisterTab === 'kachi' && (
              <button
                type="button"
                onClick={handleBulkPromoteToClassOne}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer text-xs"
              >
                <GraduationCap size={15} />
                <span>Promote to Class 1 & Assign G.R. (#{highestOriginalGrNo + 1} - #{highestOriginalGrNo + selectedStudentIds.size})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSelectedStudentIds(new Set())}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-colors cursor-pointer text-xs"
            >
              Deselect All
            </button>

            <button
              type="button"
              onClick={handleDeleteSelected}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer text-xs"
            >
              <Trash2 size={14} />
              <span>Delete ({selectedStudentIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* 5. View Header & Action Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            {activeRegisterTab === 'kachi' ? (
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                <Baby size={22} />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                <BookOpenCheck size={22} />
              </div>
            )}
            <div>
              <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
                {activeRegisterTab === 'kachi'
                  ? 'Kachi Class General Register (داخل خارج ڪچي درجو)'
                  : 'Original General Register (اصل داخل خارج رجسٽر / G.R. Book)'}
                <span className={`text-[10px] font-sans font-extrabold px-2 py-0.5 rounded-md uppercase ${
                  activeRegisterTab === 'kachi'
                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                    : 'bg-blue-100 text-blue-800 border border-blue-300'
                }`}>
                  {activeRegisterTab === 'kachi' ? 'ECE Register' : 'Class 1 - 8'}
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeRegisterTab === 'kachi'
                  ? 'Early Childhood Education admission roster. When promoted to Class 1, pupils receive auto sequential G.R. numbers.'
                  : `Permanent institutional Dakhil Kharij records. Last assigned G.R. No: #${highestOriginalGrNo}.`}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeRegisterTab === 'kachi' && onSaveStudents && (
            <button
              type="button"
              onClick={handleOpenNewKachiModal}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
            >
              <UserPlus size={15} />
              <span>+ New Kachi Admission (نئين داخلا)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handlePrintAndArchive(false)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs border border-indigo-200 shadow-2xs transition-colors cursor-pointer"
            title="Save copy to Digital Archive Vault"
          >
            <Archive size={15} />
            <span>Archive to Vault</span>
          </button>

          <button
            type="button"
            onClick={() => handlePrintAndArchive(true)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-white font-bold text-xs shadow-xs transition-colors cursor-pointer ${
              activeRegisterTab === 'kachi' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            <Printer size={16} />
            <span>Print {activeRegisterTab === 'kachi' ? 'Kachi G.R. Sheet' : 'Official G.R. Sheet'}</span>
          </button>
        </div>
      </div>

      {/* 6. Filter Bar */}
      <div className="no-print bg-white p-4 rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className={activeRegisterTab === 'original' ? 'sm:col-span-5 relative' : 'sm:col-span-8 relative'}>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={activeRegisterTab === 'kachi' ? "Search Kachi pupil by name, father name, reg no, caste..." : "Search G.R. Number, pupil name, father name, caste..."}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg pl-9 pr-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all placeholder:text-slate-400 font-medium"
          />
        </div>

        {activeRegisterTab === 'original' && (
          <div className="sm:col-span-3">
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Primary Classes (Class 1 - 8)</option>
              {ALL_CLASSES.filter(c => c !== 'Kachi' && c !== 'Nursery' && c !== 'ECE').map(cls => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          </div>
        )}

        <div className="sm:col-span-2">
          <select
            value={selectedGender}
            onChange={(e) => setSelectedGender(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Genders (سڀ)</option>
            <option value="Male">Male (ڇوڪرا)</option>
            <option value="Female">Female (ڇوڪريون)</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active Enrolled</option>
            <option value="Transferred">Transferred</option>
            <option value="Struck Off">Struck Off</option>
            <option value="Passed Out">Passed Out</option>
          </select>
        </div>
      </div>

      {/* 7. Master General Register Document Table (Original or Kachi) */}
      <div id="gr-printable-register" className="printable-area landscape-print bg-white text-slate-900 border border-slate-300 rounded-xl shadow-xs p-4 md:p-6 relative">
        {/* Print Styles for landscape table */}
        <style dangerouslySetInnerHTML={{ __html: `
          @media print {
            @page {
              size: landscape;
              margin: 6mm 4mm;
            }
            .printable-area {
              max-width: 100% !important;
              width: 100% !important;
              padding: 0 !important;
              margin: 0 !important;
              border: none !important;
              box-shadow: none !important;
              overflow: visible !important;
            }
            .overflow-x-auto {
              overflow: visible !important;
              width: 100% !important;
            }
            table {
              width: 100% !important;
              border-collapse: collapse !important;
              font-size: 8.5pt !important;
              page-break-inside: auto !important;
            }
            thead {
              display: table-header-group !important;
            }
            tbody tr {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            th {
              padding: 3px 4px !important;
              background-color: #f1f5f9 !important;
              -webkit-print-color-adjust: exact !important;
              border: 1px solid #1e293b !important;
            }
            td {
              padding: 2.5px 3.5px !important;
              border: 1px solid #1e293b !important;
              font-size: 8.5pt !important;
            }
            .no-print {
              display: none !important;
            }
          }
        ` }} />
        
        {/* Printable Official Header */}
        <SchoolHeader
          settings={settings}
          title={
            activeRegisterTab === 'kachi'
              ? "GENERAL REGISTER OF ADMISSIONS - KACHI / ECE CLASS"
              : "GENERAL REGISTER OF ADMISSIONS AND WITHDRAWALS (DAKHIL KHARIJ)"
          }
          sindhiTitle={
            activeRegisterTab === 'kachi'
              ? "جنرل داخلا ۽ خارجا رجسٽر (ڪچي درجو / ECE)"
              : "جنرل داخلا ۽ خارجا رجسٽر (داخل خارج)"
          }
          logoSize={76}
        />

        {/* Sub-Header Audit Info */}
        <div className="flex justify-between items-center text-[10px] font-mono font-bold text-slate-700 my-2 px-1 border-b border-slate-300 pb-1">
          <span>
            {activeRegisterTab === 'kachi'
              ? `REGISTER: KACHI / ECE CLASS • TOTAL ENROLLED: ${filteredStudents.length} PUPILS`
              : `REGISTER: MASTER G.R. BOOK (CLASS 1 - 8) • LAST ASSIGNED G.R. NO: #${highestOriginalGrNo}`}
          </span>
          <span>
            FILTER: GENDER ({selectedGender.toUpperCase()}) • STATUS ({selectedStatus.toUpperCase()}) • PRINT TOTAL: {filteredStudents.length} RECORDS
          </span>
        </div>

        {/* Authentic Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px] border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-800 text-center">
                {onSaveStudents && (
                  <th className="border border-slate-800 p-1.5 w-8 no-print text-center">
                    <input
                      type="checkbox"
                      checked={filteredStudents.length > 0 && selectedStudentIds.size === filteredStudents.length}
                      onChange={handleToggleSelectAll}
                      className="w-3.5 h-3.5 rounded border-slate-400 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      title="Select all"
                    />
                  </th>
                )}
                <th className="border border-slate-800 p-1.5 w-12 text-center">
                  {activeRegisterTab === 'kachi' ? 'Kachi Reg.' : 'G.R.'}
                  <br/>
                  <span className="text-[8.5px] font-normal font-sans">
                    {activeRegisterTab === 'kachi' ? 'ڪچي نمبر' : 'نمبر'}
                  </span>
                </th>
                <th className="border border-slate-800 p-1.5 w-12 text-center">
                  Photo<br/><span className="text-[8.5px] font-normal">تصوير</span>
                </th>
                <th className="border border-slate-800 p-1.5 w-18">
                  Adm. Date<br/><span className="text-[8.5px] font-normal">داخل تاريخ</span>
                </th>
                <th className="border border-slate-800 p-1.5 min-w-[120px]">
                  Pupil's Full Name<br/><span className="text-[8.5px] font-normal">شاگرد جو نالو</span>
                </th>
                <th className="border border-slate-800 p-1.5 min-w-[120px]">
                  Father's Name<br/><span className="text-[8.5px] font-normal">پيءُ جو نالو</span>
                </th>
                <th className="border border-slate-800 p-1.5 w-18">
                  Caste / Surname<br/><span className="text-[8.5px] font-normal">قوم / ذات</span>
                </th>
                <th className="border border-slate-800 p-1.5 w-16 text-center">
                  Gender<br/><span className="text-[8.5px] font-normal">جنس</span>
                </th>
                <th className="border border-slate-800 p-1.5 min-w-[130px]">
                  Date of Birth (Figures & Words)<br/><span className="text-[8.5px] font-normal">ڄم جي تاريخ</span>
                </th>
                <th className="border border-slate-800 p-1.5 w-16 text-center">
                  Adm. Class<br/><span className="text-[8.5px] font-normal">داخل درجو</span>
                </th>
                <th className="border border-slate-800 p-1.5 w-16 text-center">
                  Curr. Class<br/><span className="text-[8.5px] font-normal">موجوده</span>
                </th>
                <th className="border border-slate-800 p-1.5 w-18 text-center">
                  Leaving Date<br/><span className="text-[8.5px] font-normal">ڇڏڻ تاريخ</span>
                </th>
                <th className="border border-slate-800 p-1.5 min-w-[110px]">
                  Reason of Leaving<br/><span className="text-[8.5px] font-normal">اسڪول ڇڏڻ جو سبب</span>
                </th>
                <th className="border border-slate-800 p-1.5 w-16 text-center">
                  Conduct<br/><span className="text-[8.5px] font-normal">چال چلت</span>
                </th>
                <th className="border border-slate-800 p-1.5 min-w-[90px] no-print text-center">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={onSaveStudents ? 15 : 14} className="text-center py-10 text-slate-500 font-medium">
                    {activeRegisterTab === 'kachi' ? (
                      <div className="space-y-2">
                        <p className="text-slate-600 font-bold">No pupils currently admitted in Kachi Class.</p>
                        {onSaveStudents && (
                          <button
                            type="button"
                            onClick={handleOpenNewKachiModal}
                            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <UserPlus size={14} />
                            <span>Admit New Pupil to Kachi Class</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      'No General Register entries found.'
                    )}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => {
                  const isSelected = selectedStudentIds.has(student.id);
                  const isFemale = student.gender === 'Female';
                  const isJustPromoted = recentlyPromotedId === student.id;

                  return (
                    <tr
                      key={student.id}
                      className={`border-b border-slate-800 text-slate-900 transition-colors ${
                        isJustPromoted
                          ? 'bg-emerald-100 font-bold ring-2 ring-emerald-500'
                          : isSelected
                          ? 'bg-rose-50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      {onSaveStudents && (
                        <td className="border border-slate-800 p-1 text-center no-print">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => handleToggleSelectStudent(student.id, e)}
                            className="w-3.5 h-3.5 rounded border-slate-400 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="border border-slate-800 p-1.5 text-center font-mono font-bold text-slate-950">
                        {student.grNo}
                      </td>
                      <td className="border border-slate-800 p-1 text-center">
                        {student.photoUrl ? (
                          <img
                            src={student.photoUrl}
                            alt={student.name}
                            className="w-8 h-9 object-cover rounded border border-slate-400 mx-auto shadow-2xs"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className={`w-8 h-9 rounded border flex flex-col items-center justify-center mx-auto text-[9px] font-bold ${
                            isFemale 
                              ? 'bg-rose-50 border-rose-300 text-rose-700' 
                              : 'bg-blue-50 border-blue-300 text-blue-700'
                          }`}>
                            <span className="leading-none">{student.name ? student.name.charAt(0).toUpperCase() : 'S'}</span>
                            <span className="text-[7.5px] opacity-75 mt-0.5">{isFemale ? 'F' : 'M'}</span>
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-800 p-1.5 text-center font-mono text-[9.5px]">
                        {student.admissionDate}
                      </td>
                      <td className="border border-slate-800 p-1.5 font-bold">
                        {student.name}
                        {isJustPromoted && (
                          <span className="ml-1.5 text-[9px] bg-emerald-600 text-white px-1.5 py-0.2 rounded font-sans font-bold uppercase">
                            Promoted
                          </span>
                        )}
                      </td>
                      <td className="border border-slate-800 p-1.5">
                        {student.fatherName}
                      </td>
                      <td className="border border-slate-800 p-1.5 text-center">
                        {student.casteSurname}
                      </td>
                      <td className="border border-slate-800 p-1.5 text-center font-semibold text-[9.5px]">
                        <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${
                          isFemale
                            ? 'bg-pink-100 text-pink-800 border border-pink-300'
                            : 'bg-blue-100 text-blue-800 border border-blue-300'
                        }`}>
                          {isFemale ? 'Female (ڇوڪري)' : 'Male (ڇوڪرو)'}
                        </span>
                      </td>
                      <td className="border border-slate-800 p-1.5">
                        <div className="font-mono font-bold text-[9.5px] text-slate-950">{student.dob}</div>
                        <div className="text-[8.5px] font-semibold text-slate-800 leading-tight mt-0.5">
                          {student.dobWords || formatDateToWords(student.dob)}
                        </div>
                      </td>
                      <td className="border border-slate-800 p-1.5 text-center font-semibold text-[10px]">
                        {student.admissionClass}
                      </td>
                      <td className="border border-slate-800 p-1.5 text-center font-bold text-[10px]">
                        {student.currentClass} {student.section ? `(${student.section})` : ''}
                      </td>
                      <td className="border border-slate-800 p-1.5 text-center font-mono text-[9.5px]">
                        {student.dateOfLeaving || '—'}
                      </td>
                      <td className="border border-slate-800 p-1.5 text-[9.5px]">
                        {student.status === 'Active' ? 'Presently Studying' : student.reasonOfLeaving || student.status}
                      </td>
                      <td className="border border-slate-800 p-1.5 text-center text-[10px]">
                        <span className="font-semibold text-slate-800">{student.conduct || 'Good'}</span>
                      </td>
                      <td className="border border-slate-800 p-1 text-center no-print">
                        <div className="flex items-center justify-center gap-1">
                          {/* Dedicated Action for Kachi Class: Promote to Class 1 with next G.R. number */}
                          {activeRegisterTab === 'kachi' && onSaveStudents && (
                            <button
                              type="button"
                              onClick={() => handlePromoteToClassOne(student.id)}
                              className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] flex items-center gap-1 shadow-2xs transition-transform active:scale-95 cursor-pointer shrink-0"
                              title={`Promote to Class 1 and auto-assign next G.R. No. #${highestOriginalGrNo + 1} in Original Register`}
                            >
                              <GraduationCap size={12} />
                              <span>Promote to Class 1</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onViewStudentProfile(student.id)}
                            className="p-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 transition-colors cursor-pointer"
                            title="View Full Student Dossier"
                          >
                            <Eye size={13} />
                          </button>

                          {onSaveStudents && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSingle(student.id)}
                              className="p-1 rounded bg-rose-100 hover:bg-rose-200 text-rose-700 transition-colors cursor-pointer"
                              title="Delete G.R. Record"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Official Register Footer / Signatures */}
        <div className="mt-8 pt-6 border-t-2 border-slate-900 grid grid-cols-3 text-center text-xs font-bold text-slate-900 page-break-inside-avoid">
          <div>
            <p className="border-b border-dotted border-slate-600 pb-8 mx-6"></p>
            <p className="mt-2">Junior / Incharge Clerk</p>
            <p className="text-[10px] text-slate-600 font-normal">Record Incharge Officer</p>
          </div>
          <div>
            <p className="border-b border-dotted border-slate-600 pb-8 mx-6"></p>
            <p className="mt-2">
              {activeRegisterTab === 'kachi' ? 'Kachi Class Teacher / ECE Incharge' : 'Class Teacher / Supervisor'}
            </p>
            <p className="text-[10px] text-slate-600 font-normal">General Verification</p>
          </div>
          <div>
            <p className="border-b border-dotted border-slate-600 pb-8 mx-6"></p>
            <p className="mt-2">{settings.headmasterName}</p>
            <p className="text-[10px] text-slate-600 font-normal">{settings.headmasterDesignation}</p>
          </div>
        </div>
      </div>

      {/* 8. New Kachi Admission Modal */}
      {isNewKachiModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center text-white">
                  <Baby size={22} />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black tracking-tight">
                    New Kachi Class Admission (ڪچي درجي ۾ نئين داخلا)
                  </h2>
                  <p className="text-xs text-amber-100 font-medium">
                    Pre-Primary / ECE Admission Register (Govt. of Sindh Education Department)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNewKachiModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveKachiAdmission} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kachi Register No (ڪچي رجسٽر نمبر):
                  </label>
                  <input
                    type="text"
                    required
                    value={kachiFormData.kachiRegNo}
                    onChange={e => setKachiFormData({ ...kachiFormData, kachiRegNo: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                  <span className="text-[10px] text-slate-500">Auto suggested sequential Kachi roll.</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Admission Date (داخل تاريخ):
                  </label>
                  <input
                    type="date"
                    required
                    value={kachiFormData.admissionDate}
                    onChange={e => setKachiFormData({ ...kachiFormData, admissionDate: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Pupil Full Name (شاگرد جو پورو نالو):
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ALI HYDER"
                    value={kachiFormData.name}
                    onChange={e => setKachiFormData({ ...kachiFormData, name: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 uppercase focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Father's Name (پيءُ جو نالو):
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. GHULAM NABI"
                    value={kachiFormData.fatherName}
                    onChange={e => setKachiFormData({ ...kachiFormData, fatherName: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 uppercase focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Caste / Surname (قوم / ذات):
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Samejo"
                    value={kachiFormData.casteSurname}
                    onChange={e => setKachiFormData({ ...kachiFormData, casteSurname: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Gender (جنس):
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setKachiFormData({ ...kachiFormData, gender: 'Male' })}
                      className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                        kachiFormData.gender === 'Male'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Male (ڇوڪرو)
                    </button>
                    <button
                      type="button"
                      onClick={() => setKachiFormData({ ...kachiFormData, gender: 'Female' })}
                      className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                        kachiFormData.gender === 'Female'
                          ? 'bg-pink-600 text-white border-pink-600 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Female (ڇوڪري)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Date of Birth (ڄم جي تاريخ):
                  </label>
                  <input
                    type="date"
                    required
                    value={kachiFormData.dob}
                    onChange={e => setKachiFormData({ ...kachiFormData, dob: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    B-Form No / ڄم جو فارم:
                  </label>
                  <input
                    type="text"
                    value={kachiFormData.bFormNo}
                    onChange={e => setKachiFormData({ ...kachiFormData, bFormNo: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Guardian Phone / موبائل:
                  </label>
                  <input
                    type="text"
                    value={kachiFormData.guardianPhone}
                    onChange={e => setKachiFormData({ ...kachiFormData, guardianPhone: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Permanent Address / ڳوٺ ۽ پتو:
                  </label>
                  <input
                    type="text"
                    value={kachiFormData.address}
                    onChange={e => setKachiFormData({ ...kachiFormData, address: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Modal Buttons */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsNewKachiModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-black bg-amber-600 hover:bg-amber-700 text-white shadow-md flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
                >
                  <Check size={16} />
                  <span>Save Admission & Add to Kachi Register</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
