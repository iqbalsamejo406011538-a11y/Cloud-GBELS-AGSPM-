/**
 * 100% Offline Question & Diagram Scanner Engine
 * Uses local bundled Tesseract WASM (/tesseract/*) + adaptive image normalization
 * + deterministic visual diagram detection & auto-cropping from page images.
 */

import { QuestionItem, StudentClass } from '../types';
import {
  parseSubjectiveQuestionsFromText,
  SubjectiveImportTypeMode
} from './subjectiveQuestionParser';
import { cropNormalizedDiagramBox } from './questionDiagram';

export interface OfflineScanOptions {
  subject: string;
  targetClass: StudentClass;
  chapter: string;
  typeMode: SubjectiveImportTypeMode;
  defaultMarks: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  includeMcqs?: boolean;
}

export interface OfflineScanPageResult {
  questions: QuestionItem[];
  rawText: string;
  confidence: 'High' | 'Medium' | 'Low';
  diagramsDetected: number;
  warningMessage: string;
}

interface OcrWordBox {
  text: string;
  confidence: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface OcrLineBox {
  text: string;
  confidence: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  words: OcrWordBox[];
}

interface DetectedRegion {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  areaRatio: number;
}

let cachedWorkerPromise: Promise<any> | null = null;

async function getOfflineTesseractWorker(): Promise<any> {
  if (cachedWorkerPromise) {
    try {
      const existing = await cachedWorkerPromise;
      if (existing) return existing;
    } catch {
      cachedWorkerPromise = null;
    }
  }

  cachedWorkerPromise = (async () => {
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
        console.warn('Local tesseract worker init failed, trying default cache:', err);
      }
    }

    return await Tesseract.createWorker('eng', 1, {
      logger: () => {}
    });
  })();

  try {
    return await cachedWorkerPromise;
  } catch (err) {
    cachedWorkerPromise = null;
    throw err;
  }
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for offline scan.'));
    img.src = dataUrl;
  });
}

/**
 * Renders an adaptive-normalized grayscale/clean high-contrast image for OCR,
 * and returns a downsampled binary ink mask for deterministic diagram detection.
 */
function preparePageCanvasAndMask(
  img: HTMLImageElement,
  rotationDeg: 0 | 90 | 180 | 270
): {
  ocrDataUrl: string;
  width: number;
  height: number;
  inkMask: Uint8Array;
} {
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const swap = rotationDeg === 90 || rotationDeg === 270;
  const rawW = swap ? origH : origW;
  const rawH = swap ? origW : origH;

  const maxDim = 1800;
  const minLong = 1250;
  const longEdge = Math.max(rawW, rawH);
  let scale = 1;
  if (longEdge > maxDim) {
    scale = maxDim / longEdge;
  } else if (longEdge > 0 && longEdge < minLong) {
    scale = Math.min(2.0, minLong / longEdge);
  }

  const targetW = Math.max(1, Math.round(rawW * scale));
  const targetH = Math.max(1, Math.round(rawH * scale));
  const drawW = Math.max(1, Math.round(origW * scale));
  const drawH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      ocrDataUrl: img.src,
      width: targetW,
      height: targetH,
      inkMask: new Uint8Array(targetW * targetH)
    };
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.save();
  if (rotationDeg === 90) {
    ctx.translate(targetW, 0);
    ctx.rotate(Math.PI / 2);
  } else if (rotationDeg === 180) {
    ctx.translate(targetW, targetH);
    ctx.rotate(Math.PI);
  } else if (rotationDeg === 270) {
    ctx.translate(0, targetH);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(img, 0, 0, drawW, drawH);
  ctx.restore();

  const pixelCount = targetW * targetH;
  const inkMask = new Uint8Array(pixelCount);

  try {
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const data = imgData.data;
    const gray = new Uint8Array(pixelCount);

    for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
      const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      gray[p] = lum;
    }

    // 2D Integral Image for fast uneven-lighting & shadow normalization
    const stride = targetW + 1;
    const integral = new Float64Array(stride * (targetH + 1));
    for (let y = 1; y <= targetH; y++) {
      let rowSum = 0;
      const rowOffset = (y - 1) * targetW;
      const intRow = y * stride;
      const prevRow = (y - 1) * stride;
      for (let x = 1; x <= targetW; x++) {
        rowSum += gray[rowOffset + (x - 1)];
        integral[intRow + x] = integral[prevRow + x] + rowSum;
      }
    }

    const radius = Math.max(16, Math.round(Math.min(targetW, targetH) * 0.025));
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
        const g = gray[p];

        // Soft contrast preservation for OCR (dark ink black, paper pure white)
        const isInk = g < localMean * 0.88 - 6;
        inkMask[p] = isInk ? 1 : 0;

        let outVal = 255;
        if (isInk) {
          const darkness = Math.min(1, Math.max(0, (localMean - g) / Math.max(24, localMean * 0.42)));
          outVal = Math.max(0, Math.round(255 * (1 - darkness * 1.15)));
        } else if (g < localMean * 0.94) {
          outVal = Math.min(255, Math.round((g / Math.max(1, localMean)) * 250));
        }

        const i = p * 4;
        data[i] = outVal;
        data[i + 1] = outVal;
        data[i + 2] = outVal;
        data[i + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return {
      ocrDataUrl: canvas.toDataURL('image/png'),
      width: targetW,
      height: targetH,
      inkMask
    };
  } catch {
    return {
      ocrDataUrl: canvas.toDataURL('image/png'),
      width: targetW,
      height: targetH,
      inkMask
    };
  }
}

