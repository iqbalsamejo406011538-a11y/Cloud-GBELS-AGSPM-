/**
 * Deterministic Computer Vision OMR Scanner & Evaluator Engine
 * - Uses exact generated OMR template geometry (DOM-measured + analytical fallback)
 * - 4-corner fiducial & outer-border planar homography (rotation, skew & perspective correction)
 * - Bradley-Roth adaptive thresholding & local per-row white-paper RGB calibration (uneven lighting / shadows)
 * - Concentric core + mid-ring + quadrant fill analysis (black/blue ink, light pencil vs empty printed letter/ring/tick/cross)
 * - Strict classification: Selected Option (A-E) | SKIPPED | DOUBLE | UNCERTAIN
 * - Exact question-number key normalization & partition-safe result calculation
 */

import { Student, OMRSubjectSection, OMRSubjectScore, OMRQuestionResult } from '../types';

export type { OMRQuestionResult };

export interface OMRBubbleCoord {
  questionNumber: number;
  option: string; // 'A' | 'B' | 'C' | 'D' | 'E'
  u: number; // 0..1 normalized X relative to fiducial quad
  v: number; // 0..1 normalized Y relative to fiducial quad
  ru: number; // radius X normalized to fiducial span
  rv: number; // radius Y normalized to fiducial span
}

export interface OMRRollBubbleCoord {
  col: number; // 0..4
  digit: number; // 0..9
  u: number;
  v: number;
  ru: number;
  rv: number;
}

export interface OMRColumnBoxAnchor {
  colIdx: number;
  startQ: number;
  endQ: number;
  rowCount: number;
  u1: number;
  v1: number;
  u2: number;
  v2: number;
}

export interface OMRTemplateGeometry {
  templateVersion: number;
  examId?: string;
  optionsCount: number;
  totalQuestions: number;
  columnCount: number;
  bubbleSizePx: number;
  fontSizePt: number;
  showInstructions: boolean;
  pageAspect: number;
  fiducialNorm: {
    tl: { x: number; y: number };
    tr: { x: number; y: number };
    bl: { x: number; y: number };
    br: { x: number; y: number };
  };
  bubbles: OMRBubbleCoord[];
  rollBubbles: OMRRollBubbleCoord[];
  columnBoxes: OMRColumnBoxAnchor[];
  measuredAt?: string;
}

export interface OMROverlayBubblePoint {
  questionNumber: number;
  option: string;
  nx: number; // 0..1 in rectified image
  ny: number; // 0..1 in rectified image
  nr: number; // radius / imageWidth in rectified image
}

export interface OMROverlayRollPoint {
  col: number;
  digit: number;
  nx: number;
  ny: number;
  nr: number;
}

export interface OfflineOMREvaluationResult {
  isValidSheet: boolean;
  errorReason?: string;
  scanQuality: 'High' | 'Medium' | 'Low';
  alignmentMethod: string;
  alignmentScore: number;
  fiducialsFound: number;
  scanWarnings: string[];
  uncertainQuestions: number[];
  missingKeyQuestions: number[];
  unreadableQuestions: number[];
  rollNo: string;
  rollConfidence: 'High' | 'Partial' | 'None';
  matchedStudent: Student | null;
  answers: Record<number, string>;
  questionResults: Record<number, OMRQuestionResult>;
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  doubleMarked: number;
  uncertain: number;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  subjectScores: OMRSubjectScore[];
  rectifiedImageSrc?: string;
  overlayBubbles?: OMROverlayBubblePoint[];
  overlayRollBubbles?: OMROverlayRollPoint[];
}

export interface OfflineOMRScanOptions {
  sensitivity?: 'low' | 'normal' | 'high';
  optionsCount?: number;
  negativeMarks?: number;
  templateGeometry?: OMRTemplateGeometry | null;
  bubbleSizePx?: number;
  fontSizePt?: number;
  showInstructions?: boolean;
  examId?: string;
}

const VALID_OPTIONS = ['A', 'B', 'C', 'D', 'E'] as const;
const WARP_W = 1400;
const WARP_H = 1920; // Matches 210mm : 288mm sheet aspect ratio (1.3714)

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function getLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Normalize stored option labels & detected values across formats:
 * 'a', ' A ', '(B)', 'Option C', '1' -> 'A'..'E'
 * Blank/unanswered -> 'SKIPPED'
 * Multiple -> 'DOUBLE'
 * Unclear -> 'UNCERTAIN'
 */
export function normalizeOptionLabel(raw: unknown, optionsCount: number = 4): string {
  if (raw === null || raw === undefined) return '';
  const s = String(raw).trim().toUpperCase();
  if (!s) return '';

  if (
    s === 'SKIPPED' ||
    s === 'BLANK' ||
    s === 'NONE' ||
    s === 'UNANSWERED' ||
    s === '—' ||
    s === '-'
  ) {
    return 'SKIPPED';
  }

  if (s === 'DOUBLE' || s === 'MULTIPLE' || s === 'INVALID' || s === 'MULTI') {
    return 'DOUBLE';
  }

  if (s === 'UNCERTAIN' || s === 'AMBIGUOUS' || s === '?') {
    return 'UNCERTAIN';
  }

  // Handle comma-separated multiple options like "A,B" or "AB"
  const allowed = VALID_OPTIONS.slice(0, clamp(optionsCount, 2, 5));
  const cleanedTokens = s
    .replace(/OPTION\s*/gi, '')
    .replace(/[()[\]{}.:\s]/g, ' ')
    .trim();

  if (cleanedTokens.includes(',')) {
    const parts = cleanedTokens
      .split(',')
      .map(p => p.trim())
      .filter(Boolean);
    if (parts.length > 1) return 'DOUBLE';
  }

  // Single digit mapping: 1->A, 2->B, 3->C, 4->D, 5->E
  if (/^[1-5]$/.test(cleanedTokens)) {
    const idx = parseInt(cleanedTokens, 10) - 1;
    return idx < allowed.length ? allowed[idx] : '';
  }

  // Exact single option letter
  const singleChar = cleanedTokens.replace(/[^A-E]/g, '');
  if (singleChar.length === 1 && (allowed as readonly string[]).includes(singleChar)) {
    return singleChar;
  }
  if (singleChar.length > 1) {
    return 'DOUBLE';
  }

  return '';
}

/**
 * Normalize an entire answer key dictionary keyed strictly by question number (1..totalQuestions).
 * Never invents missing answers!
 */
export function normalizeAnswerKeyMap(
  rawKey: Record<number | string, unknown> | undefined | null,
  totalQuestions: number,
  optionsCount: number = 4
): { normalizedKey: Record<number, string>; missingQuestions: number[] } {
  const normalizedKey: Record<number, string> = {};
  const missingQuestions: number[] = [];

  for (let q = 1; q <= totalQuestions; q++) {
    const rawVal = rawKey ? (rawKey[q] ?? rawKey[String(q)]) : undefined;
    const norm = normalizeOptionLabel(rawVal, optionsCount);
    const allowed = VALID_OPTIONS.slice(0, clamp(optionsCount, 2, 5)) as readonly string[];
    if (norm && allowed.includes(norm)) {
      normalizedKey[q] = norm;
    } else {
      missingQuestions.push(q);
    }
  }

  return { normalizedKey, missingQuestions };
}

/**
 * Partition-safe evaluation helper shared by scanner, edit modal, and manual override.
 * Guarantee: correct + wrong + doubleMarked + skipped + uncertain === totalQuestions
 * No question is ever counted twice!
 */
