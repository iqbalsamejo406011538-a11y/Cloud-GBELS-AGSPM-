import React, { useState, useRef } from 'react';
import {
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
  Plus,
  Award,
  ScanLine,
  Camera,
  RotateCw,
  Loader2,
  Trash2,
  Image as ImageIcon
} from 'lucide-react';
import { QuestionItem, StudentClass, SubjectItem } from '../types';
import {
  parseQuestionsFromCsv,
  parseUnstructuredQuestions,
  generateQuestionBankCsvTemplate,
  generateGrandTestMultiSubjectCsvTemplate
} from '../lib/questionParser';
import { ALL_CLASSES } from '../lib/utils';
import { runOfflineSubjectiveScan } from '../lib/offlineSubjectiveScanner';
import { cropNormalizedDiagramBox } from '../lib/questionDiagram';
import { QuestionDiagramEditor } from './QuestionDiagramComponents';

interface QuestionImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjects: SubjectItem[];
  defaultClass?: StudentClass;
  defaultSubject?: string;
  onImportQuestions: (newQuestions: QuestionItem[]) => void;
}

interface QuickScanPage {
  id: string;
  name: string;
  rawDataUrl: string;
  processedDataUrl: string;
  rotation: number;
}

function rotateImageDataUrl(dataUrl: string, rotationDeg: number, maxDim = 1900): Promise<string> {
  return new Promise((resolve) => {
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
      const normRot = ((rotationDeg % 360) + 360) % 360;
      const swap = normRot === 90 || normRot === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swap ? h : w;
      canvas.height = swap ? w : h;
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
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function shrinkForApiUpload(dataUrl: string, maxDim = 1350, quality = 0.8): Promise<string> {
  return rotateImageDataUrl(dataUrl, 0, maxDim).then((res) => {
    if (res === dataUrl) return dataUrl;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        if (!ctx) {
          resolve(res);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(res);
      img.src = res;
    });
  });
}

export const QuestionImportModal: React.FC<QuestionImportModalProps> = ({
  isOpen,
  onClose,
  subjects,
  defaultClass = 'Class 6',
  defaultSubject = 'General Science (سائنس)',
  onImportQuestions
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'paste' | 'scan'>('upload');
  const [selectedClass, setSelectedClass] = useState<StudentClass>(defaultClass);
  const [selectedSubject, setSelectedSubject] = useState<string>(defaultSubject);
  const [selectedChapter, setSelectedChapter] = useState<string>('Grand Test Preparation');
  const [pastedText, setPastedText] = useState<string>('');
  const [fileName, setFileName] = useState<string | null>(null);

  const [parsedQuestions, setParsedQuestions] = useState<QuestionItem[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [isSuccessToast, setIsSuccessToast] = useState<boolean>(false);

  // Page Scanner State
  const [scanPages, setScanPages] = useState<QuickScanPage[]>([]);
  const [scanEngine, setScanEngine] = useState<'auto' | 'offline'>('auto');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<string>('');
  const [scanSummary, setScanSummary] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const cameraSnapRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleDownloadGrandTestTemplate = () => {
    const csvContent = generateGrandTestMultiSubjectCsvTemplate(selectedClass);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Grand_Test_Multi_Subject_Template_${selectedClass.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadStandardTemplate = () => {
    const csvContent = generateQuestionBankCsvTemplate();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `question_bank_template_${selectedClass.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const processContent = (content: string, name?: string) => {
    if (!content.trim()) {
      setParsedQuestions([]);
      setParseErrors(['File is empty.']);
      return;
    }

    if (name) setFileName(name);

    const { questions: csvQuestions, errors } = parseQuestionsFromCsv(
      content,
      selectedSubject,
      selectedClass,
      selectedChapter
    );

    if (csvQuestions.length > 0) {
      setParsedQuestions(csvQuestions);
      setParseErrors(errors);
      return;
    }

    const textQuestions = parseUnstructuredQuestions(
      content,
      selectedSubject,
      selectedClass,
      selectedChapter
    );

    if (textQuestions.length > 0) {
      setParsedQuestions(textQuestions);
      setParseErrors([]);
    } else {
      setParsedQuestions([]);
      setParseErrors(['Could not parse any valid questions. Please ensure CSV headers or format matches the template.']);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      processContent(text, file.name);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handlePasteProcess = () => {
    processContent(pastedText);
  };

  const handleAddScanImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setParseErrors([]);
    setScanSummary(null);

    const added: QuickScanPage[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const rawDataUrl = await new Promise<string>((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve((r.result as string) || '');
        r.readAsDataURL(f);
      });
      if (!rawDataUrl) continue;
      const processedDataUrl = await rotateImageDataUrl(rawDataUrl, 0);
      added.push({
        id: `qscan-${Date.now()}-${i}`,
        name: f.name,
        rawDataUrl,
        processedDataUrl,
        rotation: 0
      });
    }
    if (added.length > 0) {
      setScanPages(prev => [...prev, ...added]);
    }
  };

  const handleRotateScanPage = async (id: string) => {
    const nextPages = await Promise.all(
      scanPages.map(async (p) => {
        if (p.id !== id) return p;
        const nextRot = (p.rotation + 90) % 360;
        return {
          ...p,
          rotation: nextRot,
          processedDataUrl: await rotateImageDataUrl(p.rawDataUrl, nextRot)
        };
      })
    );
    setScanPages(nextPages);
  };

  const handleRunPageScan = async () => {
    if (scanPages.length === 0) {
      setParseErrors(['Please select or capture at least one page photo first.']);
      return;
    }

    setIsScanning(true);
    setScanProgress('');
    setParseErrors([]);
    setScanSummary(null);

    const extracted: QuestionItem[] = [];
    const errors: string[] = [];
    let usedOfflineFallback = false;
    let totalDiagrams = 0;

    try {
      for (let i = 0; i < scanPages.length; i++) {
        const page = scanPages[i];
        const canTryOnline =
          scanEngine === 'auto' && (typeof navigator === 'undefined' || navigator.onLine !== false);

        let onlineOk = false;
        if (canTryOnline) {
          setScanProgress(`Scanning Page ${i + 1}/${scanPages.length} (Fast AI)...`);
          try {
            const compressed = await shrinkForApiUpload(page.processedDataUrl, 1350, 0.8);
            const controller = new AbortController();
            const timerId = window.setTimeout(() => controller.abort(), 22000);
            let res: Response;
            try {
              res = await fetch('/api/scan-handwritten-subjective', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                  images: [compressed],
                  subject: selectedSubject,
                  targetClass: selectedClass,
                  chapter: selectedChapter || 'General',
                  typeMode: 'auto',
                  defaultMarks: 4,
                  difficulty: 'Medium'
                })
              });
            } finally {
              window.clearTimeout(timerId);
            }

            if (res.ok) {
              const data = await res.json();
              const list: any[] = Array.isArray(data?.questions) ? data.questions : [];
              if (data?.isReadable !== false && list.length > 0) {
                const pageQs = await Promise.all(
                  list.map(async (item) => {
                    const { hasDiagram, diagramPageIndex: _i, diagramBox, diagramCaption, ...rest } = item;
                    let diagramUrl: string | undefined;
                    if (hasDiagram && Array.isArray(diagramBox) && diagramBox.length === 4) {
                      const cropped = await cropNormalizedDiagramBox(page.processedDataUrl, diagramBox, true);
                      if (cropped) {
                        diagramUrl = cropped;
                        totalDiagrams++;
                      }
                    }
                    return {
                      ...(rest as QuestionItem),
                      id: `q-imp-scan-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
                      ...(diagramUrl
                        ? {
                            diagramUrl,
                            diagramCaption: typeof diagramCaption === 'string' ? diagramCaption : '',
                            diagramWidthPercent: 55
                          }
                        : {})
                    };
                  })
                );
                extracted.push(...pageQs);
                onlineOk = true;
              }
            }
          } catch {
            // Fall through smoothly to 100% offline engine
          }
        }

        if (!onlineOk) {
          if (canTryOnline) usedOfflineFallback = true;
          setScanProgress(`Scanning Page ${i + 1}/${scanPages.length} (100% Offline Exact)...`);
          try {
            const offlineRes = await runOfflineSubjectiveScan(
              page.processedDataUrl,
              {
                subject: selectedSubject,
                targetClass: selectedClass,
                chapter: selectedChapter || 'General',
                typeMode: 'auto',
                defaultMarks: 4,
                difficulty: 'Medium'
              },
              page.processedDataUrl
            );
            if (offlineRes.questions.length > 0) {
              extracted.push(...offlineRes.questions);
              totalDiagrams += offlineRes.diagramsDetected;
            } else {
              // Also check if offline OCR extracted MCQ format lines
              const mcqFallback = offlineRes.rawText
                ? parseUnstructuredQuestions(offlineRes.rawText, selectedSubject, selectedClass, selectedChapter)
                : [];
              if (mcqFallback.length > 0) {
                extracted.push(...mcqFallback);
              } else {
                errors.push(`Page ${i + 1}: ${offlineRes.warningMessage || 'No readable questions found.'}`);
              }
            }
          } catch (offErr: any) {
            errors.push(`Page ${i + 1}: ${offErr?.message || 'Offline scan failed.'}`);
          }
        }
      }

      setParsedQuestions(extracted);
      setParseErrors(errors);
      if (extracted.length > 0) {
        const modeText =
          scanEngine === 'offline'
            ? '100% Offline Exact Scan'
            : usedOfflineFallback
              ? '100% Offline Auto-Fallback'
              : 'Fast AI Vision';
        const diagInfo = totalDiagrams > 0 ? ` • ${totalDiagrams} Diagram(s) Extracted` : '';
        setScanSummary(`${modeText}${diagInfo} — ${extracted.length} question(s) extracted.`);
      }
    } finally {
      setIsScanning(false);
      setScanProgress('');
    }
  };

  const handleConfirmImport = () => {
    if (parsedQuestions.length === 0) return;

    onImportQuestions(parsedQuestions);
    setIsSuccessToast(true);
    setTimeout(() => {
      setIsSuccessToast(false);
      onClose();
    }, 1200);
  };

  const parsedSubjectCounts = parsedQuestions.reduce((acc, q) => {
    const key = `${q.targetClass} - ${q.subject}`;
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">

        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600/30 border border-blue-400/40 flex items-center justify-center text-blue-400 shrink-0">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold">Import Questions to Question Bank</h3>
              <p className="text-xs text-slate-300">
                Upload CSV / Excel sheets, paste text, or Scan Page Photos (100% Offline + Auto Diagrams).
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Action & Config Bar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleDownloadGrandTestTemplate}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
              title="Download Grand Test Multi-Subject CSV template (English, Sindhi, Math, Science, Computer, Islamiyat etc.)"
            >
              <Award size={15} />
              <span>Grand Test Multi-Subject Template (CSV)</span>
            </button>
            <button
              onClick={handleDownloadStandardTemplate}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-700 hover:bg-slate-800 text-white font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
              title="Download standard single subject CSV template"
            >
              <Download size={14} />
              <span>Single Subject Template</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-600 font-semibold">Fallback Class:</span>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value as StudentClass)}
              className="bg-white border border-slate-300 rounded px-2 py-1 font-bold text-slate-800"
            >
              {ALL_CLASSES.map(cls => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>

            <span className="text-slate-600 font-semibold ml-2">Fallback Subject:</span>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="bg-white border border-slate-300 rounded px-2 py-1 font-bold text-slate-800 max-w-[180px] truncate"
            >
              {subjects.map(sub => (
                <option key={sub.id} value={sub.name}>{sub.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap border-b border-slate-200 bg-slate-100/70 px-6 pt-2 gap-1">
          <button
            onClick={() => setActiveTab('upload')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
              activeTab === 'upload'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload size={14} />
            <span>Upload CSV File</span>
          </button>
          <button
            onClick={() => setActiveTab('paste')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
              activeTab === 'paste'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText size={14} />
            <span>Paste CSV / Text Directly</span>
          </button>
          <button
            onClick={() => setActiveTab('scan')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
              activeTab === 'scan'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg'
                : 'border-transparent text-indigo-700 hover:text-indigo-900 bg-indigo-50/70 rounded-t-lg'
            }`}
          >
            <ScanLine size={14} />
            <span>Scan Page (Offline / AI + Diagrams)</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {activeTab === 'upload' && (
            <div className="space-y-4">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-blue-50/50 rounded-2xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3"
              >
                <div className="w-14 h-14 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
                  <Upload size={26} />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {fileName ? `Selected File: ${fileName}` : 'Click or Drag & Drop your Grand Test CSV file here'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports CSV exported from Excel or Google Sheets. Each question automatically categorizes by Class and Subject!
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>
            </div>
          )}

          {activeTab === 'paste' && (
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Paste CSV Rows or Numbered Questions:
              </label>
              <textarea
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={`Paste CSV content here, for example:\nSubject,Class,Chapter,Type,Difficulty,Marks,Question Text,Sindhi/Urdu,Option A,Option B,Option C,Option D,Correct Answer\n"English Language","Class 6","Unit 1","mcq","Easy",1,"What is a noun?","اسم ڇا آهي؟","Name","Action","Quality","Number","Name"`}
                rows={6}
                className="w-full p-3 font-mono text-xs border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={handlePasteProcess}
                disabled={!pastedText.trim()}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
              >
                Parse Questions
              </button>
            </div>
          )}

          {activeTab === 'scan' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-indigo-950">
                    Exact Page Scanner (Works 100% Offline + Extracts Tables &amp; Science/Math Diagrams)
                  </p>
                  <p className="text-[11px] text-indigo-800">
                    Upload page photo ya camera se snap karein. Internet na ho tab bhi local OCR + diagram detector automatically kaam karega.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => cameraSnapRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera size={14} />
                    <span>Snap Photo</span>
                  </button>
                  <input
                    ref={cameraSnapRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      handleAddScanImages(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => scanInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon size={14} />
                    <span>Upload Page Photo(s)</span>
                  </button>
                  <input
                    ref={scanInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      handleAddScanImages(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </div>
              </div>

              {scanPages.length === 0 ? (
                <div
                  onClick={() => scanInputRef.current?.click()}
                  className="border-2 border-dashed border-indigo-300 hover:border-indigo-500 bg-slate-50 hover:bg-indigo-50/40 rounded-2xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2"
                >
                  <ScanLine size={30} className="text-indigo-600" />
                  <p className="text-xs font-bold text-slate-900">Click to Upload Question Page Photo(s)</p>
                  <p className="text-[11px] text-slate-500">Supports offline handwritten/printed pages, Match tables &amp; diagrams.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-700">Scanner Engine:</span>
                      <select
                        value={scanEngine}
                        onChange={(e) => setScanEngine(e.target.value as 'auto' | 'offline')}
                        className="bg-white border border-indigo-200 rounded px-2 py-1 font-bold text-indigo-700"
                      >
                        <option value="auto">Fast AI + Auto Offline Fallback</option>
                        <option value="offline">100% Offline Exact Scan (Zero Internet)</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setScanPages([]);
                        setScanSummary(null);
                      }}
                      className="text-rose-600 hover:underline font-bold cursor-pointer"
                    >
                      Clear Pages ({scanPages.length})
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {scanPages.map((p, idx) => (
                      <div key={p.id} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                        <div className="px-2 py-1 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-[10px]">
                          <span className="font-bold text-slate-700 truncate">Page {idx + 1}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleRotateScanPage(p.id)}
                              className="p-0.5 text-slate-600 hover:text-indigo-700 cursor-pointer"
                              title="Rotate 90°"
                            >
                              <RotateCw size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setScanPages(prev => prev.filter(x => x.id !== p.id))}
                              className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                        <div className="h-32 flex items-center justify-center p-1.5">
                          <img src={p.processedDataUrl} alt={p.name} className="max-h-full max-w-full object-contain" />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {scanSummary ? (
                      <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                        {scanSummary}
                      </span>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={handleRunPageScan}
                      disabled={isScanning}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs flex items-center gap-2 cursor-pointer"
                    >
                      {isScanning ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>{scanProgress || 'Scanning Page...'}</span>
                        </>
                      ) : (
                        <>
                          <ScanLine size={14} />
                          <span>Scan {scanPages.length} Page{scanPages.length > 1 ? 's' : ''} Now</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Parse Errors */}
          {parseErrors.length > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-800">
                <AlertCircle size={15} />
                <span>Parser Notices:</span>
              </div>
              {parseErrors.map((err, i) => (
                <p key={i} className="pl-5">• {err}</p>
              ))}
            </div>
          )}

          {/* Parsed Preview Table */}
          {parsedQuestions.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 p-3 rounded-xl">
                <div>
                  <h4 className="text-xs font-bold text-emerald-950 flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-600" />
                    Successfully Parsed {parsedQuestions.length} Questions:
                  </h4>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {Object.entries(parsedSubjectCounts).map(([cat, cnt]) => (
                      <span key={cat} className="text-[10px] font-bold bg-white text-emerald-900 border border-emerald-300 px-2 py-0.5 rounded-md shadow-2xs">
                        {cat}: {cnt} Qs
                      </span>
                    ))}
                  </div>
                </div>
                <span className="text-[11px] font-mono font-bold text-blue-800 bg-white border border-blue-200 px-2.5 py-1 rounded-lg self-start sm:self-auto">
                  {parsedQuestions.filter(q => q.type === 'mcq').length} MCQs • {parsedQuestions.filter(q => q.type !== 'mcq').length} Subjective
                </span>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 z-10">
                    <tr>
                      <th className="p-2 border-b">#</th>
                      <th className="p-2 border-b">Class &amp; Subject</th>
                      <th className="p-2 border-b">Chapter</th>
                      <th className="p-2 border-b">Type</th>
                      <th className="p-2 border-b">Question &amp; Diagram Preview</th>
                      <th className="p-2 border-b">Answer Key</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedQuestions.map((q, idx) => (
                      <tr key={q.id || idx} className="hover:bg-slate-50 align-top">
                        <td className="p-2 font-mono text-slate-500">{idx + 1}</td>
                        <td className="p-2 font-semibold text-slate-800">
                          <span className="inline-block px-1.5 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded mr-1">
                            {q.targetClass}
                          </span>
                          <span className="text-slate-900">{q.subject}</span>
                        </td>
                        <td className="p-2 text-slate-600 max-w-[120px] truncate">{q.chapter}</td>
                        <td className="p-2 uppercase font-bold text-[10px] text-indigo-700">{q.type}</td>
                        <td className="p-2 max-w-[300px] space-y-1">
                          <p className="font-semibold text-slate-900">{q.questionText}</p>
                          {q.sindhiUrduText && (
                            <p className="text-[11px] text-emerald-900 text-right font-sans" dir="rtl">
                              {q.sindhiUrduText}
                            </p>
                          )}
                          <QuestionDiagramEditor
                            compact
                            diagramUrl={q.diagramUrl}
                            diagramSvg={q.diagramSvg}
                            diagramCaption={q.diagramCaption}
                            diagramWidthPercent={q.diagramWidthPercent}
                            scannedPages={scanPages}
                            onChange={(diag) => {
                              setParsedQuestions(prev => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], ...diag };
                                return next;
                              });
                            }}
                          />
                        </td>
                        <td className="p-2 font-mono font-bold text-emerald-800 text-[11px] max-w-[120px] truncate">
                          {q.correctAnswer || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg border border-slate-300 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            {isSuccessToast && (
              <span className="text-emerald-700 font-bold text-xs flex items-center gap-1">
                <CheckCircle2 size={16} />
                <span>Successfully Imported!</span>
              </span>
            )}

            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={parsedQuestions.length === 0}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Plus size={16} />
              <span>Import {parsedQuestions.length} Questions to Question Bank</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