function extractLinesAndWords(ocrData: any): OcrLineBox[] {
  const lines: OcrLineBox[] = [];
  const blocks = Array.isArray(ocrData?.blocks) ? ocrData.blocks : [];

  for (const block of blocks) {
    const paragraphs = Array.isArray(block?.paragraphs) ? block.paragraphs : [];
    for (const para of paragraphs) {
      const paraLines = Array.isArray(para?.lines) ? para.lines : [];
      for (const ln of paraLines) {
        const wordsRaw = Array.isArray(ln?.words) ? ln.words : [];
        const words: OcrWordBox[] = wordsRaw
          .filter((w: any) => w?.text && w?.bbox)
          .map((w: any) => ({
            text: String(w.text).trim(),
            confidence: Number(w.confidence) || 0,
            x0: Number(w.bbox.x0) || 0,
            y0: Number(w.bbox.y0) || 0,
            x1: Number(w.bbox.x1) || 0,
            y1: Number(w.bbox.y1) || 0
          }))
          .filter((w: OcrWordBox) => w.text.length > 0);

        const text = String(ln?.text || '').replace(/\s+/g, ' ').trim();
        const bbox = ln?.bbox;
        if (!text || !bbox) continue;

        lines.push({
          text,
          confidence: Number(ln?.confidence) || 0,
          x0: Number(bbox.x0) || 0,
          y0: Number(bbox.y0) || 0,
          x1: Number(bbox.x1) || 0,
          y1: Number(bbox.y1) || 0,
          words
        });
      }
    }
  }

  return lines.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

/**
 * Cleans classic OCR typos on question text lines while keeping real formulas & symbols intact.
 */
function cleanOcrQuestionLine(rawLine: string): string {
  let line = rawLine.replace(/\s+/g, ' ').trim();
  if (!line) return '';

  // Fix common prefix confusions: "Ql.", "Q.l", "01.", "02." at start of line
  line = line
    .replace(/^Q\s*\.?\s*[lI|]\s*([.):\-])/i, 'Q1$1')
    .replace(/^0([1-9])\s*([.):\-])/, '$1$2')
    .replace(/^[lI|]\s*([.):]\s+[A-Z])/, '1$1')
    .replace(/^[•·▪◦►➢➤]\s*/, '- ');

  return line;
}

