import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload,
  Download,
  FileText,
  CheckCircle2,
  AlertCircle,
  X,
  Plus,
  Trash2,
  BookOpen,
  ArrowRight,
  Layers,
  ScanLine,
  Camera,
  RotateCw,
  Loader2,
  Sparkles,
  Image as ImageIcon,
  StopCircle
} from 'lucide-react';
import { QuestionItem, StudentClass, SubjectItem, QuestionType } from '../types';
import { ALL_CLASSES } from '../lib/utils';
import {
  SubjectiveImportTypeMode,
  parseSubjectiveQuestionsFromCsv,
  parseSubjectiveQuestionsFromText,
  generateSubjectiveCsvTemplate
} from '../lib/subjectiveQuestionParser';
import { QuestionTableEditor } from './QuestionTableComponents';
import { parseTableFromUnknown, normalizeTableData } from '../lib/questionTable';
import { QuestionDiagramEditor } from './QuestionDiagramComponents';
import { cropNormalizedDiagramBox, sanitizeDiagramSvg } from '../lib/questionDiagram';
import { runOfflineSubjectiveScan } from '../lib/offlineSubjectiveScanner';

interface SubjectiveQuestionImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjects: SubjectItem[];
  defaultClass?: StudentClass;
  defaultSubject?: string;
  initialTab?: 'paste' | 'scanner' | 'upload' | 'template';
  onImportQuestions: (newQuestions: QuestionItem[]) => void;
  onNavigateToPaperGen?: () => void;
}

interface ScannedPageItem {
  id: string;
  name: string;
  rawDataUrl: string;
  processedDataUrl: string;
  isPdf: boolean;
  rotation: number;
}

/**
 * Optimizes image resolution & rotation for handwriting recognition,
 * and optionally applies adaptive contrast enhancement for faint or rough writing.
 */
function processHandwrittenImage(
  dataUrl: string,
  rotationDeg: number,
  enhanceContrast: boolean
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 2200;
      let targetW = img.width;
      let targetH = img.height;
      if (targetW > maxDim || targetH > maxDim) {
        if (targetW > targetH) {
          targetH = Math.round((targetH * maxDim) / targetW);
          targetW = maxDim;
        } else {
          targetW = Math.round((targetW * maxDim) / targetH);
          targetH = maxDim;
        }
      }

      const normRot = ((rotationDeg % 360) + 360) % 360;
      const swapDims = normRot === 90 || normRot === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swapDims ? targetH : targetW;
      canvas.height = swapDims ? targetW : targetH;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((normRot * Math.PI) / 180);
      ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
      ctx.restore();

      if (enhanceContrast) {
        try {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imgData.data;
          // Sample histogram for percentile contrast stretching
          const hist = new Uint32Array(256);
          const totalPixels = canvas.width * canvas.height;
          for (let i = 0; i < d.length; i += 16) {
            const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
            hist[lum]++;
          }
          const sampledTotal = Math.max(1, Math.floor(totalPixels / 4));
          let acc = 0;
          let lowP = 20;
          let highP = 235;
          for (let v = 0; v < 256; v++) {
            acc += hist[v];
            if (acc >= sampledTotal * 0.03) {
              lowP = v;
              break;
            }
          }
          acc = 0;
          for (let v = 255; v >= 0; v--) {
            acc += hist[v];
            if (acc >= sampledTotal * 0.05) {
              highP = v;
              break;
            }
          }
          const span = Math.max(40, highP - lowP);
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            let norm = (lum - lowP) / span;
            norm = Math.max(0, Math.min(1, norm));
            // Mild S-curve / darkening of midtones so ink stands out cleanly
            const boosted = norm < 0.65 ? Math.pow(norm / 0.65, 1.35) * 0.65 : norm;
            const val = Math.round(boosted * 255);
            d[i] = val;
            d[i + 1] = val;
            d[i + 2] = val;
          }
          ctx.putImageData(imgData, 0, 0);
        } catch {
          // Fallback silently to un-enhanced canvas output if imageData read fails
        }
      }

      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Creates a lightweight JPEG copy (~150-300KB) for rapid API upload while keeping
 * full-resolution `processedDataUrl` locally for sharp diagram cropping & offline OCR.
 */
