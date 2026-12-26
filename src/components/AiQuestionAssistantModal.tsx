import React, { useState } from 'react';
import {
  Sparkles,
  Upload,
  FileText,
  CheckCircle,
  AlertCircle,
  X,
  Plus,
  Trash2,
  BookOpen,
  Calendar,
  Layers,
  HelpCircle,
  Download,
  Check
} from 'lucide-react';
import { QuestionItem, StudentClass, QuestionType, SubjectItem } from '../types';
import { ALL_CLASSES } from '../lib/utils';
import {
  parseQuestionsFromCsv,
  parseQuestionsWithAiAssistant,
  generateQuestionBankCsvTemplate
} from '../lib/questionParser';
import { QuestionTableBlock } from './QuestionTableComponents';
import { QuestionDiagramBlock } from './QuestionDiagramComponents';

interface AiQuestionAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjects: SubjectItem[];
  currentQuestionsCount: number;
  onImportQuestions: (importedQuestions: QuestionItem[]) => void;
}

export const AiQuestionAssistantModal: React.FC<AiQuestionAssistantModalProps> = ({
  isOpen,
  onClose,
  subjects,
  currentQuestionsCount,
  onImportQuestions
}) => {
  const [activeTab, setActiveTab] = useState<'ai_text' | 'csv_file' | 'template'>('ai_text');
  
  // Scope defaults
  const [targetSubject, setTargetSubject] = useState<string>(
    subjects.length > 0 ? subjects[0].name : 'Mathematics (حساب / رياضي)'
  );
  const [targetClass, setTargetClass] = useState<StudentClass>('Class 8');
  const [targetChapter, setTargetChapter] = useState<string>('Chapter 3: Number System');
  const [importDate, setImportDate] = useState<string>(new Date().toISOString().split('T')[0]);

  // AI / Raw Text Input
  const [rawText, setRawText] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Parsed Preview List
  const [previewQuestions, setPreviewQuestions] = useState<QuestionItem[]>([]);
  const [successCount, setSuccessCount] = useState<number | null>(null);

  if (!isOpen) return null;

  const handleRunAiParser = async () => {
    if (!rawText.trim()) {
      setStatusMessage({ type: 'error', text: 'Please paste question text or raw exam content first.' });
      return;
    }

    setIsLoading(true);
    setStatusMessage({ type: 'info', text: 'AI is analyzing question format, subject, Sindhi/Urdu translations and options...' });

    try {
      const res = await parseQuestionsWithAiAssistant(rawText, targetSubject, targetClass, targetChapter);
      if (res.success && res.questions.length > 0) {
        setPreviewQuestions(res.questions);
        setStatusMessage({
          type: 'success',
          text: `Success! ${res.questions.length} questions extracted and formatted. Review them below before importing.`
        });
      } else {
        setStatusMessage({ type: 'error', text: res.message });
      }
    } catch (e: any) {
      setStatusMessage({ type: 'error', text: e.message || 'Error occurred during AI question analysis.' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setStatusMessage({ type: 'info', text: 'Reading and parsing CSV file...' });

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const res = parseQuestionsFromCsv(text, targetSubject, targetClass, targetChapter);
        if (res.questions.length > 0) {
          setPreviewQuestions(res.questions);
          setStatusMessage({
            type: 'success',
            text: `Successfully parsed ${res.questions.length} questions from CSV. Check the preview table below.`
          });
        } else {
          setStatusMessage({
            type: 'error',
            text: res.errors[0] || 'No valid questions could be read from this CSV file. Please check template columns.'
          });
        }
      } catch (err: any) {
        setStatusMessage({ type: 'error', text: 'Failed to read CSV: ' + err.message });
      } finally {
        setIsLoading(false);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadTemplateFile = () => {
    const csvData = generateQuestionBankCsvTemplate();
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Question_Bank_Template_${targetClass.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleRemovePreviewItem = (index: number) => {
    setPreviewQuestions(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdatePreviewItem = (index: number, field: keyof QuestionItem, value: any) => {
    setPreviewQuestions(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleFinalImport = () => {
    if (previewQuestions.length === 0) return;
    
    // Ensure all items have targets if changed
    const finalized = previewQuestions.map(q => ({
      ...q,
      subject: q.subject || targetSubject,
      targetClass: q.targetClass || targetClass,
      chapter: q.chapter || targetChapter
    }));

    onImportQuestions(finalized);
    setSuccessCount(finalized.length);
    setTimeout(() => {
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-xs">
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-amber-300">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold flex items-center gap-2">
                <span>AI Question Bank Assistant & Smart Importer</span>
                <span className="bg-blue-600/60 text-amber-300 px-2 py-0.5 rounded-full text-[10px] font-mono">
                  Bilingual / Sindhi / English
                </span>
              </h2>
              <p className="text-[11px] text-blue-200 mt-0.5">
                Import questions from raw text, lists, WhatsApp messages, or formatted CSV/Excel templates.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scope Configuration Bar */}
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0 text-[11px]">
          <div>
            <label className="block text-slate-700 font-bold mb-1">Target Subject (مضمون):</label>
            <select
              value={targetSubject}
              onChange={(e) => setTargetSubject(e.target.value)}
              className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 font-semibold focus:ring-2 focus:ring-blue-500"
            >
              {subjects.map(s => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Target Class (درجو):</label>
            <select
              value={targetClass}
              onChange={(e) => setTargetClass(e.target.value as StudentClass)}
              className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 font-bold focus:ring-2 focus:ring-blue-500"
            >
              {ALL_CLASSES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Chapter / Unit (باب / سبق):</label>
            <input
              type="text"
              value={targetChapter}
              onChange={(e) => setTargetChapter(e.target.value)}
              placeholder="e.g. Chapter 3: Number System"
              className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 font-medium focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1 flex items-center gap-1">
              <Calendar size={12} className="text-slate-500" />
              <span>Import Date (تاريخ):</span>
            </label>
            <input
              type="date"
              value={importDate}
              onChange={(e) => setImportDate(e.target.value)}
              className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 font-mono font-medium focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Main Body with Tabs */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Tabs Header */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setActiveTab('ai_text')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                activeTab === 'ai_text'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Sparkles size={14} />
              <span>1. AI Smart Text Assistant (پيسٽ ٽيڪسٽ)</span>
            </button>

            <button
              onClick={() => setActiveTab('csv_file')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                activeTab === 'csv_file'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Upload size={14} />
              <span>2. CSV / Excel File Upload</span>
            </button>

            <button
              onClick={() => setActiveTab('template')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                activeTab === 'template'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <FileText size={14} />
              <span>3. Download Official Template</span>
            </button>
          </div>

          {/* TAB 1: AI Smart Text Input */}
          {activeTab === 'ai_text' && (
            <div className="space-y-3">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 leading-relaxed">
                <p className="font-bold flex items-center gap-1.5">
                  <Sparkles size={14} className="text-blue-600" />
                  Paste any question text or exam paper content below:
                </p>
                <p className="text-blue-800 mt-1">
                  You can paste questions in English, Sindhi, or Urdu. The AI parser will automatically recognize questions, MCQs (Options A, B, C, D), correct answers, marks, and Sindhi translations.
                </p>
              </div>

              <div>
                <textarea
                  rows={7}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={`Example:\n1. Which of the following binary numbers is equal to decimal 45?\nهيٺين مان ڪهڙو ٻهائي عدد ڏهائي عدد 45 جي برابر آهي؟\nA) 101101  B) 110101  C) 101011  D) 100101\nAns: 101101\n\n2. Binary addition: 111 + 101 =\n(A) 1100 (B) 1010 (C) 1000 (D) 1110\nAnswer: A`}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 text-slate-900 rounded-xl p-3 font-mono text-[11px] leading-relaxed focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-500">
                  {rawText.length > 0 && `${rawText.split('\n').filter(Boolean).length} lines entered`}
                </div>
                <button
                  onClick={handleRunAiParser}
                  disabled={isLoading || !rawText.trim()}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs shadow-md transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles size={15} />
                  <span>{isLoading ? 'AI Analyzing Questions...' : 'Run AI Question Assistant & Extract'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: CSV / Excel Upload */}
          {activeTab === 'csv_file' && (
            <div className="space-y-4">
              <div className="p-4 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl bg-slate-50 text-center space-y-3 transition-colors">
                <Upload size={32} className="mx-auto text-blue-600" />
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">Upload CSV File with Questions</h4>
                  <p className="text-slate-500 text-[11px] mt-1">
                    Select a CSV or Excel-exported file containing your questions.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs cursor-pointer transition-colors">
                  <Upload size={14} />
                  <span>Choose CSV File</span>
                  <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            </div>
          )}

          {/* TAB 3: Download Template */}
          {activeTab === 'template' && (
            <div className="space-y-4 bg-slate-50 p-5 rounded-2xl border border-slate-200">
              <div className="flex items-start gap-3">
                <FileText size={28} className="text-blue-600 shrink-0 mt-1" />
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">Official Question Bank CSV Template</h4>
                  <p className="text-slate-600 text-[11px] mt-1 leading-relaxed">
                    Download this standardized template to enter questions in Excel, Google Sheets, or LibreOffice, then upload it back here for 100% accurate, error-free import.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white p-3 font-mono text-[10px] text-slate-700">
                <div className="font-bold text-slate-900 pb-1 border-b border-slate-200">
                  Headers: Subject, Class, Chapter, Type, Difficulty, Marks, Question Text, Sindhi/Urdu Text, Option A, Option B, Option C, Option D, Correct Answer
                </div>
                <div className="pt-1.5 text-slate-600">
                  Example: "Mathematics (حساب / رياضي)","Class 8","Chapter 3","mcq","Medium",1,"Which binary is 45?","ڏهائي 45 جو بائنري؟","101101","110101","101011","100101","101101"
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={handleDownloadTemplateFile}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                >
                  <Download size={15} />
                  <span>Download Clean CSV Template (.csv)</span>
                </button>
              </div>
            </div>
          )}

          {/* Status Message Banner */}
          {statusMessage && (
            <div className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold ${
              statusMessage.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' :
              statusMessage.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-900' :
              'bg-blue-50 border-blue-200 text-blue-900'
            }`}>
              {statusMessage.type === 'success' && <CheckCircle size={16} className="text-emerald-600 shrink-0" />}
              {statusMessage.type === 'error' && <AlertCircle size={16} className="text-rose-600 shrink-0" />}
              {statusMessage.type === 'info' && <Sparkles size={16} className="text-blue-600 shrink-0 animate-spin" />}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* PREVIEW TABLE (When questions are extracted) */}
          {previewQuestions.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 text-xs">
                    Questions Ready for Review ({previewQuestions.length} Items):
                  </span>
                  <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded text-[10px]">
                    Verified
                  </span>
                </div>
                <button
                  onClick={() => setPreviewQuestions([])}
                  className="text-slate-500 hover:text-rose-600 text-[11px] font-semibold"
                >
                  Clear All
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-xs max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-100 sticky top-0 z-10 border-b border-slate-200 font-bold text-slate-700">
                    <tr>
                      <th className="p-2 w-8">#</th>
                      <th className="p-2 w-20">Type</th>
                      <th className="p-2">Question Text (English & Sindhi)</th>
                      <th className="p-2">MCQ Options (A, B, C, D)</th>
                      <th className="p-2 w-28">Correct Answer</th>
                      <th className="p-2 w-12 text-center">Marks</th>
                      <th className="p-2 w-10 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {previewQuestions.map((q, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-2 font-mono font-bold text-slate-500">{idx + 1}</td>
                        <td className="p-2">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                            q.type === 'mcq' ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'
                          }`}>
                            {q.type}
                          </span>
                        </td>
                        <td className="p-2 space-y-1">
                          <input
                            type="text"
                            value={q.questionText}
                            onChange={(e) => handleUpdatePreviewItem(idx, 'questionText', e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1 font-semibold text-slate-900 text-xs"
                          />
                          {q.sindhiUrduText && (
                            <input
                              type="text"
                              dir="rtl"
                              value={q.sindhiUrduText}
                              onChange={(e) => handleUpdatePreviewItem(idx, 'sindhiUrduText', e.target.value)}
                              className="w-full bg-emerald-50/40 border border-emerald-200 text-emerald-900 rounded px-2 py-0.5 font-sans text-right text-[11px]"
                            />
                          )}
                          {q.tableData && (
                            <QuestionTableBlock tableData={q.tableData} variant="picker" />
                          )}
                          {(q.diagramUrl || q.diagramSvg) && (
                            <QuestionDiagramBlock
                              diagramUrl={q.diagramUrl}
                              diagramSvg={q.diagramSvg}
                              diagramCaption={q.diagramCaption}
                              variant="picker"
                            />
                          )}
                        </td>
                        <td className="p-2">
                          {q.type === 'mcq' && q.options ? (
                            <div className="grid grid-cols-2 gap-1 text-[10px]">
                              {q.options.map((opt, oIdx) => (
                                <span
                                  key={oIdx}
                                  className={`px-1.5 py-0.5 rounded border truncate ${
                                    opt === q.correctAnswer
                                      ? 'bg-emerald-100 border-emerald-300 font-bold text-emerald-900'
                                      : 'bg-slate-50 border-slate-200 text-slate-700'
                                  }`}
                                  title={opt}
                                >
                                  {String.fromCharCode(65 + oIdx)}: {opt}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">Subjective / Descriptive</span>
                          )}
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={q.correctAnswer || ''}
                            onChange={(e) => handleUpdatePreviewItem(idx, 'correctAnswer', e.target.value)}
                            className="w-full bg-emerald-50 border border-emerald-200 rounded px-2 py-1 font-bold text-emerald-800 text-[11px]"
                          />
                        </td>
                        <td className="p-2 text-center font-mono font-bold text-slate-800">
                          {q.marks}
                        </td>
                        <td className="p-2 text-center">
                          <button
                            onClick={() => handleRemovePreviewItem(idx)}
                            className="text-slate-400 hover:text-rose-600 transition-colors p-1"
                            title="Remove from import"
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

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-slate-600 text-[11px]">
            Current Bank: <strong>{currentQuestionsCount}</strong> questions • Ready to Add:{' '}
            <strong className="text-blue-600">{previewQuestions.length}</strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100 transition-colors cursor-pointer text-xs"
            >
              Cancel
            </button>
            <button
              onClick={handleFinalImport}
              disabled={previewQuestions.length === 0}
              className="flex items-center gap-2 px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all disabled:opacity-50 cursor-pointer"
            >
              {successCount !== null ? (
                <>
                  <Check size={16} />
                  <span>Imported Successfully!</span>
                </>
              ) : (
                <>
                  <CheckCircle size={16} />
                  <span>Import {previewQuestions.length} Questions into Question Bank</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
