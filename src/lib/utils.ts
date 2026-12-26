import { StudentClass, ExamTerm, Teacher, StaffCategory } from '../types';

export function getStaffCategory(teacher: Partial<Teacher>): StaffCategory {
  if (teacher.staffCategory) return teacher.staffCategory;
  const nonTeachingDesignations = [
    'Junior Clerk',
    'Naib Qasid',
    'Lab Assistant',
    'Chowkidar',
    'Sweeper',
    'Accountant',
    'Office Superintendent',
    'Driver',
    'Mali',
    'Daftari',
    'Sanitary Worker',
    'Security Guard'
  ];
  if (teacher.designation && nonTeachingDesignations.includes(teacher.designation)) {
    return 'Non-Teaching';
  }
  return 'Teaching';
}

export function calculateGrade(percentage: number): { grade: string; remarks: string } {
  if (percentage >= 80) return { grade: 'A-1', remarks: 'Outstanding / Mumtaz' };
  if (percentage >= 70) return { grade: 'A', remarks: 'Excellent / Nihayat Umdah' };
  if (percentage >= 60) return { grade: 'B', remarks: 'Very Good / Umdah' };
  if (percentage >= 50) return { grade: 'C', remarks: 'Good / Munasib' };
  if (percentage >= 40) return { grade: 'D', remarks: 'Fair / Pass' };
  if (percentage >= 33) return { grade: 'E', remarks: 'Satisfactory' };
  return { grade: 'F', remarks: 'Fail / Needs Improvement' };
}

export function numberToWords(num: number): string {
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  if ((num = num.toString().length > 9 ? parseFloat(num.toString().slice(0, 9)) : num) === 0) return 'Zero';
  
  const n = ('000000000' + num).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return '';
  
  let str = '';
  str += (Number(n[1]) !== 0) ? (a[Number(n[1])] || b[Number(n[1][0])] + ' ' + a[Number(n[1][1])]) + 'Crore ' : '';
  str += (Number(n[2]) !== 0) ? (a[Number(n[2])] || b[Number(n[2][0])] + ' ' + a[Number(n[2][1])]) + 'Lakh ' : '';
  str += (Number(n[3]) !== 0) ? (a[Number(n[3])] || b[Number(n[3][0])] + ' ' + a[Number(n[3][1])]) + 'Thousand ' : '';
  str += (Number(n[4]) !== 0) ? (a[Number(n[4])] || b[Number(n[4][0])] + ' ' + a[Number(n[4][1])]) + 'Hundred ' : '';
  str += (Number(n[5]) !== 0) ? ((str !== '') ? 'and ' : '') + (a[Number(n[5])] || b[Number(n[5][0])] + ' ' + a[Number(n[5][1])]) : '';
  
  return str.trim();
}

const URDU_NUMBERS_0_TO_99: string[] = [
  'صفر', 'ایک', 'دو', 'تین', 'چار', 'پانچ', 'چھ', 'سات', 'آٹھ', 'نو', 'دس',
  'گیارہ', 'بارہ', 'تیرہ', 'چودہ', 'پندرہ', 'سولہ', 'سترہ', 'اٹھارہ', 'انیس', 'بیس',
  'اکیس', 'بائیس', 'تئیس', 'چوبیس', 'پچیس', 'چھبیس', 'ستائیس', 'اٹَھائیس', 'انتیس', 'تیس',
  'اکتیس', 'بتیس', 'تینتیس', 'چونتیس', 'پینتیس', 'چھتیس', 'سینتیس', 'اڑتیس', 'انتالیس', 'چالیس',
  'اکتالیس', 'بیالیس', 'تینتالیس', 'چوالیس', 'پینتالیس', 'چھیاالیس', 'سینتالیس', 'اڑتالیس', 'انچاس', 'پچاس',
  'اکاون', 'باون', 'ترپن', 'چون', 'پچپن', 'چھپن', 'ستانوے', 'اٹھاون', 'انسٹھ', 'ساٹھ',
  'اکسٹھ', 'باسٹھ', 'تریسٹھ', 'چونسٹھ', 'پینسٹھ', 'چھیاسٹھ', 'سڑسٹھ', 'اڑسٹھ', 'انہتر', 'ستر',
  'اکہتر', 'بہتر', 'تہتر', 'چوہتر', 'پچہتر', 'چھہتر', 'ستتر', 'اٹھتر', 'اناسی', 'اسی',
  'اکیاسی', 'بیاسی', 'تراسی', 'چوراسی', 'پچاسی', 'چھیاسی', 'ستاسی', 'اٹَھاسی', 'نواسی', 'نوے',
  'اکیانوے', 'بانوے', 'ترانوے', 'چورانوے', 'پچانوے', 'چھیانوے', 'ستانوے', 'اٹھانوے', 'ننانوے'
];