function compressForFastApiUpload(
  dataUrl: string,
  maxDim = 1350,
  quality = 0.8
): Promise<string> {
  return new Promise((resolve) => {
    if (!dataUrl || dataUrl.startsWith('data:application/pdf')) {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const SubjectiveQuestionImportModal: React.FC<SubjectiveQuestionImportModalProps> = ({
  isOpen,
  onClose,
  subjects,
  defaultClass = 'Class 8',
  defaultSubject = 'General Science (سائنس)',
  initialTab = 'paste',
  onImportQuestions,
  onNavigateToPaperGen
}) => {
  const [activeTab, setActiveTab] = useState<'paste' | 'scanner' | 'upload' | 'template'>(initialTab);
  const [selectedSubject, setSelectedSubject] = useState<string>(defaultSubject);
  const [selectedClass, setSelectedClass] = useState<StudentClass>(defaultClass);
  const [chapter, setChapter] = useState<string>('Unit 1: Core Concepts');
  const [typeMode, setTypeMode] = useState<SubjectiveImportTypeMode>('short');
  const [defaultMarks, setDefaultMarks] = useState<number>(4);
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [overrideCsvScope, setOverrideCsvScope] = useState<boolean>(false);

  const [pastedText, setPastedText] = useState<string>('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedQuestions, setParsedQuestions] = useState<QuestionItem[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Handwritten Scanner State
  const [scannedPages, setScannedPages] = useState<ScannedPageItem[]>([]);
  const [boostContrast, setBoostContrast] = useState<boolean>(false);
  const [autoTranslateSindhiOnScan, setAutoTranslateSindhiOnScan] = useState<boolean>(false);
  const [scanEngine, setScanEngine] = useState<'auto' | 'offline'>('auto');
  const [scanProgress, setScanProgress] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanResultInfo, setScanResultInfo] = useState<{ confidence?: string; warning?: string; modeLabel?: string } | null>(null);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scanFileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setSelectedClass(defaultClass);
      setSelectedSubject(defaultSubject || subjects[0]?.name || 'General Science (سائنس)');
      setActiveTab(initialTab);
      setSavedNotice(null);
    } else {
      stopCamera();
    }
  }, [isOpen, defaultClass, defaultSubject, initialTab, subjects, stopCamera]);

  useEffect(() => {
    if (activeTab !== 'scanner') {
      stopCamera();
    }
  }, [activeTab, stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  if (!isOpen) return null;

  const handleTypeModeChange = (mode: SubjectiveImportTypeMode) => {
    setTypeMode(mode);
    if (mode === 'long') {
      setDefaultMarks(8);
    } else {
      setDefaultMarks(4);
    }
  };

  const buildOptions = () => ({
    subject: selectedSubject,
    targetClass: selectedClass,
    chapter: chapter.trim() || 'General',
    typeMode,
    defaultMarks: Math.max(1, Number(defaultMarks) || 4),
    difficulty,
    overrideSubjectAndClass: overrideCsvScope
  });

  const handleParsePasted = () => {
    const res = parseSubjectiveQuestionsFromText(pastedText, buildOptions());
    setParsedQuestions(res.questions);
    setParseErrors(res.errors);
    setScanResultInfo(null);
    setSavedNotice(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setScanResultInfo(null);
    setSavedNotice(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = (ev.target?.result as string) || '';
      if (!content.trim()) {
        setParsedQuestions([]);
        setParseErrors(['Selected file is empty.']);
        return;
      }

      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.json')) {
        try {
          const raw = JSON.parse(content);
          const list = Array.isArray(raw) ? raw : Array.isArray(raw?.questions) ? raw.questions : [];
          const today = new Date().toISOString().split('T')[0];
          const mapped: QuestionItem[] = list
            .filter((item: any) => item && (item.questionText || item.question || item.sindhiUrduText))
            .map((item: any, idx: number) => {
              const rawType = String(item.type || '').toLowerCase();
              const resolvedType: QuestionType =
                typeMode === 'auto'
                  ? rawType.includes('long') || rawType.includes('essay')
                    ? 'long'
                    : 'short'
                  : typeMode;
              return {
                id: `q-subj-json-${Date.now()}-${idx}`,
                subject: overrideCsvScope || !item.subject ? selectedSubject : String(item.subject),
                targetClass: overrideCsvScope || !item.targetClass ? selectedClass : (item.targetClass as StudentClass),
                chapter: item.chapter ? String(item.chapter) : chapter || 'General',
                type: resolvedType,
                difficulty: (item.difficulty === 'Easy' || item.difficulty === 'Hard' ? item.difficulty : difficulty) as 'Easy' | 'Medium' | 'Hard',
                marks: Number(item.marks) || (resolvedType === 'long' ? 8 : defaultMarks),
                questionText: String(item.questionText || item.question || item.sindhiUrduText || ''),
                sindhiUrduText: item.questionText || item.question ? String(item.sindhiUrduText || '') : '',
                tableData: parseTableFromUnknown(item.tableData || item.table),
                diagramUrl: typeof item.diagramUrl === 'string' && item.diagramUrl.trim() ? item.diagramUrl.trim() : undefined,
                diagramSvg: typeof item.diagramSvg === 'string' ? sanitizeDiagramSvg(item.diagramSvg) || undefined : undefined,
                diagramCaption: typeof item.diagramCaption === 'string' ? item.diagramCaption.trim() : undefined,
                diagramWidthPercent: Number(item.diagramWidthPercent) || undefined,
                correctAnswer: String(item.correctAnswer || item.answer || item.modelAnswer || ''),
                createdAt: today
              };
            });

          if (mapped.length > 0) {
            setParsedQuestions(mapped);
            setParseErrors([]);
          } else {
            setParsedQuestions([]);
            setParseErrors(['No valid subjective questions found in JSON file.']);
          }
        } catch {
          setParsedQuestions([]);
          setParseErrors(['Invalid JSON syntax in uploaded file.']);
        }
        return;
      }

      if (lowerName.endsWith('.csv')) {
        const res = parseSubjectiveQuestionsFromCsv(content, buildOptions());
        setParsedQuestions(res.questions);
        setParseErrors(res.errors);
        return;
      }

      // .txt or other text formats
      const res = parseSubjectiveQuestionsFromText(content, buildOptions());
      setParsedQuestions(res.questions);
      setParseErrors(res.errors);
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  // =============================================
  // HANDWRITTEN SCANNER HANDLERS
  // =============================================
  const addScannedFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setParseErrors([]);
    setScanResultInfo(null);
    setSavedNotice(null);

    const newPages: ScannedPageItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const rawDataUrl = await new Promise<string>((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve((r.result as string) || '');
        r.readAsDataURL(file);
      });
      if (!rawDataUrl) continue;

      const processedDataUrl = isPdf
        ? rawDataUrl
        : await processHandwrittenImage(rawDataUrl, 0, boostContrast);

      newPages.push({
        id: `scan-page-${Date.now()}-${i}`,
        name: file.name,
        rawDataUrl,
        processedDataUrl,
        isPdf,
        rotation: 0
      });
    }

    if (newPages.length > 0) {
      setScannedPages(prev => [...prev, ...newPages]);
    }
  };

  const handleToggleContrastBoost = async (enabled: boolean) => {
    setBoostContrast(enabled);
    if (scannedPages.length === 0) return;
    const updated = await Promise.all(
      scannedPages.map(async (p) =>
        p.isPdf
          ? p
          : {
              ...p,
              processedDataUrl: await processHandwrittenImage(p.rawDataUrl, p.rotation, enabled)
            }
      )
    );
    setScannedPages(updated);
  };

  const handleRotatePage = async (pageId: string) => {
    const updated = await Promise.all(
      scannedPages.map(async (p) => {
        if (p.id !== pageId || p.isPdf) return p;
        const nextRot = (p.rotation + 90) % 360;
        return {
          ...p,
          rotation: nextRot,
          processedDataUrl: await processHandwrittenImage(p.rawDataUrl, nextRot, boostContrast)
        };
      })
    );
    setScannedPages(updated);
  };

  const handleRemoveScannedPage = (pageId: string) => {
    setScannedPages(prev => prev.filter(p => p.id !== pageId));
  };

  const startLiveCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera not supported in this browser. Please use "Capture / Upload Photo" below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });
      streamRef.current = stream;
      setIsCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err: any) {
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Camera permission denied. You can still upload a photo of the handwritten page below.'
          : 'Unable to access live camera. Please upload a photo or scan directly below.'
      );
    }
  };

  const captureFromLiveCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.94);
    const processedDataUrl = await processHandwrittenImage(rawDataUrl, 0, boostContrast);

    setScannedPages(prev => [
      ...prev,
      {
        id: `cam-page-${Date.now()}`,
        name: `Camera Scan #${prev.length + 1}`,
        rawDataUrl,
        processedDataUrl,
        isPdf: false,
        rotation: 0
      }
    ]);
    stopCamera();
  };

  const handleScanHandwrittenPages = async () => {
    if (scannedPages.length === 0) {
      setParseErrors(['Please capture or upload at least one handwritten page first.']);
      return;
    }

    setIsScanning(true);
    setScanProgress('');
    setParseErrors([]);
    setScanResultInfo(null);
    setSavedNotice(null);

    const allExtracted: QuestionItem[] = [];
    const pageWarnings: string[] = [];
    const pageErrors: string[] = [];
    let usedOnline = false;
    let usedOffline = false;
    let usedAutoFallback = false;
    let detectedDiagramsCount = 0;
    const confidences: string[] = [];

    const scanOpts = {
      subject: selectedSubject,
      targetClass: selectedClass,
      chapter: chapter.trim() || 'General',
      typeMode,
      defaultMarks: Math.max(1, Number(defaultMarks) || 4),
      difficulty
    };

    try {
      for (let pIdx = 0; pIdx < scannedPages.length; pIdx++) {
        const page = scannedPages[pIdx];
        const total = scannedPages.length;
        const canTryOnline =
          scanEngine === 'auto' && (typeof navigator === 'undefined' || navigator.onLine !== false);

        if (canTryOnline) {
          setScanProgress(
            `Scanning Page ${pIdx + 1}/${total} (Fast AI Vision)...`
          );

          let onlineSucceeded = false;
          let fallbackReason = '';

          try {
            const uploadUrl = page.isPdf
              ? page.processedDataUrl
              : await compressForFastApiUpload(page.processedDataUrl, 1350, 0.8);

            const controller = new AbortController();
            const timerId = window.setTimeout(() => controller.abort(), 22000);

            let res: Response;
            try {
              res = await fetch('/api/scan-handwritten-subjective', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                  images: [uploadUrl],
                  subject: selectedSubject,
                  targetClass: selectedClass,
                  chapter: scanOpts.chapter,
                  typeMode,
                  defaultMarks: scanOpts.defaultMarks,
                  difficulty,
                  autoTranslateSindhi: autoTranslateSindhiOnScan
                })
              });
            } finally {
              window.clearTimeout(timerId);
            }

            if (res.ok) {
              const data = await res.json();
              const rawExtracted: any[] = Array.isArray(data?.questions) ? data.questions : [];
              if (data?.isReadable !== false && rawExtracted.length > 0) {
                const pageQuestions = await Promise.all(
                  rawExtracted.map(async (rawItem) => {
                    const {
                      hasDiagram,
                      diagramPageIndex: _ignoredIdx,
                      diagramBox,
                      diagramCaption,
                      ...restQuestion
                    } = rawItem;

                    let croppedDiagramUrl: string | undefined = undefined;
                    if (hasDiagram && Array.isArray(diagramBox) && diagramBox.length === 4 && !page.isPdf) {
                      const cropped = await cropNormalizedDiagramBox(page.processedDataUrl, diagramBox, true);
                      if (cropped) {
                        croppedDiagramUrl = cropped;
                        detectedDiagramsCount++;
                      }
                    }

                    return {
                      ...(restQuestion as QuestionItem),
                      id: `q-scan-${Date.now()}-${pIdx + 1}-${Math.random().toString(36).slice(2, 6)}`,
                      ...(croppedDiagramUrl
                        ? {
                            diagramUrl: croppedDiagramUrl,
                            diagramCaption: typeof diagramCaption === 'string' ? diagramCaption : '',
                            diagramWidthPercent: 55
                          }
                        : {})
                    };
                  })
                );

                allExtracted.push(...pageQuestions);
                if (data.confidence) confidences.push(data.confidence);
                if (data.warningMessage) pageWarnings.push(`Page ${pIdx + 1}: ${data.warningMessage}`);
                usedOnline = true;
                onlineSucceeded = true;
              } else {
                fallbackReason = data?.warningMessage || 'No readable text returned from online scan';
              }
            } else {
              const errJson = await res.json().catch(() => ({}));
              fallbackReason = errJson?.error || `Server status ${res.status}`;
            }
          } catch (netErr: any) {
            fallbackReason =
              netErr?.name === 'AbortError'
                ? 'Online scan timed out — switched to Instant Offline Scanner'
                : 'Network/Fetch unavailable — switched to 100% Offline Scanner';
          }

          if (!onlineSucceeded) {
            if (!page.isPdf) {
              usedAutoFallback = true;
              setScanProgress(
                `Page ${pIdx + 1}/${total}: Running 100% Offline Exact Scanner...`
              );
              try {
                const offlineRes = await runOfflineSubjectiveScan(
                  page.processedDataUrl,
                  scanOpts,
                  page.processedDataUrl
                );
                if (offlineRes.questions.length > 0) {
                  allExtracted.push(...offlineRes.questions);
                  confidences.push(offlineRes.confidence);
                  detectedDiagramsCount += offlineRes.diagramsDetected;
                  usedOffline = true;
                  if (offlineRes.warningMessage) {
                    pageWarnings.push(`Page ${pIdx + 1}: ${offlineRes.warningMessage}`);
                  }
                } else {
                  pageErrors.push(
                    `Page ${pIdx + 1}: ${offlineRes.warningMessage || fallbackReason}`
                  );
                }
              } catch (offlineErr: any) {
                pageErrors.push(
                  `Page ${pIdx + 1}: ${offlineErr?.message || fallbackReason}`
                );
              }
            } else {
              pageErrors.push(
                `Page ${pIdx + 1} (PDF): ${fallbackReason}. For 100% offline scanning, upload a photo/JPG/PNG of the page.`
              );
            }
          }
        } else {
          // Pure 100% Offline Mode
          if (page.isPdf) {
            pageErrors.push(
              `Page ${pIdx + 1} (${page.name}): Offline scanner works on Page Photos/Images (JPG/PNG). Please upload or snap a photo of the page.`
            );
            continue;
          }

          setScanProgress(
            `Scanning Page ${pIdx + 1}/${total} (100% Offline Exact Engine)...`
          );
          try {
            const offlineRes = await runOfflineSubjectiveScan(
              page.processedDataUrl,
              scanOpts,
              page.processedDataUrl
            );
            if (offlineRes.questions.length > 0) {
              allExtracted.push(...offlineRes.questions);
              confidences.push(offlineRes.confidence);
              detectedDiagramsCount += offlineRes.diagramsDetected;
              usedOffline = true;
              if (offlineRes.warningMessage) {
                pageWarnings.push(`Page ${pIdx + 1}: ${offlineRes.warningMessage}`);
              }
            } else {
              pageErrors.push(
                `Page ${pIdx + 1}: ${offlineRes.warningMessage || 'No readable questions detected offline.'}`
              );
            }
          } catch (offlineErr: any) {
            pageErrors.push(
              `Page ${pIdx + 1}: Offline scan error — ${offlineErr?.message || 'Try rotating or retaking the photo.'}`
            );
          }
        }
      }

      setParsedQuestions(allExtracted);

      if (allExtracted.length === 0) {
        setParseErrors(
          pageErrors.length > 0
            ? pageErrors
            : [
                'No readable questions could be detected on the scanned page. Try rotating the image, boosting contrast, or capturing closer in bright light.'
              ]
        );
      } else {
        if (pageErrors.length > 0) {
          setParseErrors(pageErrors);
        }

        const modeLabel =
          usedOnline && usedOffline
            ? 'Hybrid (AI Vision + Offline Exact)'
            : usedOnline
              ? 'Fast AI Vision'
              : usedAutoFallback
                ? '100% Offline Auto-Fallback'
                : '100% Offline Exact Scan';

        const diagText =
          detectedDiagramsCount > 0
            ? ` • ${detectedDiagramsCount} Diagram${detectedDiagramsCount > 1 ? 's' : ''} Auto-Extracted`
            : '';

        const warningList: string[] = [];
        if (usedAutoFallback) {
          warningList.push('Network/Fetch bypassed automatically — scanned 100% offline.');
        }
        if (pageWarnings.length > 0) {
          warningList.push(pageWarnings.join(' | '));
        }

        setScanResultInfo({
          confidence: confidences[0] || 'High',
          modeLabel: `${modeLabel}${diagText}`,
          warning: warningList.join(' ')
        });
      }
    } finally {
      setIsScanning(false);
      setScanProgress('');
    }
  };

  const handleDownloadTemplate = () => {
    const csv = generateSubjectiveCsvTemplate(selectedSubject, selectedClass);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Subjective_Questions_Template_${selectedClass.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleUpdateItem = (idx: number, field: keyof QuestionItem, value: any) => {
    setParsedQuestions(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleRemoveItem = (idx: number) => {
    setParsedQuestions(prev => prev.filter((_, i) => i !== idx));
  };

  const handleBulkSetType = (targetType: 'short' | 'long', marksVal: number) => {
    setParsedQuestions(prev =>
      prev.map(q => ({
        ...q,
        type: targetType,
        marks: marksVal
      }))
    );
  };

  const handleApplyCurrentScopeToAll = () => {
    setParsedQuestions(prev =>
      prev.map(q => ({
        ...q,
        subject: selectedSubject,
        targetClass: selectedClass,
        chapter: chapter.trim() || q.chapter
      }))
    );
  };

  const handleSave = (goToPaperGen: boolean) => {
    if (parsedQuestions.length === 0) return;
    const validItems = parsedQuestions
      .map(q => {
        const cleanedTable = normalizeTableData(q.tableData);
        const cleanSvg = q.diagramSvg ? sanitizeDiagramSvg(q.diagramSvg) || undefined : undefined;
        const cleanUrl = q.diagramUrl && q.diagramUrl.trim() ? q.diagramUrl.trim() : undefined;
        const hasDiagram = Boolean(cleanUrl || cleanSvg);
        return {
          ...q,
          questionText:
            q.questionText.trim() ||
            (cleanedTable ? 'Match the following:' : hasDiagram ? 'Observe the diagram carefully and answer:' : ''),
          tableData: cleanedTable,
          diagramUrl: cleanUrl,
          diagramSvg: cleanSvg,
          diagramCaption: hasDiagram ? (q.diagramCaption?.trim() || undefined) : undefined,
          diagramWidthPercent: hasDiagram ? (q.diagramWidthPercent || 55) : undefined
        };
      })
      .filter(q => q.questionText.trim() !== '' || !!q.tableData || !!q.diagramUrl || !!q.diagramSvg);
    if (validItems.length === 0) return;

    onImportQuestions(validItems);
    setSavedNotice(`${validItems.length} subjective questions imported into Question Bank!`);

    setTimeout(() => {
      setParsedQuestions([]);
      setPastedText('');
      setScannedPages([]);
      setScanResultInfo(null);
      setFileName(null);
      setParseErrors([]);
      setSavedNotice(null);
      onClose();
      if (goToPaperGen && onNavigateToPaperGen) {
        onNavigateToPaperGen();
      }
    }, 900);
  };

  const shortCount = parsedQuestions.filter(q => q.type === 'short').length;
  const longCount = parsedQuestions.filter(q => q.type === 'long').length;
  const totalMarks = parsedQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[93vh] flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-amber-800 via-orange-800 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-300/40 flex items-center justify-center text-amber-200 shrink-0">
              <BookOpen size={20} />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold flex flex-wrap items-center gap-2">
                <span>Import Subjective Questions (Short &amp; Long / Descriptive)</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-300/40 text-amber-100 font-semibold">
                  Handwritten Scanner Included
                </span>
              </h3>
              <p className="text-[11px] text-amber-100/90 mt-0.5">
                Handwritten rough notebook pages scan karein, ya bulk paste / CSV / TXT file se Short aur Long questions import karein.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Target Subject Paper Configuration Bar */}
        <div className="p-4 bg-amber-50/60 border-b border-amber-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 shrink-0">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Target Subject (مضمون):
            </label>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 focus:ring-2 focus:ring-amber-500"
            >
              {subjects.map(sub => (
                <option key={sub.id} value={sub.name}>{sub.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Target Class (ڪلاس):
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value as StudentClass)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 focus:ring-2 focus:ring-amber-500"
            >
              {ALL_CLASSES.map(cls => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Question Type (قسم):
            </label>
            <select
              value={typeMode}
              onChange={(e) => handleTypeModeChange(e.target.value as SubjectiveImportTypeMode)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 focus:ring-2 focus:ring-amber-500"
            >
              <option value="short">Section B: Short Questions</option>
              <option value="long">Section C: Long / Essay</option>
              <option value="auto">Auto-Detect (Short + Long)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Default Marks:
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={defaultMarks}
              onChange={(e) => setDefaultMarks(Math.max(1, parseInt(e.target.value, 10) || 4))}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Chapter / Unit (سبق):
            </label>
            <input
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="e.g. Unit 1"
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium text-slate-900 focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        {/* Sub-Bar: Tabs + Difficulty */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-2.5 bg-slate-100/80 border-b border-slate-200 shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('paste')}
              className={`px-3 py-2 font-bold border-b-2 rounded-t-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'paste'
                  ? 'border-amber-600 text-amber-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText size={14} />
              <span>1. Bulk Paste</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('scanner')}
              className={`px-3.5 py-2 font-bold border-b-2 rounded-t-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'scanner'
                  ? 'border-indigo-600 text-indigo-800 bg-white shadow-2xs'
                  : 'border-transparent text-indigo-700 hover:text-indigo-900 bg-indigo-50/60'
              }`}
            >
              <ScanLine size={14} />
              <span>2. Handwritten Page Scanner (اسڪينر)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`px-3 py-2 font-bold border-b-2 rounded-t-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'upload'
                  ? 'border-amber-600 text-amber-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload size={14} />
              <span>3. Upload CSV / TXT</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('template')}
              className={`px-3 py-2 font-bold border-b-2 rounded-t-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'template'
                  ? 'border-amber-600 text-amber-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Download size={14} />
              <span>4. CSV Template</span>
            </button>
          </div>

          <div className="flex items-center gap-3 pb-2 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Difficulty:</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')}
                className="bg-white border border-slate-300 rounded px-2 py-0.5 font-semibold text-slate-800"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'paste' && (
            <div className="space-y-3">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-950 space-y-1">
                <p className="font-bold">How to paste subjective questions (Short / Long / Match Tables):</p>
                <p className="text-blue-900">
                  Paste numbered questions (<code className="bg-white px-1 rounded">1. ...</code>, <code className="bg-white px-1 rounded">Q1: ...</code>), bilingual pairs, or table questions using <code className="bg-white px-1 rounded">| Column A | Column B |</code> (or paste Excel columns directly). Add optional <code className="bg-white px-1 rounded">(4 Marks)</code> or section headers.
                </p>
              </div>

              <textarea
                rows={7}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={`Example:\nShort Questions:\n1. Define photosynthesis and write its word equation. (4 Marks)\nفوٽوسنٿيسز جي تعريف لکو ۽ ان جي مساوات بيان ڪريو.\nAns: Process by which plants prepare food using sunlight.\n\n2. Match the words in Column A with their meanings in Column B: (5 Marks)\n| Column A | Column B |\n| Brave | Fearless |\n| Honest | Truthful |\n| Ancient | Old |\n\nLong Questions:\n3. Describe the structure of human heart with labeled diagram. (8 Marks)\nانساني دل جي بناوت تفصيل سان بيان ڪريو.`}
                className="w-full p-3.5 font-mono text-xs border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-amber-500 leading-relaxed"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  {pastedText.trim()
                    ? `${pastedText.split('\n').filter(l => l.trim()).length} non-empty lines`
                    : 'Ready for English, Sindhi (سنڌي), Urdu (اردو), or Bilingual subjective questions'}
                </span>
                <button
                  type="button"
                  onClick={handleParsePasted}
                  disabled={!pastedText.trim()}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Layers size={14} />
                  <span>Extract Subjective Questions Preview</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'scanner' && (
            <div className="space-y-4">
              {/* Scanner Intro & Controls */}
              <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h4 className="font-bold text-indigo-950 flex items-center gap-1.5 text-xs">
                    <Sparkles size={15} className="text-indigo-600" />
                    <span>Handwritten Notebook &amp; Rough Paper Scanner (English, سنڌي, اردو)</span>
                  </h4>
                  <p className="text-[11px] text-indigo-900/90">
                    Rough handwriting, cursive notes, ruled notebook pages, ya photo/PDF upload karein — scanner har question ko exact understand kar ke import karega.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isCameraActive ? (
                    <button
                      type="button"
                      onClick={startLiveCamera}
                      className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                    >
                      <Camera size={14} />
                      <span>Open Live Camera</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                    >
                      <StopCircle size={14} />
                      <span>Close Camera</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => mobileCameraInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-300 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Camera size={14} />
                    <span>Snap Photo</span>
                  </button>
                  <input
                    ref={mobileCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      addScannedFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => scanFileInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload size={14} />
                    <span>Upload Image / PDF</span>
                  </button>
                  <input
                    ref={scanFileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    multiple
                    onChange={(e) => {
                      addScannedFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </div>
              </div>

              {cameraError && (
                <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg text-amber-900 text-[11px] flex items-center gap-2">
                  <AlertCircle size={14} className="text-amber-600 shrink-0" />
                  <span>{cameraError}</span>
                </div>
              )}

              {/* Live Camera Preview */}
              {isCameraActive && (
                <div className="bg-slate-950 rounded-2xl p-3 space-y-3 border border-slate-800">
                  <div className="relative rounded-xl overflow-hidden bg-black max-h-72 flex items-center justify-center">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="max-h-72 w-auto object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={captureFromLiveCamera}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 shadow-md cursor-pointer"
                    >
                      <Camera size={16} />
                      <span>Capture Handwritten Page</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-semibold text-xs cursor-pointer"
                    >
                      Cancel Camera
                    </button>
                  </div>
                </div>
              )}

              {/* Upload Dropzone when no pages selected yet */}
              {scannedPages.length === 0 && !isCameraActive && (
                <div
                  onClick={() => scanFileInputRef.current?.click()}
                  className="border-2 border-dashed border-indigo-300 hover:border-indigo-500 bg-slate-50 hover:bg-indigo-50/40 rounded-2xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2.5"
                >
                  <div className="w-14 h-14 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center">
                    <ScanLine size={28} />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Click to Upload Handwritten Page Photo(s) or Scanned PDF
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Supports rough pen/pencil handwriting on notebook or blank sheets — single or multiple pages.
                    </p>
                  </div>
                </div>
              )}

              {/* Scanner Options & Page Thumbnails */}
              {scannedPages.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-[11px]">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1.5 bg-white border border-indigo-200 rounded-lg px-2 py-1">
                        <span className="font-bold text-indigo-900">Scanner Engine:</span>
                        <select
                          value={scanEngine}
                          onChange={(e) => setScanEngine(e.target.value as 'auto' | 'offline')}
                          className="bg-transparent font-bold text-indigo-700 focus:outline-none cursor-pointer"
                        >
                          <option value="auto">Fast AI + Auto Offline Fallback</option>
                          <option value="offline">100% Offline Exact Scan (Zero Internet)</option>
                        </select>
                      </div>

                      <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={boostContrast}
                          onChange={(e) => handleToggleContrastBoost(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>Boost Ink Contrast</span>
                      </label>

                      <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoTranslateSindhiOnScan}
                          onChange={(e) => setAutoTranslateSindhiOnScan(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>Auto-add Sindhi (online)</span>
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setScannedPages([]);
                        setScanResultInfo(null);
                      }}
                      className="text-rose-600 hover:underline font-bold cursor-pointer"
                    >
                      Clear Pages ({scannedPages.length})
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {scannedPages.map((page, pIdx) => (
                      <div
                        key={page.id}
                        className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50 flex flex-col"
                      >
                        <div className="px-2.5 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-700 truncate">
                            Page {pIdx + 1}: {page.name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {!page.isPdf && (
                              <button
                                type="button"
                                onClick={() => handleRotatePage(page.id)}
                                className="p-1 text-slate-600 hover:text-indigo-700 hover:bg-white rounded transition-colors cursor-pointer"
                                title="Rotate 90°"
                              >
                                <RotateCw size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveScannedPage(page.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-white rounded transition-colors cursor-pointer"
                              title="Remove page"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                        <div className="h-44 bg-white flex items-center justify-center p-2 overflow-hidden">
                          {page.isPdf ? (
                            <div className="text-center text-slate-600 space-y-1">
                              <FileText size={32} className="mx-auto text-indigo-600" />
                              <p className="font-bold text-xs">PDF Document Attached</p>
                              <p className="text-[10px] text-slate-400 truncate max-w-[180px]">{page.name}</p>
                            </div>
                          ) : (
                            <img
                              src={page.processedDataUrl}
                              alt={page.name}
                              className="max-h-full max-w-full object-contain rounded border border-slate-100"
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => scanFileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImageIcon size={14} />
                      <span>Add Another Page</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleScanHandwrittenPages}
                      disabled={isScanning}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs shadow-sm flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      {isScanning ? (
                        <>
                          <Loader2 size={15} className="animate-spin" />
                          <span>{scanProgress || 'Scanning & Extracting Exact Questions...'}</span>
                        </>
                      ) : (
                        <>
                          <ScanLine size={15} />
                          <span>
                            {scanEngine === 'offline'
                              ? `Scan Offline Now (${scannedPages.length} Page${scannedPages.length > 1 ? 's' : ''})`
                              : `Scan & Extract Exact Questions (${scannedPages.length} Page${scannedPages.length > 1 ? 's' : ''})`}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {scanResultInfo && (
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-[11px] text-indigo-950 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">
                      Confidence: <span className="px-2 py-0.5 rounded bg-white border border-indigo-300">{scanResultInfo.confidence}</span>
                    </span>
                    {scanResultInfo.modeLabel && (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold">
                        {scanResultInfo.modeLabel}
                      </span>
                    )}
                  </div>
                  {scanResultInfo.warning && (
                    <span className="text-amber-800 font-medium">{scanResultInfo.warning}</span>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'upload' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-[11px]">
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overrideCsvScope}
                    onChange={(e) => setOverrideCsvScope(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span>Force selected Target Subject &amp; Class above onto all CSV/JSON rows (ignore file Subject/Class columns)</span>
                </label>
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-amber-500 bg-slate-50 hover:bg-amber-50/40 rounded-2xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3"
              >
                <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Upload size={26} />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {fileName ? `Selected File: ${fileName}` : 'Click to Upload Subjective Questions File (.csv, .txt, .json)'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports Excel/Google Sheets CSV, plain text numbered lists (.txt), or JSON exports.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt,.json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>
            </div>
          )}

          {activeTab === 'template' && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Subjective Questions CSV Template (Short &amp; Long Papers)
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Download this Excel-ready template specifically structured for Short Answers (Section B) and Long/Descriptive Questions (Section C) — no MCQ option columns required.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer flex items-center gap-2 shrink-0"
                >
                  <Download size={15} />
                  <span>Download Subjective Template (.csv)</span>
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 font-mono text-[10px] text-slate-700 overflow-x-auto space-y-1.5">
                <div className="font-bold text-slate-900 border-b border-slate-200 pb-1">
                  Columns: Subject, Class, Chapter, Type (short/long), Difficulty, Marks, Question Text (English), Sindhi/Urdu Text, Model Answer / Key Points, Table (JSON or Pipe)
                </div>
                <div>
                  "{selectedSubject}","{selectedClass}","Unit 1","short","Easy",4,"Define photosynthesis and write its word equation.","فوٽوسنٿيسز جي تعريف لکو.","Food preparation in plants...",""
                </div>
                <div>
                  "English Language","{selectedClass}","Unit 2","short","Easy",5,"Match the words in Column A with Column B:","ڪالم الف کي ڪالم ب سان ملايو:","Brave-Fearless...","| Column A | Column B | ..."
                </div>
              </div>
            </div>
          )}

          {/* Errors */}
          {parseErrors.length > 0 && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertCircle size={15} className="text-rose-600 shrink-0" />
                <span>Import Notice:</span>
              </div>
              {parseErrors.map((err, i) => (
                <p key={i} className="pl-5 text-[11px]">• {err}</p>
              ))}
            </div>
          )}

          {/* Success Notice */}
          {savedNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-900 font-bold flex items-center gap-2">
              <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          {/* Editable Preview Table */}
          {parsedQuestions.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 p-3 rounded-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
                  <span className="font-bold text-emerald-950">
                    {parsedQuestions.length} Subjective Question{parsedQuestions.length > 1 ? 's' : ''} Ready
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold text-[10px] border border-emerald-300">
                    {shortCount} Short (Section B)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-900 font-bold text-[10px] border border-purple-300">
                    {longCount} Long (Section C)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-mono font-bold text-[10px] border border-amber-300">
                    Total: {totalMarks} Marks
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => handleBulkSetType('short', 4)}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold cursor-pointer"
                  >
                    Set All Short (4M)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkSetType('long', 8)}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-purple-100 text-purple-800 border border-purple-300 font-bold cursor-pointer"
                  >
                    Set All Long (8M)
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyCurrentScopeToAll}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-bold cursor-pointer"
                  >
                    Apply Subject/Class to All
                  </button>
                  <button
                    type="button"
                    onClick={() => setParsedQuestions([])}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="p-2 w-8">#</th>
                      <th className="p-2 w-28">Section Type</th>
                      <th className="p-2 min-w-[260px]">Question Text &amp; Sindhi/Urdu Translation</th>
                      <th className="p-2 w-36">Subject / Class</th>
                      <th className="p-2 w-28">Chapter</th>
                      <th className="p-2 w-16 text-center">Marks</th>
                      <th className="p-2 w-10 text-center">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {parsedQuestions.map((q, idx) => (
                      <tr key={q.id || idx} className="hover:bg-slate-50 align-top">
                        <td className="p-2 font-mono font-bold text-slate-500">{idx + 1}</td>
                        <td className="p-2">
                          <select
                            value={q.type}
                            onChange={(e) => {
                              const nextType = e.target.value as 'short' | 'long';
                              handleUpdateItem(idx, 'type', nextType);
                            }}
                            className={`w-full rounded px-2 py-1 font-bold text-[10px] border ${
                              q.type === 'long'
                                ? 'bg-purple-50 text-purple-800 border-purple-300'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            }`}
                          >
                            <option value="short">Short (Sec B)</option>
                            <option value="long">Long (Sec C)</option>
                          </select>
                        </td>
                        <td className="p-2 space-y-1.5">
                          <input
                            type="text"
                            value={q.questionText}
                            onChange={(e) => handleUpdateItem(idx, 'questionText', e.target.value)}
                            placeholder="Question text..."
                            className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1 font-semibold text-slate-900"
                          />
                          <input
                            type="text"
                            dir="rtl"
                            value={q.sindhiUrduText || ''}
                            onChange={(e) => handleUpdateItem(idx, 'sindhiUrduText', e.target.value)}
                            placeholder="سنڌي / اردو ترجمو (اختياري)..."
                            className="w-full bg-emerald-50/40 border border-emerald-200 rounded px-2 py-1 text-right font-sans text-emerald-950"
                          />
                          {q.correctAnswer !== undefined && (
                            <input
                              type="text"
                              value={q.correctAnswer || ''}
                              onChange={(e) => handleUpdateItem(idx, 'correctAnswer', e.target.value)}
                              placeholder="Model answer / key points (optional)..."
                              className="w-full bg-amber-50/40 border border-amber-200 rounded px-2 py-0.5 text-[10px] text-amber-950"
                            />
                          )}
                          <QuestionTableEditor
                            compact
                            tableData={q.tableData}
                            onChange={(nextTable) => handleUpdateItem(idx, 'tableData', nextTable)}
                          />
                          <QuestionDiagramEditor
                            compact
                            diagramUrl={q.diagramUrl}
                            diagramSvg={q.diagramSvg}
                            diagramCaption={q.diagramCaption}
                            diagramWidthPercent={q.diagramWidthPercent}
                            scannedPages={scannedPages}
                            onChange={(diag) => {
                              setParsedQuestions(prev => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], ...diag };
                                return next;
                              });
                            }}
                          />
                        </td>
                        <td className="p-2 text-[10px]">
                          <div className="font-bold text-blue-700">{q.targetClass}</div>
                          <div className="text-slate-600 truncate max-w-[130px]" title={q.subject}>
                            {q.subject}
                          </div>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={q.chapter}
                            onChange={(e) => handleUpdateItem(idx, 'chapter', e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded px-1.5 py-1 text-[10px] text-slate-700"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={q.marks}
                            onChange={(e) => handleUpdateItem(idx, 'marks', Math.max(1, parseInt(e.target.value, 10) || 1))}
                            className="w-14 text-center bg-slate-50 border border-slate-200 rounded px-1 py-1 font-mono font-bold text-slate-900"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Remove question"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-200 text-slate-700 font-semibold border border-slate-300 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={parsedQuestions.length === 0}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} />
              <span>Import {parsedQuestions.length} Subjective Qs to Bank</span>
            </button>

            {onNavigateToPaperGen && (
              <button
                type="button"
                onClick={() => handleSave(true)}
                disabled={parsedQuestions.length === 0}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <span>Import &amp; Open Subject Paper Maker</span>
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
