export type StudentClass = 'Kachi' | 'Nursery' | 'ECE' | 'Class 1' | 'Class 2' | 'Class 3' | 'Class 4' | 'Class 5' | 'Class 6' | 'Class 7' | 'Class 8';
export type Section = 'A' | 'B' | 'C' | 'General';
export type Gender = 'Male' | 'Female';
export type StudentStatus = 'Active' | 'Struck Off' | 'Passed Out' | 'Transferred' | 'Suspended';
export type AttendanceStatus = 'Present' | 'Absent' | 'Leave' | 'Late' | 'Holiday';
export type StaffCategory = 'Teaching' | 'Non-Teaching';
export type TeacherDesignation = 'Headmaster' | 'PST' | 'JEST' | 'EST' | 'SLT' | 'PET' | 'HST' | 'SS' | 'Junior Clerk' | 'Naib Qasid' | 'Lab Assistant' | 'Chowkidar' | 'Sweeper' | 'Accountant' | 'Office Superintendent';
export type ExamTerm = '1st Term' | 'Mid Term' | '2nd Term' | 'Annual Examination' | 'Monthly Test';
export type QuestionType = 'mcq' | 'short' | 'long' | 'true_false' | 'fill_blank';
export type CertificateType = 'School Leaving Certificate' | 'Character Certificate' | 'Provisional Certificate' | 'Bonafide Certificate' | 'Age Certificate' | 'character' | 'slc' | 'provisional' | 'bonafide' | 'merit' | 'sports';

export type UserRole = 'admin' | 'teacher_1' | 'teacher_2' | 'teacher_3' | 'teacher' | 'user';

export interface StaffPermissions {
  canViewAll: boolean;
  canAddEditStudents: boolean;
  canMarkAttendance: boolean;
  canEnterMarks: boolean;
  canGenerateCertificates: boolean;
  canUploadArchive: boolean;
  canManageOutward: boolean;
  canEditSettings: boolean;
  canDeleteRecords: boolean;
}

