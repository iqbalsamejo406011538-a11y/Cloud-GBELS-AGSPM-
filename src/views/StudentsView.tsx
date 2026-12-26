import { QRCodeSVG } from 'qrcode.react';
import React, { useState, useRef } from 'react';
import {
  Users,
  Plus,
  Search,
  Filter,
  Eye,
  Edit2,
  Trash2,
  Download,
  Upload,
  CreditCard,
  FileText,
  Stamp,
  CheckCircle,
  XCircle,
  QrCode,
  X,
  Phone,
  MapPin,
  Calendar,
  UserCheck,
  Printer,
  ScanLine,
  UploadCloud,
  CheckCircle2,
  Camera,
  Loader2,
  ClipboardList,
  FileCheck,
  School,
  AlertTriangle,
  ShieldAlert,
  SkipForward,
  FileSpreadsheet,
  Type,
  TrendingUp
} from 'lucide-react';
import {
  Student,
  StudentClass,
  Section,
  Gender,
  StudentStatus,
  InstitutionalSettings,
  MarksRecord,
  StudentTestRecord,
  SubjectItem
} from '../types';
import { ALL_CLASSES, numberToWords, formatDateToWords, transformTextCase, TextCaseType } from '../lib/utils';
import { findDuplicateStudent, filterDuplicateStudents } from '../lib/studentValidation';
import { parseStudentsCsvText, smartMergeOrImportStudents, autoHealImportedStudents } from '../lib/csvParser';
import { SchoolHeader } from '../components/SchoolHeader';
import { SchoolLogo } from '../components/SchoolLogo';
import { AdmissionFormModal } from '../components/AdmissionFormModal';
import { DraggableSignatureStampOverlay } from '../components/DraggableSignatureStampOverlay';
import { BatchStudentIDCardModal } from '../components/BatchStudentIDCardModal';
import { BFormChildSelectionModal, BFormScanData } from '../components/BFormChildSelectionModal';
import { StudentTestProgressPanel } from '../components/StudentTestProgressPanel';
import { runOfflineDocScan, DetectedChildInfo } from '../utils/offlineDocScanner';
import { downscaleImage } from '../utils/photoProcessor';
import { StorageService } from '../lib/storage';
import * as XLSX from 'xlsx';

