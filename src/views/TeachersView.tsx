import React, { useState } from 'react';
import {
  Briefcase,
  Plus,
  Search,
  Phone,
  Mail,
  Award,
  Calendar,
  MapPin,
  Edit2,
  Trash2,
  X,
  UserCheck,
  CheckCircle2,
  FileText,
  Building,
  ArrowRight,
  Printer,
  Camera,
  User,
  Upload,
  Eye,
  Download,
  Sparkles,
  Paperclip,
  Shield,
  FileCheck,
  GraduationCap
} from 'lucide-react';
import { Teacher, TeacherDocument, TeacherDesignation, StaffCategory, StudentClass, InstitutionalSettings, OutwardDakRecord, DigitalArchiveEntry, LeaveRequest } from '../types';
import { ALL_CLASSES, getStaffCategory, calculateServiceDuration } from '../lib/utils';
import { TeacherReportModal } from '../components/TeacherReportModal';
import { TeacherLeaveModal } from '../components/TeacherLeaveModal';
import { BatchTeacherIDCardModal } from '../components/BatchTeacherIDCardModal';

interface TeachersViewProps {
  teachers: Teacher[];
  onSaveTeachers: (teachers: Teacher[]) => void;
  settings: InstitutionalSettings;
  onNavigateToAttendance?: () => void;
  outwardRecords?: OutwardDakRecord[];
  onSaveOutward?: (record: OutwardDakRecord) => void;
  onIssueOutward?: (data: Partial<OutwardDakRecord>) => OutwardDakRecord;
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  leaves?: LeaveRequest[];
  onSaveLeaves?: (leaves: LeaveRequest[]) => void;
}

