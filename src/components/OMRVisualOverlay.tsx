import React, { useRef, useEffect } from 'react';
import { OMRQuestionResult } from '../types';
import {
  OMROverlayBubblePoint,
  OMROverlayRollPoint,
  normalizeOptionLabel
} from '../lib/offlineOMRScanner';

interface OMRVisualOverlayProps {
  imageSrc: string;
  rectifiedImageSrc?: string;
  totalQuestions: number;
  detectedRollNo?: string | number;
  answers?: Record<number, string>;
  answerKey?: Record<number, string>;
  questionResults?: Record<number, OMRQuestionResult>;
  overlayBubbles?: OMROverlayBubblePoint[];
  overlayRollBubbles?: OMROverlayRollPoint[];
  optionsCount?: number;
  columnsCount?: number;
  className?: string;
}

export const OMRVisualOverlay: React.FC<OMRVisualOverlayProps> = ({
  imageSrc,
  rectifiedImageSrc,
  totalQuestions,
  detectedRollNo = '',
  answers = {},
  answerKey = {},
  questionResults,
  overlayBubbles,
  overlayRollBubbles,
  optionsCount = 4,
  columnsCount,
  className = ''
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const targetSrc = rectifiedImageSrc || imageSrc;
    if (!targetSrc) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = targetSrc;

    img.onload = () => {
      const width = img.naturalWidth || 1400;
      const height = img.naturalHeight || 1920;
      canvas.width = width;
      canvas.height = height;

      // 1. Draw rectified (or base) scanned sheet image
      ctx.drawImage(img, 0, 0, width, height);

      // 2. Draw 4 Corner Alignment Markers
      const fiducialSize = Math.max(18, width * 0.032);
      const cornerMarginX = width * 0.015;
      const cornerMarginY = height * 0.012;

      ctx.lineWidth = Math.max(2, width * 0.0028);
      ctx.strokeStyle = '#2563eb';
      ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';

      const corners = [
        { x: cornerMarginX, y: cornerMarginY },
        { x: width - cornerMarginX - fiducialSize, y: cornerMarginY },
        { x: cornerMarginX, y: height - cornerMarginY - fiducialSize },
        { x: width - cornerMarginX - fiducialSize, y: height - cornerMarginY - fiducialSize }
      ];

      corners.forEach(c => {
        ctx.strokeRect(c.x, c.y, fiducialSize, fiducialSize);
        ctx.fillRect(c.x, c.y, fiducialSize, fiducialSize);
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(c.x + fiducialSize / 2, c.y + fiducialSize / 2, fiducialSize * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
      });

      // 3. Roll Number Bubble Highlights
      if (overlayRollBubbles && overlayRollBubbles.length > 0) {
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = Math.max(2, width * 0.0025);
        overlayRollBubbles.forEach(rb => {
          const cx = rb.nx * width;
          const cy = rb.ny * height;
          const radius = Math.max(5, rb.nr * width);
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 1.15, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(37, 99, 235, 0.28)';
          ctx.fill();
          ctx.stroke();
        });
      } else if (detectedRollNo) {
        const rollDigits = String(detectedRollNo).padStart(5, '0').split('');
        const numCols = columnsCount || (totalQuestions <= 25 ? 1 : totalQuestions <= 50 ? 2 : 4);
        const rollGridLeft = numCols >= 3 ? width * 0.69 : width * 0.12;
        const rollGridTop = numCols >= 3 ? height * 0.095 : height * 0.14;
        const rollColWidth = width * 0.024;
        const rollRowHeight = height * 0.013;

        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = Math.max(2, width * 0.0025);
        rollDigits.forEach((digitStr, colIdx) => {
          const digit = parseInt(digitStr, 10);
          if (!isNaN(digit)) {
            const cx = rollGridLeft + colIdx * (rollColWidth * 1.08) + rollColWidth / 2;
            const cy = rollGridTop + digit * (rollRowHeight * 0.95) + rollRowHeight / 2;
            const radius = rollColWidth * 0.42;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
            ctx.fill();
            ctx.stroke();
          }
        });
      }

      // 4. Question Bubble Highlights using Exact Template Coordinates when available
      if (overlayBubbles && overlayBubbles.length > 0) {
        const byQ = new Map<number, OMROverlayBubblePoint[]>();
        overlayBubbles.forEach(pt => {
          const arr = byQ.get(pt.questionNumber) || [];
          arr.push(pt);
          byQ.set(pt.questionNumber, arr);
        });

        for (let q = 1; q <= totalQuestions; q++) {
          const pts = byQ.get(q);
          if (!pts || pts.length === 0) continue;

          const qRes = questionResults ? questionResults[q] : undefined;
          const rawChoice = qRes?.detectedChoice ?? answers[q] ?? '';
          const studentAns = normalizeOptionLabel(rawChoice, optionsCount) || 'SKIPPED';
          const rawKey = qRes?.correctAnswer ?? qRes?.correctChoice ?? answerKey[q] ?? '';
          const correctAns = normalizeOptionLabel(rawKey, optionsCount);

          const isDouble = Boolean(qRes?.isDoubleMarked || studentAns === 'DOUBLE');
          const isUncertain = Boolean(qRes?.isUncertain || studentAns === 'UNCERTAIN');
          const isSkipped = !studentAns || studentAns === 'SKIPPED';
          const isCorrect = Boolean(
            !isDouble && !isUncertain && !isSkipped && (qRes?.isCorrect ?? (correctAns && studentAns === correctAns))
          );

          pts.forEach(pt => {
            const optX = pt.nx * width;
            const optY = pt.ny * height;
            const bubbleRadius = Math.max(6, pt.nr * width);
            const opt = pt.option.toUpperCase();

            if (isCorrect && studentAns === opt) {
              // Green ring for confirmed correct bubble
              ctx.strokeStyle = '#16a34a';
              ctx.fillStyle = 'rgba(34, 197, 94, 0.38)';
              ctx.lineWidth = Math.max(2.5, width * 0.0028);
              ctx.beginPath();
              ctx.arc(optX, optY, bubbleRadius * 1.08, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            } else if (isDouble && ((qRes?.netScores?.[opt] ?? 0) >= 0.11 || (qRes?.bubbleScores?.[opt] ?? 0) >= 0.38)) {
              // Purple ring on double-marked bubbles
              ctx.strokeStyle = '#9333ea';
              ctx.fillStyle = 'rgba(168, 85, 247, 0.38)';
              ctx.lineWidth = Math.max(2.5, width * 0.0028);
              ctx.beginPath();
              ctx.arc(optX, optY, bubbleRadius * 1.08, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            } else if (isUncertain && (qRes?.suggestedChoice === opt || (!qRes?.suggestedChoice && opt === correctAns))) {
              // Amber ring on uncertain/partial bubble needing review
              ctx.strokeStyle = '#d97706';
              ctx.fillStyle = 'rgba(245, 158, 11, 0.38)';
              ctx.lineWidth = Math.max(2.5, width * 0.003);
              ctx.beginPath();
              ctx.arc(optX, optY, bubbleRadius * 1.15, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            } else if (!isCorrect && !isSkipped && !isUncertain && !isDouble && studentAns === opt) {
              // Red ring on wrong bubble
              ctx.strokeStyle = '#dc2626';
              ctx.fillStyle = 'rgba(239, 68, 68, 0.40)';
              ctx.lineWidth = Math.max(2.5, width * 0.0028);
              ctx.beginPath();
              ctx.arc(optX, optY, bubbleRadius * 1.08, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            } else if (!isCorrect && correctAns && opt === correctAns) {
              // Dashed green outline indicating saved Answer Key choice
              ctx.strokeStyle = '#16a34a';
              ctx.lineWidth = Math.max(1.8, width * 0.002);
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.arc(optX, optY, bubbleRadius * 1.18, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          });
        }
        return;
      }

      // Legacy fallback grid overlay (for previously archived images without overlayBubbles)
      const numCols = columnsCount || (totalQuestions <= 25 ? 1 : totalQuestions <= 50 ? 2 : 4);
      const questionsPerCol = Math.ceil(totalQuestions / numCols);
      const colStartLeft = width * (numCols === 1 ? 0.35 : numCols === 2 ? 0.12 : 0.045);
      const colWidth = (width * (numCols === 1 ? 0.55 : numCols === 2 ? 0.78 : 0.91)) / numCols;
      const qStartTop = height * (numCols === 1 ? 0.18 : numCols === 2 ? 0.22 : 0.26);
      const qRowSpacing = (height * (numCols === 1 ? 0.72 : 0.66)) / questionsPerCol;
      const optSpacing = colWidth * 0.15;
      const opts = ['A', 'B', 'C', 'D', 'E'].slice(0, optionsCount);

      for (let q = 1; q <= totalQuestions; q++) {
        const colIdx = Math.floor((q - 1) / questionsPerCol);
        const rowIdx = (q - 1) % questionsPerCol;
        const qLeft = colStartLeft + colIdx * colWidth;
        const qTop = qStartTop + rowIdx * qRowSpacing;

        const qRes = questionResults ? questionResults[q] : null;
        const studentAns = normalizeOptionLabel(qRes?.detectedChoice || answers[q] || '', optionsCount) || 'SKIPPED';
        const correctAns = normalizeOptionLabel(qRes?.correctAnswer || answerKey[q] || '', optionsCount);
        const isDouble = studentAns === 'DOUBLE';
        const isUncertain = studentAns === 'UNCERTAIN';
        const isSkipped = studentAns === 'SKIPPED';
        const isCorrect = !isDouble && !isUncertain && !isSkipped && (qRes ? qRes.isCorrect : studentAns === correctAns);

        opts.forEach((opt, optIdx) => {
          const optX = qLeft + colWidth * 0.36 + optIdx * optSpacing;
          const optY = qTop + qRowSpacing * 0.35;
          const bubbleRadius = Math.max(6, width * 0.011);

          if (isCorrect && studentAns === opt) {
            ctx.strokeStyle = '#22c55e';
            ctx.fillStyle = 'rgba(34, 197, 94, 0.45)';
            ctx.lineWidth = Math.max(2.5, width * 0.003);
            ctx.beginPath();
            ctx.arc(optX, optY, bubbleRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (isDouble) {
            ctx.strokeStyle = '#a855f7';
            ctx.lineWidth = Math.max(2, width * 0.0025);
            ctx.beginPath();
            ctx.arc(optX, optY, bubbleRadius, 0, Math.PI * 2);
            ctx.stroke();
          } else if (!isCorrect && !isSkipped && !isUncertain && studentAns === opt) {
            ctx.strokeStyle = '#ef4444';
            ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
            ctx.lineWidth = Math.max(2.5, width * 0.003);
            ctx.beginPath();
            ctx.arc(optX, optY, bubbleRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (!isCorrect && correctAns && opt === correctAns) {
            ctx.strokeStyle = '#16a34a';
            ctx.lineWidth = Math.max(1.8, width * 0.002);
            ctx.setLineDash([3, 2]);
            ctx.beginPath();
            ctx.arc(optX, optY, bubbleRadius * 1.1, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        });
      }
    };
  }, [
    imageSrc,
    rectifiedImageSrc,
    totalQuestions,
    detectedRollNo,
    answers,
    answerKey,
    questionResults,
    overlayBubbles,
    overlayRollBubbles,
    optionsCount,
    columnsCount
  ]);

  return (
    <div className={`relative overflow-hidden rounded-xl bg-slate-900 border border-slate-700 shadow-md ${className}`}>
      <canvas
        ref={canvasRef}
        className="w-full h-auto max-h-[680px] object-contain mx-auto block"
      />
    </div>
  );
};
