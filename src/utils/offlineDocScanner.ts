/**
 * Offline Pakistani Document (B-Form & CNIC) Scanner & Parser
 * Works 100% offline using local Tesseract WASM + traineddata,
 * automatic multi-orientation detection (0°, 90°, 180°, 270° — horizontal & vertical),
 * adaptive thresholding, and smart NADRA 13-digit parsing.
 */

export interface DetectedChildInfo {
  serial: number;
  childName: string;
  idNumber: string;
  gender?: string;
  dob?: string;
  isParent?: boolean;
}

export interface DocScanResult {
  documentType: 'B_FORM' | 'CNIC' | 'UNKNOWN';
  primaryId: string;
  children: DetectedChildInfo[];
  fatherName?: string;
  fatherCnic?: string;
  motherName?: string;
  motherCnic?: string;
  allDetectedIds: string[];
  rawText?: string;
  detectedRotation?: 0 | 90 | 180 | 270;
  source: 'ai_cloud' | 'offline_ocr';
}

type PreprocessMode = 'contrast' | 'adaptive_binary' | 'red_contrast';
type RotationAngle = 0 | 90 | 180 | 270;

/**
 * Format any raw 13 digits to standard Pakistani NADRA format: XXXXX-XXXXXXX-X
 */
export const formatNadra13 = (num: string): string => {
  if (!num) return '';
  const clean = num.replace(/[^0-9]/g, '');
  if (clean.length === 13) {
    return `${clean.substring(0, 5)}-${clean.substring(5, 12)}-${clean.substring(12)}`;
  }
  return num;
};

/**
 * Correct typical OCR letter-to-digit confusion in Pakistani ID numbers
 */
export const fixOcrDigits = (raw: string): string => {
  return raw
    .replace(/[OoQD]/g, '0')
    .replace(/[Il|!iLJ]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ee]/g, '3')
    .replace(/[Aa]/g, '4')
    .replace(/[Ss$]/g, '5')
    .replace(/[Gb]/g, '6')
    .replace(/[Tt?]/g, '7')
    .replace(/[B&]/g, '8')
    .replace(/[gqP]/g, '9');
};

/**
 * Load an image URL into an HTMLImageElement
 */
const loadImageElement = (imageUrl: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for OCR'));
    img.src = imageUrl;
  });
};

/**
 * Rotate any image data URL clockwise by 90, 180, or 270 degrees
 */
export const rotateImageDataUrl = async (
  imageUrl: string,
  degrees: 90 | 180 | 270
): Promise<string> => {
  const img = await loadImageElement(imageUrl);
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  const swap = degrees === 90 || degrees === 270;

  const canvas = document.createElement('canvas');
  canvas.width = swap ? h0 : w0;
  canvas.height = swap ? w0 : h0;
  const ctx = canvas.getContext('2d');
  if (!ctx) return imageUrl;

  ctx.save();
  if (degrees === 90) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  } else if (degrees === 180) {
    ctx.translate(canvas.width, canvas.height);
    ctx.rotate(Math.PI);
  } else if (degrees === 270) {
    ctx.translate(0, canvas.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(img, 0, 0, w0, h0);
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.92);
};

/**
 * Render rotated & preprocessed grayscale/binarized image variant for sharp OCR
 */