/**
 * Checks whether an OCR line is likely drawing-stroke garbage from a Science/Math diagram
 * (e.g. "/ \ _ | ~ ^" with low confidence and no real English words).
 */
function isDiagramNoiseLine(line: OcrLineBox): boolean {
  const t = line.text.trim();
  if (!t) return true;
  const alphaWords = t.match(/[A-Za-z]{2,}/g) || [];
  const digits = t.match(/\d/g) || [];

  // Keep real words or question numbers or short equations
  if (alphaWords.length >= 2) return false;
  if (digits.length >= 2 && /[A-Za-z=?+\-×÷°]/.test(t)) return false;

  // Single short symbol/character noise from diagrams with low confidence
  const cleanAlnum = t.replace(/[^A-Za-z0-9]/g, '');
  if (cleanAlnum.length <= 2 && line.confidence < 62) {
    return true;
  }
  if (alphaWords.length === 0 && digits.length === 0) {
    return true;
  }
  return false;
}

/**
 * Reconstructs structured text lines from OCR line boxes, automatically detecting
 * multi-column tables (e.g. Match the Words / Column A vs Column B) by horizontal column gaps.
 */
function buildStructuredTextFromOcrLines(lines: OcrLineBox[], pageWidth: number): {
  structuredText: string;
  lineMeta: { text: string; y0: number; y1: number }[];
} {
  const validLines = lines.filter(l => !isDiagramNoiseLine(l));
  if (validLines.length === 0) {
    return { structuredText: '', lineMeta: [] };
  }

  // Group lines that sit on virtually the same baseline (2-column tables sometimes split by Tesseract)
  const mergedBaselineRows: OcrLineBox[][] = [];
  for (const ln of validLines) {
    const midY = (ln.y0 + ln.y1) / 2;
    const lastGroup = mergedBaselineRows[mergedBaselineRows.length - 1];
    if (lastGroup) {
      const prevMidY = (lastGroup[0].y0 + lastGroup[0].y1) / 2;
      const lineH = Math.max(14, lastGroup[0].y1 - lastGroup[0].y0);
      if (Math.abs(midY - prevMidY) <= lineH * 0.65) {
        lastGroup.push(ln);
        continue;
      }
    }
    mergedBaselineRows.push([ln]);
  }

  const outputLines: { text: string; y0: number; y1: number; isTableCandidate: boolean }[] = [];
  const minColGap = Math.max(45, pageWidth * 0.085);

  for (const rowGroup of mergedBaselineRows) {
    rowGroup.sort((a, b) => a.x0 - b.x0);
    const allWords = rowGroup.flatMap(g => g.words).sort((a, b) => a.x0 - b.x0);

    if (allWords.length >= 2) {
      // Split words into columns wherever horizontal gap exceeds threshold
      const cols: string[] = [];
      let currentWords: string[] = [allWords[0].text];
      for (let i = 1; i < allWords.length; i++) {
        const gap = allWords[i].x0 - allWords[i - 1].x1;
        if (gap > minColGap) {
          cols.push(currentWords.join(' ').trim());
          currentWords = [allWords[i].text];
        } else {
          currentWords.push(allWords[i].text);
        }
      }
      cols.push(currentWords.join(' ').trim());

      const y0 = Math.min(...rowGroup.map(g => g.y0));
      const y1 = Math.max(...rowGroup.map(g => g.y1));

      if (cols.length >= 2 && cols.every(c => c.length > 0)) {
        // Check if this looks like table cells rather than normal MCQ options
        const joined = cols.join(' ');
        const looksLikeMcqOpts = /\([A-D]\)|\b[A-D]\)/i.test(joined);
        if (!looksLikeMcqOpts) {
          outputLines.push({
            text: `| ${cols.join(' | ')} |`,
            y0,
            y1,
            isTableCandidate: true
          });
          continue;
        }
      }
    }

    const combinedText = cleanOcrQuestionLine(rowGroup.map(g => g.text).join(' '));
    if (combinedText) {
      outputLines.push({
        text: combinedText,
        y0: Math.min(...rowGroup.map(g => g.y0)),
        y1: Math.max(...rowGroup.map(g => g.y1)),
        isTableCandidate: false
      });
    }
  }

  // Only keep pipe formatting on runs of >= 2 consecutive table-candidate rows
  const finalLines = outputLines.map((item, idx) => {
    if (!item.isTableCandidate) return item;
    const prevIsTable = idx > 0 && outputLines[idx - 1].isTableCandidate;
    const nextIsTable = idx < outputLines.length - 1 && outputLines[idx + 1].isTableCandidate;
    if (prevIsTable || nextIsTable) {
      return item;
    }
    return {
      ...item,
      text: cleanOcrQuestionLine(item.text.replace(/^\|\s*|\s*\|$/g, '').replace(/\s*\|\s*/g, '   '))
    };
  });

  // If no explicit Q1/1. markers exist, insert blank line breaks between probable separate questions
  const hasExplicitNumbering = finalLines.some(l =>
    /^(?:Q\s*\.?\s*\d+\s*[:.)\-]|\(\d+\)\s+|\d+\s*[:.)\-]\s+)/i.test(l.text)
  );

  const builtTextParts: string[] = [];
  for (let i = 0; i < finalLines.length; i++) {
    const cur = finalLines[i];
    if (i > 0 && !hasExplicitNumbering && !cur.isTableCandidate) {
      const prev = finalLines[i - 1];
      const gapY = cur.y0 - prev.y1;
      const lineH = Math.max(14, prev.y1 - prev.y0);
      const startsNewQuestion =
        gapY > lineH * 0.9 ||
        prev.text.trim().endsWith('?') ||
        /^(?:define|what|why|how|explain|describe|write|find|calculate|solve|draw|match|state|list|compare|prove|differentiate)\b/i.test(
          cur.text
        );
      if (startsNewQuestion) {
        builtTextParts.push('');
      }
    }
    builtTextParts.push(cur.text);
  }

  return {
    structuredText: builtTextParts.join('\n'),
    lineMeta: finalLines.map(l => ({ text: l.text, y0: l.y0, y1: l.y1 }))
  };
}

