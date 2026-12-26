import React, { useState, useEffect } from 'react';
import {
  Edit3,
  Trash2,
  CheckCircle2,
  X,
  Languages,
  Sparkles,
  HelpCircle
} from 'lucide-react';
import { QuestionItem } from '../types';
import { QuestionTableEditor } from './QuestionTableComponents';
import { resolveQuestionContent, normalizeTableData } from '../lib/questionTable';
import { QuestionDiagramEditor } from './QuestionDiagramComponents';
import { sanitizeDiagramSvg } from '../lib/questionDiagram';

interface InPreviewQuestionEditorModalProps {
  isOpen: boolean;
  question: QuestionItem | null;
  questionIndex?: number;
  onClose: () => void;
  onSaveQuestion: (updatedQuestion: QuestionItem, updateBank: boolean) => void;
  onRemoveQuestion: (questionId: string) => void;
}

export const InPreviewQuestionEditorModal: React.FC<InPreviewQuestionEditorModalProps> = ({
  isOpen,
  question,
  questionIndex,
  onClose,
  onSaveQuestion,
  onRemoveQuestion
}) => {
  const [formData, setFormData] = useState<QuestionItem | null>(null);
  const [alsoUpdateBank, setAlsoUpdateBank] = useState<boolean>(true);

  useEffect(() => {
    if (question) {
      const resolved = resolveQuestionContent(question);
      setFormData({
        ...question,
        questionText: resolved.promptText || question.questionText,
        sindhiUrduText: resolved.sindhiPromptText || question.sindhiUrduText || '',
        tableData: resolved.tableData,
        diagramUrl: question.diagramUrl,
        diagramSvg: question.diagramSvg,
        diagramCaption: question.diagramCaption || '',
        diagramWidthPercent: question.diagramWidthPercent || 55,
        options: question.options ? [...question.options] : ['', '', '', '']
      });
    }
  }, [question]);

  if (!isOpen || !formData) return null;

  const handleOptionChange = (index: number, val: string) => {
    const nextOpts = [...(formData.options || ['', '', '', ''])];
    nextOpts[index] = val;
    setFormData({ ...formData, options: nextOpts });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTable = normalizeTableData(formData.tableData);
    const cleanSvg = formData.diagramSvg ? sanitizeDiagramSvg(formData.diagramSvg) || undefined : undefined;
    const cleanUrl = formData.diagramUrl && formData.diagramUrl.trim() ? formData.diagramUrl.trim() : undefined;
    const hasDiagram = Boolean(cleanUrl || cleanSvg);
    const primaryText =
      formData.questionText.trim() ||
      (cleanedTable ? 'Match the following:' : hasDiagram ? 'Observe the diagram carefully and answer:' : '');
    if (!primaryText) {
      alert('Please enter question text or attach a table/diagram.');
      return;
    }

    onSaveQuestion(
      {
        ...formData,
        questionText: primaryText,
        tableData: cleanedTable,
        diagramUrl: cleanUrl,
        diagramSvg: cleanSvg,
        diagramCaption: hasDiagram ? (formData.diagramCaption?.trim() || undefined) : undefined,
        diagramWidthPercent: hasDiagram ? (formData.diagramWidthPercent || 55) : undefined
      },
      alsoUpdateBank
    );
    onClose();
  };

  const handleRemove = () => {
    if (confirm('Are you sure you want to remove this question from the current exam paper?')) {
      onRemoveQuestion(formData.id);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600/40 border border-blue-400/30 flex items-center justify-center text-blue-300">
              <Edit3 size={17} />
            </div>
            <div>
              <h3 className="text-base font-bold">
                Edit Question {questionIndex !== undefined ? `#${questionIndex + 1}` : ''} on Exam Paper
              </h3>
              <p className="text-xs text-slate-300">
                {formData.subject} • {formData.targetClass} • {formData.chapter}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {/* Question Text (English) */}
          <div className="space-y-1">
            <label className="block font-bold text-slate-800">
              Question Text (English):
            </label>
            <textarea
              value={formData.questionText}
              onChange={(e) => setFormData({ ...formData, questionText: e.target.value })}
              rows={2}
              className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-medium focus:bg-white focus:ring-2 focus:ring-blue-500"
              placeholder="e.g. Which of the following is an input device?"
            />
          </div>

          {/* Sindhi / Urdu Translation */}
          <div className="space-y-1">
            <label className="block font-bold text-emerald-950 flex items-center justify-between">
              <span>Sindhi / Urdu Text (سنڌي ترجمو):</span>
              <span className="text-[10px] text-slate-500 font-normal">Optional</span>
            </label>
            <textarea
              value={formData.sindhiUrduText || ''}
              onChange={(e) => setFormData({ ...formData, sindhiUrduText: e.target.value })}
              rows={2}
              dir="rtl"
              className="w-full p-2.5 bg-emerald-50/50 border border-emerald-300 rounded-lg text-emerald-950 font-sans font-bold text-right focus:bg-white focus:ring-2 focus:ring-emerald-500 text-sm"
              placeholder="مثال: هيٺين مان ڪهڙو ان پُٽ ڊوائيس آهي؟"
            />
          </div>

          {/* Question Table Editor (Match the Words / Columns) */}
          <QuestionTableEditor
            tableData={formData.tableData}
            onChange={(nextTable) => setFormData({ ...formData, tableData: nextTable })}
          />

          {/* Question Diagram Editor (Science / Math Figures) */}
          <QuestionDiagramEditor
            diagramUrl={formData.diagramUrl}
            diagramSvg={formData.diagramSvg}
            diagramCaption={formData.diagramCaption}
            diagramWidthPercent={formData.diagramWidthPercent}
            onChange={(diag) => setFormData({ ...formData, ...diag })}
          />

          {/* MCQ Options (If MCQ) */}
          {formData.type === 'mcq' && (
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <label className="block font-bold text-slate-800">
                MCQ Options (A, B, C, D):
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {['A', 'B', 'C', 'D'].map((label, idx) => (
                  <div key={label} className="flex items-center gap-1.5">
                    <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-800 font-bold flex items-center justify-center shrink-0">
                      {label}
                    </span>
                    <input
                      type="text"
                      value={formData.options?.[idx] || ''}
                      onChange={(e) => handleOptionChange(idx, e.target.value)}
                      className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500"
                      placeholder={`Option ${label}`}
                    />
                  </div>
                ))}
              </div>

              {/* Correct Answer Selector */}
              <div className="pt-2">
                <label className="block font-bold text-slate-800 mb-1">
                  Correct Answer (صحيح جواب):
                </label>
                <div className="flex flex-wrap gap-2">
                  {(formData.options || []).filter(Boolean).map((opt, i) => {
                    const isSelected = formData.correctAnswer === opt;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setFormData({ ...formData, correctAnswer: opt })}
                        className={`px-3 py-1 rounded-lg border font-bold text-xs transition-colors ${
                          isSelected
                            ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        ({String.fromCharCode(65 + i)}) {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Marks & Chapter */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Marks:</label>
              <input
                type="number"
                min={1}
                max={50}
                value={formData.marks}
                onChange={(e) => setFormData({ ...formData, marks: Number(e.target.value) || 1 })}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Chapter / Unit:</label>
              <input
                type="text"
                value={formData.chapter}
                onChange={(e) => setFormData({ ...formData, chapter: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
              />
            </div>
          </div>

          {/* Bank Sync Checkbox */}
          <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl flex items-center gap-2">
            <input
              type="checkbox"
              id="sync-bank-check"
              checked={alsoUpdateBank}
              onChange={(e) => setAlsoUpdateBank(e.target.checked)}
              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="sync-bank-check" className="font-semibold text-blue-900 cursor-pointer">
              Also permanently update this question in the Question Bank
            </label>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={handleRemove}
              className="flex items-center gap-1 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg border border-rose-200 transition-colors cursor-pointer"
            >
              <Trash2 size={15} />
              <span>Remove from Paper</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-lg border border-slate-300 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <CheckCircle2 size={16} />
                <span>Save Changes on Paper</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
