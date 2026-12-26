import { QRCodeSVG } from 'qrcode.react';
import React, { useState, useMemo } from 'react';
import {
  Award,
  FileCheck,
  Printer,
  Search,
  CheckCircle2,
  Calendar,
  Sparkles,
  QrCode,
  ShieldCheck,
  Building,
  Trash2,
  Users,
  CheckSquare,
  Square,
  Filter,
  Layers,
  FileText,
  Archive
} from 'lucide-react';
import { Student, CertificateRecord, CertificateType, InstitutionalSettings, StudentClass, OutwardDakRecord, StudentStatus, DigitalArchiveEntry } from '../types';
import { triggerPrint, numberToWords, ALL_CLASSES, generateFullOutwardNo, generateOutwardNumber, extractYearFromDate, getCategoryPrefixCode } from '../lib/utils';
import { captureToPdf, captureElementToPdf } from '../lib/pdf-utils';
import { createArchiveEntry } from '../lib/archiveService';
import { SchoolLogo } from '../components/SchoolLogo';
import { SindhGovLogo } from '../components/SindhGovLogo';
import { BoardWatermark } from '../components/BoardWatermark';
import { DraggableSignatureStampOverlay } from '../components/DraggableSignatureStampOverlay';
import { CertificateBorder } from '../components/CertificateBorder';
import { CertificateGoldSeal } from '../components/CertificateGoldSeal';

interface CertificateCenterViewProps {
  students: Student[];
  certificates: CertificateRecord[];
  onSaveCertificates: (certificates: CertificateRecord[]) => void;
  onSaveStudents?: (students: Student[]) => void;
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entries: DigitalArchiveEntry | DigitalArchiveEntry[]) => void;
  archive?: DigitalArchiveEntry[];
  settings: InstitutionalSettings;
  onIssueOutward?: (data: Partial<OutwardDakRecord>) => OutwardDakRecord;
  onBatchIssueOutward?: (data: Partial<OutwardDakRecord>[]) => OutwardDakRecord[];
  outwardRecords?: OutwardDakRecord[];
}