export interface StaffAccountRecord {
  id: string;
  email: string;
  name: string;
  role: Exclude<UserRole, 'user'>;
  displayRoleLabel: string;
  mobileNumber?: string;
  cnic?: string;
  designation?: string;
  isActive: boolean;
  permissions: StaffPermissions;
  linkedUid?: string;
  createdByUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AppUser {
  id: string;
  name: string;
  mobileNumber: string;
  cnic: string;
  username: string;
  passwordHash: string;
  passwordSalt: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
  email?: string;
  firebaseUid?: string;
  staffAccountId?: string;
  displayRoleLabel?: string;
  permissions?: StaffPermissions;
  authMode?: 'firebase_cloud' | 'local_offline';
}

export interface AuthSession {
  userId: string;
  username: string;
  role: UserRole;
  signedInAt: string;
  staySignedIn?: boolean;
  userSnapshot?: Omit<AppUser, 'passwordHash' | 'passwordSalt'>;
}

export interface CloudSyncState {
  status: 'idle' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error';
  lastSyncedAt?: string;
  lastSyncSummary?: string;
  lastError?: string;
  activeRole?: UserRole | 'unauthorized';
  displayRoleLabel?: string;
  connectedEmail?: string;
  pendingOperations: number;
  pendingUploadCount?: number;
  mirrorRecordCount?: number;
  moduleErrorCount?: number;
  lastPushCount?: number;
  lastPullCount?: number;
  isManualSyncing?: boolean;
  autoSyncIntervalMs?: number;
  syncProgress?: {
    percent: number;
    stage: string;
    currentCollection?: string;
    completedModules?: number;
    totalModules?: number;
  };
}

export type NavigationTab =
  | 'dashboard'
  | 'students'
  | 'textbook_register'
  | 'general_register'
  | 'kachi_register'
  | 'class_enrollment'
  | 'attendance'
  | 'teachers'
  | 'teacher_attendance'
  | 'leave_management'
  | 'exams_marks'
  | 'results'
  | 'annual_result_sheet'
  | 'progress_reports'
  | 'question_bank'
  | 'paper_generator'
  | 'omr_scanner'
  | 'certificates'
  | 'exam_slips'
  | 'outward_register'
  | 'photo-studio'
  | 'ai_book_scanner'
  | 'bisp_slip'
  | 'reports_analytics'
  | 'search_print'
  | 'data_import'
  | 'settings'
  | 'hm_office_letters'
  | 'digital_archive'
  | 'timetable_management'
  | 'signature_stamp_studio'
  | 'qr_barcode_studio'
  | 'google_hub'
  | 'poster_maker'
  | 'mcq_marksheet'
  | 'school_estimates'
  | 'school_calendar'
  | 'sms_center'
  | 'google_drive_backup';

export interface TextbookItem {
  id: string;
  bookName: string;
  subjectOrCategory: string;
  classLevel: StudentClass;
  totalStock: number;
  distributedCount: number;
}

export interface TextbookDistributionRecord {
  id: string;
  studentId: string;
  studentName: string;
  grNo: string;
  currentClass: StudentClass;
  section: Section;
  itemsReceived: {
    itemId: string;
    bookName: string;
    quantity: number;
    condition: 'New' | 'Good' | 'Fair';
  }[];
  distributionDate: string;
  distributedBy: string;
  remarks?: string;
}

export interface MCQSubjectConfig {
  id: string;
  name: string;
  code: string;
  maxMarks: number;
}

export interface MCQStudentScore {
  studentId: string;
  subjectScores: Record<string, number | null>; // subjectId -> score
  customRemarks?: string;
}

export interface MCQTestRecord {
  id: string;
  testTitle: string;
  testDate: string;
  academicYear: string;
  selectedClasses: StudentClass[];
  subjects: MCQSubjectConfig[];
  scores: Record<string, MCQStudentScore>; // studentId -> MCQStudentScore
  updatedAt: string;
}

export interface Student {
  id: string;
  grNo: string;
  rollNo: number;
  name: string;
  fatherName: string;
  casteSurname: string;
  motherName?: string;
  gender: Gender;
  currentClass: StudentClass;
  section: Section;
  dob: string; // YYYY-MM-DD
  dobWords?: string;
  bFormNo: string;
  fatherCnic: string;
  guardianPhone: string;
  address: string;
  admissionDate: string;
  admissionClass: StudentClass;
  previousSchool?: string;
  dateOfLeaving?: string;
  reasonOfLeaving?: string;
  conduct: 'Exemplary' | 'Very Good' | 'Good' | 'Satisfactory';
  bloodGroup?: string;
  photoUrl?: string;
  parentCnicUrl?: string;
  bFormUrl?: string;
  prevSchoolCertUrl?: string;
  status: StudentStatus;
  remarks?: string;
  totalDaysPresent?: number;
  totalWorkingDays?: number;
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  studentId: string;
  studentClass: StudentClass;
  section: Section;
  status: AttendanceStatus;
  markedBy?: string;
}

export interface TeacherDocument {
  id: string;
  docType: 'CNIC' | 'Offer Order' | 'Appointment Order' | 'Joining Report' | 'Degree / Qualification' | 'Service Book' | 'Other';
  title: string;
  fileUrl: string; // Data URL or Image/PDF link
  fileName: string;
  fileType?: string;
  fileSize?: string;
  uploadedAt: string;
}

export interface Teacher {
  id: string;
  personalNo: string;
  name: string;
  fatherName: string;
  designation: TeacherDesignation;
  staffCategory?: StaffCategory;
  bpsGrade: number; // e.g. 9, 14, 15, 16, 17
  cnic: string;
  mobile: string;
  email: string;
  qualification: string;
  dob?: string; // Date of Birth YYYY-MM-DD
  retirementDate?: string; // Auto 60-year superannuation date
  joiningDate: string;
  currentSchoolJoiningDate: string;
  assignedClasses: StudentClass[];
  assignedSubjects: string[];
  status: 'Active' | 'On Leave' | 'Transferred' | 'Retired';
  photoUrl?: string;
  signatureUrl?: string;
  address: string;
  documents?: TeacherDocument[];
}

export interface TeacherAttendance {
  id: string;
  date: string;
  teacherId: string;
  timeIn?: string;
  timeOut?: string;
  status: AttendanceStatus;
  remarks?: string;
}

export interface LeaveRequest {
  id: string;
  applicantType: 'student' | 'teacher';
  applicantId: string;
  applicantName: string;
  leaveType: 'Casual' | 'Medical' | 'Maternity' | 'Short' | 'Emergency' | 'Earned' | 'Duty' | 'Ex-Pakistan';
  fromDate: string;
  toDate: string;
  daysCount: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  appliedOn: string;
  approvedBy?: string;
  outwardNo?: string;
  chargeRelievedTo?: string;
  addressedTo?: string;
  subject?: string;
  remarks?: string;
  sindhiReason?: string;
  language?: 'en' | 'sd' | 'ur';
}

export interface SubjectItem {
  id: string;
  code: string;
  name: string;
  sindhiName?: string;
  urduName?: string;
  totalMarks: number;
  passingMarks: number;
  applicableClasses: StudentClass[];
}

export type StudentTestType =
  | 'MCQ Test'
  | 'Written Test'
  | 'Class Test'
  | 'Monthly Test'
  | 'OMR Test'
  | 'Term Exam';

export interface StudentTestRecord {
  id: string;
  studentId: string;
  testType: StudentTestType;
  testTitle: string;
  subjectId?: string;
  subjectName: string;
  testDate: string; // YYYY-MM-DD
  academicYear?: string;
  studentClass: StudentClass;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade?: string;
  isPassed: boolean;
  source?: 'manual' | 'mcq_marksheet' | 'omr_scanner' | 'exam_grid' | 'class_test';
  sourceId?: string;
  remarks?: string;
  createdAt: string;
}

export interface MarksRecord {
  id: string;
  studentId: string;
  examTerm: ExamTerm;
  academicYear: string; // e.g. "2025-2026"
  studentClass: StudentClass;
  testDate?: string;
  testType?: StudentTestType;
  subjectScores: {
    subjectId: string;
    subjectName: string;
    totalMarks: number;
    obtainedMarks: number;
    grade?: string;
  }[];
  totalMaxMarks: number;
  totalObtainedMarks: number;
  percentage: number;
  grade: string;
  position?: number;
  isPassed: boolean;
  remarks?: string;
}

export interface QuestionTableData {
  headers: string[];
  rows: string[][];
}

export interface QuestionItem {
  id: string;
  subject: string;
  targetClass: StudentClass;
  chapter: string;
  type: QuestionType;
  questionText: string;
  sindhiUrduText?: string;
  tableData?: QuestionTableData;
  diagramUrl?: string;
  diagramSvg?: string;
  diagramCaption?: string;
  diagramWidthPercent?: number;
  options?: string[]; // For MCQs
  correctAnswer?: string;
  marks: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  createdAt?: string;
}

export interface ExamPaper {
  id: string;
  paperTitle: string;
  schoolName: string;
  examTerm: ExamTerm;
  targetClass: StudentClass;
  subject: string;
  academicYear: string;
  timeAllowed: string; // e.g., "2 Hours 30 Minutes"
  maxMarks: number;
  instructions: string[];
  sections: {
    title: string;
    sectionType: 'A' | 'B' | 'C';
    marksAllotted: number;
    questions: {
      qNum: number;
      text: string;
      sindhiUrduText?: string;
      type: QuestionType;
      marks: number;
      options?: string[];
    }[];
  }[];
  createdDate: string;
}

export interface OMREvaluation {
  id: string;
  examName: string;
  studentClass: StudentClass;
  studentId?: string;
  studentName?: string;
  rollNo?: number;
  totalQuestions: number;
  correctAnswersKey: string[]; // ['A', 'C', 'B', ...]
  studentAnswers: string[]; // ['A', 'B', ...]
  score: number;
  percentage: number;
  evaluatedAt: string;
}

export interface CertificateRecord {
  id: string;
  certificateNo: string;
  type: CertificateType;
  studentId: string;
  studentName: string;
  fatherName: string;
  grNo: string;
  studentClass?: StudentClass;
  issueDate: string;
  reason?: string;
  reasonForLeaving?: string;
  conduct?: string;
  conductRemarks?: string;
  leavingDate?: string;
  leavingClass?: StudentClass;
  remarks?: string;
  securityCode?: string;
  signedBy?: string;
  issuedBy?: string;
  qrVerified?: boolean;
}

export interface OutwardRegisterEntry {
  id: string;
  outwardNo?: string;
  dispatchNo?: string;
  date?: string;
  dispatchDate?: string;
  addressedTo?: string;
  recipient?: string;
  subject: string;
  referenceFileNo?: string;
  modeOfDispatch?: 'By Hand' | 'Courier' | 'TCS' | 'Pakistan Post' | 'Urgent Dak' | 'Email/Portal';
  category?: 'Official Letter' | 'Certificate' | 'Attendance Report' | 'Result Gazette' | 'Budget / Financial' | string;
  senderSignatory?: string;
  dispatchedBy?: string;
  teacherReportDetails?: string;
  copyForwarded?: string[];
  acknowledgementReceived?: boolean;
  remarks?: string;
}

export type OutwardDakRecord = OutwardRegisterEntry;

export type SignatureRoleCategory =
  | 'headmaster'
  | 'teacher'
  | 'non_teaching'
  | 'clerk'
  | 'exam_incharge'
  | 'other';

export interface SavedSignatureItem {
  id: string;
  teacherId?: string;
  title: string;
  holderName: string;
  designation: string;
  category: SignatureRoleCategory;
  imageUrl: string; // Transparent PNG data URL (zero white/grey box)
  rawUrl?: string;
  inkColor?: 'original' | 'blue' | 'black' | 'green';
  threshold?: number;
  isDefault?: boolean;
  createdAt: string;
}

export interface SavedStampItem {
  id: string;
  title: string;
  category: 'headmaster_stamp' | 'school_seal' | 'ddo_stamp' | 'exam_stamp' | 'other';
  imageUrl: string; // Transparent PNG data URL (zero background frame)
  rawUrl?: string;
  inkColor?: 'original' | 'violet' | 'red' | 'blue' | 'green';
  threshold?: number;
  isDefault?: boolean;
  createdAt: string;
}

export type LogoColorTheme = 
  | 'emerald'
  | 'royal-blue'
  | 'classic-navy'
  | 'maroon'
  | 'teal'
  | 'print-contrast'
  | 'monochrome';

export interface InstitutionalSettings {
  configVersion?: number;
  schoolName: string;
  shortName: string;
  sindhiUrduName: string;
  semisCode: string;
  district: string;
  taluka: string;
  unionCouncil: string;
  helplineNumber?: string;
  establishedYear: string;
  currentAcademicYear: string;
  headmasterName: string;
  headmasterDesignation: string;
  headmasterCnic: string;
  contactNumber: string;
  emailAddress: string;
  schoolAddress: string;
  latitude?: string;
  longitude?: string;
  locationUpdatedAt?: string;
  updatedAt?: string;
  workingStartTime?: string; // HH:mm (24h, default 08:00)
  workingEndTime?: string;   // HH:mm (24h, default 14:00)
  watermarkText: string;
  watermarkOpacity: number;
  enableLogoWatermark: boolean;
  enablePhotoQrSecurity: boolean;
  signatureUrl?: string;
  stampUrl?: string;
  secondarySignatureUrl?: string;
  savedSignatures?: SavedSignatureItem[];
  savedStamps?: SavedStampItem[];
  signatureInkColor?: 'original' | 'blue' | 'black' | 'green';
  stampInkColor?: 'original' | 'violet' | 'red' | 'blue' | 'green';
  logoColorTheme?: LogoColorTheme;
  logoSize?: number;
  logoFontWeight?: 'normal' | 'semibold' | 'bold' | 'black';
  logoFontSizeModifier?: number;
  logoLetterSpacingModifier?: number;
  logoSchoolNameTransform?: 'uppercase' | 'capitalize' | 'original';
  customLogoUrl?: string;
  goldSealLogoMode?: 'golden' | 'original';
  enableRealInkBlend?: boolean;
  signaturePosition?: { x: number; y: number; width: number; height: number; rotation?: number; opacity?: number };
  stampPosition?: { x: number; y: number; width: number; height: number; rotation?: number; opacity?: number };
  gradingScale: {
    grade: string;
    minPercentage: number;
    maxPercentage: number;
    remarks: string;
  }[];
}

export interface SavedBookChapter {
  number: number;
  title: string;
  contentSummary: string;
  keyConcepts: string[];
}

export interface SavedBook {
  id: string;
  name: string;
  subject: string;
  targetClass: StudentClass;
  chapters: SavedBookChapter[];
  fileName?: string;
  savedAt: string;
}

export interface TimetableEntry {
  id: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  startTime: string;
  endTime: string;
  subjectId: string;
  teacherId: string;
  classId: StudentClass;
  section: string;
  roomNo?: string;
}

export interface OMRSubjectSection {
  id: string;
  name: string;
  sindhiName?: string;
  code: string;
  questionCount: number;
  marksPerQuestion: number;
  mcqSubjectId: string;
}

export interface OMRSubjectScore {
  sectionId: string;
  name: string;
  code: string;
  startQ: number;
  endQ: number;
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  doubleMarked?: number;
  uncertain?: number;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  mcqSubjectId: string;
}

export interface OMRQuestionResult {
  questionNumber: number;
  detectedChoice: string | null;
  detectedOption?: string;
  correctChoice?: string;
  correctAnswer?: string;
  status?: 'correct' | 'wrong' | 'double' | 'blank' | 'skipped' | 'uncertain';
  isCorrect?: boolean;
  isWrong?: boolean;
  isSkipped?: boolean;
  isDoubleMarked?: boolean;
  isUncertain?: boolean;
  marksAwarded?: number;
  maxMarks?: number;
  confidence?: number;
  bubbleScores?: Record<string, number>;
  netScores?: Record<string, number>;
  suggestedChoice?: string;
  uncertainReason?: string;
  sectionCode?: string;
  sectionName?: string;
  subject?: string;
}

export interface OMREvaluationLog {
  id: string;
  examId?: string;
  examTitle: string;
  studentId?: string;
  rollNo: string | number;
  studentName: string;
  fatherName: string;
  currentClass: string;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  doubleCount: number;
  blankCount: number;
  uncertainCount?: number;
  skippedCount?: number;
  subjectScores?: OMRSubjectScore[];
  questionResults?: OMRQuestionResult[];
  detectedRollNo?: string;
  uploadedImageSrc?: string;
  timestamp: string;
}

export interface SavedOMRExam {
  id: string;
  title: string;
  examDate: string;
  targetClass: StudentClass | 'ALL';
  subjectSections: OMRSubjectSection[];
  totalQuestions: number;
  totalMarks: number;
  optionsCount: number; // 4 or 5
  answerKey: Record<number, string>;
  bubbleSize?: number;
  fontSize?: number;
  showInstructions?: boolean;
  showFiducials?: boolean;
  negativeMarks?: number;
  templateGeometry?: any;
  createdAt: string;
  updatedAt: string;
}

export interface CustomTimetableRow {
  id: string;
  label: string;
  subLabel?: string;
  isBreak?: boolean;
}

export interface CustomTimetableColumn {
  id: string;
  label: string;
  subLabel?: string;
  isBreak?: boolean;
}

export type TimetableCellTheme = 'default' | 'blue' | 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';

export interface CustomTimetableCell {
  primaryText: string;
  secondaryText?: string;
  tertiaryText?: string;
  theme?: TimetableCellTheme;
  isBreak?: boolean;
  isBold?: boolean;
  align?: 'left' | 'center' | 'right';
}

export interface CustomTimetableGrid {
  cornerLabel: string;
  rows: CustomTimetableRow[];
  columns: CustomTimetableColumn[];
  cells: Record<string, CustomTimetableCell>; // key: `${rowId}__${colId}`
  tableTheme?: 'classic' | 'executive' | 'minimal';
  orientation?: 'landscape' | 'portrait';
  cellDensity?: 'compact' | 'normal' | 'spacious';
  fontSize?: number;
  showSchoolHeaderOnPrint?: boolean;
  showSignaturesOnPrint?: boolean;
  customFooterNote?: string;
}

export interface WeeklyTimetable {
  id: string;
  name: string;
  classId: StudentClass;
  section: string;
  entries: TimetableEntry[];
  effectiveDate: string;
  isActive: boolean;
  category?: 'Standard' | 'Summer' | 'Winter' | 'Ramadan' | 'Exam' | 'Friday' | 'Custom';
  description?: string;
  shift?: 'Morning' | 'Afternoon' | 'Evening' | 'Full Day';
  mode?: 'standard' | 'custom_grid';
  customGrid?: CustomTimetableGrid;
}

export type SmsEventType = 'admission' | 'absent' | 'result' | 'certificate' | 'vacation' | 'notice';
export type SmsDispatchStatus = 'pending' | 'dispatched' | 'failed';

export interface SmsTemplateConfig {
  admission: string;
  absent: string;
  result: string;
  certificate: string;
  vacation: string;
  notice: string;
}

export interface SmsSettingsConfig {
  autoGenerateOnAdmission: boolean;
  autoGenerateOnAbsent: boolean;
  autoGenerateOnResult: boolean;
  autoGenerateOnCertificate: boolean;
  autoGenerateOnHoliday?: boolean;
  preferredDispatchMode?: 'sim_03491434794' | 'branded_masking';
  gatewayWebhookUrl?: string;
  senderId?: string;
  simPhoneNumber?: string;
  prependSenderInSimMode?: boolean;
  templates: SmsTemplateConfig;
}

export type SmsProviderMode =
  | 'smsgate'
  | 'textbee'
  | 'veevotech'
  | 'twilio'
  | 'env_gateway'
  | 'custom_webhook'
  | 'none';

export interface SmsGatewayStatusInfo {
  configured: boolean;
  mode: SmsProviderMode;
  providerLabel: string;
  senderId: string;
  simNumber: string;
  simSlot: number;
  supportsBrandedMasking: boolean;
}

export interface SmsLogEntry {
  id: string;
  eventType: SmsEventType;
  studentId?: string;
  studentName: string;
  fatherName: string;
  grNo?: string;
  className?: string;
  parentMobile: string;
  messageSindhi: string;
  status: SmsDispatchStatus;
  dispatchChannel?: 'device_sms' | 'whatsapp' | 'gateway_api' | 'clipboard';
  eventDate: string; // YYYY-MM-DD
  createdAt: string;
  dispatchedAt?: string;
  senderId?: string;
  errorMessage?: string;
  dedupeKey?: string;
  metadata?: {
    testTitle?: string;
    obtainedMarks?: number;
    totalMarks?: number;
    percentage?: number;
    grade?: string;
    attendanceStatus?: string;
    certificateNo?: string;
  };
}

export type DigitalArchiveCategory = 
  | 'Certificate' 
  | 'Result' 
  | 'Report' 
  | 'Official Letter' 
  | 'Exam Slip' 
  | 'Question Paper' 
  | 'Official Document' 
  | 'Other';

export interface DigitalArchiveEntry {
  id: string;
  title: string;
  category: DigitalArchiveCategory;
  fileName: string;
  fileUrl: string; // Data URL or storage path
  fileType: string;
  fileSize: number;
  uploadedAt: string;
  metadata?: {
    studentId?: string;
    studentName?: string;
    grNo?: string;
    rollNo?: string;
    examTerm?: string;
    term?: string;
    academicYear?: string;
    session?: string;
    refNo?: string;
    certificateType?: string;
    class?: string;
    subject?: string;
    date?: string;
    slipCount?: number;
    [key: string]: any;
  };
  htmlContent?: string; // High-fidelity printable HTML content for direct reprinting
}

export type EstimateCategory =
  | 'Civil Works & Construction'
  | 'Furniture & Fixtures'
  | 'Solar & Electrification'
  | 'Drinking Water & Sanitation'
  | 'Science & IT Lab'
  | 'School Repair & Maintenance (M&R)'
  | 'Sports & Library'
  | 'General School Requirements';

export interface EstimateItem {
  id: string;
  srNo: number;
  itemCode?: string; // CSR / PWD / C&W Schedule of Rates reference, e.g., "CSR-2024 / Item #14"
  subHead?: string; // Sub-head grouping, e.g., "Sub-structure & Foundation", "Superstructure", "Roofing & RCC"
  itemName: string;
  itemDetails: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  amount: number;
  remarks: string;
  itemNameUrdu?: string;
  itemDetailsUrdu?: string;
  remarksUrdu?: string;
  itemNameSindhi?: string;
  itemDetailsSindhi?: string;
  remarksSindhi?: string;
}

export interface SchoolRequirementEstimate {
  id: string;
  estimateNo: string;
  title: string;
  sindhiTitle?: string;
  urduTitle?: string;
  schemeName?: string; // Official Scheme Name, e.g. "CONSTRUCTION OF 02 NEW CLASSROOMS & VERANDAH"
  language?: 'english' | 'urdu' | 'sindhi';
  category: EstimateCategory;
  department: string;
  addressedToTitle: string;
  addressedToOffice: string;
  dated: string;
  validityDays?: number;

