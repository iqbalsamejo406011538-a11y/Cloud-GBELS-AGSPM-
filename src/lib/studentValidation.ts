import { Student } from '../types';

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  reason?: 'grNo' | 'bForm' | 'nameFather' | 'id';
  description?: string;
  sindhiDescription?: string;
  matchedStudent?: Student;
}

/**
 * Normalizes text for comparison (trimmed, lowercased, single spaces).
 */
export function normalizeText(str?: string): string {
  if (!str) return '';
  return str.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Normalizes G.R. Number by removing 'GR-', 'GR #', leading zeros, and whitespace.
 * e.g., "GR-1045", "gr-1045", "1045", "  1045 " -> "1045"
 */
export function normalizeGrNo(gr?: string): string {
  if (!gr) return '';
  const cleaned = gr.trim().toLowerCase().replace(/^gr[\s\-_#:]*/, '');
  return cleaned;
}

/**
 * Normalizes B-Form / CNIC number by stripping non-numeric characters.
 * Returns empty string if the number is just a template/prefix (e.g. < 9 digits).
 */
export function normalizeBForm(bForm?: string): string {
  if (!bForm) return '';
  const digits = bForm.replace(/\D/g, '');
  // Pakistani B-Form / CNIC is 13 digits. Ignore if fewer than 9 digits (likely placeholder like "43203-")
  if (digits.length < 9) return '';
  return digits;
}

/**
 * Checks if a candidate student is a duplicate of any existing student.
 * 
 * Criteria for duplication:
 * 1. Matching G.R. Number (Strictly unique in General Register)
 * 2. Matching B-Form / CRC Number (NADRA ID)
 * 3. Matching Pupil Name + Father Name (Exact name match)
 */
export function findDuplicateStudent(
  candidate: Partial<Student>,
  existingStudents: Student[],
  excludeStudentId?: string
): DuplicateCheckResult {
  if (!candidate || existingStudents.length === 0) {
    return { isDuplicate: false };
  }

  const candidateGr = normalizeGrNo(candidate.grNo);
  const candidateBForm = normalizeBForm(candidate.bFormNo);
  const candidateName = normalizeText(candidate.name);
  const candidateFather = normalizeText(candidate.fatherName);

  for (const existing of existingStudents) {
    // Skip if comparing against the same student being edited
    if (excludeStudentId && existing.id === excludeStudentId) {
      continue;
    }
    if (candidate.id && existing.id === candidate.id) {
      continue;
    }

    // 1. Check G.R. Number Match
    if (candidateGr && normalizeGrNo(existing.grNo) === candidateGr) {
      return {
        isDuplicate: true,
        reason: 'grNo',
        description: `G.R. No. "${candidate.grNo}" is already assigned to "${existing.name}" S/O "${existing.fatherName}" (${existing.currentClass}).`,
        sindhiDescription: `جنرل رجسٽر نمبر (GR-${candidate.grNo}) اڳ ۾ ئي شاگرد "${existing.name}" ولد "${existing.fatherName}" جي نالي تي درج آهي.`,
        matchedStudent: existing
      };
    }

    // 2. Check B-Form / CRC Number Match (if valid)
    if (candidateBForm && normalizeBForm(existing.bFormNo) === candidateBForm) {
      return {
        isDuplicate: true,
        reason: 'bForm',
        description: `B-Form / CRC No. "${candidate.bFormNo}" already belongs to registered student "${existing.name}" S/O "${existing.fatherName}" (GR-${existing.grNo}).`,
        sindhiDescription: `بي فارم / سي آر سي نمبر اڳ ۾ ئي رجسٽر ٿيل شاگرد "${existing.name}" ولد "${existing.fatherName}" (GR-${existing.grNo}) جو آهي.`,
        matchedStudent: existing
      };
    }

    // 3. Check Name + Father Name Match
    if (
      candidateName &&
      candidateFather &&
      candidateName.length >= 3 &&
      candidateFather.length >= 3 &&
      normalizeText(existing.name) === candidateName &&
      normalizeText(existing.fatherName) === candidateFather
    ) {
      return {
        isDuplicate: true,
        reason: 'nameFather',
        description: `Student "${existing.name}" S/O "${existing.fatherName}" is already admitted with GR-${existing.grNo} in ${existing.currentClass}.`,
        sindhiDescription: `شاگرد "${existing.name}" ولد "${existing.fatherName}" اڳ ۾ ئي ${existing.currentClass} ۾ GR-${existing.grNo} سان داخل ٿيل آهي.`,
        matchedStudent: existing
      };
    }
  }

  return { isDuplicate: false };
}

/**
 * Deduplicates an incoming list of students against existing database records
 * as well as against intra-batch duplicates.
 */
export function filterDuplicateStudents(
  candidates: Student[],
  existingStudents: Student[]
): {
  uniqueStudents: Student[];
  duplicates: { candidate: Student; reason: string; matchedWith: Student }[];
  summary: { total: number; added: number; skipped: number };
} {
  const uniqueStudents: Student[] = [];
  const duplicates: { candidate: Student; reason: string; matchedWith: Student }[] = [];
  const currentPool = [...existingStudents];

  for (const candidate of candidates) {
    const dupCheck = findDuplicateStudent(candidate, currentPool);
    if (dupCheck.isDuplicate && dupCheck.matchedStudent) {
      duplicates.push({
        candidate,
        reason: dupCheck.description || 'Duplicate student record',
        matchedWith: dupCheck.matchedStudent
      });
    } else {
      uniqueStudents.push(candidate);
      currentPool.push(candidate); // Add to pool to avoid intra-batch duplicates
    }
  }

  return {
    uniqueStudents,
    duplicates,
    summary: {
      total: candidates.length,
      added: uniqueStudents.length,
      skipped: duplicates.length
    }
  };
}
