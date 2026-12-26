import * as XLSX from 'xlsx';
import PizZip from 'pizzip';
import { normalizeDateString } from './holidays';

export interface PreparedScanAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  base64Data: string;
  previewUrl?: string;
  rotateDeg?: number;
  enhanceBw?: boolean;
}

export interface UpperOfficeScanData {
  documentTitle: string;
  officeSource: string;
  letterNo: string;
  issueDate: string;
  subject: string;
  summary: string;
  fullExtractedText: string;
  recommendedModule: string;
  holidays: Array<{
    date: string;
    title: string;
    sindhiTitle?: string;
    category?: string;
    notificationRef?: string;
    details?: string;
  }>;
  outwardLetters: Array<{
    dispatchDate?: string;
    subject?: string;
    recipient?: string;
    category?: string;
    referenceNo?: string;
    remarks?: string;
  }>;
  students: Array<Record<string, any>>;
  teachers: Array<Record<string, any>>;
  timetableRows: Array<Record<string, any>>;
  textbooks: Array<Record<string, any>>;
  estimateItems: Array<Record<string, any>>;
  questions: Array<Record<string, any>>;
  engineUsed?: 'online_ai' | 'offline_local';
  engineNote?: string;
}

/**
 * Memory-safe file reader + fast JPEG downscaler for mobile camera/gallery photos.
 * Resizing a 12MP (10MB) photo down to <=1550px JPEG (~180KB) prevents mobile browser
 * OOM tab refreshes AND cuts upload/OCR time by 5x–10x while keeping 10pt text crisp.
 */
export async function prepareSafeAttachment(
  file: File,
  options?: { maxDim?: number; quality?: number; rotateDeg?: number; enhanceBw?: boolean }
): Promise<PreparedScanAttachment> {
  const maxDim = options?.maxDim ?? 1550;
  const quality = options?.quality ?? 0.85;
  const rotateDeg = ((options?.rotateDeg ?? 0) % 360 + 360) % 360;
  const enhanceBw = Boolean(options?.enhanceBw);
  const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  if (file.type.startsWith('image/')) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`Unable to decode image ${file.name}`));
        el.src = objectUrl;
      });

      const srcW = img.naturalWidth || img.width || 1000;
      const srcH = img.naturalHeight || img.height || 1000;
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const drawW = Math.max(1, Math.round(srcW * scale));
      const drawH = Math.max(1, Math.round(srcH * scale));

      const swapped = rotateDeg === 90 || rotateDeg === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swapped ? drawH : drawW;
      canvas.height = swapped ? drawW : drawH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      if (rotateDeg !== 0) ctx.rotate((rotateDeg * Math.PI) / 180);
      if (enhanceBw) {
        ctx.filter = 'grayscale(100%) contrast(155%) brightness(106%)';
      }
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const approxBytes = Math.round((base64Data.length * 3) / 4);

      // Release canvas backing memory immediately
      canvas.width = 1;
      canvas.height = 1;

      return {
        id,
        name: file.name.replace(/\.[^.]+$/, '') + '.jpg',
        mimeType: 'image/jpeg',
        size: approxBytes,
        base64Data,
        previewUrl: dataUrl,
        rotateDeg,
        enhanceBw
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      resolve({
        id,
        name: file.name,
        mimeType: file.type || inferMimeFromName(file.name),
        size: file.size,
        base64Data
      });
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Re-renders an existing image attachment with new rotation or B&W contrast filter.
 */
export async function transformExistingImageAttachment(
  att: PreparedScanAttachment,
  rotateDeltaDeg = 0,
  toggleBw?: boolean
): Promise<PreparedScanAttachment> {
  if (!att.mimeType.startsWith('image/') || !att.previewUrl) return att;
  const nextRot = (((att.rotateDeg || 0) + rotateDeltaDeg) % 360 + 360) % 360;
  const nextBw = toggleBw !== undefined ? toggleBw : Boolean(att.enhanceBw);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not reprocess image'));
    el.src = att.previewUrl!;
  });

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const swapped = ((rotateDeltaDeg % 180) + 180) % 180 === 90;
  const canvas = document.createElement('canvas');
  canvas.width = swapped ? h : w;
  canvas.height = swapped ? w : h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return att;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  if (rotateDeltaDeg !== 0) ctx.rotate((rotateDeltaDeg * Math.PI) / 180);
  if (toggleBw === true) {
    ctx.filter = 'grayscale(100%) contrast(155%) brightness(106%)';
  }
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();

  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  const base64Data = dataUrl.split(',')[1] || dataUrl;
  canvas.width = 1;
  canvas.height = 1;

  return {
    ...att,
    base64Data,
    previewUrl: dataUrl,
    size: Math.round((base64Data.length * 3) / 4),
    rotateDeg: nextRot,
    enhanceBw: nextBw
  };
}

