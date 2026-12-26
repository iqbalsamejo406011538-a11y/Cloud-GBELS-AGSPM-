import {
  AttendanceRecord,
  CertificateRecord,
  InstitutionalSettings,
  MarksRecord,
  OutwardDakRecord,
  SchoolRequirementEstimate,
  Student,
  StudentTestRecord,
  SubjectItem,
  Teacher,
  TeacherAttendance,
  TextbookItem
} from '../types';
import { ALL_CLASSES } from './utils';
import { getStoredHolidays } from './holidays';

export interface LiveSchoolContextInput {
  settings: InstitutionalSettings;
  students: Student[];
  teachers: Teacher[];
  attendance: AttendanceRecord[];
  teacherAttendance: TeacherAttendance[];
  marksRecords: MarksRecord[];
  studentTestRecords: StudentTestRecord[];
  subjects: SubjectItem[];
  certificates: CertificateRecord[];
  outwardRecords: OutwardDakRecord[];
  textbookItems: TextbookItem[];
  estimates: SchoolRequirementEstimate[];
}

export function buildLiveSchoolContext(data: LiveSchoolContextInput) {
  const todayStr = new Date().toISOString().split('T')[0];
  const students = data.students || [];
  const activeStudents = students.filter(s => s.status === 'Active');
  const teachers = data.teachers || [];
  const activeTeachers = teachers.filter(t => t.status === 'Active');

  // Class-wise breakdown (Boys, Girls, Total)
  const byClass = ALL_CLASSES.map(cls => {
    const classStudents = activeStudents.filter(s => s.currentClass === cls);
    const boys = classStudents.filter(s => s.gender === 'Male').length;
    const girls = classStudents.filter(s => s.gender === 'Female').length;
    return {
      className: cls,
      boys,
      girls,
      total: classStudents.length
    };
  }).filter(row => row.total > 0 || ['Kachi', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8'].includes(row.className));

  // Caste / Surname breakdown (top 25)
  const casteCounts = new Map<string, number>();
  activeStudents.forEach(s => {
    const c = (s.casteSurname || 'Unspecified').trim();
    casteCounts.set(c, (casteCounts.get(c) || 0) + 1);
  });
  const byCaste = Array.from(casteCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([caste, count]) => ({ caste, count }));

  // Today Attendance Summary
  const todayStudentAtt = (data.attendance || []).filter(a => a.date === todayStr);
  const todayStaffAtt = (data.teacherAttendance || []).filter(a => a.date === todayStr);

  // Recent Holidays
  const holidaysMap = getStoredHolidays();
  const upcomingHolidays = Object.entries(holidaysMap)
    .map(([dateKey, val]) => ({
      date: dateKey,
      title: typeof val === 'string' ? val : val?.title || ''
    }))
    .filter(h => h.date >= todayStr.slice(0, 7))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 20);

  return {
    generatedAtDate: todayStr,
    schoolProfile: {
      schoolName: data.settings.schoolName,
      sindhiUrduName: data.settings.sindhiUrduName,
      shortName: data.settings.shortName,
      semisCode: data.settings.semisCode,
      district: data.settings.district,
      taluka: data.settings.taluka,
      unionCouncil: data.settings.unionCouncil,
      villageDeh: data.settings.unionCouncil,
      address: data.settings.schoolAddress,
      headmasterName: data.settings.headmasterName,
      headmasterDesignation: data.settings.headmasterDesignation,
      contactPhone: data.settings.contactNumber || '03491434794',
      email: data.settings.emailAddress,
      currentAcademicYear: data.settings.currentAcademicYear,
      workingTime: `${data.settings.workingStartTime || '08:00'} to ${data.settings.workingEndTime || '14:00'}`,
      schoolLat: data.settings.latitude,
      schoolLng: data.settings.longitude
    },
    studentSummary: {
      totalAllRecords: students.length,
      totalActive: activeStudents.length,
      boysActive: activeStudents.filter(s => s.gender === 'Male').length,
      girlsActive: activeStudents.filter(s => s.gender === 'Female').length,
      struckOffCount: students.filter(s => s.status === 'Struck Off').length,
      passedOutCount: students.filter(s => s.status === 'Passed Out').length,
      byClass,
      byCaste
    },
    studentsRoster: activeStudents.slice(0, 350).map(s => ({
      grNo: s.grNo,
      rollNo: s.rollNo,
      name: s.name,
      fatherName: s.fatherName,
      casteSurname: s.casteSurname,
      gender: s.gender,
      currentClass: s.currentClass,
      section: s.section,
      dob: s.dob,
      bFormNo: s.bFormNo,
      fatherCnic: s.fatherCnic,
      guardianPhone: s.guardianPhone,
      address: s.address,
      admissionDate: s.admissionDate,
      status: s.status
    })),
    teacherSummary: {
      totalStaff: teachers.length,
      activeStaff: activeTeachers.length,
      teachingCount: activeTeachers.filter(t => (t.staffCategory || 'Teaching') === 'Teaching').length,
      nonTeachingCount: activeTeachers.filter(t => t.staffCategory === 'Non-Teaching').length
    },
    teachersRoster: teachers.map(t => ({
      personalNo: t.personalNo,
      name: t.name,
      fatherName: t.fatherName,
      designation: t.designation,
      staffCategory: t.staffCategory || 'Teaching',
      bpsGrade: t.bpsGrade,
      cnic: t.cnic,
      mobile: t.mobile,
      email: t.email,
      qualification: t.qualification,
      dob: t.dob,
      joiningDate: t.joiningDate,
      currentSchoolJoiningDate: t.currentSchoolJoiningDate,
      retirementDate: t.retirementDate,
      assignedClasses: t.assignedClasses,
      assignedSubjects: t.assignedSubjects,
      status: t.status
    })),
    attendanceToday: {
      date: todayStr,
      studentsMarked: todayStudentAtt.length,
      studentsPresent: todayStudentAtt.filter(a => a.status === 'Present').length,
      studentsAbsent: todayStudentAtt.filter(a => a.status === 'Absent').length,
      studentsLeave: todayStudentAtt.filter(a => a.status === 'Leave').length,
      staffMarked: todayStaffAtt.length,
      staffPresent: todayStaffAtt.filter(a => a.status === 'Present').length,
      staffAbsent: todayStaffAtt.filter(a => a.status === 'Absent').length
    },
    examsAndTests: {
      subjectsCount: (data.subjects || []).length,
      subjectsList: (data.subjects || []).map(s => `${s.name} (${s.code}, Total ${s.totalMarks}, Pass ${s.passingMarks})`),
      termMarksCount: (data.marksRecords || []).length,
      passedTermCount: (data.marksRecords || []).filter(m => m.isPassed).length,
      classTestsRecordedCount: (data.studentTestRecords || []).length,
      certificatesIssuedCount: (data.certificates || []).length
    },
    operationsAndInventory: {
      outwardLettersCount: (data.outwardRecords || []).length,
      textbookStock: (data.textbookItems || []).map(tb => ({
        bookName: tb.bookName,
        classLevel: tb.classLevel,
        totalStock: tb.totalStock,
        distributedCount: tb.distributedCount,
        balance: Math.max(0, tb.totalStock - tb.distributedCount)
      })),
      estimatesSummary: (data.estimates || []).map(est => ({
        estimateNo: est.estimateNo,
        title: est.title,
        category: est.category,
        grandTotal: est.grandTotal,
        status: est.status
      })),
      upcomingHolidays
    }
  };
}

export async function fileToBase64Attachment(file: File): Promise<{
  name: string;
  mimeType: string;
  size: number;
  base64Data: string;
  previewUrl?: string;
}> {
  if (file.type.startsWith('image/')) {
    const { prepareSafeAttachment } = await import('./upperOfficeOfflineEngine');
    const safe = await prepareSafeAttachment(file, { maxDim: 1600, quality: 0.85 });
    return {
      name: safe.name,
      mimeType: safe.mimeType,
      size: safe.size,
      base64Data: safe.base64Data,
      previewUrl: safe.previewUrl
    };
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      resolve({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        base64Data,
        previewUrl: undefined
      });
    };
    reader.readAsDataURL(file);
  });
}

export function downloadBase64File(base64Data: string, fileName: string, mimeType: string) {
  const byteChars = atob(base64Data);
  const byteNumbers = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  const blob = new Blob([byteArray], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