export function evaluateAnswersAgainstKey(
  answersMap: Record<number, string>,
  totalQuestions: number,
  subjectSections: OMRSubjectSection[],
  rawAnswerKey: Record<number | string, unknown>,
  optionsCount: number = 4,
  negativeMarks: number = 0,
  priorQuestionResults?: Record<number, OMRQuestionResult>
): {
  questionResults: Record<number, OMRQuestionResult>;
  subjectScores: OMRSubjectScore[];
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  doubleMarked: number;
  uncertain: number;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  missingKeyQuestions: number[];
  uncertainQuestions: number[];
} {
  let currentStart = 1;
  const sectionRanges = subjectSections.map(sec => {
    const qCount = Math.max(0, Number(sec.questionCount) || 0);
    const startQ = currentStart;
    const endQ = currentStart + qCount - 1;
    currentStart += qCount;
    return { ...sec, startQ, endQ };
  });

  const { normalizedKey, missingQuestions: missingKeyQuestions } = normalizeAnswerKeyMap(
    rawAnswerKey,
    totalQuestions,
    optionsCount
  );

  const allowedOpts = VALID_OPTIONS.slice(0, clamp(optionsCount, 2, 5)) as readonly string[];
  const questionResults: Record<number, OMRQuestionResult> = {};
  const uncertainQuestions: number[] = [];

  let overallCorrect = 0;
  let overallWrong = 0;
  let overallDouble = 0;
  let overallSkipped = 0;
  let overallUncertain = 0;
  let overallAttempted = 0;

  for (let q = 1; q <= totalQuestions; q++) {
    const sec = sectionRanges.find(s => q >= s.startQ && q <= s.endQ) || sectionRanges[0];
    const marksPerQ = Math.max(0, Number(sec?.marksPerQuestion) || 1);
    const negPerQ = Math.max(0, Number(negativeMarks) || 0);
    const correctKey = normalizedKey[q] || '';
    const hasKey = Boolean(correctKey);

    const prior = priorQuestionResults?.[q];
    const rawStudent = answersMap[q] ?? (answersMap as Record<string, string>)[String(q)] ?? '';
    const normChoice = normalizeOptionLabel(rawStudent, optionsCount) || 'SKIPPED';

    let isCorrect = false;
    let isWrong = false;
    let isDouble = false;
    let isSkipped = false;
    let isUncertain = false;
    let status: OMRQuestionResult['status'] = 'skipped';
    let marksAwarded = 0;
    let reason = prior?.uncertainReason;

    if (normChoice === 'SKIPPED') {
      isSkipped = true;
      status = 'skipped';
      overallSkipped++;
    } else if (normChoice === 'UNCERTAIN') {
      isUncertain = true;
      status = 'uncertain';
      overallUncertain++;
      uncertainQuestions.push(q);
      reason = reason || 'Unclear / partial mark detected — requires verification';
    } else if (normChoice === 'DOUBLE') {
      isDouble = true;
      status = 'double';
      overallDouble++;
      overallAttempted++;
      marksAwarded = negPerQ > 0 ? -negPerQ : 0;
    } else if (allowedOpts.includes(normChoice)) {
      if (!hasKey) {
        isUncertain = true;
        status = 'uncertain';
        overallUncertain++;
        uncertainQuestions.push(q);
        reason = `No saved answer key configured for Question ${q}`;
      } else if (normChoice === correctKey) {
        isCorrect = true;
        status = 'correct';
        overallCorrect++;
        overallAttempted++;
        marksAwarded = marksPerQ;
      } else {
        isWrong = true;
        status = 'wrong';
        overallWrong++;
        overallAttempted++;
        marksAwarded = negPerQ > 0 ? -negPerQ : 0;
      }
    } else {
      isUncertain = true;
      status = 'uncertain';
      overallUncertain++;
      uncertainQuestions.push(q);
      reason = `Unrecognized option mark "${rawStudent}"`;
    }

    questionResults[q] = {
      ...(prior || {}),
      questionNumber: q,
      sectionCode: sec?.code || '',
      sectionName: sec?.name || '',
      detectedChoice: normChoice,
      correctAnswer: correctKey || 'N/A',
      correctChoice: correctKey || 'N/A',
      status,
      isCorrect,
      isWrong,
      isSkipped,
      isDoubleMarked: isDouble,
      isUncertain,
      marksAwarded,
      maxMarks: marksPerQ,
      uncertainReason: reason
    };
  }

  const subjectScores: OMRSubjectScore[] = sectionRanges.map(sec => {
    let subAttempted = 0;
    let subCorrect = 0;
    let subWrong = 0;
    let subDouble = 0;
    let subSkipped = 0;
    let subUncertain = 0;
    let subObtained = 0;

    for (let q = sec.startQ; q <= sec.endQ && q <= totalQuestions; q++) {
      const res = questionResults[q];
      if (!res || res.isSkipped) {
        subSkipped++;
      } else if (res.isUncertain) {
        subUncertain++;
      } else if (res.isDoubleMarked) {
        subDouble++;
        subAttempted++;
        subObtained += res.marksAwarded || 0;
      } else if (res.isCorrect) {
        subCorrect++;
        subAttempted++;
        subObtained += res.marksAwarded || 0;
      } else {
        subWrong++;
        subAttempted++;
        subObtained += res.marksAwarded || 0;
      }
    }

    const marksPerQ = Math.max(0, Number(sec.marksPerQuestion) || 1);
    const totalMarks = sec.questionCount * marksPerQ;
    const obtainedMarks = Math.max(0, subObtained);
    const percentage = totalMarks > 0 ? (obtainedMarks / totalMarks) * 100 : 0;

    return {
      sectionId: sec.id,
      name: sec.name,
      code: sec.code,
      startQ: sec.startQ,
      endQ: sec.endQ,
      totalQuestions: sec.questionCount,
      attempted: subAttempted,
      correct: subCorrect,
      wrong: subWrong,
      skipped: subSkipped,
      doubleMarked: subDouble,
      uncertain: subUncertain,
      totalMarks,
      obtainedMarks,
      percentage,
      mcqSubjectId: sec.mcqSubjectId
    };
  });

  const totalMarks = subjectScores.reduce((sum, s) => sum + s.totalMarks, 0);
  const obtainedMarks = subjectScores.reduce((sum, s) => sum + s.obtainedMarks, 0);
  const percentage = totalMarks > 0 ? (obtainedMarks / totalMarks) * 100 : 0;

  let grade = 'F';
  if (percentage >= 80) grade = 'A-1';
  else if (percentage >= 70) grade = 'A';
  else if (percentage >= 60) grade = 'B';
  else if (percentage >= 50) grade = 'C';
  else if (percentage >= 40) grade = 'D';

  return {
    questionResults,
    subjectScores,
    attempted: overallAttempted,
    correct: overallCorrect,
    wrong: overallWrong,
    skipped: overallSkipped,
    doubleMarked: overallDouble,
    uncertain: overallUncertain,
    totalMarks,
    obtainedMarks,
    percentage,
    grade,
    missingKeyQuestions,
    uncertainQuestions
  };
}

/**
 * Partition subject sections into printable sheet columns identically to OMRScannerView
 */
export function buildPrintableColumnsLayout(subjectSections: OMRSubjectSection[]) {
  let currentStart = 1;
  const cols: Array<{
    colIdx: number;
    secId: string;
    secCode: string;
    questions: number[];
  }> = [];

  subjectSections.forEach(sec => {
    const qCount = Math.max(0, Number(sec.questionCount) || 0);
    const startQ = currentStart;
    const endQ = currentStart + qCount - 1;
    currentStart += qCount;

    const qList: number[] = [];
    for (let q = startQ; q <= endQ; q++) qList.push(q);

    const maxQPerCol = Math.max(15, Math.ceil(qList.length / Math.max(1, Math.ceil(qList.length / 25))));
    for (let i = 0; i < qList.length; i += maxQPerCol) {
      cols.push({
        colIdx: cols.length,
        secId: sec.id,
        secCode: sec.code,
        questions: qList.slice(i, i + maxQPerCol)
      });
    }
  });

  return cols;
}

/**
 * Measure exact fiducial-normalized bubble geometry directly from a rendered `.omr-sheet-page` DOM node.
 * Ensures 100% 1:1 coordinate fidelity with whatever layout/font/bubbleSize generated the sheet.
 */
export function measureOMRTemplateFromDOM(
  sheetEl: HTMLElement,
  config: {
    examId?: string;
    optionsCount: number;
    totalQuestions: number;
    bubbleSizePx: number;
    fontSizePt: number;
    showInstructions: boolean;
  }
): OMRTemplateGeometry | null {
  const sheetRect = sheetEl.getBoundingClientRect();
  if (sheetRect.width < 100 || sheetRect.height < 100) return null;

  const tlEl = sheetEl.querySelector('[data-fiducial="tl"]') as HTMLElement | null;
  const trEl = sheetEl.querySelector('[data-fiducial="tr"]') as HTMLElement | null;
  const blEl = sheetEl.querySelector('[data-fiducial="bl"]') as HTMLElement | null;
  const brEl = sheetEl.querySelector('[data-fiducial="br"]') as HTMLElement | null;

  const centerOf = (el: HTMLElement | null, fallbackX: number, fallbackY: number) => {
    if (!el) return { x: fallbackX, y: fallbackY };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  // Standard printed fiducial center inset: 8px margin + 7px half-square = 15px
  const tl = centerOf(tlEl, sheetRect.left + 15, sheetRect.top + 15);
  const tr = centerOf(trEl, sheetRect.right - 15, sheetRect.top + 15);
  const bl = centerOf(blEl, sheetRect.left + 15, sheetRect.bottom - 15);
  const br = centerOf(brEl, sheetRect.right - 15, sheetRect.bottom - 15);

  const fidSpanX = Math.max(50, ((tr.x - tl.x) + (br.x - bl.x)) / 2);
  const fidSpanY = Math.max(50, ((bl.y - tl.y) + (br.y - tr.y)) / 2);

  const fiducialNorm = {
    tl: { x: (tl.x - sheetRect.left) / sheetRect.width, y: (tl.y - sheetRect.top) / sheetRect.height },
    tr: { x: (tr.x - sheetRect.left) / sheetRect.width, y: (tr.y - sheetRect.top) / sheetRect.height },
    bl: { x: (bl.x - sheetRect.left) / sheetRect.width, y: (bl.y - sheetRect.top) / sheetRect.height },
    br: { x: (br.x - sheetRect.left) / sheetRect.width, y: (br.y - sheetRect.top) / sheetRect.height }
  };

  const bubbles: OMRBubbleCoord[] = [];
  const bubbleEls = sheetEl.querySelectorAll('[data-omr-q][data-omr-opt]');
  bubbleEls.forEach(node => {
    const el = node as HTMLElement;
    const qNum = parseInt(el.dataset.omrQ || '0', 10);
    const opt = (el.dataset.omrOpt || '').toUpperCase();
    if (!qNum || !opt) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    bubbles.push({
      questionNumber: qNum,
      option: opt,
      u: (cx - tl.x) / fidSpanX,
      v: (cy - tl.y) / fidSpanY,
      ru: (r.width / 2) / fidSpanX,
      rv: (r.height / 2) / fidSpanY
    });
  });

  const rollBubbles: OMRRollBubbleCoord[] = [];
  const rollEls = sheetEl.querySelectorAll('[data-roll-col][data-roll-digit]');
  rollEls.forEach(node => {
    const el = node as HTMLElement;
    const col = parseInt(el.dataset.rollCol || '-1', 10);
    const digit = parseInt(el.dataset.rollDigit || '-1', 10);
    if (col < 0 || digit < 0) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    rollBubbles.push({
      col,
      digit,
      u: (cx - tl.x) / fidSpanX,
      v: (cy - tl.y) / fidSpanY,
      ru: (r.width / 2) / fidSpanX,
      rv: (r.height / 2) / fidSpanY
    });
  });

  const columnBoxes: OMRColumnBoxAnchor[] = [];
  const colEls = sheetEl.querySelectorAll('[data-omr-col]');
  colEls.forEach(node => {
    const el = node as HTMLElement;
    const colIdx = parseInt(el.dataset.omrCol || '-1', 10);
    const startQ = parseInt(el.dataset.omrStartQ || '0', 10);
    const endQ = parseInt(el.dataset.omrEndQ || '0', 10);
    const rowCount = parseInt(el.dataset.omrRowCount || '0', 10);
    if (colIdx < 0) return;
    const r = el.getBoundingClientRect();
    columnBoxes.push({
      colIdx,
      startQ,
      endQ,
      rowCount,
      u1: (r.left - tl.x) / fidSpanX,
      v1: (r.top - tl.y) / fidSpanY,
      u2: (r.right - tl.x) / fidSpanX,
      v2: (r.bottom - tl.y) / fidSpanY
    });
  });

  if (bubbles.length === 0) return null;

  return {
    templateVersion: 2,
    examId: config.examId,
    optionsCount: config.optionsCount,
    totalQuestions: config.totalQuestions,
    columnCount: columnBoxes.length,
    bubbleSizePx: config.bubbleSizePx,
    fontSizePt: config.fontSizePt,
    showInstructions: config.showInstructions,
    pageAspect: sheetRect.height / sheetRect.width,
    fiducialNorm,
    bubbles,
    rollBubbles,
    columnBoxes,
    measuredAt: new Date().toISOString()
  };
}

/**
 * Analytical geometric fallback matching `.omr-sheet-page` (210mm x 288mm = 793.7px x 1088.5px)
 * Used when scanning without an active DOM measurement or during standalone unit testing.
 */
export function buildAnalyticalTemplateGeometry(
  totalQuestions: number,
  subjectSections: OMRSubjectSection[],
  optionsCount: number = 4,
  bubbleSizePx: number = 19,
  fontSizePt: number = 9.5,
  showInstructions: boolean = true,
  examId?: string
): OMRTemplateGeometry {
  const PAGE_W = 793.7;
  const PAGE_H = 1088.5;
  const FID_INSET_X = 15;
  const FID_INSET_Y = 15;
  const FID_W = PAGE_W - FID_INSET_X * 2;
  const FID_H = PAGE_H - FID_INSET_Y * 2;

  const fiducialNorm = {
    tl: { x: FID_INSET_X / PAGE_W, y: FID_INSET_Y / PAGE_H },
    tr: { x: (PAGE_W - FID_INSET_X) / PAGE_W, y: FID_INSET_Y / PAGE_H },
    bl: { x: FID_INSET_X / PAGE_W, y: (PAGE_H - FID_INSET_Y) / PAGE_H },
    br: { x: (PAGE_W - FID_INSET_X) / PAGE_W, y: (PAGE_H - FID_INSET_Y) / PAGE_H }
  };

  const printableCols = buildPrintableColumnsLayout(subjectSections);
  const colCount = Math.max(1, printableCols.length);

  // Header + Student metadata block takes top ~298px (with instructions) or ~284px (without)
  const gridTopPx = showInstructions ? 298 : 284;
  const gridBottomPx = PAGE_H - 56; // Above footer signatures
  const padLR = 14;
  const gapPx = 4.5;
  const usableGridW = PAGE_W - padLR * 2 - gapPx * (colCount - 1);
  const colW = usableGridW / colCount;

  const colHeaderH = 22;
  const colFooterH = 16;
  const rowsAreaTop = gridTopPx + colHeaderH + 4;
  const rowsAreaBottom = gridBottomPx - colFooterH - 4;

  const opts = VALID_OPTIONS.slice(0, clamp(optionsCount, 2, 5));
  const bubbleGap = 6; // Tailwind gap-1.5
  const rowPadRight = 6; // p-1 + px-1
  const bRadiusPx = bubbleSizePx / 2;

  const bubbles: OMRBubbleCoord[] = [];
  const columnBoxes: OMRColumnBoxAnchor[] = [];

  printableCols.forEach((col, colIdx) => {
    const colX1 = padLR + colIdx * (colW + gapPx);
    const colX2 = colX1 + colW;
    const qLen = Math.max(1, col.questions.length);

    columnBoxes.push({
      colIdx,
      startQ: col.questions[0] || 1,
      endQ: col.questions[qLen - 1] || 1,
      rowCount: qLen,
      u1: (colX1 - FID_INSET_X) / FID_W,
      v1: (gridTopPx - FID_INSET_Y) / FID_H,
      u2: (colX2 - FID_INSET_X) / FID_W,
      v2: (gridBottomPx - FID_INSET_Y) / FID_H
    });

    const rowHeight = (rowsAreaBottom - rowsAreaTop) / qLen;
    // Right-aligned option group inside row (matching flex justify-between)
    const totalOptsGroupW = opts.length * bubbleSizePx + (opts.length - 1) * bubbleGap;
    const optsStartX = colX2 - rowPadRight - totalOptsGroupW;

    col.questions.forEach((qNum, rIdx) => {
      if (qNum > totalQuestions) return;
      const cy = rowsAreaTop + (rIdx + 0.5) * rowHeight;

      opts.forEach((opt, optIdx) => {
        const cx = optsStartX + optIdx * (bubbleSizePx + bubbleGap) + bRadiusPx;
        bubbles.push({
          questionNumber: qNum,
          option: opt,
          u: (cx - FID_INSET_X) / FID_W,
          v: (cy - FID_INSET_Y) / FID_H,
          ru: bRadiusPx / FID_W,
          rv: bRadiusPx / FID_H
        });
      });
    });
  });

  // Roll number grid on right col-span-5 of metadata card (clears gridTopPx)
  const rollBubbles: OMRRollBubbleCoord[] = [];
  const rollCenterX = 636;
  const rollStartY = 132;
  const rollColPitch = 20; // w-3.5 (14px) + gap-1.5 (6px)
  const rollRowPitch = 14.5; // w-3.5 (14px) + 0.5px
  const rollStartX = rollCenterX - 2 * rollColPitch;

  for (let c = 0; c < 5; c++) {
    for (let d = 0; d <= 9; d++) {
      const cx = rollStartX + c * rollColPitch;
      const cy = rollStartY + d * rollRowPitch;
      rollBubbles.push({
        col: c,
        digit: d,
        u: (cx - FID_INSET_X) / FID_W,
        v: (cy - FID_INSET_Y) / FID_H,
        ru: 7 / FID_W,
        rv: 7 / FID_H
      });
    }
  }

  return {
    templateVersion: 2,
    examId,
    optionsCount,
    totalQuestions,
    columnCount: colCount,
    bubbleSizePx,
    fontSizePt,
    showInstructions,
    pageAspect: PAGE_H / PAGE_W,
    fiducialNorm,
    bubbles,
    rollBubbles,
    columnBoxes
  };
}

// =============================================================================
// COMPUTER VISION: ADAPTIVE THRESHOLDING, CCL, FIDUCIALS & HOMOGRAPHY WARP
// =============================================================================

interface Pt {
  x: number;
  y: number;
}

interface ComponentBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  area: number;
  cx: number;
  cy: number;
}