const renderPreprocessedVariant = (
  img: HTMLImageElement,
  rotation: RotationAngle,
  mode: PreprocessMode
): string => {
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const swap = rotation === 90 || rotation === 270;

  const rawW = swap ? origH : origW;
  const rawH = swap ? origW : origH;

  // Target longer edge between 1300px and 1800px for crisp small-digit OCR
  const maxDim = 1800;
  const minTargetLong = 1350;
  const longEdge = Math.max(rawW, rawH);
  let scale = 1;
  if (longEdge > maxDim) {
    scale = maxDim / longEdge;
  } else if (longEdge > 0 && longEdge < minTargetLong) {
    scale = Math.min(2.2, minTargetLong / longEdge);
  }

  const targetW = Math.max(1, Math.round(rawW * scale));
  const targetH = Math.max(1, Math.round(rawH * scale));
  const drawW = Math.max(1, Math.round(origW * scale));
  const drawH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return img.src;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);

  ctx.save();
  if (rotation === 90) {
    ctx.translate(targetW, 0);
    ctx.rotate(Math.PI / 2);
  } else if (rotation === 180) {
    ctx.translate(targetW, targetH);
    ctx.rotate(Math.PI);
  } else if (rotation === 270) {
    ctx.translate(0, targetH);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(img, 0, 0, drawW, drawH);
  ctx.restore();

  try {
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const data = imgData.data;
    const pixelCount = targetW * targetH;
    const grayArr = new Uint8Array(pixelCount);

    // 1. Convert to grayscale (red-weighted for green/teal NADRA cards in red_contrast mode)
    const hist = new Int32Array(256);
    for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum =
        mode === 'red_contrast'
          ? Math.round(0.62 * r + 0.28 * g + 0.1 * b)
          : Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      const clamped = lum < 0 ? 0 : lum > 255 ? 255 : lum;
      grayArr[p] = clamped;
      hist[clamped]++;
    }

    if (mode === 'adaptive_binary') {
      // Fast 2D Integral Image Adaptive Thresholding (handles flash glare & shadows cleanly)
      const integral = new Float64Array((targetW + 1) * (targetH + 1));
      const stride = targetW + 1;
      for (let y = 1; y <= targetH; y++) {
        let rowSum = 0;
        const rowOffset = (y - 1) * targetW;
        const intRow = y * stride;
        const prevIntRow = (y - 1) * stride;
        for (let x = 1; x <= targetW; x++) {
          rowSum += grayArr[rowOffset + (x - 1)];
          integral[intRow + x] = integral[prevIntRow + x] + rowSum;
        }
      }

      const radius = Math.max(14, Math.round(Math.min(targetW, targetH) * 0.025));
      for (let y = 0; y < targetH; y++) {
        const y1 = Math.max(0, y - radius);
        const y2 = Math.min(targetH - 1, y + radius);
        for (let x = 0; x < targetW; x++) {
          const x1 = Math.max(0, x - radius);
          const x2 = Math.min(targetW - 1, x + radius);
          const count = (x2 - x1 + 1) * (y2 - y1 + 1);
          const sum =
            integral[(y2 + 1) * stride + (x2 + 1)] -
            integral[y1 * stride + (x2 + 1)] -
            integral[(y2 + 1) * stride + x1] +
            integral[y1 * stride + x1];
          const localMean = sum / count;
          const p = y * targetW + x;
          const val = grayArr[p] < localMean * 0.87 - 5 ? 0 : 255;
          const i = p * 4;
          data[i] = val;
          data[i + 1] = val;
          data[i + 2] = val;
          data[i + 3] = 255;
        }
      }
    } else {
      // Auto-levels (stretch 2nd - 98th percentile to 0 - 255) + proper positive contrast boost
      const lowTarget = Math.floor(pixelCount * 0.02);
      const highTarget = Math.floor(pixelCount * 0.98);
      let acc = 0;
      let minG = 0;
      let maxG = 255;
      for (let g = 0; g < 256; g++) {
        acc += hist[g];
        if (acc >= lowTarget) {
          minG = g;
          break;
        }
      }
      acc = 0;
      for (let g = 255; g >= 0; g--) {
        acc += hist[g];
        if (pixelCount - acc <= highTarget) {
          maxG = g;
          break;
        }
      }
      const span = Math.max(20, maxG - minG);
      const contrastGain = mode === 'red_contrast' ? 1.45 : 1.3;

      for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
        const normalized = ((grayArr[p] - minG) / span) * 255;
        const boosted = 128 + (normalized - 128) * contrastGain;
        const val = boosted < 0 ? 0 : boosted > 255 ? 255 : Math.round(boosted);
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
        data[i + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return img.src;
  }
};

/**
 * Preprocess image with contrast enhancement for fast, sharp OCR (backwards-compatible export)
 */
export const preprocessImageForOcr = async (imageUrl: string): Promise<string> => {
  try {
    const img = await loadImageElement(imageUrl);
    return renderPreprocessedVariant(img, 0, 'contrast');
  } catch {
    return imageUrl;
  }
};

interface IdCandidate {
  idNumber: string;
  lineText: string;
  lineIndex: number;
  score: number;
}

const isValidNadraDigits = (digits: string): boolean => {
  if (digits.length !== 13) return false;
  if (!/^[1-8]/.test(digits)) return false;
  // Reject trivial repeated digits like 1111111111111
  if (/^(\d)\1{12}$/.test(digits)) return false;
  return true;
};

/**
 * Extract & rank Pakistani 13-digit CNIC / B-Form numbers from OCR text
 */
const extractPakistaniIdsFromText = (rawText: string): IdCandidate[] => {
  if (!rawText) return [];
  const normalizedText = rawText.replace(/[‐‑‒–—―−]/g, '-');
  const lines = normalizedText
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  const bestById = new Map<string, IdCandidate>();

  const registerCandidate = (
    rawSegment: string,
    line: string,
    prevLine: string,
    idx: number,
    formatBonus: number
  ) => {
    const rawDigitsOnly = rawSegment.replace(/[^0-9]/g, '');
    const fixedDigits = fixOcrDigits(rawSegment).replace(/[^0-9]/g, '');

    if (!isValidNadraDigits(fixedDigits)) return;

    // Require at least 8 real digits before OCR substitution so English words aren't converted
    const substitutedCount = Math.max(0, fixedDigits.length - rawDigitsOnly.length);
    if (substitutedCount > 4) return;

    const formatted = formatNadra13(fixedDigits);
    const context = `${prevLine} ${line}`.toLowerCase();

    let score = formatBonus + (10 - substitutedCount * 2);
    if (/^[1-7]/.test(fixedDigits)) score += 3;
    if (/^4/.test(fixedDigits)) score += 1;
    if (
      context.includes('identity') ||
      context.includes('cnic') ||
      context.includes('number') ||
      context.includes('nadra') ||
      context.includes('pakistan') ||
      context.includes('father') ||
      context.includes('husband') ||
      context.includes('card')
    ) {
      score += 8;
    }

    const existing = bestById.get(formatted);
    if (!existing || score > existing.score) {
      bestById.set(formatted, {
        idNumber: formatted,
        lineText: line,
        lineIndex: idx,
        score
      });
    }
  };

  const CHAR = '[0-9OoQDIl|!iLJZzEeAaSs$GbTt?B&gqP]';
  const SEP = '[-\\s._:/~]{1,3}';

  // 1. Standard 5-7-1 with flexible separators & spaces around hyphens
  const pattern571 = new RegExp(`(${CHAR}{5})${SEP}(${CHAR}{7})${SEP}(${CHAR}{1})(?!\\d)`, 'g');
  // 2. Partial hyphen 5-8 or 12-1 (when OCR drops one hyphen)
  const pattern58 = new RegExp(`(${CHAR}{5})[-._~]+(${CHAR}{8})(?!\\d)`, 'g');
  const pattern121 = new RegExp(`(${CHAR}{12})[-._~]+(${CHAR}{1})(?!\\d)`, 'g');
  // 3. Consecutive 13 digits
  const patternRaw13 = /(?:^|[^\d])([1-8]\d{12})(?!\d)/g;

  lines.forEach((line, idx) => {
    const prevLine = idx > 0 ? lines[idx - 1] : '';

    let m: RegExpExecArray | null;
    pattern571.lastIndex = 0;
    while ((m = pattern571.exec(line)) !== null) {
      registerCandidate(`${m[1]}${m[2]}${m[3]}`, line, prevLine, idx, 22);
    }

    pattern58.lastIndex = 0;
    while ((m = pattern58.exec(line)) !== null) {
      registerCandidate(`${m[1]}${m[2]}`, line, prevLine, idx, 14);
    }

    pattern121.lastIndex = 0;
    while ((m = pattern121.exec(line)) !== null) {
      registerCandidate(`${m[1]}${m[2]}`, line, prevLine, idx, 14);
    }

    patternRaw13.lastIndex = 0;
    while ((m = patternRaw13.exec(line)) !== null) {
      registerCandidate(m[1], line, prevLine, idx, 12);
    }

    // 4. Handle OCR breaking digits with spaces inside the 7-digit middle block: e.g. "44203-1234 567-1"
    const collapsedSpacesInDigits = line.replace(/(\d)\s+(?=\d)/g, '$1');
    if (collapsedSpacesInDigits !== line) {
      pattern571.lastIndex = 0;
      while ((m = pattern571.exec(collapsedSpacesInDigits)) !== null) {
        registerCandidate(`${m[1]}${m[2]}${m[3]}`, line, prevLine, idx, 18);
      }
      patternRaw13.lastIndex = 0;
      while ((m = patternRaw13.exec(collapsedSpacesInDigits)) !== null) {
        registerCandidate(m[1], line, prevLine, idx, 10);
      }
    }

    // 5. Fallback token cleanup on digit-heavy tokens
    const tokens = line.split(/\s+/);
    tokens.forEach(tok => {
      const cleanedTok = tok.replace(/^[^0-9A-Za-z|]+|[^0-9A-Za-z|]+$/g, '');
      if (cleanedTok.length >= 13 && cleanedTok.length <= 18) {
        const digitCount = (cleanedTok.match(/\d/g) || []).length;
        if (digitCount >= 9) {
          registerCandidate(cleanedTok, line, prevLine, idx, 10);
        }
      }
    });
  });

  return Array.from(bestById.values()).sort((a, b) => b.score - a.score || a.lineIndex - b.lineIndex);
};

/**
 * Create a Tesseract worker pointing to local bundled offline assets when available
 */
const createLocalOfflineWorker = async () => {
  const Tesseract = await import('tesseract.js');
  let baseHref = '';
  try {
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      baseHref = new URL('tesseract', document.baseURI).href.replace(/\/$/, '');
    }
  } catch {
    baseHref = '';
  }

  try {
    if (baseHref) {
      const worker = await Tesseract.createWorker('eng', 1, {
        workerPath: `${baseHref}/worker.min.js`,
        corePath: baseHref,
        langPath: baseHref,
        gzip: true,
        logger: () => {}
      });
      return worker;
    }
  } catch (err) {
    console.warn('Local tesseract asset init fallback:', err);
  }

  // Fallback to default tesseract worker (uses browser cache if previously loaded)
  return await Tesseract.createWorker('eng', 1, {
    logger: () => {}
  });
};

