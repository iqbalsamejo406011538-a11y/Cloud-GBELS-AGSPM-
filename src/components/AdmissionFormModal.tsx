import { QRCodeSVG } from 'qrcode.react';
import React, { useState, useEffect, useRef } from 'react';
import {
  ClipboardList,
  Printer,
  X,
  Edit3,
  Eye,
  Save,
  RotateCcw,
  Plus,
  Search,
  User,
  Calendar,
  Camera,
  Upload,
  CheckCircle2,
  FileText,
  Building,
  School,
  Sparkles,
  QrCode,
  ShieldAlert,
  AlertTriangle
} from 'lucide-react';
import { Student, StudentClass, Section, Gender, StudentStatus, InstitutionalSettings } from '../types';
import { ALL_CLASSES, formatDateToWords, getAcademicSession, triggerPrint } from '../lib/utils';
import { findDuplicateStudent } from '../lib/studentValidation';
import { SchoolHeader } from './SchoolHeader';
import { BFormChildSelectionModal, BFormScanData } from './BFormChildSelectionModal';
import { runOfflineDocScan, DetectedChildInfo } from '../utils/offlineDocScanner';
import { downscaleImage } from '../utils/photoProcessor';

interface AdmissionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  settings: InstitutionalSettings;
  initialStudent?: Student | null;
  isBatchMode?: boolean;
  filterSession?: string;
  onSaveStudent?: (student: Student) => void;
}