export const TeachersView: React.FC<TeachersViewProps> = ({
  teachers,
  onSaveTeachers,
  settings,
  onNavigateToAttendance,
  outwardRecords = [],
  onSaveOutward,
  onIssueOutward,
  archive = [],
  onSaveArchive,
  leaves = [],
  onSaveLeaves
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDesignation, setSelectedDesignation] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'Teaching' | 'Non-Teaching'>('all');
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<Set<string>>(new Set());
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);

  // Teacher Documents & AI Scanner States
  const [isScanningDoc, setIsScanningDoc] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [selectedDocType, setSelectedDocType] = useState<TeacherDocument['docType']>('CNIC');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [viewingTeacherDocs, setViewingTeacherDocs] = useState<Teacher | null>(null);
  const [selectedDocPreview, setSelectedDocPreview] = useState<TeacherDocument | null>(null);

  // Teacher Reports Modal State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportSelectedTeacherId, setReportSelectedTeacherId] = useState<string>('');
  const [reportType, setReportType] = useState<'joining' | 'relieving'>('joining');

  // Teacher Leave Modal State
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [leaveSelectedTeacherId, setLeaveSelectedTeacherId] = useState<string>('');
  const [isTeacherIdCardModalOpen, setIsTeacherIdCardModalOpen] = useState(false);

  // Category counts
  const teachingCount = teachers.filter(t => getStaffCategory(t) === 'Teaching').length;
  const nonTeachingCount = teachers.filter(t => getStaffCategory(t) === 'Non-Teaching').length;

  const [formData, setFormData] = useState<Partial<Teacher>>({
    personalNo: '',
    name: '',
    fatherName: '',
    designation: 'PST',
    staffCategory: 'Teaching',
    bpsGrade: 14,
    cnic: '43203-',
    mobile: '0300-',
    email: '',
    qualification: 'B.A / B.Ed',
    dob: '1988-03-15',
    retirementDate: '2048-03-15',
    joiningDate: '2016-01-01',
    currentSchoolJoiningDate: '2020-01-01',
    assignedClasses: ['Class 1', 'Class 2'],
    assignedSubjects: ['Sindhi Language', 'Mathematics'],
    status: 'Active',
    address: 'Larkana, Sindh',
    photoUrl: undefined,
    documents: []
  });

  const filteredTeachers = teachers.filter(teacher => {
    const matchesSearch =
      teacher.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.personalNo.includes(searchQuery) ||
      teacher.cnic.includes(searchQuery) ||
      teacher.mobile.includes(searchQuery);

    const matchesDesignation = selectedDesignation === 'all' || teacher.designation === selectedDesignation;
    const cat = getStaffCategory(teacher);
    const matchesCategory = selectedCategory === 'all' || cat === selectedCategory;

    return matchesSearch && matchesDesignation && matchesCategory;
  });

  const handleOpenAddModal = () => {
    setFormData({
      personalNo: String(10482910 + teachers.length + 1),
      name: '',
      fatherName: '',
      designation: 'JEST',
      staffCategory: 'Teaching',
      bpsGrade: 14,
      cnic: '43203-',
      mobile: '0300-',
      email: '',
      qualification: 'B.Sc (Hons), B.Ed',
      dob: '1990-01-01',
      retirementDate: '2050-01-01',
      joiningDate: '2018-04-01',
      currentSchoolJoiningDate: '2021-09-01',
      assignedClasses: ['Class 6', 'Class 7'],
      assignedSubjects: ['General Science', 'English Language'],
      status: 'Active',
      address: 'Ali Goharabad, Larkana',
      photoUrl: undefined,
      documents: []
    });
    setEditingTeacher(null);
    setScanMessage(null);
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    const cat = getStaffCategory(teacher);
    setFormData({
      ...teacher,
      staffCategory: cat,
      dob: teacher.dob || '',
      retirementDate: teacher.retirementDate || '',
      assignedClasses: cat === 'Non-Teaching' ? [] : (teacher.assignedClasses || []),
      assignedSubjects: cat === 'Non-Teaching' ? [] : (teacher.assignedSubjects || []),
      documents: teacher.documents || []
    });
    setScanMessage(null);
    setIsAddModalOpen(true);
  };

  const handleScanAndAddDocument = async (file: File) => {
    if (!file) return;
    setIsScanningDoc(true);
    setScanMessage('Processing document image & running AI scan...');

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = reader.result as string;

        const docType = selectedDocType;
        const title = newDocTitle.trim() || `${docType} (${file.name})`;
        const newDoc: TeacherDocument = {
          id: `doc-${Date.now()}`,
          docType,
          title,
          fileUrl: base64Data,
          fileName: file.name,
          fileType: file.type,
          fileSize: `${(file.size / 1024).toFixed(1)} KB`,
          uploadedAt: new Date().toISOString().split('T')[0]
        };

        const existingDocs = formData.documents || [];
        const updatedDocs = [...existingDocs, newDoc];

        let scanResult: any = null;
        try {
          const response = await fetch('/api/scan-teacher-doc', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: base64Data, docType })
          });
          if (response.ok) {
            const resData = await response.json();
            if (resData.data && typeof resData.data === 'object') {
              scanResult = resData.data;
            } else {
              let jsonText = resData.text || '';
              if (jsonText.includes('```json')) {
                jsonText = jsonText.split('```json')[1].split('```')[0].trim();
              } else if (jsonText.includes('```')) {
                jsonText = jsonText.split('```')[1].split('```')[0].trim();
              }
              scanResult = JSON.parse(jsonText);
            }
          }
        } catch (err) {
          console.warn('AI Document Scan Server Call Warning:', err);
        }

        // Fallback regex extractor if offline or API unavailable
        if (!scanResult || Object.keys(scanResult).length === 0) {
          scanResult = {};
          const cnicMatch = file.name.match(/\d{5}-\d{7}-\d/);
          if (cnicMatch) scanResult.cnic = cnicMatch[0];
          const pNoMatch = file.name.match(/\b10\d{6}\b/);
          if (pNoMatch) scanResult.personalNo = pNoMatch[0];
        }

        const newForm = { ...formData, documents: updatedDocs };
        const updatedFields: string[] = [];

        if (scanResult) {
          if (scanResult.name && scanResult.name.trim()) {
            newForm.name = scanResult.name.trim();
            updatedFields.push('Full Name');
          }
          if (scanResult.fatherName && scanResult.fatherName.trim()) {
            newForm.fatherName = scanResult.fatherName.trim();
            updatedFields.push("Father's Name");
          }
          if (scanResult.cnic && scanResult.cnic.trim()) {
            newForm.cnic = scanResult.cnic.trim();
            updatedFields.push('CNIC');
          }
          if (scanResult.personalNo && scanResult.personalNo.trim()) {
            newForm.personalNo = scanResult.personalNo.trim();
            updatedFields.push('Personal No');
          }
          if (scanResult.designation && scanResult.designation.trim()) {
            newForm.designation = scanResult.designation.trim() as any;
            newForm.staffCategory = getStaffCategory({ designation: newForm.designation });
            updatedFields.push('Designation');
          }
          if (scanResult.bpsGrade && Number(scanResult.bpsGrade)) {
            newForm.bpsGrade = Number(scanResult.bpsGrade);
            updatedFields.push('BPS Grade');
          }
          if (scanResult.qualification && scanResult.qualification.trim()) {
            newForm.qualification = scanResult.qualification.trim();
            updatedFields.push('Qualification');
          }
          if (scanResult.dob && scanResult.dob.trim()) {
            newForm.dob = scanResult.dob.trim();
            const parts = newForm.dob.split('-');
            if (parts.length === 3) {
              const retYear = parseInt(parts[0], 10) + 60;
              newForm.retirementDate = `${retYear}-${parts[1]}-${parts[2]}`;
            }
            updatedFields.push('Date of Birth');
          }
          if (scanResult.joiningDate && scanResult.joiningDate.trim()) {
            newForm.joiningDate = scanResult.joiningDate.trim();
            updatedFields.push('Govt Service Joining Date');
          }
          if (scanResult.currentSchoolJoiningDate && scanResult.currentSchoolJoiningDate.trim()) {
            newForm.currentSchoolJoiningDate = scanResult.currentSchoolJoiningDate.trim();
            updatedFields.push('This School Joining Date');
          }
          if (scanResult.mobile && scanResult.mobile.trim()) {
            newForm.mobile = scanResult.mobile.trim();
            updatedFields.push('Mobile');
          }
          if (scanResult.email && scanResult.email.trim()) {
            newForm.email = scanResult.email.trim();
            updatedFields.push('Email');
          }
          if (scanResult.address && scanResult.address.trim()) {
            newForm.address = scanResult.address.trim();
            updatedFields.push('Address');
          }
        }

        setFormData(newForm);
        setNewDocTitle('');
        setIsScanningDoc(false);

        if (updatedFields.length > 0) {
          setScanMessage(`✨ AI Scan Successful! Auto-populated fields: ${updatedFields.join(', ')}`);
        } else {
          setScanMessage(`✅ Document successfully uploaded & attached to teacher profile.`);
        }
        setTimeout(() => setScanMessage(null), 7000);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error(err);
      setIsScanningDoc(false);
      setScanMessage('Failed to process file.');
    }
  };

  const handleToggleSelectAll = () => {
    if (selectedTeacherIds.size > 0 && selectedTeacherIds.size === filteredTeachers.length) {
      setSelectedTeacherIds(new Set());
    } else {
      setSelectedTeacherIds(new Set(filteredTeachers.map(t => t.id)));
    }
  };

  const handleToggleSelectTeacher = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedTeacherIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleDeleteTeacher = (teacherId: string) => {
    if (window.confirm('Are you sure you want to remove this staff member from records?')) {
      const updated = teachers.filter(t => t.id !== teacherId);
      onSaveTeachers(updated);
      setSelectedTeacherIds(prev => {
        const next = new Set(prev);
        next.delete(teacherId);
        return next;
      });
    }
  };

  const handleDeleteSelectedTeachers = () => {
    if (selectedTeacherIds.size === 0) return;
    const count = selectedTeacherIds.size;
    if (window.confirm(`Are you sure you want to permanently remove ${count} selected staff member${count > 1 ? 's' : ''} from institutional records?`)) {
      const updated = teachers.filter(t => !selectedTeacherIds.has(t.id));
      onSaveTeachers(updated);
      setSelectedTeacherIds(new Set());
    }
  };

  const handleSubmitTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.personalNo) {
      alert('Please fill out Teacher Name and Personal Number.');
      return;
    }

    const staffCat = formData.staffCategory || getStaffCategory(formData);
    const isNonTeaching = staffCat === 'Non-Teaching';

    // Auto compute 60-year retirement date if not set
    let finalRetirementDate = formData.retirementDate;
    if (formData.dob && !finalRetirementDate) {
      const parts = formData.dob.split('-');
      if (parts.length === 3) {
        finalRetirementDate = `${parseInt(parts[0], 10) + 60}-${parts[1]}-${parts[2]}`;
      }
    }

    if (editingTeacher) {
      const updated = teachers.map(t => {
        if (t.id !== editingTeacher.id) return t;
        return {
          ...t,
          ...formData,
          staffCategory: staffCat,
          dob: formData.dob || t.dob,
          retirementDate: finalRetirementDate || t.retirementDate,
          // Non-teaching staff must NEVER have academic subjects assigned
          assignedClasses: isNonTeaching ? [] : (formData.assignedClasses || []),
          assignedSubjects: isNonTeaching ? [] : (formData.assignedSubjects || [])
        } as Teacher;
      });
      onSaveTeachers(updated);
    } else {
      const newTeacher: Teacher = {
        id: `tchr-${Date.now()}`,
        personalNo: formData.personalNo || '10000000',
        name: formData.name || '',
        fatherName: formData.fatherName || '',
        designation: (formData.designation as TeacherDesignation) || 'PST',
        staffCategory: staffCat,
        bpsGrade: Number(formData.bpsGrade) || 14,
        cnic: formData.cnic || '',
        mobile: formData.mobile || '',
        email: formData.email || '',
        qualification: formData.qualification || '',
        dob: formData.dob || '1990-01-01',
        retirementDate: finalRetirementDate || '2050-01-01',
        joiningDate: formData.joiningDate || '2015-01-01',
        currentSchoolJoiningDate: formData.currentSchoolJoiningDate || '2020-01-01',
        // Non-teaching staff must NEVER have academic subjects assigned
        assignedClasses: isNonTeaching ? [] : (formData.assignedClasses || ['Class 1']),
        assignedSubjects: isNonTeaching ? [] : (formData.assignedSubjects || ['General']),
        status: (formData.status as any) || 'Active',
        address: formData.address || 'Larkana',
        photoUrl: formData.photoUrl,
        signatureUrl: formData.signatureUrl,
        documents: formData.documents || []
      };
      onSaveTeachers([...teachers, newTeacher]);
    }

    setIsAddModalOpen(false);
    setEditingTeacher(null);
  };

  return (
    <>
      <div className={`space-y-6 teachers-view-container ${isReportModalOpen ? 'no-print' : ''}`}>
        {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 p-6 rounded-xl shadow-xs">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Briefcase className="text-blue-600" size={22} />
            Faculty & Support Staff Management
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Teacher profiles, personnel numbers, BPS grades, assigned classes, and contact directory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsTeacherIdCardModalOpen(true)}
            className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Printer size={15} />
            <span>🪪 Print Staff ID Cards</span>
          </button>

          <button
            onClick={() => {
              if (teachers.length > 0) {
                setReportSelectedTeacherId(teachers[0].id);
                setReportType('joining');
                setIsReportModalOpen(true);
              } else {
                alert('Please register at least one teacher first.');
              }
            }}
            className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
          >
            <FileText size={15} className="text-amber-400" />
            <span>Official Teacher Reports</span>
          </button>

          <button
            onClick={handleOpenAddModal}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Plus size={16} />
            <span>Add Staff Member</span>
          </button>
        </div>
      </div>

      {/* Floating / Top Bulk Action Bar */}
      {selectedTeacherIds.size > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md animate-in fade-in sticky top-2 z-20">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-rose-600 text-white font-black flex items-center justify-center text-xs shadow-xs">
              {selectedTeacherIds.size}
            </span>
            <div>
              <span className="font-bold text-slate-900 block text-xs">
                {selectedTeacherIds.size} Staff Member{selectedTeacherIds.size > 1 ? 's' : ''} Selected
              </span>
              <span className="text-[10px] text-rose-700 font-medium">
                Click delete to remove multiple teachers simultaneously from institutional records.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedTeacherIds(new Set())}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold transition-colors cursor-pointer text-xs"
            >
              Deselect All
            </button>
            <button
              onClick={handleDeleteSelectedTeachers}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer text-xs"
            >
              <Trash2 size={14} />
              <span>Delete Selected ({selectedTeacherIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* Category Tabs & Filter Bar */}
      <div className="space-y-3">
        {/* Teaching vs Non-Teaching Category Tabs */}
        <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <span>All School Staff (سڀ اسٽاف)</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-200 text-slate-800 font-mono font-bold">
              {teachers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCategory('Teaching')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              selectedCategory === 'Teaching'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-emerald-800 hover:bg-emerald-100/80'
            }`}
          >
            <span>Teaching Staff (تدريسي اسٽاف)</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${selectedCategory === 'Teaching' ? 'bg-emerald-700 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
              {teachingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCategory('Non-Teaching')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              selectedCategory === 'Non-Teaching'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-purple-800 hover:bg-purple-100/80'
            }`}
          >
            <span>Non-Teaching Staff (غير تدريسي اسٽاف)</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${selectedCategory === 'Non-Teaching' ? 'bg-purple-700 text-white' : 'bg-purple-100 text-purple-800'}`}>
              {nonTeachingCount}
            </span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="flex-1 w-full relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Teacher Name, Personal No, CNIC, Phone..."
              className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg pl-9 pr-4 py-2 focus:ring-2 focus:ring-blue-500 transition-all placeholder:text-slate-400"
            />
          </div>

          <div className="w-full md:w-56">
            <select
              value={selectedDesignation}
              onChange={(e) => setSelectedDesignation(e.target.value)}
              className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Designations</option>
              <option value="Headmaster">Headmaster (BPS-17)</option>
              <option value="EST">EST (BPS-16)</option>
              <option value="JEST">JEST (BPS-14)</option>
              <option value="PST">PST (BPS-14)</option>
              <option value="SLT">SLT (BPS-15)</option>
              <option value="PET">PET / Sports (BPS-14)</option>
              <option value="Junior Clerk">Junior Clerk (BPS-11)</option>
              <option value="Naib Qasid">Naib Qasid (BPS-4)</option>
              <option value="Lab Assistant">Lab Assistant</option>
              <option value="Chowkidar">Chowkidar / Security</option>
              <option value="Sweeper">Sweeper</option>
            </select>
          </div>

          {filteredTeachers.length > 0 && (
            <button
              onClick={handleToggleSelectAll}
              className="w-full md:w-auto shrink-0 px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition-colors cursor-pointer"
            >
              {selectedTeacherIds.size > 0 && selectedTeacherIds.size === filteredTeachers.length
                ? 'Deselect All'
                : `Select All (${filteredTeachers.length})`}
            </button>
          )}
        </div>
      </div>

      {/* Staff Grid Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTeachers.map((teacher) => {
          const isSelected = selectedTeacherIds.has(teacher.id);
          const teacherCat = getStaffCategory(teacher);
          return (
          <div
            key={teacher.id}
            className={`border rounded-xl p-5 shadow-xs transition-all space-y-3 relative group ${
              isSelected ? 'bg-rose-50/50 border-rose-300 ring-2 ring-rose-200' : 'bg-white border-slate-200 hover:border-blue-300'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={(e) => handleToggleSelectTeacher(teacher.id, e as any)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                />
                {teacher.photoUrl ? (
                  <img
                    src={teacher.photoUrl}
                    alt={teacher.name}
                    className="w-11 h-11 rounded-lg object-cover border-2 border-blue-200 shrink-0 shadow-2xs"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center font-bold text-blue-700 text-sm shrink-0">
                    {teacher.name.split(' ').map(n => n[0]).slice(0, 2).join('')}
                  </div>
                )}
                <div>
                  <h3 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 transition-colors">
                    {teacher.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono">
                      {teacher.designation} (BPS-{teacher.bpsGrade})
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                      teacherCat === 'Teaching'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-purple-50 text-purple-800 border-purple-200'
                    }`}>
                      {teacherCat === 'Teaching' ? 'Teaching (تدريسي)' : 'Non-Teaching (غير تدريسي)'}
                    </span>
                  </div>
                </div>
              </div>

              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                P#{teacher.personalNo}
              </span>
            </div>

            <div className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
              <p className="flex items-center gap-1.5 text-[11px]">
                <Award size={13} className="text-blue-600 shrink-0" />
                <span className="truncate">{teacher.qualification || 'Academic / Professional Qualification'}</span>
              </p>
              <p className="flex items-center gap-1.5 text-[11px]">
                <Phone size={13} className="text-emerald-600 shrink-0" />
                <span className="font-mono">{teacher.mobile || 'N/A'}</span>
              </p>

              {/* Date of Birth & Retirement info if available */}
              {teacher.dob && (
                <div className="flex items-center justify-between text-[11px] bg-purple-50/80 border border-purple-200/80 rounded-lg px-2.5 py-1">
                  <span className="flex items-center gap-1.5 text-purple-900 font-medium">
                    <span>🎂 DOB:</span>
                    <strong className="font-mono text-purple-950 font-bold">{teacher.dob}</strong>
                  </span>
                  {calculateServiceDuration(teacher.dob) && (
                    <span className="text-[10px] text-purple-800 font-bold bg-white px-2 py-0.5 rounded border border-purple-200">
                      Age: {calculateServiceDuration(teacher.dob)?.years}y {calculateServiceDuration(teacher.dob)?.months}m
                    </span>
                  )}
                </div>
              )}

              {/* Auto Counted Service Dates & Length */}
              {(() => {
                const totalGovtService = calculateServiceDuration(teacher.joiningDate);
                const thisSchoolService = calculateServiceDuration(teacher.currentSchoolJoiningDate || teacher.joiningDate);
                return (
                  <div className="space-y-1.5 bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-[10.5px]">
                    {/* Total Govt Service */}
                    <div className="flex items-start justify-between gap-1.5 pb-1.5 border-b border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-500 font-semibold flex items-center gap-1">
                          🏛️ <span>Total Govt. Service (سرڪاري سروس):</span>
                        </span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <strong className="text-slate-900 font-mono text-[11px]">{teacher.joiningDate || 'N/A'}</strong>
                        </div>
                      </div>
                      {totalGovtService && (
                        <div className="text-right shrink-0">
                          <span className="inline-block px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-black text-[10px] border border-blue-200 font-mono">
                            {totalGovtService.formattedEnglish}
                          </span>
                          <span className="block text-[9px] text-blue-700 font-semibold mt-0.5">
                            {totalGovtService.formattedSindhi}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* This School Service */}
                    <div className="flex items-start justify-between gap-1.5 pt-0.5">
                      <div>
                        <span className="text-[10px] text-slate-500 font-semibold flex items-center gap-1">
                          🏫 <span>This School Service (هن اسڪول ۾ سروس):</span>
                        </span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <strong className="text-emerald-950 font-mono text-[11px]">
                            {teacher.currentSchoolJoiningDate || teacher.joiningDate || 'N/A'}
                          </strong>
                        </div>
                      </div>
                      {thisSchoolService && (
                        <div className="text-right shrink-0">
                          <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-950 font-black text-[10px] border border-emerald-300 font-mono">
                            {thisSchoolService.formattedEnglish}
                          </span>
                          <span className="block text-[9px] text-emerald-700 font-semibold mt-0.5">
                            {thisSchoolService.formattedSindhi}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Document Badges */}
              {teacher.documents && teacher.documents.length > 0 && (
                <div className="pt-1 flex flex-wrap items-center gap-1">
                  <button
                    onClick={() => setViewingTeacherDocs(teacher)}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <Paperclip size={11} />
                    <span>{teacher.documents.length} Official Doc{teacher.documents.length > 1 ? 's' : ''} Attached</span>
                  </button>
                </div>
              )}
            </div>

            {teacherCat === 'Teaching' ? (
              <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Subjects:</span>
                {teacher.assignedSubjects && teacher.assignedSubjects.length > 0 ? (
                  teacher.assignedSubjects.map((sub, i) => (
                    <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                      {sub}
                    </span>
                  ))
                ) : (
                  <span className="text-[10px] text-slate-400 italic">General Teaching</span>
                )}
              </div>
            ) : (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10.5px]">
                <span className="text-purple-800 font-bold bg-purple-50 px-2 py-0.5 rounded border border-purple-200 flex items-center gap-1">
                  <span>🏛️ Non-Teaching Duties (غير تدريسي دفتري خدمتون)</span>
                </span>
                <span className="text-[9.5px] text-slate-400 italic">No academic subjects</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
              <button
                onClick={() => setViewingTeacherDocs(teacher)}
                className="text-[11px] text-purple-700 hover:text-purple-900 flex items-center gap-1 font-bold cursor-pointer"
                title="View & Scan Teacher Official Documents"
              >
                <Paperclip size={12} />
                <span>Docs ({teacher.documents?.length || 0})</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    setReportSelectedTeacherId(teacher.id);
                    setReportType('joining');
                    setIsReportModalOpen(true);
                  }}
                  className="px-2 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Generate Joining Report"
                >
                  <FileText size={11} />
                  <span>Joining</span>
                </button>

                <button
                  onClick={() => {
                    setReportSelectedTeacherId(teacher.id);
                    setReportType('relieving');
                    setIsReportModalOpen(true);
                  }}
                  className="px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Generate Relieving Report"
                >
                  <ArrowRight size={11} />
                  <span>Relieving</span>
                </button>

                <button
                  onClick={() => {
                    setLeaveSelectedTeacherId(teacher.id);
                    setIsLeaveModalOpen(true);
                  }}
                  className="px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Apply for Leave with Outward Number"
                >
                  <Calendar size={11} />
                  <span>Leave</span>
                </button>

                <button
                  onClick={() => handleOpenEditModal(teacher)}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                  title="Edit Teacher"
                >
                  <Edit2 size={13} />
                </button>
                <button
                  onClick={() => handleDeleteTeacher(teacher.id)}
                  className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors"
                  title="Remove"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          </div>
          );
        })}
      </div>
    </div>

      {/* Teacher Reports Modal (Joining / Relieving) */}
      <TeacherReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        teachers={teachers}
        settings={settings}
        initialTeacherId={reportSelectedTeacherId}
        initialReportType={reportType}
        outwardRecords={outwardRecords}
        onSaveOutward={onSaveOutward}
        onIssueOutward={onIssueOutward}
        archive={archive}
        onSaveArchive={onSaveArchive}
      />

      {/* Teacher Leave Application & Outward Modal */}
      {isLeaveModalOpen && (
        <TeacherLeaveModal
          isOpen={isLeaveModalOpen}
          onClose={() => setIsLeaveModalOpen(false)}
          teachers={teachers}
          settings={settings}
          initialTeacherId={leaveSelectedTeacherId}
          onSaveLeave={(leave) => {
            if (onSaveLeaves) {
              const existingIdx = leaves.findIndex(l => l.id === leave.id);
              if (existingIdx >= 0) {
                const updated = [...leaves];
                updated[existingIdx] = leave;
                onSaveLeaves(updated);
              } else {
                onSaveLeaves([leave, ...leaves]);
              }
            }
          }}
          onSaveOutward={onSaveOutward}
          onIssueOutward={onIssueOutward}
          archive={archive}
          onSaveArchive={onSaveArchive}
        />
      )}

      {/* Add / Edit Staff Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl text-slate-900">
            <div className="flex items-center justify-between p-4 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Briefcase size={16} className="text-blue-600" />
                {editingTeacher ? 'Edit Staff Profile' : 'Register New Faculty Member'}
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitTeacher} className="p-5 overflow-y-auto space-y-4 custom-scrollbar text-xs">
              {/* Profile Photo Upload */}
              <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 flex items-center gap-4">
                <div className="relative shrink-0">
                  {formData.photoUrl ? (
                    <img
                      src={formData.photoUrl}
                      alt="Profile Photo"
                      className="w-16 h-16 rounded-xl object-cover border-2 border-blue-500 shadow-xs"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-blue-100 border-2 border-dashed border-blue-300 flex items-center justify-center text-blue-600 font-bold text-xl">
                      <Camera size={24} />
                    </div>
                  )}
                  {formData.photoUrl && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, photoUrl: undefined })}
                      className="absolute -top-2 -right-2 bg-rose-600 text-white rounded-full p-1 shadow-md hover:bg-rose-700 cursor-pointer"
                      title="Remove photo"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
                <div className="flex-1 space-y-1">
                  <label className="block text-slate-800 font-bold text-xs flex items-center gap-1.5">
                    <User size={14} className="text-blue-600" />
                    Teacher Profile Picture (استاد جي تصوير)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Upload a clear profile photo for teacher cards, general register, and official documents.
                  </p>
                  <label className="inline-block cursor-pointer bg-white hover:bg-slate-100 border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors shadow-2xs">
                    <span>{formData.photoUrl ? 'Change Photo' : 'Upload Profile Photo (PNG/JPG)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = () => {
                            setFormData({ ...formData, photoUrl: reader.result as string });
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Status Banner for AI Scan */}
              {scanMessage && (
                <div className="p-3 bg-amber-50 border-2 border-amber-300 rounded-xl text-amber-900 text-xs font-medium flex items-center gap-2 animate-in fade-in">
                  <Sparkles size={16} className="text-amber-600 shrink-0 animate-pulse" />
                  <span className="flex-1">{scanMessage}</span>
                  <button type="button" onClick={() => setScanMessage(null)} className="text-amber-700 hover:text-amber-900">
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Personal No *</label>
                  <input
                    type="text"
                    required
                    value={formData.personalNo}
                    onChange={(e) => setFormData({ ...formData, personalNo: e.target.value })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-blue-600 rounded-lg px-3 py-2 font-mono font-bold focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">Staff Category *</label>
                  <select
                    value={formData.staffCategory || getStaffCategory(formData)}
                    onChange={(e) => {
                      const cat = e.target.value as StaffCategory;
                      const isNon = cat === 'Non-Teaching';
                      setFormData({
                        ...formData,
                        staffCategory: cat,
                        assignedClasses: isNon ? [] : (formData.assignedClasses && formData.assignedClasses.length > 0 ? formData.assignedClasses : ['Class 1']),
                        assignedSubjects: isNon ? [] : (formData.assignedSubjects && formData.assignedSubjects.length > 0 ? formData.assignedSubjects : ['General'])
                      });
                    }}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-2.5 py-2 font-bold focus:ring-2 focus:ring-blue-500 text-xs"
                  >
                    <option value="Teaching">Teaching Staff (تدريسي)</option>
                    <option value="Non-Teaching">Non-Teaching (غير تدريسي)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">Designation *</label>
                  <select
                    value={formData.designation}
                    onChange={(e) => {
                      const des = e.target.value as TeacherDesignation;
                      const cat = getStaffCategory({ designation: des });
                      const isNon = cat === 'Non-Teaching';
                      setFormData({
                        ...formData,
                        designation: des,
                        staffCategory: cat,
                        assignedClasses: isNon ? [] : (formData.assignedClasses && formData.assignedClasses.length > 0 ? formData.assignedClasses : ['Class 1']),
                        assignedSubjects: isNon ? [] : (formData.assignedSubjects && formData.assignedSubjects.length > 0 ? formData.assignedSubjects : ['General'])
                      });
                    }}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-2.5 py-2 font-bold focus:ring-2 focus:ring-blue-500 text-xs"
                  >
                    <optgroup label="Teaching Staff">
                      <option value="Headmaster">Headmaster (BPS-17)</option>
                      <option value="EST">EST (BPS-16)</option>
                      <option value="JEST">JEST (BPS-14)</option>
                      <option value="PST">PST (BPS-14)</option>
                      <option value="SLT">SLT (BPS-15)</option>
                      <option value="PET">PET (BPS-14)</option>
                      <option value="HST">HST</option>
                      <option value="SS">Subject Specialist (SS)</option>
                    </optgroup>
                    <optgroup label="Non-Teaching Staff">
                      <option value="Junior Clerk">Junior Clerk</option>
                      <option value="Naib Qasid">Naib Qasid</option>
                      <option value="Lab Assistant">Lab Assistant</option>
                      <option value="Chowkidar">Chowkidar</option>
                      <option value="Sweeper">Sweeper</option>
                      <option value="Accountant">Accountant</option>
                      <option value="Office Superintendent">Office Superintendent</option>
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">BPS Pay Grade</label>
                  <input
                    type="number"
                    value={formData.bpsGrade}
                    onChange={(e) => setFormData({ ...formData, bpsGrade: parseInt(e.target.value, 10) || 14 })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Teacher Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Sir Abdul Sattar Kalhoro"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-semibold focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Father's Name</label>
                  <input
                    type="text"
                    value={formData.fatherName}
                    onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">CNIC Number</label>
                  <input
                    type="text"
                    placeholder="43203-XXXXXXX-X"
                    value={formData.cnic}
                    onChange={(e) => setFormData({ ...formData, cnic: e.target.value })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Mobile / WhatsApp</label>
                  <input
                    type="text"
                    placeholder="0300-XXXXXXX"
                    value={formData.mobile}
                    onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Qualifications & Degrees</label>
                <input
                  type="text"
                  placeholder="e.g. M.Sc Physics, B.Ed, M.Ed"
                  value={formData.qualification}
                  onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Date of Birth & Superannuation Retirement Date */}
              <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-slate-900 font-bold text-xs flex items-center gap-1.5">
                    <span>🎂 Date of Birth (ڄم جي تاريخ / تاریخ پیدائش) *</span>
                  </label>
                  <span className="text-[10px] text-purple-700 font-semibold">
                    Sindh Govt. 60-Year Retirement Rule
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-medium mb-1 text-[11px]">
                      Date of Birth *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.dob || ''}
                      onChange={(e) => {
                        const newDob = e.target.value;
                        let retDate = '';
                        if (newDob) {
                          const parts = newDob.split('-');
                          if (parts.length === 3) {
                            retDate = `${parseInt(parts[0], 10) + 60}-${parts[1]}-${parts[2]}`;
                          }
                        }
                        setFormData({ ...formData, dob: newDob, retirementDate: retDate });
                      }}
                      className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-purple-300 text-purple-950 font-bold rounded-lg px-3 py-2 font-mono text-xs focus:ring-2 focus:ring-purple-500 shadow-2xs"
                    />
                    {formData.dob && calculateServiceDuration(formData.dob) && (
                      <div className="mt-1 px-2 py-0.5 bg-white border border-purple-200 rounded text-[10.5px] text-purple-900 font-bold">
                        <span>Current Age: <strong>{calculateServiceDuration(formData.dob)?.years} Years, {calculateServiceDuration(formData.dob)?.months} Months</strong></span>
                        <span className="block text-[9.5px] text-purple-700 font-normal">{calculateServiceDuration(formData.dob)?.formattedSindhi}</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-slate-700 font-medium mb-1 text-[11px]">
                      Govt. Superannuation Retirement Date (60 Years)
                    </label>
                    <input
                      type="date"
                      value={formData.retirementDate || ''}
                      onChange={(e) => setFormData({ ...formData, retirementDate: e.target.value })}
                      className="w-full bg-slate-100 border border-slate-300 text-slate-700 rounded-lg px-3 py-2 font-mono text-xs focus:ring-2 focus:ring-purple-500 shadow-2xs"
                    />
                    {formData.retirementDate && (
                      <span className="text-[10px] text-slate-500 mt-1 block">
                        Auto-calculated: 60th birthday superannuation date
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Joining Dates Section (Govt Services Date vs This School Date) */}
              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2.5">
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-blue-600" />
                  <span className="font-bold text-xs text-blue-950">Official Service & Joining Dates (سرڪاري ۽ اسڪول جوائننگ تاريخون)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-800 font-bold mb-1 text-[11px]">
                      Enter into Government Services Date (Joining Date) *
                      <span className="block text-[10px] font-normal text-slate-500">سرڪاري سروس ۾ شموليت جي تاريخ</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.joiningDate || ''}
                      onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                      className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono font-bold focus:ring-2 focus:ring-blue-500 text-xs shadow-2xs"
                    />
                    {(() => {
                      const dur = calculateServiceDuration(formData.joiningDate);
                      if (!dur) return null;
                      return (
                        <div className="mt-1.5 p-1.5 bg-blue-100/90 border border-blue-200 rounded-lg text-[10.5px] text-blue-950 font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-0.5">
                          <span>🏛️ Total Govt. Service: <span className="font-mono text-blue-900 underline">{dur.formattedEnglish}</span></span>
                          <span className="text-[9.5px] text-blue-700 font-normal">{dur.formattedSindhi}</span>
                        </div>
                      );
                    })()}
                  </div>

                  <div>
                    <label className="block text-slate-800 font-bold mb-1 text-[11px]">
                      This School Joining Date *
                      <span className="block text-[10px] font-normal text-slate-500">هن موجوده اسڪول ۾ جوائننگ جي تاريخ</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.currentSchoolJoiningDate || ''}
                      onChange={(e) => setFormData({ ...formData, currentSchoolJoiningDate: e.target.value })}
                      className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-blue-300 text-blue-900 rounded-lg px-3 py-2 font-mono font-bold focus:ring-2 focus:ring-blue-500 text-xs shadow-2xs"
                    />
                    {(() => {
                      const dur = calculateServiceDuration(formData.currentSchoolJoiningDate || formData.joiningDate);
                      if (!dur) return null;
                      return (
                        <div className="mt-1.5 p-1.5 bg-emerald-100/90 border border-emerald-300 rounded-lg text-[10.5px] text-emerald-950 font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-0.5">
                          <span>🏫 This School Service: <span className="font-mono text-emerald-900 underline">{dur.formattedEnglish}</span></span>
                          <span className="text-[9.5px] text-emerald-700 font-normal">{dur.formattedSindhi}</span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Status, Email & Residential Address */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Status *</label>
                  <select
                    value={formData.status || 'Active'}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-2.5 py-2 font-bold focus:ring-2 focus:ring-blue-500 text-xs"
                  >
                    <option value="Active">Active (فعال)</option>
                    <option value="On Leave">On Leave (موڪل تي)</option>
                    <option value="Transferred">Transferred (بدلي ٿيل)</option>
                    <option value="Retired">Retired (رٽائرڊ)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">Email Address</label>
                  <input
                    type="email"
                    placeholder="teacher@school.edu.pk"
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">Residential Address / City</label>
                  <input
                    type="text"
                    placeholder="e.g. Larkana / Tharparkar"
                    value={formData.address || ''}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>
              </div>

              {/* Subject & Duty Assignment (Strict Rule: Non-Teaching staff has NO academic subjects) */}
              {formData.staffCategory === 'Teaching' ? (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-900 font-bold text-xs flex items-center gap-1.5">
                      <GraduationCap size={15} className="text-blue-600" />
                      <span>Academic Subjects & Assigned Classes (تدريسي مضمون ۽ ڪلاس)</span>
                    </label>
                    <span className="text-[10px] text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      Teaching Staff
                    </span>
                  </div>
                  <div className="space-y-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Assigned Subjects (Separated by commas)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Sindhi Language, Mathematics, General Science"
                        value={(formData.assignedSubjects || []).join(', ')}
                        onChange={(e) => {
                          const list = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                          setFormData({ ...formData, assignedSubjects: list });
                        }}
                        className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1 pt-1">
                      <span className="text-[10px] font-bold text-slate-500 mr-1 self-center">Quick Add:</span>
                      {['Sindhi', 'English', 'Mathematics', 'General Science', 'Social Studies', 'Islamiat', 'Computer', 'Urdu', 'Drawing'].map(sub => {
                        const isAdded = (formData.assignedSubjects || []).includes(sub);
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => {
                              const curr = formData.assignedSubjects || [];
                              const updated = isAdded ? curr.filter(s => s !== sub) : [...curr, sub];
                              setFormData({ ...formData, assignedSubjects: updated });
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-all cursor-pointer ${
                              isAdded
                                ? 'bg-blue-600 text-white border-blue-700'
                                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                            }`}
                          >
                            {sub} {isAdded ? '✓' : '+'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl space-y-1">
                  <div className="flex items-center gap-2 text-purple-900 font-bold text-xs">
                    <Briefcase size={15} className="text-purple-600" />
                    <span>Non-Teaching Staff Duties (غير تدريسي دفتري خدمتون)</span>
                  </div>
                  <p className="text-[11px] text-purple-800 leading-relaxed">
                    Non-teaching staff members (Junior Clerk, Naib Qasid, Chowkidar, Mali, Lab Assistant, Daftari, Sweeper, etc.) are strictly assigned institutional office administration, security, or facility maintenance duties. <strong>No academic teaching subjects or classes are assigned.</strong>
                  </p>
                </div>
              )}

              {/* Official Teacher Documents & AI Auto-Scan Box */}
              <div className="bg-purple-50/70 border-2 border-purple-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Paperclip className="text-purple-600" size={18} />
                    <h4 className="font-bold text-slate-900 text-xs">
                      Official Teacher Documents & AI Document Scanner
                    </h4>
                  </div>
                  <span className="text-[10px] bg-purple-200 text-purple-900 font-bold px-2 py-0.5 rounded-full">
                    Auto-Fill Profile
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Upload CNIC, Offer Order, Appointment Order, or Degree certificates. Uploading a document automatically scans it with AI Vision to fill in teacher profile details!
                </p>

                {/* Upload & Scan Form */}
                <div className="bg-white p-3 rounded-lg border border-purple-200 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">Document Category</label>
                      <select
                        value={selectedDocType}
                        onChange={(e) => setSelectedDocType(e.target.value as any)}
                        className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                      >
                        <option value="CNIC">National Identity Card (CNIC)</option>
                        <option value="Offer Order">Offer Order (آفر آرڊر)</option>
                        <option value="Appointment Order">Appointment Order (اپائنٽمنٽ آرڊر)</option>
                        <option value="Joining Report">Joining Report (جوائننگ رپوٽ)</option>
                        <option value="Degree / Qualification">Degree / Educational Qualification</option>
                        <option value="Service Book">Service Book Copy</option>
                        <option value="Other">Other Document</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">Custom Document Title (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. Appointment Order 2021"
                        value={newDocTitle}
                        onChange={(e) => setNewDocTitle(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-md px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <label className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-bold text-white transition-all shadow-xs cursor-pointer ${
                      isScanningDoc ? 'bg-purple-400 cursor-wait' : 'bg-purple-600 hover:bg-purple-700'
                    }`}>
                      {isScanningDoc ? (
                        <>
                          <Sparkles size={15} className="animate-spin text-amber-300" />
                          <span>Scanning & Extracting Data...</span>
                        </>
                      ) : (
                        <>
                          <Upload size={15} />
                          <span>Upload & Scan Document with AI Vision</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        disabled={isScanningDoc}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleScanAndAddDocument(file);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* List of Uploaded Documents */}
                {formData.documents && formData.documents.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[10px] font-bold text-purple-900 uppercase tracking-wider block">
                      Attached Documents ({formData.documents.length}):
                    </span>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                      {formData.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="bg-white border border-purple-200 rounded-lg p-2 flex items-center justify-between gap-2 text-xs hover:border-purple-300"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Shield size={16} className="text-purple-600 shrink-0" />
                            <div className="truncate">
                              <span className="font-bold text-slate-900 block truncate">{doc.title}</span>
                              <div className="flex items-center gap-2 text-[10px] text-slate-500">
                                <span className="px-1.5 py-0.2 bg-purple-100 text-purple-800 font-bold rounded">
                                  {doc.docType}
                                </span>
                                <span>{doc.fileSize}</span>
                                <span>{doc.uploadedAt}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedDocPreview(doc)}
                              className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                              title="Preview Document"
                            >
                              <Eye size={13} />
                            </button>
                            <a
                              href={doc.fileUrl}
                              download={doc.fileName}
                              className="p-1 rounded bg-purple-50 hover:bg-purple-100 text-purple-700"
                              title="Download File"
                            >
                              <Download size={13} />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setFormData({
                                  ...formData,
                                  documents: (formData.documents || []).filter(d => d.id !== doc.id)
                                });
                              }}
                              className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600"
                              title="Delete Document"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[10px] text-purple-700 italic font-mono text-center py-1">
                    No official documents uploaded yet for this teacher.
                  </p>
                )}
              </div>

              {/* Teacher Digital Signature for Attendance Register */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-slate-800 font-bold text-xs flex items-center gap-1.5">
                    <Award size={14} className="text-blue-600" />
                    Teacher Digital Signature (دستخط استاد)
                  </label>
                  {formData.signatureUrl && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, signatureUrl: undefined })}
                      className="text-[10px] text-rose-600 hover:underline font-semibold cursor-pointer"
                    >
                      Clear Signature
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Upload an image of this teacher's handwritten signature (transparent PNG recommended) to be displayed in the Staff Attendance Register when marked Present.
                </p>

                <div className="flex items-center gap-3">
                  {formData.signatureUrl ? (
                    <div className="h-12 w-28 bg-white border border-slate-300 rounded-lg p-1 flex items-center justify-center shadow-2xs">
                      <img
                        src={formData.signatureUrl}
                        alt="Signature Preview"
                        className="max-h-full max-w-full object-contain filter contrast-125"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  ) : (
                    <div className="h-12 w-28 bg-white border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-[10px] text-slate-400 font-mono italic">
                      Auto-Cursive
                    </div>
                  )}

                  <label className="flex-1 cursor-pointer bg-white hover:bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 text-center transition-colors">
                    <span>{formData.signatureUrl ? 'Change Signature Image' : 'Upload Signature Image (PNG/JPG)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = () => {
                            setFormData({ ...formData, signatureUrl: reader.result as string });
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                </div>

                {settings.savedSignatures && settings.savedSignatures.length > 0 && (
                  <div className="pt-2 border-t border-slate-200">
                    <span className="text-[10px] font-bold text-slate-600 block mb-1">Or pick from Saved System Signatures:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {settings.savedSignatures.map(sig => (
                        <button
                          key={sig.id}
                          type="button"
                          onClick={() => setFormData({ ...formData, signatureUrl: sig.imageUrl })}
                          className={`px-2 py-1 rounded text-[10px] font-semibold border transition-all cursor-pointer ${
                            formData.signatureUrl === sig.imageUrl
                              ? 'bg-blue-50 border-blue-400 text-blue-800 font-bold'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {sig.holderName} ({sig.designation})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs transition-colors"
                >
                  {editingTeacher ? 'Update Staff Info' : 'Save Staff Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Viewing Teacher Official Documents Modal */}
      {viewingTeacherDocs && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl flex flex-col shadow-2xl text-slate-900">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-purple-50">
              <div className="flex items-center gap-3">
                {viewingTeacherDocs.photoUrl ? (
                  <img
                    src={viewingTeacherDocs.photoUrl}
                    alt={viewingTeacherDocs.name}
                    className="w-10 h-10 rounded-lg object-cover border border-purple-300 shadow-xs"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-purple-100 border border-purple-200 flex items-center justify-center font-bold text-purple-700 text-sm">
                    {viewingTeacherDocs.name.substring(0, 2)}
                  </div>
                )}
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {viewingTeacherDocs.name} - Official Document Repository
                  </h3>
                  <p className="text-[11px] text-slate-600 font-mono">
                    {viewingTeacherDocs.designation} (BPS-{viewingTeacherDocs.bpsGrade}) | Personal No: #{viewingTeacherDocs.personalNo} | CNIC: {viewingTeacherDocs.cnic}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setViewingTeacherDocs(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
              {viewingTeacherDocs.documents && viewingTeacherDocs.documents.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {viewingTeacherDocs.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 hover:bg-white hover:border-purple-300 transition-all space-y-2 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Paperclip size={16} className="text-purple-600 shrink-0" />
                          <span className="font-bold text-xs text-slate-900 block truncate">
                            {doc.title}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200 shrink-0">
                          {doc.docType}
                        </span>
                      </div>

                      {/* Thumbnail if image */}
                      {doc.fileUrl && doc.fileUrl.startsWith('data:image') && (
                        <div
                          onClick={() => setSelectedDocPreview(doc)}
                          className="h-28 bg-slate-100 rounded-lg border border-slate-200 overflow-hidden cursor-pointer flex items-center justify-center group relative"
                        >
                          <img
                            src={doc.fileUrl}
                            alt={doc.title}
                            className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1">
                            <Eye size={14} /> Click to View
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                        <span>{doc.uploadedAt}</span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setSelectedDocPreview(doc)}
                            className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold text-[10px] flex items-center gap-1 cursor-pointer"
                          >
                            <Eye size={11} /> View
                          </button>
                          <a
                            href={doc.fileUrl}
                            download={doc.fileName}
                            className="px-2 py-1 rounded bg-purple-600 text-white hover:bg-purple-700 font-semibold text-[10px] flex items-center gap-1 cursor-pointer"
                          >
                            <Download size={11} /> Download
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 space-y-2">
                  <Shield size={32} className="mx-auto text-slate-300" />
                  <p className="text-sm font-semibold text-slate-600">No official documents attached yet.</p>
                  <p className="text-xs text-slate-400">
                    Click "Edit Teacher Profile" to upload CNIC, Appointment Order, or Degree certificates and run AI Vision Scanning.
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-between items-center p-4 border-t border-slate-200 bg-slate-50">
              <button
                onClick={() => {
                  const t = viewingTeacherDocs;
                  setViewingTeacherDocs(null);
                  handleOpenEditModal(t);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Upload size={14} />
                <span>Upload More Documents to {viewingTeacherDocs.name}</span>
              </button>

              <button
                onClick={() => setViewingTeacherDocs(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox / Document Preview Modal */}
      {selectedDocPreview && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl text-slate-900 overflow-hidden animate-in zoom-in-95">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-900 text-white">
              <div className="flex items-center gap-2">
                <Paperclip size={18} className="text-purple-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">{selectedDocPreview.title}</h3>
                  <span className="text-[10px] text-purple-300 font-mono">
                    Type: {selectedDocPreview.docType} | File: {selectedDocPreview.fileName}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setSelectedDocPreview(null)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-4 bg-slate-950 flex-1 flex items-center justify-center overflow-auto min-h-[300px]">
              {selectedDocPreview.fileUrl && selectedDocPreview.fileUrl.startsWith('data:image') ? (
                <img
                  src={selectedDocPreview.fileUrl}
                  alt={selectedDocPreview.title}
                  className="max-h-[70vh] max-w-full object-contain rounded-lg shadow-2xl"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="text-center py-12 text-white space-y-2">
                  <FileText size={48} className="mx-auto text-purple-400" />
                  <p className="font-bold">{selectedDocPreview.fileName}</p>
                  <p className="text-xs text-slate-400">PDF / Binary Document File</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between p-4 border-t border-slate-200 bg-slate-100 text-xs">
              <span className="text-slate-600 font-mono">Uploaded: {selectedDocPreview.uploadedAt}</span>

              <div className="flex items-center gap-2">
                <a
                  href={selectedDocPreview.fileUrl}
                  download={selectedDocPreview.fileName}
                  className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Download size={14} />
                  <span>Download File</span>
                </a>
                <button
                  onClick={() => setSelectedDocPreview(null)}
                  className="px-4 py-2 rounded-lg bg-slate-300 hover:bg-slate-400 text-slate-800 font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Staff ID Cards Modal */}
      <BatchTeacherIDCardModal
        isOpen={isTeacherIdCardModalOpen}
        onClose={() => setIsTeacherIdCardModalOpen(false)}
        teachers={teachers}
        settings={settings}
      />
    </>
  );
};