export const CertificateCenterView: React.FC<CertificateCenterViewProps> = ({
  students,
  certificates,
  onSaveCertificates,
  onSaveStudents,
  onSaveArchive,
  onAutoArchive,
  archive = [],
  settings,
  onIssueOutward,
  onBatchIssueOutward,
  outwardRecords = []
}) => {
  // Mode: Single vs Bulk Class
  const [issuanceMode, setIssuanceMode] = useState<'single' | 'bulk'>('single');
  const [manualCertHeight, setManualCertHeight] = useState<number>(265); // mm
  const [manualCertWidth, setManualCertWidth] = useState<number>(210); // mm

  // Single Student State
  const [certType, setCertType] = useState<CertificateType>('School Leaving Certificate');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [issueDate, setIssueDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isAutoDate, setIsAutoDate] = useState<boolean>(true);
  const [conduct, setConduct] = useState<string>('Very Good & Exemplary');
  const [reasonForLeaving, setReasonForLeaving] = useState<string>('Passed Class 8 Annual Examination / Higher Education');
  const [remarks, setRemarks] = useState<string>('All school dues cleared. Dakhil Kharij record verified.');
  const [ageCertIssueDateMode, setAgeCertIssueDateMode] = useState<'admission' | 'current'>('current');
  const [parentNameConfirming, setParentNameConfirming] = useState<string>('');
  
  // Age Certificate Birth Verification Authority Configuration
  const [includeBirthVerificationClause, setIncludeBirthVerificationClause] = useState<boolean>(true);
  const [birthVerificationChoice, setBirthVerificationChoice] = useState<string>('union_council');
  const [customBirthVerificationText, setCustomBirthVerificationText] = useState<string>(
    ', as per the official Birth Certificate issued by the Union Council.'
  );

  const [singleAdmissionYearFilter, setSingleAdmissionYearFilter] = useState<string>('all');
  const [singleClassFilter, setSingleClassFilter] = useState<string>('all');
  
  // Custom Certificate Content Editing State
  const [isContentEditorOpen, setIsContentEditorOpen] = useState<boolean>(false);
  const [customCertTitle, setCustomCertTitle] = useState<string>('');
  const [customOpeningText, setCustomOpeningText] = useState<string>('This is to solemnly certify that');
  const [customBonafideText, setCustomBonafideText] = useState<string>('was a bonafide student of this institution.');
  const [customDuesText, setCustomDuesText] = useState<string>('All school dues have been cleared up to date. The student bears a good moral character.');
  const [customClosingText, setCustomClosingText] = useState<string>('We wish every success in future educational pursuits and career endeavors.');
  const [customRemarks, setCustomRemarks] = useState<string>('');
  const [customSignatoryName, setCustomSignatoryName] = useState<string>(settings.headmasterName);
  const [customSignatoryDesignation, setCustomSignatoryDesignation] = useState<string>(settings.headmasterDesignation);
  const [customVerifierTitle, setCustomVerifierTitle] = useState<string>('Class Teacher / Incharge');
  const [studentOverrides, setStudentOverrides] = useState<Record<string, Partial<Student>>>({});

  // Layout & Emblem Configuration State
  const [showSindhLogoInCert, setShowSindhLogoInCert] = useState<boolean>(true);
  const [certLogoSize, setCertLogoSize] = useState<number>(92);

  // HM Letter Style Bottom QR Code Line Position (Up / Down offset in pixels)
  const [showBottomQrLine, setShowBottomQrLine] = useState<boolean>(true);
  const [bottomQrOffsetY, setBottomQrOffsetY] = useState<number>(0);

  // Reset certificate wording to default
  const handleResetCertificateContent = () => {
    if (window.confirm('Reset certificate text, paragraphs and signatories to standard institutional defaults? (ڇا اوهان سموري عبارت اصل سرڪاري ڊفالٽ تي ريسيٽ ڪرڻ چاهيو ٿا؟)')) {
      setCustomCertTitle('');
      setCustomOpeningText('This is to solemnly certify that');
      setCustomBonafideText('was a bonafide student of this institution.');
      setConduct('Very Good & Exemplary');
      setReasonForLeaving('Passed Class 8 Annual Examination / Higher Education');
      setCustomDuesText('All school dues have been cleared up to date. The student bears a good moral character.');
      setCustomClosingText('We wish every success in future educational pursuits and career endeavors.');
      setCustomRemarks('');
      setCustomSignatoryName(settings.headmasterName);
      setCustomSignatoryDesignation(settings.headmasterDesignation);
      setCustomVerifierTitle('Class Teacher / Incharge');
      setIncludeBirthVerificationClause(true);
      setBirthVerificationChoice('union_council');
      setCustomBirthVerificationText(', as per the official Birth Certificate issued by the Union Council.');
      setBottomQrOffsetY(0);
      setShowBottomQrLine(true);
      setStudentOverrides({});
    }
  };
  
  // Archiving states
  const [isArchiving, setIsArchiving] = useState(false);
  const [isBatchArchiving, setIsBatchArchiving] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; studentName: string; percent: number }>({
    current: 0,
    total: 0,
    studentName: '',
    percent: 0
  });

  // Bulk Mode State
  const [bulkAdmissionYearFilter, setBulkAdmissionYearFilter] = useState<string>('all');
  const [bulkClassFilter, setBulkClassFilter] = useState<string>('Class 8');
  const [bulkStatusFilter, setBulkStatusFilter] = useState<string>('all');
  const [bulkSearch, setBulkSearch] = useState<string>('');
  const [bulkCustomDates, setBulkCustomDates] = useState<Record<string, string>>({});
  const [isDuplicateCopyMarked, setIsDuplicateCopyMarked] = useState<boolean>(false);
  const [bulkDuplicateMap, setBulkDuplicateMap] = useState<Record<string, boolean>>({});
  const [selectedBulkStudentIds, setSelectedBulkStudentIds] = useState<Set<string>>(() => {
    const initClassStudents = students.filter(s => s.currentClass === 'Class 8');
    return new Set(initClassStudents.map(s => s.id));
  });

  const handleToggleBulkStudentDuplicate = (studentId: string) => {
    setBulkDuplicateMap(prev => {
      const current = prev[studentId] !== undefined ? prev[studentId] : isDuplicateCopyMarked;
      return {
        ...prev,
        [studentId]: !current
      };
    });
  };

  const getStudentEffectiveIssueDate = (std: Student): string => {
    if (bulkCustomDates[std.id]) {
      return bulkCustomDates[std.id];
    }
    if (certType === 'Age Certificate' && ageCertIssueDateMode === 'admission' && std.admissionDate) {
      return std.admissionDate;
    }
    return issueDate;
  };

  const handleSetStudentDate = (studentId: string, newDate: string) => {
    setBulkCustomDates(prev => ({
      ...prev,
      [studentId]: newDate
    }));
  };

  const handleResetStudentDate = (studentId: string) => {
    setBulkCustomDates(prev => {
      const copy = { ...prev };
      delete copy[studentId];
      return copy;
    });
  };

  const singleStudent = students.find(s => s.id === selectedStudentId) || students[0];

  const availableAdmissionYears = useMemo(() => {
    const years = new Set<string>();
    students.forEach(s => {
      if (s.admissionDate) {
        const year = s.admissionDate.split('-')[0];
        if (year && year.length === 4) {
          years.add(year);
        }
      }
    });
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [students]);

  const filteredSingleStudents = useMemo(() => {
    return students.filter(s => {
      let matchesYear = true;
      if (singleAdmissionYearFilter !== 'all') {
        const year = s.admissionDate?.split('-')[0];
        matchesYear = year === singleAdmissionYearFilter;
      }
      let matchesClass = true;
      if (singleClassFilter !== 'all') {
        matchesClass = s.currentClass === singleClassFilter;
      }
      return matchesYear && matchesClass;
    });
  }, [students, singleAdmissionYearFilter, singleClassFilter]);

  React.useEffect(() => {
    if (issuanceMode === 'single') {
      if (filteredSingleStudents.length > 0 && !filteredSingleStudents.find(s => s.id === selectedStudentId)) {
        setSelectedStudentId(filteredSingleStudents[0].id);
      } else if (filteredSingleStudents.length === 0) {
        setSelectedStudentId('');
      }
    }
  }, [filteredSingleStudents, issuanceMode]);

  // Filtered students for bulk mode, sorted strictly by Date of Issue chronological order (earliest first), then GR No
  const filteredBulkStudents = useMemo(() => {
    const list = students.filter(s => {
      let matchesYear = true;
      if (bulkAdmissionYearFilter !== 'all') {
        const year = s.admissionDate?.split('-')[0];
        matchesYear = year === bulkAdmissionYearFilter;
      }
      const matchesClass = bulkClassFilter === 'all' || s.currentClass === bulkClassFilter;
      const matchesStatus = bulkStatusFilter === 'all' || s.status === bulkStatusFilter;
      const matchesSearch = !bulkSearch ||
        s.name.toLowerCase().includes(bulkSearch.toLowerCase()) ||
        s.fatherName.toLowerCase().includes(bulkSearch.toLowerCase()) ||
        s.grNo.toLowerCase().includes(bulkSearch.toLowerCase());
      return matchesYear && matchesClass && matchesStatus && matchesSearch;
    });

    return list.sort((a, b) => {
      const dateA = getStudentEffectiveIssueDate(a);
      const dateB = getStudentEffectiveIssueDate(b);
      if (dateA !== dateB) return dateA.localeCompare(dateB);
      const grA = parseInt(a.grNo.replace(/\D/g, ''), 10) || 0;
      const grB = parseInt(b.grNo.replace(/\D/g, ''), 10) || 0;
      return grA - grB;
    });
  }, [students, bulkAdmissionYearFilter, bulkClassFilter, bulkStatusFilter, bulkSearch, bulkCustomDates, certType, ageCertIssueDateMode, issueDate]);

  const toggleSelectAllBulk = () => {
    if (selectedBulkStudentIds.size === filteredBulkStudents.length) {
      setSelectedBulkStudentIds(new Set());
    } else {
      setSelectedBulkStudentIds(new Set(filteredBulkStudents.map(s => s.id)));
    }
  };

  const toggleSelectStudent = (id: string) => {
    const next = new Set(selectedBulkStudentIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedBulkStudentIds(next);
  };

  // Selected students list to display in bulk mode, sorted strictly by chronological Date of Issue (earliest first)
  const bulkSelectedStudents = useMemo(() => {
    const list = students.filter(s => selectedBulkStudentIds.has(s.id));
    return list.sort((a, b) => {
      const dateA = getStudentEffectiveIssueDate(a);
      const dateB = getStudentEffectiveIssueDate(b);
      // 1. Sort strictly by Date of Issue chronological order (earliest date first)
      if (dateA !== dateB) {
        return dateA.localeCompare(dateB);
      }
      // 2. Tie-breaker: Numeric GR Number
      const grA = parseInt(a.grNo.replace(/\D/g, ''), 10) || 0;
      const grB = parseInt(b.grNo.replace(/\D/g, ''), 10) || 0;
      if (grA !== grB) {
        return grA - grB;
      }
      return a.name.localeCompare(b.name);
    });
  }, [students, selectedBulkStudentIds, bulkCustomDates, certType, ageCertIssueDateMode, issueDate]);

  const calculateAge = (dob: string, targetDate: string) => {
    if (!dob || !targetDate) return { figures: '', words: '' };
    const d1 = new Date(dob);
    const d2 = new Date(targetDate);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return { figures: '', words: '' };
    
    let years = d2.getFullYear() - d1.getFullYear();
    let months = d2.getMonth() - d1.getMonth();
    let days = d2.getDate() - d1.getDate();
    
    if (days < 0) {
      months -= 1;
      days += new Date(d2.getFullYear(), d2.getMonth(), 0).getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    
    const figures = `${years} Years, ${months} Months, ${days} Days`;
    const words = `${numberToWords(years)} Years, ${numberToWords(months)} Months, and ${numberToWords(days)} Days`;
    return { figures, words };
  };

  const formatDateToEnglishWords = (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const day = date.getDate();
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    return `${numberToWords(day)} of ${month}, ${numberToWords(year)}`;
  };

  const currentYear = new Date().toISOString().split('-')[0];

  // Age Certificate Verification Authorities & Wording Presets
  const birthVerificationOptions = useMemo(() => [
    {
      id: 'union_council',
      label: '🏛️ Union Council (Official Birth Certificate)',
      labelSd: 'يونين ڪائونسل سرڪاري برٿ سرٽيفڪيٽ',
      text: ', as per the official Birth Certificate issued by the Union Council.'
    },
    ...(settings.unionCouncil && settings.unionCouncil.trim() ? [{
      id: 'union_council_named',
      label: `🏛️ Union Council ${settings.unionCouncil.trim()} (خاص يونين ڪائونسل)`,
      labelSd: `يونين ڪائونسل ${settings.unionCouncil.trim()} جي سرڪاري ڄم سند`,
      text: `, as per the official Birth Certificate issued by Union Council ${settings.unionCouncil.trim()}.`
    }] : []),
    {
      id: 'nadra_bform',
      label: '🪪 NADRA Form-B / Child Registration Certificate (CRC)',
      labelSd: 'نادرا ب فارم / چائلڊ رجسٽريشن سرٽيفڪيٽ',
      text: ', as per the NADRA Form-B / Child Registration Certificate (CRC).'
    },
    {
      id: 'nadra_birth',
      label: '📄 NADRA Computerized Birth Certificate',
      labelSd: 'نادرا ڪمپيوٽرائيزڊ برٿ سرٽيفڪيٽ',
      text: ', as per the official computerized Birth Certificate issued by NADRA.'
    },
    {
      id: 'hospital',
      label: '🏥 Hospital / Health Authority Certificate',
      labelSd: 'اسپتال / ميڊيڪل هيلٿ سينٽر جي برٿ سلپ',
      text: ', as per the official Birth Certificate issued by the Hospital / Health Authority.'
    },
    {
      id: 'parent_affidavit',
      label: '✍️ Parent Affidavit / Sworn Declaration',
      labelSd: 'والد جو حلفي اقرار نامو / بيان',
      text: ', as per the sworn affidavit and solemn declaration of Parent / Guardian.'
    },
    {
      id: 'school_record',
      label: '📚 School Admission Register / General Register (G.R)',
      labelSd: 'اسڪول داخلا رجسٽر ۽ جي آر رڪارڊ مطابق',
      text: ', as per the General Register (G.R) and Admission Record.'
    },
    {
      id: 'none',
      label: '❌ Do Not Include / Omit Line Completely (سٽ مڪمل ختم ڪريو)',
      labelSd: 'ڪابه لکڻي نه هجي - هيءَ سٽ سرٽيفڪيٽ تان هٽايو',
      text: ''
    },
    {
      id: 'custom',
      label: '✏️ Custom Authority Wording (دستي مرضيءَ سان عبارت لکو)',
      labelSd: 'پنهنجي پسند جو فقرو هٿ سان لکو',
      text: ''
    }
  ], [settings.unionCouncil]);

  const getEffectiveBirthVerificationClause = (): string => {
    if (!includeBirthVerificationClause || birthVerificationChoice === 'none') {
      return '.';
    }
    let text = '';
    if (birthVerificationChoice === 'custom') {
      text = customBirthVerificationText.trim();
    } else {
      const match = birthVerificationOptions.find(o => o.id === birthVerificationChoice);
      text = match ? match.text.trim() : ', as per the official Birth Certificate issued by the Union Council.';
    }
    if (!text) return '.';
    if (!text.startsWith(',') && !text.startsWith('.')) {
      text = ', ' + text;
    }
    if (!text.endsWith('.')) {
      text = text + '.';
    }
    return text;
  };

  // Memoized sequential outward certificate numbers mapping for all bulk-selected students
  // Strictly ordered by chronological date of issue (earliest issue date receives the first series number)
  const assignedBulkCertMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!bulkSelectedStudents || bulkSelectedStudents.length === 0) return map;

    const schoolPrefix = settings.schoolPrefix || 'GBELS';

    // Group students by target year of their effective issue date
    const studentsByYear = new Map<number, Student[]>();
    bulkSelectedStudents.forEach(std => {
      const date = getStudentEffectiveIssueDate(std);
      const yr = extractYearFromDate(date);
      if (!studentsByYear.has(yr)) {
        studentsByYear.set(yr, []);
      }
      studentsByYear.get(yr)!.push(std);
    });

    const targetCatCode = getCategoryPrefixCode(certType);

    // Process each year group
    studentsByYear.forEach((yearStudents, targetYear) => {
      // 1. Gather all existing sequence numbers in this year across outwardRecords AND certificates for THIS specific certificate category
      const existingSeqs = new Set<number>();

      (outwardRecords || []).forEach(r => {
        const rCat = r.category || '';
        const rNo = (r.dispatchNo || r.outwardNo || '').toUpperCase();
        const rCatCode = getCategoryPrefixCode(rCat);
        const isSameCat = rCatCode === targetCatCode || rNo.includes(`/${targetCatCode}/`);
        const recYear = extractYearFromDate(r.dispatchDate || r.date || r.createdAt);
        const isTargetYear = recYear === targetYear || rNo.includes(`/${targetYear}/`);

        if (isSameCat && isTargetYear) {
          const parts = rNo.split(/[\/\-_]/);
          const lastPart = parseInt(parts[parts.length - 1], 10);
          if (!isNaN(lastPart) && lastPart > 0) {
            existingSeqs.add(lastPart);
          }
        }
      });

      (certificates || []).forEach(c => {
        const cType = c.type || '';
        const cNo = (c.certificateNo || '').toUpperCase();
        const cCatCode = getCategoryPrefixCode(cType);
        const cYear = extractYearFromDate(c.issueDate);
        const isSameCat = cCatCode === targetCatCode || cNo.includes(`/${targetCatCode}/`);
        const isTargetYear = cYear === targetYear || cNo.includes(`/${targetYear}/`);
        if (isSameCat && isTargetYear) {
          const parts = cNo.split(/[\/\-_]/);
          const lastPart = parseInt(parts[parts.length - 1], 10);
          if (!isNaN(lastPart) && lastPart > 0) {
            existingSeqs.add(lastPart);
          }
        }
      });

      let nextAvailableSeq = 1;
      while (existingSeqs.has(nextAvailableSeq)) {
        nextAvailableSeq++;
      }

      // Sort students in this year group strictly by date of issue ascending (earliest first), then GR number
      const sortedYearStudents = [...yearStudents].sort((a, b) => {
        const dateA = getStudentEffectiveIssueDate(a);
        const dateB = getStudentEffectiveIssueDate(b);
        if (dateA !== dateB) return dateA.localeCompare(dateB);
        const grA = parseInt(a.grNo.replace(/\D/g, ''), 10) || 0;
        const grB = parseInt(b.grNo.replace(/\D/g, ''), 10) || 0;
        return grA - grB;
      });

      // 2. Assign strictly continuous sequential numbers to students in chronological order
      sortedYearStudents.forEach((std) => {
        const existing = certificates.find(c => c.studentId === std.id && c.type === certType);
        if (existing && existing.certificateNo) {
          map.set(std.id, existing.certificateNo);
        } else {
          const seqStr = nextAvailableSeq < 10 ? `0${nextAvailableSeq}` : `${nextAvailableSeq}`;
          const generatedNo = `${schoolPrefix}/${targetCatCode}/${targetYear}/${seqStr}`;
          map.set(std.id, generatedNo);
          existingSeqs.add(nextAvailableSeq);
          nextAvailableSeq++;
          while (existingSeqs.has(nextAvailableSeq)) {
            nextAvailableSeq++;
          }
        }
      });
    });

    return map;
  }, [bulkSelectedStudents, certificates, outwardRecords, certType, bulkCustomDates, ageCertIssueDateMode, issueDate, settings.schoolPrefix]);

  // Helper to compute sequential outward number based on issue date and year
  const getAssignedCertNo = (studentItem: Student, index: number = 0): string => {
    if (issuanceMode === 'bulk' && assignedBulkCertMap.has(studentItem.id)) {
      return assignedBulkCertMap.get(studentItem.id)!;
    }

    // 1. Check if an issued certificate already exists for this student and type
    const existing = certificates.find(c => c.studentId === studentItem.id && c.type === certType);
    if (existing && existing.certificateNo) {
      return existing.certificateNo;
    }

    // 2. Derive date and year
    const finalDate = getStudentEffectiveIssueDate(studentItem);
    const targetYear = extractYearFromDate(finalDate);
    const schoolPrefix = settings.schoolPrefix || 'GBELS';
    const targetCatCode = getCategoryPrefixCode(certType);

    // 3. Find next available outward sequence for this specific certificate category in targetYear
    const startSeqStr = generateOutwardNumber(outwardRecords || [], certType, finalDate);
    let baseSeq = parseInt(startSeqStr, 10) || 1;

    // Compare with existing certificates of the SAME category in that year so numbers never collide
    const existingCertsInYearAndCat = certificates.filter(c => {
      const cCatCode = getCategoryPrefixCode(c.type);
      const cYear = extractYearFromDate(c.issueDate);
      return cCatCode === targetCatCode && (cYear === targetYear || (c.certificateNo && c.certificateNo.includes(targetYear)));
    });

    const certMaxNum = existingCertsInYearAndCat.reduce((max, c) => {
      const parts = (c.certificateNo || '').split(/[\/\-_]/);
      const last = parseInt(parts[parts.length - 1], 10);
      return !isNaN(last) && last > max ? last : max;
    }, 0);

    if (certMaxNum >= baseSeq) {
      baseSeq = certMaxNum + 1;
    }

    const currentSeq = baseSeq + index;
    const seqStr = currentSeq < 10 ? `0${currentSeq}` : `${currentSeq}`;
    return `${schoolPrefix}/${targetCatCode}/${targetYear}/${seqStr}`;
  };

  const handleIssueSingleCertificate = () => {
    if (!singleStudent) return;
    performIssueSingle();
    alert(`Certificate for ${singleStudent.name} (GR-${singleStudent.grNo}) successfully issued and recorded in Outward Register!`);
  };

  const performIssueSingle = () => {
    if (!singleStudent) return null;

    const certNumber = getAssignedCertNo(singleStudent, 0);

    const newCert: CertificateRecord = {
      id: `cert-${Date.now()}-${singleStudent.id}`,
      certificateNo: certNumber,
      type: certType,
      studentId: singleStudent.id,
      studentName: singleStudent.name,
      fatherName: singleStudent.fatherName,
      grNo: singleStudent.grNo,
      issueDate: issueDate,
      reasonForLeaving: reasonForLeaving,
      conduct: conduct,
      remarks: remarks,
      issuedBy: settings.headmasterName
    };

    onSaveCertificates([newCert, ...certificates]);
    if (onSaveStudents && certType === 'School Leaving Certificate') {
      const updatedStudents = students.map(s => s.id === singleStudent.id ? {
        ...s,
        status: 'Transferred' as StudentStatus,
        dateOfLeaving: issueDate,
        reasonOfLeaving: reasonForLeaving || `${certType} Issued`,
        remarks: `${certType} Issued - Ref: ${certNumber}`
      } : s);
      onSaveStudents(updatedStudents);
    }
    if (onIssueOutward) {
      onIssueOutward({
        dispatchNo: certNumber,
        outwardNo: certNumber,
        dispatchDate: issueDate,
        date: issueDate,
        recipient: `${singleStudent.name} (S/o ${singleStudent.fatherName}) - Class ${singleStudent.currentClass} (GR-${singleStudent.grNo})`,
        subject: `Issuance of ${certType} - Ref No: ${certNumber}`,
        category: 'Certificate Issuance',
        dispatchedBy: settings.headmasterName,
        remarks: `Auto-recorded from Certificate Center. Student GR: ${singleStudent.grNo}`
      });
    }

    // Auto save to Digital Archive Vault
    setTimeout(() => {
      const el = document.getElementById(`certificate-canvas-${singleStudent.id}`) || document.getElementById('certificate-preview-canvas');
      const htmlContent = el ? el.outerHTML : '';
      const archiveEntry = createArchiveEntry({
        title: `${certType}: ${singleStudent.name} (GR-${singleStudent.grNo})`,
        category: 'Certificate',
        fileName: `${singleStudent.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_GR${singleStudent.grNo}_${certType.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`,
        htmlContent,
        metadata: {
          studentId: singleStudent.id,
          studentName: singleStudent.name,
          grNo: singleStudent.grNo,
          refNo: certNumber,
          certificateType: certType,
          class: singleStudent.currentClass,
          date: issueDate,
          academicYear: settings.currentAcademicYear
        }
      });
      if (onAutoArchive) {
        onAutoArchive(archiveEntry);
      } else if (onSaveArchive) {
        onSaveArchive([archiveEntry, ...(archive || [])]);
      }
    }, 150);

    return newCert;
  };

  const handleArchiveSingle = async (printAfter = false) => {
    if (!singleStudent) return;
    
    setIsArchiving(true);
    // 1. Issue the certificate record
    const newCert = performIssueSingle();
    const certNum = newCert?.certificateNo || getAssignedCertNo(singleStudent, 0);
    
    // 2. Capture element to PDF
    setTimeout(async () => {
      const el = document.getElementById(`certificate-canvas-${singleStudent.id}`) || document.getElementById('certificate-preview-canvas');
      if (!el) {
        setIsArchiving(false);
        alert('Could not locate the certificate canvas for archiving.');
        return;
      }

      const entry = await captureElementToPdf(
        el,
        `${singleStudent.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_GR${singleStudent.grNo}_${certType.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
        `${certType}: ${singleStudent.name} (GR-${singleStudent.grNo})`,
        'Certificate',
        {
          studentId: singleStudent.id,
          studentName: singleStudent.name,
          grNo: singleStudent.grNo,
          refNo: certNum,
          academicYear: settings.currentAcademicYear
        }
      );

      if (entry) {
        if (onAutoArchive) {
          onAutoArchive(entry);
        } else if (onSaveArchive) {
          onSaveArchive([entry, ...archive]);
        }
        if (!printAfter) {
          alert(`✅ Success! Certificate for ${singleStudent.name} is digitally archived in the Vault.`);
        }
      }
      
      setIsArchiving(false);
      if (printAfter) {
        triggerPrint();
      }
    }, 400);
  };

  const handleArchiveBulkCertificates = async (printAfter: boolean = false) => {
    if (bulkSelectedStudents.length === 0) {
      alert('Please select at least one student from the list to archive certificates.');
      return;
    }

    // Issue all certificates with sequential outward series and save to vault
    handleIssueBulkCertificates(printAfter);
  };

  const handleIssueBulkCertificates = (printAfter: any = false) => {
    const shouldPrint = typeof printAfter === 'boolean' ? printAfter : false;

    if (bulkSelectedStudents.length === 0) {
      alert('Please select at least one student to issue certificates.');
      return;
    }

    const newCerts: CertificateRecord[] = [];
    const newOutwardRecords: Partial<OutwardDakRecord>[] = [];
    const newArchiveEntries: DigitalArchiveEntry[] = [];

    bulkSelectedStudents.forEach((std, idx) => {
      const finalIssueDate = getStudentEffectiveIssueDate(std);
      const certNo = assignedBulkCertMap.get(std.id) || getAssignedCertNo(std, idx);

      const existing = certificates.find(c => c.studentId === std.id && c.type === certType);
      if (!existing) {
        newCerts.push({
          id: `cert-${Date.now()}-${idx}-${std.id}`,
          certificateNo: certNo,
          type: certType,
          studentId: std.id,
          studentName: std.name,
          fatherName: std.fatherName,
          grNo: std.grNo,
          issueDate: finalIssueDate,
          reasonForLeaving: reasonForLeaving,
          conduct: conduct,
          remarks: remarks,
          issuedBy: settings.headmasterName
        });
      }

      newOutwardRecords.push({
        dispatchNo: certNo,
        outwardNo: certNo,
        dispatchDate: finalIssueDate,
        date: finalIssueDate,
        recipient: `${std.name} (S/o ${std.fatherName}) - Class ${std.currentClass} (GR-${std.grNo})`,
        subject: `Issuance of ${certType} - Ref No: ${certNo}`,
        category: 'Certificate Issuance',
        dispatchedBy: settings.headmasterName,
        remarks: `Auto-recorded from Bulk Certificate Center. Student GR: ${std.grNo}`
      });

      const el = document.getElementById(`certificate-canvas-${std.id}`);
      const htmlContent = el ? el.outerHTML : '';
      newArchiveEntries.push(createArchiveEntry({
        title: `${certType}: ${std.name} (GR-${std.grNo})`,
        category: 'Certificate',
        fileName: `${std.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_GR${std.grNo}_${certType.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`,
        htmlContent,
        metadata: {
          studentId: std.id,
          studentName: std.name,
          grNo: std.grNo,
          refNo: certNo,
          certificateType: certType,
          class: std.currentClass,
          date: finalIssueDate,
          academicYear: settings.currentAcademicYear
        }
      }));
    });

    if (newCerts.length > 0) {
      onSaveCertificates([...newCerts, ...certificates]);
    }

    if (onSaveStudents && certType === 'School Leaving Certificate') {
      const bulkIds = new Set(bulkSelectedStudents.map(s => s.id));
      const updatedStudents = students.map(s => bulkIds.has(s.id) ? {
        ...s,
        status: 'Transferred' as StudentStatus,
        dateOfLeaving: getStudentEffectiveIssueDate(s),
        reasonOfLeaving: reasonForLeaving || `${certType} Issued`,
        remarks: `${certType} Issued (Bulk)`
      } : s);
      onSaveStudents(updatedStudents);
    }

    // 1. ATOMIC SAVE TO OUTWARD REGISTER IN SEQUENTIAL SERIES
    if (onBatchIssueOutward) {
      onBatchIssueOutward(newOutwardRecords);
    } else if (onIssueOutward) {
      newOutwardRecords.forEach(rec => onIssueOutward(rec));
    }

    // 2. ATOMIC SAVE TO DIGITAL ARCHIVE VAULT
    if (onAutoArchive) {
      onAutoArchive(newArchiveEntries);
    } else if (onSaveArchive) {
      onSaveArchive([...newArchiveEntries, ...(archive || [])]);
    }

    if (shouldPrint) {
      triggerPrint();
    } else {
      const firstNo = newOutwardRecords[0]?.dispatchNo || '';
      const lastNo = newOutwardRecords[newOutwardRecords.length - 1]?.dispatchNo || '';
      const seriesInfo = firstNo === lastNo ? firstNo : `${firstNo} to ${lastNo}`;
      alert(`✅ Successfully generated, registered, and archived ${bulkSelectedStudents.length} certificates!\n\n📋 Outward Series: ${seriesInfo}\n📁 All ${bulkSelectedStudents.length} entries have been saved to the Outward Register and the Digital Archive Vault.`);
    }
  };

  const handleDeleteCertificate = (certId: string) => {
    if (window.confirm('Are you sure you want to revoke and delete this issued certificate record?')) {
      const updated = certificates.filter(c => c.id !== certId);
      onSaveCertificates(updated);
    }
  };

  // Helper to render one single certificate sheet
  const renderCertificateContent = (studentItemRaw: Student, index: number) => {
    // Apply student overrides if any
    const overrides = studentOverrides[studentItemRaw.id] || {};
    const studentItem: Student = {
      ...studentItemRaw,
      ...overrides
    };

    const finalIssueDate = getStudentEffectiveIssueDate(studentItem);
    const certNum = getAssignedCertNo(studentItem, index);
    const displayTitle = customCertTitle.trim() || certType;
    const qrVerificationText = `GBELS-AGSPM-CERTIFICATE-${displayTitle.toUpperCase()}-NO-${certNum}-GR-${studentItem.grNo}-${studentItem.name}-DATE-${finalIssueDate}`;
    const targetAge = finalIssueDate;
    const calculatedAge = calculateAge(studentItem.dob || '', targetAge);
    const isPreviouslyIssued = certificates.some(c => c.studentId === studentItem.id && c.type === certType);
    const showDuplicateStamp = issuanceMode === 'single'
      ? isDuplicateCopyMarked
      : (bulkDuplicateMap[studentItem.id] !== undefined ? bulkDuplicateMap[studentItem.id] : isDuplicateCopyMarked);

    return (
      <div
        key={studentItem.id}
        id={`certificate-canvas-${studentItem.id}`}
        className="certificate-print-page bg-[#fffdfa] text-slate-950 shadow-xl border border-slate-300 print:border-none px-8 py-7 sm:px-10 sm:py-8 box-sizing-border relative text-xs my-6 print:my-0 print:shadow-none overflow-hidden"
        style={{ width: `${manualCertWidth}mm`, height: `${manualCertHeight}mm`, maxHeight: `${manualCertHeight}mm`, pageBreakInside: 'avoid', breakInside: 'avoid' }}
      >
        {/* Exact Diploma Geometric Interlocking Corner Border from Uploaded Template */}
        <CertificateBorder color="#1e3a5f" />

        {/* Duplicate Copy Header Badge - Centered on top margin, never overlaps picture, monogram or content */}
        {showDuplicateStamp && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-center">
            <span className="inline-flex items-center justify-center bg-red-600 text-white font-black px-3.5 py-0.5 rounded text-[9.5px] uppercase tracking-widest shadow-xs border border-red-700">
              DUPLICATE COPY
            </span>
          </div>
        )}
        {/* Interactive Draggable Signature & Stamp Overlay with Real Ink Blend */}
        <DraggableSignatureStampOverlay
          settings={settings}
          defaultSigPos={{ x: 68, y: 84, width: 130 }}
          defaultStampPos={{ x: 8, y: 80, width: 100 }}
        />
        {/* Board Micro-Text Continuous Watermark */}
        <BoardWatermark schoolName={settings.schoolName} semisCode={settings.semisCode} />

        {/* Top Header - School Emblem on Left, Official Credentials in Center, Sindh Govt Crest on Right */}
        <div className="relative z-10 flex items-center justify-between gap-3 pb-3 border-b-2 border-amber-900/60">
          <SchoolLogo 
            size={certLogoSize} 
            schoolNameText={settings.schoolName}
            semisCodeText={`SEMIS CODE: ${settings.semisCode}`}
            colorTheme={settings.logoColorTheme}
            className="shrink-0 shadow-none print:shadow-none" 
          />
          
          <div className="flex-1 text-center px-1">
            <p className="text-[10.5px] sm:text-[11px] font-black uppercase tracking-widest text-amber-950">
              Government of Sindh • School Education & Literacy Department
            </p>
            <h2 className="text-base sm:text-lg md:text-xl font-black uppercase tracking-tight text-slate-950 mt-0.5 font-serif">
              {settings.schoolName}
            </h2>
            <p className="text-xs sm:text-sm font-bold text-slate-800 mt-0.5" dir="rtl">
              {settings.sindhiUrduName}
            </p>
            <p className="text-[10px] sm:text-[10.5px] text-slate-700 font-mono mt-0.5 font-semibold">
              SEMIS Code: <strong>{settings.semisCode}</strong> • UC: <strong>{settings.unionCouncil}</strong> • Taluka: <strong>{settings.taluka}</strong> • District: <strong>{settings.district}</strong>
            </p>
            {settings.helplineNumber && (
              <p className="text-[9px] text-slate-600 font-mono mt-0.5 font-semibold">
                Contact: <strong>{settings.helplineNumber}</strong>
              </p>
            )}
          </div>

          {/* Right Header: Official Sindh Government Emblem or Spacer */}
          <div className="shrink-0 flex items-center justify-center" style={{ width: `${certLogoSize}px` }}>
            {showSindhLogoInCert ? (
              <SindhGovLogo size={Math.round(certLogoSize * 0.9)} className="shadow-xs" />
            ) : (
              <div style={{ width: `${certLogoSize}px`, height: '1px' }} />
            )}
          </div>
        </div>

        {/* Sub-Header Area: Certificate Title & Student Profile Picture - BELOW Monogram Line, ABOVE Issue Date */}
        <div className="relative z-10 mt-2.5 px-1">
          <div className="flex items-center justify-between gap-3">
            {/* Left Spacer to keep Certificate Title perfectly centered against Photo on right */}
            <div className="shrink-0" style={{ width: '66px' }} />

            {/* Center: Certificate Title Badge */}
            <div className="flex-1 text-center px-2">
              <div className="inline-block px-6 py-1.5 bg-amber-950 text-amber-100 font-black text-xs sm:text-sm uppercase tracking-widest rounded-md shadow-md font-serif border border-amber-700">
                {displayTitle}
              </div>
            </div>

            {/* Right Side: Student Profile Picture */}
            <div className="flex flex-col items-center shrink-0">
              <div 
                className="rounded border-2 border-amber-900 overflow-hidden bg-slate-100 shadow-xs flex items-center justify-center"
                style={{ width: '66px', height: '80px', minWidth: '66px', minHeight: '80px' }}
              >
                {studentItem.photoUrl ? (
                  <img
                    src={studentItem.photoUrl}
                    alt={studentItem.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full bg-amber-100/60 flex flex-col items-center justify-center text-amber-900 p-1 text-center">
                    <span className="font-black text-xl">{studentItem.name.charAt(0)}</span>
                    <span className="text-[7.5px] font-bold uppercase mt-0.5">Photo</span>
                  </div>
                )}
              </div>
              <span className="text-[7.5px] font-mono font-bold text-slate-700 uppercase mt-0.5">GR-{studentItem.grNo}</span>
            </div>
          </div>

          {/* Reference No & Date of Issue - Directly Underneath the Photo & Title */}
          <div className="flex justify-between items-center text-[10.5px] font-mono font-bold text-slate-800 mt-2 pt-1 border-t border-amber-900/30 px-2">
            <span>Ref No: <strong>{certNum}</strong></span>
            <span>Date of Issue: <strong>{finalIssueDate}</strong></span>
          </div>
        </div>

        {/* Certificate Body Paragraphs */}
        <div className="relative z-10 py-3.5 sm:py-5 space-y-2.5 sm:space-y-3.5 text-[12px] sm:text-[12.5px] text-slate-900 leading-relaxed font-serif">
          {certType === 'Age Certificate' ? (
            <>
              <p className="text-justify indent-6">
                {customOpeningText || 'This is to solemnly certify that'} <strong className="text-slate-950 uppercase border-b border-dotted border-slate-900 px-1.5 font-sans font-bold">{studentItem.name}</strong>, 
                Son/Daughter of <strong className="text-slate-950 uppercase border-b border-dotted border-slate-900 px-1.5 font-sans font-bold">{studentItem.fatherName}</strong>, 
                is seeking admission to this institution.
              </p>
              <p className="text-justify indent-6">
                I, <strong className="text-slate-950 uppercase border-b border-dotted border-slate-900 px-1.5 font-sans font-bold">{parentNameConfirming || studentItem.fatherName || 'Parent / Guardian'}</strong> (Parent/Guardian), do hereby confirm and declare that the actual Date of Birth of my child is exactly <strong className="font-mono text-slate-950 font-bold">{studentItem.dob}</strong> (in words: <strong className="text-slate-950 font-bold">{formatDateToEnglishWords(studentItem.dob || '')}</strong>){getEffectiveBirthVerificationClause()} I also formally declare and confirm that my child has never been previously admitted to any other school. I affirm that this information is correct to the best of my knowledge.
              </p>
              <div className="bg-amber-50/50 p-2.5 rounded-lg border border-amber-900/20 text-xs font-sans text-center">
                <p className="text-slate-700 mb-0.5 text-[11px]">Calculated Age on <strong className="text-slate-900 font-bold">{targetAge}</strong> <span className="text-slate-500">({ageCertIssueDateMode === 'admission' ? 'Date of Admission' : 'Current Date'})</span>:</p>
                <p className="text-base font-bold text-slate-950">{calculatedAge.figures}</p>
                <p className="text-[11px] font-semibold text-slate-800 mt-0.5 uppercase tracking-wide">{calculatedAge.words}</p>
              </div>
            </>
          ) : (
            <>
              <p className="text-justify indent-6">
                {customOpeningText || 'This is to solemnly certify that'} <strong className="text-slate-950 uppercase border-b border-dotted border-slate-900 px-1.5 font-sans font-bold">{studentItem.name}</strong>, 
                Son/Daughter of <strong className="text-slate-950 uppercase border-b border-dotted border-slate-900 px-1.5 font-sans font-bold">{studentItem.fatherName}</strong>, 
                Caste/Surname <strong className="text-slate-950 border-b border-dotted border-slate-900 px-1.5 font-sans font-bold">{studentItem.casteSurname}</strong>, 
                bearing General Register Number <strong className="text-slate-950 font-mono font-black border-b border-dotted border-slate-900 px-1.5">GR-{studentItem.grNo}</strong>, 
                {customBonafideText || 'was a bonafide student of this institution.'}
              </p>

              <div className="grid grid-cols-2 gap-3 bg-amber-50/50 p-2.5 rounded-lg border border-amber-900/20 text-[11.5px] font-sans print:grid-cols-2">
                <div className="space-y-1">
                  <p>Date of Birth (in figures): <strong className="font-mono text-slate-950 font-bold">{studentItem.dob}</strong></p>
                  <p>Date of Birth (in words): <strong className="text-slate-950 font-bold">{formatDateToEnglishWords(studentItem.dob || '')}</strong></p>
                  <p>Date of Admission: <strong className="font-mono text-slate-950 font-bold">{studentItem.admissionDate}</strong></p>
                  <p>Class into which Admitted: <strong className="text-slate-950 font-bold">{studentItem.admissionClass}</strong></p>
                </div>
                <div className="space-y-1">
                  <p>Date of Leaving School: <strong className="font-mono text-slate-950 font-bold">{studentItem.dateOfLeaving || finalIssueDate}</strong></p>
                  <p>Class in which Studied: <strong className="text-slate-950 font-bold">{studentItem.currentClass}</strong></p>
                  <p>Reason for Leaving: <strong className="text-slate-950 font-bold">{reasonForLeaving}</strong></p>
                </div>
              </div>

              <p className="text-justify indent-6">
                During the period of stay in this school, conduct and moral character were found to be <strong className="text-slate-950 border-b border-dotted border-slate-900 px-1.5 font-sans font-bold">{conduct}</strong>. 
                {customDuesText ? (
                  customDuesText.replace('{conduct}', conduct)
                ) : (
                  ' All school dues have been cleared up to date. The student bears a good moral character.'
                )}
              </p>

              {customRemarks && customRemarks.trim() && (
                <div className="p-2 bg-amber-50/60 rounded border border-amber-900/20 text-[11px] font-sans text-slate-800">
                  <strong>Remarks / Notes:</strong> {customRemarks}
                </div>
              )}

              <p className="text-justify italic text-[11px] text-slate-700">
                {customClosingText || 'We wish every success in future educational pursuits and career endeavors.'}
              </p>
            </>
          )}
        </div>

        {/* Seal and Signatures */}
        <div className="relative z-10 mt-6 sm:mt-8 pt-3 pb-1 flex items-center justify-between text-center text-xs font-bold text-slate-900 font-sans gap-3">
          {/* Official Shining Gold Seal on LEFT Side with GBELS AGSPM */}
          <div className="shrink-0 flex flex-col items-center justify-center pl-1 pr-1">
            <CertificateGoldSeal size={102} />
          </div>

          {/* Center: Prepared & Verified By */}
          <div className="flex-1">
            <p className="border-b border-dotted border-slate-700 pb-5 mx-3"></p>
            <p className="mt-1">{customVerifierTitle || 'Prepared & Verified By'}</p>
            <p className="text-[9.5px] text-slate-600 font-normal">Class Teacher / Incharge</p>
          </div>

          {certType === 'Age Certificate' && (
            <div className="flex-1">
              <p className="border-b border-dotted border-slate-700 pb-5 mx-3"></p>
              <p className="mt-1">Parent / Guardian</p>
              <p className="text-[9.5px] text-slate-600 font-normal">Signature & Thumb</p>
            </div>
          )}

          {/* Right Side: Headmaster / Principal */}
          <div className="flex-1">
            <p className="border-b border-dotted border-slate-700 pb-5 mx-3"></p>
            <p className="mt-1 text-slate-950 font-black">{customSignatoryName || settings.headmasterName}</p>
            <p className="text-[9.5px] text-slate-700">{customSignatoryDesignation || settings.headmasterDesignation}</p>
          </div>
        </div>

        {/* Official Seal / Verification QR Code footer - exactly identical to HM letter module with Up / Down adjustment */}
        {showBottomQrLine && (
          <div 
            className="relative z-10 border-t-2 border-slate-900 pt-1.5 pb-0 flex items-center justify-between text-[8px] font-sans text-slate-500 shrink-0"
            style={{ 
              marginTop: `${Math.max(0, 14 + bottomQrOffsetY)}px`,
              transform: bottomQrOffsetY < -14 ? `translateY(${bottomQrOffsetY + 14}px)` : undefined
            }}
          >
            <div className="flex items-center gap-2">
              <QRCodeSVG
                value={qrVerificationText}
                className="w-10 h-10 border border-slate-200 p-0.5 rounded shadow-2xs bg-white shrink-0"
              />
              <div className="text-left leading-normal">
                <p className="font-bold text-slate-800">SECURE DISPATCH REF</p>
                <p>VERIFIED SINDH ED-CORR PORTAL</p>
                <p className="font-mono">{certNum || 'N/A'}</p>
              </div>
            </div>

            <div className="text-right leading-relaxed">
              <p className="font-bold text-slate-800 uppercase">{settings.schoolName}</p>
              <p className="font-mono text-slate-600">
                CONTACT: <strong>{settings.contactNumber || settings.helplineNumber}</strong>
                {settings.emailAddress ? (
                  <span>
                    {' '}
                    • EMAIL: <strong>{settings.emailAddress}</strong>
                  </span>
                ) : null}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Batch Archiving Progress Modal */}
      {isBatchArchiving && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100 text-center space-y-4">
            <div className="w-16 h-16 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
              <Archive className="animate-pulse" size={32} />
            </div>
            
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Multi-Certificate Archiving in Progress
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                شاگردن جا سرٽيفڪيٽ هڪ ئي وقت ڊجيٽل والٽ ۾ محفوظ ٿي رهيا آهن
              </p>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5 text-left">
              <div className="flex justify-between text-xs font-bold text-slate-700">
                <span>Archived: {batchProgress.current} / {batchProgress.total}</span>
                <span className="text-indigo-600 font-mono">{batchProgress.percent}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden border border-slate-200">
                <div 
                  className="bg-gradient-to-r from-indigo-500 via-blue-600 to-emerald-500 h-full rounded-full transition-all duration-300 shadow-sm"
                  style={{ width: `${batchProgress.percent}%` }}
                />
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs text-left">
              <span className="text-slate-500 text-[10.5px] font-medium block">Current Certificate:</span>
              <strong className="text-slate-900 font-bold block mt-0.5 truncate text-xs">
                {batchProgress.studentName || 'Processing...'}
              </strong>
            </div>

            <p className="text-[11px] text-slate-500 leading-normal">
              High-resolution watermarked PDFs are being rendered, stamped, and cataloged into the Digital Archive Center with official ref numbers.
            </p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="no-print bg-white border border-slate-200 p-6 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Award className="text-blue-600" size={22} />
            Institutional Certificate Issuance Center (سرٽيفڪيٽ سينٽر)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Generate, multi-archive, and batch print verified School Leaving Certificates (SLC), Character, Bonafide, and Age Certificates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="bg-slate-100 p-1 rounded-lg flex items-center gap-1 border border-slate-200">
            <button
              onClick={() => setIssuanceMode('single')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                issuanceMode === 'single'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Single Student
            </button>
            <button
              onClick={() => setIssuanceMode('bulk')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                issuanceMode === 'bulk'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Layers size={13} />
              <span>Multi / Batch Mode</span>
            </button>
          </div>

          {issuanceMode === 'bulk' ? (
            <>
              <button
                onClick={() => handleArchiveBulkCertificates(false)}
                disabled={isBatchArchiving || bulkSelectedStudents.length === 0}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-colors disabled:bg-indigo-300 cursor-pointer"
                title="Archive all selected student certificates together into Digital Archive Vault"
              >
                <Archive size={15} />
                <span>Archive All ({bulkSelectedStudents.length})</span>
              </button>

              <button
                onClick={() => handleArchiveBulkCertificates(true)}
                disabled={isBatchArchiving || bulkSelectedStudents.length === 0}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-colors disabled:bg-blue-300 cursor-pointer"
                title="Archive to vault and open multi-page print dialog"
              >
                <Printer size={15} />
                <span>Archive & Print All</span>
              </button>

              <button
                onClick={() => handleIssueBulkCertificates(true)}
                disabled={bulkSelectedStudents.length === 0}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors disabled:bg-emerald-300 cursor-pointer"
              >
                <Printer size={15} />
                <span>Print ({bulkSelectedStudents.length})</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => handleArchiveSingle(false)}
                disabled={isArchiving || !singleStudent}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-colors disabled:bg-indigo-300 cursor-pointer"
                title="Save this certificate to Digital Archive Vault"
              >
                {isArchiving ? (
                  <>
                    <Archive size={15} className="animate-pulse" />
                    <span>Archiving...</span>
                  </>
                ) : (
                  <>
                    <Archive size={15} />
                    <span>Archive to Vault</span>
                  </>
                )}
              </button>

              <button
                onClick={() => handleArchiveSingle(true)}
                disabled={isArchiving || !singleStudent}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-colors disabled:bg-blue-300 cursor-pointer"
              >
                <Printer size={15} />
                <span>Archive & Print</span>
              </button>

              <button
                onClick={() => {
                  performIssueSingle();
                  triggerPrint();
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
              >
                <Printer size={15} />
                <span>Print Certificate</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Selectors & Configuration Form (Hidden on Print) */}
      <div className="no-print bg-white border border-slate-200 p-5 rounded-xl shadow-xs space-y-4">
        {/* Top options common to both modes */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Certificate Type:</label>
            <select
              value={certType}
              onChange={(e) => setCertType(e.target.value as CertificateType)}
              className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="School Leaving Certificate">School Leaving Certificate (SLC)</option>
              <option value="Character Certificate">Character & Merit Certificate</option>
              <option value="Provisional Certificate">Provisional Completion Certificate</option>
              <option value="Bonafide Certificate">Bonafide Student Certificate</option>
              <option value="Age Certificate">Age Confirmation Certificate</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Manual Height / Length (mm):</label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="200"
                max="297"
                value={manualCertHeight}
                onChange={(e) => setManualCertHeight(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
              <span className="font-mono font-bold text-slate-900 w-12 text-right">{manualCertHeight}mm</span>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Manual Width (mm):</label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="180"
                max="210"
                value={manualCertWidth}
                onChange={(e) => setManualCertWidth(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
              <span className="font-mono font-bold text-slate-900 w-12 text-right">{manualCertWidth}mm</span>
            </div>
          </div>

          {issuanceMode === 'single' ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-slate-700 font-semibold mb-1 text-xs">Admission Year:</label>
                  <select
                    value={singleAdmissionYearFilter}
                    onChange={(e) => setSingleAdmissionYearFilter(e.target.value)}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-2 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Years</option>
                    {availableAdmissionYears.map(yr => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                </div>
                <div className="flex-1">
                  <label className="block text-slate-700 font-semibold mb-1 text-xs">Class Filter:</label>
                  <select
                    value={singleClassFilter}
                    onChange={(e) => setSingleClassFilter(e.target.value)}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-2 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Classes</option>
                    {ALL_CLASSES.map(cls => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Select Student (from G.R.):</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {filteredSingleStudents.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} (GR-{s.grNo} • {s.currentClass} • {s.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-slate-700 font-semibold mb-1 text-xs">Batch Year:</label>
                <select
                  value={bulkAdmissionYearFilter}
                  onChange={(e) => {
                    setBulkAdmissionYearFilter(e.target.value);
                    const matched = students.filter(s => {
                      let matchesYear = true;
                      if (e.target.value !== 'all') {
                        const year = s.admissionDate?.split('-')[0];
                        matchesYear = year === e.target.value;
                      }
                      const matchesClass = bulkClassFilter === 'all' || s.currentClass === bulkClassFilter;
                      return matchesYear && matchesClass;
                    });
                    setSelectedBulkStudentIds(new Set(matched.map(s => s.id)));
                  }}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-2 py-1.5 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Years</option>
                  {availableAdmissionYears.map(yr => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-slate-700 font-semibold mb-1 text-xs">Batch Class:</label>
                <select
                  value={bulkClassFilter}
                  onChange={(e) => {
                    setBulkClassFilter(e.target.value);
                    const matched = students.filter(s => {
                      let matchesYear = true;
                      if (bulkAdmissionYearFilter !== 'all') {
                        const year = s.admissionDate?.split('-')[0];
                        matchesYear = year === bulkAdmissionYearFilter;
                      }
                      const matchesClass = e.target.value === 'all' || s.currentClass === e.target.value;
                      return matchesYear && matchesClass;
                    });
                    setSelectedBulkStudentIds(new Set(matched.map(s => s.id)));
                  }}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-2 py-1.5 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Classes</option>
                  {ALL_CLASSES.map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-slate-700 font-semibold">Issue Date:</label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAutoDate}
                  onChange={(e) => {
                    setIsAutoDate(e.target.checked);
                    if (e.target.checked) {
                      setIssueDate(new Date().toISOString().split('T')[0]);
                    }
                  }}
                  className="rounded text-blue-600 focus:ring-0"
                />
                <span className="text-[10px] font-bold text-blue-600 uppercase">Auto (Today)</span>
              </label>
            </div>
            <input
              type="date"
              value={issueDate}
              disabled={isAutoDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className={`w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-mono font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 ${isAutoDate ? 'opacity-60 grayscale cursor-not-allowed' : 'hover:bg-white focus:bg-white'}`}
            />
          </div>
        </div>

        {/* Certificate Media & Emblem Configuration Row */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-amber-50/50 p-3 rounded-xl border border-amber-900/10">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-slate-800 font-bold flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showBottomQrLine}
                  onChange={(e) => setShowBottomQrLine(e.target.checked)}
                  className="rounded text-amber-900 focus:ring-amber-800 accent-amber-900 cursor-pointer w-3.5 h-3.5"
                />
                <span>Bottom QR Line (هيٺين ڪيو آر پٽي):</span>
              </label>
              {showBottomQrLine && (
                <span className="font-mono font-bold text-amber-950 bg-amber-200/80 px-1.5 py-0.2 rounded text-[10px]">
                  {bottomQrOffsetY > 0 ? `+${bottomQrOffsetY}px (Down)` : bottomQrOffsetY < 0 ? `${bottomQrOffsetY}px (Up)` : '0px (Default)'}
                </span>
              )}
            </div>
            {showBottomQrLine ? (
              <>
                {/* Slider to move up and down */}
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-500 font-bold">Up ⬆️</span>
                  <input
                    type="range"
                    min="-70"
                    max="70"
                    value={bottomQrOffsetY}
                    onChange={(e) => setBottomQrOffsetY(Number(e.target.value))}
                    className="w-full accent-amber-900 cursor-pointer"
                    title="Move Bottom QR Line Up / Down"
                  />
                  <span className="text-[10px] text-slate-500 font-bold">Down ⬇️</span>
                </div>
                {/* Quick Nudge Buttons */}
                <div className="flex items-center gap-1.5 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setBottomQrOffsetY(prev => Math.max(-80, prev - 4))}
                    className="flex-1 py-1 px-1 rounded bg-white hover:bg-slate-100 border border-slate-300 font-bold text-[10.5px] text-slate-800 shadow-2xs cursor-pointer"
                    title="Move Up 4px"
                  >
                    ⬆️ Up (-4px)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBottomQrOffsetY(prev => Math.min(80, prev + 4))}
                    className="flex-1 py-1 px-1 rounded bg-white hover:bg-slate-100 border border-slate-300 font-bold text-[10.5px] text-slate-800 shadow-2xs cursor-pointer"
                    title="Move Down 4px"
                  >
                    ⬇️ Down (+4px)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBottomQrOffsetY(0)}
                    className="py-1 px-2 rounded bg-slate-200 hover:bg-slate-300 font-bold text-[10.5px] text-slate-700 cursor-pointer"
                    title="Reset Position"
                  >
                    Reset
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1 leading-tight">
                  HM Letter واري ڊسپیچ ڪيو آر ڪوڊ پٽي کي صفحي ۾ مٿي يا هيٺ منتقل ڪريو
                </p>
              </>
            ) : (
              <p className="text-[11px] text-slate-500 italic py-1">
                Bottom QR code line is hidden (هيٺين ڪيو آر پٽي لڪايل آهي)
              </p>
            )}
          </div>

          <div>
            <label className="block text-slate-800 font-bold mb-1">
              School Emblem Size &amp; Boldness (مونوگرام سائيز):
            </label>
            <div className="flex items-center gap-1.5">
              {[84, 92, 100].map(sz => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setCertLogoSize(sz)}
                  className={`flex-1 py-1.5 px-1.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
                    certLogoSize === sz
                      ? 'bg-amber-950 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {sz === 92 ? `${sz}px (Bold)` : `${sz}px`}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              پرنٽ ۾ اسڪول جو نالو ۽ مونوگرام لکت وڏي ۽ بولڊ صاف پڙهڻ جوڳي
            </p>
          </div>

          <div>
            <label className="block text-slate-800 font-bold mb-1">
              Sindh Govt Emblem in Header (سنڌ حڪومت لوگو):
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowSindhLogoInCert(true)}
                className={`flex-1 py-1.5 px-2 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
                  showSindhLogoInCert
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                }`}
              >
                Show Logo (آن)
              </button>
              <button
                type="button"
                onClick={() => setShowSindhLogoInCert(false)}
                className={`flex-1 py-1.5 px-2 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
                  !showSindhLogoInCert
                    ? 'bg-slate-700 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                }`}
              >
                Hide (آف)
              </button>
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              هيڊر کي متوازن رکڻ لاءِ ساڄي طرف سنڌ سرڪار جو لوگو
            </p>
          </div>
        </div>

        {/* Dynamic Options depending on type */}
        <div className="space-y-4 pt-3 border-t border-slate-100">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            {certType === 'Age Certificate' ? (
              <>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Confirming Parent/Guardian Name:</label>
                  <input
                    type="text"
                    value={parentNameConfirming}
                    onChange={(e) => setParentNameConfirming(e.target.value)}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g. Mr. Ali"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Calculate Age Base on:</label>
                  <select
                    value={ageCertIssueDateMode}
                    onChange={(e) => setAgeCertIssueDateMode(e.target.value as 'admission' | 'current')}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="current">Current Issue Date</option>
                    <option value="admission">Date of Admission</option>
                  </select>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Conduct / Moral Character:</label>
                  <input
                    type="text"
                    value={conduct}
                    onChange={(e) => setConduct(e.target.value)}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Reason for Leaving:</label>
                  <input
                    type="text"
                    value={reasonForLeaving}
                    onChange={(e) => setReasonForLeaving(e.target.value)}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </>
            )}

            <div className="flex items-end">
              {issuanceMode === 'single' ? (
                <button
                  onClick={handleIssueSingleCertificate}
                  className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold border border-blue-600 flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <FileCheck size={16} />
                  <span>Issue & Record Certificate</span>
                </button>
              ) : (
                <button
                  onClick={handleIssueBulkCertificates}
                  className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold border border-blue-600 flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <FileCheck size={16} />
                  <span>Record All Selected ({bulkSelectedStudents.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Age Certificate Birth Verification Source & Union Council Line Options Card */}
          {certType === 'Age Certificate' && (
            <div className="bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-amber-50/40 p-3.5 rounded-xl border border-blue-200 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/70 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-base">📜</span>
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                      Birth Verification & Union Council Line Options (ڄم جي تصديق ۽ يونين ڪائونسل واري سٽ)
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      پنهنجي مرضيءَ مطابق هيءَ سٽ سرٽيفڪيٽ تي رکو يا مڪمل هٽايو، ۽ مختلف ادارن جو حوالو چونڊيو
                    </p>
                  </div>
                </div>

                {/* Keep / Omit Toggle Switch */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextState = !(includeBirthVerificationClause && birthVerificationChoice !== 'none');
                      setIncludeBirthVerificationClause(nextState);
                      if (!nextState) {
                        setBirthVerificationChoice('none');
                      } else {
                        setBirthVerificationChoice('union_council');
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                      includeBirthVerificationClause && birthVerificationChoice !== 'none'
                        ? 'bg-blue-600 text-white border-blue-700'
                        : 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                    }`}
                  >
                    <span>{includeBirthVerificationClause && birthVerificationChoice !== 'none' ? '✓' : '✕'}</span>
                    <span>
                      {includeBirthVerificationClause && birthVerificationChoice !== 'none'
                        ? 'Line Included (سٽ شامل آهي)'
                        : 'Line Omitted (سٽ خارج/ختم ٿيل)'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start text-xs">
                <div>
                  <label className="block text-slate-700 font-bold mb-1 text-[11px]">
                    Select Verification Authority / Source (ادارو يا اختيار چونڊيو):
                  </label>
                  <select
                    value={!includeBirthVerificationClause ? 'none' : birthVerificationChoice}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBirthVerificationChoice(val);
                      if (val === 'none') {
                        setIncludeBirthVerificationClause(false);
                      } else {
                        setIncludeBirthVerificationClause(true);
                        if (val === 'custom' && !customBirthVerificationText) {
                          setCustomBirthVerificationText(', as per the official Birth Certificate issued by the Union Council.');
                        }
                      }
                    }}
                    className="w-full bg-white border border-blue-300 text-slate-900 rounded-lg px-3 py-2 font-medium text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    {birthVerificationOptions.map(opt => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* If Custom is selected */}
                {birthVerificationChoice === 'custom' && includeBirthVerificationClause && (
                  <div>
                    <label className="block text-slate-700 font-bold mb-1 text-[11px]">
                      Custom Phrasing / Text (پنهنجي مرضيءَ سان عبارت لکو):
                    </label>
                    <input
                      type="text"
                      value={customBirthVerificationText}
                      onChange={(e) => setCustomBirthVerificationText(e.target.value)}
                      placeholder=", as per the official Birth Certificate issued by..."
                      className="w-full bg-white border border-blue-300 text-slate-900 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                )}

                {/* Live Preview Box */}
                <div className={`p-2.5 rounded-lg border text-[11px] ${
                  includeBirthVerificationClause && birthVerificationChoice !== 'none'
                    ? 'bg-white border-blue-200 text-blue-950'
                    : 'bg-amber-50/80 border-amber-200 text-amber-950'
                } ${birthVerificationChoice === 'custom' ? 'md:col-span-2' : 'md:col-span-1'}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold flex items-center gap-1 text-[10.5px]">
                      <span>👁️ Resulting Sentence on Certificate:</span>
                    </span>
                    <span className={`text-[9.5px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      includeBirthVerificationClause && birthVerificationChoice !== 'none'
                        ? 'bg-blue-100 text-blue-800 border border-blue-200'
                        : 'bg-amber-200 text-amber-900 border border-amber-300'
                    }`}>
                      {includeBirthVerificationClause && birthVerificationChoice !== 'none' ? 'Clause Active' : 'Line Removed (بغير حوالو)'}
                    </span>
                  </div>
                  <p className="italic text-slate-700 font-serif leading-relaxed text-[11.5px]">
                    "... Date of Birth of my child is exactly <strong className="font-mono text-slate-900">12-05-2012</strong> (in words: <strong className="text-slate-900">Twelfth May Two Thousand Twelve</strong>)<strong className={`${includeBirthVerificationClause && birthVerificationChoice !== 'none' ? 'text-blue-700 bg-blue-50 px-1 py-0.5 rounded' : 'text-rose-600'}`}>{getEffectiveBirthVerificationClause()}</strong> I also formally declare and confirm that my child has never been previously admitted..."
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Duplicate Copy Option Checkbox (Manual Toggle) */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 p-3 rounded-lg border border-slate-200">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isDuplicateCopyMarked}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsDuplicateCopyMarked(checked);
                if (issuanceMode === 'bulk') {
                  const newMap: Record<string, boolean> = {};
                  students.forEach(s => { newMap[s.id] = checked; });
                  setBulkDuplicateMap(newMap);
                }
              }}
              className="w-4 h-4 rounded text-red-600 focus:ring-red-500 cursor-pointer"
            />
            <div className="flex flex-col">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <FileCheck size={15} className={isDuplicateCopyMarked ? "text-red-600" : "text-slate-400"} />
                Mark as "DUPLICATE COPY" (ڊپليڪيٽ ڪاپي طور نشان لڳايو)
              </span>
              <span className="text-[10px] text-slate-500">
                Tick this option ONLY if you want to print a red "DUPLICATE COPY" stamp on certificates. (By default prints clean original).
              </span>
            </div>
          </label>

          {issuanceMode === 'single' && singleStudent && certificates.some(c => c.studentId === singleStudent.id && c.type === certType) && (
            <div className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
              ✓ Clean Reprint Mode: Already recorded as Ref #{certificates.find(c => c.studentId === singleStudent.id && c.type === certType)?.certificateNo}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsContentEditorOpen(prev => !prev)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                isContentEditorOpen
                  ? 'bg-purple-600 text-white border-purple-700 shadow-xs'
                  : 'bg-white hover:bg-purple-50 text-purple-800 border-purple-300'
              }`}
            >
              <span>📝</span>
              <span>{isContentEditorOpen ? 'Hide Content Editor (ايڊٽنگ بند ڪريو)' : 'Edit Certificate Content (سرٽيفڪيٽ مواد ايڊٽ ڪريو)'}</span>
            </button>
            {isContentEditorOpen && (
              <button
                type="button"
                onClick={handleResetCertificateContent}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold border border-slate-300 transition-colors cursor-pointer"
                title="Reset to official standard wording"
              >
                Reset Default Wording (اصل متن بحال)
              </button>
            )}
          </div>
        </div>

        {/* Expandable Comprehensive Certificate Content & Phrasing Editor */}
        {isContentEditorOpen && (
          <div className="p-4 bg-purple-50/50 border border-purple-200 rounded-xl space-y-4 animate-in fade-in duration-200 text-xs">
            <div className="flex items-center justify-between border-b border-purple-200/80 pb-2">
              <div className="flex items-center gap-2">
                <span className="text-base">📝</span>
                <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                  Live Certificate Text & Phrasing Editor (سرٽيفڪيٽ جي عبارت ۽ مواد ۾ تبديلي)
                </h4>
              </div>
              <span className="text-[11px] text-purple-800 bg-purple-100 px-2.5 py-0.5 rounded-full font-bold">
                ⚡ Live Print Preview Enabled
              </span>
            </div>

            {/* Custom Certificate Title & Opening Statement */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Custom Certificate Title (سرٽيفڪيٽ جو عنوان):
                </label>
                <input
                  type="text"
                  value={customCertTitle}
                  onChange={(e) => setCustomCertTitle(e.target.value)}
                  placeholder={`Default: ${certType}`}
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold focus:ring-2 focus:ring-purple-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Opening Certification Phrase (ابتدائي تصديقي فقرو):
                </label>
                <input
                  type="text"
                  value={customOpeningText}
                  onChange={(e) => setCustomOpeningText(e.target.value)}
                  placeholder="This is to solemnly certify that"
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Certificate Body Sentences */}
            {certType === 'Age Certificate' ? (
              <div className="bg-white p-3.5 rounded-xl border border-purple-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-xs">
                      Age Certificate Birth Verification Authority & Phrasing (ڄم جي تصديق ۽ يونين ڪائونسل واري عبارت):
                    </span>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-purple-900">
                    <input
                      type="checkbox"
                      checked={includeBirthVerificationClause && birthVerificationChoice !== 'none'}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIncludeBirthVerificationClause(checked);
                        if (!checked) {
                          setBirthVerificationChoice('none');
                        } else {
                          setBirthVerificationChoice('union_council');
                        }
                      }}
                      className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
                    />
                    <span>{includeBirthVerificationClause && birthVerificationChoice !== 'none' ? 'Include Clause (سٽ شامل رکو)' : 'Omit Clause (سٽ ختم رکو)'}</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-bold mb-1 text-[11px]">
                      Verification Source Preset (ادارو چونڊيو):
                    </label>
                    <select
                      value={!includeBirthVerificationClause ? 'none' : birthVerificationChoice}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBirthVerificationChoice(val);
                        if (val === 'none') {
                          setIncludeBirthVerificationClause(false);
                        } else {
                          setIncludeBirthVerificationClause(true);
                          if (val === 'custom' && !customBirthVerificationText) {
                            setCustomBirthVerificationText(', as per the official Birth Certificate issued by the Union Council.');
                          }
                        }
                      }}
                      className="w-full bg-slate-50 border border-purple-300 text-slate-900 rounded-lg px-2.5 py-1.5 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-none"
                    >
                      {birthVerificationOptions.map(opt => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-bold mb-1 text-[11px]">
                      Custom/Active Phrasing on Certificate (سرٽيفڪيٽ تي ڇپجندڙ عبارت):
                    </label>
                    <input
                      type="text"
                      disabled={!includeBirthVerificationClause || birthVerificationChoice === 'none'}
                      value={
                        !includeBirthVerificationClause || birthVerificationChoice === 'none'
                          ? '(Clause Omitted / ڪابه لکڻي نه ڇپبي)'
                          : birthVerificationChoice === 'custom'
                          ? customBirthVerificationText
                          : getEffectiveBirthVerificationClause()
                      }
                      onChange={(e) => {
                        setBirthVerificationChoice('custom');
                        setCustomBirthVerificationText(e.target.value);
                      }}
                      placeholder=", as per the official Birth Certificate issued by..."
                      className={`w-full border rounded-lg px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none ${
                        !includeBirthVerificationClause || birthVerificationChoice === 'none'
                          ? 'bg-slate-100 text-slate-400 border-slate-200 italic'
                          : 'bg-white border-purple-300 text-slate-900 font-medium'
                      }`}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Bonafide Status Sentence (شاگرد هجڻ جي تصديق):
                  </label>
                  <input
                    type="text"
                    value={customBonafideText}
                    onChange={(e) => setCustomBonafideText(e.target.value)}
                    placeholder="was a bonafide student of this institution."
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Dues & Character Confirmation (واجبات ۽ اخلاق جي تصديق):
                  </label>
                  <input
                    type="text"
                    value={customDuesText}
                    onChange={(e) => setCustomDuesText(e.target.value)}
                    placeholder="All school dues have been cleared up to date. The student bears a good moral character."
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Closing Wishes & Additional Remarks */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Closing Best Wishes (نيڪ تمنائون):
                </label>
                <input
                  type="text"
                  value={customClosingText}
                  onChange={(e) => setCustomClosingText(e.target.value)}
                  placeholder="We wish every success in future educational pursuits and career endeavors."
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Additional Notes / Remarks (اضافي رمارڪس يا هدايتون):
                </label>
                <input
                  type="text"
                  value={customRemarks}
                  onChange={(e) => setCustomRemarks(e.target.value)}
                  placeholder="Optional extra remarks to display on certificate..."
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Signatories & Verifiers */}
            <div className="pt-2 border-t border-purple-200/80">
              <span className="block text-slate-800 font-bold mb-2">
                Signatory Titles & Authorities (دستخط ڪندڙ آفيسر):
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-600 font-semibold mb-1">Verifier Title:</label>
                  <input
                    type="text"
                    value={customVerifierTitle}
                    onChange={(e) => setCustomVerifierTitle(e.target.value)}
                    placeholder="Class Teacher / Incharge"
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 font-semibold mb-1">Headmaster / Principal Name:</label>
                  <input
                    type="text"
                    value={customSignatoryName}
                    onChange={(e) => setCustomSignatoryName(e.target.value)}
                    placeholder={settings.headmasterName}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 font-semibold mb-1">Designation & Grade:</label>
                  <input
                    type="text"
                    value={customSignatoryDesignation}
                    onChange={(e) => setCustomSignatoryDesignation(e.target.value)}
                    placeholder={settings.headmasterDesignation}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* In Single Student Mode: Student Particulars Live Overrides */}
            {issuanceMode === 'single' && singleStudent && (
              <div className="pt-3 border-t border-purple-200/80">
                <div className="flex items-center justify-between mb-2">
                  <span className="block text-slate-800 font-bold text-xs">
                    Override Student Details for this Certificate (شاگرد جي تفصيلن ۾ عارضي تبديلي):
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Edits here apply directly to this certificate print
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-white p-3 rounded-lg border border-purple-200 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Student Name:</label>
                    <input
                      type="text"
                      value={studentOverrides[singleStudent.id]?.name ?? singleStudent.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStudentOverrides(prev => ({
                          ...prev,
                          [singleStudent.id]: { ...(prev[singleStudent.id] || {}), name: val }
                        }));
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-bold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Father Name:</label>
                    <input
                      type="text"
                      value={studentOverrides[singleStudent.id]?.fatherName ?? singleStudent.fatherName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStudentOverrides(prev => ({
                          ...prev,
                          [singleStudent.id]: { ...(prev[singleStudent.id] || {}), fatherName: val }
                        }));
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Caste / Surname:</label>
                    <input
                      type="text"
                      value={studentOverrides[singleStudent.id]?.casteSurname ?? (singleStudent.casteSurname || '')}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStudentOverrides(prev => ({
                          ...prev,
                          [singleStudent.id]: { ...(prev[singleStudent.id] || {}), casteSurname: val }
                        }));
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">G.R. Number:</label>
                    <input
                      type="text"
                      value={studentOverrides[singleStudent.id]?.grNo ?? singleStudent.grNo}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStudentOverrides(prev => ({
                          ...prev,
                          [singleStudent.id]: { ...(prev[singleStudent.id] || {}), grNo: val }
                        }));
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono font-bold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Date of Birth:</label>
                    <input
                      type="date"
                      value={studentOverrides[singleStudent.id]?.dob ?? singleStudent.dob}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStudentOverrides(prev => ({
                          ...prev,
                          [singleStudent.id]: { ...(prev[singleStudent.id] || {}), dob: val }
                        }));
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Admission Date:</label>
                    <input
                      type="date"
                      value={studentOverrides[singleStudent.id]?.admissionDate ?? (singleStudent.admissionDate || '')}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStudentOverrides(prev => ({
                          ...prev,
                          [singleStudent.id]: { ...(prev[singleStudent.id] || {}), admissionDate: val }
                        }));
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Leaving Date:</label>
                    <input
                      type="date"
                      value={studentOverrides[singleStudent.id]?.dateOfLeaving ?? (singleStudent.dateOfLeaving || issueDate)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStudentOverrides(prev => ({
                          ...prev,
                          [singleStudent.id]: { ...(prev[singleStudent.id] || {}), dateOfLeaving: val }
                        }));
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Class Studied:</label>
                    <input
                      type="text"
                      value={studentOverrides[singleStudent.id]?.currentClass ?? singleStudent.currentClass}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStudentOverrides(prev => ({
                          ...prev,
                          [singleStudent.id]: { ...(prev[singleStudent.id] || {}), currentClass: val as any }
                        }));
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 font-bold text-xs"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Multi-Student Selection Checklist in Bulk Mode */}
        {issuanceMode === 'bulk' && (
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            {/* Outward Series Allocation Info Banner */}
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-blue-950">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-blue-600 shrink-0" />
                <span>
                  <strong>Chronological Outward Series (تاريخ جي حساب سان ترتيب):</strong>{' '}
                  {bulkSelectedStudents.length > 0 ? (
                    <>
                      {bulkSelectedStudents.length} student{bulkSelectedStudents.length > 1 ? 's' : ''} ordered from earliest Date (<strong>{getStudentEffectiveIssueDate(bulkSelectedStudents[0])}</strong>) to latest (<strong>{getStudentEffectiveIssueDate(bulkSelectedStudents[bulkSelectedStudents.length - 1])}</strong>) ➔ Series:{' '}
                      <strong className="font-mono text-blue-800 bg-blue-100/80 px-1.5 py-0.5 rounded border border-blue-200">
                        {assignedBulkCertMap.get(bulkSelectedStudents[0]?.id) || '...'}
                      </strong>{' '}
                      to{' '}
                      <strong className="font-mono text-blue-800 bg-blue-100/80 px-1.5 py-0.5 rounded border border-blue-200">
                        {assignedBulkCertMap.get(bulkSelectedStudents[bulkSelectedStudents.length - 1]?.id) || '...'}
                      </strong>
                    </>
                  ) : (
                    <span className="text-slate-500">Select students below to preview assigned chronological outward series</span>
                  )}
                </span>
              </div>
              <span className="text-[11px] font-bold text-blue-700 bg-white border border-blue-200 px-2.5 py-0.5 rounded-full shadow-2xs shrink-0 self-start sm:self-auto">
                ⚡ Auto-saves to Outward Register & Vault
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={toggleSelectAllBulk}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors cursor-pointer"
                >
                  {selectedBulkStudentIds.size === filteredBulkStudents.length ? (
                    <>
                      <CheckSquare size={15} className="text-blue-600" />
                      <span>Deselect All</span>
                    </>
                  ) : (
                    <>
                      <Square size={15} className="text-slate-500" />
                      <span>Select All ({filteredBulkStudents.length})</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => handleArchiveBulkCertificates(false)}
                  disabled={isBatchArchiving || bulkSelectedStudents.length === 0}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs border border-indigo-200 transition-colors cursor-pointer disabled:opacity-50"
                  title="Aik sath register aur archive karyn"
                >
                  <Archive size={14} />
                  <span>Batch Archive Selected ({selectedBulkStudentIds.size})</span>
                </button>

                <span className="text-xs font-semibold text-slate-600">
                  <strong>{selectedBulkStudentIds.size}</strong> of {filteredBulkStudents.length} selected
                </span>
              </div>

              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
                <input
                  type="text"
                  placeholder="Quick search student name / GR..."
                  value={bulkSearch}
                  onChange={(e) => setBulkSearch(e.target.value)}
                  className="text-xs pl-7 pr-3 py-1 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 w-56"
                />
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs bg-slate-50/50">
              {filteredBulkStudents.map(std => {
                const isSelected = selectedBulkStudentIds.has(std.id);
                const assignedNo = assignedBulkCertMap.get(std.id);
                const stdDate = getStudentEffectiveIssueDate(std);
                const selectedIdx = bulkSelectedStudents.findIndex(s => s.id === std.id);
                const isStudentMarkedDup = bulkDuplicateMap[std.id] !== undefined ? bulkDuplicateMap[std.id] : isDuplicateCopyMarked;

                return (
                  <div
                    key={std.id}
                    className={`p-2 px-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-blue-50/50 transition-colors ${
                      isSelected ? 'bg-blue-50/80 font-medium' : ''
                    }`}
                  >
                    <div
                      onClick={() => toggleSelectStudent(std.id)}
                      className="flex items-center gap-2.5 cursor-pointer flex-1"
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}} // handled by parent onClick
                        className="rounded text-blue-600 focus:ring-0"
                      />
                      {isSelected && selectedIdx >= 0 && (
                        <span className="bg-blue-600 text-white font-bold text-[10px] px-1.5 py-0.5 rounded-full shadow-2xs">
                          #{selectedIdx + 1}
                        </span>
                      )}
                      <span className="font-bold text-slate-900">{std.name}</span>
                      <span className="text-slate-500">S/O {std.fatherName}</span>
                      <span className="font-mono text-slate-600 text-[11px]">GR-{std.grNo}</span>
                      <span className="bg-slate-200 text-slate-800 text-[10px] px-1.5 py-0.5 rounded font-semibold">{std.currentClass}</span>
                    </div>

                    <div className="flex items-center gap-2 pl-6 sm:pl-0">
                      {/* Individual Duplicate Toggle */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleBulkStudentDuplicate(std.id);
                        }}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                          isStudentMarkedDup
                            ? 'bg-red-100 text-red-700 border-red-300 font-black'
                            : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                        }`}
                        title="Click to toggle DUPLICATE COPY watermark for this certificate"
                      >
                        {isStudentMarkedDup ? '✓ Duplicate' : '+ Duplicate'}
                      </button>

                      {/* Individual Issue Date Override */}
                      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded px-1.5 py-0.5" title="Date of Issue (Earliest date gets earlier series number)">
                        <Calendar size={11} className="text-slate-400" />
                        <span className="text-[10px] text-slate-500 font-medium">Date:</span>
                        <input
                          type="date"
                          value={stdDate}
                          onChange={(e) => handleSetStudentDate(std.id, e.target.value)}
                          className="text-[11px] font-mono text-slate-800 bg-transparent border-0 p-0 focus:outline-none focus:ring-0 cursor-pointer"
                        />
                        {bulkCustomDates[std.id] && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleResetStudentDate(std.id);
                            }}
                            className="text-[9px] text-rose-500 hover:text-rose-700 font-bold ml-1"
                            title="Reset to default date"
                          >
                            ×
                          </button>
                        )}
                      </div>

                      {isSelected && assignedNo && (
                        <span className="font-mono text-[11px] font-bold text-blue-700 bg-white px-2 py-0.5 rounded border border-blue-200 shadow-2xs">
                          {assignedNo}
                        </span>
                      )}
                      <span className="text-[10px] font-semibold text-slate-500 hidden md:inline">DOB: {std.dob}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Issued Certificates History Log */}
        {certificates.length > 0 && (
          <div className="pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-bold text-xs text-slate-800">
                Recently Issued Certificates Registry ({certificates.length})
              </h4>
              <span className="text-[11px] text-slate-500">
                Auto-synced with Outward Register & Digital Archive
              </span>
            </div>
            <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
              {certificates.map(cert => (
                <div key={cert.id} className="p-2 flex items-center justify-between hover:bg-slate-50">
                  <div>
                    <span className="font-bold text-slate-900">{cert.studentName}</span>
                    <span className="text-slate-500 ml-2">({cert.type} • GR-{cert.grNo})</span>
                    <span className="text-blue-600 font-mono ml-2 font-semibold">No: {cert.certificateNo}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-500">{cert.issueDate}</span>
                    <button
                      onClick={() => handleDeleteCertificate(cert.id)}
                      className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                      title="Revoke / Delete"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Printable Area */}
      <div className="printable-area">
        {issuanceMode === 'single' ? (
          singleStudent && renderCertificateContent(singleStudent, 0)
        ) : (
          bulkSelectedStudents.length === 0 ? (
            <div className="p-12 text-center text-slate-400 bg-white rounded-xl border border-dashed border-slate-300">
              <Users size={36} className="mx-auto mb-2 text-slate-300" />
              <p className="font-semibold text-sm">No students selected for bulk certificate printing.</p>
              <p className="text-xs text-slate-500 mt-1">Check one or more students from the checklist above.</p>
            </div>
          ) : (
            <div>
              {bulkSelectedStudents.map((std, idx) => renderCertificateContent(std, idx))}
            </div>
          )
        )}
      </div>
    </div>
  );
};