/**
 * Deterministic Computer Vision Diagram Region Detector:
 * Masks out confirmed multi-word text bounding boxes and ruled horizontal notebook lines,
 * then clusters remaining drawing/figure ink regions (triangles, circles, cells, circuits, graphs).
 */
function detectDiagramRegionsFromInk(
  inkMask: Uint8Array,
  width: number,
  height: number,
  lines: OcrLineBox[]
): DetectedRegion[] {
  if (width < 80 || height < 80) return [];

  const workMask = new Uint8Array(inkMask);

  // 1. Suppress horizontal ruled notebook lines (rows where >50% of width is ink)
  for (let y = 0; y < height; y++) {
    let rowInk = 0;
    const offset = y * width;
    for (let x = 0; x < width; x++) {
      rowInk += workMask[offset + x];
    }
    if (rowInk > width * 0.52) {
      for (let x = 0; x < width; x++) {
        workMask[offset + x] = 0;
      }
    }
  }

  // 2. Erase confirmed prose text words (keep isolated 1-3 char diagram labels like A, B, C, 4cm)
  for (const ln of lines) {
    if (isDiagramNoiseLine(ln)) continue;
    for (const w of ln.words) {
      const alnum = w.text.replace(/[^A-Za-z0-9]/g, '');
      const isShortDiagramLabel = alnum.length <= 3 && w.confidence < 88;
      if (isShortDiagramLabel) continue;
      if (w.confidence < 38) continue;

      const pad = 4;
      const xStart = Math.max(0, Math.floor(w.x0) - pad);
      const xEnd = Math.min(width - 1, Math.ceil(w.x1) + pad);
      const yStart = Math.max(0, Math.floor(w.y0) - pad);
      const yEnd = Math.min(height - 1, Math.ceil(w.y1) + pad);

      for (let y = yStart; y <= yEnd; y++) {
        const off = y * width;
        for (let x = xStart; x <= xEnd; x++) {
          workMask[off + x] = 0;
        }
      }
    }
  }

  // 3. Downsample to coarse grid for fast connected-component diagram clustering
  const cellSize = Math.max(10, Math.round(Math.min(width, height) / 85));
  const cols = Math.ceil(width / cellSize);
  const rows = Math.ceil(height / cellSize);
  const grid = new Uint8Array(cols * rows);
  const minPixelsPerCell = Math.max(3, Math.floor(cellSize * cellSize * 0.025));

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      // Ignore extreme outer 2% edge borders (scanner shadows / table edges)
      if (gx === 0 || gy === 0 || gx === cols - 1 || gy === rows - 1) continue;

      let count = 0;
      const yStart = gy * cellSize;
      const yEnd = Math.min(height, yStart + cellSize);
      const xStart = gx * cellSize;
      const xEnd = Math.min(width, xStart + cellSize);

      for (let y = yStart; y < yEnd; y++) {
        const off = y * width;
        for (let x = xStart; x < xEnd; x++) {
          count += workMask[off + x];
        }
      }

      if (count >= minPixelsPerCell) {
        grid[gy * cols + gx] = 1;
      }
    }
  }

  // 4. Connected components with 1-cell bridge radius so dashed/labeled figure parts stay grouped
  const visited = new Uint8Array(cols * rows);
  const rawRegions: DetectedRegion[] = [];

  for (let sy = 0; sy < rows; sy++) {
    for (let sx = 0; sx < cols; sx++) {
      const startIdx = sy * cols + sx;
      if (!grid[startIdx] || visited[startIdx]) continue;

      const queue: number[] = [startIdx];
      visited[startIdx] = 1;
      let minGx = sx;
      let maxGx = sx;
      let minGy = sy;
      let maxGy = sy;
      let activeCells = 0;

      while (queue.length > 0) {
        const idx = queue.pop()!;
        const cx = idx % cols;
        const cy = Math.floor(idx / cols);
        activeCells++;

        if (cx < minGx) minGx = cx;
        if (cx > maxGx) maxGx = cx;
        if (cy < minGy) minGy = cy;
        if (cy > maxGy) maxGy = cy;

        // 2-cell neighborhood bridges dashed lines & nearby vertex labels cleanly
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            const nIdx = ny * cols + nx;
            if (grid[nIdx] && !visited[nIdx]) {
              visited[nIdx] = 1;
              queue.push(nIdx);
            }
          }
        }
      }

      const normXMin = Math.max(0, Math.round(((minGx * cellSize) / width) * 1000));
      const normYMin = Math.max(0, Math.round(((minGy * cellSize) / height) * 1000));
      const normXMax = Math.min(1000, Math.round((((maxGx + 1) * cellSize) / width) * 1000));
      const normYMax = Math.min(1000, Math.round((((maxGy + 1) * cellSize) / height) * 1000));

      const wRatio = (normXMax - normXMin) / 1000;
      const hRatio = (normYMax - normYMin) / 1000;
      const areaRatio = wRatio * hRatio;
      const boxCells = (maxGx - minGx + 1) * (maxGy - minGy + 1);
      const fillRatio = activeCells / Math.max(1, boxCells);

      // Must be a meaningful visual diagram (not tiny speck, not giant full-page border shadow)
      if (
        wRatio >= 0.085 &&
        hRatio >= 0.065 &&
        wRatio <= 0.88 &&
        hRatio <= 0.65 &&
        areaRatio >= 0.009 &&
        fillRatio >= 0.08 &&
        fillRatio <= 0.88
      ) {
        rawRegions.push({
          ymin: Math.max(0, normYMin - 18),
          xmin: Math.max(0, normXMin - 18),
          ymax: Math.min(1000, normYMax + 18),
          xmax: Math.min(1000, normXMax + 18),
          areaRatio
        });
      }
    }
  }

  return rawRegions
    .sort((a, b) => a.ymin - b.ymin || a.xmin - b.xmin)
    .slice(0, 6);
}