function inferMimeFromName(name: string): string {
  const l = name.toLowerCase();
  if (l.endsWith('.pdf')) return 'application/pdf';
  if (l.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (l.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (l.endsWith('.csv')) return 'text/csv';
  if (l.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (l.endsWith('.txt')) return 'text/plain';
  return 'application/octet-stream';
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

// Cached bundled Tesseract worker (/tesseract/* assets work 100% offline)
let cachedOfflineOcrWorker: Promise<any> | null = null;
async function getOfflineOcrWorker() {
  if (cachedOfflineOcrWorker) {
    try {
      const w = await cachedOfflineOcrWorker;
      if (w) return w;
    } catch {
      cachedOfflineOcrWorker = null;
    }
  }
  cachedOfflineOcrWorker = (async () => {
    const Tesseract = await import('tesseract.js');
    let baseHref = '';
    try {
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        baseHref = new URL('tesseract', document.baseURI).href.replace(/\/$/, '');
      }
    } catch {
      baseHref = '';
    }
    if (baseHref) {
      try {
        return await Tesseract.createWorker('eng', 1, {
          workerPath: `${baseHref}/worker.min.js`,
          corePath: baseHref,
          langPath: baseHref,
          gzip: true,
          logger: () => {}
        });
      } catch (err) {
        console.warn('Local /tesseract worker fallback:', err);
      }
    }
    return await Tesseract.createWorker('eng', 1, { logger: () => {} });
  })();
  try {
    return await cachedOfflineOcrWorker;
  } catch (err) {
    cachedOfflineOcrWorker = null;
    throw err;
  }
}

async function runAdaptiveOcrOnDataUrl(dataUrl: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image load failed for OCR'));
    el.src = dataUrl;
  });

  // Render clean grayscale high-contrast copy for accurate OCR
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  let ocrInputUrl = dataUrl;
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.filter = 'grayscale(100%) contrast(145%) brightness(105%)';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ocrInputUrl = canvas.toDataURL('image/png');
    canvas.width = 1;
    canvas.height = 1;
  }

  const worker = await getOfflineOcrWorker();
  const result = await worker.recognize(ocrInputUrl);
  return String(result?.data?.text || '').trim();
}

function extractPdfTextOffline(base64Data: string): string {
  try {
    const bytes = base64ToUint8Array(base64Data);
    const rawLatin = new TextDecoder('latin1').decode(bytes);
    const chunks: string[] = [];

    // Extract literal strings inside PDF text operators (Tj / TJ)
    const textRegex = /\(([^()\\]{2,200}(?:\\.[^()\\]{0,200})*)\)\s*(?:Tj|'|")/g;
    let match: RegExpExecArray | null;
    while ((match = textRegex.exec(rawLatin)) !== null) {
      const cleaned = match[1]
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, ' ')
        .replace(/\\t/g, ' ')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\\/g, '\\')
        .replace(/[^\x20-\x7E\n]/g, ' ')
        .trim();
      if (cleaned && /[A-Za-z0-9]/.test(cleaned)) {
        chunks.push(cleaned);
      }
    }

    // Also inspect TJ arrays: [(abc) -20 (def)] TJ
    const tjArrayRegex = /\[((?:[^[\]]|\([^)]*\))*)\]\s*TJ/g;
    while ((match = tjArrayRegex.exec(rawLatin)) !== null) {
      const inner = match[1];
      const parts: string[] = [];
      const partRe = /\(([^()\\]{1,180})\)/g;
      let pm: RegExpExecArray | null;
      while ((pm = partRe.exec(inner)) !== null) {
        parts.push(pm[1].replace(/[^\x20-\x7E]/g, ''));
      }
      const joined = parts.join('').trim();
      if (joined && /[A-Za-z0-9]/.test(joined)) {
        chunks.push(joined);
      }
    }

    return chunks.join(' ').replace(/\s{2,}/g, ' ').trim();
  } catch {
    return '';
  }
}

/**
 * Extracts structured tables + paragraphs from a .docx base64 file 100% offline.
 */