function buildIntegralImage(gray: Uint8Array, w: number, h: number): Float64Array {
  const stride = w + 1;
  const intImg = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const rowOff = y * w;
    const curOff = (y + 1) * stride;
    const prevOff = y * stride;
    for (let x = 0; x < w; x++) {
      rowSum += gray[rowOff + x];
      intImg[curOff + x + 1] = intImg[prevOff + x + 1] + rowSum;
    }
  }
  return intImg;
}

function boxSum(intImg: Float64Array, stride: number, x1: number, y1: number, x2: number, y2: number): number {
  return (
    intImg[(y2 + 1) * stride + (x2 + 1)] -
    intImg[y1 * stride + (x2 + 1)] -
    intImg[(y2 + 1) * stride + x1] +
    intImg[y1 * stride + x1]
  );
}

/**
 * Iterative 4-connected component extraction on binary Uint8Array
 */
function extractComponents(mask: Uint8Array, w: number, h: number, minArea: number, maxArea: number): ComponentBox[] {
  const visited = new Uint8Array(w * h);
  const stackX = new Int32Array(w * h);
  const stackY = new Int32Array(w * h);
  const components: ComponentBox[] = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (mask[idx] === 0 || visited[idx] === 1) continue;

      let sp = 0;
      stackX[sp] = x;
      stackY[sp] = y;
      sp++;
      visited[idx] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;
      let sumX = 0;
      let sumY = 0;

      while (sp > 0) {
        sp--;
        const cx = stackX[sp];
        const cy = stackY[sp];
        area++;
        sumX += cx;
        sumY += cy;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        // 4 neighbors
        if (cx > 0) {
          const n = cy * w + (cx - 1);
          if (mask[n] === 1 && visited[n] === 0) {
            visited[n] = 1;
            stackX[sp] = cx - 1;
            stackY[sp] = cy;
            sp++;
          }
        }
        if (cx + 1 < w) {
          const n = cy * w + (cx + 1);
          if (mask[n] === 1 && visited[n] === 0) {
            visited[n] = 1;
            stackX[sp] = cx + 1;
            stackY[sp] = cy;
            sp++;
          }
        }
        if (cy > 0) {
          const n = (cy - 1) * w + cx;
          if (mask[n] === 1 && visited[n] === 0) {
            visited[n] = 1;
            stackX[sp] = cx;
            stackY[sp] = cy - 1;
            sp++;
          }
        }
        if (cy + 1 < h) {
          const n = (cy + 1) * w + cx;
          if (mask[n] === 1 && visited[n] === 0) {
            visited[n] = 1;
            stackX[sp] = cx;
            stackY[sp] = cy + 1;
            sp++;
          }
        }
      }

      if (area >= minArea && area <= maxArea) {
        components.push({
          minX,
          maxX,
          minY,
          maxY,
          area,
          cx: sumX / area,
          cy: sumY / area
        });
      }
    }
  }

  return components;
}

/**
 * Find the bright neutral white-paper sheet region & refine its 4 outer corners
 */
function detectPaperCorners(
  rgba: Uint8ClampedArray,
  gray: Uint8Array,
  w: number,
  h: number
): { corners: [Pt, Pt, Pt, Pt] | null; coverage: number; meanPaperLum: number } {
  // Paper pixels have moderate-to-high luminance and relatively low color saturation
  const mask = new Uint8Array(w * h);
  let brightCount = 0;

  // Estimate bright percentile to adapt to dark/dim rooms
  const hist = new Int32Array(256);
  for (let i = 0; i < gray.length; i += 4) hist[gray[i]]++;
  let cum = 0;
  const sampleCount = Math.ceil(gray.length / 4);
  let p75 = 180;
  let p35 = 110;
  for (let v = 0; v < 256; v++) {
    cum += hist[v];
    if (cum >= sampleCount * 0.35 && p35 === 110) p35 = v;
    if (cum >= sampleCount * 0.75) {
      p75 = v;
      break;
    }
  }

  const paperLumThresh = Math.max(90, Math.min(185, p75 * 0.68));
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

    if (gray[i] >= paperLumThresh && sat <= 0.42) {
      mask[i] = 1;
      brightCount++;
    }
  }

  const coverage = brightCount / (w * h);
  if (coverage < 0.22) {
    return { corners: null, coverage, meanPaperLum: p75 };
  }

  // If virtually the whole frame is paper (> 90%), outer image corners approximate sheet corners
  const comps = extractComponents(mask, w, h, Math.floor(w * h * 0.18), w * h);
  if (comps.length === 0) {
    return { corners: null, coverage, meanPaperLum: p75 };
  }

  comps.sort((a, b) => b.area - a.area);
  const mainComp = comps[0];

  // Collect boundary / extremal points of bright paper
  let tl: Pt = { x: w, y: h };
  let tr: Pt = { x: 0, y: h };
  let bl: Pt = { x: w, y: 0 };
  let br: Pt = { x: 0, y: 0 };

  let bestTL = Infinity;
  let bestTR = -Infinity;
  let bestBL = Infinity;
  let bestBR = -Infinity;

  for (let y = mainComp.minY; y <= mainComp.maxY; y++) {
    for (let x = mainComp.minX; x <= mainComp.maxX; x++) {
      if (mask[y * w + x] === 0) continue;
      const sum = x + y;
      const diff = x - y;
      if (sum < bestTL) {
        bestTL = sum;
        tl = { x, y };
      }
      if (diff > bestTR) {
        bestTR = diff;
        tr = { x, y };
      }
      if (diff < bestBL) {
        bestBL = diff;
        bl = { x, y };
      }
      if (sum > bestBR) {
        bestBR = sum;
        br = { x, y };
      }
    }
  }

  return { corners: [tl, tr, bl, br], coverage, meanPaperLum: p75 };
}