export const AdmissionFormModal: React.FC<AdmissionFormModalProps> = ({
  isOpen,
  onClose,
  students,
  settings,
  initialStudent,
  isBatchMode = false,
  filterSession = 'all',
  onSaveStudent
}) => {
  if (!isOpen) return null;

  // Selected student ID or 'blank'
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudent ? initialStudent.id : students[0]?.id || 'blank'
  );

  // Filter within modal
  const [modalSessionFilter, setModalSessionFilter] = useState<string>(filterSession || 'all');
  const [modalSearchTerm, setModalSearchTerm] = useState<string>('');

  // Mode: 'preview' (clean government document) or 'edit' (live interactive input fields)
  const [isEditorMode, setIsEditorMode] = useState<boolean>(false);

  // Active form data
  const [formData, setFormData] = useState<Partial<Student>>({
    grNo: '101',
    rollNo: 1,
    name: 'Muhammad Ali',
    fatherName: 'Ghulam Rasool',
    casteSurname: 'Samejo',
    gender: 'Male',
    currentClass: 'Class 1',
    admissionClass: 'Class 1',
    section: 'A',
    dob: '2018-04-14',
    dobWords: 'Fourteenth April Two Thousand Eighteen',
    bFormNo: '41303-1234567-1',
    fatherCnic: '41303-7654321-1',
    guardianPhone: '0300-1234567',
    address: 'Village Ali Goharabad, Taluka Larkana',
    admissionDate: '2024-04-15',
    previousSchool: 'Nil / Direct Fresh Admission',
    bloodGroup: 'B+',
    conduct: 'Good',
    status: 'Active',
    photoUrl: ''
  });

  // Custom Academic Session (auto-calculated from admissionDate, but manually editable)
  const [academicSession, setAcademicSession] = useState<string>('2024-2025');
  const [undertakingText, setUndertakingText] = useState<string>(
    'منهنجي علم مطابق مٿين سموري معلومات صحيح ۽ درست آهي. مان حلف کڻي اقرار ڪيان ٿو/ٿي ته منهنجو ٻار اسڪول جي سڀني قانونن، پاليسين، ۽ باقاعده حاضريءَ جي سخت پابندي ڪندو.'
  );

  const [bFormModalScanData, setBFormModalScanData] = useState<BFormScanData | null>(null);
  const [isScanningBForm, setIsScanningBForm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bFormDocInputRef = useRef<HTMLInputElement>(null);

  // B-Form scan handler for admission form
  const handleBFormFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setIsScanningBForm(true);
      try {
        const downscaled = await downscaleImage(file, 1400, 1050);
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
        } catch (err) {
          console.warn('AI OCR fallback to offline in AdmissionFormModal:', err);
        }

        setBFormModalScanData(finalData);
      } catch (err) {
        console.error('Failed to scan B-Form:', err);
      } finally {
        setIsScanningBForm(false);
        e.target.value = '';
      }
    }
  };

  const handleAdmissionChildSelected = (selected: {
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
    const updatedName = selected.selectedFields.name && selected.child.childName && !selected.child.childName.startsWith('Child ')
      ? selected.child.childName
      : formData.name;
    const updatedFatherName = selected.selectedFields.fatherName && selected.fatherName ? selected.fatherName : formData.fatherName;
    const updatedFatherCnic = selected.selectedFields.fatherCnic && selected.fatherCnic ? selected.fatherCnic : formData.fatherCnic;
    const updatedDob = selected.selectedFields.dob && selected.child.dob ? selected.child.dob : formData.dob;
    const updatedGender = selected.selectedFields.gender && selected.child.gender ? (selected.child.gender as Gender) : formData.gender;

    setFormData(prev => ({
      ...prev,
      bFormNo: selected.selectedFields.bFormNo ? selected.child.idNumber : prev.bFormNo,
      name: updatedName || prev.name,
      fatherName: updatedFatherName || prev.fatherName,
      fatherCnic: updatedFatherCnic || prev.fatherCnic,
      dob: updatedDob || prev.dob,
      dobWords: updatedDob ? formatDateToWords(updatedDob) : prev.dobWords,
      gender: updatedGender || prev.gender,
      bFormUrl: selected.selectedFields.documentImage ? selected.imageUrl : prev.bFormUrl
    }));

    setBFormModalScanData(null);
  };

  // Compute unique admission years/sessions from students
  const availableSessions: string[] = Array.from(
    new Set(
      students.map(s => {
        const year = s.admissionDate?.split('-')[0];
        return year ? `${year}-${parseInt(year, 10) + 1}` : '2024-2025';
      })
    )
  ).sort().reverse() as string[];

  // Add current default sessions if missing
  const allSessionOptions: string[] = Array.from(
    new Set([
      '2026-2027',
      '2025-2026',
      '2024-2025',
      '2023-2024',
      '2022-2023',
      ...availableSessions
    ])
  ) as string[];

  // Populate data whenever selectedStudentId changes or initialStudent changes
  useEffect(() => {
    if (selectedStudentId === 'blank') {
      const today = new Date().toISOString().split('T')[0];
      const nextGr = (students.length + 1).toString().padStart(3, '0');
      setFormData({
        id: `temp-${Date.now()}`,
        grNo: nextGr,
        rollNo: 1,
        name: '',
        fatherName: '',
        casteSurname: '',
        gender: 'Male',
        currentClass: 'Class 1',
        admissionClass: 'Class 1',
        section: 'A',
        dob: '2018-01-01',
        dobWords: 'First January Two Thousand Eighteen',
        bFormNo: '',
        fatherCnic: '',
        guardianPhone: '',
        address: settings.address || 'Ali Goharabad (AGSPM), Larkana',
        admissionDate: today,
        previousSchool: 'Nil / Direct Fresh Admission',
        bloodGroup: 'B+',
        conduct: 'Good',
        status: 'Active',
        photoUrl: ''
      });
      setAcademicSession(getAcademicSession(today));
    } else {
      const found = students.find(s => s.id === selectedStudentId);
      if (found) {
        setFormData({
          ...found,
          dobWords: found.dobWords || (found.dob ? formatDateToWords(found.dob) : '')
        });
        setAcademicSession(getAcademicSession(found.admissionDate));
      }
    }
  }, [selectedStudentId, initialStudent, students, settings]);

  // Handle Admission Date change -> automatically update academic session
  const handleAdmissionDateChange = (newDate: string) => {
    const computedSession = getAcademicSession(newDate);
    setFormData(prev => ({ ...prev, admissionDate: newDate }));
    setAcademicSession(computedSession);
  };

  // Handle DOB change -> automatically update DOB in words
  const handleDobChange = (newDob: string) => {
    const words = formatDateToWords(newDob);
    setFormData(prev => ({
      ...prev,
      dob: newDob,
      dobWords: words
    }));
  };

  // Photo upload (downscale to compact passport JPEG so cloud sync succeeds cleanly)
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const downscaled = await downscaleImage(file, 360, 480);
      setFormData(prev => ({ ...prev, photoUrl: downscaled.dataUrl }));
    } catch {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        if (base64) setFormData(prev => ({ ...prev, photoUrl: base64 }));
      };
      reader.readAsDataURL(file);
    } finally {
      e.target.value = '';
    }
  };

  // Save changes to database
  const handleSaveToDatabase = () => {
    if (!formData.name || !formData.fatherName) {
      alert('Please provide at least the Pupil Name and Father Name.');
      return;
    }

    // Determine if this is a fresh new admission or updating an existing ID
    const isNewAdmission = !formData.id || formData.id.startsWith('temp-') || selectedStudentId === 'blank';
    const excludeId = isNewAdmission ? undefined : (formData.id || selectedStudentId);
    
    // Check if student is duplicate
    const dupCheck = findDuplicateStudent(formData, students, excludeId);
    if (dupCheck.isDuplicate) {
      alert(`⚠️ DUPLICATE ADMISSION PREVENTED (شاگرد اڳ ۾ ئي موجود آهي):\n\n${dupCheck.description}\n\n${dupCheck.sindhiDescription}\n\nThis student record already exists in the system. Duplicate entry has been skipped and cannot be admitted again.`);
      return;
    }

    if (onSaveStudent) {
      const existingStudent = !isNewAdmission
        ? students.find(s => s.id === (formData.id || selectedStudentId))
        : undefined;
      const studentToSave: Student = {
        ...(existingStudent || {}),
        id:
          formData.id && !formData.id.startsWith('temp-')
            ? formData.id
            : `std-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        grNo: formData.grNo || '001',
        rollNo: Number(formData.rollNo) || 1,
        name: formData.name,
        fatherName: formData.fatherName,
        casteSurname: formData.casteSurname || '',
        gender: (formData.gender as Gender) || 'Male',
        currentClass: (formData.currentClass as StudentClass) || 'Class 1',
        admissionClass: (formData.admissionClass as StudentClass) || formData.currentClass || 'Class 1',
        section: (formData.section as Section) || 'A',
        dob: formData.dob || '2018-01-01',
        dobWords: formData.dobWords,
        bFormNo: formData.bFormNo || '',
        fatherCnic: formData.fatherCnic || '',
        guardianPhone: formData.guardianPhone || '',
        address: formData.address || '',
        admissionDate: formData.admissionDate || new Date().toISOString().split('T')[0],
        previousSchool: formData.previousSchool || 'Nil',
        bloodGroup: formData.bloodGroup || 'B+',
        conduct: (formData.conduct as any) || 'Good',
        status: (formData.status as StudentStatus) || 'Active',
        photoUrl: formData.photoUrl ?? existingStudent?.photoUrl ?? ''
      };

      onSaveStudent(studentToSave);
      alert(`Student record for "${formData.name}" (GR-${formData.grNo}) saved successfully!`);
    }
  };

  // Filter students for the dropdown
  const filteredStudentsList = students.filter(s => {
    const sessionMatch =
      modalSessionFilter === 'all' ||
      s.admissionDate?.startsWith(modalSessionFilter.split('-')[0]) ||
      getAcademicSession(s.admissionDate) === modalSessionFilter;

    const searchMatch =
      !modalSearchTerm ||
      s.name.toLowerCase().includes(modalSearchTerm.toLowerCase()) ||
      s.fatherName.toLowerCase().includes(modalSearchTerm.toLowerCase()) ||
      s.grNo.toLowerCase().includes(modalSearchTerm.toLowerCase()) ||
      s.admissionDate?.includes(modalSearchTerm);

    return sessionMatch && searchMatch;
  }).sort((a, b) => {
    const grA = parseInt(a.grNo, 10) || 0;
    const grB = parseInt(b.grNo, 10) || 0;
    return grB - grA; // Latest first
  });

  // Render a Single Printable Admission Form Document
  const renderDocument = (data: Partial<Student>, sessionVal: string, isSingle: boolean = true) => {
    const qrData = `GBELS-AGSPM-ADM-GR${data.grNo || '000'}-${data.name || 'PUPIL'}-${data.admissionDate || ''}-SEMIS${settings.semisCode}`;
    const calculatedDobWords = data.dobWords || (data.dob ? formatDateToWords(data.dob) : 'Fourteenth August Two Thousand Fifteen');

    return (
      <div
        key={data.id || Math.random()}
        className="bg-white p-6 sm:p-8 border border-slate-300 shadow-md text-slate-950 rounded-xl max-w-2xl mx-auto print:max-w-none print:w-full print:p-4 print:shadow-none print:border-0 print:m-0 page-break-after-always relative font-sans"
      >
        {/* Official Header matching Sindh Education Standard */}
        <SchoolHeader
          settings={settings}
          title="STUDENT ADMISSION FORM"
          sindhiTitle="اسڪول داخلہ فارم"
          refNo={`FORM REF: ADM/${settings.semisCode}/${data.grNo || 'NEW'}`}
          session={sessionVal}
          logoSize={60}
          className="mb-3"
        />

        {/* Top Particulars Box & Photo/QR Column */}
        <div className="flex items-start justify-between gap-3 mb-3">
          {/* Left / Middle Admission Details */}
          <div className="flex-1 space-y-2">
            <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-300">
              <div>
                <span className="text-[9px] uppercase font-black text-slate-600 block">
                  G.R. Number (رجسٽر نمبر)
                </span>
                <strong className="text-sm font-black text-blue-900 font-mono">
                  GR-{data.grNo || '______'}
                </strong>
              </div>

              <div>
                <span className="text-[9px] uppercase font-black text-slate-600 block">
                  Admission Date (داخلہ تاريخ)
                </span>
                <strong className="text-xs font-black text-slate-900 font-mono">
                  {data.admissionDate || 'DD/MM/YYYY'}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-300">
              <div>
                <span className="text-[9px] uppercase font-black text-slate-600 block">
                  Admission Class (داخلہ ڪلاس)
                </span>
                <strong className="text-xs font-bold text-slate-900">
                  {data.admissionClass || data.currentClass || 'Class 1'}
                </strong>
              </div>

              <div>
                <span className="text-[9px] uppercase font-black text-slate-600 block">
                  Academic Session (تعليمي سال)
                </span>
                <strong className="text-xs font-black text-emerald-800 font-mono">
                  {sessionVal}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2 rounded-lg border border-slate-300 text-xs">
              <div>
                <span className="text-[9px] uppercase font-black text-slate-600 block">
                  Roll No & Section
                </span>
                <strong className="text-[11px] font-bold text-slate-900 font-mono">
                  #{data.rollNo || '1'} (Section {data.section || 'A'})
                </strong>
              </div>

              <div>
                <span className="text-[9px] uppercase font-black text-slate-600 block">
                  Enrollment Status
                </span>
                <strong className="text-[11px] font-bold text-slate-900">
                  {data.status || 'Active'}
                </strong>
              </div>
            </div>
          </div>

          {/* Right Column: Passport Photo Box WITH QR Code Directly Beneath It */}
          <div className="flex flex-col items-center gap-1.5 shrink-0">
            {/* 1. Passport Photo Box */}
            <div className="w-24 h-28 border-2 border-dashed border-slate-400 rounded-lg bg-slate-50 flex flex-col items-center justify-center p-1 overflow-hidden shadow-2xs relative group">
              {data.photoUrl ? (
                <img
                  src={data.photoUrl}
                  alt={data.name || 'Pupil'}
                  className="w-full h-full object-cover rounded"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="text-center text-slate-400 p-1">
                  <Camera size={18} className="mx-auto mb-0.5 text-slate-400" />
                  <p className="text-[8px] font-bold text-slate-600 leading-tight">Passport Photo</p>
                  <p className="text-[7px] text-slate-400 leading-tight">(پاسپورٽ تصوير)</p>
                </div>
              )}
            </div>

            {/* 2. Official Verification QR Code DIRECTLY BENEATH Profile Picture */}
            <div className="w-24 bg-white border border-slate-300 rounded-md p-1 flex flex-col items-center text-center shadow-2xs">
              <QRCodeSVG
                value={qrData}
                className="w-14 h-14"
              />
              <span className="text-[6px] font-black uppercase text-slate-800 tracking-tighter leading-tight mt-0.5">
                VERIFIED ADMISSION
              </span>
              <span className="text-[6px] font-mono text-slate-500 leading-tight">
                SEMIS: {settings.semisCode}
              </span>
            </div>
          </div>
        </div>

        {/* Student Particulars Table */}
        <div className="border-2 border-slate-900 rounded-lg overflow-hidden mb-3 text-xs">
          <div className="bg-slate-900 text-white font-bold px-3 py-1 text-[10px] uppercase tracking-wider flex justify-between">
            <span>Student Particulars & Guardian Bio-Data</span>
            <span>شاگرد ۽ والدين جون تفصيلون</span>
          </div>

          <table className="w-full border-collapse">
            <tbody className="divide-y divide-slate-300 text-[11px]">
              <tr className="divide-x divide-slate-300">
                <td className="p-1.5 bg-slate-50 font-bold w-1/3 text-slate-800">
                  Pupil Full Name <br />
                  <span className="text-[9px] text-slate-500 font-normal">شاگرد جو پورو نالو</span>
                </td>
                <td className="p-1.5 font-black text-slate-950 text-xs uppercase" colSpan={3}>
                  {data.name || '__________________________________'}
                </td>
              </tr>

              <tr className="divide-x divide-slate-300">
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Father's Name <br />
                  <span className="text-[9px] text-slate-500 font-normal">پيءُ جو نالو</span>
                </td>
                <td className="p-1.5 font-bold text-slate-900" colSpan={3}>
                  {data.fatherName || '__________________________________'}
                </td>
              </tr>

              <tr className="divide-x divide-slate-300">
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Caste / Surname <br />
                  <span className="text-[9px] text-slate-500 font-normal">ذات / قوم</span>
                </td>
                <td className="p-1.5 font-bold text-slate-900">
                  {data.casteSurname || '____________'}
                </td>
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Gender / جنس
                </td>
                <td className="p-1.5 font-bold text-slate-900">
                  {data.gender === 'Male' ? 'Male (ڇوڪرو)' : 'Female (ڇوڪري)'}
                </td>
              </tr>

              <tr className="divide-x divide-slate-300">
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Date of Birth <br />
                  <span className="text-[9px] text-slate-500 font-normal">تاريخ پيدائش</span>
                </td>
                <td className="p-1.5 font-mono font-bold text-slate-900">
                  {data.dob || 'YYYY-MM-DD'}
                </td>
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Blood Group / بلڊ گروپ
                </td>
                <td className="p-1.5 font-mono font-bold text-slate-900">
                  {data.bloodGroup || 'B+'}
                </td>
              </tr>

              <tr className="divide-x divide-slate-300">
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  DOB in Words <br />
                  <span className="text-[9px] text-slate-500 font-normal">لفظن ۾ تاريخ پيدائش</span>
                </td>
                <td className="p-1.5 font-semibold text-slate-900" colSpan={3}>
                  {calculatedDobWords}
                </td>
              </tr>

              <tr className="divide-x divide-slate-300">
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Student B-Form No. <br />
                  <span className="text-[9px] text-slate-500 font-normal">شاگرد ب-فارم نمبر</span>
                </td>
                <td className="p-1.5 font-mono font-bold text-slate-900">
                  {data.bFormNo || 'N/A'}
                </td>
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Father CNIC No. <br />
                  <span className="text-[9px] text-slate-500 font-normal">پيءُ جو شناختي ڪارڊ</span>
                </td>
                <td className="p-1.5 font-mono font-bold text-slate-900">
                  {data.fatherCnic || 'N/A'}
                </td>
              </tr>

              <tr className="divide-x divide-slate-300">
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Emergency Mobile No. <br />
                  <span className="text-[9px] text-slate-500 font-normal">رابطي لاءِ فون نمبر</span>
                </td>
                <td className="p-1.5 font-mono font-bold text-slate-900" colSpan={3}>
                  {data.guardianPhone || '0300-XXXXXXX'}
                </td>
              </tr>

              <tr className="divide-x divide-slate-300">
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Residential Address <br />
                  <span className="text-[9px] text-slate-500 font-normal">پورو رهائشي پتو</span>
                </td>
                <td className="p-1.5 font-medium text-slate-900" colSpan={3}>
                  {data.address || settings.address || 'Ali Goharabad (AGSPM), Larkana'}
                </td>
              </tr>

              <tr className="divide-x divide-slate-300">
                <td className="p-1.5 bg-slate-50 font-bold text-slate-800">
                  Previous School Attended <br />
                  <span className="text-[9px] text-slate-500 font-normal">پوئين اسڪول جو نالو</span>
                </td>
                <td className="p-1.5 font-medium text-slate-900" colSpan={3}>
                  {data.previousSchool || 'Nil / Direct Fresh Admission'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Parent / Guardian Undertaking Declaration */}
        <div className="bg-slate-50 border border-slate-300 p-2.5 rounded-lg mb-3 text-xs space-y-1">
          <h4 className="font-bold text-slate-900 border-b border-slate-200 pb-1 flex justify-between text-[10px]">
            <span>PARENT / GUARDIAN UNDERTAKING DECLARATION</span>
            <span dir="rtl">والدين جو اقرارنامو</span>
          </h4>
          <p className="text-[10px] text-slate-800 leading-relaxed" dir="rtl">
            {undertakingText}
          </p>
        </div>

        {/* FOOTER SIGNATURES WITH GENEROUS PHYSICAL STAMP & SIGNATURE SPACING */}
        <div className="border-t-2 border-slate-900 pt-2 text-[10px] text-slate-900">
          <div className="grid grid-cols-3 gap-3">
            {/* 1. Parent / Guardian Signature & Thumb Impression */}
            <div className="flex flex-col justify-between text-center border-r border-slate-200 pr-2">
              <p className="font-bold text-slate-900 leading-tight">
                Parent / Guardian Signature
                <span className="block text-[8px] text-slate-600 font-normal">
                  (والدين / سرپرست جي صحيح ۽ آڱوٺو)
                </span>
              </p>

              {/* Generous physical stamping & handwritten thumb space */}
              <div className="h-24 flex items-center justify-center my-1 border border-dashed border-slate-300 rounded bg-slate-50/50">
                <span className="text-[8px] text-slate-400 italic">
                </span>
              </div>

              <div className="border-t border-slate-800 pt-1 font-mono text-[9px]">
                CNIC: {data.fatherCnic || '_________________'}
              </div>
            </div>

            {/* 2. Class Incharge Teacher Signature */}
            <div className="flex flex-col justify-between text-center border-r border-slate-200 pr-2">
              <p className="font-bold text-slate-900 leading-tight">
                Class Incharge Signature
                <span className="block text-[8px] text-slate-600 font-normal">
                  (انچارج ڪلاس جي صحيح)
                </span>
              </p>

              {/* Generous physical signature space */}
              <div className="h-24 flex items-center justify-center my-1 border border-dashed border-slate-300 rounded bg-slate-50/50">
                <span className="text-[8px] text-slate-400 italic">
                </span>
              </div>

              <div className="border-t border-slate-800 pt-1 font-mono text-[9px] text-slate-700">
                Verified with Register
              </div>
            </div>

            {/* 3. Head Master Signature & Official Round Seal Stamp Box */}
            <div className="flex flex-col justify-between text-center pl-1">
              <p className="font-bold text-slate-900 leading-tight">
                Head Master / Principal
                <span className="block text-[8px] text-slate-600 font-normal">
                  (هيڊ ماستر جي صحيح ۽ مهر)
                </span>
              </p>

              {/* Dedicated physical round rubber stamp & ink seal box */}
              <div className="h-24 flex items-center justify-center my-1 border-2 border-dashed border-slate-400 rounded-md bg-slate-50/50 text-center px-1">
                <span className="text-[8px] font-bold text-slate-500 uppercase tracking-tighter">
                </span>
              </div>

              <div className="border-t border-slate-800 pt-1">
                <p className="text-[8px] text-slate-600 truncate">{settings.schoolName}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 z-50 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[94vh] flex flex-col shadow-2xl animate-in fade-in zoom-in-95 text-slate-900 overflow-hidden">
        {/* Modal Top Control Bar (Hidden on print) */}
        <div className="no-print p-4 border-b border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs">
              <ClipboardList size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm md:text-base text-slate-900">
                  Official Student Admission Form (داخلہ فارم)
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                  Sindh SELD Standard
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Manual data entry, session-wise filtering, auto QR placement & physical stamp margins.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle Editor vs Clean Document Preview */}
            <button
              onClick={() => setIsEditorMode(!isEditorMode)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer ${
                isEditorMode
                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
              }`}
            >
              {isEditorMode ? <Eye size={15} /> : <Edit3 size={15} />}
              <span>{isEditorMode ? 'Preview Document' : 'Manual Form Editor'}</span>
            </button>

            {/* Save button in editor mode */}
            {isEditorMode && (
              <button
                onClick={handleSaveToDatabase}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                title="Save edited values into student database"
              >
                <Save size={15} />
                <span>Save to Student Records</span>
              </button>
            )}

            {/* Print Button */}
            <button
              onClick={() => triggerPrint()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Printer size={15} />
              <span>Print Admission Form</span>
            </button>

            {/* Close */}
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              title="Close modal"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Filter & Selector Ribbon (Hidden on Print) */}
        <div className="no-print bg-slate-100/80 border-b border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs shrink-0">
          {/* 1. Academic Session Filter (2024, 2025, etc.) */}
          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Calendar size={13} className="text-blue-600" />
              <span>Admission Session / Year:</span>
            </label>
            <select
              value={modalSessionFilter}
              onChange={(e) => {
                const val = e.target.value;
                setModalSessionFilter(val);
                if (val !== 'all') {
                  setAcademicSession(val);
                }
              }}
              className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="all">All Academic Sessions</option>
              {allSessionOptions.map(ses => (
                <option key={ses} value={ses}>
                  Session {ses} ({(ses as string).split('-')[0]} Admissions)
                </option>
              ))}
            </select>
          </div>

          {/* 2. Select Student Dropdown */}
          <div className="md:col-span-2">
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <User size={13} className="text-blue-600" />
              <span>Select Pupil ({filteredStudentsList.length} filtered):</span>
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="blank">+ Create Blank / Walk-In Admission Form (New Pupil)</option>
              {filteredStudentsList.map(st => (
                <option key={st.id} value={st.id}>
                  GR-{st.grNo} • {st.name} s/o {st.fatherName} ({st.currentClass} • Adm: {st.admissionDate || 'N/A'})
                </option>
              ))}
            </select>
          </div>

          {/* 3. Search box */}
          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Search size={13} className="text-blue-600" />
              <span>Filter Pupil Search:</span>
            </label>
            <input
              type="text"
              placeholder="Search Name, GR, Father..."
              value={modalSearchTerm}
              onChange={(e) => setModalSearchTerm(e.target.value)}
              className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none text-xs"
            />
          </div>
        </div>

        {/* Modal Main Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 bg-slate-100/60">
          {isEditorMode ? (
            /* MANUAL INPUT & LIVE FORM EDITOR */
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm max-w-3xl mx-auto space-y-5 text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Edit3 size={18} className="text-amber-600" />
                  <h4 className="font-bold text-sm text-slate-900">
                    Manual Admission Form Data Entry & Customization
                  </h4>
                </div>
                <span className="text-[11px] text-slate-500 font-medium">
                  Fields update the printable document in real-time
                </span>
              </div>

              {/* Real-time duplicate admission warning */}
              {(() => {
                const isNew = !formData.id || formData.id.startsWith('temp-') || selectedStudentId === 'blank';
                const excludeId = isNew ? undefined : (formData.id || selectedStudentId);
                const liveDup = findDuplicateStudent(formData, students, excludeId);
                if (liveDup.isDuplicate) {
                  return (
                    <div className="bg-rose-50 border-2 border-rose-400 text-rose-950 rounded-xl p-3 flex items-start gap-2.5 shadow-xs animate-in fade-in">
                      <ShieldAlert size={18} className="text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-xs text-rose-950">Duplicate Student Detected (شاگرد اڳ ۾ ئي داخل ٿيل آهي)</h4>
                          <span className="bg-rose-600 text-white text-[9px] px-1.5 py-0.2 rounded font-mono font-bold uppercase">Blocked on Save</span>
                        </div>
                        <p className="text-[11px] text-rose-800 font-medium leading-relaxed">
                          {liveDup.description}
                        </p>
                        <p className="text-[10.5px] text-rose-700 font-semibold font-sindhi">
                          {liveDup.sindhiDescription}
                        </p>
                        <p className="text-[10px] text-rose-600 font-bold italic pt-0.5">
                          ⚠️ Duplicate student admission cannot be saved. Please choose a different G.R. number or student name.
                        </p>
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Row 1: GR, Admission Date, Academic Session, Admission Class */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">G.R. Number *</label>
                  <input
                    type="text"
                    value={formData.grNo || ''}
                    onChange={(e) => setFormData({ ...formData, grNo: e.target.value })}
                    placeholder="e.g. 101"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Date of Admission *</label>
                  <input
                    type="date"
                    value={formData.admissionDate || ''}
                    onChange={(e) => handleAdmissionDateChange(e.target.value)}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Academic Session *</label>
                  <select
                    value={academicSession}
                    onChange={(e) => setAcademicSession(e.target.value)}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold focus:ring-2 focus:ring-blue-500"
                  >
                    {allSessionOptions.map(ses => (
                      <option key={ses} value={ses}>Session {ses}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Admission Class *</label>
                  <select
                    value={formData.admissionClass || formData.currentClass || 'Class 1'}
                    onChange={(e) => setFormData({
                      ...formData,
                      admissionClass: e.target.value as StudentClass,
                      currentClass: e.target.value as StudentClass
                    })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold focus:ring-2 focus:ring-blue-500"
                  >
                    {ALL_CLASSES.map(cls => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 2: Student Name, Father Name, Mother Name, Caste */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Pupil Full Name (شاگرد جو نالو) *</label>
                  <input
                    type="text"
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Muhammad Ali"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Father's Name (پيءُ جو نالو) *</label>
                  <input
                    type="text"
                    value={formData.fatherName || ''}
                    onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                    placeholder="e.g. Ghulam Rasool"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Mother's Name (ماءُ جو نالو)</label>
                  <input
                    type="text"
                    value={formData.motherName || ''}
                    onChange={(e) => setFormData({ ...formData, motherName: e.target.value })}
                    placeholder="e.g. Fatima Bibi"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Caste / Surname (ذات/قوم) *</label>
                  <input
                    type="text"
                    value={formData.casteSurname || ''}
                    onChange={(e) => setFormData({ ...formData, casteSurname: e.target.value })}
                    placeholder="e.g. Samejo / Abro"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-semibold focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 3: Gender, Section, Roll No, Blood Group */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Gender (جنس)</label>
                  <select
                    value={formData.gender || 'Male'}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value as Gender })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Male">Male (ڇوڪرو)</option>
                    <option value="Female">Female (ڇوڪري)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Section</label>
                  <select
                    value={formData.section || 'A'}
                    onChange={(e) => setFormData({ ...formData, section: e.target.value as Section })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="A">Section A</option>
                    <option value="B">Section B</option>
                    <option value="C">Section C</option>
                    <option value="General">General</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Roll Number</label>
                  <input
                    type="number"
                    value={formData.rollNo || 1}
                    onChange={(e) => setFormData({ ...formData, rollNo: parseInt(e.target.value, 10) || 1 })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Blood Group</label>
                  <select
                    value={formData.bloodGroup || 'B+'}
                    onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold focus:ring-2 focus:ring-blue-500"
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

              {/* Row 4: DOB, DOB in words */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Date of Birth (تاريخ پيدائش) *</label>
                  <input
                    type="date"
                    value={formData.dob || ''}
                    onChange={(e) => handleDobChange(e.target.value)}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold mb-1">DOB in Words (لفظن ۾ تاريخ پيدائش)</label>
                  <input
                    type="text"
                    value={formData.dobWords || ''}
                    onChange={(e) => setFormData({ ...formData, dobWords: e.target.value })}
                    placeholder="e.g. Fourteenth April Two Thousand Eighteen"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-semibold focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 5: B-Form, Father CNIC, Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-700 font-bold text-xs">Student B-Form No.</label>
                    <input
                      type="file"
                      ref={bFormDocInputRef}
                      onChange={handleBFormFileUpload}
                      accept="image/*"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => bFormDocInputRef.current?.click()}
                      disabled={isScanningBForm}
                      className="text-[10.5px] text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles size={11} className="text-emerald-600" />
                      <span>{isScanningBForm ? 'Scanning...' : 'Scan B-Form'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={formData.bFormNo || ''}
                    onChange={(e) => setFormData({ ...formData, bFormNo: e.target.value })}
                    placeholder="41303-XXXXXXX-X"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Father CNIC No.</label>
                  <input
                    type="text"
                    value={formData.fatherCnic || ''}
                    onChange={(e) => setFormData({ ...formData, fatherCnic: e.target.value })}
                    placeholder="41303-XXXXXXX-X"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Emergency Phone No.</label>
                  <input
                    type="text"
                    value={formData.guardianPhone || ''}
                    onChange={(e) => setFormData({ ...formData, guardianPhone: e.target.value })}
                    placeholder="0300-XXXXXXX"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 6: Address, Previous School */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Residential Address (پتو)</label>
                  <input
                    type="text"
                    value={formData.address || ''}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Village / Muhalla, Larkana"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Previous School Attended</label>
                  <input
                    type="text"
                    value={formData.previousSchool || ''}
                    onChange={(e) => setFormData({ ...formData, previousSchool: e.target.value })}
                    placeholder="Nil / Direct Fresh Admission"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Photo Input & Preview */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-16 h-20 border-2 border-dashed border-slate-300 rounded-lg overflow-hidden bg-white flex items-center justify-center">
                    {formData.photoUrl ? (
                      <img src={formData.photoUrl} alt="Photo" className="w-full h-full object-cover" />
                    ) : (
                      <Camera size={20} className="text-slate-400" />
                    )}
                  </div>
                  <div>
                    <h5 className="font-bold text-slate-900">Student Passport Photo</h5>
                    <p className="text-[11px] text-slate-500">
                      Upload student photo to automatically display on admission form & ID card.
                    </p>
                    {formData.photoUrl && (
                      <button
                        onClick={() => setFormData({ ...formData, photoUrl: '' })}
                        className="text-[11px] text-red-600 hover:underline font-bold mt-1"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handlePhotoUpload}
                    accept="image/*"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-800 font-bold text-xs shadow-xs"
                  >
                    <Upload size={14} />
                    <span>Upload Image</span>
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEditorMode(false)}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-xs"
                >
                  View Official Print Preview
                </button>
              </div>
            </div>
          ) : (
            /* OFFICIAL PRINT PREVIEW */
            <div className="space-y-6">
              {renderDocument(formData, academicSession, true)}
            </div>
          )}
        </div>
      </div>

      {/* B-Form Child Selection Modal */}
      {bFormModalScanData && (
        <BFormChildSelectionModal
          isOpen={true}
          onClose={() => setBFormModalScanData(null)}
          scanData={bFormModalScanData}
          students={students}
          onSelectChild={handleAdmissionChildSelected}
        />
      )}
    </div>
  );
};