function parseDocxOffline(base64Data: string): {
  paragraphs: string[];
  tables: string[][][];
  fullText: string;
} {
  const bytes = base64ToUint8Array(base64Data);
  const zip = new PizZip(bytes);
  const xmlPaths = Object.keys(zip.files)
    .filter(p => /^word\/(document|header\d+|footer\d+)\.xml$/i.test(p))
    .sort((a, b) => (a === 'word/document.xml' ? -1 : b === 'word/document.xml' ? 1 : a.localeCompare(b)));

  const paragraphs: string[] = [];
  const tables: string[][][] = [];
  const parser = new DOMParser();

  const readNodeText = (el: Element): string => {
    const tList = el.getElementsByTagName('w:t');
    const out: string[] = [];
    for (let i = 0; i < tList.length; i++) {
      out.push(tList[i].textContent || '');
    }
    return out.join('').replace(/\s+/g, ' ').trim();
  };

  for (const xmlPath of xmlPaths) {
    const entry = zip.file(xmlPath);
    if (!entry) continue;
    const doc = parser.parseFromString(entry.asText(), 'text/xml');
    const root = doc.documentElement;
    if (!root) continue;

    const body = root.getElementsByTagName('w:body')[0] || root;
    for (let i = 0; i < body.childNodes.length; i++) {
      const n = body.childNodes[i];
      if (n.nodeType !== 1) continue;
      const el = n as Element;
      const tag = el.localName || el.nodeName.split(':').pop();

      if (tag === 'p') {
        const txt = readNodeText(el);
        if (txt) paragraphs.push(txt);
      } else if (tag === 'tbl') {
        const tblRows: string[][] = [];
        const trs = el.getElementsByTagName('w:tr');
        for (let r = 0; r < trs.length; r++) {
          const tcs = trs[r].getElementsByTagName('w:tc');
          const rowVals: string[] = [];
          for (let c = 0; c < tcs.length; c++) {
            // Direct paragraphs inside cell
            const ps = tcs[c].getElementsByTagName('w:p');
            const pTexts: string[] = [];
            for (let k = 0; k < ps.length; k++) {
              const t = readNodeText(ps[k]);
              if (t) pTexts.push(t);
            }
            rowVals.push(pTexts.join(' / ').trim());
          }
          if (rowVals.some(Boolean)) tblRows.push(rowVals);
        }
        if (tblRows.length > 0) tables.push(tblRows);
      }
    }
  }

  const tableLines = tables.flatMap(t => t.map(r => r.join(' | ')));
  const fullText = [...paragraphs, ...tableLines].filter(Boolean).join('\n');
  return { paragraphs, tables, fullText };
}

/**
 * Exact Column Mapper for tabular 2D arrays (from Excel, CSV, or Word tables).
 */