/**
 * Refine a candidate fiducial center at full resolution via dark-intensity-weighted centroid
 */
function refineFiducialCenterFullRes(
  fullGray: Uint8Array,
  fullW: number,
  fullH: number,
  approxX: number,
  approxY: number,
  searchHalf: number
): Pt {
  const x1 = Math.max(0, Math.round(approxX - searchHalf));
  const y1 = Math.max(0, Math.round(approxY - searchHalf));
  const x2 = Math.min(fullW - 1, Math.round(approxX + searchHalf));
  const y2 = Math.min(fullH - 1, Math.round(approxY + searchHalf));

  // Estimate local light surround on window border
  let borderSum = 0;
  let borderCnt = 0;
  for (let x = x1; x <= x2; x++) {
    borderSum += fullGray[y1 * fullW + x] + fullGray[y2 * fullW + x];
    borderCnt += 2;
  }
  const surround = borderCnt > 0 ? borderSum / borderCnt : 220;
  const darkCutoff = Math.min(165, surround * 0.68);

  let wSum = 0;
  let xSum = 0;
  let ySum = 0;
  for (let y = y1; y <= y2; y++) {
    const off = y * fullW;
    for (let x = x1; x <= x2; x++) {
      const g = fullGray[off + x];
      if (g < darkCutoff) {
        const weight = darkCutoff - g;
        wSum += weight;
        xSum += x * weight;
        ySum += y * weight;
      }
    }
  }

  if (wSum > 0) {
    return { x: xSum / wSum, y: ySum / wSum };
  }
  return { x: approxX, y: approxY };
}

/**
 * Bilinear interpolation inside a quad [TL, TR, BL, BR]
 */
function quadPoint(tl: Pt, tr: Pt, bl: Pt, br: Pt, u: number, v: number): Pt {
  const topX = tl.x + u * (tr.x - tl.x);
  const topY = tl.y + u * (tr.y - tl.y);
  const botX = bl.x + u * (br.x - bl.x);
  const botY = bl.y + u * (br.y - bl.y);
  return {
    x: topX + v * (botX - topX),
    y: topY + v * (botY - topY)
  };
}

/**
 * Detect 4 corner black square fiducial markers (primary alignment)
 * Returns full-res coordinates of [F_TL, F_TR, F_BL, F_BR] and alignment diagnostics.
 */
function detectSheetFiducials(
  fullCanvas: HTMLCanvasElement,
  fullGray: Uint8Array,
  fullRgba: Uint8ClampedArray,
  template: OMRTemplateGeometry
): {
  fiducials: [Pt, Pt, Pt, Pt] | null;
  alignmentMethod: string;
  fiducialsFound: number;
  alignmentScore: number;
  paperCoverage: number;
} {
  const fullW = fullCanvas.width;
  const fullH = fullCanvas.height;

  // Work at ~680px width for fast CCL
  const ds = Math.max(1, Math.round(fullW / 680));
  const dw = Math.floor(fullW / ds);
  const dh = Math.floor(fullH / ds);
  const dGray = new Uint8Array(dw * dh);
  const dRgba = new Uint8ClampedArray(dw * dh * 4);

  for (let y = 0; y < dh; y++) {
    const sy = y * ds;
    for (let x = 0; x < dw; x++) {
      const sx = x * ds;
      const si = sy * fullW + sx;
      const di = y * dw + x;
      dGray[di] = fullGray[si];
      dRgba[di * 4] = fullRgba[si * 4];
      dRgba[di * 4 + 1] = fullRgba[si * 4 + 1];
      dRgba[di * 4 + 2] = fullRgba[si * 4 + 2];
      dRgba[di * 4 + 3] = 255;
    }
  }

  const paper = detectPaperCorners(dRgba, dGray, dw, dh);
  const sheetQuad: [Pt, Pt, Pt, Pt] = paper.corners || [
    { x: 0, y: 0 },
    { x: dw - 1, y: 0 },
    { x: 0, y: dh - 1 },
    { x: dw - 1, y: dh - 1 }
  ];

  // Adaptive dark binary mask on downsampled image
  const intImg = buildIntegralImage(dGray, dw, dh);
  const stride = dw + 1;
  const winR = Math.max(8, Math.round(dw * 0.032));
  const darkMask = new Uint8Array(dw * dh);

  for (let y = 0; y < dh; y++) {
    const y1 = Math.max(0, y - winR);
    const y2 = Math.min(dh - 1, y + winR);
    for (let x = 0; x < dw; x++) {
      const x1 = Math.max(0, x - winR);
      const x2 = Math.min(dw - 1, x + winR);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const mean = boxSum(intImg, stride, x1, y1, x2, y2) / count;
      const g = dGray[y * dw + x];
      const pi = (y * dw + x) * 4;
      const r = dRgba[pi];
      const gr = dRgba[pi + 1];
      const b = dRgba[pi + 2];
      const sat = Math.max(r, gr, b) - Math.min(r, gr, b);

      // Black fiducial squares are dark, neutral gray/black, well below local surround
      if (g < mean * 0.72 && g < 155 && sat < 45) {
        darkMask[y * dw + x] = 1;
      }
    }
  }

  const minFidArea = Math.max(12, Math.round((dw * 0.0065) ** 2));
  const maxFidArea = Math.max(250, Math.round((dw * 0.048) ** 2));
  const comps = extractComponents(darkMask, dw, dh, minFidArea, maxFidArea);

  // Filter strictly for solid square-ish fiducials surrounded by light paper
  const fidCandidates = comps.filter(c => {
    const bw = c.maxX - c.minX + 1;
    const bh = c.maxY - c.minY + 1;
    if (bw < 3 || bh < 3) return false;
    const aspect = Math.max(bw / bh, bh / bw);
    if (aspect > 1.75) return false;
    const solidity = c.area / (bw * bh);
    if (solidity < 0.50) return false;

    // Check lighting-adaptive lighter halo around component (works under shadows too)
    let innerLumSum = 0;
    const sampleY = Math.round(c.cy);
    const sampleX = Math.round(c.cx);
    innerLumSum = dGray[clamp(sampleY, 0, dh - 1) * dw + clamp(sampleX, 0, dw - 1)];
    const haloMinLum = Math.max(72, innerLumSum * 1.65);

    let lightHalo = 0;
    let totalHalo = 0;
    const pad = Math.max(2, Math.round(Math.max(bw, bh) * 0.45));
    const hx1 = Math.max(0, c.minX - pad);
    const hx2 = Math.min(dw - 1, c.maxX + pad);
    const hy1 = Math.max(0, c.minY - pad);
    const hy2 = Math.min(dh - 1, c.maxY + pad);

    for (let x = hx1; x <= hx2; x++) {
      if (dGray[hy1 * dw + x] >= haloMinLum) lightHalo++;
      if (dGray[hy2 * dw + x] >= haloMinLum) lightHalo++;
      totalHalo += 2;
    }
    for (let y = hy1; y <= hy2; y++) {
      if (dGray[y * dw + hx1] >= haloMinLum) lightHalo++;
      if (dGray[y * dw + hx2] >= haloMinLum) lightHalo++;
      totalHalo += 2;
    }
    return totalHalo > 0 && lightHalo / totalHalo >= 0.52;
  });

  // Search each of the 4 expected corner pockets of the detected paper quad
  const [sTL, sTR, sBL, sBR] = sheetQuad;
  const sheetW = Math.hypot(sTR.x - sTL.x, sTR.y - sTL.y);
  const sheetH = Math.hypot(sBL.x - sTL.x, sBL.y - sTL.y);
  const searchRadius = Math.max(32, Math.min(sheetW, sheetH) * 0.14);

  const expectedPocket = [
    quadPoint(sTL, sTR, sBL, sBR, template.fiducialNorm.tl.x, template.fiducialNorm.tl.y),
    quadPoint(sTL, sTR, sBL, sBR, template.fiducialNorm.tr.x, template.fiducialNorm.tr.y),
    quadPoint(sTL, sTR, sBL, sBR, template.fiducialNorm.bl.x, template.fiducialNorm.bl.y),
    quadPoint(sTL, sTR, sBL, sBR, template.fiducialNorm.br.x, template.fiducialNorm.br.y)
  ];

  const picked: Array<Pt | null> = expectedPocket.map(target => {
    let best: ComponentBox | null = null;
    let bestScore = Infinity;

    for (const c of fidCandidates) {
      const dist = Math.hypot(c.cx - target.x, c.cy - target.y);
      if (dist <= searchRadius) {
        const bw = c.maxX - c.minX + 1;
        const bh = c.maxY - c.minY + 1;
        const solidity = c.area / (bw * bh);
        // Prefer closest square near corner pocket with high solidity
        const score = dist - solidity * 12;
        if (score < bestScore) {
          bestScore = score;
          best = c;
        }
      }
    }

    if (!best) return null;
    const halfWin = Math.max(12, Math.round(Math.max(best.maxX - best.minX, best.maxY - best.minY) * ds * 0.9));
    return refineFiducialCenterFullRes(fullGray, fullW, fullH, best.cx * ds, best.cy * ds, halfWin);
  });

  const foundIndices = picked.map((p, idx) => (p ? idx : -1)).filter(i => i >= 0);

  // Case 1: All 4 fiducials found -> exact 4-corner homography
  if (foundIndices.length === 4 && picked[0] && picked[1] && picked[2] && picked[3]) {
    const fQuad: [Pt, Pt, Pt, Pt] = [picked[0], picked[1], picked[2], picked[3]];
    if (isValidQuad(fQuad, fullW, fullH)) {
      return {
        fiducials: fQuad,
        alignmentMethod: '4-fiducial-homography',
        fiducialsFound: 4,
        alignmentScore: 0.98,
        paperCoverage: paper.coverage
      };
    }
  }

  // Case 2: 3 out of 4 fiducials found -> complete parallelogram corner
  if (foundIndices.length === 3) {
    const p = [...picked];
    if (!p[0] && p[1] && p[2] && p[3]) p[0] = { x: p[1].x + p[2].x - p[3].x, y: p[1].y + p[2].y - p[3].y };
    if (!p[1] && p[0] && p[2] && p[3]) p[1] = { x: p[0].x + p[3].x - p[2].x, y: p[0].y + p[3].y - p[2].y };
    if (!p[2] && p[0] && p[1] && p[3]) p[2] = { x: p[0].x + p[3].x - p[1].x, y: p[0].y + p[3].y - p[1].y };
    if (!p[3] && p[0] && p[1] && p[2]) p[3] = { x: p[1].x + p[2].x - p[0].x, y: p[1].y + p[2].y - p[0].y };

    if (p[0] && p[1] && p[2] && p[3] && isValidQuad([p[0], p[1], p[2], p[3]], fullW, fullH)) {
      return {
        fiducials: [p[0], p[1], p[2], p[3]],
        alignmentMethod: '3-fiducial-affine',
        fiducialsFound: 3,
        alignmentScore: 0.86,
        paperCoverage: paper.coverage
      };
    }
  }

  // Case 3: Paper quad fallback (clean screenshot or showFiducials disabled)
  if (paper.corners) {
    const [ptl, ptr, pbl, pbr] = paper.corners.map(pt => ({ x: pt.x * ds, y: pt.y * ds })) as [Pt, Pt, Pt, Pt];
    if (isValidQuad([ptl, ptr, pbl, pbr], fullW, fullH)) {
      const fTL = quadPoint(ptl, ptr, pbl, pbr, template.fiducialNorm.tl.x, template.fiducialNorm.tl.y);
      const fTR = quadPoint(ptl, ptr, pbl, pbr, template.fiducialNorm.tr.x, template.fiducialNorm.tr.y);
      const fBL = quadPoint(ptl, ptr, pbl, pbr, template.fiducialNorm.bl.x, template.fiducialNorm.bl.y);
      const fBR = quadPoint(ptl, ptr, pbl, pbr, template.fiducialNorm.br.x, template.fiducialNorm.br.y);

      return {
        fiducials: [fTL, fTR, fBL, fBR],
        alignmentMethod: 'border-quad',
        fiducialsFound: foundIndices.length,
        alignmentScore: 0.76,
        paperCoverage: paper.coverage
      };
    }
  }

  // Case 4: Full image frame fallback if image already fits A4 portrait aspect ratio
  const aspect = fullH / Math.max(1, fullW);
  if (aspect >= 1.12 && aspect <= 1.68) {
    const ptl = { x: 0, y: 0 };
    const ptr = { x: fullW - 1, y: 0 };
    const pbl = { x: 0, y: fullH - 1 };
    const pbr = { x: fullW - 1, y: fullH - 1 };
    return {
      fiducials: [
        quadPoint(ptl, ptr, pbl, pbr, template.fiducialNorm.tl.x, template.fiducialNorm.tl.y),
        quadPoint(ptl, ptr, pbl, pbr, template.fiducialNorm.tr.x, template.fiducialNorm.tr.y),
        quadPoint(ptl, ptr, pbl, pbr, template.fiducialNorm.bl.x, template.fiducialNorm.bl.y),
        quadPoint(ptl, ptr, pbl, pbr, template.fiducialNorm.br.x, template.fiducialNorm.br.y)
      ],
      alignmentMethod: 'direct-aspect-fit',
      fiducialsFound: foundIndices.length,
      alignmentScore: 0.65,
      paperCoverage: paper.coverage
    };
  }

  return {
    fiducials: null,
    alignmentMethod: 'failed',
    fiducialsFound: foundIndices.length,
    alignmentScore: 0,
    paperCoverage: paper.coverage
  };
}

