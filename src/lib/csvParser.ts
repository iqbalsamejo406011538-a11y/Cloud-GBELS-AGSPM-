import { Student, Teacher, StudentClass, Gender, Section, StudentStatus, TeacherDesignation } from '../types';
import { normalizeGrNo, normalizeBForm, normalizeText } from './studentValidation';

/**
 * Parses a single CSV line respecting quotes and escaped quotes.
 */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++; // skip escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Normalizes date from common formats (D/M/YYYY, DD/MM/YYYY, YYYY-MM-DD, etc.) to standard YYYY-MM-DD
 */
export function normalizeDateToIso(dateStr?: string): string {
  if (!dateStr || !dateStr.trim()) {
    return new Date().toISOString().split('T')[0];
  }
  const clean = dateStr.trim();

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(clean)) {
    const [y, m, d] = clean.split('-');
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // D/M/YYYY or DD/MM/YYYY or DD.MM.YYYY or DD-MM-YYYY
  const slashMatch = clean.match(/^(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{2,4})$/);
  if (slashMatch) {
    let day = parseInt(slashMatch[1], 10);
    let month = parseInt(slashMatch[2], 10);
    let year = parseInt(slashMatch[3], 10);

    if (year < 100) {
      year += year > 50 ? 1900 : 2000;
    }

    // Sanity swap if month > 12 and day <= 12
    if (month > 12 && day <= 12) {
      const temp = day;
      day = month;
      month = temp;
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Try standard Date parsing
  try {
    const parsed = new Date(clean);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }
  } catch {
    // fallback
  }

  return clean;
}

/**
 * Normalizes class strings like 'Class-7', 'Class 7', '7', 'Grade 7', '7th' to valid StudentClass
 */
export function normalizeClassName(classStr?: string): StudentClass {
  if (!classStr || !classStr.trim()) return 'Class 1';
  const clean = classStr.trim().toLowerCase().replace(/[\-_]/g, ' ');

  if (clean.includes('ece') || clean.includes('early')) return 'ECE';
  if (clean.includes('k.g') || clean.includes('kg') || clean.includes('kindergarten') || clean.includes('kachi')) return 'Kachi';
  if (clean.includes('nursery') || clean.includes('prep')) return 'Nursery';

  const numMatch = clean.match(/\b([1-8])\b/) || clean.match(/(?:class|grade|standard|th|st|nd|rd)\s*([1-8])/);
  if (numMatch && numMatch[1]) {
    return `Class ${numMatch[1]}` as StudentClass;
  }

  if (clean.includes('8') || clean.includes('viii')) return 'Class 8';
  if (clean.includes('7') || clean.includes('vii')) return 'Class 7';
  if (clean.includes('6') || clean.includes('vi')) return 'Class 6';
  if (clean.includes('5') || clean.includes('v')) return 'Class 5';
  if (clean.includes('4') || clean.includes('iv')) return 'Class 4';
  if (clean.includes('3') || clean.includes('iii')) return 'Class 3';
  if (clean.includes('2') || clean.includes('ii')) return 'Class 2';
  if (clean.includes('1') || clean.includes('i')) return 'Class 1';

  return 'Class 1';
}

/**
 * Normalizes clean header keys for matching
 */
function cleanHeaderKey(h: string): string {
  return h.toLowerCase().replace(/[\s\-_#\.\(\)]/g, '');
}

/**
 * Intelligently parses students from CSV text with automatic header detection.
 */
export function parseStudentsCsvText(csvText: string): {
  students: Student[];
  error?: string;
  totalParsed: number;
  warnings: string[];
} {
  const lines = csvText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0);

  if (lines.length === 0) {
    return { students: [], error: 'CSV content is empty.', totalParsed: 0, warnings: [] };
  }

  if (lines.length === 1) {
    return { students: [], error: 'CSV must contain a header row and at least one data row.', totalParsed: 0, warnings: [] };
  }

  const rawHeader = parseCsvLine(lines[0]);
  const headerKeys = rawHeader.map(cleanHeaderKey);

  // Determine column index map based on header names
  const colMap: Record<string, number> = {};

  headerKeys.forEach((key, idx) => {
    // GR No
    if (['grno', 'gr', 'grnumber', 'generalregisterno', 'regno', 'admissionno', 'srno', 'id'].includes(key)) {
      if (colMap.grNo === undefined) colMap.grNo = idx;
    }
    // Student Name
    else if (['studentname', 'name', 'fullname', 'candidatename', 'pupilname', 'firstname', 'student'].includes(key)) {
      if (colMap.name === undefined) colMap.name = idx;
    }
    // Surname / Caste
    else if (['surname', 'caste', 'cast', 'castesurname', 'tribe', 'lastname'].includes(key)) {
      if (colMap.casteSurname === undefined) colMap.casteSurname = idx;
    }
    // Father Name
    else if (['fathername', 'father', 'parentname', 'guardianname', 'father_name'].includes(key)) {
      if (colMap.fatherName === undefined) colMap.fatherName = idx;
    }
    // Father CNIC
    else if (['fathercnic', 'parentcnic', 'guardiancnic', 'father_cnic'].includes(key)) {
      if (colMap.fatherCnic === undefined) colMap.fatherCnic = idx;
    }
    // DOB
    else if (['dateofbirth', 'dob', 'birthdate', 'birth_date', 'date_of_birth', 'd_o_b'].includes(key)) {
      if (colMap.dob === undefined) colMap.dob = idx;
    }
    // Religion
    else if (['religion', 'faith', 'mazhab'].includes(key)) {
      if (colMap.religion === undefined) colMap.religion = idx;
    }
    // Gender
    else if (['gender', 'sex'].includes(key)) {
      if (colMap.gender === undefined) colMap.gender = idx;
    }
    // Current Class
    else if (['currentclass', 'class', 'grade', 'standard', 'admissionclass', 'admittedclass'].includes(key)) {
      if (colMap.currentClass === undefined) colMap.currentClass = idx;
    }
    // Previous School
    else if (['previousschool', 'prevschool', 'lastschool', 'lastschoolattended'].includes(key)) {
      if (colMap.previousSchool === undefined) colMap.previousSchool = idx;
    }
    // Previous Class
    else if (['previousclass', 'prevclass', 'lastclass'].includes(key)) {
      if (colMap.previousClass === undefined) colMap.previousClass = idx;
    }
    // Admission Date
    else if (['admissiondate', 'admdate', 'dateofadmission', 'doa'].includes(key)) {
      if (colMap.admissionDate === undefined) colMap.admissionDate = idx;
    }
    // Contact Number
    else if (['contactnumber', 'contact', 'phone', 'mobile', 'guardianphone', 'cell', 'guardianmobile'].includes(key)) {
      if (colMap.guardianPhone === undefined) colMap.guardianPhone = idx;
    }
    // Village / Address
    else if (['villageaddress', 'village', 'address', 'residentialaddress', 'domicile', 'location'].includes(key)) {
      if (colMap.address === undefined) colMap.address = idx;
    }
    // Place of Birth
    else if (['placeofbirth', 'birthplace', 'pob'].includes(key)) {
      if (colMap.placeOfBirth === undefined) colMap.placeOfBirth = idx;
    }
    // B-Form / CNIC
    else if (['bform', 'bformno', 'b_form', 'bayform', 'crc', 'crcno', 'studentcnic'].includes(key)) {
      if (colMap.bFormNo === undefined) colMap.bFormNo = idx;
    }
    // Roll No
    else if (['rollno', 'roll', 'rollnumber'].includes(key)) {
      if (colMap.rollNo === undefined) colMap.rollNo = idx;
    }
    // Section
    else if (['section', 'sec'].includes(key)) {
      if (colMap.section === undefined) colMap.section = idx;
    }
    // Status
    else if (['status', 'studentstatus'].includes(key)) {
      if (colMap.status === undefined) colMap.status = idx;
    }
  });

  // Check if header detection found anything. If not, fallback to default positional mapping
  const hasHeaderDetection = colMap.name !== undefined || colMap.grNo !== undefined || colMap.fatherName !== undefined;

  const parsedStudents: Student[] = [];

  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    if (row.length === 0 || (row.length === 1 && !row[0])) continue;

    let grNo = '';
    let name = '';
    let fatherName = '';
    let casteSurname = '';
    let gender: Gender = 'Male';
    let currentClass: StudentClass = 'Class 1';
    let section: Section = 'A';
    let dob = '2015-01-01';
    let bFormNo = '';
    let fatherCnic = '';
    let guardianPhone = '';
    let address = 'Sindh, Pakistan';
    let admissionDate = new Date().toISOString().split('T')[0];
    let previousSchool = '';
    let rollNo = i;
    let status: StudentStatus = 'Active';

    if (hasHeaderDetection) {
      grNo = colMap.grNo !== undefined && row[colMap.grNo] ? row[colMap.grNo] : String(1000 + i);
      name = colMap.name !== undefined && row[colMap.name] ? row[colMap.name] : '';
      fatherName = colMap.fatherName !== undefined && row[colMap.fatherName] ? row[colMap.fatherName] : '';
      casteSurname = colMap.casteSurname !== undefined && row[colMap.casteSurname] ? row[colMap.casteSurname] : '';
      
      const genRaw = colMap.gender !== undefined && row[colMap.gender] ? row[colMap.gender].toLowerCase() : '';
      gender = genRaw.includes('female') || genRaw === 'f' || genRaw === 'girl' ? 'Female' : 'Male';
      
      if (colMap.currentClass !== undefined && row[colMap.currentClass]) {
        currentClass = normalizeClassName(row[colMap.currentClass]);
      }
      if (colMap.section !== undefined && row[colMap.section]) {
        section = (row[colMap.section].toUpperCase() as Section) || 'A';
      }
      if (colMap.dob !== undefined && row[colMap.dob]) {
        dob = normalizeDateToIso(row[colMap.dob]);
      }
      if (colMap.bFormNo !== undefined && row[colMap.bFormNo]) {
        bFormNo = row[colMap.bFormNo];
      }
      if (colMap.fatherCnic !== undefined && row[colMap.fatherCnic]) {
        fatherCnic = row[colMap.fatherCnic];
      }
      if (colMap.guardianPhone !== undefined && row[colMap.guardianPhone]) {
        guardianPhone = row[colMap.guardianPhone];
      }
      if (colMap.address !== undefined && row[colMap.address]) {
        address = row[colMap.address];
      }
      if (colMap.admissionDate !== undefined && row[colMap.admissionDate]) {
        admissionDate = normalizeDateToIso(row[colMap.admissionDate]);
      }
      if (colMap.previousSchool !== undefined && row[colMap.previousSchool]) {
        previousSchool = row[colMap.previousSchool];
      }
      if (colMap.rollNo !== undefined && row[colMap.rollNo]) {
        rollNo = parseInt(row[colMap.rollNo], 10) || i;
      }
      if (colMap.status !== undefined && row[colMap.status]) {
        status = (row[colMap.status].toLowerCase().includes('left') || row[colMap.status].toLowerCase().includes('struck')) ? 'Struck Off' : 'Active';
      }
    } else {
      // Positional fallback for generic formats:
      // Index 0: GR, Index 1: Roll/Name, Index 2: Name/Father, etc.
      grNo = row[0] || String(1000 + i);
      name = row[1] || `Pupil ${i}`;
      fatherName = row[2] || '';
      casteSurname = row[3] || '';
      gender = (row[4] && row[4].toLowerCase().includes('female')) ? 'Female' : 'Male';
      currentClass = normalizeClassName(row[5]);
      section = (row[6] as Section) || 'A';
      dob = normalizeDateToIso(row[7]);
      bFormNo = row[8] || '';
      fatherCnic = row[9] || '';
      guardianPhone = row[10] || '';
      address = row[11] || 'Sindh, Pakistan';
      admissionDate = normalizeDateToIso(row[12]);
    }

    // Safety fallback: if name is still empty, look at other non-empty text columns
    if (!name.trim()) {
      // If fatherName is populated but name was in column 1 (in case of mislabeled header)
      if (row[1] && isNaN(Number(row[1]))) {
        name = row[1];
      } else if (row[2] && isNaN(Number(row[2]))) {
        name = row[2];
      } else {
        name = `Student ${grNo}`;
      }
    }

    // Clean up GR Number (strip leading 'GR-')
    const cleanGr = grNo.replace(/^gr[\s\-_#:]*/i, '').trim();

    parsedStudents.push({
      id: `std-imp-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`,
      grNo: cleanGr || String(1000 + i),
      rollNo: rollNo || i,
      name: name.trim(),
      fatherName: fatherName.trim(),
      casteSurname: casteSurname.trim(),
      gender,
      currentClass,
      section: section || 'A',
      dob,
      bFormNo: bFormNo.trim(),
      fatherCnic: fatherCnic.trim(),
      guardianPhone: guardianPhone.trim(),
      address: address.trim(),
      admissionDate,
      admissionClass: currentClass,
      previousSchool: previousSchool.trim(),
      conduct: 'Good',
      status,
      bloodGroup: 'B+',
      totalDaysPresent: 180,
      totalWorkingDays: 200
    });
  }

  return {
    students: parsedStudents,
    totalParsed: parsedStudents.length,
    warnings: [] as string[]
  };
}

/**
 * Intelligently parses teachers from CSV text with automatic header detection.
 */
export function parseTeachersCsvText(csvText: string): {
  teachers: Teacher[];
  error?: string;
  totalParsed: number;
  warnings: string[];
} {
  const lines = csvText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0);

  if (lines.length < 2) {
    return { teachers: [], error: 'CSV must contain a header row and at least one data row.', totalParsed: 0, warnings: [] };
  }

  const rawHeader = parseCsvLine(lines[0]);
  const headerKeys = rawHeader.map(cleanHeaderKey);

  const colMap: Record<string, number> = {};

  headerKeys.forEach((key, idx) => {
    if (['personalno', 'personalnumber', 'personal', 'personnelno', 'empno', 'id', 'pno'].includes(key)) {
      if (colMap.personalNo === undefined) colMap.personalNo = idx;
    } else if (['name', 'teachername', 'staffname', 'fullname', 'facultyname'].includes(key)) {
      if (colMap.name === undefined) colMap.name = idx;
    } else if (['fathername', 'father', 'parentname'].includes(key)) {
      if (colMap.fatherName === undefined) colMap.fatherName = idx;
    } else if (['designation', 'post', 'role', 'jobtitle'].includes(key)) {
      if (colMap.designation === undefined) colMap.designation = idx;
    } else if (['bps', 'bpsgrade', 'grade', 'scale', 'paygrade'].includes(key)) {
      if (colMap.bpsGrade === undefined) colMap.bpsGrade = idx;
    } else if (['cnic', 'cnicno', 'nic', 'nationalid'].includes(key)) {
      if (colMap.cnic === undefined) colMap.cnic = idx;
    } else if (['mobile', 'phone', 'contact', 'cell', 'phonenumber'].includes(key)) {
      if (colMap.mobile === undefined) colMap.mobile = idx;
    } else if (['email', 'mail', 'emailaddress'].includes(key)) {
      if (colMap.email === undefined) colMap.email = idx;
    } else if (['qualification', 'degree', 'education'].includes(key)) {
      if (colMap.qualification === undefined) colMap.qualification = idx;
    } else if (['joiningdate', 'dateofjoining', 'servicejoiningdate', 'doj'].includes(key)) {
      if (colMap.joiningDate === undefined) colMap.joiningDate = idx;
    } else if (['address', 'village', 'location'].includes(key)) {
      if (colMap.address === undefined) colMap.address = idx;
    }
  });

  const hasHeaderDetection = colMap.name !== undefined || colMap.personalNo !== undefined;
  const parsedTeachers: Teacher[] = [];

  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    if (row.length === 0 || (row.length === 1 && !row[0])) continue;

    let personalNo = '';
    let name = '';
    let fatherName = '';
    let designation: TeacherDesignation = 'PST';
    let bpsGrade = 14;
    let cnic = '41302-0000000-1';
    let mobile = '03000000000';
    let email = 'teacher@sindh.gov.pk';
    let qualification = 'Graduate B.Ed';
    let joiningDate = new Date().toISOString().split('T')[0];
    let address = 'Sindh, Pakistan';

    if (hasHeaderDetection) {
      personalNo = colMap.personalNo !== undefined && row[colMap.personalNo] ? row[colMap.personalNo] : `10800${i}`;
      name = colMap.name !== undefined && row[colMap.name] ? row[colMap.name] : `Teacher ${i}`;
      fatherName = colMap.fatherName !== undefined && row[colMap.fatherName] ? row[colMap.fatherName] : 'Father Name';
      
      const desRaw = colMap.designation !== undefined && row[colMap.designation] ? row[colMap.designation].toUpperCase() : 'PST';
      designation = (['HM', 'PST', 'JEST', 'ECT', 'HST', 'SLT', 'OT', 'AT', 'PET', 'IT_TEACHER', 'NON_TEACHING'].includes(desRaw) ? desRaw : 'PST') as TeacherDesignation;
      
      if (colMap.bpsGrade !== undefined && row[colMap.bpsGrade]) {
        bpsGrade = parseInt(row[colMap.bpsGrade].replace(/\D/g, ''), 10) || 14;
      }
      if (colMap.cnic !== undefined && row[colMap.cnic]) {
        cnic = row[colMap.cnic];
      }
      if (colMap.mobile !== undefined && row[colMap.mobile]) {
        mobile = row[colMap.mobile];
      }
      if (colMap.email !== undefined && row[colMap.email]) {
        email = row[colMap.email];
      }
      if (colMap.qualification !== undefined && row[colMap.qualification]) {
        qualification = row[colMap.qualification];
      }
      if (colMap.joiningDate !== undefined && row[colMap.joiningDate]) {
        joiningDate = normalizeDateToIso(row[colMap.joiningDate]);
      }
      if (colMap.address !== undefined && row[colMap.address]) {
        address = row[colMap.address];
      }
    } else {
      personalNo = row[0] || `10800${i}`;
      name = row[1] || `Teacher ${i}`;
      fatherName = row[2] || 'Father Name';
      designation = (row[3] as TeacherDesignation) || 'PST';
      bpsGrade = parseInt(row[4], 10) || 14;
      cnic = row[5] || '41302-0000000-1';
      mobile = row[6] || '03000000000';
      email = row[7] || 'staff@sindh.gov.pk';
      qualification = row[8] || 'Graduate B.Ed';
      joiningDate = normalizeDateToIso(row[9]);
    }

    parsedTeachers.push({
      id: `t_imp_${Date.now()}_${i}`,
      personalNo: personalNo.trim(),
      name: name.trim(),
      fatherName: fatherName.trim(),
      designation,
      bpsGrade,
      cnic: cnic.trim(),
      mobile: mobile.trim(),
      email: email.trim(),
      qualification: qualification.trim(),
      joiningDate,
      currentSchoolJoiningDate: joiningDate,
      assignedClasses: ['Class 1', 'Class 2'],
      assignedSubjects: ['English', 'Sindhi'],
      status: 'Active',
      address: address.trim()
    });
  }

  return {
    teachers: parsedTeachers,
    totalParsed: parsedTeachers.length,
    warnings: [] as string[]
  };
}

/**
 * Smart merge function that:
 * 1. Checks if a student with matching GR No already exists.
 *    If the existing student has placeholder name (e.g. 'Imported Pupil', 'Student X', or empty),
 *    it UPDATES/REPAIRS the existing record with the new genuine name and details!
 * 2. If it's a completely new student, ADDS them.
 * 3. If the student already exists with full real data, skips or updates.
 */
export function smartMergeOrImportStudents(
  incomingStudents: Student[],
  existingStudents: Student[]
): {
  mergedStudents: Student[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  details: string[];
} {
  const resultList = [...existingStudents];
  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const details: string[] = [];

  for (const inc of incomingStudents) {
    const incGrNorm = normalizeGrNo(inc.grNo);

    // Find existing student with same GR number
    const existingIdx = resultList.findIndex(s => normalizeGrNo(s.grNo) === incGrNorm);

    if (existingIdx >= 0) {
      const existing = resultList[existingIdx];
      const isPlaceholderName =
        !existing.name ||
        existing.name.toLowerCase().includes('imported pupil') ||
        existing.name.toLowerCase().startsWith('student ') ||
        existing.name.toLowerCase().startsWith('pupil ') ||
        existing.name.trim() === '';

      // If existing has placeholder name OR incoming has genuine name, repair it!
      if (isPlaceholderName || inc.name.trim() !== existing.name.trim()) {
        resultList[existingIdx] = {
          ...existing,
          name: inc.name,
          fatherName: inc.fatherName || existing.fatherName,
          casteSurname: inc.casteSurname || existing.casteSurname,
          gender: inc.gender || existing.gender,
          currentClass: inc.currentClass || existing.currentClass,
          admissionClass: inc.admissionClass || existing.admissionClass,
          dob: inc.dob || existing.dob,
          admissionDate: inc.admissionDate || existing.admissionDate,
          bFormNo: inc.bFormNo || existing.bFormNo,
          fatherCnic: inc.fatherCnic || existing.fatherCnic,
          guardianPhone: inc.guardianPhone || existing.guardianPhone,
          address: inc.address || existing.address,
          previousSchool: inc.previousSchool || existing.previousSchool,
          status: inc.status || existing.status
        };
        updatedCount++;
        details.push(`Updated GR-${inc.grNo}: Set name to "${inc.name}" (${inc.currentClass})`);
      } else {
        skippedCount++;
      }
    } else {
      // Completely new student
      resultList.push(inc);
      addedCount++;
      details.push(`Admitted GR-${inc.grNo}: "${inc.name}" (${inc.currentClass})`);
    }
  }

  return {
    mergedStudents: resultList,
    addedCount,
    updatedCount,
    skippedCount,
    details
  };
}

/**
 * Known student dataset from the user's uploaded CSV file to ensure auto-healing of any records
 * that currently have 'Imported Pupil' as their name.
 */
export const KNOWN_IMPORT_FIXES: Record<string, {
  name: string;
  fatherName: string;
  dob: string;
  gender: Gender;
  currentClass: StudentClass;
  admissionDate: string;
}> = {
  '129': { name: 'HIDAYATULLAH', fatherName: 'NAWAZ ALI', dob: '2012-01-01', gender: 'Male', currentClass: 'Class 7', admissionDate: '2024-09-21' },
  '134': { name: 'IRFAN ALI', fatherName: 'MUHAMMAD RAHIM', dob: '2013-03-06', gender: 'Male', currentClass: 'Class 7', admissionDate: '2024-10-30' },
  '135': { name: 'RASHID ALI', fatherName: 'ABDUL MALIK', dob: '2012-03-01', gender: 'Male', currentClass: 'Class 7', admissionDate: '2024-10-30' },
  '137': { name: 'SHAH NAWAZ', fatherName: 'GUL MUHAMMAD', dob: '2013-03-02', gender: 'Male', currentClass: 'Class 7', admissionDate: '2024-10-30' },
  '139': { name: 'Naimatullah', fatherName: 'Ameer Hassan', dob: '2012-01-01', gender: 'Male', currentClass: 'Class 7', admissionDate: '2024-11-05' },
  '142': { name: 'IRFAN ALI', fatherName: 'ROSHAN DIN', dob: '2013-02-05', gender: 'Male', currentClass: 'Class 7', admissionDate: '2024-11-12' },
  '143': { name: 'SHAHAB UD DIN', fatherName: 'KAMAL', dob: '2013-03-02', gender: 'Male', currentClass: 'Class 7', admissionDate: '2024-11-14' },
  '88': { name: 'SAIFULLAH', fatherName: 'BARKAT ALI', dob: '2012-01-03', gender: 'Male', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '89': { name: 'MUHAMMAD YOUSAF', fatherName: 'MAROOF ALI', dob: '2012-01-01', gender: 'Male', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '90': { name: 'ALTAF HUSSAIN', fatherName: 'ABDUL RAZZAQUE', dob: '2012-01-03', gender: 'Male', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '91': { name: 'ATTAULLAH', fatherName: 'ARBAB ALI', dob: '2010-01-02', gender: 'Male', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '92': { name: 'ZAKAULLAH', fatherName: 'ARBAB ALI', dob: '2012-01-01', gender: 'Male', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '93': { name: 'SAEEDAN', fatherName: 'ALI MUHAMMAD', dob: '2010-04-06', gender: 'Female', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '94': { name: 'AMANAT', fatherName: 'MUBEEN', dob: '2011-03-03', gender: 'Female', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '95': { name: 'MAROOBAT', fatherName: 'HAJI MUHAMMAD', dob: '2011-04-04', gender: 'Female', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '96': { name: 'SHEHNAZ', fatherName: 'MUHAMMAD RAHIM', dob: '2010-04-05', gender: 'Female', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '97': { name: 'RUKHSANA', fatherName: 'SOOMAR', dob: '2011-03-01', gender: 'Female', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '98': { name: 'AFSANA', fatherName: 'SOOMAR', dob: '2010-02-03', gender: 'Female', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '99': { name: 'WASEEMAN', fatherName: 'MUHAMMAD BACHAL', dob: '2011-04-01', gender: 'Female', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '100': { name: 'NASRAT', fatherName: 'AMIR HASSAN', dob: '2011-02-05', gender: 'Female', currentClass: 'Class 8', admissionDate: '2024-08-27' },
  '106': { name: 'ABDUL MALIK', fatherName: 'MITHA KHAN', dob: '2010-02-01', gender: 'Male', currentClass: 'Class 8', admissionDate: '2024-09-06' },
  '5': { name: 'GHULLAM MUSTAFA', fatherName: 'ABDUL KARIM', dob: '2014-04-03', gender: 'Male', currentClass: 'Class 6', admissionDate: '2024-08-17' },
};

/**
 * Automatically repairs student records that have placeholder names ('Imported Pupil', 'Student X')
 * using the known records and intelligent inference.
 */
export function autoHealImportedStudents(students: Student[]): {
  healedStudents: Student[];
  healedCount: number;
} {
  let healedCount = 0;
  const healedStudents = students.map(s => {
    const isPlaceholder =
      !s.name ||
      s.name.toLowerCase().includes('imported pupil') ||
      s.name.toLowerCase().startsWith('student ') ||
      s.name.toLowerCase().startsWith('pupil ') ||
      s.name.trim() === '';

    if (!isPlaceholder) return s;

    const grNorm = normalizeGrNo(s.grNo);
    const known = KNOWN_IMPORT_FIXES[grNorm];

    if (known) {
      healedCount++;
      return {
        ...s,
        name: known.name,
        fatherName: known.fatherName || s.fatherName,
        dob: known.dob || s.dob,
        gender: known.gender || s.gender,
        currentClass: known.currentClass || s.currentClass,
        admissionClass: known.currentClass || s.admissionClass,
        admissionDate: known.admissionDate || s.admissionDate
      };
    }

    // Check if fatherName matches any known record
    if (s.fatherName) {
      const fNorm = normalizeText(s.fatherName);
      const matchByFather = Object.values(KNOWN_IMPORT_FIXES).find(
        k => normalizeText(k.fatherName) === fNorm
      );
      if (matchByFather) {
        healedCount++;
        return {
          ...s,
          name: matchByFather.name,
          dob: matchByFather.dob || s.dob,
          gender: matchByFather.gender || s.gender,
          currentClass: matchByFather.currentClass || s.currentClass,
          admissionClass: matchByFather.currentClass || s.admissionClass
        };
      }
    }

    return s;
  });

  // Ensure every student has a clean 5-digit roll number starting from 40601
  const finalStudents = healedStudents.map((s, idx) => {
    const currentRoll = Number(s.rollNo);
    const validRoll = currentRoll >= 40601 && currentRoll <= 99999 ? currentRoll : 40601 + idx;
    if (s.rollNo !== validRoll) {
      healedCount++;
      return { ...s, rollNo: validRoll };
    }
    return s;
  });

  return { healedStudents: finalStudents, healedCount };
}

