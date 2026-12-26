import React, { useState } from 'react';
import {
  HelpCircle,
  Plus,
  Search,
  Filter,
  Trash2,
  Edit2,
  CheckCircle,
  BookOpen,
  X,
  FileText,
  Upload,
  Download,
  Sparkles,
  Calendar,
  Languages,
  Loader2,
  RefreshCw
} from 'lucide-react';
import { QuestionItem, StudentClass, QuestionType, SubjectItem } from '../types';
import { ALL_CLASSES } from '../lib/utils';
import { AiQuestionAssistantModal } from '../components/AiQuestionAssistantModal';
import {
  parseQuestionsFromCsv,
  generateQuestionBankCsvTemplate,
  generateGrandTestMultiSubjectCsvTemplate
} from '../lib/questionParser';
import {
  translateQuestionToSindhi,
  batchTranslateQuestionsToSindhi,
  isArabicOrSindhiScript
} from '../lib/questionTranslator';
import { StorageService } from '../lib/storage';
import { QuestionImportModal } from '../components/QuestionImportModal';
import { SubjectiveQuestionImportModal } from '../components/SubjectiveQuestionImportModal';
import { QuestionTableBlock, QuestionTableEditor } from '../components/QuestionTableComponents';
import { QuestionDiagramBlock, QuestionDiagramEditor } from '../components/QuestionDiagramComponents';
import { sanitizeDiagramSvg } from '../lib/questionDiagram';
import {
  resolveQuestionContent,
  tableDataToSearchText,
  normalizeTableData,
  tableDataToMarkdown
} from '../lib/questionTable';