function isValidQuad(quad: [Pt, Pt, Pt, Pt], imgW: number, imgH: number): boolean {
  const [tl, tr, bl, br] = quad;
  const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  const botW = Math.hypot(br.x - bl.x, br.y - bl.y);
  const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
  const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);

  if (topW < imgW * 0.25 || botW < imgW * 0.25) return false;
  if (leftH < imgH * 0.25 || rightH < imgH * 0.25) return false;

  // Convex orientation checks
  if (tr.x <= tl.x || br.x <= bl.x) return false;
  if (bl.y <= tl.y || br.y <= tr.y) return false;

  // Symmetry check against degenerate quads
  const wRatio = Math.max(topW, botW) / Math.max(1, Math.min(topW, botW));
  const hRatio = Math.max(leftH, rightH) / Math.max(1, Math.min(leftH, rightH));
  if (wRatio > 1.55 || hRatio > 1.55) return false;

  return true;
}

/**
 * Solve 8x8 linear system for planar homography: dst -> src
 */
function solveHomography(dstPts: [Pt, Pt, Pt, Pt], srcPts: [Pt, Pt, Pt, Pt]): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const dx = dstPts[i].x;
    const dy = dstPts[i].y;
    const sx = srcPts[i].x;
    const sy = srcPts[i].y;

    A.push([dx, dy, 1, 0, 0, 0, -dx * sx, -dy * sx]);
    b.push(sx);

    A.push([0, 0, 0, dx, dy, 1, -dx * sy, -dy * sy]);
    b.push(sy);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[maxRow][col])) {
        maxRow = row;
      }
    }

    if (Math.abs(A[maxRow][col]) < 1e-9) return null;

    [A[col], A[maxRow]] = [A[maxRow], A[col]];
    [b[col], b[maxRow]] = [b[maxRow], b[col]];

    const pivot = A[col][col];
    for (let j = col; j < n; j++) A[col][j] /= pivot;
    b[col] /= pivot;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }

  return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
}

/**
 * Warp source RGBA image via inverse homography with bilinear interpolation
 */
function warpImageHomography(
  srcRgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  H: number[],
  dstW: number,
  dstH: number
): ImageData {
  const out = new ImageData(dstW, dstH);
  const dst = out.data;

  const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = H;

  for (let dy = 0; dy < dstH; dy++) {
    const dyH1 = h1 * dy + h2;
    const dyH4 = h4 * dy + h5;
    const dyH7 = h7 * dy + h8;
    const dstRow = dy * dstW;

    for (let dx = 0; dx < dstW; dx++) {
      const denom = h6 * dx + dyH7;
      if (Math.abs(denom) < 1e-6) continue;
      const invD = 1 / denom;
      const sx = (h0 * dx + dyH1) * invD;
      const sy = (h3 * dx + dyH4) * invD;

      const x0 = sx | 0;
      const y0 = sy | 0;
      const dIdx = (dstRow + dx) * 4;

      if (sx >= 0 && sy >= 0 && x0 < srcW - 1 && y0 < srcH - 1) {
        const fx = sx - x0;
        const fy = sy - y0;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;

        const i00 = (y0 * srcW + x0) * 4;
        const i10 = i00 + 4;
        const i01 = ((y0 + 1) * srcW + x0) * 4;
        const i11 = i01 + 4;

        dst[dIdx] = srcRgba[i00] * w00 + srcRgba[i10] * w10 + srcRgba[i01] * w01 + srcRgba[i11] * w11;
        dst[dIdx + 1] = srcRgba[i00 + 1] * w00 + srcRgba[i10 + 1] * w10 + srcRgba[i01 + 1] * w01 + srcRgba[i11 + 1] * w11;
        dst[dIdx + 2] = srcRgba[i00 + 2] * w00 + srcRgba[i10 + 2] * w10 + srcRgba[i01 + 2] * w01 + srcRgba[i11 + 2] * w11;
        dst[dIdx + 3] = 255;
      } else {
        const cx = clamp(Math.round(sx), 0, srcW - 1);
        const cy = clamp(Math.round(sy), 0, srcH - 1);
        const ci = (cy * srcW + cx) * 4;
        dst[dIdx] = srcRgba[ci];
        dst[dIdx + 1] = srcRgba[ci + 1];
        dst[dIdx + 2] = srcRgba[ci + 2];
        dst[dIdx + 3] = 255;
      }
    }
  }

  return out;
}

// =============================================================================
// LOCAL COLUMN SNAP & HIGH-PRECISION BUBBLE FILL SAMPLER
// =============================================================================

interface BubbleAnalysisMetrics {
  fillScore: number;
  meanNormInk: number;
  midRingRatio: number;
  fillRatioLight: number;
  fillRatioStrong: number;
  quadrantCoverage: number;
  ringContrast: number;
  paperLum: number;
}

/**
 * Sample local white-paper RGB baseline immediately around a question row (75th percentile)
 * so shadows, flash glare, and lighting gradients cancel out per-row!
 */
function sampleLocalPaperBaseline(
  rgba: Uint8ClampedArray,
  gray: Uint8Array,
  w: number,
  h: number,
  cxMin: number,
  cxMax: number,
  cy: number,
  halfH: number
): { pr: number; pg: number; pb: number; paperLum: number } {
  const x1 = clamp(Math.round(cxMin), 0, w - 1);
  const x2 = clamp(Math.round(cxMax), 0, w - 1);
  const y1 = clamp(Math.round(cy - halfH), 0, h - 1);
  const y2 = clamp(Math.round(cy + halfH), 0, h - 1);

  const samples: Array<{ l: number; r: number; g: number; b: number }> = [];
  const stepX = Math.max(2, Math.floor((x2 - x1) / 24));
  const stepY = Math.max(2, Math.floor((y2 - y1) / 4));

  for (let y = y1; y <= y2; y += stepY) {
    for (let x = x1; x <= x2; x += stepX) {
      const idx = y * w + x;
      const p = idx * 4;
      samples.push({ l: gray[idx], r: rgba[p], g: rgba[p + 1], b: rgba[p + 2] });
    }
  }

  if (samples.length === 0) {
    return { pr: 245, pg: 245, pb: 245, paperLum: 245 };
  }

  samples.sort((a, b) => a.l - b.l);
  const p78Idx = Math.min(samples.length - 1, Math.floor(samples.length * 0.78));
  const ref = samples[p78Idx];
  return {
    pr: Math.max(60, ref.r),
    pg: Math.max(60, ref.g),
    pb: Math.max(60, ref.b),
    paperLum: Math.max(60, ref.l)
  };
}

/**
 * Analyze a single circular bubble interior (dist <= 0.77 * R) + outer printed ring edge
 * Strictly ignores the 1.5px dark printed border ring so blank bubbles score low!
 */