  // Administrative & Location Details
  fundingSource?: string; // e.g., "SMC Annual Grant / ADP Scheme / Special Development Grant"
  locationDeh?: string;
  locationUnionCouncil?: string;
  coveredAreaSqFt?: number; // Total covered area (e.g. 1200 Sq.Ft)
  sanctionNo?: string; // Administrative Sanction / Ref No

  // Officers & Signatories
  preparedByName: string;
  preparedByDesignation: string;
  verifiedByName?: string;
  verifiedByDesignation?: string;
  subDivisionalOfficerName?: string;
  subDivisionalOfficerDesignation?: string;
  executiveEngineerName?: string;
  executiveEngineerDesignation?: string;
  approvedByName?: string;
  approvedByDesignation?: string;
  
  // Customization & Print Options
  showMonogram: boolean; // "school monogram ky sath aur bagir monogram ky bhi print ho saky"
  showSindhLogo: boolean;
  showDualLogos: boolean;
  logoSize: number;
  showWatermark: boolean;
  showItemCode?: boolean;
  showSubHeads?: boolean;
  showItemDetails: boolean;
  showUnitColumn: boolean;
  showRemarksColumn: boolean;
  showSignatures: boolean;
  showPreparedBy: boolean;
  showVerifiedBy: boolean;
  showCountersigned: boolean;
  showSiteCertificate?: boolean;
  showCostAnalysis?: boolean;
  paperOrientation: 'portrait' | 'landscape';
  fontSize: number;

  // Items & Financial Calculations
  items: EstimateItem[];
  subtotal: number;
  cartageAmount?: number; // Transportation to remote Thar/rural area
  taxOrContingencyPercent: number;
  taxOrContingencyAmount: number;
  taxOrContingencyLabel: string;
  grandTotal: number;
  grandTotalInWords: string;

  // Notes, Justification & Technical Site Certificate
  scopeOfWork?: string;
  justification?: string;
  urduJustification?: string;
  sindhiJustification?: string;
  siteCertificate?: string;
  urduSiteCertificate?: string;
  sindhiSiteCertificate?: string;
  notes: string[];
  urduNotes?: string[];
  sindhiNotes?: string[];

  // Metadata & Status
  createdAt: string;
  updatedAt: string;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Under Process' | 'Archived';
  outwardNo?: string;
}