interface QuestionBankViewProps {
  questions: QuestionItem[];
  subjects: SubjectItem[];
  onSaveQuestions: (questions: QuestionItem[]) => void;
  onNavigateToPaperGen?: () => void;
}

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  questions,
  subjects,
  onSaveQuestions,
  onNavigateToPaperGen
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>('all');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set());

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isSubjectiveImportOpen, setIsSubjectiveImportOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionItem | null>(null);
  const [isTranslatingAll, setIsTranslatingAll] = useState(false);
  const [translatingId, setTranslatingId] = useState<string | null>(null);

  const [formData, setFormData] = useState<Partial<QuestionItem>>({
    subject: 'Mathematics (حساب / رياضي)',
    targetClass: 'Class 8',
    chapter: 'Chapter 3: Number System',
    type: 'mcq',
    questionText: '',
    sindhiUrduText: '',
    tableData: undefined,
    diagramUrl: undefined,
    diagramSvg: undefined,
    diagramCaption: '',
    diagramWidthPercent: 55,
    options: ['', '', '', ''],
    correctAnswer: '',
    marks: 1,
    difficulty: 'Medium'
  });

  const availableDates = Array.from(new Set(questions.map(q => q.createdAt).filter(Boolean))).sort().reverse();

  const filteredQuestions = questions.filter(q => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      q.questionText.toLowerCase().includes(query) ||
      (q.sindhiUrduText && q.sindhiUrduText.toLowerCase().includes(query)) ||
      (q.diagramCaption && q.diagramCaption.toLowerCase().includes(query)) ||
      q.chapter.toLowerCase().includes(query) ||
      tableDataToSearchText(q.tableData).includes(query);

    const matchesSubject = selectedSubject === 'all' || q.subject === selectedSubject;
    const matchesClass = selectedClass === 'all' || q.targetClass === selectedClass;
    const matchesType = selectedType === 'all' || q.type === selectedType;
    const matchesDate = selectedDate === 'all' || q.createdAt === selectedDate;

    return matchesSearch && matchesSubject && matchesClass && matchesType && matchesDate;
  });

  const handleOpenAddModal = () => {
    setFormData({
      subject: selectedSubject !== 'all' ? selectedSubject : (subjects[0]?.name || 'Mathematics (حساب / رياضي)'),
      targetClass: selectedClass !== 'all' ? (selectedClass as StudentClass) : 'Class 8',
      chapter: 'Chapter 3: Number System',
      type: 'mcq',
      questionText: '',
      sindhiUrduText: '',
      tableData: undefined,
      diagramUrl: undefined,
      diagramSvg: undefined,
      diagramCaption: '',
      diagramWidthPercent: 55,
      options: ['', '', '', ''],
      correctAnswer: '',
      marks: 1,
      difficulty: 'Medium'
    });
    setEditingQuestion(null);
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (q: QuestionItem) => {
    const resolved = resolveQuestionContent(q);
    setFormData({
      subject: q.subject,
      targetClass: q.targetClass,
      chapter: q.chapter,
      type: q.type,
      questionText: resolved.promptText || q.questionText,
      sindhiUrduText: resolved.sindhiPromptText || q.sindhiUrduText || '',
      tableData: resolved.tableData,
      diagramUrl: q.diagramUrl,
      diagramSvg: q.diagramSvg,
      diagramCaption: q.diagramCaption || '',
      diagramWidthPercent: q.diagramWidthPercent || 55,
      options: q.options && q.options.length > 0 ? [...q.options] : ['', '', '', ''],
      correctAnswer: q.correctAnswer || '',
      marks: q.marks,
      difficulty: q.difficulty || 'Medium'
    });
    setEditingQuestion(q);
    setIsAddModalOpen(true);
  };

  const handleToggleSelectAll = () => {
    if (selectedQuestionIds.size > 0 && selectedQuestionIds.size === filteredQuestions.length) {
      setSelectedQuestionIds(new Set());
    } else {
      setSelectedQuestionIds(new Set(filteredQuestions.map(q => q.id)));
    }
  };

  const handleToggleSelectQuestion = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedQuestionIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleDeleteQuestion = (questionId: string) => {
    if (window.confirm('Are you sure you want to permanently delete this question from your Question Bank?')) {
      const updated = questions.filter(q => q.id !== questionId);
      onSaveQuestions(updated);
      setSelectedQuestionIds(prev => {
        const next = new Set(prev);
        next.delete(questionId);
        return next;
      });
    }
  };

  const handleDeleteSelectedQuestions = () => {
    if (selectedQuestionIds.size === 0) return;
    const count = selectedQuestionIds.size;
    if (window.confirm(`Are you sure you want to permanently delete ${count} selected question item${count > 1 ? 's' : ''}? They will not reappear.`)) {
      const updated = questions.filter(q => !selectedQuestionIds.has(q.id));
      onSaveQuestions(updated);
      setSelectedQuestionIds(new Set());
    }
  };

  const handleDeleteAllQuestions = () => {
    if (window.confirm('Are you sure you want to delete ALL questions currently in the Question Bank?')) {
      const empty = StorageService.deleteAllQuestions();
      onSaveQuestions(empty);
      setSelectedQuestionIds(new Set());
    }
  };

  const handleResetToStandardBank = () => {
    if (window.confirm('Reset Question Bank to default standard questions? This will restore original syllabus questions.')) {
      const defaults = StorageService.resetQuestionsToDefault();
      onSaveQuestions(defaults);
      setSelectedQuestionIds(new Set());
    }
  };

  // Auto-translate single question to Sindhi
  const handleTranslateSingleQuestion = async (q: QuestionItem, force = true) => {
    try {
      setTranslatingId(q.id);
      const sindhiText = await translateQuestionToSindhi(q, force);
      if (sindhiText) {
        const updated = questions.map(item => item.id === q.id ? { ...item, sindhiUrduText: sindhiText } : item);
        onSaveQuestions(updated);
      }
    } catch (err) {
      console.error('Translation failed:', err);
    } finally {
      setTranslatingId(null);
    }
  };

  // Batch translate all questions or filtered questions to Sindhi
  const handleBatchTranslateAllToSindhi = async (forceAll = false) => {
    const targetCount = forceAll 
      ? filteredQuestions.length 
      : filteredQuestions.filter(q => !isArabicOrSindhiScript(q.sindhiUrduText)).length;

    if (!forceAll && targetCount === 0) {
      alert('All questions in this view already have verified Sindhi translations! If you want to re-translate or improve them, click "Re-Translate All to Sindhi".');
      return;
    }

    if (forceAll && !window.confirm(`Are you sure you want to re-translate all ${filteredQuestions.length} questions into 100% complete Sindhi?`)) {
      return;
    }

    try {
      setIsTranslatingAll(true);
      const translatedBatch = await batchTranslateQuestionsToSindhi(questions, forceAll);
      onSaveQuestions(translatedBatch);
      alert(`Successfully translated and updated Sindhi text for questions!`);
    } catch (err) {
      console.error('Batch translation failed:', err);
      alert('Failed to auto-translate questions. Please check your network connection.');
    } finally {
      setIsTranslatingAll(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Subject', 'Class', 'Chapter', 'Type', 'Difficulty', 'Marks', 'Question', 'Sindhi/Urdu Text', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct Answer', 'Table Data'];
    const rows = questions.map(q => {
      const resolved = resolveQuestionContent(q);
      const tableExport = resolved.tableData ? tableDataToMarkdown(resolved.tableData) : '';
      return [
        `"${q.subject}"`,
        `"${q.targetClass}"`,
        `"${q.chapter}"`,
        `"${q.type}"`,
        `"${q.difficulty}"`,
        q.marks,
        `"${(resolved.promptText || q.questionText || '').replace(/"/g, '""')}"`,
        `"${(resolved.sindhiPromptText || q.sindhiUrduText || '').replace(/"/g, '""')}"`,
        `"${(q.options?.[0] || '').replace(/"/g, '""')}"`,
        `"${(q.options?.[1] || '').replace(/"/g, '""')}"`,
        `"${(q.options?.[2] || '').replace(/"/g, '""')}"`,
        `"${(q.options?.[3] || '').replace(/"/g, '""')}"`,
        `"${(q.correctAnswer || '').replace(/"/g, '""')}"`,
        `"${tableExport.replace(/"/g, '""')}"`
      ].join(',');
    });
    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Question_Bank_Export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadTemplate = () => {
    const csvData = generateQuestionBankCsvTemplate();
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Question_Bank_Template_${selectedClass !== 'all' ? selectedClass.replace(/\s+/g, '_') : 'Standard'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadGrandTestTemplate = () => {
    const targetCls = selectedClass !== 'all' ? (selectedClass as StudentClass) : 'Class 6';
    const csvData = generateGrandTestMultiSubjectCsvTemplate(targetCls);
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Grand_Test_Multi_Subject_Template_${targetCls.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const csvText = event.target?.result as string;
      const parsedRes = parseQuestionsFromCsv(
        csvText,
        selectedSubject !== 'all' ? selectedSubject : 'Mathematics (حساب / رياضي)',
        selectedClass !== 'all' ? (selectedClass as StudentClass) : 'Class 6',
        'Chapter 1: Whole Numbers'
      );

      if (parsedRes.questions.length > 0) {
        const sample = parsedRes.questions[0];
        const confirmMsg = `Successfully parsed ${parsedRes.questions.length} questions from CSV! \n` +
          `Example: "${sample.questionText.slice(0, 45)}..." \n` +
          `Class: ${sample.targetClass} | Subject: ${sample.subject} | Options: [${(sample.options || []).join(', ')}] \n\n` +
          `Do you want to add these questions to your Question Bank?`;
        
        if (window.confirm(confirmMsg)) {
          onSaveQuestions([...questions, ...parsedRes.questions]);
        }
      } else {
        alert(parsedRes.errors[0] || 'Could not find valid questions to import. Please use the CSV Template or AI Assistant.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleBatchAddQuestionsFromAssistant = (importedQuestions: QuestionItem[]) => {
    onSaveQuestions([...questions, ...importedQuestions]);
  };

  const handleSubmitQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTable = normalizeTableData(formData.tableData);
    const cleanSvg = formData.diagramSvg ? sanitizeDiagramSvg(formData.diagramSvg) || undefined : undefined;
    const cleanUrl = formData.diagramUrl && formData.diagramUrl.trim() ? formData.diagramUrl.trim() : undefined;
    const hasDiagram = Boolean(cleanUrl || cleanSvg);
    const primaryText =
      (formData.questionText || '').trim() ||
      (cleanedTable ? 'Match the following:' : hasDiagram ? 'Observe the diagram carefully and answer:' : '');
    if (!primaryText) {
      alert('Please enter question text or attach a table/diagram.');
      return;
    }

    if (editingQuestion) {
      const updated = questions.map(q =>
        q.id === editingQuestion.id
          ? ({
              ...q,
              ...formData,
              questionText: primaryText,
              tableData: cleanedTable,
              diagramUrl: cleanUrl,
              diagramSvg: cleanSvg,
              diagramCaption: hasDiagram ? (formData.diagramCaption?.trim() || undefined) : undefined,
              diagramWidthPercent: hasDiagram ? (formData.diagramWidthPercent || 55) : undefined
            } as QuestionItem)
          : q
      );
      onSaveQuestions(updated);
    } else {
      const newQuestion: QuestionItem = {
        id: `q-${Date.now()}`,
        subject: formData.subject || 'General Science',
        targetClass: (formData.targetClass as StudentClass) || 'Class 8',
        chapter: formData.chapter || 'General',
        type: (formData.type as QuestionType) || 'mcq',
        questionText: primaryText,
        sindhiUrduText: formData.sindhiUrduText || '',
        tableData: cleanedTable,
        diagramUrl: cleanUrl,
        diagramSvg: cleanSvg,
        diagramCaption: hasDiagram ? (formData.diagramCaption?.trim() || undefined) : undefined,
        diagramWidthPercent: hasDiagram ? (formData.diagramWidthPercent || 55) : undefined,
        options: formData.type === 'mcq' ? formData.options : undefined,
        correctAnswer: formData.correctAnswer || '',
        marks: Number(formData.marks) || 1,
        difficulty: formData.difficulty || 'Medium',
        createdAt: new Date().toISOString().split('T')[0]
      };
      onSaveQuestions([...questions, newQuestion]);
    }

    setIsAddModalOpen(false);
    setEditingQuestion(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 p-6 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <HelpCircle className="text-blue-600" size={22} />
            Institutional Question Bank & Item Repository
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Curriculum-aligned question items (MCQs, Short, Long, English &amp; Sindhi سنڌي) for automatic paper generation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Auto Translate to Sindhi */}
          <div className="inline-flex rounded-lg shadow-xs">
            <button
              onClick={() => handleBatchTranslateAllToSindhi(false)}
              disabled={isTranslatingAll}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-l-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs transition-colors cursor-pointer border-r border-emerald-700"
              title="Auto-translate missing English questions into authentic Sindhi"
            >
              {isTranslatingAll ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Languages size={15} className="text-emerald-200" />
              )}
              <span>{isTranslatingAll ? 'Translating...' : 'Auto-Translate (سنڌي ترجمو)'}</span>
            </button>
            <button
              onClick={() => handleBatchTranslateAllToSindhi(true)}
              disabled={isTranslatingAll}
              className="px-2.5 py-2 rounded-r-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-medium text-[11px] transition-colors cursor-pointer"
              title="Re-translate / Fix All Questions to 100% Complete Sindhi"
            >
              <RefreshCw size={13} className={isTranslatingAll ? "animate-spin" : ""} />
            </button>
          </div>

          <button
            onClick={() => setIsAiAssistantOpen(true)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
            title="AI Question Assistant - Extract and import from raw text, WhatsApp, or exam papers"
          >
            <Sparkles size={15} className="text-amber-300 animate-pulse" />
            <span>AI Assistant & Importer</span>
          </button>

          <button
            onClick={() => setIsImportModalOpen(true)}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs cursor-pointer transition-colors border border-emerald-300"
            title="Open Interactive CSV / Excel Import Dialog with Template"
          >
            <Upload size={14} />
            <span>Import CSV (امپورٽ)</span>
          </button>

          <button
            onClick={() => setIsSubjectiveImportOpen(true)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs cursor-pointer transition-colors border border-amber-300 shadow-2xs"
            title="Import Subjective Questions (Short & Long / Descriptive) for Subject Papers"
          >
            <BookOpen size={14} className="text-amber-700" />
            <span>Import Subjective Qs (سبجيڪٽو امپورٽ)</span>
          </button>

          <button
            onClick={handleDownloadGrandTestTemplate}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer transition-colors shadow-xs"
            title="Download Multi-Subject Grand Test CSV Template"
          >
            <Download size={14} />
            <span>Grand Test Template (CSV)</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs transition-colors border border-indigo-200"
          >
            <Download size={14} />
            <span className="hidden sm:inline">Export</span>
          </button>

          <button
            onClick={handleDeleteAllQuestions}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs transition-colors border border-rose-200"
            title="Delete all questions currently in the question bank"
          >
            <Trash2 size={14} />
            <span className="hidden sm:inline">Delete All</span>
          </button>

          <button
            onClick={handleOpenAddModal}
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors"
          >
            <Plus size={16} />
            <span>Add Question</span>
          </button>
        </div>
      </div>

      {/* Floating / Top Bulk Action Bar */}
      {selectedQuestionIds.size > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md animate-in fade-in sticky top-2 z-20">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-rose-600 text-white font-black flex items-center justify-center text-xs shadow-xs">
              {selectedQuestionIds.size}
            </span>
            <div>
              <span className="font-bold text-slate-900 block text-xs">
                {selectedQuestionIds.size} Question Item{selectedQuestionIds.size > 1 ? 's' : ''} Selected
              </span>
              <span className="text-[10px] text-rose-700 font-medium">
                Click delete to batch remove selected questions from the question bank repository.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedQuestionIds(new Set())}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold transition-colors cursor-pointer text-xs"
            >
              Deselect All
            </button>
            <button
              onClick={handleDeleteSelectedQuestions}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer text-xs"
            >
              <Trash2 size={14} />
              <span>Delete Selected ({selectedQuestionIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex-1 w-full relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions or keywords..."
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg pl-9 pr-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="w-full md:w-44">
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Subjects</option>
            {subjects.map(s => (
              <option key={s.id} value={s.name}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="w-full md:w-36">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Classes</option>
            {ALL_CLASSES.map(cls => (
              <option key={cls} value={cls}>{cls}</option>
            ))}
          </select>
        </div>

        <div className="w-full md:w-44">
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Question Types</option>
            <option value="mcq">Section A: MCQs (Multiple Choice)</option>
            <option value="short">Section B: Short Answer</option>
            <option value="long">Section C: Long Essay / Descriptive</option>
          </select>
        </div>

        <div className="w-full md:w-36">
          <select
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Dates</option>
            {availableDates.map(date => (
              <option key={date} value={date}>{date}</option>
            ))}
          </select>
        </div>

        {filteredQuestions.length > 0 && (
          <button
            onClick={handleToggleSelectAll}
            className="w-full md:w-auto shrink-0 px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition-colors cursor-pointer"
          >
            {selectedQuestionIds.size > 0 && selectedQuestionIds.size === filteredQuestions.length
              ? 'Deselect All'
              : `Select All (${filteredQuestions.length})`}
          </button>
        )}
      </div>

      {/* Questions List */}
      <div className="space-y-3">
        {filteredQuestions.length === 0 ? (
          <div className="p-12 text-center bg-white border border-slate-200 rounded-xl text-slate-400 font-medium">
            No questions found matching your criteria. Click "Add New Question Item" to add questions.
          </div>
        ) : (
          filteredQuestions.map((q, index) => {
            const isSelected = selectedQuestionIds.has(q.id);
            return (
            <div
              key={q.id}
              className={`border rounded-xl p-4.5 shadow-xs text-xs space-y-2.5 transition-all ${
                isSelected ? 'bg-rose-50/50 border-rose-300 ring-2 ring-rose-200' : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) => handleToggleSelectQuestion(q.id, e as any)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                  />
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                    q.type === 'mcq' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                    q.type === 'short' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                    'bg-purple-50 text-purple-700 border border-purple-200'
                  }`}>
                    {q.type === 'mcq' ? 'Section A: MCQ' : q.type === 'short' ? 'Section B: Short' : 'Section C: Long'}
                  </span>
                  <span className="font-semibold text-slate-900">{q.subject}</span>
                  <span className="text-slate-300">•</span>
                  <span className="text-blue-600 font-bold">{q.targetClass}</span>
                  <span className="text-slate-300">•</span>
                  <span className="text-slate-500">{q.chapter}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    {q.marks} Mark{q.marks > 1 ? 's' : ''}
                  </span>
                  <button
                    onClick={() => handleOpenEditModal(q)}
                    className="flex items-center gap-1 px-2.5 py-1 text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                    title="Edit Question & Options"
                  >
                    <Edit2 size={13} />
                    <span>Edit (ترميم)</span>
                  </button>
                  <button
                    onClick={() => handleDeleteQuestion(q.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Delete Question"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {/* Question Text & Table */}
              {(() => {
                const { promptText, sindhiPromptText, tableData } = resolveQuestionContent(q);
                return (
                  <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-100 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-slate-900 text-sm leading-relaxed whitespace-pre-line">
                        <span className="text-blue-600 font-bold mr-1.5">Q{index + 1}.</span> {promptText}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleOpenEditModal(q)}
                          className="text-slate-400 hover:text-blue-600 p-1 rounded hover:bg-blue-50 transition-colors cursor-pointer"
                          title="Quick edit this question"
                        >
                          <Edit2 size={13} />
                        </button>
                        {!isArabicOrSindhiScript(sindhiPromptText || q.sindhiUrduText) && (
                          <button
                            onClick={() => handleTranslateSingleQuestion(q)}
                            disabled={translatingId === q.id}
                            className="flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[11px] font-bold transition-colors cursor-pointer"
                            title="Translate to Sindhi"
                          >
                            {translatingId === q.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Languages size={12} />
                            )}
                            <span>{translatingId === q.id ? 'Translating...' : 'سنڌي ترجمو'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isArabicOrSindhiScript(sindhiPromptText) ? (
                      <div className="pt-1.5 border-t border-slate-200/60 flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] uppercase font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                            سنڌي (Sindhi)
                          </span>
                          <button
                            onClick={() => handleTranslateSingleQuestion(q, true)}
                            disabled={translatingId === q.id}
                            className="text-slate-400 hover:text-emerald-700 p-0.5 rounded transition-colors cursor-pointer"
                            title="Re-translate / Refresh this Sindhi translation"
                          >
                            <RefreshCw size={11} className={translatingId === q.id ? "animate-spin text-emerald-600" : ""} />
                          </button>
                        </div>
                        <p className="text-sm text-emerald-950 font-bold text-right leading-relaxed flex-1 font-sans whitespace-pre-line" dir="rtl">
                          {sindhiPromptText}
                        </p>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 italic flex items-center justify-between">
                        <span>No verified Sindhi translation. Click "سنڌي ترجمو" to auto-translate.</span>
                      </div>
                    )}

                    {tableData && (
                      <div className="pt-1">
                        <QuestionTableBlock tableData={tableData} variant="bank" />
                      </div>
                    )}

                    {(q.diagramUrl || q.diagramSvg) && (
                      <div className="pt-1">
                        <QuestionDiagramBlock
                          diagramUrl={q.diagramUrl}
                          diagramSvg={q.diagramSvg}
                          diagramCaption={q.diagramCaption}
                          diagramWidthPercent={q.diagramWidthPercent}
                          variant="bank"
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* MCQ Options with click to edit */}
              {q.type === 'mcq' && q.options && (
                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">MCQ Options:</span>
                    <button
                      onClick={() => handleOpenEditModal(q)}
                      className="text-[11px] text-blue-600 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 size={11} />
                      <span>Edit Options</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {q.options.map((opt, i) => {
                      const isCorrect = opt === q.correctAnswer;
                      return (
                        <div
                          key={i}
                          onClick={() => handleOpenEditModal(q)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                            isCorrect
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold shadow-2xs'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                          title="Click to edit options"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className={`w-4 h-4 rounded-full flex items-center justify-center font-mono text-[9px] shrink-0 font-bold ${
                              isCorrect ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                            }`}>
                              {String.fromCharCode(65 + i)}
                            </span>
                            <span className="break-words truncate">{opt || `(Option ${String.fromCharCode(65 + i)} empty)`}</span>
                          </div>
                          {isCorrect && (
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.2 rounded shrink-0">
                              ✓ Correct
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {q.type !== 'mcq' && q.correctAnswer && q.correctAnswer.trim() !== '' && (
                <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg px-3 py-2 text-[11px] text-amber-950">
                  <span className="font-bold text-amber-800 uppercase text-[10px] mr-1.5">Model Answer / Key Points:</span>
                  <span>{q.correctAnswer}</span>
                </div>
              )}
            </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Question Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4 text-xs animate-in zoom-in-95 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 flex items-center gap-2">
                {editingQuestion ? (
                  <>
                    <Edit2 size={18} className="text-blue-600" />
                    <span>Edit Question &amp; Options (سوال ۽ آپشنز ۾ ترميم)</span>
                  </>
                ) : (
                  <>
                    <HelpCircle size={18} className="text-blue-600" />
                    <span>Add Question to Repository (نئون سوال شامل ڪريو)</span>
                  </>
                )}
              </h3>
              <button
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingQuestion(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitQuestion} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Subject (مضمون):</label>
                  <select
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
                  >
                    {subjects.map(s => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Target Class (ڪلاس):</label>
                  <select
                    value={formData.targetClass}
                    onChange={(e) => setFormData({ ...formData, targetClass: e.target.value as StudentClass })}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold focus:ring-2 focus:ring-blue-500"
                  >
                    {ALL_CLASSES.map(cls => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Question Type (قسم):</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value as QuestionType })}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-semibold focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="mcq">MCQ (Multiple Choice Questions)</option>
                    <option value="short">Section B: Short Question</option>
                    <option value="long">Section C: Long / Essay</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Marks (مارڪس):</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.marks}
                    onChange={(e) => setFormData({ ...formData, marks: parseInt(e.target.value, 10) || 1 })}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Chapter / Unit (سبق):</label>
                  <input
                    type="text"
                    value={formData.chapter}
                    onChange={(e) => setFormData({ ...formData, chapter: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Question Text (English):</label>
                <textarea
                  rows={2}
                  placeholder="Enter the complete question text..."
                  value={formData.questionText}
                  onChange={(e) => setFormData({ ...formData, questionText: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-semibold">Sindhi Translation (سنڌي ۾ سوال):</label>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!formData.questionText) {
                        alert('Please enter English question text first.');
                        return;
                      }
                      try {
                        const sindhi = await translateQuestionToSindhi({
                          id: 'temp',
                          questionText: formData.questionText || '',
                          subject: formData.subject || '',
                          targetClass: (formData.targetClass as StudentClass) || 'Class 6',
                          chapter: formData.chapter || '',
                          type: (formData.type as QuestionType) || 'mcq',
                          marks: formData.marks || 1,
                          difficulty: formData.difficulty || 'Easy'
                        });
                        if (sindhi) {
                          setFormData(prev => ({ ...prev, sindhiUrduText: sindhi }));
                        }
                      } catch (e) {
                        console.error(e);
                      }
                    }}
                    className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded cursor-pointer transition-colors"
                  >
                    <Languages size={12} />
                    <span>Auto-Translate (خودڪار سنڌي ترجمو)</span>
                  </button>
                </div>
                <textarea
                  rows={2}
                  dir="rtl"
                  placeholder="سوال سنڌي ۾ لکو يا خودڪار ترجمو بٽڻ دٻايو..."
                  value={formData.sindhiUrduText}
                  onChange={(e) => setFormData({ ...formData, sindhiUrduText: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-sans text-right focus:ring-2 focus:ring-blue-500 text-sm font-semibold"
                />
              </div>

              {/* Optional Question Table Builder (e.g. Match the Words / Columns) */}
              <QuestionTableEditor
                tableData={formData.tableData}
                onChange={(nextTable) => setFormData({ ...formData, tableData: nextTable })}
              />

              {/* Optional Science / Math Diagram Attachment */}
              <QuestionDiagramEditor
                diagramUrl={formData.diagramUrl}
                diagramSvg={formData.diagramSvg}
                diagramCaption={formData.diagramCaption}
                diagramWidthPercent={formData.diagramWidthPercent}
                onChange={(diag) => setFormData({ ...formData, ...diag })}
              />

              {formData.type === 'mcq' && (
                <div className="space-y-3 pt-3 border-t border-slate-200 bg-slate-50/70 p-3.5 rounded-xl border">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-slate-900 font-bold text-xs">MCQ Options (چار اختيارات):</label>
                      <span className="text-[10px] text-slate-500">Edit option text and click "Set Correct" button to designate the right answer.</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {['A', 'B', 'C', 'D'].map((letter, idx) => {
                      const optVal = formData.options?.[idx] || '';
                      const isCorrect = optVal.trim() !== '' && formData.correctAnswer === optVal;

                      return (
                        <div key={letter} className={`flex items-center gap-2 p-2 rounded-lg border transition-all ${
                          isCorrect ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-200' : 'bg-white border-slate-200'
                        }`}>
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                            isCorrect ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {letter}
                          </span>

                          <input
                            type="text"
                            placeholder={`Option ${letter} text`}
                            value={optVal}
                            onChange={(e) => {
                              const newOpts = [...(formData.options || ['', '', '', ''])];
                              const oldVal = newOpts[idx];
                              newOpts[idx] = e.target.value;
                              
                              // If this was the correct answer, update correct answer string as well
                              const updatedCorrect = formData.correctAnswer === oldVal ? e.target.value : formData.correctAnswer;
                              setFormData({ ...formData, options: newOpts, correctAnswer: updatedCorrect });
                            }}
                            className="flex-1 bg-transparent border-0 px-2 py-1 text-xs text-slate-900 font-medium focus:outline-none focus:ring-0"
                          />

                          <button
                            type="button"
                            onClick={() => {
                              if (!optVal.trim()) {
                                alert(`Please enter text for Option ${letter} first.`);
                                return;
                              }
                              setFormData(prev => ({ ...prev, correctAnswer: optVal }));
                            }}
                            className={`shrink-0 px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                              isCorrect
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800 border border-slate-200'
                            }`}
                            title="Set as correct answer"
                          >
                            <CheckCircle size={12} className={isCorrect ? 'text-white' : 'text-slate-400'} />
                            <span>{isCorrect ? '✓ Correct Answer (صحيح)' : 'Set Correct'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-slate-700 font-bold text-xs shrink-0">
                      Designated Correct Answer:
                    </label>
                    <div className="flex-1 flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Click 'Set Correct' on option above or type exact text"
                        value={formData.correctAnswer || ''}
                        onChange={(e) => setFormData({ ...formData, correctAnswer: e.target.value })}
                        className="w-full bg-white border border-emerald-300 text-emerald-800 rounded-lg px-3 py-1.5 font-bold text-xs focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {formData.type !== 'mcq' && (
                <div className="pt-2 border-t border-slate-200">
                  <label className="block text-slate-700 font-semibold mb-1">
                    Model Answer / Key Marking Points (Optional - مثالي جواب):
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Optional key points or model answer for reference..."
                    value={formData.correctAnswer || ''}
                    onChange={(e) => setFormData({ ...formData, correctAnswer: e.target.value })}
                    className="w-full bg-amber-50/50 border border-amber-200 text-slate-900 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setEditingQuestion(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                >
                  Cancel (رد ڪريو)
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle size={15} />
                  <span>{editingQuestion ? 'Update Question in Bank (محفوظ ڪريو)' : 'Save to Question Bank'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* AI Question Assistant & Smart Importer Modal */}
      <AiQuestionAssistantModal
        isOpen={isAiAssistantOpen}
        onClose={() => setIsAiAssistantOpen(false)}
        subjects={subjects}
        currentQuestionsCount={questions.length}
        onImportQuestions={handleBatchAddQuestionsFromAssistant}
      />

      {/* CSV / Excel Question Import Modal */}
      <QuestionImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        subjects={subjects}
        defaultClass={selectedClass !== 'all' ? (selectedClass as StudentClass) : 'Class 6'}
        defaultSubject={selectedSubject !== 'all' ? selectedSubject : (subjects[0]?.name || 'General Science (سائنس)')}
        onImportQuestions={(newQs) => onSaveQuestions([...questions, ...newQs])}
      />

      {/* Subjective Questions Import Modal (For Subject Papers) */}
      <SubjectiveQuestionImportModal
        isOpen={isSubjectiveImportOpen}
        onClose={() => setIsSubjectiveImportOpen(false)}
        subjects={subjects}
        defaultClass={selectedClass !== 'all' ? (selectedClass as StudentClass) : 'Class 8'}
        defaultSubject={selectedSubject !== 'all' ? selectedSubject : (subjects[0]?.name || 'General Science (سائنس)')}
        onImportQuestions={(newQs) => onSaveQuestions([...questions, ...newQs])}
        onNavigateToPaperGen={onNavigateToPaperGen}
      />
    </div>
  );
};