function analyzeBubbleInterior(
  rgba: Uint8ClampedArray,
  gray: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  paper: { pr: number; pg: number; pb: number; paperLum: number }
): BubbleAnalysisMetrics {
  const r = clamp(radius, 5, 36);
  const coreMaxR = r * 0.77; // Strictly inside printed circle border
  const midRingMinR = r * 0.40;
  const ringInnerR = r * 0.84;
  const ringOuterR = r * 1.15;

  const coreMaxSq = coreMaxR * coreMaxR;
  const midRingMinSq = midRingMinR * midRingMinR;
  const ringInnerSq = ringInnerR * ringInnerR;
  const ringOuterSq = ringOuterR * ringOuterR;

  const startX = Math.max(0, Math.floor(cx - ringOuterR));
  const endX = Math.min(w - 1, Math.ceil(cx + ringOuterR));
  const startY = Math.max(0, Math.floor(cy - ringOuterR));
  const endY = Math.min(h - 1, Math.ceil(cy + ringOuterR));

  const lightInkCut = Math.max(20, paper.paperLum * 0.115);
  const strongInkCut = Math.max(42, paper.paperLum * 0.23);

  let coreCount = 0;
  let midCount = 0;
  let midDarkCount = 0;
  let lightHits = 0;
  let strongHits = 0;
  let totalInkDelta = 0;

  const quadTotal = [0, 0, 0, 0];
  const quadDark = [0, 0, 0, 0];

  let ringSum = 0;
  let ringCount = 0;

  for (let py = startY; py <= endY; py++) {
    const dy = py - cy;
    const dySq = dy * dy;
    const rowOff = py * w;

    for (let px = startX; px <= endX; px++) {
      const dx = px - cx;
      const distSq = dx * dx + dySq;

      if (distSq <= coreMaxSq) {
        const idx = rowOff + px;
        const p = idx * 4;
        const pr = rgba[p];
        const pg = rgba[p + 1];
        const pb = rgba[p + 2];
        const lum = gray[idx];

        const lumDrop = Math.max(0, paper.paperLum - lum);
        const chanDrop = Math.max(0, paper.pr - pr, paper.pg - pg, paper.pb - pb);
        // Combined luminance + chromatic ink drop detects black ink, pencil, AND blue/red pen
        const inkDelta = 0.45 * lumDrop + 0.55 * chanDrop;

        coreCount++;
        totalInkDelta += inkDelta;

        const isLightInk = inkDelta >= lightInkCut;
        if (isLightInk) lightHits++;
        if (inkDelta >= strongInkCut) strongHits++;

        if (distSq >= midRingMinSq) {
          midCount++;
          if (isLightInk) midDarkCount++;
        }

        const qIdx = (dy >= 0 ? 2 : 0) + (dx >= 0 ? 1 : 0);
        quadTotal[qIdx]++;
        if (isLightInk) quadDark[qIdx]++;
      } else if (distSq >= ringInnerSq && distSq <= ringOuterSq) {
        ringSum += gray[rowOff + px];
        ringCount++;
      }
    }
  }

  if (coreCount === 0) {
    return {
      fillScore: 0,
      meanNormInk: 0,
      midRingRatio: 0,
      fillRatioLight: 0,
      fillRatioStrong: 0,
      quadrantCoverage: 0,
      ringContrast: 0,
      paperLum: paper.paperLum
    };
  }

  let quadrantCoverage = 0;
  for (let q = 0; q < 4; q++) {
    if (quadTotal[q] > 0 && quadDark[q] / quadTotal[q] >= 0.27) {
      quadrantCoverage++;
    }
  }

  const fillRatioLight = lightHits / coreCount;
  const fillRatioStrong = strongHits / coreCount;
  const midRingRatio = midCount > 0 ? midDarkCount / midCount : fillRatioLight;
  const meanInk = totalInkDelta / coreCount;
  const meanNormInk = clamp(meanInk / Math.max(68, paper.paperLum * 0.46), 0, 1);

  const ringMean = ringCount > 0 ? ringSum / ringCount : paper.paperLum;
  const ringContrast = Math.max(0, paper.paperLum - ringMean);

  let fillScore =
    0.34 * meanNormInk +
    0.30 * midRingRatio +
    0.20 * fillRatioLight +
    0.16 * fillRatioStrong;

  // Mild penalty for single-quadrant ticks/slashes/specks that do not fill the bubble
  if (quadrantCoverage <= 1 && fillRatioStrong < 0.30) {
    fillScore *= 0.72;
  }

  return {
    fillScore: clamp(fillScore, 0, 1),
    meanNormInk,
    midRingRatio,
    fillRatioLight,
    fillRatioStrong,
    quadrantCoverage,
    ringContrast,
    paperLum: paper.paperLum
  };
}

/**
 * Refine bubble centers inside each column against actual printed black header bar & bubble ring gradients
 * Handles tiny printer scaling/margin shifts (`±18px` max).
 */
function estimateColumnOffset(
  gray: Uint8Array,
  w: number,
  h: number,
  colBox: OMRColumnBoxAnchor,
  colBubbles: OMRBubbleCoord[],
  fidOriginX: number,
  fidOriginY: number,
  fidSpanX: number,
  fidSpanY: number
): { dx: number; dy: number } {
  if (colBubbles.length === 0) return { dx: 0, dy: 0 };

  const x1 = clamp(Math.round(fidOriginX + colBox.u1 * fidSpanX), 0, w - 1);
  const x2 = clamp(Math.round(fidOriginX + colBox.u2 * fidSpanX), 0, w - 1);
  const yTopExpected = fidOriginY + colBox.v1 * fidSpanY;

  // Locate solid black column header bar (`bg-slate-950`) vertically within ±40px
  let dyBarOffset = 0;
  let bestBarDarkness = 0;
  const spanX = Math.max(20, x2 - x1 - 24);
  const scanX1 = x1 + 12;
  const scanX2 = x2 - 12;

  for (let dy = -38; dy <= 38; dy += 2) {
    const ry = clamp(Math.round(yTopExpected + dy), 0, h - 1);
    let dark = 0;
    for (let x = scanX1; x <= scanX2; x += 2) {
      if (gray[ry * w + x] < 105) dark++;
    }
    const ratio = dark / Math.max(1, Math.ceil(spanX / 2));
    if (ratio > bestBarDarkness && ratio >= 0.45) {
      bestBarDarkness = ratio;
      // Top edge to bar center (~10px downward)
      dyBarOffset = dy;
    }
  }

  // Also test ring alignment on sample bubbles from top, middle, and bottom of this column
  const sampleIndices = [
    0,
    Math.min(colBubbles.length - 1, Math.floor(colBubbles.length / 2)),
    colBubbles.length - 1
  ];
  let bestRingDx = 0;
  let bestRingDy = bestBarDarkness >= 0.50 ? clamp(dyBarOffset - 9, -22, 22) : 0;
  let bestRingScore = -Infinity;

  const baseDy = bestRingDy;
  for (let testDy = baseDy - 8; testDy <= baseDy + 8; testDy += 2) {
    for (let testDx = -12; testDx <= 12; testDx += 2) {
      let score = 0;
      for (const sIdx of sampleIndices) {
        const b = colBubbles[sIdx];
        const cx = fidOriginX + b.u * fidSpanX + testDx;
        const cy = fidOriginY + b.v * fidSpanY + testDy;
        const r = clamp(((b.ru * fidSpanX) + (b.rv * fidSpanY)) / 2, 6, 32);

        // Printed dark border sits at radius ~ 0.96 * r
        for (let a = 0; a < 12; a++) {
          const ang = (a * Math.PI * 2) / 12;
          const rx = clamp(Math.round(cx + Math.cos(ang) * (r * 0.96)), 0, w - 1);
          const ry = clamp(Math.round(cy + Math.sin(ang) * (r * 0.96)), 0, h - 1);
          const ox = clamp(Math.round(cx + Math.cos(ang) * (r * 1.25)), 0, w - 1);
          const oy = clamp(Math.round(cy + Math.sin(ang) * (r * 1.25)), 0, h - 1);
          // Positive if circle border pixel is darker than outer margin
          score += gray[oy * w + ox] - gray[ry * w + rx];
        }
      }

      if (score > bestRingScore) {
        bestRingScore = score;
        bestRingDx = testDx;
        bestRingDy = testDy;
      }
    }
  }

  return {
    dx: clamp(bestRingDx, -14, 14),
    dy: clamp(bestRingDy, -24, 24)
  };
}

/**
 * Compute per-question & aggregate OMR evaluation using exact template + CV pipeline
 */