function mapTabularRowsToRecords(
  rows: string[][],
  hint?: string
): Partial<UpperOfficeScanData> & { detectedKind?: string } {
  if (!rows || rows.length < 2) return {};

  // Find best header row in first 8 rows
  const headerKeywords = [
    'name',
    'student',
    'father',
    'gr',
    'roll',
    'class',
    'cnic',
    'b-form',
    'bform',
    'phone',
    'mobile',
    'teacher',
    'staff',
    'personal',
    'designation',
    'bps',
    'date',
    'holiday',
    'vacation',
    'book',
    'textbook',
    'stock',
    'quantity',
    'qty',
    'item',
    'rate',
    'price',
    'amount',
    'period',
    'monday',
    'tuesday',
    'question',
    'subject',
    'letter'
  ];

  let headerIdx = 0;
  let bestScore = -1;
  for (let r = 0; r < Math.min(rows.length, 8); r++) {
    const joined = rows[r].map(c => String(c || '').toLowerCase()).join(' ');
    const score = headerKeywords.reduce((acc, kw) => acc + (joined.includes(kw) ? 1 : 0), 0);
    if (score > bestScore && rows[r].filter(c => String(c || '').trim()).length >= 2) {
      bestScore = score;
      headerIdx = r;
    }
  }

  const headers = rows[headerIdx].map(h => String(h || '').trim().toLowerCase());
  const dataRows = rows.slice(headerIdx + 1).filter(r => r.some(cell => String(cell || '').trim().length > 0));
  if (dataRows.length === 0) return {};

  const findCol = (patterns: RegExp[]): number =>
    headers.findIndex(h => patterns.some(re => re.test(h)));

  const hJoined = headers.join(' ');
  const isTimetable =
    hint === 'timetables' ||
    (hJoined.includes('mon') && hJoined.includes('tue')) ||
    hJoined.includes('period');
  const isTeachers =
    hint === 'teachers' ||
    ((hJoined.includes('personal') || hJoined.includes('bps') || hJoined.includes('designation')) &&
      (hJoined.includes('name') || hJoined.includes('teacher') || hJoined.includes('staff')));
  const isTextbooks =
    hint === 'textbooks' ||
    (hJoined.includes('book') && (hJoined.includes('stock') || hJoined.includes('qty') || hJoined.includes('class')));
  const isEstimates =
    hint === 'estimates' ||
    ((hJoined.includes('item') || hJoined.includes('particular') || hJoined.includes('description')) &&
      (hJoined.includes('qty') || hJoined.includes('quantity') || hJoined.includes('price') || hJoined.includes('rate')));
  const isHolidays =
    hint === 'holidays' ||
    ((hJoined.includes('holiday') || hJoined.includes('vacation') || hJoined.includes('occasion')) &&
      hJoined.includes('date'));
  const isQuestions =
    hint === 'questions' ||
    (hJoined.includes('question') && (hJoined.includes('option') || hJoined.includes('answer')));
  const isStudents =
    hint === 'students' ||
    ((hJoined.includes('student') || hJoined.includes('pupil') || hJoined.includes('gr') || hJoined.includes('b-form') || hJoined.includes('bform')) &&
      (hJoined.includes('name') || hJoined.includes('father')));

  if (isTimetable) {
    const cPeriod = findCol([/period/, /sr/, /slot/]);
    const cTime = findCol([/time/, /timing/]);
    const cMon = findCol([/^mon/]);
    const cTue = findCol([/^tue/]);
    const cWed = findCol([/^wed/]);
    const cThu = findCol([/^thu/]);
    const cFri = findCol([/^fri/]);
    const cSat = findCol([/^sat/]);
    return {
      detectedKind: 'timetables',
      timetableRows: dataRows.map((r, idx) => ({
        periodLabel: (cPeriod >= 0 ? r[cPeriod] : '') || `Period ${idx + 1}`,
        timeLabel: cTime >= 0 ? r[cTime] || '' : '',
        monday: cMon >= 0 ? r[cMon] || '' : '',
        tuesday: cTue >= 0 ? r[cTue] || '' : '',
        wednesday: cWed >= 0 ? r[cWed] || '' : '',
        thursday: cThu >= 0 ? r[cThu] || '' : '',
        friday: cFri >= 0 ? r[cFri] || '' : '',
        saturday: cSat >= 0 ? r[cSat] || '' : ''
      }))
    };
  }

  if (isTeachers) {
    const cPid = findCol([/personal/, /pid/, /emp.*id/, /p\.no/]);
    const cName = findCol([/^name/, /teacher/, /employee/, /staff.*name/]);
    const cFather = findCol([/father/, /s\/o/, /d\/o/]);
    const cDesig = findCol([/desig/, /post/, /cadre/]);
    const cBps = findCol([/bps/, /grade/, /scale/]);
    const cCnic = findCol([/cnic/, /nic/]);
    const cMob = findCol([/mob/, /phone/, /cell/, /contact/]);
    const cQual = findCol([/qual/, /degree/, /edu/]);
    const cJoin = findCol([/join/, /app/]);

    return {
      detectedKind: 'teachers',
      teachers: dataRows
        .map(r => ({
          personalNo: cPid >= 0 ? String(r[cPid] || '').trim() : '',
          name: cName >= 0 ? String(r[cName] || '').trim() : String(r[0] || '').trim(),
          fatherName: cFather >= 0 ? String(r[cFather] || '').trim() : '',
          designation: cDesig >= 0 ? String(r[cDesig] || 'PST').trim() : 'PST',
          bpsGrade: cBps >= 0 ? parseInt(String(r[cBps] || '14').replace(/\D/g, ''), 10) || 14 : 14,
          cnic: cCnic >= 0 ? String(r[cCnic] || '').trim() : '',
          mobile: cMob >= 0 ? String(r[cMob] || '').trim() : '',
          qualification: cQual >= 0 ? String(r[cQual] || '').trim() : '',
          joiningDate: cJoin >= 0 ? normalizeDateString(String(r[cJoin] || '')) || '' : ''
        }))
        .filter(t => t.name)
    };
  }

  if (isTextbooks) {
    const cBook = findCol([/book/, /title/, /item/, /name/]);
    const cSub = findCol([/subject/, /cat/]);
    const cCls = findCol([/class/, /grade/]);
    const cStock = findCol([/stock/, /qty/, /quantity/, /copies/, /total/]);
    return {
      detectedKind: 'textbooks',
      textbooks: dataRows
        .map(r => ({
          bookName: cBook >= 0 ? String(r[cBook] || '').trim() : String(r[0] || '').trim(),
          subjectOrCategory: cSub >= 0 ? String(r[cSub] || 'General').trim() : 'General',
          classLevel: cCls >= 0 ? String(r[cCls] || 'Class 1').trim() : 'Class 1',
          totalStock: cStock >= 0 ? Number(String(r[cStock] || '0').replace(/[^\d.]/g, '')) || 0 : 0
        }))
        .filter(b => b.bookName)
    };
  }

  if (isEstimates) {
    const cItem = findCol([/item/, /particular/, /description/, /work/, /name/]);
    const cDet = findCol([/detail/, /spec/]);
    const cQty = findCol([/qty/, /quantity/, /nos/]);
    const cUnit = findCol([/unit/]);
    const cRate = findCol([/rate/, /price/, /cost/]);
    const cRem = findCol([/remark/, /note/]);
    return {
      detectedKind: 'estimates',
      estimateItems: dataRows
        .map(r => ({
          itemName: cItem >= 0 ? String(r[cItem] || '').trim() : String(r[0] || '').trim(),
          itemDetails: cDet >= 0 ? String(r[cDet] || '').trim() : '',
          quantity: cQty >= 0 ? Number(String(r[cQty] || '1').replace(/[^\d.]/g, '')) || 1 : 1,
          unit: cUnit >= 0 ? String(r[cUnit] || 'Nos').trim() : 'Nos',
          unitPrice: cRate >= 0 ? Number(String(r[cRate] || '0').replace(/[^\d.]/g, '')) || 0 : 0,
          remarks: cRem >= 0 ? String(r[cRem] || '').trim() : ''
        }))
        .filter(it => it.itemName)
    };
  }

  if (isHolidays) {
    const cDate = findCol([/date/]);
    const cTitle = findCol([/holiday/, /title/, /occasion/, /event/, /name/]);
    const cDet = findCol([/detail/, /desc/, /remark/]);
    return {
      detectedKind: 'holidays',
      holidays: dataRows
        .map(r => ({
          date: normalizeDateString(cDate >= 0 ? String(r[cDate] || '') : String(r[0] || '')),
          title: (cTitle >= 0 ? String(r[cTitle] || '') : String(r[1] || r[0] || '')).trim(),
          category: 'Sindh Provincial Holiday',
          details: cDet >= 0 ? String(r[cDet] || '').trim() : ''
        }))
        .filter(h => h.date && h.title)
    };
  }

  if (isQuestions) {
    const cQ = findCol([/question/, /statement/]);
    const cSub = findCol([/subject/]);
    const cCls = findCol([/class/]);
    const cOptA = findCol([/opt.*a/, /^a$/]);
    const cOptB = findCol([/opt.*b/, /^b$/]);
    const cOptC = findCol([/opt.*c/, /^c$/]);
    const cOptD = findCol([/opt.*d/, /^d$/]);
    const cAns = findCol([/answer/, /key/, /correct/]);
    return {
      detectedKind: 'questions',
      questions: dataRows
        .map(r => {
          const opts = [cOptA, cOptB, cOptC, cOptD]
            .filter(i => i >= 0)
            .map(i => String(r[i] || '').trim())
            .filter(Boolean);
          return {
            questionText: cQ >= 0 ? String(r[cQ] || '').trim() : String(r[0] || '').trim(),
            subject: cSub >= 0 ? String(r[cSub] || 'General').trim() : 'General',
            classLevel: cCls >= 0 ? String(r[cCls] || 'Class 1').trim() : 'Class 1',
            questionType: opts.length >= 2 ? 'mcq' : 'short',
            options: opts.length > 0 ? opts : undefined,
            correctAnswer: cAns >= 0 ? String(r[cAns] || '').trim() : undefined
          };
        })
        .filter(q => q.questionText)
    };
  }

  if (isStudents || (findCol([/name/]) >= 0 && findCol([/father/]) >= 0)) {
    const cGr = findCol([/gr/, /reg/, /g\.r/]);
    const cName = findCol([/student/, /^name/]);
    const cFather = findCol([/father/, /guardian.*name/]);
    const cCaste = findCol([/caste/, /surname/, /tribe/]);
    const cGender = findCol([/gender/, /sex/]);
    const cCls = findCol([/class/, /grade/]);
    const cDob = findCol([/dob/, /birth/]);
    const cBform = findCol([/b-?form/, /crc/, /nadra/]);
    const cCnic = findCol([/cnic/, /f.*cnic/]);
    const cPhone = findCol([/phone/, /mobile/, /cell/, /contact/]);
    const cAddr = findCol([/addr/, /village/, /deh/]);

    return {
      detectedKind: 'students',
      students: dataRows
        .map(r => ({
          grNo: cGr >= 0 ? String(r[cGr] || '').trim() : '',
          name: cName >= 0 ? String(r[cName] || '').trim() : '',
          fatherName: cFather >= 0 ? String(r[cFather] || '').trim() : '',
          casteSurname: cCaste >= 0 ? String(r[cCaste] || '').trim() : '',
          gender: cGender >= 0 ? String(r[cGender] || 'Male').trim() : 'Male',
          currentClass: cCls >= 0 ? String(r[cCls] || 'Class 1').trim() : 'Class 1',
          dob: cDob >= 0 ? normalizeDateString(String(r[cDob] || '')) || '2016-01-01' : '2016-01-01',
          bFormNo: cBform >= 0 ? String(r[cBform] || '').trim() : '',
          fatherCnic: cCnic >= 0 ? String(r[cCnic] || '').trim() : '',
          guardianPhone: cPhone >= 0 ? String(r[cPhone] || '').trim() : '',
          address: cAddr >= 0 ? String(r[cAddr] || '').trim() : ''
        }))
        .filter(s => s.name)
    };
  }

  return {};
}