export function numberToWordsUrdu(num: number): string {
  if (!num || isNaN(num) || num <= 0) return 'صفر روپے فقط';
  const rounded = Math.round(num);
  if (rounded === 0) return 'صفر روپے فقط';

  const n = ('000000000' + rounded).slice(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return `${rounded} روپے فقط`;

  const crore = Number(n[1]);
  const lakh = Number(n[2]);
  const thousand = Number(n[3]);
  const hundred = Number(n[4]);
  const unit = Number(n[5]);

  const parts: string[] = [];
  if (crore > 0) parts.push(`${URDU_NUMBERS_0_TO_99[crore] || crore} کروڑ`);
  if (lakh > 0) parts.push(`${URDU_NUMBERS_0_TO_99[lakh] || lakh} لاکھ`);
  if (thousand > 0) parts.push(`${URDU_NUMBERS_0_TO_99[thousand] || thousand} ہزار`);
  if (hundred > 0) parts.push(`${URDU_NUMBERS_0_TO_99[hundred] || hundred} سو`);
  if (unit > 0) parts.push(`${URDU_NUMBERS_0_TO_99[unit] || unit}`);

  return `${parts.join(' ')} روپے فقط`.trim();
}

const SINDHI_NUMBERS_0_TO_99: string[] = [
  'ٻڙي', 'هڪ', 'ٻه', 'ٽي', 'چار', 'پنج', 'ڇهه', 'ست', 'اٺ', 'نو', 'ڏهه',
  'يارنهن', 'ٻارنهن', 'تيرنهن', 'چوڏنهن', 'پندرهن', 'سورهن', 'سترنهن', 'ارڙهن', 'اڻويهه', 'ويهه',
  'ايڪيهه', 'ٻاويهه', 'ٽيويهه', 'چوويهه', 'پنجيهه', 'ڇهويهه', 'ستاويهه', 'اٺاويهه', 'اڻٽيهه', 'ٽيهه',
  'ايڪٽيهه', 'ٻٽيهه', 'ٽيٽيهه', 'چوٽيهه', 'پنجٽيهه', 'ڇهٽيهه', 'ستٽيهه', 'اٺٽيهه', 'اڻيتاليهه', 'چاليهه',
  'ايڪيتاليهه', 'ٻيتاليهه', 'ٽيتاليهه', 'چوئيتاليهه', 'پنجيتاليهه', 'ڇهيتاليهه', 'ستيتاليهه', 'اٺيتاليهه', 'اڻپنجاهه', 'پنجاهه',
  'ايڪاون', 'ٻاون', 'ٽيونجاھ', 'چوئنجاهه', 'پنجونجاهه', 'ڇهونجاهه', 'ستونجاهه', 'اٺونجاهه', 'اڻهٺ', 'سٺ',
  'ايڪهٺ', 'ٻاهٺ', 'ٽيهٺ', 'چوڏهٺ', 'پنجيهٺ', 'ڇيههٺ', 'ستيهٺ', 'اٺيهٺ', 'اڻستر', 'ستر',
  'ايڪهتر', 'ٻاهتر', 'ٽيهتر', 'چوهتر', 'پنجيهتر', 'ڇيههتر', 'ستيهتر', 'اٺيهتر', 'اڻاسي', 'اسي',
  'ايڪاسي', 'ٻياسي', 'ٽياسي', 'چوئاسي', 'پنجاسي', 'ڇيهاسي', 'ستاسي', 'اٺاسي', 'اڻانوي', 'نوي',
  'ايڪانوي', 'ٻانوي', 'ٽانوي', 'چوئانوي', 'پنجانوي', 'ڇهانوي', 'ستانوي', 'اٺانوي', 'نواڻوي'
];

export function numberToWordsSindhi(num: number): string {
  if (!num || isNaN(num) || num <= 0) return 'ٻڙي رپيا فقط';
  const rounded = Math.round(num);
  if (rounded === 0) return 'ٻڙي رپيا فقط';

  const n = ('000000000' + rounded).slice(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return `${rounded} رپيا فقط`;

  const crore = Number(n[1]);
  const lakh = Number(n[2]);
  const thousand = Number(n[3]);
  const hundred = Number(n[4]);
  const unit = Number(n[5]);

  const parts: string[] = [];
  if (crore > 0) parts.push(`${SINDHI_NUMBERS_0_TO_99[crore] || crore} ڪروڙ`);
  if (lakh > 0) parts.push(`${SINDHI_NUMBERS_0_TO_99[lakh] || lakh} لک`);
  if (thousand > 0) parts.push(`${SINDHI_NUMBERS_0_TO_99[thousand] || thousand} هزار`);
  if (hundred > 0) parts.push(`${SINDHI_NUMBERS_0_TO_99[hundred] || hundred} سئو`);
  if (unit > 0) parts.push(`${SINDHI_NUMBERS_0_TO_99[unit] || unit}`);

  return `${parts.join(' ')} رپيا فقط`.trim();
}

export function getAmountInWordsByLanguage(
  amount: number,
  language: 'english' | 'urdu' | 'sindhi' = 'english'
): string {
  if (language === 'urdu') {
    return numberToWordsUrdu(amount);
  }
  if (language === 'sindhi') {
    return numberToWordsSindhi(amount);
  }
  return amount > 0 ? `Rupees ${numberToWords(Math.round(amount))} Only` : 'Zero Rupees Only';
}

export function formatDateToWords(dateStr: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;

  const ordinals = [
    '', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth',
    'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth',
    'Twenty-First', 'Twenty-Second', 'Twenty-Third', 'Twenty-Fourth', 'Twenty-Fifth', 'Twenty-Sixth', 'Twenty-Seventh', 'Twenty-Eighth', 'Twenty-Ninth', 'Thirtieth',
    'Thirty-First'
  ];

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const day = date.getDate();
  const month = months[date.getMonth()];
  const year = date.getFullYear();

  const dayInWords = ordinals[day] || numberToWords(day);
  const yearInWords = numberToWords(year);

  return `${dayInWords} ${month} ${yearInWords}`;
}

export function formatDateToSindhiWords(dateStr: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  
  const months = [
    'January (جنوري)', 'February (فيبروري)', 'March (مارچ)', 'April (اپريل)',
    'May (مئي)', 'June (جون)', 'July (جولاءِ)', 'August (آگسٽ)',
    'September (سيپٽمبر)', 'October (آڪٽوبر)', 'November (نومبر)', 'December (ڊسمبر)'
  ];

  const day = date.getDate();
  const month = months[date.getMonth()];
  const year = date.getFullYear();

  return `${numberToWords(day)} ${month} ${numberToWords(year)}`;
}

export function triggerPrint(orientation: 'portrait' | 'landscape' = 'portrait', pageMargin: string = '3mm') {
  let styleEl = document.getElementById('print-orientation-style') as HTMLStyleElement;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'print-orientation-style';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@page { size: A4 ${orientation}; margin: ${pageMargin}; }`;
  document.body.setAttribute('data-print-orientation', orientation);

  if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    console.log('Mobile print invoked');
  }
  setTimeout(() => {
    window.print();
  }, 120);
}

export function generateQrUrl(data: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(data)}`;
}

export const ALL_CLASSES: StudentClass[] = [
  'Kachi',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8'
];

export const ALL_TERMS: ExamTerm[] = [
  '1st Term',
  'Mid Term',
  '2nd Term',
  'Annual Examination',
  'Monthly Test'
];

export function getAcademicSession(dateStr?: string): string {
  if (!dateStr) return '2024-2025';
  const parts = dateStr.split('-');
  const year = parseInt(parts[0], 10);
  if (isNaN(year)) return '2024-2025';
  return `${year}-${year + 1}`;
}

export function extractYearFromDate(dateOrYear?: string | number): number {
  if (!dateOrYear) return new Date().getFullYear();
  if (typeof dateOrYear === 'number') {
    if (dateOrYear > 1900 && dateOrYear < 2100) return dateOrYear;
    return new Date().getFullYear();
  }
  const str = String(dateOrYear).trim();
  const parts = str.split(/[\/\-\.]/);
  if (parts[0] && parts[0].length === 4) {
    const y = parseInt(parts[0], 10);
    if (!isNaN(y) && y > 1900 && y < 2100) return y;
  }
  if (parts[2] && parts[2].length === 4) {
    const y = parseInt(parts[2], 10);
    if (!isNaN(y) && y > 1900 && y < 2100) return y;
  }
  const parsed = new Date(str).getFullYear();
  return isNaN(parsed) ? new Date().getFullYear() : parsed;
}

export function getCategoryPrefixCode(category?: string): string {
  if (!category) return 'LTR';
  const c = category.toLowerCase().trim();
  if (c.includes('leaving') || c.includes('slc') || c.includes('school leaving')) return 'SLC';
  if (c.includes('age') || c.includes('dob') || c.includes('age certificate')) return 'AGE';
  if (c.includes('character') || c.includes('char')) return 'CHAR';
  if (c.includes('bonafide') || c.includes('bona')) return 'BONA';
  if (c.includes('provisional') || c.includes('prov')) return 'PROV';
  if (c.includes('merit')) return 'MERIT';
  if (c.includes('sports')) return 'SPORTS';
  if (c.includes('cert')) return 'CERT';
  if (c.includes('leave')) return 'LEAVE';
  if (c.includes('teach') || c.includes('staff') || c.includes('reliev') || c.includes('join')) return 'TCH';
  if (c.includes('bisp')) return 'BISP';
  if (c.includes('result') || c.includes('exam') || c.includes('mark') || c.includes('gazette') || c.includes('omr')) return 'RESULT';
  if (c.includes('finan') || c.includes('budget') || c.includes('conting')) return 'FIN';
  if (c.includes('letter') || c.includes('official') || c.includes('dak')) return 'LTR';

  const clean = category.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return clean.slice(0, 5) || 'DOC';
}

export function parseDateToTime(dateStr?: string): number {
  if (!dateStr) return 0;
  const s = String(dateStr).trim();
  // YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = s.match(/^(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})/);
  if (ymdMatch) {
    const y = parseInt(ymdMatch[1], 10);
    const m = parseInt(ymdMatch[2], 10) - 1;
    const d = parseInt(ymdMatch[3], 10);
    return new Date(y, m, d).getTime();
  }
  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = s.match(/^(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{4})/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10) - 1;
    const y = parseInt(dmyMatch[3], 10);
    return new Date(y, m, d).getTime();
  }
  const parsed = new Date(s).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

export function extractOutwardSequenceNumber(numStr?: string): number {
  if (!numStr) return 0;
  const clean = String(numStr).trim();
  const parts = clean.split(/[\/\-_]/).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const n = parseInt(parts[i], 10);
    if (!isNaN(n) && n > 0 && n < 1900) {
      return n;
    }
  }
  const match = clean.match(/(\d+)$/);
  if (match) {
    const n = parseInt(match[1], 10);
    if (!isNaN(n) && n < 1900) return n;
  }
  return 0;
}

export function sortOutwardRecords<T extends { dispatchDate?: string; date?: string; dispatchNo?: string; outwardNo?: string }>(
  records: T[], 
  ascending: boolean = true
): T[] {
  return [...records].sort((a, b) => {
    // 1. Primary Sort: Date of Issue
    const dateA = parseDateToTime(a.dispatchDate || a.date);
    const dateB = parseDateToTime(b.dispatchDate || b.date);
    if (dateA !== dateB) {
      return ascending ? dateA - dateB : dateB - dateA;
    }

    // 2. Secondary Sort: Outward / Dispatch Sequence Number
    const numA = extractOutwardSequenceNumber(a.dispatchNo || a.outwardNo);
    const numB = extractOutwardSequenceNumber(b.dispatchNo || b.outwardNo);
    return ascending ? numA - numB : numB - numA;
  });
}

export function generateOutwardNumber(records: any[], category?: string, dateOrYear?: string | number): string {
  const targetYear = extractYearFromDate(dateOrYear);
  const catCode = getCategoryPrefixCode(category);

  if (!records || records.length === 0) {
    return '01';
  }

  // Filter records matching the category and target year of issue
  const relevantRecords = records.filter(r => {
    const rCat = r.category || r.type || '';
    const rNo = (r.dispatchNo || r.outwardNo || r.certificateNo || '').toUpperCase();
    const rDate = r.dispatchDate || r.date || '';
    const rYear = extractYearFromDate(rDate || rNo);

    const matchesCategory = !category || category === 'all' ||
      getCategoryPrefixCode(rCat) === catCode ||
      rNo.includes(`/${catCode}/`) || rNo.includes(`-${catCode}-`) || rNo.includes(`/${catCode}-`) || rNo.includes(`GBELS/${catCode}/`);

    // Ensure sequence aligns with the target issue year
    const matchesYear = rYear === targetYear || rNo.includes(`/${targetYear}/`);

    return matchesCategory && matchesYear;
  });

  const seqNumbers = relevantRecords.map(r => {
    return extractOutwardSequenceNumber(r.dispatchNo || r.outwardNo || r.certificateNo);
  }).filter(n => n > 0);

  const nextSeq = seqNumbers.length > 0 ? Math.max(...seqNumbers) + 1 : 1;
  return nextSeq < 10 ? `0${nextSeq}` : `${nextSeq}`;
}

export function generateFullOutwardNo(records: any[], category: string = 'Official Letter', dateOrYear?: string | number, schoolPrefix: string = 'GBELS'): string {
  const targetYear = extractYearFromDate(dateOrYear);
  const catCode = getCategoryPrefixCode(category);
  const nextSeq = generateOutwardNumber(records, category, dateOrYear);

  if (['SLC', 'AGE', 'CHAR', 'BONA', 'PROV', 'MERIT', 'SPORTS', 'CERT'].includes(catCode)) {
    return `${schoolPrefix}/${catCode}/${targetYear}/${nextSeq}`;
  }
  return `${schoolPrefix}/OUT/${catCode}/${targetYear}/${nextSeq}`;
}

export function healAndNormalizeOutwardRecords(
  records: any[],
  leaves: any[] = [],
  certificates: any[] = [],
  archive: any[] = [],
  schoolPrefix: string = 'GBELS'
) {
  if (!records || records.length === 0) {
    return { records: [], leaves, certificates, archive };
  }

  // Map of old outward / dispatch number -> normalized outward number
  const numberMap = new Map<string, string>();

  // Ensure each record has both dispatchNo and outwardNo, and dates are synced without losing custom/issued numbers
  const healedRecords: any[] = records.map((r, idx) => {
    const dateStr = r.dispatchDate || r.date || new Date().toISOString().split('T')[0];
    const cat = r.category || 'Official Letter';
    const catCode = getCategoryPrefixCode(cat);
    const existingNo = r.dispatchNo || r.outwardNo;

    let finalNo = existingNo;
    if (!finalNo || finalNo === 'PENDING / AUTO' || finalNo === 'ERR') {
      const year = extractYearFromDate(dateStr);
      const seq = (idx + 1) < 10 ? `0${idx + 1}` : `${idx + 1}`;
      finalNo = ['SLC', 'AGE', 'CHAR', 'BONA', 'PROV', 'MERIT', 'SPORTS', 'CERT'].includes(catCode)
        ? `${schoolPrefix}/${catCode}/${year}/${seq}`
        : `${schoolPrefix}/OUT/${catCode}/${year}/${seq}`;
    }

    if (existingNo && existingNo !== finalNo) {
      numberMap.set(existingNo, finalNo);
    }

    return {
      ...r,
      id: r.id || `out-${Date.now()}-${idx}`,
      dispatchNo: finalNo,
      outwardNo: finalNo,
      dispatchDate: dateStr,
      date: dateStr,
      category: cat,
      subject: r.subject || 'Official Correspondence',
      recipient: r.recipient || r.addressedTo || 'District Education Officer'
    };
  });

  // Keep records sorted primarily by date, then by outward sequence number
  const sortedHealed = sortOutwardRecords(healedRecords);

  // Update references in leaves, certificates, and archive
  const updatedLeaves = leaves.map(l => {
    if (l.outwardNo && numberMap.has(l.outwardNo)) {
      return { ...l, outwardNo: numberMap.get(l.outwardNo) };
    }
    return l;
  });

  const updatedCertificates = certificates.map(c => {
    if (c.certificateNo && numberMap.has(c.certificateNo)) {
      return { ...c, certificateNo: numberMap.get(c.certificateNo) };
    }
    if (c.outwardNo && numberMap.has(c.outwardNo)) {
      return { ...c, outwardNo: numberMap.get(c.outwardNo) };
    }
    return c;
  });

  const updatedArchive = archive.map(a => {
    let changed = false;
    const item = { ...a };
    if (item.refNo && numberMap.has(item.refNo)) {
      item.refNo = numberMap.get(item.refNo);
      changed = true;
    }
    if (item.outwardNo && numberMap.has(item.outwardNo)) {
      item.outwardNo = numberMap.get(item.outwardNo);
      changed = true;
    }
    if (item.dispatchNo && numberMap.has(item.dispatchNo)) {
      item.dispatchNo = numberMap.get(item.dispatchNo);
      changed = true;
    }
    return changed ? item : a;
  });

  return {
    records: sortedHealed,
    leaves: updatedLeaves,
    certificates: updatedCertificates,
    archive: updatedArchive
  };
}

export type TextCaseType = 'uppercase' | 'lowercase' | 'titlecase' | 'sentencecase';

export function transformTextCase(
  text: string | undefined | null,
  caseType: TextCaseType
): string {
  if (!text) return '';
  const str = String(text);
  if (!str.trim()) return '';

  if (caseType === 'uppercase') {
    return str.toUpperCase();
  }
  if (caseType === 'lowercase') {
    return str.toLowerCase();
  }
  if (caseType === 'titlecase') {
    return str.toLowerCase().replace(/(?:^|\s|-|\/|\(|\.)\S/g, (match) => match.toUpperCase());
  }
  if (caseType === 'sentencecase') {
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
  }
  return str;
}

export interface ServiceDuration {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  formattedEnglish: string; // e.g. "10 Years, 4 Months, 12 Days"
  formattedShort: string;   // e.g. "10y 4m 12d"
  formattedSindhi: string;  // e.g. "10 سال، 4 مهينا، 12 ڏينهن"
}

/**
 * Calculates exact service duration between a start date and an end date (defaults to today).
 * Accurately accounts for varying month lengths and leap years.
 */
export function calculateServiceDuration(
  startDateStr?: string,
  endDateInput: Date | string = new Date()
): ServiceDuration | null {
  if (!startDateStr || !startDateStr.trim()) return null;
  const start = new Date(startDateStr);
  if (isNaN(start.getTime())) return null;

  const endDate = typeof endDateInput === 'string' ? new Date(endDateInput) : endDateInput;
  if (isNaN(endDate.getTime())) return null;

  if (start > endDate) {
    return {
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      formattedEnglish: '0 Days (Future Date)',
      formattedShort: '0d',
      formattedSindhi: '0 ڏينهن (تازو تاريخ)'
    };
  }

  let years = endDate.getFullYear() - start.getFullYear();
  let months = endDate.getMonth() - start.getMonth();
  let days = endDate.getDate() - start.getDate();

  if (days < 0) {
    months -= 1;
    // Days in previous month
    const prevMonthLastDay = new Date(endDate.getFullYear(), endDate.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const diffTime = Math.abs(endDate.getTime() - start.getTime());
  const totalDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  // Build English text
  const partsEn: string[] = [];
  if (years > 0) partsEn.push(`${years} ${years === 1 ? 'Year' : 'Years'}`);
  if (months > 0) partsEn.push(`${months} ${months === 1 ? 'Month' : 'Months'}`);
  if (days > 0 || partsEn.length === 0) partsEn.push(`${days} ${days === 1 ? 'Day' : 'Days'}`);
  const formattedEnglish = partsEn.join(', ');

  // Short format
  const shortParts: string[] = [];
  if (years > 0) shortParts.push(`${years}y`);
  if (months > 0) shortParts.push(`${months}m`);
  if (days > 0 || shortParts.length === 0) shortParts.push(`${days}d`);
  const formattedShort = shortParts.join(' ');

  // Sindhi text
  const partsSd: string[] = [];
  if (years > 0) partsSd.push(`${years} سال`);
  if (months > 0) partsSd.push(`${months} مهينا`);
  if (days > 0 || partsSd.length === 0) partsSd.push(`${days} ڏينهن`);
  const formattedSindhi = partsSd.join('، ');

  return {
    years,
    months,
    days,
    totalDays,
    formattedEnglish,
    formattedShort,
    formattedSindhi
  };
}