/**
 * Perform 100% Offline OCR and Smart B-Form/CNIC Parsing across Horizontal & Vertical orientations
 */
export const runOfflineDocScan = async (
  imageUrl: string,
  docType: 'bForm' | 'fatherCnic' | 'photo' = 'bForm'
): Promise<DocScanResult> => {
  let worker: Awaited<ReturnType<typeof createLocalOfflineWorker>> | null = null;

  try {
    const img = await loadImageElement(imageUrl);
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;

    // CNIC cards are landscape (W > H); B-Forms are portrait (H > W).
    // Prioritize likely upright angles first, then try all 4 rotations so any upload orientation works.
    const isVerticalUpload = h0 > w0 * 1.05;
    const isHorizontalUpload = w0 > h0 * 1.05;

    const anglePriority: RotationAngle[] =
      docType === 'bForm'
        ? isHorizontalUpload
          ? [90, 270, 0, 180]
          : [0, 180, 90, 270]
        : isVerticalUpload
        ? [90, 270, 0, 180]
        : [0, 180, 90, 270];

    worker = await createLocalOfflineWorker();

    let bestCandidates: IdCandidate[] = [];
    let bestRawText = '';
    let bestRotation: RotationAngle = 0;

    const evaluatePass = async (
      angles: RotationAngle[],
      mode: PreprocessMode,
      psm: string,
      whitelist?: string
    ): Promise<boolean> => {
      if (!worker) return false;
      await worker.setParameters({
        tessedit_pageseg_mode: psm as any,
        tessedit_char_whitelist: whitelist ?? ''
      });

      for (const angle of angles) {
        const variantUrl = renderPreprocessedVariant(img, angle, mode);
        const res = await worker.recognize(variantUrl);
        const text = res?.data?.text || '';
        const candidates = extractPakistaniIdsFromText(text);

        if (candidates.length > 0) {
          // Prefer higher top score or more valid IDs (especially for B-Forms)
          const currentBestScore = bestCandidates[0]?.score ?? -1;
          if (
            candidates[0].score > currentBestScore ||
            (docType === 'bForm' && candidates.length > bestCandidates.length)
          ) {
            bestCandidates = candidates;
            bestRawText = text;
            bestRotation = angle;
          }

          // For CNIC: stop immediately if we got a strong hyphenated / context-verified 13-digit ID
          if (docType !== 'bForm' && candidates[0].score >= 22) {
            return true;
          }
          // For B-Form: if we got multiple IDs or strong score, stop scanning more rotations
          if (docType === 'bForm' && (candidates.length >= 2 || candidates[0].score >= 28)) {
            return true;
          }
        } else if (!bestRawText && text) {
          bestRawText = text;
        }
      }
      return bestCandidates.length > 0;
    };

    // Pass 1: Auto-leveled Contrast + Standard Auto Page Segmentation across prioritized orientations
    const foundPass1 = await evaluatePass(anglePriority, 'contrast', '3');

    // Pass 2: If no ID found yet (e.g. glare, shadow, textured card), run Adaptive Binary + Sparse Text
    if (!foundPass1 || (docType === 'bForm' && bestCandidates.length === 0)) {
      const foundPass2 = await evaluatePass(anglePriority, 'adaptive_binary', '11');

      // Pass 3: Red-channel contrast + numeric-biased whitelist (cuts green/teal NADRA guilloche)
      if (!foundPass2 && docType !== 'bForm') {
        const foundPass3 = await evaluatePass(
          anglePriority,
          'red_contrast',
          '11',
          '0123456789- .'
        );
        if (!foundPass3) {
          await evaluatePass(
            anglePriority.slice(0, 2),
            'adaptive_binary',
            '6',
            '0123456789- .'
          );
        }
      }
    }

    const allDetectedIds = bestCandidates.map(c => c.idNumber);
    const children: DetectedChildInfo[] = [];
    let fatherCnic = '';
    let motherCnic = '';

    if (docType === 'bForm') {
      bestCandidates.forEach(entry => {
        const lower = entry.lineText.toLowerCase();
        const isParentLine =
          lower.includes('father') ||
          lower.includes('mother') ||
          lower.includes('parent') ||
          lower.includes('والد') ||
          lower.includes('head');

        if (isParentLine && !fatherCnic) {
          fatherCnic = entry.idNumber;
        } else if (isParentLine && fatherCnic && !motherCnic) {
          motherCnic = entry.idNumber;
        } else {
          const cleanName = entry.lineText
            .replace(/\b[1-8]\d{4}[-\s]?\d{7}[-\s]?\d{1}\b/g, '')
            .replace(/\b\d{13}\b/g, '')
            .replace(/[^a-zA-Z\s]/g, '')
            .trim();

          children.push({
            serial: children.length + 1,
            childName: cleanName && cleanName.length > 2 ? cleanName : `Child ${children.length + 1}`,
            idNumber: entry.idNumber,
            gender:
              lower.includes('female') || lower.includes('girl')
                ? 'Female'
                : 'Male'
          });
        }
      });

      if (children.length === 0 && allDetectedIds.length > 0) {
        allDetectedIds.forEach((idNum, idx) => {
          children.push({
            serial: idx + 1,
            childName: `Child ${idx + 1}`,
            idNumber: idNum
          });
        });
      }

      const primaryId = children.length > 0 ? children[0].idNumber : (allDetectedIds[0] || '');

      return {
        documentType: 'B_FORM',
        primaryId,
        children,
        fatherCnic,
        motherCnic,
        allDetectedIds: children.map(c => c.idNumber),
        rawText: bestRawText,
        detectedRotation: bestRotation,
        source: 'offline_ocr'
      };
    } else {
      const primaryId = allDetectedIds[0] || '';
      return {
        documentType: 'CNIC',
        primaryId,
        children: [],
        fatherCnic: primaryId,
        allDetectedIds,
        rawText: bestRawText,
        detectedRotation: bestRotation,
        source: 'offline_ocr'
      };
    }
  } catch (error) {
    console.error('Offline scan error:', error);
    return {
      documentType: docType === 'bForm' ? 'B_FORM' : 'CNIC',
      primaryId: '',
      children: [],
      allDetectedIds: [],
      source: 'offline_ocr'
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore cleanup errors
      }
    }
  }
};