/**
 * Fallback sentence/verb-based question splitter when offline OCR text doesn't have blank lines or Q1 prefixes.
 */
function splitUnnumberedQuestions(rawText: string): string {
  const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length <= 1) return rawText;

  const hasMarkers = lines.some(l =>
    /^(?:Q\s*\.?\s*\d+[:.)\-]?|\(\d+\)|\d+\s*[:.)\-]|Section\s+[A-C]|Short\s+Questions|Long\s+Questions)/i.test(l)
  );
  if (hasMarkers) return rawText;

  const grouped: string[] = [];
  let buf: string[] = [];

  for (const line of lines) {
    buf.push(line);
    if (line.endsWith('?') || /\(\d+\s*marks?\)$/i.test(line)) {
      grouped.push(buf.join(' '));
      buf = [];
    }
  }
  if (buf.length > 0) {
    grouped.push(buf.join(' '));
  }
  return grouped.join('\n\n');
}

/**
 * Runs 100% Offline Exact Question & Diagram Scanning on a single page image.
 */
export async function runOfflineSubjectiveScan(
  pageDataUrl: string,
  options: OfflineScanOptions,
  highResCropUrl?: string
): Promise<OfflineScanPageResult> {
  const img = await loadImage(pageDataUrl);
  const worker = await getOfflineTesseractWorker();
  await worker.setParameters({
    tessedit_pageseg_mode: '3' as any,
    tessedit_char_whitelist: ''
  });

  // Try upright (0°); if almost nothing readable found, test 90° and 270°
  const candidateRotations: (0 | 90 | 270)[] = [0, 90, 270];
  let bestRun: {
    ocrData: any;
    lines: OcrLineBox[];
    width: number;
    height: number;
    inkMask: Uint8Array;
    score: number;
  } | null = null;

  for (const rot of candidateRotations) {
    const prepared = preparePageCanvasAndMask(img, rot);
    const result = await worker.recognize(prepared.ocrDataUrl, {}, { blocks: true, text: true });
    const ocrData = result?.data || {};
    const lines = extractLinesAndWords(ocrData);
    const validLines = lines.filter(l => !isDiagramNoiseLine(l));
    const wordCount = validLines.reduce((acc, l) => acc + l.words.length, 0);
    const meanConf =
      validLines.length > 0
        ? validLines.reduce((acc, l) => acc + l.confidence, 0) / validLines.length
        : 0;
    const score = wordCount * (0.4 + meanConf / 100);

    if (!bestRun || score > bestRun.score) {
      bestRun = {
        ocrData,
        lines,
        width: prepared.width,
        height: prepared.height,
        inkMask: prepared.inkMask,
        score
      };
    }

    // Stop immediately on 0° if a clear readable page was extracted
    if (rot === 0 && wordCount >= 8 && meanConf >= 48) {
      break;
    }
  }

  if (!bestRun) {
    return {
      questions: [],
      rawText: '',
      confidence: 'Low',
      diagramsDetected: 0,
      warningMessage: 'Could not read image offline. Please ensure the page is bright and focused.'
    };
  }

  const { lines, width, height, inkMask } = bestRun;
  const { structuredText, lineMeta } = buildStructuredTextFromOcrLines(lines, width);
  const normalizedText = splitUnnumberedQuestions(structuredText);

  const parsedRes = parseSubjectiveQuestionsFromText(normalizedText, {
    subject: options.subject,
    targetClass: options.targetClass,
    chapter: options.chapter || 'General',
    typeMode: options.typeMode,
    defaultMarks: options.defaultMarks,
    difficulty: options.difficulty
  });

  // Detect visual diagrams via non-text ink clustering & attach to matching questions
  const diagramRegions = detectDiagramRegionsFromInk(inkMask, width, height, lines);
  const cropSource = highResCropUrl || pageDataUrl;
  let diagramsAttached = 0;

  let finalQuestions = [...parsedRes.questions];

  if (diagramRegions.length > 0 && finalQuestions.length > 0) {
    // Estimate vertical y (0..1000) of each extracted question from matched lineMeta
    const qPositions = finalQuestions.map((q) => {
      const snippet = q.questionText.slice(0, 22).toLowerCase();
      const matchedLine = lineMeta.find(l => l.text.toLowerCase().includes(snippet));
      return matchedLine ? (matchedLine.y1 / Math.max(1, height)) * 1000 : -1;
    });

    for (let dIdx = 0; dIdx < diagramRegions.length; dIdx++) {
      const reg = diagramRegions[dIdx];
      const croppedUrl = await cropNormalizedDiagramBox(
        cropSource,
        [reg.ymin, reg.xmin, reg.ymax, reg.xmax],
        true
      );
      if (!croppedUrl) continue;

      // Pick the question closest above (or nearest vertically to) this diagram region
      let targetIdx = Math.min(dIdx, finalQuestions.length - 1);
      let bestDist = Infinity;
      const diagMidY = (reg.ymin + reg.ymax) / 2;

      qPositions.forEach((qy, qi) => {
        if (qy < 0 || finalQuestions[qi].diagramUrl) return;
        const dist = qy <= reg.ymax ? Math.abs(reg.ymin - qy) : Math.abs(diagMidY - qy) + 250;
        if (dist < bestDist) {
          bestDist = dist;
          targetIdx = qi;
        }
      });

      if (!finalQuestions[targetIdx].diagramUrl) {
        finalQuestions[targetIdx] = {
          ...finalQuestions[targetIdx],
          diagramUrl: croppedUrl,
          diagramCaption: '',
          diagramWidthPercent: 55
        };
        diagramsAttached++;
      }
    }
  } else if (diagramRegions.length > 0 && finalQuestions.length === 0) {
    // If a page contains only a diagram without clear text, still extract it so user can type/edit the prompt
    const reg = diagramRegions[0];
    const croppedUrl = await cropNormalizedDiagramBox(
      cropSource,
      [reg.ymin, reg.xmin, reg.ymax, reg.xmax],
      true
    );
    if (croppedUrl) {
      finalQuestions.push({
        id: `q-offline-diag-${Date.now()}`,
        subject: options.subject,
        targetClass: options.targetClass,
        chapter: options.chapter || 'General',
        type: options.typeMode === 'long' ? 'long' : 'short',
        difficulty: options.difficulty,
        marks: options.defaultMarks,
        questionText: 'Observe the diagram carefully and answer:',
        sindhiUrduText: '',
        diagramUrl: croppedUrl,
        diagramWidthPercent: 55,
        correctAnswer: '',
        createdAt: new Date().toISOString().split('T')[0]
      });
      diagramsAttached = 1;
    }
  }

  const validLines = lines.filter(l => !isDiagramNoiseLine(l));
  const avgConf =
    validLines.length > 0
      ? validLines.reduce((s, l) => s + l.confidence, 0) / validLines.length
      : 0;
  const confidence: 'High' | 'Medium' | 'Low' =
    avgConf >= 72 ? 'High' : avgConf >= 48 ? 'Medium' : 'Low';

  const warningParts: string[] = [];
  if (finalQuestions.length === 0) {
    warningParts.push('No readable questions detected offline. Try rotating the image or cropping closer.');
  } else if (confidence === 'Low') {
    warningParts.push('Scanned offline with rough/faint ink — please verify extracted text and cropped diagrams below.');
  }

  return {
    questions: finalQuestions,
    rawText: normalizedText,
    confidence,
    diagramsDetected: diagramsAttached,
    warningMessage: warningParts.join(' ')
  };
}