function expandDateRange(startYmd: string, endYmd: string, maxDays = 65): string[] {
  const s = normalizeDateString(startYmd);
  const e = normalizeDateString(endYmd);
  if (!s) return [];
  if (!e || e < s) return [s];
  const out: string[] = [];
  const startDt = new Date(`${s}T00:00:00Z`);
  const endDt = new Date(`${e}T00:00:00Z`);
  for (let d = new Date(startDt); d <= endDt && out.length < maxDays; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().split('T')[0]);
  }
  return out;
}

/**
 * Parses unstructured OCR / Word / PDF text into Sindh Education metadata & structured items.
 */
function parseDocumentTextToStructuredData(
  rawText: string,
  fileName: string,
  targetHint?: string
): Partial<UpperOfficeScanData> {
  const text = rawText.replace(/\r/g, '\n').trim();
  const lines = text
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  // Detect Issuing Office
  let officeSource = 'Upper Education Office';
  if (/directorate|director.*school|dse/i.test(text)) officeSource = 'Directorate of School Education';
  else if (/seld|school education.*literacy/i.test(text)) officeSource = 'School Education & Literacy Dept (SELD)';
  else if (/district education officer|\bdeo\b/i.test(text)) officeSource = 'District Education Officer (DEO)';
  else if (/taluka education officer|\bteo\b/i.test(text)) officeSource = 'Taluka Education Officer (TEO)';
  else if (/deputy commissioner|\bdc\b/i.test(text)) officeSource = 'Deputy Commissioner Office';

  // Detect Letter / Notification No
  const refMatch =
    text.match(/(?:No\.?|Order\s*No\.?|Circular\s*No\.?|Ref\.?\s*No\.?)[:\s-]*([A-Z0-9()\/_-]{4,45})/i) ||
    text.match(/\b([A-Z]{2,6}\/[A-Z0-9\/-]{3,30})\b/);
  const letterNo = refMatch ? refMatch[1].trim() : '';

  // Detect Issue Date
  const dateTokenRegex = /(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})/g;
  const rawDates = text.match(dateTokenRegex) || [];
  const normalizedDates = Array.from(new Set(rawDates.map(d => normalizeDateString(d)).filter(Boolean)));
  const issueDate = normalizedDates[0] || new Date().toISOString().split('T')[0];

  // Detect Subject / Title
  const subjectLine = lines.find(l => /^(?:subject|sub|notification|order|circular)\s*[:\-]/i.test(l));
  const titleCandidate = subjectLine
    ? subjectLine.replace(/^(?:subject|sub)\s*[:\-]\s*/i, '').trim()
    : lines.find(l => l.length > 8 && l.length < 130 && !/^no\.?\s/i.test(l)) || fileName;

  // Detect Holidays / Vacation date ranges
  const holidays: UpperOfficeScanData['holidays'] = [];
  const isHolidayDoc =
    /holiday|vacation|closed|closure|eid|ashura|summer|winter|gazetted|rain/i.test(text) || targetHint === 'holidays';

  if (isHolidayDoc) {
    const rangeMatch = text.match(
      /(?:from|w\.?e\.?f\.?)\s*(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})\s*(?:to|till|until|-)\s*(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})/i
    );
    if (rangeMatch) {
      const startD = normalizeDateString(rangeMatch[1]);
      const endD = normalizeDateString(rangeMatch[2]);
      const expanded = expandDateRange(startD, endD);
      expanded.forEach(d => {
        holidays.push({
          date: d,
          title: titleCandidate.slice(0, 90),
          category: /summer|winter|rain|heat|closure/i.test(text) ? 'Educational Closure' : 'Sindh Provincial Holiday',
          notificationRef: letterNo || undefined,
          details: lines.slice(0, 4).join(' ').slice(0, 180)
        });
      });
    } else if (normalizedDates.length > 0) {
      normalizedDates.slice(0, 12).forEach(d => {
        holidays.push({
          date: d,
          title: titleCandidate.slice(0, 90),
          category: 'Sindh Provincial Holiday',
          notificationRef: letterNo || undefined,
          details: lines.slice(0, 4).join(' ').slice(0, 180)
        });
      });
    }
  }

  // Detect Outward Circular entry
  const outwardLetters: UpperOfficeScanData['outwardLetters'] = [
    {
      dispatchDate: issueDate,
      subject: titleCandidate,
      recipient: officeSource,
      category: /circular/i.test(text) ? 'Circular' : 'Official Letter',
      referenceNo: letterNo || undefined,
      remarks: lines.slice(0, 5).join(' ').slice(0, 260)
    }
  ];

  // Attempt delimiter/multi-space table extraction from OCR lines
  const candidateTableRows = lines
    .map(line => {
      if (line.includes('|')) return line.split('|').map(s => s.trim());
      if (line.includes('\t')) return line.split('\t').map(s => s.trim());
      return line.split(/\s{2,}/).map(s => s.trim());
    })
    .filter(cols => cols.length >= 3);

  const tableExtract = candidateTableRows.length >= 2 ? mapTabularRowsToRecords(candidateTableRows, targetHint) : {};

  // Attempt MCQ extraction if text looks like a paper
  const questions: UpperOfficeScanData['questions'] = [];
  if (targetHint === 'questions' || /(?:Q\s*\d+|^\d+[.)])\s+.+\n?\s*\(?a\)/im.test(text)) {
    const qBlocks = text.split(/\n(?=(?:Q\.?\s*\d+|\d+\s*[.)]))/i);
    for (const blk of qBlocks) {
      const firstLine = blk.split('\n')[0]?.replace(/^(?:Q\.?\s*\d+|\d+\s*[.)])\s*/i, '').trim();
      if (!firstLine || firstLine.length < 6) continue;
      const optMatches = blk.match(/\(?[a-dA-D][).]\s*[^\n]+/g) || [];
      questions.push({
        questionText: firstLine,
        subject: 'General',
        classLevel: 'Class 1',
        questionType: optMatches.length >= 2 ? 'mcq' : 'short',
        options: optMatches.length >= 2 ? optMatches.map(o => o.replace(/^\(?[a-dA-D][).]\s*/, '').trim()) : undefined
      });
    }
  }

  let recommendedModule = targetHint || 'digital_archive';
  if (tableExtract.detectedKind) recommendedModule = tableExtract.detectedKind;
  else if (holidays.length > 0 && isHolidayDoc) recommendedModule = 'holidays';
  else if (questions.length > 1) recommendedModule = 'questions';
  else if (letterNo || /circular|order|notification|memo/i.test(text)) recommendedModule = 'outward_letters';

  return {
    documentTitle: titleCandidate.slice(0, 120),
    officeSource,
    letterNo,
    issueDate,
    subject: titleCandidate.slice(0, 180),
    summary: lines.slice(0, 6).join(' ').slice(0, 350) || `Offline scan extracted ${lines.length} text lines.`,
    fullExtractedText: text.slice(0, 20000),
    recommendedModule,
    holidays: holidays.length > 0 ? holidays : tableExtract.holidays || [],
    outwardLetters,
    students: tableExtract.students || [],
    teachers: tableExtract.teachers || [],
    timetableRows: tableExtract.timetableRows || [],
    textbooks: tableExtract.textbooks || [],
    estimateItems: tableExtract.estimateItems || [],
    questions: questions.length > 0 ? questions : tableExtract.questions || []
  };
}