export async function processOfflineOMRSheet(
  imageSource: string | HTMLCanvasElement | HTMLImageElement,
  totalQuestions: number,
  subjectSections: OMRSubjectSection[],
  answerKey: Record<number, string>,
  registeredStudents: Student[],
  options: OfflineOMRScanOptions = {}
): Promise<OfflineOMREvaluationResult> {
  const {
    sensitivity = 'normal',
    optionsCount = 4,
    negativeMarks = 0,
    templateGeometry,
    bubbleSizePx = 19,
    fontSizePt = 9.5,
    showInstructions = true,
    examId
  } = options;

  // Thresholds calibrated against local per-row empty-bubble baseline
  const CONFIRM_NET = sensitivity === 'high' ? 0.135 : sensitivity === 'low' ? 0.23 : 0.175;
  const UNCERTAIN_NET = sensitivity === 'high' ? 0.075 : sensitivity === 'low' ? 0.125 : 0.095;
  const MULTI_NET = sensitivity === 'high' ? 0.115 : sensitivity === 'low' ? 0.165 : 0.135;

  const activeTemplate: OMRTemplateGeometry =
    templateGeometry &&
    templateGeometry.totalQuestions === totalQuestions &&
    templateGeometry.optionsCount === optionsCount &&
    Array.isArray(templateGeometry.bubbles) &&
    templateGeometry.bubbles.length > 0
      ? templateGeometry
      : buildAnalyticalTemplateGeometry(
          totalQuestions,
          subjectSections,
          optionsCount,
          bubbleSizePx,
          fontSizePt,
          showInstructions,
          examId
        );

  return new Promise(resolve => {
    const loadImage = (srcCanvasOrImg: HTMLCanvasElement | HTMLImageElement) => {
      try {
        const rawW =
          srcCanvasOrImg instanceof HTMLCanvasElement
            ? srcCanvasOrImg.width
            : srcCanvasOrImg.naturalWidth || srcCanvasOrImg.width;
        const rawH =
          srcCanvasOrImg instanceof HTMLCanvasElement
            ? srcCanvasOrImg.height
            : srcCanvasOrImg.naturalHeight || srcCanvasOrImg.height;

        if (!rawW || !rawH) {
          resolve(
            createFallbackResult(
              totalQuestions,
              subjectSections,
              answerKey,
              false,
              'Captured image has empty dimensions. Please retake photo.'
            )
          );
          return;
        }

        // Normalize max input size to 1650px for crisp detail and fast processing
        const scale = Math.min(1, 1650 / Math.max(rawW, rawH));
        const srcW = Math.max(100, Math.round(rawW * scale));
        const srcH = Math.max(100, Math.round(rawH * scale));

        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = srcW;
        srcCanvas.height = srcH;
        const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
        if (!srcCtx) {
          resolve(createFallbackResult(totalQuestions, subjectSections, answerKey, false, 'Canvas 2D context unavailable.'));
          return;
        }

        srcCtx.drawImage(srcCanvasOrImg, 0, 0, srcW, srcH);
        const srcImgData = srcCtx.getImageData(0, 0, srcW, srcH);
        const srcRgba = srcImgData.data;
        const srcGray = new Uint8Array(srcW * srcH);

        for (let i = 0; i < srcW * srcH; i++) {
          const p = i * 4;
          srcGray[i] = Math.round(getLuminance(srcRgba[p], srcRgba[p + 1], srcRgba[p + 2]));
        }

        // STAGE 1: Sheet Paper & Corner Fiducial Detection
        const fidResult = detectSheetFiducials(srcCanvas, srcGray, srcRgba, activeTemplate);
        const warnings: string[] = [];

        if (!fidResult.fiducials || fidResult.paperCoverage < 0.20) {
          resolve(
            createFallbackResult(
              totalQuestions,
              subjectSections,
              answerKey,
              false,
              'No valid printed OMR bubble sheet detected or sheet alignment could not be verified. Keep all 4 black corner marks inside the frame on a well-lit surface.'
            )
          );
          return;
        }

        if (fidResult.alignmentMethod === 'border-quad') {
          warnings.push('Corner fiducial markers were partially obscured; aligned using outer paper border.');
        } else if (fidResult.alignmentMethod === 'direct-aspect-fit') {
          warnings.push('Corner markers not clearly visible; aligned using full frame bounds. Verify overlay circles.');
        }

        // STAGE 2: Perspective Homography Rectification -> Canonical 1400 x 1920 Sheet
        const fidOriginX = activeTemplate.fiducialNorm.tl.x * WARP_W;
        const fidOriginY = activeTemplate.fiducialNorm.tl.y * WARP_H;
        const fidEndX = activeTemplate.fiducialNorm.tr.x * WARP_W;
        const fidEndY = activeTemplate.fiducialNorm.bl.y * WARP_H;
        const fidSpanX = Math.max(100, fidEndX - fidOriginX);
        const fidSpanY = Math.max(100, fidEndY - fidOriginY);

        const dstFidQuad: [Pt, Pt, Pt, Pt] = [
          { x: fidOriginX, y: fidOriginY },
          { x: activeTemplate.fiducialNorm.tr.x * WARP_W, y: activeTemplate.fiducialNorm.tr.y * WARP_H },
          { x: activeTemplate.fiducialNorm.bl.x * WARP_W, y: activeTemplate.fiducialNorm.bl.y * WARP_H },
          { x: activeTemplate.fiducialNorm.br.x * WARP_W, y: activeTemplate.fiducialNorm.br.y * WARP_H }
        ];

        const H = solveHomography(dstFidQuad, fidResult.fiducials);
        if (!H) {
          resolve(
            createFallbackResult(
              totalQuestions,
              subjectSections,
              answerKey,
              false,
              'Perspective transformation failed due to extreme tilt/skew. Please hold the camera flatter above the sheet.'
            )
          );
          return;
        }

        const warpedImgData = warpImageHomography(srcRgba, srcW, srcH, H, WARP_W, WARP_H);
        const warpRgba = warpedImgData.data;
        const warpGray = new Uint8Array(WARP_W * WARP_H);
        let darkBodyInk = 0;
        let brightBodyPaper = 0;

        for (let i = 0; i < WARP_W * WARP_H; i++) {
          const p = i * 4;
          const g = Math.round(getLuminance(warpRgba[p], warpRgba[p + 1], warpRgba[p + 2]));
          warpGray[i] = g;
          if (g > 145) brightBodyPaper++;
          if (g < 85) darkBodyInk++;
        }

        // Verify structural validity on the warped sheet itself
        const brightRatio = brightBodyPaper / (WARP_W * WARP_H);
        const inkRatio = darkBodyInk / (WARP_W * WARP_H);
        if (brightRatio < 0.35 || inkRatio < 0.008) {
          resolve(
            createFallbackResult(
              totalQuestions,
              subjectSections,
              answerKey,
              false,
              'Captured area does not appear to contain a clear printed OMR sheet grid. Ensure the entire sheet is visible and evenly lit.'
            )
          );
          return;
        }

        const warpCanvas = document.createElement('canvas');
        warpCanvas.width = WARP_W;
        warpCanvas.height = WARP_H;
        const warpCtx = warpCanvas.getContext('2d');
        if (warpCtx) {
          warpCtx.putImageData(warpedImgData, 0, 0);
        }

        // STAGE 3: Per-Column Grid Registration Snap (handles printer margin variations)
        const colOffsets = new Map<number, { dx: number; dy: number }>();
        const questionToCol = new Map<number, number>();

        activeTemplate.columnBoxes.forEach(cBox => {
          for (let q = cBox.startQ; q <= cBox.endQ; q++) {
            questionToCol.set(q, cBox.colIdx);
          }
          const colBubbles = activeTemplate.bubbles.filter(
            b => b.questionNumber >= cBox.startQ && b.questionNumber <= cBox.endQ
          );
          const off = estimateColumnOffset(
            warpGray,
            WARP_W,
            WARP_H,
            cBox,
            colBubbles,
            fidOriginX,
            fidOriginY,
            fidSpanX,
            fidSpanY
          );
          colOffsets.set(cBox.colIdx, off);
        });

        // STAGE 4: 5-Digit Roll Number Bubble Recognition
        const overlayRollBubbles: OMROverlayRollPoint[] = [];
        let detectedRollNo = '';
        let shadedRollCols = 0;

        for (let col = 0; col < 5; col++) {
          const colCoords = activeTemplate.rollBubbles
            .filter(rb => rb.col === col)
            .sort((a, b) => a.digit - b.digit);
          if (colCoords.length === 0) continue;

          const firstRb = colCoords[0];
          const colX = fidOriginX + firstRb.u * fidSpanX;
          const colYMid = fidOriginY + (colCoords[Math.floor(colCoords.length / 2)].v) * fidSpanY;
          const colPaper = sampleLocalPaperBaseline(warpRgba, warpGray, WARP_W, WARP_H, colX - 24, colX + 24, colYMid, 70);

          const scores: Array<{ digit: number; score: number; coord: OMRRollBubbleCoord }> = [];
          for (const rb of colCoords) {
            const cx = fidOriginX + rb.u * fidSpanX;
            const cy = fidOriginY + rb.v * fidSpanY;
            const r = clamp(((rb.ru * fidSpanX) + (rb.rv * fidSpanY)) / 2, 4, 18);
            const metrics = analyzeBubbleInterior(warpRgba, warpGray, WARP_W, WARP_H, cx, cy, r, colPaper);
            scores.push({ digit: rb.digit, score: metrics.fillScore, coord: rb });
          }

          scores.sort((a, b) => b.score - a.score);
          const emptyFloor =
            scores.length >= 4
              ? (scores[scores.length - 1].score + scores[scores.length - 2].score + scores[scores.length - 3].score) / 3
              : scores[scores.length - 1]?.score || 0;

          const best = scores[0];
          const second = scores[1];
          const netBest = best ? best.score - emptyFloor : 0;
          const netSecond = second ? second.score - emptyFloor : 0;

          if (best && netBest >= CONFIRM_NET * 0.85 && netBest - netSecond >= 0.05) {
            detectedRollNo += String(best.digit);
            shadedRollCols++;
            overlayRollBubbles.push({
              col,
              digit: best.digit,
              nx: (fidOriginX + best.coord.u * fidSpanX) / WARP_W,
              ny: (fidOriginY + best.coord.v * fidSpanY) / WARP_H,
              nr: clamp(((best.coord.ru * fidSpanX) + (best.coord.rv * fidSpanY)) / 2, 4, 18) / WARP_W
            });
          }
        }

        const rollConfidence: 'High' | 'Partial' | 'None' =
          shadedRollCols === 5 ? 'High' : shadedRollCols >= 2 ? 'Partial' : 'None';

        if (rollConfidence === 'None') {
          detectedRollNo = '';
        }

        // Match student strictly against registeredStudents
        const cleanRoll = detectedRollNo.replace(/\D/g, '').trim();
        const cleanRollInt = parseInt(cleanRoll, 10);
        let matchedStudent: Student | null = null;
        if (cleanRoll.length >= 2) {
          matchedStudent =
            registeredStudents.find(s => {
              const sRollStr = String(s.rollNo ?? '').replace(/\D/g, '').trim();
              const sGrStr = String(s.grNo ?? '').replace(/\D/g, '').trim();
              const sRollInt = parseInt(sRollStr, 10);
              if (sRollStr && sRollStr === cleanRoll) return true;
              if (sGrStr && sGrStr === cleanRoll) return true;
              if (sRollStr && sRollStr.padStart(5, '0') === cleanRoll.padStart(5, '0')) return true;
              if (!isNaN(cleanRollInt) && !isNaN(sRollInt) && cleanRollInt === sRollInt) return true;
              return false;
            }) || null;
        }

        // STAGE 5: Question Bubble Fill Detection Using Exact Template Coordinates
        const optsList = VALID_OPTIONS.slice(0, clamp(optionsCount, 2, 5));
        const detectedAnswersMap: Record<number, string> = {};
        const preEvalResults: Record<number, OMRQuestionResult> = {};
        const overlayBubbles: OMROverlayBubblePoint[] = [];
        const unreadableQuestions: number[] = [];

        // Group bubbles by questionNumber
        const bubblesByQ = new Map<number, OMRBubbleCoord[]>();
        activeTemplate.bubbles.forEach(b => {
          const arr = bubblesByQ.get(b.questionNumber) || [];
          arr.push(b);
          bubblesByQ.set(b.questionNumber, arr);
        });

        for (let qNum = 1; qNum <= totalQuestions; qNum++) {
          const qBubbles = bubblesByQ.get(qNum) || [];
          const colIdx = questionToCol.get(qNum) ?? 0;
          const colOff = colOffsets.get(colIdx) || { dx: 0, dy: 0 };

          if (qBubbles.length < optsList.length) {
            unreadableQuestions.push(qNum);
            detectedAnswersMap[qNum] = 'UNCERTAIN';
            preEvalResults[qNum] = {
              questionNumber: qNum,
              detectedChoice: 'UNCERTAIN',
              uncertainReason: `Question ${qNum} template bubbles missing`
            };
            continue;
          }

          // Compute refined pixel positions in rectified canvas
          const optPixels = optsList
            .map(opt => {
              const coord = qBubbles.find(b => b.option === opt);
              if (!coord) return null;
              const cx = fidOriginX + coord.u * fidSpanX + colOff.dx;
              const cy = fidOriginY + coord.v * fidSpanY + colOff.dy;
              const r = clamp(((coord.ru * fidSpanX) + (coord.rv * fidSpanY)) / 2, 6, 32);
              return { opt, cx, cy, r };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x));

          const minCx = Math.min(...optPixels.map(p => p.cx - p.r * 1.6));
          const maxCx = Math.max(...optPixels.map(p => p.cx + p.r * 1.6));
          const avgCy = optPixels.reduce((s, p) => s + p.cy, 0) / Math.max(1, optPixels.length);
          const avgR = optPixels.reduce((s, p) => s + p.r, 0) / Math.max(1, optPixels.length);

          // Check out-of-bounds or occluded/torn row
          if (minCx < 0 || maxCx >= WARP_W || avgCy - avgR < 0 || avgCy + avgR >= WARP_H) {
            unreadableQuestions.push(qNum);
            detectedAnswersMap[qNum] = 'UNCERTAIN';
            preEvalResults[qNum] = {
              questionNumber: qNum,
              detectedChoice: 'UNCERTAIN',
              uncertainReason: `Question ${qNum} falls outside captured sheet area`
            };
            continue;
          }

          const localPaper = sampleLocalPaperBaseline(
            warpRgba,
            warpGray,
            WARP_W,
            WARP_H,
            minCx,
            maxCx,
            avgCy,
            avgR * 1.4
          );

          if (localPaper.paperLum < 55) {
            unreadableQuestions.push(qNum);
            detectedAnswersMap[qNum] = 'UNCERTAIN';
            preEvalResults[qNum] = {
              questionNumber: qNum,
              detectedChoice: 'UNCERTAIN',
              uncertainReason: `Question ${qNum} is obscured by heavy shadow or dark object`
            };
            continue;
          }

          const bubbleMetrics: Array<{ opt: string; m: BubbleAnalysisMetrics }> = [];
          const bubbleScores: Record<string, number> = {};

          for (const op of optPixels) {
            overlayBubbles.push({
              questionNumber: qNum,
              option: op.opt,
              nx: op.cx / WARP_W,
              ny: op.cy / WARP_H,
              nr: op.r / WARP_W
            });

            const m = analyzeBubbleInterior(warpRgba, warpGray, WARP_W, WARP_H, op.cx, op.cy, op.r, localPaper);
            bubbleMetrics.push({ opt: op.opt, m });
            bubbleScores[op.opt] = m.fillScore;
          }

          bubbleMetrics.sort((a, b) => b.m.fillScore - a.m.fillScore);
          const nOpts = bubbleMetrics.length;

          // Row empty-bubble baseline = mean of lowest 2 empty options in THIS exact row
          const emptyBaseline =
            nOpts >= 3
              ? (bubbleMetrics[nOpts - 1].m.fillScore + bubbleMetrics[nOpts - 2].m.fillScore) / 2
              : bubbleMetrics[nOpts - 1]?.m.fillScore || 0;

          const netScores: Record<string, number> = {};
          bubbleMetrics.forEach(item => {
            netScores[item.opt] = Math.max(0, item.m.fillScore - emptyBaseline);
          });

          const best = bubbleMetrics[0];
          const second = bubbleMetrics[1];
          const bestNet = best ? netScores[best.opt] : 0;
          const secondNet = second ? netScores[second.opt] : 0;

          // Count clearly shaded options
          const stronglyShaded = bubbleMetrics.filter(
            item =>
              netScores[item.opt] >= MULTI_NET &&
              (item.m.quadrantCoverage >= 2 || item.m.fillRatioStrong >= 0.22)
          );

          let detectedChoice = 'SKIPPED';
          let confidence = 0.9;
          let suggestedChoice: string | undefined;
          let uncertainReason: string | undefined;

          const hasAmbiguousSecondMark =
            secondNet >= UNCERTAIN_NET &&
            (bestNet - secondNet < 0.22 || secondNet >= bestNet * 0.34);

          const isPartialOrStrokeMark =
            (best?.m.quadrantCoverage || 0) < 3 ||
            (best?.m.fillRatioLight || 0) < 0.52 ||
            (best?.m.midRingRatio || 0) < 0.46;

          // 1. BLANK / UNANSWERED
          if (bestNet < UNCERTAIN_NET && (best?.m.fillRatioStrong || 0) < 0.24) {
            detectedChoice = 'SKIPPED';
            confidence = clamp(1 - bestNet / Math.max(0.01, UNCERTAIN_NET), 0.72, 1.0);
          }
          // 2. MULTIPLE FILLED BUBBLES
          else if (stronglyShaded.length >= 2) {
            detectedChoice = 'DOUBLE';
            confidence = clamp(0.75 + secondNet, 0.75, 0.99);
          }
          // 3. PARTIAL / UNCLEAR / TICK / ERASURE -> UNCERTAIN (requires teacher review)
          else if (
            bestNet < CONFIRM_NET ||
            hasAmbiguousSecondMark ||
            bestNet - secondNet < 0.06 ||
            isPartialOrStrokeMark
          ) {
            detectedChoice = 'UNCERTAIN';
            suggestedChoice = best?.opt;
            confidence = clamp(0.45 + bestNet, 0.35, 0.74);

            if (hasAmbiguousSecondMark) {
              uncertainReason = `Close fill scores between ${best?.opt} and ${second?.opt} (possible erasure/smudge)`;
            } else if (isPartialOrStrokeMark) {
              uncertainReason = `Partial fill, tick, or cross mark near option ${best?.opt} (coverage ${Math.round((best?.m.fillRatioLight || 0) * 100)}%)`;
            } else {
              uncertainReason = `Light or incomplete mark on option ${best?.opt} (fill ${Math.round(bestNet * 100)}%)`;
            }
          }
          // 4. SINGLE CONFIRMED ANSWER
          else {
            detectedChoice = best.opt;
            confidence = clamp(0.70 + bestNet * 0.65, 0.72, 1.0);
          }

          detectedAnswersMap[qNum] = detectedChoice;
          preEvalResults[qNum] = {
            questionNumber: qNum,
            detectedChoice,
            confidence,
            bubbleScores,
            netScores,
            suggestedChoice,
            uncertainReason
          };
        }

        // STAGE 6: Evaluate Strictly Against Saved Answer Key
        const evaluated = evaluateAnswersAgainstKey(
          detectedAnswersMap,
          totalQuestions,
          subjectSections,
          answerKey,
          optionsCount,
          negativeMarks,
          preEvalResults
        );

        // Compile quality warnings
        if (unreadableQuestions.length > 0) {
          warnings.push(
            `${unreadableQuestions.length} question row(s) (${unreadableQuestions.slice(0, 6).join(', ')}${
              unreadableQuestions.length > 6 ? '...' : ''
            }) had missing/obscured regions.`
          );
        }
        if (evaluated.uncertain > 0) {
          warnings.push(
            `${evaluated.uncertain} question(s) have uncertain/partial marks and were NOT counted as right or wrong. Review below before saving.`
          );
        }
        if (evaluated.missingKeyQuestions.length > 0) {
          warnings.push(
            `Saved Answer Key is missing for ${evaluated.missingKeyQuestions.length} question(s) (Q${evaluated.missingKeyQuestions
              .slice(0, 5)
              .join(', Q')}). Save complete key for the active exam.`
          );
        }
        if (rollConfidence === 'None') {
          warnings.push('Roll number bubbles were not shaded/detected. Select or confirm candidate roll number.');
        }

        const unreadableRatio = unreadableQuestions.length / Math.max(1, totalQuestions);
        const scanQuality: 'High' | 'Medium' | 'Low' =
          fidResult.alignmentScore >= 0.85 && unreadableRatio <= 0.03 && evaluated.uncertain <= 3
            ? 'High'
            : fidResult.alignmentScore >= 0.65 && unreadableRatio <= 0.15
            ? 'Medium'
            : 'Low';

        resolve({
          isValidSheet: true,
          scanQuality,
          alignmentMethod: fidResult.alignmentMethod,
          alignmentScore: fidResult.alignmentScore,
          fiducialsFound: fidResult.fiducialsFound,
          scanWarnings: warnings,
          uncertainQuestions: evaluated.uncertainQuestions,
          missingKeyQuestions: evaluated.missingKeyQuestions,
          unreadableQuestions,
          rollNo: detectedRollNo,
          rollConfidence,
          matchedStudent,
          answers: detectedAnswersMap,
          questionResults: evaluated.questionResults,
          totalQuestions,
          attempted: evaluated.attempted,
          correct: evaluated.correct,
          wrong: evaluated.wrong,
          skipped: evaluated.skipped,
          doubleMarked: evaluated.doubleMarked,
          uncertain: evaluated.uncertain,
          totalMarks: evaluated.totalMarks,
          obtainedMarks: evaluated.obtainedMarks,
          percentage: evaluated.percentage,
          grade: evaluated.grade,
          subjectScores: evaluated.subjectScores,
          rectifiedImageSrc: warpCanvas.toDataURL('image/jpeg', 0.92),
          overlayBubbles,
          overlayRollBubbles
        });
      } catch (err: any) {
        resolve(
          createFallbackResult(
            totalQuestions,
            subjectSections,
            answerKey,
            false,
            `CV scanning failure: ${err?.message || 'Unable to process image'}`
          )
        );
      }
    };

    if (imageSource instanceof HTMLCanvasElement) {
      loadImage(imageSource);
      return;
    }

    if (imageSource instanceof HTMLImageElement && imageSource.complete && imageSource.naturalWidth > 0) {
      loadImage(imageSource);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => loadImage(img);
    img.onerror = () => {
      resolve(
        createFallbackResult(
          totalQuestions,
          subjectSections,
          answerKey,
          false,
          'Failed to decode image data for OMR scanning.'
        )
      );
    };
    img.src = typeof imageSource === 'string' ? imageSource : imageSource.src;
  });
}

function createFallbackResult(
  totalQuestions: number,
  subjectSections: OMRSubjectSection[],
  answerKey: Record<number, string>,
  isValidSheet: boolean,
  errorReason?: string
): OfflineOMREvaluationResult {
  const evaluated = evaluateAnswersAgainstKey({}, totalQuestions, subjectSections, answerKey);
  return {
    isValidSheet,
    errorReason,
    scanQuality: 'Low',
    alignmentMethod: 'failed',
    alignmentScore: 0,
    fiducialsFound: 0,
    scanWarnings: errorReason ? [errorReason] : [],
    uncertainQuestions: [],
    missingKeyQuestions: evaluated.missingKeyQuestions,
    unreadableQuestions: [],
    rollNo: '',
    rollConfidence: 'None',
    matchedStudent: null,
    answers: {},
    questionResults: evaluated.questionResults,
    totalQuestions,
    attempted: 0,
    correct: 0,
    wrong: 0,
    skipped: totalQuestions,
    doubleMarked: 0,
    uncertain: 0,
    totalMarks: evaluated.totalMarks,
    obtainedMarks: 0,
    percentage: 0,
    grade: 'F',
    subjectScores: evaluated.subjectScores
  };
}