interface StudentsViewProps {
  students: Student[];
  onSaveStudents: (students: Student[]) => void;
  settings: InstitutionalSettings;
  onViewStudentProfile: (studentId: string) => void;
  onGenerateReportCard: (studentId: string) => void;
  onGenerateCertificate: (studentId: string, certType: 'slc' | 'character' | 'bonafide' | 'age') => void;
  marksRecords?: MarksRecord[];
  studentTestRecords?: StudentTestRecord[];
  subjects?: SubjectItem[];
  onAddStudentTestRecord?: (record: StudentTestRecord) => void;
  onDeleteStudentTestRecord?: (recordId: string) => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  students,
  onSaveStudents,
  settings,
  onViewStudentProfile,
  onGenerateReportCard,
  onGenerateCertificate,
  marksRecords = [],
  studentTestRecords = [],
  subjects = [],
  onAddStudentTestRecord,
  onDeleteStudentTestRecord
}) => {
  const [testHistoryStudent, setTestHistoryStudent] = useState<Student | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('Active');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());

  // Text Case Converter Modal state
  const [isTextCaseModalOpen, setIsTextCaseModalOpen] = useState(false);
  const [selectedCaseType, setSelectedCaseType] = useState<TextCaseType>('titlecase');
  const [caseApplyScope, setCaseApplyScope] = useState<'all' | 'filtered' | 'selected'>('all');
  const [caseConvertFields, setCaseConvertFields] = useState({
    name: true,
    fatherName: true,
    casteSurname: true,
    motherName: true,
    address: true,
    previousSchool: true,
    reasonOfLeaving: true,
    remarks: true
  });
  
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [idCardModalStudent, setIdCardModalStudent] = useState<Student | null>(null);
  const [isBatchIdCardModalOpen, setIsBatchIdCardModalOpen] = useState(false);
  const [batchIdCardInitialStudentId, setBatchIdCardInitialStudentId] = useState<string | undefined>(undefined);
  const [isAdmissionModalOpen, setIsAdmissionModalOpen] = useState(false);
  const [selectedAdmissionStudent, setSelectedAdmissionStudent] = useState<Student | null>(null);
  const [isBatchAdmissionModalOpen, setIsBatchAdmissionModalOpen] = useState(false);
  const [scanningDocType, setScanningDocType] = useState<string | null>(null);
  const [bFormModalScanData, setBFormModalScanData] = useState<BFormScanData | null>(null);

  const bFormFileInputRef = useRef<HTMLInputElement>(null);
  const parentCnicFileInputRef = useRef<HTMLInputElement>(null);
  const prevSchoolFileInputRef = useRef<HTMLInputElement>(null);

  // Student Direct Profile Photo Upload state & refs
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [rowUploadingStudentId, setRowUploadingStudentId] = useState<string | null>(null);
  const studentPhotoFileInputRef = useRef<HTMLInputElement>(null);
  const rowPhotoUploadInputRef = useRef<HTMLInputElement>(null);
  const idCardPhotoInputRef = useRef<HTMLInputElement>(null);

  // Direct Photo Upload in Add/Edit Student Form
  const handleStudentPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setIsProcessingPhoto(true);
      try {
        const downscaled = await downscaleImage(file, 360, 480);
        setFormData(prev => ({ ...prev, photoUrl: downscaled.dataUrl }));
      } catch (err) {
        console.error('Error processing student photo:', err);
        alert('Failed to process image. Please try another image file.');
      } finally {
        setIsProcessingPhoto(false);
        if (e.target) e.target.value = '';
      }
    }
  };

  // 1-Click Photo Upload from Student Directory Row
  const triggerRowPhotoUpload = (studentId: string) => {
    setRowUploadingStudentId(studentId);
    rowPhotoUploadInputRef.current?.click();
  };

  const handleRowPhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0] && rowUploadingStudentId) {
      const file = e.target.files[0];
      const targetId = rowUploadingStudentId;
      try {
        const downscaled = await downscaleImage(file, 360, 480);
        const updatedList = students.map(s => 
          s.id === targetId ? { ...s, photoUrl: downscaled.dataUrl } : s
        );
        onSaveStudents(updatedList);
      } catch (err) {
        console.error('Error updating student photo:', err);
        alert('Failed to update student photo.');
      } finally {
        setRowUploadingStudentId(null);
        if (e.target) e.target.value = '';
      }
    }
  };

  // Direct Photo Upload in ID Card Preview Modal
  const handleIdCardPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0] && idCardModalStudent) {
      const file = e.target.files[0];
      try {
        const downscaled = await downscaleImage(file, 360, 480);
        const updatedStudent = { ...idCardModalStudent, photoUrl: downscaled.dataUrl };
        setIdCardModalStudent(updatedStudent);
        const updatedList = students.map(s => s.id === updatedStudent.id ? updatedStudent : s);
        onSaveStudents(updatedList);
      } catch (err) {
        console.error('Failed to update ID card photo', err);
        alert('Failed to update photo.');
      } finally {
        if (e.target) e.target.value = '';
      }
    }
  };

  // Real document scanning and B-Form Child List extraction
  const handleDocFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    docType: 'bForm' | 'parentCnic' | 'prevSchoolCert'
  ) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setScanningDocType(docType);
      try {
        const downscaled = await downscaleImage(file, 1400, 1050);
        if (docType === 'bForm') {
          const offlineResult = await runOfflineDocScan(downscaled.dataUrl, 'bForm');
          let finalData: BFormScanData = {
            documentType: 'B_FORM',
            imageUrl: downscaled.dataUrl,
            fatherName: formData.fatherName,
            fatherCnic: offlineResult.fatherCnic || formData.fatherCnic,
            motherCnic: offlineResult.motherCnic,
            children: offlineResult.children,
            allDetectedIds: offlineResult.allDetectedIds,
            scanSource: 'offline_ocr'
          };

          try {
            const res = await fetch('/api/extract-id-document', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ imageBase64: downscaled.dataUrl, documentType: 'B_FORM' })
            });
            if (res.ok) {
              const aiData = await res.json();
              if (aiData.children && aiData.children.length > 0) {
                finalData = {
                  documentType: 'B_FORM',
                  imageUrl: downscaled.dataUrl,
                  fatherName: aiData.fatherName || formData.fatherName,
                  fatherCnic: aiData.fatherCnic || offlineResult.fatherCnic || formData.fatherCnic,
                  motherName: aiData.motherName,
                  motherCnic: aiData.motherCnic || offlineResult.motherCnic,
                  children: aiData.children,
                  allDetectedIds: aiData.allDetectedIds || offlineResult.allDetectedIds,
                  scanSource: 'ai_cloud'
                };
              }
            }
          } catch (aiErr) {
            console.warn('AI OCR fallback to offline in StudentsView:', aiErr);
          }

          setBFormModalScanData(finalData);
        } else if (docType === 'parentCnic') {
          const offlineResult = await runOfflineDocScan(downscaled.dataUrl, 'fatherCnic');
          let extractedCnic = offlineResult.primaryId || '';
          try {
            const res = await fetch('/api/extract-id-document', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ imageBase64: downscaled.dataUrl, documentType: 'CNIC' })
            });
            if (res.ok) {
              const aiData = await res.json();
              if (aiData.idNumber) extractedCnic = aiData.idNumber;
              if (aiData.name && !formData.fatherName) {
                setFormData(prev => ({ ...prev, fatherName: aiData.name }));
              }
            }
          } catch (e) {
            console.warn('AI CNIC fallback to offline:', e);
          }

          setFormData(prev => ({
            ...prev,
            fatherCnic: extractedCnic || prev.fatherCnic,
            parentCnicUrl: downscaled.dataUrl
          }));
        } else if (docType === 'prevSchoolCert') {
          setFormData(prev => ({
            ...prev,
            prevSchoolCertUrl: downscaled.dataUrl
          }));
        }
      } catch (err) {
        console.error('Doc scan error:', err);
      } finally {
        setScanningDocType(null);
        e.target.value = '';
      }
    }
  };

  const handleBFormChildSelected = (selected: {
    child: DetectedChildInfo;
    fatherName?: string;
    fatherCnic?: string;
    motherName?: string;
    motherCnic?: string;
    imageUrl: string;
    targetStudentId?: string;
    selectedFields: {
      bFormNo: boolean;
      name: boolean;
      fatherName: boolean;
      fatherCnic: boolean;
      dob: boolean;
      gender: boolean;
      documentImage: boolean;
    };
  }) => {
    setFormData(prev => ({
      ...prev,
      bFormNo: selected.selectedFields.bFormNo ? selected.child.idNumber : prev.bFormNo,
      name: selected.selectedFields.name && selected.child.childName && !selected.child.childName.startsWith('Child ')
        ? selected.child.childName
        : prev.name,
      fatherName: selected.selectedFields.fatherName && selected.fatherName ? selected.fatherName : prev.fatherName,
      fatherCnic: selected.selectedFields.fatherCnic && selected.fatherCnic ? selected.fatherCnic : prev.fatherCnic,
      dob: selected.selectedFields.dob && selected.child.dob ? selected.child.dob : prev.dob,
      gender: selected.selectedFields.gender && selected.child.gender ? (selected.child.gender as any) : prev.gender,
      bFormUrl: selected.selectedFields.documentImage ? selected.imageUrl : prev.bFormUrl
    }));
    setBFormModalScanData(null);
  };

  const simulateScanAndExtract = (docType: string) => {
    if (docType === 'bForm') {
      bFormFileInputRef.current?.click();
    } else if (docType === 'parentCnic') {
      parentCnicFileInputRef.current?.click();
    } else if (docType === 'prevSchoolCert') {
      prevSchoolFileInputRef.current?.click();
    }
  };

  // Form State for Add / Edit
  const [formData, setFormData] = useState<Partial<Student>>({
    grNo: '',
    rollNo: 1,
    name: '',
    fatherName: '',
    casteSurname: '',
    gender: 'Male',
    currentClass: 'Class 1',
    section: 'A',
    dob: '2016-01-01',
    bFormNo: '',
    fatherCnic: '',
    guardianPhone: '',
    address: 'Ali Goharabad (AGSPM), Larkana',
    admissionDate: new Date().toISOString().split('T')[0],
    admissionClass: 'Class 1',
    conduct: 'Good',
    bloodGroup: 'B+',
    status: 'Active',
    photoUrl: ''
  });

  // Filter students
  const filteredStudents = students.filter(student => {
    const matchesSearch = 
      student.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.fatherName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.grNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (student.bFormNo && student.bFormNo.includes(searchQuery)) ||
      student.casteSurname.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesClass = selectedClass === 'all' || student.currentClass === selectedClass;
    const matchesSection = selectedSection === 'all' || student.section === selectedSection;
    const matchesStatus = selectedStatus === 'all' || student.status === selectedStatus;

    return matchesSearch && matchesClass && matchesSection && matchesStatus;
  });

  const handleOpenAddModal = () => {
    const isKachi = selectedClass === 'Kachi' || selectedClass === 'Nursery' || selectedClass === 'ECE';

    // Generate next suggested GR number for original register
    const maxGr = students.reduce((max, s) => {
      const isSStdKachi = s.currentClass === 'Kachi' || s.currentClass === 'Nursery' || s.currentClass === 'ECE' || s.grNo.startsWith('K');
      if (isSStdKachi) return max;
      const num = parseInt(s.grNo.replace(/\D/g, ''), 10);
      return !isNaN(num) && num > max ? num : max;
    }, 100);

    const kachiCount = students.filter(s => s.currentClass === 'Kachi' || s.currentClass === 'Nursery' || s.currentClass === 'ECE').length;

    const maxRoll = students.reduce((max, s) => {
      const num = parseInt(String(s.rollNo).replace(/\D/g, ''), 10);
      return !isNaN(num) && num > max ? num : max;
    }, 100);

    const initialClass = selectedClass !== 'all' ? (selectedClass as StudentClass) : 'Class 1';

    setFormData({
      grNo: isKachi ? `K-${kachiCount + 1}` : String(maxGr + 1),
      rollNo: maxRoll + 1,
      name: '',
      fatherName: '',
      casteSurname: 'Samejo',
      gender: 'Male',
      currentClass: initialClass,
      section: 'A',
      dob: isKachi ? '2021-04-15' : '2015-05-15',
      bFormNo: '43203-',
      fatherCnic: '43203-',
      guardianPhone: '0300-',
      address: 'Ali Goharabad (AGSPM), Larkana',
      admissionDate: new Date().toISOString().split('T')[0],
      admissionClass: initialClass,
      conduct: 'Very Good',
      bloodGroup: 'B+',
      status: 'Active',
      photoUrl: ''
    });
    setEditingStudent(null);
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (student: Student) => {
    setEditingStudent(student);
    setFormData({ ...student });
    setIsAddModalOpen(true);
  };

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

  const handleDeleteStudent = (studentId: string) => {
    if (window.confirm('Are you sure you want to permanently delete this student record?')) {
      const updated = students.filter(s => s.id !== studentId);
      onSaveStudents(updated);
      setSelectedStudentIds(prev => {
        const next = new Set(prev);
        next.delete(studentId);
        return next;
      });
    }
  };

  const handleDeleteSelectedStudents = () => {
    if (selectedStudentIds.size === 0) return;
    const count = selectedStudentIds.size;
    if (window.confirm(`Are you sure you want to permanently delete ${count} selected student record${count > 1 ? 's' : ''}? This action cannot be undone.`)) {
      const updated = students.filter(s => !selectedStudentIds.has(s.id));
      onSaveStudents(updated);
      setSelectedStudentIds(new Set());
    }
  };

  const handleSubmitStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.grNo || !formData.fatherName) {
      alert('Please fill out Pupil Name, Father Name and GR Number.');
      return;
    }

    // Check for duplicate student entry (by GR No, B-Form, or Name + Father Name)
    const duplicateCheck = findDuplicateStudent(
      formData,
      students,
      editingStudent ? editingStudent.id : undefined
    );

    if (duplicateCheck.isDuplicate) {
      alert(`⚠️ DUPLICATE ADMISSION PREVENTED (شاگرد اڳ ۾ ئي موجود آهي):\n\n${duplicateCheck.description}\n\n${duplicateCheck.sindhiDescription}\n\nThis student record already exists in the system. Duplicate entry has been skipped and cannot be admitted again.`);
      return;
    }

    const calculatedDobWords = formData.dob ? formatDateToWords(formData.dob) : '';

    if (editingStudent) {
      const updated = students.map(s => s.id === editingStudent.id ? {
        ...s,
        ...formData,
        dobWords: formData.dobWords || calculatedDobWords
      } as Student : s);
      onSaveStudents(updated);
    } else {
      const newStudent: Student = {
        id: `std-${Date.now()}`,
        grNo: formData.grNo || '1000',
        rollNo: Number(formData.rollNo) || 1,
        name: formData.name || '',
        fatherName: formData.fatherName || '',
        casteSurname: formData.casteSurname || 'Samejo',
        gender: (formData.gender as Gender) || 'Male',
        currentClass: (formData.currentClass as StudentClass) || 'Class 1',
        section: (formData.section as Section) || 'A',
        dob: formData.dob || '2015-01-01',
        dobWords: formData.dobWords || calculatedDobWords,
        bFormNo: formData.bFormNo || '',
        fatherCnic: formData.fatherCnic || '',
        guardianPhone: formData.guardianPhone || '',
        address: formData.address || 'Ali Goharabad, Larkana',
        admissionDate: formData.admissionDate || new Date().toISOString().split('T')[0],
        admissionClass: (formData.admissionClass as StudentClass) || 'Class 1',
        conduct: formData.conduct || 'Good',
        bloodGroup: formData.bloodGroup || 'B+',
        status: (formData.status as StudentStatus) || 'Active',
        photoUrl: formData.photoUrl || '',
        parentCnicUrl: formData.parentCnicUrl || '',
        bFormUrl: formData.bFormUrl || '',
        prevSchoolCertUrl: formData.prevSchoolCertUrl || '',
        remarks: formData.remarks || '',
        totalDaysPresent: 180,
        totalWorkingDays: 200
      };
      onSaveStudents([newStudent, ...students]);
      alert(`Student "${newStudent.name}" (GR-${newStudent.grNo}) admitted successfully!`);
    }

    setIsAddModalOpen(false);
    setEditingStudent(null);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportJson = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(students, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `students_enrollment_${settings.semisCode || 'school'}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleExportCsv = () => {
    const headers = ['GR No', 'Roll No', 'Name', 'Father Name', 'Surname', 'Gender', 'Class', 'Section', 'DOB', 'B-Form', 'Father CNIC', 'Phone', 'Address', 'Status'];
    const rows = students.map(s => [
      s.grNo,
      s.rollNo,
      `"${s.name}"`,
      `"${s.fatherName}"`,
      `"${s.casteSurname}"`,
      s.gender,
      s.currentClass,
      s.section,
      s.dob,
      s.bFormNo || '',
      s.fatherCnic || '',
      s.guardianPhone || '',
      `"${s.address || ''}"`,
      s.status
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `students_export_${settings.semisCode || 'school'}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleExportExcel = () => {
    const data = students.map((s, idx) => ({
      'S.No': idx + 1,
      'GR No': s.grNo,
      'Roll No': s.rollNo,
      'Student Name': s.name,
      'Father Name': s.fatherName,
      'Surname': s.casteSurname,
      'Gender': s.gender,
      'Class': s.currentClass,
      'Section': s.section,
      'Date of Birth': s.dob,
      'B-Form No': s.bFormNo || '',
      'Father CNIC': s.fatherCnic || '',
      'Guardian Phone': s.guardianPhone || '',
      'Address': s.address || '',
      'Admission Date': s.admissionDate,
      'Admission Class': s.admissionClass,
      'Status': s.status,
      'Remarks': s.remarks || ''
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'All Students Data');
    XLSX.writeFile(wb, `Student_Data_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleApplyTextCaseTransformation = () => {
    let targetStudents = students;
    if (caseApplyScope === 'selected' && selectedStudentIds.size > 0) {
      targetStudents = students.filter(s => selectedStudentIds.has(s.id));
    } else if (caseApplyScope === 'filtered') {
      targetStudents = filteredStudents;
    }

    if (targetStudents.length === 0) {
      alert('No student records found in the selected scope to transform.');
      return;
    }

    const targetIds = new Set(targetStudents.map(s => s.id));

    const updated = students.map(s => {
      if (!targetIds.has(s.id)) return s;

      return {
        ...s,
        name: caseConvertFields.name ? transformTextCase(s.name, selectedCaseType) : s.name,
        fatherName: caseConvertFields.fatherName ? transformTextCase(s.fatherName, selectedCaseType) : s.fatherName,
        casteSurname: caseConvertFields.casteSurname ? transformTextCase(s.casteSurname, selectedCaseType) : s.casteSurname,
        motherName: caseConvertFields.motherName ? transformTextCase(s.motherName, selectedCaseType) : s.motherName,
        address: caseConvertFields.address ? transformTextCase(s.address, selectedCaseType) : s.address,
        previousSchool: caseConvertFields.previousSchool ? transformTextCase(s.previousSchool, selectedCaseType) : s.previousSchool,
        reasonOfLeaving: caseConvertFields.reasonOfLeaving ? transformTextCase(s.reasonOfLeaving, selectedCaseType) : s.reasonOfLeaving,
        remarks: caseConvertFields.remarks ? transformTextCase(s.remarks, selectedCaseType) : s.remarks,
      };
    });

    onSaveStudents(updated);
    setIsTextCaseModalOpen(false);

    const caseLabels: Record<TextCaseType, string> = {
      titlecase: 'Capitalize Each Word / Title Case (ہر لفظ جو پهريون اکر وڏو)',
      uppercase: 'UPPERCASE (سڀ وڏا اکر)',
      lowercase: 'lowercase (سڀ ننڍا اکر)',
      sentencecase: 'Sentence case (جملي جو پهرين اکر وڏو)'
    };

    alert(`✅ SUCCESS (ڪاميابي):\nSuccessfully transformed text case to "${caseLabels[selectedCaseType]}" for ${targetStudents.length} student record(s) and saved to database!`);
  };

  const handleRepairPlaceholderNames = () => {
    const { healedStudents, healedCount } = autoHealImportedStudents(students);
    if (healedCount > 0) {
      onSaveStudents(healedStudents);
      alert(`✅ Successfully repaired ${healedCount} student records!\n\nAll 'Imported Pupil' placeholders have been replaced with their exact pupil names and complete official records.`);
    } else {
      alert('All student records already have valid, authentic names.');
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        if (file.name.endsWith('.json')) {
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            if (window.confirm(`Successfully parsed ${parsed.length} student records.\n\nClick OK to merge unique records (duplicates will be automatically skipped), or Cancel to replace all records.`)) {
              const { uniqueStudents, duplicates, summary } = filterDuplicateStudents(parsed, students);
              if (uniqueStudents.length > 0) {
                onSaveStudents([...uniqueStudents, ...students]);
                alert(`✅ Import Completed Successfully!\n\n• ${summary.added} new student records admitted.\n• ${summary.skipped} duplicate records were SKIPPED (already present in database).`);
              } else {
                alert(`⚠️ All ${summary.skipped} student records in this file already exist in the database (duplicate GR / B-Form / Name). No duplicate students were admitted.`);
              }
            } else {
              const { uniqueStudents, summary } = filterDuplicateStudents(parsed, []);
              onSaveStudents(uniqueStudents);
              alert(`Successfully replaced with ${uniqueStudents.length} unique student records (${summary.skipped} duplicates skipped).`);
            }
          } else {
            alert('Invalid JSON format: Expected an array of student objects.');
          }
        } else if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
          const { students: parsedStudents, warnings } = parseStudentsCsvText(content);
          if (parsedStudents.length === 0) {
            alert('CSV file is empty or no valid student rows could be parsed.');
            return;
          }

          const { mergedStudents, addedCount, updatedCount, skippedCount } = smartMergeOrImportStudents(parsedStudents, students);
          onSaveStudents(mergedStudents);

          let msg = `✅ Student CSV Import & Sync Successful!\n\n`;
          if (addedCount > 0) msg += `• ${addedCount} new student records admitted.\n`;
          if (updatedCount > 0) msg += `• ${updatedCount} existing records updated with real pupil names & details.\n`;
          if (skippedCount > 0) msg += `• ${skippedCount} existing duplicate records protected/skipped.\n`;
          if (warnings.length > 0) msg += `\nNote: ${warnings.slice(0, 3).join('; ')}`;
          alert(msg);
        } else {
          alert('Please upload a valid .json or .csv file.');
        }
      } catch (err) {
        console.error(err);
        alert('Failed to parse file. Please ensure valid JSON or CSV format.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const renderAdmissionFormCard = (student: Student) => (
    <div 
      key={student.id}
      className="bg-white p-6 sm:p-8 border border-slate-300 shadow-md text-slate-900 rounded-xl max-w-2xl mx-auto print:max-w-none print:w-full print:p-4 print:shadow-none print:border-0 print:m-0 page-break-after-always relative font-sans"
    >
      {/* Official Standard Header matching SLC */}
      <SchoolHeader
        settings={settings}
        title="STUDENT ADMISSION FORM"
        sindhiTitle="اسڪول داخلہ فارم"
        refNo={`FORM REF: ADM-${settings.semisCode}-${student.grNo}`}
        session={settings.currentAcademicYear}
        logoSize={64}
        className="mb-4"
      />

      {/* Upper Grid: GR & Photo */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex-1 space-y-1.5 text-xs">
          <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded border border-slate-200">
            <div>
              <span className="text-[9px] uppercase font-bold text-slate-500 block">G.R. Number (رجسٽر نمبر)</span>
              <strong className="text-sm font-black text-blue-900 font-mono">GR-{student.grNo}</strong>
            </div>
            <div>
              <span className="text-[9px] uppercase font-bold text-slate-500 block">Admission Date (داخلہ تاريخ)</span>
              <strong className="text-xs font-bold text-slate-900 font-mono">{student.admissionDate}</strong>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded border border-slate-200">
            <div>
              <span className="text-[9px] uppercase font-bold text-slate-500 block">Admission Class (داخلہ ڪلاس)</span>
              <strong className="text-xs font-bold text-slate-900">{student.admissionClass || student.currentClass}</strong>
            </div>
            <div>
              <span className="text-[9px] uppercase font-bold text-slate-500 block">Roll No & Section</span>
              <strong className="text-xs font-bold text-slate-900 font-mono">#{student.rollNo} (Sec {student.section})</strong>
            </div>
          </div>
        </div>

        {/* Photo Box */}
        <div className="w-24 h-28 border-2 border-dashed border-slate-400 rounded bg-slate-50 flex flex-col items-center justify-center text-center shrink-0 p-1">
          {student.photoUrl ? (
            <img src={student.photoUrl} alt={student.name} className="w-full h-full object-cover rounded" referrerPolicy="no-referrer" />
          ) : (
            <div className="text-[9px] text-slate-400 font-medium">
              <Camera size={18} className="mx-auto mb-1 text-slate-400" />
              <p>Passport Photo</p>
              <p className="text-[8px] text-slate-400">(پاسپورٽ تصوير)</p>
            </div>
          )}
        </div>
      </div>

      {/* Main Particulars Table */}
      <div className="border border-slate-900 rounded overflow-hidden mb-4 text-xs">
        <div className="bg-slate-900 text-white font-bold px-3 py-1 text-[10px] uppercase tracking-wider flex justify-between">
          <span>Student Particulars & Guardian Bio-Data</span>
          <span>شاگرد ۽ والدين جون تفصيلون</span>
        </div>

        <table className="w-full border-collapse">
          <tbody className="divide-y divide-slate-300 text-[11px]">
            <tr className="divide-x divide-slate-300">
              <td className="p-2 bg-slate-50 font-bold w-1/3 text-slate-800">
                Pupil Full Name <br />
                <span className="text-[9px] text-slate-500 font-normal">شاگرد جو پورو نالو</span>
              </td>
              <td className="p-2 font-black text-slate-950 text-xs uppercase" colSpan={3}>
                {student.name}
              </td>
            </tr>

            <tr className="divide-x divide-slate-300">
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Father's Name <br />
                <span className="text-[9px] text-slate-500 font-normal">پيءُ جو نالو</span>
              </td>
              <td className="p-2 font-bold text-slate-900" colSpan={3}>
                {student.fatherName}
              </td>
            </tr>

            <tr className="divide-x divide-slate-300">
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Caste / Surname <br />
                <span className="text-[9px] text-slate-500 font-normal">ذات / قوم</span>
              </td>
              <td className="p-2 font-bold text-slate-900">
                {student.casteSurname}
              </td>
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Gender / جنس
              </td>
              <td className="p-2 font-bold text-slate-900">
                {student.gender === 'Male' ? 'Male (ڇوڪرو)' : 'Female (ڇوڪري)'}
              </td>
            </tr>

            <tr className="divide-x divide-slate-300">
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Date of Birth <br />
                <span className="text-[9px] text-slate-500 font-normal">تاريخ پيدائش</span>
              </td>
              <td className="p-2 font-mono font-bold text-slate-900">
                {student.dob}
              </td>
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Blood Group / بلڊ گروپ
              </td>
              <td className="p-2 font-mono font-bold text-slate-900">
                {student.bloodGroup || 'B+'}
              </td>
            </tr>

            <tr className="divide-x divide-slate-300">
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                DOB in Words <br />
                <span className="text-[9px] text-slate-500 font-normal">لفظن ۾ تاريخ پيدائش</span>
              </td>
              <td className="p-2 font-semibold text-slate-900" colSpan={3}>
                {student.dobWords || formatDateToWords(student.dob)}
              </td>
            </tr>

            <tr className="divide-x divide-slate-300">
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Student B-Form No. <br />
                <span className="text-[9px] text-slate-500 font-normal">شاگرد ب-فارم نمبر</span>
              </td>
              <td className="p-2 font-mono font-bold text-slate-900">
                {student.bFormNo || 'N/A'}
              </td>
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Father CNIC No. <br />
                <span className="text-[9px] text-slate-500 font-normal">پيءُ جو قومي شناکٽي ڪارڊ</span>
              </td>
              <td className="p-2 font-mono font-bold text-slate-900">
                {student.fatherCnic || 'N/A'}
              </td>
            </tr>

            <tr className="divide-x divide-slate-300">
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Emergency Mobile No. <br />
                <span className="text-[9px] text-slate-500 font-normal">رابطي لاءِ فون نمبر</span>
              </td>
              <td className="p-2 font-mono font-bold text-slate-900" colSpan={3}>
                {student.guardianPhone || '0300-XXXXXXX'}
              </td>
            </tr>

            <tr className="divide-x divide-slate-300">
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Residential Address <br />
                <span className="text-[9px] text-slate-500 font-normal">پورو رها ئشي پتو</span>
              </td>
              <td className="p-2 font-medium text-slate-900" colSpan={3}>
                {student.address || 'Ali Goharabad (AGSPM), Larkana'}
              </td>
            </tr>

            <tr className="divide-x divide-slate-300">
              <td className="p-2 bg-slate-50 font-bold text-slate-800">
                Previous School Attended <br />
                <span className="text-[9px] text-slate-500 font-normal">پوئين اسڪول جو نالو</span>
              </td>
              <td className="p-2 font-medium text-slate-900" colSpan={3}>
                {student.previousSchool || 'Nil / Direct Fresh Admission'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Parent Undertaking Statement */}
      <div className="bg-slate-50 border border-slate-300 p-3 rounded mb-5 text-xs space-y-1">
        <h4 className="font-bold text-slate-900 border-b border-slate-200 pb-1 flex justify-between text-[11px]">
          <span>PARENT / GUARDIAN UNDERTAKING DECLARATION</span>
          <span>والدين جو اقرارنامو</span>
        </h4>
        <p className="text-[10px] text-slate-800 leading-relaxed">
          منهنجي علم مطابق مٿين سموري معلومات صحيح ۽ درسته آهي. مان حلف نامو کڻي اقرار ڪيان ٿو/ٿي ته منهنجو ٻار اسڪول جي سڀني قانونن، پاليسين، ۽ حاضريءَ جي سخت پابندي ڪندو.
        </p>
      </div>

      {/* Footer Signatures */}
      <div className="grid grid-cols-3 gap-3 pt-3 border-t-2 border-slate-800 text-[10px]">
        <div className="text-center space-y-6">
          <p className="font-bold text-slate-800">Parent/Guardian Signature <br />(والدين/سرپرست جي صحيح)</p>
          <div className="border-t border-slate-800 pt-1 font-mono text-[9px]">
            CNIC: {student.fatherCnic || '____________'}
          </div>
        </div>

        <div className="text-center space-y-6">
          <p className="font-bold text-slate-800">Class Incharge Signature <br />(انچارج ڪلاس جي صحيح)</p>
          <div className="border-t border-slate-800 pt-1 font-mono text-[9px]">
            VERIFIED RECORD
          </div>
        </div>

        <div className="text-center space-y-2 flex flex-col items-center">
          <div className="flex items-center gap-1.5">
            <QRCodeSVG 
              value={`GBELS-AGSPM-ADM-GR${student.grNo}-${student.name}`}
              className="w-10 h-10 border border-slate-300 p-0.5 rounded"
            />
            <div className="text-left text-[8px] font-mono text-slate-600">
              <p className="font-bold">OFFICIAL SEAL</p>
              <p>SEMIS: {settings.semisCode}</p>
            </div>
          </div>
          <div className="border-t border-slate-800 w-full pt-1">
            <p className="font-black text-slate-900 uppercase">Headmaster Signature & Stamp</p>
            <p className="text-[8px] text-slate-600">{settings.headmasterName}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImportFile}
        accept=".json,.csv,.txt"
        className="hidden"
      />

      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 p-6 rounded-xl shadow-xs">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="text-blue-600" size={22} />
            Pupil Enrollment & Student Directory
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Official student records, GR register link, ID cards, profiles and certificate generation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs border border-slate-300 transition-colors"
            title="Import Students from JSON or CSV"
          >
            <Upload size={14} />
            <span>Import</span>
          </button>
          
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs border border-slate-300 transition-colors"
            title="Export Students to CSV Spreadsheet"
          >
            <Download size={14} />
            <span>CSV</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all"
            title="Export All Students to Excel (.xlsx)"
          >
            <FileSpreadsheet size={15} />
            <span>Excel (.xlsx)</span>
          </button>

          <button
            onClick={handleExportJson}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs border border-slate-300 transition-colors"
            title="Backup Students to JSON"
          >
            <Download size={14} />
            <span>JSON</span>
          </button>

          <button
            onClick={() => {
              setSelectedAdmissionStudent(null);
              setIsAdmissionModalOpen(true);
            }}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors"
            title="Auto Print Official Student Admission Forms (داخلہ فارم)"
          >
            <ClipboardList size={15} />
            <span>Admission Forms (داخلہ فارم)</span>
          </button>

          <button
            onClick={() => {
              if (window.confirm('Do you want to re-sequence all active student roll numbers to 5-digit format starting from 40601?')) {
                const updated = students.map((s, idx) => ({
                  ...s,
                  rollNo: 40601 + idx
                }));
                onSaveStudents(updated);
                alert(`Successfully assigned 5-digit roll numbers (40601 to ${40600 + updated.length}) to all ${updated.length} students!`);
              }
            }}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-300 font-bold text-xs shadow-xs transition-colors"
            title="Assign 5-Digit Roll Numbers (40601+) to all students"
          >
            <ScanLine size={14} className="text-purple-600" />
            <span>5-Digit Roll Nos (40601+)</span>
          </button>

          <button
            onClick={() => {
              setBatchIdCardInitialStudentId(undefined);
              setIsBatchIdCardModalOpen(true);
            }}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-xs transition-all cursor-pointer hover:scale-105"
            title="CNIC Size Student ID Card Studio (10 Cards per A4 Sheet)"
          >
            <CreditCard size={15} />
            <span>10 ID Cards / A4 Sheet</span>
          </button>

          <button
            onClick={() => setIsTextCaseModalOpen(true)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white font-extrabold text-xs shadow-xs transition-all cursor-pointer hover:scale-105"
            title="Convert Student Text Case (UPPERCASE, Title Case, lowercase, Sentence Case)"
          >
            <Type size={15} />
            <span>Text Case (صورتخطي)</span>
          </button>

          <button
            onClick={handleOpenAddModal}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors"
          >
            <Plus size={16} />
            <span>New Admission (Add Pupil)</span>
          </button>
        </div>
      </div>

      {/* Placeholder Student Repair Banner */}
      {students.some(s => !s.name || s.name.toLowerCase().includes('imported pupil') || s.name.toLowerCase().startsWith('student ') || s.name.toLowerCase().startsWith('pupil ')) && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-amber-900 text-xs shadow-xs">
          <div className="flex items-center gap-3">
            <AlertTriangle className="text-amber-600 shrink-0" size={20} />
            <div>
              <p className="font-bold">
                Some student records have placeholder names ("Imported Pupil").
              </p>
              <p className="text-[11px] text-amber-700">
                Click here to auto-restore all authentic student names (HIDAYATULLAH, IRFAN ALI, etc.) and complete official records.
              </p>
            </div>
          </div>
          <button
            onClick={handleRepairPlaceholderNames}
            className="shrink-0 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 size={15} />
            <span>Auto-Repair Names (نالا درست ڪريو)</span>
          </button>
        </div>
      )}

      {/* Filters & Search Row */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
        {/* Search */}
        <div className="md:col-span-2 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Name, GR No, Father, Caste, B-Form..."
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg pl-9 pr-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all placeholder:text-slate-400"
          />
        </div>

        {/* Class Filter */}
        <div>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
          >
            <option value="all">All Classes (Kachi - 8th)</option>
            {ALL_CLASSES.map(cls => (
              <option key={cls} value={cls}>{cls}</option>
            ))}
          </select>
        </div>

        {/* Section Filter */}
        <div>
          <select
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
          >
            <option value="all">All Sections (A, B, C)</option>
            <option value="A">Section A</option>
            <option value="B">Section B</option>
            <option value="C">Section C</option>
            <option value="General">General</option>
          </select>
        </div>

        {/* Status Filter */}
        <div>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active Enrolled</option>
            <option value="Transferred">Transferred</option>
            <option value="Struck Off">Struck Off</option>
            <option value="Passed Out">Passed Out</option>
          </select>
        </div>
      </div>

      {/* Floating / Top Bulk Action Bar */}
      {selectedStudentIds.size > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md animate-in fade-in sticky top-2 z-20">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-rose-600 text-white font-black flex items-center justify-center text-xs shadow-xs">
              {selectedStudentIds.size}
            </span>
            <div>
              <span className="font-bold text-slate-900 block text-xs">
                {selectedStudentIds.size} Student Record{selectedStudentIds.size > 1 ? 's' : ''} Selected
              </span>
              <span className="text-[10px] text-rose-700 font-medium">
                Click delete to permanently remove all selected students simultaneously.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedStudentIds(new Set())}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold transition-colors cursor-pointer text-xs"
            >
              Deselect All
            </button>
            <button
              onClick={handleDeleteSelectedStudents}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer text-xs"
            >
              <Trash2 size={14} />
              <span>Delete Selected ({selectedStudentIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* Student Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-700">
              Showing <strong className="text-blue-600 font-bold">{filteredStudents.length}</strong> Students
            </span>
            {filteredStudents.length > 0 && (
              <button
                onClick={handleToggleSelectAll}
                className="text-[11px] font-bold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded border border-blue-200 transition-colors cursor-pointer"
              >
                {selectedStudentIds.size > 0 && selectedStudentIds.size === filteredStudents.length
                  ? 'Deselect All'
                  : `Select All (${filteredStudents.length})`}
              </button>
            )}
          </div>
          <span className="text-[11px] text-slate-500 font-medium">
            GBELS AGSPM Institutional Registry
          </span>
        </div>

        <div className="overflow-x-auto">
          {/* Hidden File Input for 1-Click Row Photo Upload */}
          <input
            type="file"
            ref={rowPhotoUploadInputRef}
            accept="image/*"
            className="hidden"
            onChange={handleRowPhotoFileSelected}
          />
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 font-semibold">
              <tr>
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={filteredStudents.length > 0 && selectedStudentIds.size === filteredStudents.length}
                    onChange={handleToggleSelectAll}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    title="Select all filtered students"
                  />
                </th>
                <th className="py-3 px-3.5">GR No</th>
                <th className="py-3 px-3">Roll</th>
                <th className="py-3 px-4">Student & Father Name</th>
                <th className="py-3 px-3">Class & Sec</th>
                <th className="py-3 px-3">Caste</th>
                <th className="py-3 px-3">B-Form / Phone</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-400">
                    No student records found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => {
                  const isSelected = selectedStudentIds.has(student.id);
                  return (
                  <tr key={student.id} className={`transition-colors ${isSelected ? 'bg-rose-50/60' : 'hover:bg-slate-50/70'}`}>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => handleToggleSelectStudent(student.id, e as any)}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3.5 font-mono font-bold text-blue-600">
                      GR-{student.grNo}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 font-semibold">
                      #{student.rollNo}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div 
                          className="relative group shrink-0 cursor-pointer"
                          onClick={() => triggerRowPhotoUpload(student.id)}
                          title="Click to Upload / Change Student Photo (تصوير اپلوڊ ڪريو)"
                        >
                          {student.photoUrl ? (
                            <img
                              src={student.photoUrl}
                              alt={student.name}
                              className="w-8 h-8 rounded-full object-cover border border-slate-200"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center font-bold text-[11px]">
                              {student.name.charAt(0)}
                            </div>
                          )}
                          <div className="absolute inset-0 bg-black/60 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                            <Camera size={12} />
                          </div>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 leading-tight">{student.name}</p>
                          <p className="text-[11px] text-slate-500">{student.fatherName}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-slate-800">{student.currentClass}</span>
                      <span className="text-[10px] text-slate-400 ml-1">({student.section})</span>
                    </td>
                    <td className="py-3 px-3 text-slate-600 font-medium">
                      {student.casteSurname}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                      <div>{student.bFormNo || 'N/A'}</div>
                      <div className="text-[10px] text-slate-400">{student.guardianPhone}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                          student.status === 'Active'
                            ? 'bg-green-100 text-green-700'
                            : student.status === 'Transferred'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {student.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* View Dossier */}
                        <button
                          onClick={() => onViewStudentProfile(student.id)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                          title="View Profile Dossier"
                        >
                          <Eye size={14} />
                        </button>

                        {/* Admission Form (داخلہ فارم) Auto Print */}
                        <button
                          onClick={() => {
                            setSelectedAdmissionStudent(student);
                            setIsAdmissionModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 transition-colors"
                          title="Auto Printable Student Admission Form (داخلہ فارم)"
                        >
                          <ClipboardList size={14} />
                        </button>

                        {/* ID Card Print */}
                        <button
                          onClick={() => {
                            setBatchIdCardInitialStudentId(student.id);
                            setIsBatchIdCardModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors cursor-pointer"
                          title="Print Student ID Card (CNIC Size, 10 per A4 Sheet)"
                        >
                          <CreditCard size={14} />
                        </button>

                        {/* Progress Report */}
                        <button
                          onClick={() => onGenerateReportCard(student.id)}
                          className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors cursor-pointer"
                          title="Generate Progress Report"
                        >
                          <FileText size={14} />
                        </button>

                        {/* Test Marks History & Graph */}
                        <button
                          onClick={() => setTestHistoryStudent(student)}
                          className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-colors cursor-pointer"
                          title="Permanent Test Marks Record & Trend Graph"
                        >
                          <TrendingUp size={14} />
                        </button>

                        {/* Restore button if not active */}
                        {student.status !== 'Active' && (
                          <button
                            onClick={() => {
                              const updated = students.map(s => s.id === student.id ? { ...s, status: 'Active' as StudentStatus, dateOfLeaving: undefined, reasonOfLeaving: undefined } : s);
                              onSaveStudents(updated);
                              alert(`Student ${student.name} restored to Active admissions successfully!`);
                            }}
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors flex items-center gap-1 font-semibold text-[11px] px-2"
                            title="Restore Student back to Active Admissions list"
                          >
                            <CheckCircle size={13} />
                            <span>Restore</span>
                          </button>
                        )}

                        {/* Photo Upload / Update */}
                        <button
                          onClick={() => triggerRowPhotoUpload(student.id)}
                          className={`p-1.5 rounded-lg transition-colors ${
                            student.photoUrl 
                              ? 'bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200' 
                              : 'bg-slate-100 hover:bg-purple-50 text-slate-600 hover:text-purple-700'
                          }`}
                          title={student.photoUrl ? "Change Student Photo (تصوير تبديل ڪريو)" : "Upload Student Photo (تصوير اپلوڊ ڪريو)"}
                        >
                          <Camera size={14} />
                        </button>

                        {/* Edit */}
                        <button
                          onClick={() => handleOpenEditModal(student)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                          title="Edit Student Info"
                        >
                          <Edit2 size={14} />
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => handleDeleteStudent(student.id)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors"
                          title="Delete Record"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Student Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl animate-in fade-in zoom-in-95 text-slate-900">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50 rounded-t-xl">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <Users size={16} className="text-blue-600" />
                {editingStudent ? 'Edit Student Details' : 'Student Admission Form (New Enrollment)'}
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitStudent} className="p-5 overflow-y-auto space-y-4 custom-scrollbar flex-1 text-xs">
              {/* Real-Time Duplicate Student Warning Banner */}
              {(() => {
                const liveDup = findDuplicateStudent(formData, students, editingStudent?.id);
                if (liveDup.isDuplicate) {
                  return (
                    <div className="bg-rose-50 border-2 border-rose-400 text-rose-900 rounded-xl p-3 flex items-start gap-2.5 shadow-xs animate-in fade-in">
                      <ShieldAlert size={18} className="text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-xs text-rose-950">Duplicate Student Detected (شاگرد اڳ ۾ ئي موجود آهي)</h4>
                          <span className="bg-rose-600 text-white text-[9px] px-1.5 py-0.2 rounded font-mono font-bold uppercase">Skipped on Submit</span>
                        </div>
                        <p className="text-[11px] text-rose-800 font-medium leading-relaxed">
                          {liveDup.description}
                        </p>
                        <p className="text-[10.5px] text-rose-700 font-semibold font-sindhi">
                          {liveDup.sindhiDescription}
                        </p>
                        <p className="text-[10px] text-rose-600 font-bold italic pt-0.5">
                          ⚠️ Duplicate records are not allowed. Please enter a different G.R. number or verify student credentials.
                        </p>
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">G.R. Number *</label>
                  <input
                    type="text"
                    required
                    value={formData.grNo}
                    onChange={(e) => setFormData({ ...formData, grNo: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono font-bold text-blue-600 focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Roll Number</label>
                  <input
                    type="number"
                    value={formData.rollNo}
                    onChange={(e) => setFormData({ ...formData, rollNo: parseInt(e.target.value, 10) || 1 })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Enrollment Class *</label>
                  <select
                    value={formData.currentClass}
                    onChange={(e) => {
                      const newCls = e.target.value as StudentClass;
                      const isKachi = newCls === 'Kachi' || newCls === 'Nursery' || newCls === 'ECE';
                      if (!editingStudent) {
                        if (isKachi && (!formData.grNo || !formData.grNo.startsWith('K-'))) {
                          const kachiCount = students.filter(s => s.currentClass === 'Kachi' || s.currentClass === 'Nursery' || s.currentClass === 'ECE').length;
                          setFormData({ ...formData, currentClass: newCls, admissionClass: newCls, grNo: `K-${kachiCount + 1}` });
                          return;
                        } else if (!isKachi && (formData.grNo?.startsWith('K-') || !formData.grNo)) {
                          const maxGr = students.reduce((max, s) => {
                            const isSStdKachi = s.currentClass === 'Kachi' || s.currentClass === 'Nursery' || s.currentClass === 'ECE' || s.grNo.startsWith('K');
                            if (isSStdKachi) return max;
                            const num = parseInt(s.grNo.replace(/\D/g, ''), 10);
                            return !isNaN(num) && num > max ? num : max;
                          }, 100);
                          setFormData({ ...formData, currentClass: newCls, admissionClass: newCls, grNo: String(maxGr + 1) });
                          return;
                        }
                      }
                      setFormData({ ...formData, currentClass: newCls, admissionClass: formData.admissionClass || newCls });
                    }}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
                  >
                    {ALL_CLASSES.map(cls => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Pupil Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Muhammad Ali"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-semibold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Father's Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ghulam Rasool"
                    value={formData.fatherName}
                    onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-semibold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Caste / Surname *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Samejo / Abro"
                    value={formData.casteSurname}
                    onChange={(e) => setFormData({ ...formData, casteSurname: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Section</label>
                  <select
                    value={formData.section}
                    onChange={(e) => setFormData({ ...formData, section: e.target.value as Section })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="A">Section A</option>
                    <option value="B">Section B</option>
                    <option value="C">Section C</option>
                    <option value="General">General</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={formData.dob}
                    onChange={(e) => {
                      const newDob = e.target.value;
                      setFormData({
                        ...formData,
                        dob: newDob,
                        dobWords: formatDateToWords(newDob)
                      });
                    }}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">DOB in Words (لفظن ۾)</label>
                  <input
                    type="text"
                    placeholder="e.g. Fourteenth August Two Thousand Fifteen"
                    value={formData.dobWords || (formData.dob ? formatDateToWords(formData.dob) : '')}
                    onChange={(e) => setFormData({ ...formData, dobWords: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Gender</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value as Gender })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Male">Male (ڇوڪرو)</option>
                    <option value="Female">Female (ڇوڪري)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">B-Form / CNIC No.</label>
                  <input
                    type="text"
                    placeholder="43203-XXXXXXX-X"
                    value={formData.bFormNo}
                    onChange={(e) => setFormData({ ...formData, bFormNo: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Father CNIC</label>
                  <input
                    type="text"
                    placeholder="43203-XXXXXXX-X"
                    value={formData.fatherCnic}
                    onChange={(e) => setFormData({ ...formData, fatherCnic: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Emergency Mobile No.</label>
                  <input
                    type="text"
                    placeholder="0300-XXXXXXX"
                    value={formData.guardianPhone}
                    onChange={(e) => setFormData({ ...formData, guardianPhone: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Admission Date</label>
                  <input
                    type="date"
                    value={formData.admissionDate}
                    onChange={(e) => setFormData({ ...formData, admissionDate: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as StudentStatus })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-semibold focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Active">Active (داخل)</option>
                    <option value="Transferred">Transferred (ٻئي اسڪول ويو)</option>
                    <option value="Struck Off">Struck Off (خارج)</option>
                    <option value="Passed Out">Passed Out (پاس ٿيو)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Blood Group</label>
                  <select
                    value={formData.bloodGroup}
                    onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Residential Address</label>
                <input
                  type="text"
                  placeholder="Village / Muhalla, Ali Goharabad, Larkana"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Student Profile Picture Direct Upload & Preview Section */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 col-span-1 sm:col-span-2 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Camera size={15} className="text-blue-600" />
                      Student Profile Picture (شاگرد جي تصوير اپلوڊ ڪريو)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Upload passport photo directly from device or capture via mobile camera. Auto-scaled for admission dossiers & student ID cards.
                    </p>
                  </div>
                  {formData.photoUrl && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-mono self-start sm:self-auto">
                      ✓ Photo Attached
                    </span>
                  )}
                </div>

                <input
                  type="file"
                  ref={studentPhotoFileInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={handleStudentPhotoUpload}
                />

                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {/* Photo Preview Frame */}
                  <div className="relative w-24 h-28 rounded-lg border-2 border-dashed border-blue-400 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-xs group">
                    {formData.photoUrl ? (
                      <>
                        <img
                          src={formData.photoUrl}
                          alt="Student Profile"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-1.5 transition-opacity">
                          <button
                            type="button"
                            onClick={() => studentPhotoFileInputRef.current?.click()}
                            className="text-[10px] bg-blue-600 text-white px-2.5 py-1 rounded font-bold hover:bg-blue-700 shadow-xs cursor-pointer"
                          >
                            Change
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, photoUrl: '' })}
                            className="text-[10px] bg-rose-600 text-white px-2.5 py-1 rounded font-bold hover:bg-rose-700 shadow-xs cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-400 p-2 text-center">
                        <Camera size={26} className="text-slate-300 mb-1" />
                        <span className="text-[9px] font-bold text-slate-500">Passport Photo</span>
                        <span className="text-[8px] text-slate-400 font-sindhi">(پاسپورٽ تصوير)</span>
                      </div>
                    )}

                    {isProcessingPhoto && (
                      <div className="absolute inset-0 bg-white/85 backdrop-blur-2xs flex flex-col items-center justify-center text-blue-600 z-10">
                        <Loader2 size={20} className="animate-spin mb-1" />
                        <span className="text-[9px] font-bold">Optimizing...</span>
                      </div>
                    )}
                  </div>

                  {/* Upload Controls */}
                  <div className="flex-1 space-y-2.5 text-xs w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isProcessingPhoto}
                        onClick={() => studentPhotoFileInputRef.current?.click()}
                        className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <Camera size={14} />
                        <span>{formData.photoUrl ? 'Change / Upload New Photo' : 'Upload Photo from Device (تصوير اپلوڊ ڪريو)'}</span>
                      </button>

                      {formData.photoUrl && (
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, photoUrl: '' })}
                          className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold transition-colors cursor-pointer"
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>

                    <div className="pt-0.5">
                      <label className="block text-[11px] text-slate-500 font-medium mb-1">Or Direct Web Image URL (اختياري لنڪ):</label>
                      <input
                        type="url"
                        placeholder="https://..."
                        value={formData.photoUrl}
                        onChange={(e) => setFormData({ ...formData, photoUrl: e.target.value })}
                        className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 font-mono text-[11px] focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Document Upload & Smart Scan Section */}
              <div className="col-span-1 sm:col-span-2 mt-4 pt-4 border-t border-slate-200">
                <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <ScanLine size={18} className="text-blue-600" />
                  Document Upload & Smart Scan
                </h3>
                <p className="text-xs text-slate-500 mb-4">Upload document images and click 'Scan' to automatically extract and populate data fields.</p>
                
                {/* Hidden File Inputs for Document Capture */}
                <input
                  type="file"
                  ref={bFormFileInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleDocFileUpload(e, 'bForm')}
                />
                <input
                  type="file"
                  ref={parentCnicFileInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleDocFileUpload(e, 'parentCnic')}
                />
                <input
                  type="file"
                  ref={prevSchoolFileInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleDocFileUpload(e, 'prevSchoolCert')}
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Parent CNIC */}
                  <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mb-2">
                      <UserCheck size={24} />
                    </div>
                    <h4 className="font-semibold text-slate-800 text-xs mb-1">Parent CNIC</h4>
                    
                    {formData.parentCnicUrl ? (
                      <div className="relative w-full h-24 mt-2 rounded-lg overflow-hidden border border-slate-300">
                        <img src={formData.parentCnicUrl} alt="CNIC" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                           <button type="button" onClick={() => setFormData({...formData, parentCnicUrl: ''})} className="text-white text-xs bg-red-600 px-2 py-1 rounded">Remove</button>
                        </div>
                      </div>
                    ) : (
                      <button 
                        type="button" 
                        onClick={() => simulateScanAndExtract('parentCnic')}
                        disabled={scanningDocType !== null}
                        className="mt-2 w-full py-2 rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
                      >
                        {scanningDocType === 'parentCnic' ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                        {scanningDocType === 'parentCnic' ? 'Scanning...' : 'Upload & Scan'}
                      </button>
                    )}
                  </div>

                  {/* Student B-Form */}
                  <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-2">
                      <FileText size={24} />
                    </div>
                    <h4 className="font-semibold text-slate-800 text-xs mb-1">Student B-Form</h4>
                    
                    {formData.bFormUrl ? (
                      <div className="relative w-full h-24 mt-2 rounded-lg overflow-hidden border border-slate-300">
                        <img src={formData.bFormUrl} alt="B-Form" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                           <button type="button" onClick={() => setFormData({...formData, bFormUrl: ''})} className="text-white text-xs bg-red-600 px-2 py-1 rounded">Remove</button>
                        </div>
                      </div>
                    ) : (
                      <button 
                        type="button" 
                        onClick={() => simulateScanAndExtract('bForm')}
                        disabled={scanningDocType !== null}
                        className="mt-2 w-full py-2 rounded-lg bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
                      >
                        {scanningDocType === 'bForm' ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                        {scanningDocType === 'bForm' ? 'Scanning...' : 'Upload & Scan'}
                      </button>
                    )}
                  </div>

                  {/* Previous School Cert */}
                  <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mb-2">
                      <Stamp size={24} />
                    </div>
                    <h4 className="font-semibold text-slate-800 text-xs mb-1">Prev. School Cert</h4>
                    
                    {formData.prevSchoolCertUrl ? (
                      <div className="relative w-full h-24 mt-2 rounded-lg overflow-hidden border border-slate-300">
                        <img src={formData.prevSchoolCertUrl} alt="Certificate" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                           <button type="button" onClick={() => setFormData({...formData, prevSchoolCertUrl: ''})} className="text-white text-xs bg-red-600 px-2 py-1 rounded">Remove</button>
                        </div>
                      </div>
                    ) : (
                      <button 
                        type="button" 
                        onClick={() => simulateScanAndExtract('prevSchoolCert')}
                        disabled={scanningDocType !== null}
                        className="mt-2 w-full py-2 rounded-lg bg-white border border-amber-200 text-amber-700 hover:bg-amber-50 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
                      >
                        {scanningDocType === 'prevSchoolCert' ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                        {scanningDocType === 'prevSchoolCert' ? 'Scanning...' : 'Upload & Scan'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="col-span-1 sm:col-span-2 pt-3 border-t border-slate-200 flex justify-end gap-2 mt-4">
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
                  {editingStudent ? 'Update Pupil Record' : 'Save & Register Pupil'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ID Card Print Preview Modal */}
      {idCardModalStudent && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 shadow-2xl text-slate-900">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <CreditCard size={18} className="text-blue-600" />
                Student Identification Card Badge
              </h3>
              <button
                onClick={() => setIdCardModalStudent(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            {/* Printable ID Card Container */}
            <div className="py-6 flex justify-center">
              <div 
                id="student-id-card"
                className="w-80 rounded-xl bg-gradient-to-br from-sky-600 via-blue-700 to-indigo-800 border-2 border-sky-300 p-4 text-white shadow-xl relative overflow-hidden"
              >
                {/* Interactive Draggable Official Signature & Stamp Overlay with Real Ink Blend */}
                <DraggableSignatureStampOverlay
                  settings={settings}
                  defaultSigPos={{ x: 62, y: 84, width: 85 }}
                  defaultStampPos={{ x: 42, y: 80, width: 60 }}
                />

                {/* Hidden input for ID Card Photo Upload */}
                <input
                  type="file"
                  ref={idCardPhotoInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={handleIdCardPhotoUpload}
                />

                {/* Header Badge */}
                <div className="flex items-center gap-2 pb-2 border-b border-blue-400/30">
                  <SchoolLogo 
                    size={36} 
                    schoolNameText={settings.schoolName} 
                    semisCodeText={`SEMIS: ${settings.semisCode}`} 
                    colorTheme={settings.logoColorTheme}
                    className="shrink-0" 
                  />
                  <div className="flex-1 text-center pr-2">
                    <p className="text-[8px] font-black uppercase tracking-wider text-blue-200 leading-tight">
                      Govt. of Sindh • School Education Dept.
                    </p>
                    <h4 className="text-[11px] font-black text-white leading-tight mt-0.5 font-serif">
                      {settings.schoolName}
                    </h4>
                    <p className="text-[8px] text-slate-300 font-mono">SEMIS: {settings.semisCode}</p>
                  </div>
                </div>

                {/* Photo & Info */}
                <div className="flex items-center gap-3 my-3">
                  <div 
                    className="w-16 h-20 rounded-lg bg-slate-800 border-2 border-white/80 overflow-hidden shrink-0 flex items-center justify-center relative group cursor-pointer"
                    onClick={() => idCardPhotoInputRef.current?.click()}
                    title="Click to Upload / Change Student Photo (تصوير اپلوڊ ڪريو)"
                  >
                    {idCardModalStudent.photoUrl ? (
                      <img
                        src={idCardModalStudent.photoUrl}
                        alt={idCardModalStudent.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="font-black text-xl text-blue-300">
                        {idCardModalStudent.name.charAt(0)}
                      </span>
                    )}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white text-[8px] font-bold transition-opacity">
                      <Camera size={12} className="mb-0.5" />
                      <span>Upload</span>
                    </div>
                  </div>

                  <div className="text-[11px] space-y-0.5 flex-1">
                    <p className="text-xs font-black text-white line-clamp-1">{idCardModalStudent.name}</p>
                    <p className="text-slate-200 font-medium text-[10px]">S/O: {idCardModalStudent.fatherName}</p>
                    <div className="flex items-center justify-between text-[10px] pt-1">
                      <span className="font-mono text-blue-300 font-bold">GR-{idCardModalStudent.grNo}</span>
                      <span className="bg-blue-900/80 px-1.5 py-0.5 rounded text-[9px] font-bold border border-blue-500/40">
                        {idCardModalStudent.currentClass} ({idCardModalStudent.section})
                      </span>
                    </div>
                    <p className="text-[9px] text-slate-300 font-mono">DOB: {idCardModalStudent.dob}</p>
                    <p className="text-[9px] text-slate-300 font-mono">Blood: {idCardModalStudent.bloodGroup || 'B+'}</p>
                  </div>
                </div>

                {/* Footer with QR & Stamp */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-700 text-[8px] text-slate-300">
                  <div className="w-12 h-12 bg-white p-0.5 rounded border">
                    <QRCodeSVG 
                      value={`GBELS-AGSPM-GR${idCardModalStudent.grNo}-${idCardModalStudent.name}`} 
                      className="w-full h-full"
                    />
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-slate-200">Principal Signature</p>
                    <p className="text-[7px] text-blue-300 font-mono">VALID FOR {settings.currentAcademicYear}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                onClick={() => setIdCardModalStudent(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs"
              >
                <Printer size={15} /> Print Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admission Form Modal (New Multi-Functional Version) */}
      <AdmissionFormModal
        isOpen={isAdmissionModalOpen}
        onClose={() => setIsAdmissionModalOpen(false)}
        students={students}
        settings={settings}
        initialStudent={selectedAdmissionStudent}
        onSaveStudent={(updatedStudent) => {
          const isExisting = students.some(s => s.id === updatedStudent.id);
          if (isExisting) {
            // Check if user changed GR or info to clash with another existing student
            const dupCheck = findDuplicateStudent(updatedStudent, students, updatedStudent.id);
            if (dupCheck.isDuplicate) {
              alert(`⚠️ DUPLICATE CONFLICT:\n\n${dupCheck.description}\n\nCannot update record with duplicate credentials.`);
              return;
            }
            onSaveStudents(students.map(s => s.id === updatedStudent.id ? updatedStudent : s));
          } else {
            // Check if new student is duplicate
            const dupCheck = findDuplicateStudent(updatedStudent, students);
            if (dupCheck.isDuplicate) {
              alert(`⚠️ DUPLICATE ADMISSION PREVENTED (شاگرد اڳ ۾ ئي موجود آهي):\n\n${dupCheck.description}\n${dupCheck.sindhiDescription}\n\nDuplicate student entry is skipped and cannot be saved.`);
              return;
            }
            onSaveStudents([updatedStudent, ...students]);
          }
        }}
      />

      {/* CNIC Size Batch Student ID Card Studio (10 Cards per A4 Sheet) */}
      <BatchStudentIDCardModal
        isOpen={isBatchIdCardModalOpen}
        onClose={() => setIsBatchIdCardModalOpen(false)}
        students={students}
        settings={settings}
        initialSelectedStudentId={batchIdCardInitialStudentId}
      />

      {/* Text Case Converter Modal (شاگردن جي ڊيٽا جي صورتخطي تبديل ڪريو) */}
      {isTextCaseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in duration-150">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 p-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300">
                  <Type size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-base">Text Case Converter (اکرن جي صورتخطي)</h3>
                  <p className="text-xs text-blue-200">
                    Transform student names, father names, and addresses into UPPERCASE, Title Case, etc.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsTextCaseModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Select Case Option */}
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                  1. Select Target Text Case (صورتخطي جي نوعيت چونڊيو):
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCaseType('titlecase')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedCaseType === 'titlecase'
                        ? 'bg-blue-50 border-blue-600 text-blue-900 font-bold ring-2 ring-blue-500/20 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">Title Case</div>
                    <div className="text-[10px] text-slate-500 mt-1">Muhammad Ali</div>
                    <div className="text-[9px] text-blue-600 font-semibold mt-0.5">ہر لفظ جو پهريون اکر وڏو</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedCaseType('uppercase')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedCaseType === 'uppercase'
                        ? 'bg-blue-50 border-blue-600 text-blue-900 font-bold ring-2 ring-blue-500/20 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">UPPERCASE</div>
                    <div className="text-[10px] text-slate-500 mt-1">MUHAMMAD ALI</div>
                    <div className="text-[9px] text-blue-600 font-semibold mt-0.5">سڀ وڏا اکر</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedCaseType('sentencecase')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedCaseType === 'sentencecase'
                        ? 'bg-blue-50 border-blue-600 text-blue-900 font-bold ring-2 ring-blue-500/20 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">Sentence case</div>
                    <div className="text-[10px] text-slate-500 mt-1">Muhammad ali</div>
                    <div className="text-[9px] text-blue-600 font-semibold mt-0.5">جملي جو پهرين اکر وڏو</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedCaseType('lowercase')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedCaseType === 'lowercase'
                        ? 'bg-blue-50 border-blue-600 text-blue-900 font-bold ring-2 ring-blue-500/20 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">lowercase</div>
                    <div className="text-[10px] text-slate-500 mt-1">muhammad ali</div>
                    <div className="text-[9px] text-blue-600 font-semibold mt-0.5">سڀ ننڍا اکر</div>
                  </button>
                </div>
              </div>

              {/* Select Scope */}
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                  2. Apply To Students (ڪن شاگردن تي لاڳو ڪرڻو آهي):
                </label>
                <div className="flex flex-wrap gap-3 text-xs font-medium">
                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer hover:bg-white">
                    <input
                      type="radio"
                      name="caseApplyScope"
                      checked={caseApplyScope === 'all'}
                      onChange={() => setCaseApplyScope('all')}
                      className="text-blue-600 focus:ring-blue-500"
                    />
                    <span>All Active Students ({students.length})</span>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer hover:bg-white">
                    <input
                      type="radio"
                      name="caseApplyScope"
                      checked={caseApplyScope === 'filtered'}
                      onChange={() => setCaseApplyScope('filtered')}
                      className="text-blue-600 focus:ring-blue-500"
                    />
                    <span>Current Filtered List ({filteredStudents.length})</span>
                  </label>

                  {selectedStudentIds.size > 0 && (
                    <label className="flex items-center gap-2 p-2.5 rounded-lg border border-blue-200 bg-blue-50 cursor-pointer text-blue-900 font-bold">
                      <input
                        type="radio"
                        name="caseApplyScope"
                        checked={caseApplyScope === 'selected'}
                        onChange={() => setCaseApplyScope('selected')}
                        className="text-blue-600 focus:ring-blue-500"
                      />
                      <span>Selected Checked Students ({selectedStudentIds.size})</span>
                    </label>
                  )}
                </div>
              </div>

              {/* Select Fields */}
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                  3. Select Fields to Convert (خاص خانا چونڊيو):
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {[
                    { key: 'name', label: 'Student Name (شاگرد جو نالو)' },
                    { key: 'fatherName', label: "Father's Name (پيءُ جو نالو)" },
                    { key: 'casteSurname', label: 'Caste / Surname (ذات/قوم)' },
                    { key: 'motherName', label: "Mother's Name (ماءُ جو نالو)" },
                    { key: 'address', label: 'Address (پتو)' },
                    { key: 'previousSchool', label: 'Previous School' },
                  ].map((f) => (
                    <label key={f.key} className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={caseConvertFields[f.key as keyof typeof caseConvertFields]}
                        onChange={(e) => setCaseConvertFields(prev => ({ ...prev, [f.key]: e.target.checked }))}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span className="font-medium text-slate-800">{f.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Live Preview */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Live Sample Preview (مثال طور نمونو):</span>
                  <span className="text-[10px] font-mono font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                    Target: {selectedCaseType.toUpperCase()}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  {students.slice(0, 3).map((std) => (
                    <div key={std.id} className="p-2 bg-white rounded border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-mono text-slate-400 mr-2">GR-{std.grNo}</span>
                        <span className="text-slate-500 line-through mr-2">{std.name} S/o {std.fatherName} {std.casteSurname}</span>
                      </div>
                      <div className="font-bold text-blue-900 font-mono">
                        ➔ {transformTextCase(std.name, selectedCaseType)} S/o {transformTextCase(std.fatherName, selectedCaseType)} {transformTextCase(std.casteSurname, selectedCaseType)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsTextCaseModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyTextCaseTransformation}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer hover:scale-105"
              >
                <CheckCircle2 size={16} />
                <span>Apply & Save Changes (تبديلي محفوظ ڪريو)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* B-Form Child Selection Modal */}
      {bFormModalScanData && (
        <BFormChildSelectionModal
          isOpen={true}
          onClose={() => setBFormModalScanData(null)}
          scanData={bFormModalScanData}
          students={students}
          currentStudentId={editingStudent?.id}
          onSelectChild={handleBFormChildSelected}
        />
      )}

      {/* Individual Student Permanent Test History & Graph Modal */}
      {testHistoryStudent && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-slate-50 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden border border-slate-200 flex flex-col">
            <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700">
                  <TrendingUp size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {testHistoryStudent.name} — Test Marks & Trend Graph
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    GR-{testHistoryStudent.grNo} • S/O {testHistoryStudent.fatherName} • {testHistoryStudent.currentClass}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTestHistoryStudent(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                title="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 sm:p-5 overflow-y-auto">
              <StudentTestProgressPanel
                student={testHistoryStudent}
                studentTestRecords={studentTestRecords}
                marksRecords={marksRecords}
                subjects={subjects}
                settings={settings}
                onAddTestRecord={onAddStudentTestRecord}
                onDeleteTestRecord={onDeleteStudentTestRecord}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