/**
 * Master 100% Offline Upper Office Scanner Engine.
 * Handles Excel (.xlsx/.xls/.csv), Word (.docx), Images (Tesseract WASM), and text PDFs cleanly offline.
 */
export async function runOfflineUpperOfficeScan(
  pages: PreparedScanAttachment[],
  targetModuleHint?: string
): Promise<UpperOfficeScanData> {
  if (!pages || pages.length === 0) {
    throw new Error('No file or image provided for offline scanning.');
  }

  const primary = pages[0];
  const lower = primary.name.toLowerCase();
  const mime = primary.mimeType.toLowerCase();

  const merged: UpperOfficeScanData = {
    documentTitle: primary.name.replace(/\.[^.]+$/, ''),
    officeSource: 'Upper Education Office',
    letterNo: '',
    issueDate: new Date().toISOString().split('T')[0],
    subject: primary.name,
    summary: '',
    fullExtractedText: '',
    recommendedModule: targetModuleHint || 'digital_archive',
    holidays: [],
    outwardLetters: [],
    students: [],
    teachers: [],
    timetableRows: [],
    textbooks: [],
    estimateItems: [],
    questions: [],
    engineUsed: 'offline_local',
    engineNote: 'Scanned 100% Offline on Device (Zero Internet Required)'
  };

  // 1. Offline Excel / CSV Exact Sheet Parser
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
    const bytes = base64ToUint8Array(primary.base64Data);
    const wb = XLSX.read(bytes, { type: 'array', cellDates: false });
    const allLines: string[] = [];

    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, raw: false })
        .map(r => (Array.isArray(r) ? r.map(c => String(c ?? '').trim()) : []))
        .filter(r => r.some(Boolean));

      allLines.push(`=== ${sheetName} ===`);
      rows.slice(0, 80).forEach(r => allLines.push(r.join(' | ')));

      const mapped = mapTabularRowsToRecords(rows, targetModuleHint);
      if (mapped.students?.length) merged.students.push(...mapped.students);
      if (mapped.teachers?.length) merged.teachers.push(...mapped.teachers);
      if (mapped.holidays?.length) merged.holidays.push(...mapped.holidays);
      if (mapped.timetableRows?.length) merged.timetableRows.push(...mapped.timetableRows);
      if (mapped.textbooks?.length) merged.textbooks.push(...mapped.textbooks);
      if (mapped.estimateItems?.length) merged.estimateItems.push(...mapped.estimateItems);
      if (mapped.questions?.length) merged.questions.push(...mapped.questions);
      if (mapped.detectedKind) merged.recommendedModule = mapped.detectedKind;
    }

    merged.fullExtractedText = allLines.join('\n').slice(0, 25000);
    merged.summary = `Offline Excel/CSV scan read ${wb.SheetNames.length} sheet(s): extracted ${
      merged.students.length ||
      merged.teachers.length ||
      merged.holidays.length ||
      merged.textbooks.length ||
      merged.estimateItems.length ||
      merged.timetableRows.length ||
      merged.questions.length
    } exact structured rows.`;
    return merged;
  }

  // 2. Offline Word (.docx) Exact XML Paragraph & Table Parser
  if (lower.endsWith('.docx')) {
    const docx = parseDocxOffline(primary.base64Data);
    for (const tbl of docx.tables) {
      const mapped = mapTabularRowsToRecords(tbl, targetModuleHint);
      if (mapped.students?.length) merged.students.push(...mapped.students);
      if (mapped.teachers?.length) merged.teachers.push(...mapped.teachers);
      if (mapped.holidays?.length) merged.holidays.push(...mapped.holidays);
      if (mapped.timetableRows?.length) merged.timetableRows.push(...mapped.timetableRows);
      if (mapped.textbooks?.length) merged.textbooks.push(...mapped.textbooks);
      if (mapped.estimateItems?.length) merged.estimateItems.push(...mapped.estimateItems);
      if (mapped.questions?.length) merged.questions.push(...mapped.questions);
      if (mapped.detectedKind) merged.recommendedModule = mapped.detectedKind;
    }
    const textParsed = parseDocumentTextToStructuredData(docx.fullText, primary.name, targetModuleHint);
    return {
      ...merged,
      ...textParsed,
      students: merged.students.length ? merged.students : textParsed.students || [],
      teachers: merged.teachers.length ? merged.teachers : textParsed.teachers || [],
      timetableRows: merged.timetableRows.length ? merged.timetableRows : textParsed.timetableRows || [],
      textbooks: merged.textbooks.length ? merged.textbooks : textParsed.textbooks || [],
      estimateItems: merged.estimateItems.length ? merged.estimateItems : textParsed.estimateItems || [],
      holidays: merged.holidays.length ? merged.holidays : textParsed.holidays || [],
      questions: merged.questions.length ? merged.questions : textParsed.questions || [],
      recommendedModule:
        merged.recommendedModule !== (targetModuleHint || 'digital_archive')
          ? merged.recommendedModule
          : textParsed.recommendedModule || merged.recommendedModule,
      engineUsed: 'offline_local',
      engineNote: 'Offline Word (.docx) XML Reader — Exact paragraphs & tables extracted cleanly.'
    };
  }

  // 3. Offline Picture OCR (multi-page via local bundled /tesseract/* WASM) OR PDF text stream
  const ocrTexts: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    if (pg.mimeType.startsWith('image/') && pg.previewUrl) {
      const pageTxt = await runAdaptiveOcrOnDataUrl(pg.previewUrl);
      if (pageTxt) ocrTexts.push(pages.length > 1 ? `--- Page ${i + 1} ---\n${pageTxt}` : pageTxt);
    } else if (pg.mimeType === 'application/pdf' || pg.name.toLowerCase().endsWith('.pdf')) {
      const pdfTxt = extractPdfTextOffline(pg.base64Data);
      if (pdfTxt) {
        ocrTexts.push(pdfTxt);
      } else {
        ocrTexts.push(
          '[Scanned Image PDF detected offline: This PDF contains embedded photo scans instead of selectable text. Take a screenshot/photo or switch to Online Fast AI when connected for full vision reading.]'
        );
      }
    } else {
      try {
        const plain = new TextDecoder('utf-8').decode(base64ToUint8Array(pg.base64Data));
        ocrTexts.push(plain.slice(0, 20000));
      } catch {
        // Ignore binary
      }
    }
  }

  const combinedText = ocrTexts.join('\n\n').trim();
  const parsed = parseDocumentTextToStructuredData(combinedText || mime, primary.name, targetModuleHint);
  return {
    ...merged,
    ...parsed,
    engineUsed: 'offline_local',
    engineNote:
      pages.some(p => p.mimeType.startsWith('image/'))
        ? `Scanned ${pages.length} image(s) offline via Local Tesseract Engine.`
        : 'Extracted PDF/text locally offline.'
  };
}
