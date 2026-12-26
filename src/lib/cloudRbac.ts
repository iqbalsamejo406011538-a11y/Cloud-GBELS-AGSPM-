import { StaffPermissions, UserRole } from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'iqbalahmedsamejo2540@gmail.com';
export const SCHOOL_DOC_ID = 'main';

export const ADMIN_FULL_PERMISSIONS: StaffPermissions = {
  canViewAll: true,
  canAddEditStudents: true,
  canMarkAttendance: true,
  canEnterMarks: true,
  canGenerateCertificates: true,
  canUploadArchive: true,
  canManageOutward: true,
  canEditSettings: true,
  canDeleteRecords: true,
};

export const DEFAULT_TEACHER_PERMISSIONS: StaffPermissions = {
  canViewAll: true,
  canAddEditStudents: true,
  canMarkAttendance: true,
  canEnterMarks: true,
  canGenerateCertificates: false,
  canUploadArchive: false,
  canManageOutward: false,
  canEditSettings: false,
  canDeleteRecords: false,
};

export function isAdminRole(role?: UserRole | string | null): boolean {
  return role === 'admin';
}

export function isTeacherRole(role?: UserRole | string | null): boolean {
  return role === 'teacher_1' || role === 'teacher_2' || role === 'teacher_3' || role === 'teacher';
}

export function getRoleDisplayLabel(role?: UserRole | string | null): string {
  switch (role) {
    case 'admin':
      return 'Admin (School Head / Principal)';
    case 'teacher_1':
      return 'Teacher 1';
    case 'teacher_2':
      return 'Teacher 2';
    case 'teacher_3':
      return 'Teacher 3';
    case 'teacher':
      return 'Teacher';
    case 'user':
      return 'Staff User';
    default:
      return 'Unauthorized';
  }
}

export function resolveEffectivePermissions(
  role?: UserRole | string | null,
  explicit?: Partial<StaffPermissions> | null
): StaffPermissions {
  if (role === 'admin') {
    return { ...ADMIN_FULL_PERMISSIONS };
  }
  return {
    canViewAll: explicit?.canViewAll ?? DEFAULT_TEACHER_PERMISSIONS.canViewAll,
    canAddEditStudents: explicit?.canAddEditStudents ?? DEFAULT_TEACHER_PERMISSIONS.canAddEditStudents,
    canMarkAttendance: explicit?.canMarkAttendance ?? DEFAULT_TEACHER_PERMISSIONS.canMarkAttendance,
    canEnterMarks: explicit?.canEnterMarks ?? DEFAULT_TEACHER_PERMISSIONS.canEnterMarks,
    canGenerateCertificates: explicit?.canGenerateCertificates ?? DEFAULT_TEACHER_PERMISSIONS.canGenerateCertificates,
    canUploadArchive: explicit?.canUploadArchive ?? DEFAULT_TEACHER_PERMISSIONS.canUploadArchive,
    canManageOutward: explicit?.canManageOutward ?? DEFAULT_TEACHER_PERMISSIONS.canManageOutward,
    canEditSettings: explicit?.canEditSettings ?? false,
    canDeleteRecords: explicit?.canDeleteRecords ?? false,
  };
}

export const PERMISSION_LABELS: Array<{
  key: keyof StaffPermissions;
  label: string;
  description: string;
  sensitive?: boolean;
}> = [
  {
    key: 'canViewAll',
    label: 'View School Records',
    description: 'Read shared students, attendance, results, certificates, and archive.',
  },
  {
    key: 'canMarkAttendance',
    label: 'Mark Attendance & Leaves',
    description: 'Record student and staff daily attendance.',
  },
  {
    key: 'canEnterMarks',
    label: 'Marks, OMR & Question Bank',
    description: 'Enter exam marks, MCQ sheets, OMR evaluations, and question bank items.',
  },
  {
    key: 'canAddEditStudents',
    label: 'Add / Edit Student Admissions',
    description: 'Add new student admissions and update student profiles.',
  },
  {
    key: 'canGenerateCertificates',
    label: 'Generate Certificates',
    description: 'Issue Leaving, Character, Provisional, and Bonafide certificates.',
  },
  {
    key: 'canUploadArchive',
    label: 'Upload to Digital Archive',
    description: 'Save scanned files and printable records to the shared archive vault.',
  },
  {
    key: 'canManageOutward',
    label: 'Outward Dak & Office Letters',
    description: 'Create official dispatch register entries and office letters.',
  },
  {
    key: 'canEditSettings',
    label: 'Modify School Settings',
    description: 'Allow changing institutional profile, school location, or SMS settings.',
    sensitive: true,
  },
  {
    key: 'canDeleteRecords',
    label: 'Delete School Records',
    description: 'Allow deleting student, marks, or archive documents.',
    sensitive: true,
  },
];

export const DEFAULT_TEACHER_SLOT_PRESETS = [
  {
    slotId: 'slot-teacher-1',
    role: 'teacher_1' as const,
    displayRoleLabel: 'Teacher 1',
    defaultName: 'Teacher 1',
    defaultDesignation: 'PST / JEST',
  },
  {
    slotId: 'slot-teacher-2',
    role: 'teacher_2' as const,
    displayRoleLabel: 'Teacher 2',
    defaultName: 'Teacher 2',
    defaultDesignation: 'PST / JEST',
  },
  {
    slotId: 'slot-teacher-3',
    role: 'teacher_3' as const,
    displayRoleLabel: 'Teacher 3',
    defaultName: 'Teacher 3',
    defaultDesignation: 'PST / JEST',
  },
];
