import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileCode,
  Printer,
  Sparkles,
  RefreshCw,
  Sliders,
  CheckCircle2,
  BookOpen,
  School,
  Settings,
  Layers,
  FileText,
  Plus,
  CheckSquare,
  Square,
  X,
  Search,
  Filter,
  AlertCircle,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Eye,
  KeyRound,
  Trash2,
  ListFilter,
  HelpCircle,
  Languages,
  Archive,
  Upload,
  Download,
  Edit3,
  Award,
  Library,
  Zap,
  Check,
  Copy,
  Scissors,
  ScanLine
} from 'lucide-react';
import {
  QuestionItem,
  StudentClass,
  ExamTerm,
  SubjectItem,
  InstitutionalSettings,
  QuestionType,
  DigitalArchiveEntry
} from '../types';
import { CLOUD_CONFIG_UPDATED_EVENT, syncSharedConfigDoc } from '../lib/firestoreSync';
import { ALL_CLASSES, ALL_TERMS, triggerPrint } from '../lib/utils';
import { createArchiveEntry } from '../lib/archiveService';
import { SchoolLogo } from '../components/SchoolLogo';
import { SchoolHeader } from '../components/SchoolHeader';
import {
  isArabicOrSindhiScript,
  batchTranslateQuestionsToSindhi,
  translateQuestionToSindhi
} from '../lib/questionTranslator';
import { QuestionImportModal } from '../components/QuestionImportModal';
import { SubjectiveQuestionImportModal } from '../components/SubjectiveQuestionImportModal';
import { InPreviewQuestionEditorModal } from '../components/InPreviewQuestionEditorModal';
import { QuestionTableBlock, QuestionTableEditor } from '../components/QuestionTableComponents';
import { QuestionDiagramBlock, QuestionDiagramEditor } from '../components/QuestionDiagramComponents';
import { sanitizeDiagramSvg } from '../lib/questionDiagram';
import {
  resolveQuestionContent,
  tableDataToSearchText,
  normalizeTableData
} from '../lib/questionTable';
import {
  generateQuestionBankCsvTemplate,
  generateGrandTestMultiSubjectCsvTemplate,
  normalizeClass
} from '../lib/questionParser';

export interface GrandTestSubjectConfig {
  id: string;
  name: string;
  sindhiName: string;
  selected: boolean;
  selectedChapters: string[]; // ['all'] or specific chapter names
  mcqCount: number;
  marksPerMcq: number;
  selectedQuestionIds: string[];
}

const DEFAULT_GRAND_TEST_SUBJECTS: GrandTestSubjectConfig[] = [
  {
    id: 'english',
    name: 'English Language',
    sindhiName: 'انگريزي (English)',
    selected: true,
    selectedChapters: ['all'],
    mcqCount: 10,
    marksPerMcq: 1,
    selectedQuestionIds: []
  },
  {
    id: 'sindhi',
    name: 'Sindhi (سنڌي سليس)',
    sindhiName: 'سنڌي سليس (Sindhi)',
    selected: true,
    selectedChapters: ['all'],
    mcqCount: 10,
    marksPerMcq: 1,
    selectedQuestionIds: []
  },
  {
    id: 'urdu',
    name: 'Urdu (اردو سليس)',
    sindhiName: 'اردو سليس (Urdu)',
    selected: true,
    selectedChapters: ['all'],
    mcqCount: 10,
    marksPerMcq: 1,
    selectedQuestionIds: []
  },
  {
    id: 'islamiyat',
    name: 'Islamiyat / Ethics (اسلاميات)',
    sindhiName: 'اسلاميات / اخلاقيات',
    selected: true,
    selectedChapters: ['all'],
    mcqCount: 10,
    marksPerMcq: 1,
    selectedQuestionIds: []
  },
  {
    id: 'math',
    name: 'Mathematics (حساب / رياضي)',
    sindhiName: 'رياضي / حساب (Mathematics)',
    selected: true,
    selectedChapters: ['all'],
    mcqCount: 10,
    marksPerMcq: 1,
    selectedQuestionIds: []
  },
  {
    id: 'science',
    name: 'General Science (سائنس)',
    sindhiName: 'جنرل سائنس (General Science)',
    selected: true,
    selectedChapters: ['all'],
    mcqCount: 10,
    marksPerMcq: 1,
    selectedQuestionIds: []
  },
  {
    id: 'computer',
    name: 'Computer Education (ڪمپيوٽر)',
    sindhiName: 'ڪمپيوٽر ايڊيوڪيشن (Computer Science)',
    selected: true,
    selectedChapters: ['all'],
    mcqCount: 10,
    marksPerMcq: 1,
    selectedQuestionIds: []
  },
  {
    id: 'general_knowledge',
    name: 'General Knowledge (معلومات عامہ)',
    sindhiName: 'جنرل ناليج / معلومات عامه (General Knowledge)',
    selected: true,
    selectedChapters: ['all'],
    mcqCount: 10,
    marksPerMcq: 1,
    selectedQuestionIds: []
  },
  {
    id: 'computer_education',
    name: 'Computer Education (ڪمپيوٽر)',
    sindhiName: 'ڪمپيوٽر سائنس / تعليم (Computer)',
    selected: true,
    selectedChapters: ['all'],
    mcqCount: 10,
    marksPerMcq: 1,
    selectedQuestionIds: []
  }
];

interface PaperGeneratorViewProps {
  questions: QuestionItem[];
  subjects: SubjectItem[];
  settings: InstitutionalSettings;
  onNavigateToQuestionBank?: () => void;
  onSaveQuestions?: (questions: QuestionItem[]) => void;
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entries: DigitalArchiveEntry | DigitalArchiveEntry[]) => void;
}

export const PaperGeneratorView: React.FC<PaperGeneratorViewProps> = ({
  questions,
  subjects,
  settings,
  onNavigateToQuestionBank,
  onSaveQuestions,
  archive = [],
  onSaveArchive,
  onAutoArchive
}) => {
  // ==========================================
  // TOP GENERATOR MODE SWITCHER
  // ==========================================
  const [generatorMode, setGeneratorMode] = useState<'single_subject' | 'grand_test'>('single_subject');

  // ==========================================
  // SINGLE SUBJECT MODE STATE
  // ==========================================
  const [selectedSubject, setSelectedSubject] = useState<string>('General Science (سائنس)');
  const [selectedClass, setSelectedClass] = useState<StudentClass>('Class 8');
  const [classScope, setClassScope] = useState<'specific' | 'all_classes'>('specific');
  const [selectedChapter, setSelectedChapter] = useState<string>('all');
  const [selectedTerm, setSelectedTerm] = useState<string>('Class MCQs Test');
  const [timeAllowed, setTimeAllowed] = useState<string>('1 Hour');
  const [paperDate, setPaperDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [showPaperDate, setShowPaperDate] = useState<boolean>(true);
  const [totalMarks, setTotalMarks] = useState<number>(100);
  const [archiveToast, setArchiveToast] = useState<string | null>(null);

  const formatPaperDateDisplay = (isoDate: string) => {
    if (!isoDate) return '';
    const parts = isoDate.split('-');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return isoDate;
  };

  // Configuration for single subject sections
  const [paperFormat, setPaperFormat] = useState<'full' | 'mcq_only' | 'subjective_only'>('mcq_only');
  const [includeBilingual, setIncludeBilingual] = useState<boolean>(true);
  const [showWatermark, setShowWatermark] = useState<boolean>(true);
  const [showAnswerKey, setShowAnswerKey] = useState<boolean>(false);

  // Manual Layout & Formatting Controls for A4 Printing
  const [fontSize, setFontSize] = useState<'7pt' | '8pt' | '9pt' | '10pt'>('8pt');
  const [mcqColumns, setMcqColumns] = useState<number>(2); // 1, 2, 3, or 4 columns (Default: 2 Columns)
  const [mcqOrderFlow, setMcqOrderFlow] = useState<'down_columns' | 'across_rows'>('down_columns');
  const [mcqGap, setMcqGap] = useState<'ultra_compact' | 'compact' | 'normal' | 'relaxed'>('compact');
  const [pageFlowMode, setPageFlowMode] = useState<'natural' | 'forced_split'>('natural');
  const [optionsLayout, setOptionsLayout] = useState<'auto' | 'single_row' | 'two_columns' | 'stacked'>('single_row');

  // Selected Question IDs (Single Subject)
  const [selectedMcqIds, setSelectedMcqIds] = useState<string[]>([]);
  const [selectedShortIds, setSelectedShortIds] = useState<string[]>([]);
  const [selectedLongIds, setSelectedLongIds] = useState<string[]>([]);

  // Subjective Questions Attempt Choice & Custom Instruction State
  const [shortAttemptMode, setShortAttemptMode] = useState<'all' | 'choice'>('choice');
  const [shortAttemptCount, setShortAttemptCount] = useState<number>(5);
  const [shortCustomInstruction, setShortCustomInstruction] = useState<string>('');
  const [shortCustomInstructionSindhi, setShortCustomInstructionSindhi] = useState<string>('');
  const [isEditingShortInstruction, setIsEditingShortInstruction] = useState<boolean>(false);

  const [longAttemptMode, setLongAttemptMode] = useState<'all' | 'choice'>('choice');
  const [longAttemptCount, setLongAttemptCount] = useState<number>(2);
  const [longCustomInstruction, setLongCustomInstruction] = useState<string>('');
  const [longCustomInstructionSindhi, setLongCustomInstructionSindhi] = useState<string>('');
  const [isEditingLongInstruction, setIsEditingLongInstruction] = useState<boolean>(false);

  // Subjective Picker Active Tab
  const [subjectivePickerTab, setSubjectivePickerTab] = useState<'short' | 'long'>('short');

  // Subjective 2-on-1 Page Copy Mode (2 identical subjective papers fitted on 1 A4 page)
  const [subjectiveTwoPerPage, setSubjectiveTwoPerPage] = useState<boolean>(false);
  const [subjectiveTwoUpOrientation, setSubjectiveTwoUpOrientation] = useState<'vertical_stack' | 'side_by_side'>('vertical_stack');
  const [subjectiveTwoUpScale, setSubjectiveTwoUpScale] = useState<'1' | '0.92' | '0.84' | '0.76'>('1');

  // ==========================================
  // GRAND TEST MODE STATE
  // ==========================================
  const [grandTestClass, setGrandTestClass] = useState<StudentClass>('Class 6');
  const [grandTestTitle, setGrandTestTitle] = useState<string>('Class 6 Comprehensive Grand Test (گرينڊ ٽيسٽ)');
  const [grandTestTime, setGrandTestTime] = useState<string>('2 Hours');
  const [grandTestDate, setGrandTestDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [grandTestSubjects, setGrandTestSubjects] = useState<GrandTestSubjectConfig[]>(() => {
    try {
      const saved = localStorage.getItem('gbels_grand_test_subjects_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Check if general knowledge is in parsed list, if not add it
          const hasGK = parsed.some(
            (s: GrandTestSubjectConfig) =>
              s.id === 'general_knowledge' ||
              s.name.toLowerCase().includes('general knowledge') ||
              s.name.toLowerCase().includes('معلومات عامہ') ||
              s.name.toLowerCase().includes('جنرل ناليج')
          );
          if (!hasGK) {
            const gkSub: GrandTestSubjectConfig = {
              id: 'general_knowledge',
              name: 'General Knowledge (معلومات عامہ)',
              sindhiName: 'جنرل ناليج / معلومات عامه (General Knowledge)',
              selected: true,
              selectedChapters: ['all'],
              mcqCount: 10,
              marksPerMcq: 1,
              selectedQuestionIds: []
            };
            return [...parsed, gkSub];
          }
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Error loading grand test subjects:', e);
    }
    return DEFAULT_GRAND_TEST_SUBJECTS;
  });

  const skipGrandTestCloudPushRef = useRef(true);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      skipGrandTestCloudPushRef.current = false;
    }, 400);

    const onCloudUpdate = () => {
      skipGrandTestCloudPushRef.current = true;
      try {
        const saved = localStorage.getItem('gbels_grand_test_subjects_v2');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setGrandTestSubjects(parsed);
          }
        }
      } catch {}
      setTimeout(() => {
        skipGrandTestCloudPushRef.current = false;
      }, 250);
    };

    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    };
  }, []);

  // Automatically persist grandTestSubjects to localStorage & Cloud Firestore on every update/change
  useEffect(() => {
    try {
      localStorage.setItem('gbels_grand_test_subjects_v2', JSON.stringify(grandTestSubjects));
    } catch (e) {
      console.warn('Error saving grand test subjects to storage:', e);
    }
    if (skipGrandTestCloudPushRef.current) return;
    const timer = setTimeout(() => {
      syncSharedConfigDoc('grand_test_subjects', 'papers', {
        items: grandTestSubjects,
      }).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [grandTestSubjects]);

  const [grandTestScope, setGrandTestScope] = useState<'specific' | 'all_classes'>('specific');
  const [activeGrandTestPickerSubjectId, setActiveGrandTestPickerSubjectId] = useState<string | null>(null);
  const [isAddGrandTestSubjectOpen, setIsAddGrandTestSubjectOpen] = useState<boolean>(false);
  const [newGrandTestSubjectForm, setNewGrandTestSubjectForm] = useState({
    name: '',
    sindhiName: '',
    mcqCount: 10,
    marksPerMcq: 1
  });

  // ==========================================
  // IN-PREVIEW QUESTION EDITING & REMOVAL STATE
  // ==========================================
  const [previewEditingQuestion, setPreviewEditingQuestion] = useState<QuestionItem | null>(null);
  const [previewEditingIndex, setPreviewEditingIndex] = useState<number | undefined>(undefined);
  const [previewEditingSubjectId, setPreviewEditingSubjectId] = useState<string | undefined>(undefined);

  // ==========================================
  // QUESTION IMPORT MODAL STATE
  // ==========================================
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [isSubjectiveImportOpen, setIsSubjectiveImportOpen] = useState<boolean>(false);
  const [subjectiveImportInitialTab, setSubjectiveImportInitialTab] = useState<'paste' | 'scanner' | 'upload' | 'template'>('scanner');

  // Translation State for Paper Questions
  const [isTranslatingPaper, setIsTranslatingPaper] = useState<boolean>(false);
  const [translationStatus, setTranslationStatus] = useState<string | null>(null);

  // Pickers
  const [isMcqPickerOpen, setIsMcqPickerOpen] = useState<boolean>(false);
  const [isSubjectivePickerOpen, setIsSubjectivePickerOpen] = useState<boolean>(false);
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerClassFilter, setPickerClassFilter] = useState<string>('all');
  const [pickerSubjectFilter, setPickerSubjectFilter] = useState<string>('all');
  const [pickerChapterFilter, setPickerChapterFilter] = useState<string>('all');
  const [pickerDateFilter, setPickerDateFilter] = useState<string>('all');
  const [pickerSubjectiveDateFilter, setPickerSubjectiveDateFilter] = useState<string>('all');

  // Quick Add Question Modal State
  const [isQuickAddOpen, setIsQuickAddOpen] = useState<boolean>(false);
  const [quickAddForm, setQuickAddForm] = useState<Partial<QuestionItem>>({
    subject: selectedSubject,
    targetClass: selectedClass,
    chapter: 'General Chapter',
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

  const availableDates = useMemo(() => {
    return Array.from(new Set(questions.map(q => q.createdAt).filter(Boolean))).sort().reverse();
  }, [questions]);

  // =========================================================================
  // SINGLE SUBJECT LOGIC & POOL
  // =========================================================================
  const subjectPool = useMemo(() => {
    const selSubLower = selectedSubject.toLowerCase();
    const coreSubName = selSubLower.split(' ')[0].replace(/[^a-z]/g, '');

    return questions.filter(q => {
      const qSubLower = q.subject.toLowerCase();
      const matchesSubject =
        qSubLower === selSubLower ||
        qSubLower.includes(selSubLower) ||
        selSubLower.includes(qSubLower) ||
        (coreSubName && qSubLower.includes(coreSubName));

      const matchesClass = classScope === 'all_classes' || q.targetClass === selectedClass;
      const matchesChapter = selectedChapter === 'all' || q.chapter === selectedChapter;

      return matchesSubject && matchesClass && matchesChapter;
    });
  }, [questions, selectedSubject, selectedClass, classScope, selectedChapter]);

  // Distinct chapters for current subject
  const availableChapters = useMemo(() => {
    const chapters = new Set<string>();
    const selSubLower = selectedSubject.toLowerCase();
    const coreSubName = selSubLower.split(' ')[0].replace(/[^a-z]/g, '');

    questions.forEach(q => {
      const qSubLower = q.subject.toLowerCase();
      if (
        qSubLower === selSubLower ||
        qSubLower.includes(selSubLower) ||
        selSubLower.includes(qSubLower) ||
        (coreSubName && qSubLower.includes(coreSubName))
      ) {
        if (q.chapter && q.chapter.trim()) chapters.add(q.chapter.trim());
      }
    });
    return Array.from(chapters);
  }, [questions, selectedSubject]);

  const availableMcqs = useMemo(() => subjectPool.filter(q => q.type === 'mcq'), [subjectPool]);
  const availableShorts = useMemo(() => subjectPool.filter(q => q.type === 'short'), [subjectPool]);
  const availableLongs = useMemo(() => subjectPool.filter(q => q.type === 'long'), [subjectPool]);

  // Synchronize selection when pool changes in single subject mode
  useEffect(() => {
    if (generatorMode !== 'single_subject') return;

    setSelectedMcqIds(prev => {
      const valid = prev.filter(id => availableMcqs.some(q => q.id === id));
      if (valid.length > 0) return valid;
      return availableMcqs.map(q => q.id);
    });

    setSelectedShortIds(prev => {
      const valid = prev.filter(id => availableShorts.some(q => q.id === id));
      if (valid.length > 0) return valid;
      return availableShorts.slice(0, 6).map(q => q.id);
    });

    setSelectedLongIds(prev => {
      const valid = prev.filter(id => availableLongs.some(q => q.id === id));
      if (valid.length > 0) return valid;
      return availableLongs.slice(0, 3).map(q => q.id);
    });
  }, [availableMcqs, availableShorts, availableLongs, generatorMode]);

  const selectedMcqs = useMemo(() => {
    return selectedMcqIds
      .map(id => availableMcqs.find(q => q.id === id) || questions.find(q => q.id === id))
      .filter(Boolean) as QuestionItem[];
  }, [selectedMcqIds, availableMcqs, questions]);

  const selectedShorts = useMemo(() => {
    return selectedShortIds
      .map(id => availableShorts.find(q => q.id === id) || questions.find(q => q.id === id))
      .filter(Boolean) as QuestionItem[];
  }, [selectedShortIds, availableShorts, questions]);

  const selectedLongs = useMemo(() => {
    return selectedLongIds
      .map(id => availableLongs.find(q => q.id === id) || questions.find(q => q.id === id))
      .filter(Boolean) as QuestionItem[];
  }, [selectedLongIds, availableLongs, questions]);

  // Calculate effective attempt counts for Subjective sections
  const effectiveShortAttemptCount = useMemo(() => {
    if (selectedShorts.length === 0) return 0;
    if (shortAttemptMode === 'all') return selectedShorts.length;
    return Math.max(1, Math.min(selectedShorts.length, shortAttemptCount));
  }, [selectedShorts.length, shortAttemptMode, shortAttemptCount]);

  const effectiveLongAttemptCount = useMemo(() => {
    if (selectedLongs.length === 0) return 0;
    if (longAttemptMode === 'all') return selectedLongs.length;
    return Math.max(1, Math.min(selectedLongs.length, longAttemptCount));
  }, [selectedLongs.length, longAttemptMode, longAttemptCount]);

  // Section Marks (Short and Long based on attempt count)
  const shortSectionMarks = useMemo(() => {
    if (selectedShorts.length === 0) return 0;
    const marksList = selectedShorts.map(q => q.marks || 4);
    return marksList.slice(0, effectiveShortAttemptCount).reduce((sum, m) => sum + m, 0);
  }, [selectedShorts, effectiveShortAttemptCount]);

  const longSectionMarks = useMemo(() => {
    if (selectedLongs.length === 0) return 0;
    const marksList = selectedLongs.map(q => q.marks || 8);
    return marksList.slice(0, effectiveLongAttemptCount).reduce((sum, m) => sum + m, 0);
  }, [selectedLongs, effectiveLongAttemptCount]);

  const singleCalculatedTotal =
    (paperFormat !== 'subjective_only' ? selectedMcqs.reduce((s, q) => s + (q.marks || 1), 0) : 0) +
    (paperFormat !== 'mcq_only' ? shortSectionMarks : 0) +
    (paperFormat !== 'mcq_only' ? longSectionMarks : 0);

  // =========================================================================
  // GRAND TEST LOGIC & QUESTION ALLOCATION
  // =========================================================================
  // Helper to match subject in Question Bank
  const getQuestionsForSubject = (
    subjectName: string,
    targetClass: StudentClass,
    selectedChapters: string[],
    scope: 'specific' | 'all_classes'
  ) => {
    const sNameLower = subjectName.toLowerCase();
    const coreName = sNameLower.split(' ')[0].replace(/[^a-z]/g, '');

    return questions.filter(q => {
      const qSubLower = q.subject.toLowerCase();
      const matchesSub =
        qSubLower === sNameLower ||
        qSubLower.includes(sNameLower) ||
        sNameLower.includes(qSubLower) ||
        (coreName && qSubLower.includes(coreName)) ||
        (sNameLower.includes('math') && (qSubLower.includes('math') || qSubLower.includes('حساب') || qSubLower.includes('رياضي'))) ||
        (sNameLower.includes('science') && (qSubLower.includes('science') || qSubLower.includes('سائنس'))) ||
        (sNameLower.includes('sindhi') && (qSubLower.includes('sindhi') || qSubLower.includes('سنڌي'))) ||
        (sNameLower.includes('urdu') && (qSubLower.includes('urdu') || qSubLower.includes('اردو'))) ||
        (sNameLower.includes('english') && (qSubLower.includes('english') || qSubLower.includes('انگريزي'))) ||
        (sNameLower.includes('islam') && (qSubLower.includes('islam') || qSubLower.includes('اسلاميات'))) ||
        (sNameLower.includes('computer') && (qSubLower.includes('computer') || qSubLower.includes('ڪمپيوٽر'))) ||
        (sNameLower.includes('social') && (qSubLower.includes('social') || qSubLower.includes('سماجي') || qSubLower.includes('pakistan'))) ||
        ((sNameLower.includes('knowledge') || sNameLower.includes('gk') || sNameLower.includes('معلومات') || sNameLower.includes('ناليج')) &&
         (qSubLower.includes('knowledge') || qSubLower.includes('gk') || qSubLower.includes('معلومات') || qSubLower.includes('ناليج')));

      const matchesClass = scope === 'all_classes' || normalizeClass(q.targetClass) === normalizeClass(targetClass);
      const matchesChapter =
        selectedChapters.includes('all') ||
        selectedChapters.some(ch => q.chapter.toLowerCase().includes(ch.toLowerCase()) || ch.toLowerCase().includes(q.chapter.toLowerCase()));

      return matchesSub && matchesClass && matchesChapter;
    });
  };

  // Get distinct chapters for a given Grand Test subject
  const getSubjectChapters = (subjectName: string) => {
    const sNameLower = subjectName.toLowerCase();
    const coreName = sNameLower.split(' ')[0].replace(/[^a-z]/g, '');
    const set = new Set<string>();

    questions.forEach(q => {
      const qSubLower = q.subject.toLowerCase();
      if (
        qSubLower === sNameLower ||
        qSubLower.includes(sNameLower) ||
        sNameLower.includes(qSubLower) ||
        (coreName && qSubLower.includes(coreName))
      ) {
        if (q.chapter && q.chapter.trim()) set.add(q.chapter.trim());
      }
    });

    return Array.from(set);
  };

  // Computed questions for each active Grand Test subject
  const grandTestSectionsData = useMemo(() => {
    return grandTestSubjects
      .filter(sub => sub.selected)
      .map(sub => {
        const pool = getQuestionsForSubject(
          sub.name,
          grandTestClass,
          sub.selectedChapters,
          grandTestScope
        );
        const mcqPool = pool.filter(q => q.type === 'mcq');

        // If custom questions are explicitly selected, use them
        let chosenMcqs: QuestionItem[] = [];
        if (sub.selectedQuestionIds.length > 0) {
          chosenMcqs = sub.selectedQuestionIds
            .map(id => questions.find(q => q.id === id))
            .filter(Boolean) as QuestionItem[];
        } else {
          chosenMcqs = mcqPool.slice(0, sub.mcqCount);
        }

        const totalSectionMarks = chosenMcqs.reduce((s, q) => s + (q.marks || sub.marksPerMcq), 0);

        return {
          subjectConfig: sub,
          availableCount: mcqPool.length,
          questions: chosenMcqs,
          totalMarks: totalSectionMarks
        };
      });
  }, [grandTestSubjects, grandTestClass, grandTestScope, questions]);

  const grandTestTotalQuestionsCount = useMemo(() => {
    return grandTestSectionsData.reduce((s, sec) => s + sec.questions.length, 0);
  }, [grandTestSectionsData]);

  const grandTestCalculatedTotalMarks = useMemo(() => {
    return grandTestSectionsData.reduce((s, sec) => s + sec.totalMarks, 0);
  }, [grandTestSectionsData]);

  // Grand Test Handlers
  const handleToggleGrandTestSubject = (subjectId: string) => {
    setGrandTestSubjects(prev =>
      prev.map(s => (s.id === subjectId ? { ...s, selected: !s.selected } : s))
    );
  };

  const handleGrandTestMcqCountChange = (subjectId: string, count: number) => {
    setGrandTestSubjects(prev =>
      prev.map(s => (s.id === subjectId ? { ...s, mcqCount: Math.max(1, count), selectedQuestionIds: [] } : s))
    );
  };

  const handleSetAllGrandTestMcqCounts = (count: number) => {
    setGrandTestSubjects(prev =>
      prev.map(s => ({ ...s, mcqCount: Math.max(1, count), selectedQuestionIds: [] }))
    );
  };

  const handleSelectAllGrandTestSubjects = () => {
    setGrandTestSubjects(prev => prev.map(s => ({ ...s, selected: true })));
  };

  const handleDeselectAllGrandTestSubjects = () => {
    setGrandTestSubjects(prev => prev.map(s => ({ ...s, selected: false })));
  };

  const handleAddCustomGrandTestSubject = (name: string, sindhiName: string, mcqCount = 10, marksPerMcq = 1) => {
    if (!name.trim()) return;
    const cleanId = `sub_${Date.now()}_${name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
    const newSub: GrandTestSubjectConfig = {
      id: cleanId,
      name: name.trim(),
      sindhiName: sindhiName.trim() || name.trim(),
      selected: true,
      selectedChapters: ['all'],
      mcqCount: Math.max(1, mcqCount) || 10,
      marksPerMcq: marksPerMcq || 1,
      selectedQuestionIds: []
    };
    setGrandTestSubjects(prev => {
      const exists = prev.find(s => s.name.toLowerCase().trim() === name.toLowerCase().trim());
      if (exists) {
        return prev.map(s => s.id === exists.id ? { ...s, selected: true, mcqCount: Math.max(1, mcqCount), marksPerMcq } : s);
      }
      return [...prev, newSub];
    });
    setIsAddGrandTestSubjectOpen(false);
    setNewGrandTestSubjectForm({
      name: '',
      sindhiName: '',
      mcqCount: 10,
      marksPerMcq: 1
    });
  };

  const handleRemoveGrandTestSubject = (subjectId: string) => {
    setGrandTestSubjects(prev => prev.filter(s => s.id !== subjectId));
  };

  const handleResetGrandTestSubjectsToDefault = () => {
    if (window.confirm('Reset Grand Test subjects list to default standard subjects? (ڇا توهان سڀ سبجيڪٽ ڊفالٽ تي ريسيٽ ڪرڻ چاهيو ٿا؟)')) {
      setGrandTestSubjects(DEFAULT_GRAND_TEST_SUBJECTS);
    }
  };

  const handleGrandTestChapterToggle = (subjectId: string, chapter: string) => {
    setGrandTestSubjects(prev =>
      prev.map(s => {
        if (s.id !== subjectId) return s;
        if (chapter === 'all') {
          return { ...s, selectedChapters: ['all'], selectedQuestionIds: [] };
        }
        let updated = s.selectedChapters.filter(c => c !== 'all');
        if (updated.includes(chapter)) {
          updated = updated.filter(c => c !== chapter);
          if (updated.length === 0) updated = ['all'];
        } else {
          updated.push(chapter);
        }
        return { ...s, selectedChapters: updated, selectedQuestionIds: [] };
      })
    );
  };

  const handleGrandTestPreset = (presetKey: string) => {
    if (presetKey === 'primary_3') {
      setGrandTestTitle(`${grandTestClass} Grand Assessment (3 Core Subjects)`);
      setGrandTestTime('1 Hour 30 Minutes');
      setGrandTestSubjects(prev =>
        prev.map(s => ({
          ...s,
          selected: ['english', 'sindhi', 'math'].includes(s.id),
          mcqCount: 10,
          selectedChapters: ['all'],
          selectedQuestionIds: []
        }))
      );
    } else if (presetKey === 'primary_4') {
      setGrandTestTitle(`${grandTestClass} Grand Assessment (4 Core Subjects)`);
      setGrandTestTime('1 Hour 45 Minutes');
      setGrandTestSubjects(prev =>
        prev.map(s => ({
          ...s,
          selected: ['english', 'sindhi', 'math', 'islamiyat'].includes(s.id),
          mcqCount: 10,
          selectedChapters: ['all'],
          selectedQuestionIds: []
        }))
      );
    } else if (presetKey === 'class6_core6') {
      setGrandTestTitle(`${grandTestClass} Grand Test Assessment (6 Core Subjects)`);
      setGrandTestTime('2 Hours');
      setGrandTestSubjects(prev =>
        prev.map(s => ({
          ...s,
          selected: ['english', 'sindhi', 'urdu', 'islamiyat', 'math', 'science'].includes(s.id),
          mcqCount: 10,
          selectedChapters: ['all'],
          selectedQuestionIds: []
        }))
      );
    } else if (presetKey === 'class6_core7') {
      setGrandTestTitle(`${grandTestClass} Comprehensive Grand Test (7 Subjects)`);
      setGrandTestTime('2 Hours 30 Minutes');
      setGrandTestSubjects(prev =>
        prev.map(s => ({
          ...s,
          selected: ['english', 'sindhi', 'urdu', 'islamiyat', 'math', 'science', 'computer'].includes(s.id),
          mcqCount: 10,
          selectedChapters: ['all'],
          selectedQuestionIds: []
        }))
      );
    } else if (presetKey === 'all8') {
      setGrandTestTitle(`${grandTestClass} Complete Mega Grand Test (All Subjects)`);
      setGrandTestTime('3 Hours');
      setGrandTestSubjects(prev =>
        prev.map(s => ({
          ...s,
          selected: true,
          mcqCount: 10,
          selectedChapters: ['all'],
          selectedQuestionIds: []
        }))
      );
    } else if (presetKey === '5_subjects_50') {
      setGrandTestTitle(`${grandTestClass} 50 MCQs Grand Assessment (5 Subjects)`);
      setGrandTestTime('1 Hour 30 Minutes');
      setGrandTestSubjects(prev =>
        prev.map(s => ({
          ...s,
          selected: ['english', 'sindhi', 'islamiyat', 'math', 'science'].includes(s.id),
          mcqCount: 10,
          selectedChapters: ['all'],
          selectedQuestionIds: []
        }))
      );
    }
  };

  // =========================================================================
  // IN-PREVIEW QUESTION EDITING & REMOVAL HANDLERS
  // =========================================================================
  const handleOpenPreviewEdit = (q: QuestionItem, idx: number, subjectId?: string) => {
    setPreviewEditingQuestion(q);
    setPreviewEditingIndex(idx);
    setPreviewEditingSubjectId(subjectId);
  };

  const handleSavePreviewQuestion = (updatedQuestion: QuestionItem, updateBank: boolean) => {
    if (updateBank && onSaveQuestions) {
      const updatedAll = questions.map(q => (q.id === updatedQuestion.id ? updatedQuestion : q));
      // If it's a new ID, append it
      if (!questions.some(q => q.id === updatedQuestion.id)) {
        updatedAll.push(updatedQuestion);
      }
      onSaveQuestions(updatedAll);
    }

    // In Grand Test mode
    if (generatorMode === 'grand_test' && previewEditingSubjectId) {
      setGrandTestSubjects(prev =>
        prev.map(s => {
          if (s.id === previewEditingSubjectId) {
            const nextIds = s.selectedQuestionIds.length > 0 ? [...s.selectedQuestionIds] : [];
            if (!nextIds.includes(updatedQuestion.id)) {
              nextIds.push(updatedQuestion.id);
            }
            return { ...s, selectedQuestionIds: nextIds };
          }
          return s;
        })
      );
    }
  };

  const handleRemovePreviewQuestion = (questionId: string, subjectId?: string) => {
    if (generatorMode === 'single_subject') {
      setSelectedMcqIds(prev => prev.filter(id => id !== questionId));
      setSelectedShortIds(prev => prev.filter(id => id !== questionId));
      setSelectedLongIds(prev => prev.filter(id => id !== questionId));
    } else if (generatorMode === 'grand_test') {
      setGrandTestSubjects(prev =>
        prev.map(s => {
          if (subjectId && s.id === subjectId) {
            // Remove from selected list
            const currentSec = grandTestSectionsData.find(sec => sec.subjectConfig.id === s.id);
            const remaining = (currentSec?.questions || [])
              .filter(q => q.id !== questionId)
              .map(q => q.id);
            return {
              ...s,
              selectedQuestionIds: remaining,
              mcqCount: Math.max(1, remaining.length)
            };
          }
          return s;
        })
      );
    }
  };

  // =========================================================================
  // QUESTION BANK IMPORT HANDLER
  // =========================================================================
  const handleImportQuestionsToBank = (newQuestions: QuestionItem[], autoSelectSubjective = false) => {
    if (onSaveQuestions) {
      const updated = [...questions, ...newQuestions];
      onSaveQuestions(updated);
    }

    if (autoSelectSubjective && generatorMode === 'single_subject') {
      const addedShorts = newQuestions.filter(q => q.type === 'short').map(q => q.id);
      const addedLongs = newQuestions.filter(q => q.type === 'long').map(q => q.id);
      const addedMcqs = newQuestions.filter(q => q.type === 'mcq').map(q => q.id);

      if (addedShorts.length > 0) {
        setSelectedShortIds(prev => Array.from(new Set([...prev, ...addedShorts])));
      }
      if (addedLongs.length > 0) {
        setSelectedLongIds(prev => Array.from(new Set([...prev, ...addedLongs])));
      }
      if (addedMcqs.length > 0) {
        setSelectedMcqIds(prev => Array.from(new Set([...prev, ...addedMcqs])));
      }
    }

    setArchiveToast(`✓ Successfully imported ${newQuestions.length} questions into Question Bank!`);
    setTimeout(() => setArchiveToast(null), 4000);
  };

  // Download Sample Template for Single Subject
  const handleDownloadCsvTemplate = () => {
    const csvContent = generateQuestionBankCsvTemplate();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `question_bank_template.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Download Sample Template for Grand Test (Multi-Subject)
  const handleDownloadGrandTestCsvTemplate = () => {
    const csvContent = generateGrandTestMultiSubjectCsvTemplate(grandTestClass);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Grand_Test_Multi_Subject_Template_${grandTestClass.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Single Subject Handlers
  const handleSelectExactMcqCount = (count: number) => {
    const targetCount = Math.min(count, availableMcqs.length);
    const chosen = availableMcqs.slice(0, targetCount).map(q => q.id);
    setSelectedMcqIds(chosen);
  };

  const handleSelectAllAvailableMcqs = () => {
    setSelectedMcqIds(availableMcqs.map(q => q.id));
  };

  const handleClearSelectedMcqs = () => {
    setSelectedMcqIds([]);
  };

  const handleShuffleSelectedMcqs = () => {
    const shuffled = [...selectedMcqIds].sort(() => Math.random() - 0.5);
    setSelectedMcqIds(shuffled);
  };

  const handleToggleMcqSelection = (id: string) => {
    setSelectedMcqIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  // Short Questions Handlers
  const handleToggleShortSelection = (id: string) => {
    setSelectedShortIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleSelectAllAvailableShorts = () => {
    setSelectedShortIds(availableShorts.map(q => q.id));
  };

  const handleClearSelectedShorts = () => {
    setSelectedShortIds([]);
  };

  // Long Questions Handlers
  const handleToggleLongSelection = (id: string) => {
    setSelectedLongIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleSelectAllAvailableLongs = () => {
    setSelectedLongIds(availableLongs.map(q => q.id));
  };

  const handleClearSelectedLongs = () => {
    setSelectedLongIds([]);
  };

  // Quick Add Question to Question Bank Handler
  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTable = normalizeTableData(quickAddForm.tableData);
    const cleanSvg = quickAddForm.diagramSvg ? sanitizeDiagramSvg(quickAddForm.diagramSvg) || undefined : undefined;
    const cleanUrl = quickAddForm.diagramUrl && quickAddForm.diagramUrl.trim() ? quickAddForm.diagramUrl.trim() : undefined;
    const hasDiagram = Boolean(cleanUrl || cleanSvg);
    const primaryText =
      (quickAddForm.questionText || '').trim() ||
      (cleanedTable ? 'Match the following:' : hasDiagram ? 'Observe the diagram carefully and answer:' : '');
    if (!primaryText) {
      alert('Please enter question text or attach a table/diagram.');
      return;
    }

    const newQuestion: QuestionItem = {
      id: `q-${Date.now()}`,
      subject: quickAddForm.subject || selectedSubject,
      targetClass: (quickAddForm.targetClass as StudentClass) || selectedClass,
      chapter: quickAddForm.chapter || 'Unit Assessment',
      type: (quickAddForm.type as QuestionType) || 'mcq',
      questionText: primaryText,
      sindhiUrduText: quickAddForm.sindhiUrduText?.trim() || '',
      tableData: cleanedTable,
      diagramUrl: cleanUrl,
      diagramSvg: cleanSvg,
      diagramCaption: hasDiagram ? (quickAddForm.diagramCaption?.trim() || undefined) : undefined,
      diagramWidthPercent: hasDiagram ? (quickAddForm.diagramWidthPercent || 55) : undefined,
      options: quickAddForm.type === 'mcq' ? (quickAddForm.options || ['', '', '', '']).filter(Boolean) : undefined,
      correctAnswer: quickAddForm.correctAnswer?.trim() || '',
      marks: Number(quickAddForm.marks) || (quickAddForm.type === 'mcq' ? 1 : quickAddForm.type === 'short' ? 4 : 8),
      difficulty: quickAddForm.difficulty || 'Medium',
      createdAt: new Date().toISOString().split('T')[0]
    };

    if (onSaveQuestions) {
      onSaveQuestions([...questions, newQuestion]);
    }

    if (newQuestion.type === 'mcq') {
      setSelectedMcqIds(prev => [...prev, newQuestion.id]);
    } else if (newQuestion.type === 'short') {
      setSelectedShortIds(prev => [...prev, newQuestion.id]);
    } else if (newQuestion.type === 'long') {
      setSelectedLongIds(prev => [...prev, newQuestion.id]);
    }

    setIsQuickAddOpen(false);
    setQuickAddForm({
      subject: selectedSubject,
      targetClass: selectedClass,
      chapter: 'Unit Assessment',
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
  };

  // Translate all selected paper questions to 100% authentic STBB Sindhi
  const handleTranslatePaperQuestions = async (forceRefreshAll = false) => {
    const allPaperQuestions =
      generatorMode === 'single_subject'
        ? [...selectedMcqs, ...selectedShorts, ...selectedLongs]
        : grandTestSectionsData.flatMap(sec => sec.questions);

    if (allPaperQuestions.length === 0) {
      alert('Please select questions for your exam paper first.');
      return;
    }

    setIsTranslatingPaper(true);
    setTranslationStatus('Translating exam questions to authentic Sindh Textbook Board Sindhi...');

    try {
      const translated = await batchTranslateQuestionsToSindhi(allPaperQuestions, forceRefreshAll);

      if (onSaveQuestions) {
        const translatedMap = new Map<string, QuestionItem>();
        translated.forEach(tq => {
          translatedMap.set(tq.id, tq);
          if (tq.questionText) {
            translatedMap.set(tq.questionText.trim().toLowerCase(), tq);
          }
        });

        const updatedAll = questions.map(q => {
          const matched =
            translatedMap.get(q.id) ||
            (q.questionText ? translatedMap.get(q.questionText.trim().toLowerCase()) : undefined);
          return matched || q;
        });

        onSaveQuestions(updatedAll);
      }

      setTranslationStatus(`Successfully verified Sindhi translations for ${translated.length} questions!`);
      setTimeout(() => setTranslationStatus(null), 4000);
    } catch (err: any) {
      console.error('Paper translation error:', err);
      setTranslationStatus('Translation completed with available syllabus dictionary.');
      setTimeout(() => setTranslationStatus(null), 4000);
    } finally {
      setIsTranslatingPaper(false);
    }
  };

  // Options CSS helper
  const getOptionsContainerClass = (options: string[]) => {
    if (optionsLayout === 'two_columns') {
      return 'grid grid-cols-2 gap-x-2 gap-y-0.5';
    }
    if (optionsLayout === 'stacked') {
      return 'grid grid-cols-1 gap-y-0.5';
    }
    return 'flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-0.5';
  };

  // Render single MCQ card in printable area with In-Preview Edit / Remove
  const renderSingleMcqCard = (q: QuestionItem, idx: number, subjectId?: string) => {
    const resolved = resolveQuestionContent(q);
    const hasSindhi = isArabicOrSindhiScript(resolved.sindhiPromptText);

    return (
      <div
        key={q.id}
        className={`mcq-print-card group relative border border-slate-300 rounded bg-white break-inside-avoid transition-all hover:border-blue-400 ${
          mcqGap === 'ultra_compact'
            ? 'p-1 mb-1'
            : mcqGap === 'compact'
            ? 'p-1.5 mb-1.5'
            : mcqGap === 'relaxed'
            ? 'p-2.5 mb-2.5'
            : 'p-2 mb-2'
        } ${
          fontSize === '7pt'
            ? 'text-[7pt] leading-tight'
            : fontSize === '9pt'
            ? 'text-[9.5pt]'
            : fontSize === '10pt'
            ? 'text-[10.5pt]'
            : 'text-[8pt] leading-snug'
        }`}
      >
        {/* In-Preview Interactive Controls (Hidden in Print) */}
        <div className="no-print absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 z-20 bg-white/95 px-1 py-0.5 rounded shadow-xs border border-slate-200">
          <button
            type="button"
            onClick={() => handleOpenPreviewEdit(q, idx, subjectId)}
            className="p-1 hover:bg-blue-50 text-blue-600 rounded transition-colors"
            title="Edit this question before printing"
          >
            <Edit3 size={12} />
          </button>
          <button
            type="button"
            onClick={() => handleRemovePreviewQuestion(q.id, subjectId)}
            className="p-1 hover:bg-rose-50 text-rose-600 rounded transition-colors"
            title="Remove question from paper"
          >
            <Trash2 size={12} />
          </button>
        </div>

        {/* English Question Line */}
        <p className="font-bold text-slate-950 leading-tight whitespace-pre-line">
          <span className="font-mono text-blue-900 mr-1">({idx + 1})</span> {resolved.promptText || q.questionText}
        </p>

        {/* Sindhi Translation in the same box */}
        {hasSindhi && includeBilingual && (
          <p className="text-emerald-950 font-bold font-sans text-right mt-0.5 leading-tight text-[0.95em] whitespace-pre-line" dir="rtl">
            {resolved.sindhiPromptText}
          </p>
        )}

        {/* Question Table (if any) */}
        {resolved.tableData && (
          <QuestionTableBlock tableData={resolved.tableData} variant="paper_compact" />
        )}

        {/* Question Diagram (if any) */}
        {(q.diagramUrl || q.diagramSvg) && (
          <QuestionDiagramBlock
            diagramUrl={q.diagramUrl}
            diagramSvg={q.diagramSvg}
            diagramCaption={q.diagramCaption}
            diagramWidthPercent={q.diagramWidthPercent}
            variant="paper_compact"
          />
        )}

        {/* MCQ Options */}
        {q.options && q.options.length > 0 && (
          <div className={`${mcqGap === 'ultra_compact' ? 'mt-0.5' : 'mt-1'} font-semibold text-slate-900 ${getOptionsContainerClass(q.options)}`}>
            {q.options.map((opt, i) => (
              <div key={i} className={`inline-flex items-center gap-1 ${mcqGap === 'ultra_compact' ? 'mr-2' : 'mr-3'} min-w-fit`}>
                <span className={`${mcqGap === 'ultra_compact' ? 'w-3 h-3 text-[6.5px]' : 'w-3.5 h-3.5 text-[7.5px]'} rounded-full border border-slate-600 flex items-center justify-center font-mono font-bold shrink-0 bg-slate-100/90`}>
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="break-words leading-tight">{opt}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // Render strictly balanced MCQ grid across 1, 2, 3 or 4 columns
  const renderBalancedMcqGrid = (
    questionList: QuestionItem[],
    startIndexOffset = 0,
    subjectId?: string
  ) => {
    if (!questionList || questionList.length === 0) return null;

    const cols = mcqColumns || 2;

    // Single column mode
    if (cols === 1) {
      return (
        <div className="grid grid-cols-1 gap-y-0.5">
          {questionList.map((q, idx) =>
            renderSingleMcqCard(q, startIndexOffset + idx, subjectId)
          )}
        </div>
      );
    }

    // Row-by-row horizontal distribution
    if (mcqOrderFlow === 'across_rows') {
      const gridClass =
        cols === 4
          ? 'grid grid-cols-2 sm:grid-cols-4 gap-x-2.5 gap-y-0.5'
          : cols === 3
          ? 'grid grid-cols-3 gap-x-2.5 gap-y-0.5'
          : 'grid grid-cols-2 gap-x-3 gap-y-0.5';

      return (
        <div className={`${gridClass} items-start`}>
          {questionList.map((q, idx) =>
            renderSingleMcqCard(q, startIndexOffset + idx, subjectId)
          )}
        </div>
      );
    }

    // Standard / Default: Strictly balanced columns (Down Columns)
    // Example: If 10 MCQs with 2 columns -> Exactly 5 on Col 1, 5 on Col 2!
    // Example: If 30 MCQs with 2 columns -> Exactly 15 on Col 1, 15 on Col 2!
    const total = questionList.length;
    const itemsPerCol = Math.ceil(total / cols);
    const columnBuckets: { questions: QuestionItem[]; startIdx: number }[] = [];

    for (let c = 0; c < cols; c++) {
      const start = c * itemsPerCol;
      const end = Math.min(start + itemsPerCol, total);
      if (start < total) {
        columnBuckets.push({
          questions: questionList.slice(start, end),
          startIdx: startIndexOffset + start
        });
      }
    }

    const gridColClass =
      cols === 4
        ? 'grid grid-cols-2 sm:grid-cols-4 gap-x-2.5'
        : cols === 3
        ? 'grid grid-cols-3 gap-x-2.5'
        : 'grid grid-cols-2 gap-x-3';

    return (
      <div className={`${gridColClass} items-start`}>
        {columnBuckets.map((bucket, colIdx) => (
          <div key={colIdx} className="flex flex-col min-w-0">
            {bucket.questions.map((q, qIdx) =>
              renderSingleMcqCard(q, bucket.startIdx + qIdx, subjectId)
            )}
          </div>
        ))}
      </div>
    );
  };

  // Split math for Single Subject forced split mode
  const isForcedSplit = pageFlowMode === 'forced_split' && selectedMcqs.length > 20;
  const mcqHalfIndex = Math.ceil(selectedMcqs.length / 2);
  const mcqsPage1 = isForcedSplit ? selectedMcqs.slice(0, mcqHalfIndex) : selectedMcqs;
  const mcqsPage2 = isForcedSplit ? selectedMcqs.slice(mcqHalfIndex) : [];

  const handleArchivePaper = (showToast = false) => {
    try {
      const el = document.getElementById('paper-generator-printable-area');
      const html = el ? el.outerHTML : '';
      const title =
        generatorMode === 'single_subject'
          ? `Exam Paper - ${selectedSubject} (${selectedClass}) - ${selectedTerm}`
          : `${grandTestTitle} - ${grandTestClass}`;

      const entry = createArchiveEntry({
        title,
        category: 'Question Paper',
        fileName: `Paper_${generatorMode}_${Date.now()}.html`,
        htmlContent: html,
        metadata: {
          mode: generatorMode,
          subject: generatorMode === 'single_subject' ? selectedSubject : 'Multi-Subject Grand Test',
          class: generatorMode === 'single_subject' ? selectedClass : grandTestClass,
          term: generatorMode === 'single_subject' ? selectedTerm : 'Grand Test',
          timeAllowed: generatorMode === 'single_subject' ? timeAllowed : grandTestTime,
          maxMarks:
            generatorMode === 'single_subject'
              ? singleCalculatedTotal || totalMarks
              : grandTestCalculatedTotalMarks,
          totalQuestions:
            generatorMode === 'single_subject'
              ? selectedMcqs.length + selectedShorts.length + selectedLongs.length
              : grandTestTotalQuestionsCount,
          date:
            (generatorMode === 'single_subject' ? paperDate : grandTestDate) ||
            new Date().toISOString().split('T')[0]
        }
      });

      if (onAutoArchive) {
        onAutoArchive(entry);
      } else if (onSaveArchive) {
        onSaveArchive([entry, ...(archive || [])]);
      }

      if (showToast) {
        setArchiveToast(`✓ Saved Exam Paper to Digital Archive Vault!`);
        setTimeout(() => setArchiveToast(null), 4000);
      }
    } catch (e) {
      console.warn('Auto archiving failed', e);
    }
  };

  const handlePrintPaper = () => {
    handleArchivePaper(false);
    triggerPrint();
  };

  // Render one complete compact copy of the Subjective (Descriptive) paper for 2-on-1 page printing
  const renderSubjectiveTwoUpCopy = (copyNum: 1 | 2) => {
    const baseFontClass =
      fontSize === '7pt'
        ? 'text-[7pt] leading-tight'
        : fontSize === '9pt'
        ? 'text-[9pt] leading-snug'
        : fontSize === '10pt'
        ? 'text-[9.5pt] leading-snug'
        : 'text-[8pt] leading-tight';

    const itemSpacingClass =
      mcqGap === 'ultra_compact'
        ? 'space-y-0.5'
        : mcqGap === 'compact'
        ? 'space-y-1'
        : mcqGap === 'relaxed'
        ? 'space-y-2'
        : 'space-y-1.5';

    const scaleNum = parseFloat(subjectiveTwoUpScale) || 1;

    return (
      <div
        className={`two-up-copy relative flex flex-col justify-between bg-white border border-slate-300 rounded-lg p-2.5 sm:p-3 print:border-none print:rounded-none print:p-1.5 ${
          subjectiveTwoUpOrientation === 'vertical_stack' ? 'min-h-[138mm]' : 'min-h-[195mm]'
        }`}
      >
        {/* Subtle Screen-Only Copy Badge */}
        <span className="no-print absolute top-1.5 right-1.5 z-20 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-black uppercase tracking-wider">
          Copy #{copyNum}
        </span>

        {/* Scaled Inner Content Wrapper for Guaranteeing 1-Page Fit */}
        <div
          className="flex-1 flex flex-col"
          style={scaleNum !== 1 ? { zoom: scaleNum } as React.CSSProperties : undefined}
        >
          {/* Compact School & Assessment Header */}
          <div className="border-b-2 border-slate-900 pb-1 mb-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="shrink-0">
                <SchoolLogo size={48} />
              </div>

              <div className="text-center flex-1 min-w-0">
                <h4 className="text-[9.5px] font-sans font-bold text-slate-800 leading-tight" dir="rtl">
                  اسڪول ايڊيوڪيشن اينڊ لٽريسي ڊپارٽمينٽ، حڪومت سنڌ
                </h4>
                <h2 className="text-xs sm:text-sm font-black uppercase text-slate-950 tracking-wide leading-tight truncate">
                  {settings.schoolName}
                </h2>
                <p className="text-[8.5px] font-mono text-slate-700 font-bold leading-tight">
                  SEMIS CODE: {settings.semisCode} • TALUKA: {settings.taluka || 'Khipro'} • DISTRICT: {settings.district || 'Sanghar'}
                </p>
                <div className="mt-0.5 inline-block px-2.5 py-0.5 bg-slate-900 text-white font-black rounded text-[10px] uppercase tracking-wider">
                  {selectedTerm} — {selectedSubject}
                </div>
              </div>

              <div className="shrink-0 text-right font-mono text-[9.5px] space-y-0.5 leading-tight">
                <div className="font-bold">
                  Class: <span className="bg-slate-100 px-1 py-0.2 border border-slate-300 rounded font-black">{selectedClass}</span>
                </div>
                {showPaperDate && (
                  <div>
                    Date:{' '}
                    <strong>
                      {paperDate ? (
                        formatPaperDateDisplay(paperDate)
                      ) : (
                        <span className="border-b border-dotted border-slate-700 inline-block w-14"></span>
                      )}
                    </strong>
                  </div>
                )}
                <div>
                  Time: <strong>{timeAllowed}</strong>
                </div>
                <div>
                  Max Marks: <strong className="text-blue-950 text-[10.5px]">{singleCalculatedTotal}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Candidate Information Strip */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100/80 px-2 py-1 border border-slate-400 text-[9.5px] font-bold mb-1.5">
            <div className="truncate">
              Student's Name: <span className="border-b border-dotted border-slate-700 inline-block w-24"></span>
            </div>
            <div className="truncate">
              Father's Name: <span className="border-b border-dotted border-slate-700 inline-block w-24"></span>
            </div>
            <div className="truncate">
              Roll No: <span className="border-b border-dotted border-slate-700 inline-block w-10"></span> Sec: <span className="border-b border-dotted border-slate-700 inline-block w-6"></span>
            </div>
          </div>

          {/* Subjective Instructions */}
          <div className="text-[8.5px] text-slate-700 font-semibold italic pb-1 border-b border-slate-300 mb-1.5">
            Instructions: Attempt questions according to the instructions given in each section. Write neat and clear answers.
          </div>

          {/* Section A: Short Answer Questions */}
          {selectedShorts.length > 0 && (
            <div className="mb-2">
              <div className="flex items-center justify-between bg-slate-200 px-2 py-0.5 border border-slate-700 font-black uppercase text-[9.5px] mb-1">
                <span>SECTION 'A' (SHORT ANSWER QUESTIONS)</span>
                <span>Marks: ({shortSectionMarks})</span>
              </div>

              <div className="space-y-0.5 mb-1">
                <p className="text-[9px] font-bold text-slate-800 leading-tight">
                  {shortCustomInstruction || (
                    shortAttemptMode === 'all' || effectiveShortAttemptCount >= selectedShorts.length ? (
                      <>Attempt all questions from the following. All questions carry equal marks ({selectedShorts[0]?.marks || 4} marks each):</>
                    ) : (
                      <>Attempt any <strong>{effectiveShortAttemptCount}</strong> questions from the following. All questions carry equal marks ({selectedShorts[0]?.marks || 4} marks each):</>
                    )
                  )}
                </p>
                {includeBilingual && (
                  <p className="text-[9px] font-bold text-emerald-950 font-sans text-right leading-tight" dir="rtl">
                    {shortCustomInstructionSindhi || (
                      shortAttemptMode === 'all' || effectiveShortAttemptCount >= selectedShorts.length ? (
                        <>هيٺ ڏنل سمورن سوالن جا مختصر جواب لکو. سڀني سوالن جا مارڪس برابر آهن ({selectedShorts[0]?.marks || 4} مارڪس في سوال):</>
                      ) : (
                        <>هيٺ ڏنل مان ڪنهن به <strong>{effectiveShortAttemptCount}</strong> سوالن جا مختصر جواب لکو. سڀني سوالن جا مارڪس برابر آهن ({selectedShorts[0]?.marks || 4} مارڪس في سوال):</>
                      )
                    )}
                  </p>
                )}
              </div>

              <div className={itemSpacingClass}>
                {selectedShorts.map((q, idx) => {
                  const resolved = resolveQuestionContent(q);
                  return (
                  <div
                    key={`${copyNum}-short-${q.id}`}
                    className={`group relative flex justify-between items-start border-b border-dotted border-slate-300 pb-0.5 hover:bg-slate-50 px-0.5 rounded ${baseFontClass}`}
                  >
                    <div className="no-print absolute top-0.5 right-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 z-20 bg-white/95 px-1 py-0.5 rounded shadow-xs border border-slate-200">
                      <button
                        type="button"
                        onClick={() => handleOpenPreviewEdit(q, idx)}
                        className="p-0.5 hover:bg-blue-50 text-blue-600 rounded transition-colors"
                        title="Edit question"
                      >
                        <Edit3 size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePreviewQuestion(q.id)}
                        className="p-0.5 hover:bg-rose-50 text-rose-600 rounded transition-colors"
                        title="Remove question"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                    <div className="flex-1 pr-3 space-y-0.5">
                      <p className="font-bold text-slate-950 whitespace-pre-line">
                        Q{idx + 1}. {resolved.promptText || q.questionText}
                      </p>
                      {isArabicOrSindhiScript(resolved.sindhiPromptText) && includeBilingual && (
                        <p className="text-emerald-950 font-bold font-sans text-right whitespace-pre-line" dir="rtl">
                          {resolved.sindhiPromptText}
                        </p>
                      )}
                      {resolved.tableData && (
                        <QuestionTableBlock tableData={resolved.tableData} variant="paper_compact" />
                      )}
                      {(q.diagramUrl || q.diagramSvg) && (
                        <QuestionDiagramBlock
                          diagramUrl={q.diagramUrl}
                          diagramSvg={q.diagramSvg}
                          diagramCaption={q.diagramCaption}
                          diagramWidthPercent={q.diagramWidthPercent}
                          variant="paper_compact"
                        />
                      )}
                    </div>
                    <span className="font-mono font-bold text-slate-800 shrink-0 text-[0.9em]">
                      [{q.marks} Marks]
                    </span>
                  </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section B: Detailed / Descriptive Questions */}
          {selectedLongs.length > 0 && (
            <div className="mb-1.5">
              <div className="flex items-center justify-between bg-slate-200 px-2 py-0.5 border border-slate-700 font-black uppercase text-[9.5px] mb-1">
                <span>SECTION 'B' (DETAILED / DESCRIPTIVE QUESTIONS)</span>
                <span>Marks: ({longSectionMarks})</span>
              </div>

              <div className="space-y-0.5 mb-1">
                <p className="text-[9px] font-bold text-slate-800 leading-tight">
                  {longCustomInstruction || (
                    longAttemptMode === 'all' || effectiveLongAttemptCount >= selectedLongs.length ? (
                      <>Attempt all descriptive questions in detail with diagrams where necessary ({selectedLongs[0]?.marks || 8} marks each):</>
                    ) : (
                      <>Attempt any <strong>{effectiveLongAttemptCount}</strong> questions in detail with diagrams where necessary ({selectedLongs[0]?.marks || 8} marks each):</>
                    )
                  )}
                </p>
                {includeBilingual && (
                  <p className="text-[9px] font-bold text-emerald-950 font-sans text-right leading-tight" dir="rtl">
                    {longCustomInstructionSindhi || (
                      longAttemptMode === 'all' || effectiveLongAttemptCount >= selectedLongs.length ? (
                        <>ضرورت موجب خاڪا (ڊائگرام) ٺاهي سمورن سوالن جا تفصيلي جواب لکو ({selectedLongs[0]?.marks || 8} مارڪس في سوال):</>
                      ) : (
                        <>ضرورت موجب خاڪا (ڊائگرام) ٺاهي ڪنهن به <strong>{effectiveLongAttemptCount}</strong> سوالن جا تفصيلي جواب لکو ({selectedLongs[0]?.marks || 8} مارڪس في سوال):</>
                      )
                    )}
                  </p>
                )}
              </div>

              <div className={itemSpacingClass}>
                {selectedLongs.map((q, idx) => {
                  const resolved = resolveQuestionContent(q);
                  return (
                  <div
                    key={`${copyNum}-long-${q.id}`}
                    className={`group relative flex justify-between items-start border-b border-dotted border-slate-300 pb-0.5 hover:bg-slate-50 px-0.5 rounded ${baseFontClass}`}
                  >
                    <div className="no-print absolute top-0.5 right-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 z-20 bg-white/95 px-1 py-0.5 rounded shadow-xs border border-slate-200">
                      <button
                        type="button"
                        onClick={() => handleOpenPreviewEdit(q, idx)}
                        className="p-0.5 hover:bg-blue-50 text-blue-600 rounded transition-colors"
                        title="Edit question"
                      >
                        <Edit3 size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePreviewQuestion(q.id)}
                        className="p-0.5 hover:bg-rose-50 text-rose-600 rounded transition-colors"
                        title="Remove question"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                    <div className="flex-1 pr-3 space-y-0.5">
                      <p className="font-bold text-slate-950 whitespace-pre-line">
                        Q{idx + 1}. {resolved.promptText || q.questionText}
                      </p>
                      {isArabicOrSindhiScript(resolved.sindhiPromptText) && includeBilingual && (
                        <p className="text-emerald-950 font-bold font-sans text-right whitespace-pre-line" dir="rtl">
                          {resolved.sindhiPromptText}
                        </p>
                      )}
                      {resolved.tableData && (
                        <QuestionTableBlock tableData={resolved.tableData} variant="paper_compact" />
                      )}
                      {(q.diagramUrl || q.diagramSvg) && (
                        <QuestionDiagramBlock
                          diagramUrl={q.diagramUrl}
                          diagramSvg={q.diagramSvg}
                          diagramCaption={q.diagramCaption}
                          diagramWidthPercent={q.diagramWidthPercent}
                          variant="paper_compact"
                        />
                      )}
                    </div>
                    <span className="font-mono font-bold text-slate-800 shrink-0 text-[0.9em]">
                      [{q.marks} Marks]
                    </span>
                  </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Copy Footer */}
        <div className="paper-footer two-up-footer mt-auto pt-1 border-t-2 border-slate-900 flex justify-between items-center text-[8.5px] text-slate-900 font-bold">
          <span className="whitespace-nowrap font-mono">
            SEMIS: {settings.semisCode || 'N/A'} • {selectedSubject}
          </span>
          <span className="uppercase tracking-widest text-slate-900 font-black whitespace-nowrap text-[9px]">
            *** BEST OF LUCK ***
          </span>
          <span className="whitespace-nowrap truncate max-w-[40%] text-right">
            {settings.schoolName}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Print Specific CSS */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page {
            size: ${generatorMode === 'single_subject' && paperFormat === 'subjective_only' && subjectiveTwoPerPage && subjectiveTwoUpOrientation === 'side_by_side' ? 'A4 landscape' : 'A4 portrait'};
            margin: ${generatorMode === 'single_subject' && paperFormat === 'subjective_only' && subjectiveTwoPerPage ? '3.5mm 4mm 3.5mm 4mm' : '4mm 4mm 0mm 4mm'};
          }
          html, body {
            height: auto !important;
            min-height: 100% !important;
            overflow: visible !important;
            background: white !important;
            color: black !important;
            font-size: 8pt !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .printable-area {
            max-width: 100% !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
            overflow: visible !important;
            height: auto !important;
            max-height: none !important;
            display: block !important;
            transform: none !important;
            filter: none !important;
          }
          .two-up-page-wrapper.two-up-vertical {
            height: 288mm !important;
            max-height: 288mm !important;
            min-height: 288mm !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            overflow: hidden !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            page-break-after: avoid !important;
          }
          .two-up-page-wrapper.two-up-vertical .two-up-copy {
            height: 141mm !important;
            max-height: 141mm !important;
            overflow: hidden !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            box-sizing: border-box !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .two-up-page-wrapper.two-up-horizontal {
            height: 201mm !important;
            max-height: 201mm !important;
            min-height: 201mm !important;
            width: 100% !important;
            display: grid !important;
            grid-template-columns: 1fr auto 1fr !important;
            align-items: stretch !important;
            overflow: hidden !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            page-break-after: avoid !important;
          }
          .two-up-page-wrapper.two-up-horizontal .two-up-copy {
            height: 201mm !important;
            max-height: 201mm !important;
            overflow: hidden !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            box-sizing: border-box !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .mcq-print-grid {
            column-fill: auto !important;
            break-inside: auto !important;
            page-break-inside: auto !important;
          }
          .mcq-print-card {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            -webkit-column-break-inside: avoid !important;
            display: inline-block !important;
            width: 100% !important;
            margin-bottom: 1.5mm !important;
          }
          tfoot {
            display: table-footer-group !important;
          }
          .paper-footer:not(.two-up-footer) {
            position: fixed !important;
            bottom: 0 !important;
            left: 0 !important;
            right: 0 !important;
            width: 100% !important;
            background: #ffffff !important;
            z-index: 99999 !important;
            margin: 0 !important;
            padding: 1.5mm 4mm 1mm 4mm !important;
            border-top: 1.5px solid #0f172a !important;
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            font-size: 8.5pt !important;
            font-weight: bold !important;
            box-sizing: border-box !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .two-up-footer {
            position: static !important;
            width: 100% !important;
            background: #ffffff !important;
            margin-top: auto !important;
            padding-top: 1mm !important;
            border-top: 1.5px solid #0f172a !important;
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            font-size: 7.5pt !important;
            font-weight: bold !important;
          }
          .page-break-before {
            page-break-before: always !important;
            break-before: page !important;
          }
          .page-break-after {
            page-break-after: always !important;
            break-after: page !important;
          }
          .break-inside-avoid {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            -webkit-column-break-inside: avoid !important;
          }
          .printable-area table.paper-question-table {
            width: auto !important;
            min-width: 65% !important;
            max-width: 100% !important;
            border-collapse: collapse !important;
            border: 1px solid #0f172a !important;
            font-size: 9.5pt !important;
            margin: 4px 0 !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .printable-area .two-up-copy table.paper-question-table {
            font-size: 8pt !important;
            margin: 2px 0 !important;
          }
          .printable-area table.paper-question-table th,
          .printable-area table.paper-question-table td {
            border: 1px solid #1e293b !important;
            padding: 3px 6px !important;
            font-size: inherit !important;
            color: #0f172a !important;
          }
          .printable-area .two-up-copy table.paper-question-table th,
          .printable-area .two-up-copy table.paper-question-table td {
            padding: 1.5px 4px !important;
          }
          .printable-area .paper-question-diagram {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            margin: 4px 0 !important;
            max-width: 100% !important;
          }
          .printable-area .paper-question-diagram img {
            max-width: 100% !important;
            height: auto !important;
            object-fit: contain !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .printable-area .two-up-copy .paper-question-diagram img {
            max-height: 120px !important;
          }
        }
      ` }} />

      {/* Header Banner */}
      <div className="no-print bg-white border border-slate-200 p-5 md:p-6 rounded-xl shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileCode className="text-blue-600 shrink-0" size={22} />
            Institutional Exam Paper & Grand Test Generator
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Generate authentic single-subject papers or comprehensive <strong>Multi-Subject Grand Tests</strong> directly from your Question Bank. Edit or remove any question in real time before printing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigateToQuestionBank && (
            <button
              onClick={onNavigateToQuestionBank}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
            >
              <BookOpen size={15} />
              <span>Open Question Bank</span>
            </button>
          )}

          {/* Import Questions to Bank Button */}
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs transition-colors cursor-pointer"
            title="Import questions from CSV / Excel file or Scan Page"
          >
            <Upload size={15} />
            <span>Import Questions (CSV / Scan)</span>
          </button>

          <button
            onClick={() => {
              setSubjectiveImportInitialTab('scanner');
              setIsSubjectiveImportOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs transition-colors cursor-pointer"
            title="Scan Handwritten Pages or Import Subjective Questions + Diagrams"
          >
            <ScanLine size={15} />
            <span>Scan / Subjective Import</span>
          </button>

          <button
            onClick={() => {
              const isSubjective = generatorMode === 'single_subject' && paperFormat === 'subjective_only';
              setQuickAddForm(prev => ({
                ...prev,
                subject: selectedSubject,
                targetClass: selectedClass,
                type: isSubjective ? 'short' : 'mcq',
                marks: isSubjective ? 4 : 1
              }));
              setIsQuickAddOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold text-xs transition-colors cursor-pointer"
          >
            <Plus size={15} />
            <span>Add Question to Bank</span>
          </button>

          <button
            onClick={() => handleTranslatePaperQuestions(false)}
            disabled={isTranslatingPaper}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            title="Ensure 100% accurate Sindh Textbook Board Sindhi translations for all questions on this exam paper"
          >
            <Languages size={15} className={isTranslatingPaper ? 'animate-spin' : ''} />
            <span>{isTranslatingPaper ? 'Translating...' : 'Translate Paper (سنڌي ترجمو)'}</span>
          </button>

          <button
            onClick={() => handleArchivePaper(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
            title="Save Exam Paper to Digital Archive Vault"
          >
            <Archive size={15} />
            <span>Archive Paper</span>
          </button>

          {generatorMode === 'single_subject' && paperFormat === 'subjective_only' && (
            <button
              type="button"
              onClick={() => setSubjectiveTwoPerPage(prev => !prev)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-bold text-xs shadow-xs transition-all cursor-pointer border ${
                subjectiveTwoPerPage
                  ? 'bg-amber-400 hover:bg-amber-500 text-slate-950 border-amber-600 ring-2 ring-amber-300/60'
                  : 'bg-white hover:bg-amber-50 text-slate-800 border-amber-300'
              }`}
              title="Copy & fit 2 identical subjective papers on 1 A4 page"
            >
              <Copy size={15} />
              <span>
                {subjectiveTwoPerPage
                  ? '✓ 2 Copies on 1 Page (Active)'
                  : 'Copy 2 Papers on 1 Page'}
              </span>
            </button>
          )}

          <button
            onClick={handlePrintPaper}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Printer size={16} />
            <span>
              {generatorMode === 'single_subject'
                ? paperFormat === 'subjective_only'
                  ? `Print Subjective Paper (${selectedShorts.length + selectedLongs.length} Qs${subjectiveTwoPerPage ? ' • 2 Copies/Page' : ''})`
                  : `Print Paper (${selectedMcqs.length} MCQs)`
                : `Print Grand Test (${grandTestTotalQuestionsCount} Questions - ${grandTestCalculatedTotalMarks} Marks)`}
            </span>
          </button>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="no-print bg-slate-100 p-1.5 rounded-2xl border border-slate-200 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setGeneratorMode('single_subject')}
          className={`flex-1 min-w-[240px] py-3 px-4 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer ${
            generatorMode === 'single_subject'
              ? 'bg-white text-blue-900 shadow-md border border-blue-200'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          <FileText size={18} className={generatorMode === 'single_subject' ? 'text-blue-600' : 'text-slate-500'} />
          <div className="text-left">
            <div className="font-bold">Standard / Single Subject Paper</div>
            <div className="text-[10px] font-normal text-slate-500">
              One Subject (e.g. Science, Math, Sindhi) with custom MCQs & Subjective sections
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setGeneratorMode('grand_test')}
          className={`flex-1 min-w-[240px] py-3 px-4 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer ${
            generatorMode === 'grand_test'
              ? 'bg-white text-emerald-900 shadow-md border border-emerald-300 ring-2 ring-emerald-500/20'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          <Award size={18} className={generatorMode === 'grand_test' ? 'text-emerald-600' : 'text-slate-500'} />
          <div className="text-left">
            <div className="flex items-center gap-2">
              <span className="font-bold">Grand Test / Multi-Subject Assessment</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800 uppercase tracking-wider border border-emerald-300">
                Multi-Subject • Multi-Chapter
              </span>
            </div>
            <div className="text-[10px] font-normal text-slate-500">
              Class-wise test combining English, Sindhi, Urdu, Islamiyat, Math, Science, Computer
            </div>
          </div>
        </button>
      </div>

      {/* Archive Toast */}
      {archiveToast && (
        <div className="no-print p-3.5 bg-emerald-100 border border-emerald-400 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{archiveToast}</span>
        </div>
      )}

      {/* Translation Notification Status Toast */}
      {translationStatus && (
        <div className="no-print bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{translationStatus}</span>
          </div>
          <button
            onClick={() => setTranslationStatus(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. SINGLE SUBJECT CONFIGURATION PANEL                                      */}
      {/* ========================================================================= */}
      {generatorMode === 'single_subject' && (
        <div className="no-print bg-white border border-slate-200 p-5 rounded-xl shadow-xs space-y-4 animate-in fade-in">
          {/* Row 1: Subject, Class, Chapter, Paper Format, Time & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Subject (مضمون):</label>
              <select
                value={selectedSubject}
                onChange={(e) => {
                  setSelectedSubject(e.target.value);
                  setSelectedChapter('all');
                }}
                className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
              >
                {subjects.map(sub => (
                  <option key={sub.id} value={sub.name}>{sub.name}</option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-700 font-semibold">Class (درجو):</label>
                <button
                  type="button"
                  onClick={() => setClassScope(classScope === 'specific' ? 'all_classes' : 'specific')}
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                    classScope === 'all_classes'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                  title="Toggle between filtering questions by specific class or including all classes"
                >
                  {classScope === 'all_classes' ? 'All Classes Pool' : 'Selected Class'}
                </button>
              </div>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value as StudentClass)}
                className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
              >
                {ALL_CLASSES.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Chapter / Unit Filter:</label>
              <select
                value={selectedChapter}
                onChange={(e) => setSelectedChapter(e.target.value)}
                className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Chapters ({availableChapters.length} found)</option>
                {availableChapters.map(ch => (
                  <option key={ch} value={ch}>{ch}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Exam Term / Test Title:</label>
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={selectedTerm}
                  onChange={(e) => setSelectedTerm(e.target.value)}
                  placeholder="e.g. Class MCQs Test, Monthly Test..."
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-medium text-xs focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex flex-wrap gap-1">
                  {['Class MCQs Test', 'Chapter Complete Test', 'Monthly Test', 'Mid Term', 'Annual Examination'].map(termPreset => (
                    <button
                      key={termPreset}
                      type="button"
                      onClick={() => setSelectedTerm(termPreset)}
                      className={`text-[9px] px-1.5 py-0.5 rounded border font-semibold transition-colors cursor-pointer ${
                        selectedTerm === termPreset
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {termPreset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-700 font-semibold">Time Allowed:</label>
                <select
                  value={paperFormat}
                  onChange={(e) => setPaperFormat(e.target.value as any)}
                  className="bg-blue-50 border border-blue-200 text-blue-900 rounded px-1.5 py-0.5 font-bold text-[10px]"
                >
                  <option value="mcq_only">MCQ Only</option>
                  <option value="full">Composite</option>
                  <option value="subjective_only">Subjective</option>
                </select>
              </div>
              <input
                type="text"
                value={timeAllowed}
                onChange={(e) => setTimeAllowed(e.target.value)}
                placeholder="e.g. 45 Minutes, 1 Hour..."
                className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-medium text-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-700 font-semibold">Paper Date (تاريخ):</label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPaperDate('');
                      setShowPaperDate(true);
                    }}
                    className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border cursor-pointer transition-colors ${
                      showPaperDate && !paperDate
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                    }`}
                    title="Print a blank line for manual date entry"
                  >
                    Blank Line
                  </button>
                  <label className="flex items-center gap-1 text-[10px] font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPaperDate}
                      onChange={(e) => setShowPaperDate(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Show</span>
                  </label>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={paperDate}
                  onChange={(e) => {
                    setPaperDate(e.target.value);
                    if (e.target.value) setShowPaperDate(true);
                  }}
                  className="flex-1 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-mono font-semibold text-xs focus:ring-2 focus:ring-blue-500"
                />
                {!paperDate && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaperDate(new Date().toISOString().split('T')[0]);
                      setShowPaperDate(true);
                    }}
                    className="px-2 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer"
                  >
                    Today
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Real Question Bank Status & Selection Controls */}
          <div className="p-3.5 bg-slate-50/90 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="font-bold text-slate-900 text-xs">
                  Question Bank Status for {selectedSubject} ({classScope === 'all_classes' ? 'All Classes' : selectedClass}):
                </span>
                <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-mono font-bold text-[11px]">
                  {availableMcqs.length} MCQs
                </span>
                <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-mono font-bold text-[11px]">
                  {availableShorts.length} Short
                </span>
                <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-mono font-bold text-[11px]">
                  {availableLongs.length} Long
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsMcqPickerOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors cursor-pointer"
                >
                  <ListFilter size={14} />
                  <span>Pick & Select MCQs ({selectedMcqIds.length}/{availableMcqs.length})</span>
                </button>

                {paperFormat !== 'mcq_only' && (
                  <button
                    type="button"
                    onClick={() => setIsSubjectivePickerOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-800 text-white rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <FileText size={14} />
                    <span>Select Subjective</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick MCQ Selection Preset Bar */}
            {paperFormat !== 'subjective_only' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-slate-600 font-semibold text-[11px]">Quick MCQ Quantity:</span>
                    {[5, 10, 15, 20, 25, 50, 100].map(cnt => (
                      <button
                        key={cnt}
                        type="button"
                        disabled={availableMcqs.length === 0}
                        onClick={() => handleSelectExactMcqCount(cnt)}
                        className={`px-2 py-1 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                          selectedMcqIds.length === cnt
                            ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                            : cnt <= availableMcqs.length
                            ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            : 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {cnt} MCQs
                      </button>
                    ))}

                    <button
                      type="button"
                      disabled={availableMcqs.length === 0}
                      onClick={handleSelectAllAvailableMcqs}
                      className="px-2.5 py-1 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border border-emerald-300 transition-colors"
                    >
                      All in Bank ({availableMcqs.length})
                    </button>

                    <button
                      type="button"
                      disabled={selectedMcqIds.length === 0}
                      onClick={handleShuffleSelectedMcqs}
                      className="px-2 py-1 rounded text-[11px] font-medium bg-white text-slate-700 hover:bg-slate-100 border border-slate-300 flex items-center gap-1"
                      title="Randomly shuffle the order of selected MCQs"
                    >
                      <RefreshCw size={11} />
                      Shuffle Order
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-700">Currently Selected:</span>
                    <span className="font-mono font-black text-xs px-2 py-0.5 bg-blue-900 text-amber-300 rounded">
                      {selectedMcqs.length} MCQs
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Subjective Questions & Attempt Choice Configuration Bar */}
            {paperFormat !== 'mcq_only' && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-amber-800" />
                    <span className="font-bold text-slate-900 text-xs">
                      Subjective Questions & Choice Settings (سبجيڪٽو سوالن جي چوائس جا آپشن):
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddForm(prev => ({
                          ...prev,
                          subject: selectedSubject,
                          targetClass: selectedClass,
                          type: 'short',
                          marks: 4
                        }));
                        setIsQuickAddOpen(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                    >
                      <Plus size={13} />
                      <span>Add Short/Long + Diagram</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubjectiveImportInitialTab('scanner');
                        setIsSubjectiveImportOpen(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-300 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                    >
                      <ScanLine size={13} />
                      <span>Scan Page / Import</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSubjectivePickerOpen(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-bold text-xs shadow-xs transition-colors cursor-pointer"
                    >
                      <ListFilter size={13} />
                      <span>Pick & Select Questions ({selectedShorts.length} Short, {selectedLongs.length} Long)</span>
                    </button>
                  </div>
                </div>

                {/* 2-Papers-on-1-Page Copy & Fit Option (Specifically for Subjective / Descriptive Papers) */}
                {paperFormat === 'subjective_only' && (
                  <div className={`p-3 rounded-xl border-2 transition-all ${
                    subjectiveTwoPerPage
                      ? 'bg-amber-50/90 border-amber-400 shadow-xs'
                      : 'bg-white border-slate-200'
                  }`}>
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex items-start sm:items-center gap-2.5">
                        <div className={`p-2 rounded-lg shrink-0 ${subjectiveTwoPerPage ? 'bg-amber-500 text-slate-950' : 'bg-blue-50 text-blue-700'}`}>
                          <Copy size={18} />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-xs text-slate-900">
                              Duplicate & Fit 2 Same Papers on 1 Page (هڪ پيج تي ۲ ساڳيا سبجيڪٽو پيپر پرنٽ ڪريو)
                            </span>
                            {subjectiveTwoPerPage && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                                ✓ 2-in-1 Copy Active
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Copy the generated descriptive paper and fit 2 identical copies cleanly onto one A4 sheet for economical printing and easy cutting.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSubjectiveTwoPerPage(false)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                            !subjectiveTwoPerPage
                              ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          1 Paper / Page
                        </button>
                        <button
                          type="button"
                          onClick={() => setSubjectiveTwoPerPage(true)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                            subjectiveTwoPerPage
                              ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs ring-2 ring-amber-300/60'
                              : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          <Copy size={13} />
                          <span>2 Same Copies on 1 Page (×2)</span>
                        </button>
                      </div>
                    </div>

                    {subjectiveTwoPerPage && (
                      <div className="mt-2.5 pt-2.5 border-t border-amber-200 flex flex-wrap items-center gap-4 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-amber-950 text-[11px]">Split Layout:</span>
                          <div className="inline-flex rounded-lg border border-amber-300 bg-white p-0.5">
                            <button
                              type="button"
                              onClick={() => setSubjectiveTwoUpOrientation('vertical_stack')}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                subjectiveTwoUpOrientation === 'vertical_stack'
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'text-slate-600 hover:bg-amber-50'
                              }`}
                            >
                              Top & Bottom (A4 Portrait)
                            </button>
                            <button
                              type="button"
                              onClick={() => setSubjectiveTwoUpOrientation('side_by_side')}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                subjectiveTwoUpOrientation === 'side_by_side'
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'text-slate-600 hover:bg-amber-50'
                              }`}
                            >
                              Side by Side (A4 Landscape)
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-bold text-amber-950 text-[11px]">Fit Density (پيج فٽ سائيز):</span>
                          <select
                            value={subjectiveTwoUpScale}
                            onChange={(e) => setSubjectiveTwoUpScale(e.target.value as any)}
                            className="bg-white border border-amber-300 text-slate-900 rounded-lg px-2.5 py-1 font-bold text-[11px] focus:ring-2 focus:ring-amber-400"
                          >
                            <option value="1">100% Standard Fit</option>
                            <option value="0.92">92% Compact Fit (Recommended)</option>
                            <option value="0.84">84% Tight Fit (More Questions)</option>
                            <option value="0.76">76% Ultra Fit (Max Questions)</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Section B / Short Questions Choice */}
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                        <span className="font-bold text-slate-800 text-xs">
                          {paperFormat === 'subjective_only' ? "Section 'A' (Short Questions)" : "Section 'B' (Short Questions)"}
                        </span>
                      </div>
                      <span className="bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded text-[10.5px] font-mono font-bold">
                        {selectedShorts.length} in Paper
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600 font-semibold">Questions to Attempt (حل ڪرڻ لاءِ گهربل سوال):</span>
                        <span className="font-mono font-black text-blue-900 bg-blue-100 px-2 py-0.5 rounded text-[11px]">
                          {shortAttemptMode === 'all' || effectiveShortAttemptCount >= selectedShorts.length 
                            ? `All (${selectedShorts.length})` 
                            : `Attempt Any ${effectiveShortAttemptCount} of ${selectedShorts.length}`}
                        </span>
                      </div>

                      {/* Quick Choice Buttons for Short Questions */}
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setShortAttemptMode('all')}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                            shortAttemptMode === 'all' || effectiveShortAttemptCount >= selectedShorts.length
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          All ({selectedShorts.length})
                        </button>
                        {Array.from({ length: selectedShorts.length }, (_, i) => i + 1).map(cnt => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => {
                              setShortAttemptMode('choice');
                              setShortAttemptCount(cnt);
                            }}
                            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                              shortAttemptMode === 'choice' && effectiveShortAttemptCount === cnt
                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            Any {cnt}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center justify-between text-[10.5px] text-slate-500 pt-1 border-t border-slate-100">
                        <span>Section Marks: <strong className="text-slate-900">{shortSectionMarks} Marks</strong> ({effectiveShortAttemptCount} × {selectedShorts[0]?.marks || 4})</span>
                        <button
                          type="button"
                          onClick={() => setIsEditingShortInstruction(!isEditingShortInstruction)}
                          className="text-blue-600 hover:underline font-semibold text-[10px]"
                        >
                          {isEditingShortInstruction ? 'Hide Custom Note' : '✏️ Edit Instruction Note'}
                        </button>
                      </div>

                      {isEditingShortInstruction && (
                        <div className="space-y-1.5 pt-1.5 bg-blue-50/50 p-2 rounded-lg border border-blue-200 animate-in fade-in">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-700">English Instruction:</label>
                            <input
                              type="text"
                              value={shortCustomInstruction}
                              onChange={(e) => setShortCustomInstruction(e.target.value)}
                              placeholder={`${paperFormat === 'subjective_only' ? '' : 'Q2. '}Attempt any ${effectiveShortAttemptCount} questions from the following. All questions carry equal marks:`}
                              className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-emerald-900 text-right" dir="rtl">سنڌي هدايت (Sindhi Instruction):</label>
                            <input
                              type="text"
                              dir="rtl"
                              value={shortCustomInstructionSindhi}
                              onChange={(e) => setShortCustomInstructionSindhi(e.target.value)}
                              placeholder={`${paperFormat === 'subjective_only' ? '' : 'سوال 2: '}هيٺ ڏنل مان ڪنهن به ${effectiveShortAttemptCount} سوالن جا مختصر جواب لکو:`}
                              className="w-full bg-white border border-emerald-300 rounded px-2 py-1 text-[11px] font-sans text-right"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section C / Long Questions Choice */}
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
                        <span className="font-bold text-slate-800 text-xs">
                          {paperFormat === 'subjective_only' ? "Section 'B' (Descriptive / Long)" : "Section 'C' (Descriptive / Long)"}
                        </span>
                      </div>
                      <span className="bg-purple-50 text-purple-800 border border-purple-200 px-2 py-0.5 rounded text-[10.5px] font-mono font-bold">
                        {selectedLongs.length} in Paper
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600 font-semibold">Questions to Attempt (حل ڪرڻ لاءِ گهربل سوال):</span>
                        <span className="font-mono font-black text-purple-900 bg-purple-100 px-2 py-0.5 rounded text-[11px]">
                          {longAttemptMode === 'all' || effectiveLongAttemptCount >= selectedLongs.length 
                            ? `All (${selectedLongs.length})` 
                            : `Attempt Any ${effectiveLongAttemptCount} of ${selectedLongs.length}`}
                        </span>
                      </div>

                      {/* Quick Choice Buttons for Long Questions */}
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setLongAttemptMode('all')}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                            longAttemptMode === 'all' || effectiveLongAttemptCount >= selectedLongs.length
                              ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          All ({selectedLongs.length})
                        </button>
                        {Array.from({ length: selectedLongs.length }, (_, i) => i + 1).map(cnt => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => {
                              setLongAttemptMode('choice');
                              setLongAttemptCount(cnt);
                            }}
                            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                              longAttemptMode === 'choice' && effectiveLongAttemptCount === cnt
                                ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                                : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            Any {cnt}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center justify-between text-[10.5px] text-slate-500 pt-1 border-t border-slate-100">
                        <span>Section Marks: <strong className="text-slate-900">{longSectionMarks} Marks</strong> ({effectiveLongAttemptCount} × {selectedLongs[0]?.marks || 8})</span>
                        <button
                          type="button"
                          onClick={() => setIsEditingLongInstruction(!isEditingLongInstruction)}
                          className="text-purple-600 hover:underline font-semibold text-[10px]"
                        >
                          {isEditingLongInstruction ? 'Hide Custom Note' : '✏️ Edit Instruction Note'}
                        </button>
                      </div>

                      {isEditingLongInstruction && (
                        <div className="space-y-1.5 pt-1.5 bg-purple-50/50 p-2 rounded-lg border border-purple-200 animate-in fade-in">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-700">English Instruction:</label>
                            <input
                              type="text"
                              value={longCustomInstruction}
                              onChange={(e) => setLongCustomInstruction(e.target.value)}
                              placeholder={`Attempt any ${effectiveLongAttemptCount} questions in detail with diagrams where necessary:`}
                              className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-emerald-900 text-right" dir="rtl">سنڌي هدايت (Sindhi Instruction):</label>
                            <input
                              type="text"
                              dir="rtl"
                              value={longCustomInstructionSindhi}
                              onChange={(e) => setLongCustomInstructionSindhi(e.target.value)}
                              placeholder={`ضرورت موجب خاڪا (ڊائگرام) ٺاهي ڪنهن به ${effectiveLongAttemptCount} سوالن جا تفصيلي جواب لکو:`}
                              className="w-full bg-white border border-emerald-300 rounded px-2 py-1 text-[11px] font-sans text-right"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Formatting Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 text-xs pt-2 border-t border-slate-100 bg-slate-50/50 p-2.5 rounded-lg">
            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Font Size:</label>
              <select
                value={fontSize}
                onChange={(e) => setFontSize(e.target.value as any)}
                className="w-full bg-white border border-slate-200 text-slate-900 rounded px-2 py-1 font-medium"
              >
                <option value="7pt">7 pt (Ultra Compact)</option>
                <option value="8pt">8 pt (Recommended)</option>
                <option value="9pt">9 pt (Normal)</option>
                <option value="10pt">10 pt (Large)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Columns (ڪالم):</label>
              <select
                value={mcqColumns}
                onChange={(e) => setMcqColumns(parseInt(e.target.value, 10))}
                className="w-full bg-white border border-slate-200 text-slate-900 rounded px-2 py-1 font-bold text-blue-700"
              >
                <option value={2}>2 Columns (Standard / 2 ڪالم)</option>
                <option value={1}>1 Column (سنگل ڪالم)</option>
                <option value={3}>3 Columns (3 ڪالم)</option>
                <option value={4}>4 Columns (4 ڪالم)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Column Flow (نمبرنگ ونڊ):</label>
              <select
                value={mcqOrderFlow}
                onChange={(e) => setMcqOrderFlow(e.target.value as any)}
                className="w-full bg-white border border-slate-200 text-slate-900 rounded px-2 py-1 font-semibold text-emerald-800"
              >
                <option value="down_columns">Down Columns (1-5 Left, 6-10 Right)</option>
                <option value="across_rows">Across Rows (1, 2, 3, 4, 5...)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Spacing / Gap (وٿي):</label>
              <select
                value={mcqGap}
                onChange={(e) => setMcqGap(e.target.value as any)}
                className="w-full bg-white border border-slate-200 text-slate-900 rounded px-2 py-1 font-medium"
              >
                <option value="ultra_compact">Ultra Compact (گهٽ ۾ گهٽ وٿي)</option>
                <option value="compact">Compact (Tight / تنگ وٿي)</option>
                <option value="normal">Normal</option>
                <option value="relaxed">Relaxed (وڏي وٿي)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Options Row:</label>
              <select
                value={optionsLayout}
                onChange={(e) => setOptionsLayout(e.target.value as any)}
                className="w-full bg-white border border-slate-200 text-slate-900 rounded px-2 py-1 font-semibold text-blue-700"
              >
                <option value="single_row">1 Row (Force Single)</option>
                <option value="auto">Auto Wrap</option>
                <option value="two_columns">2 Columns (2x2)</option>
                <option value="stacked">Vertical Stack</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Page Flow:</label>
              <select
                value={pageFlowMode}
                onChange={(e) => setPageFlowMode(e.target.value as any)}
                className="w-full bg-white border border-slate-200 text-slate-900 rounded px-2 py-1 font-medium text-emerald-800"
              >
                <option value="natural">Fill to Bottom (Natural)</option>
                <option value="forced_split">Force 2-Page Split</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Bilingual Text:</label>
              <select
                value={includeBilingual ? 'yes' : 'no'}
                onChange={(e) => setIncludeBilingual(e.target.value === 'yes')}
                className="w-full bg-white border border-slate-200 text-slate-900 rounded px-2 py-1 font-medium"
              >
                <option value="yes">Sindhi & English</option>
                <option value="no">English Only</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Answer Key View:</label>
              <button
                type="button"
                onClick={() => setShowAnswerKey(!showAnswerKey)}
                className={`w-full py-1 px-2 rounded font-bold text-[11px] flex items-center justify-center gap-1 border transition-colors ${
                  showAnswerKey
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <KeyRound size={12} />
                <span>{showAnswerKey ? 'Hide Key' : 'Show Answer Key'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. GRAND TEST MULTI-SUBJECT & MULTI-CHAPTER BUILDER PANEL                */}
      {/* ========================================================================= */}
      {generatorMode === 'grand_test' && (
        <div className="no-print bg-white border-2 border-emerald-300 p-5 md:p-6 rounded-2xl shadow-sm space-y-5 animate-in fade-in">
          {/* Top Config Row: Class, Grand Test Title, Duration, Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block text-slate-800 font-bold mb-1">Target Class (درجو):</label>
              <select
                value={grandTestClass}
                onChange={(e) => {
                  const newClass = e.target.value as StudentClass;
                  setGrandTestClass(newClass);
                  setGrandTestTitle(`${newClass} Comprehensive Grand Test (گرينڊ ٽيسٽ)`);
                }}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3 py-2 font-bold text-sm focus:ring-2 focus:ring-emerald-500"
              >
                {ALL_CLASSES.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-800 font-bold mb-1">Grand Test Title / Heading:</label>
              <input
                type="text"
                value={grandTestTitle}
                onChange={(e) => setGrandTestTitle(e.target.value)}
                placeholder="e.g. Class 6 Grand Test Assessment"
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3 py-2 font-bold text-xs focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-slate-800 font-bold mb-1">Time Allowed (امتحان جو وقت):</label>
              <input
                type="text"
                value={grandTestTime}
                onChange={(e) => setGrandTestTime(e.target.value)}
                placeholder="e.g. 2 Hours, 2.5 Hours..."
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3 py-2 font-bold text-xs focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-800 font-bold">Test Date (تاريخ):</label>
                <label className="flex items-center gap-1 text-[10px] font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPaperDate}
                    onChange={(e) => setShowPaperDate(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Show on Paper</span>
                </label>
              </div>
              <input
                type="date"
                value={grandTestDate}
                onChange={(e) => setGrandTestDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3 py-2 font-bold text-xs focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Quick Presets Bar */}
          <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-emerald-950 flex items-center gap-1.5 mr-1">
                <Zap size={15} className="text-emerald-700" />
                <span>Class Presets:</span>
              </span>
              <button
                type="button"
                onClick={() => handleGrandTestPreset('primary_3')}
                className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg font-bold transition-colors cursor-pointer"
                title="Primary Class 1-3 (English, Sindhi, Math)"
              >
                Primary 3 Subjects (30 MCQs)
              </button>
              <button
                type="button"
                onClick={() => handleGrandTestPreset('primary_4')}
                className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg font-bold transition-colors cursor-pointer"
                title="Primary Class 3-4 (English, Sindhi, Math, Islamiyat)"
              >
                Primary 4 Subjects (40 MCQs)
              </button>
              <button
                type="button"
                onClick={() => handleGrandTestPreset('5_subjects_50')}
                className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg font-bold transition-colors cursor-pointer"
              >
                5 Core Subjects (50 MCQs)
              </button>
              <button
                type="button"
                onClick={() => handleGrandTestPreset('class6_core6')}
                className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg font-bold transition-colors cursor-pointer"
              >
                6 Core Subjects (60 MCQs)
              </button>
              <button
                type="button"
                onClick={() => handleGrandTestPreset('class6_core7')}
                className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg font-bold transition-colors cursor-pointer"
              >
                7 Subjects (70 MCQs)
              </button>
              <button
                type="button"
                onClick={() => handleGrandTestPreset('all8')}
                className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg font-bold transition-colors cursor-pointer"
              >
                All Subjects (80 MCQs)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-bold text-emerald-900">Total Grand Test Allocation:</span>
              <span className="font-mono font-black text-xs px-3 py-1 bg-emerald-900 text-amber-300 rounded-lg shadow-xs">
                {grandTestTotalQuestionsCount} Questions • {grandTestCalculatedTotalMarks} Marks
              </span>
            </div>
          </div>

          {/* Question Bank Inventory & Import/Template Toolbar for Grand Test Class */}
          <div className="p-3.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-300 rounded-xl space-y-2.5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-emerald-950 text-xs flex items-center gap-1.5">
                    <Library size={15} className="text-emerald-700" />
                    <span>Question Bank Inventory ({grandTestClass}):</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {grandTestSubjects.filter(s => s.selected).map(s => {
                      const pool = getQuestionsForSubject(s.name, grandTestClass, s.selectedChapters, grandTestScope);
                      const mcqCount = pool.filter(q => q.type === 'mcq').length;
                      const hasEnough = mcqCount >= s.mcqCount;
                      return (
                        <span
                          key={s.id}
                          className={`text-[10.5px] font-mono px-2 py-0.5 rounded-md border font-bold flex items-center gap-1 ${
                            hasEnough
                              ? 'bg-emerald-100/90 text-emerald-900 border-emerald-300'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}
                        >
                          <span>{s.name.split(' ')[0]}:</span>
                          <span>{mcqCount} Qs</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
                <p className="text-[11px] text-slate-600">
                  Select any subjects for this class, set custom MCQ quantities, or add new subjects to your Grand Test.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(true)}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="Upload CSV / Excel questions sheet for Grand Test"
                >
                  <Upload size={14} />
                  <span>Import Grand Test (CSV)</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadGrandTestCsvTemplate}
                  className="px-3.5 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="Download pre-filled Multi-Subject CSV Template for Excel"
                >
                  <Download size={14} />
                  <span>Grand Test Template (CSV)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Subject & Chapter Selection Matrix */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Sliders size={16} className="text-emerald-700" />
                  <span>Subject Choice & Quantity Settings ({grandTestSubjects.filter(s => s.selected).length} Active):</span>
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleSelectAllGrandTestSubjects}
                    className="px-2 py-0.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded text-[10.5px] font-bold transition-colors cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={handleDeselectAllGrandTestSubjects}
                    className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[10.5px] font-bold transition-colors cursor-pointer"
                  >
                    Deselect All
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddGrandTestSubjectOpen(true)}
                    className="px-2.5 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10.5px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <Plus size={12} />
                    <span>+ Add Custom Subject</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetGrandTestSubjectsToDefault}
                    className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded text-[10.5px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                    title="Restore default syllabus subjects list"
                  >
                    <RefreshCw size={11} />
                    <span>Reset Defaults</span>
                  </button>
                </div>
              </div>

              {/* Bulk MCQ Count Setters and Scope */}
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-slate-600 font-semibold">Set All:</span>
                  {[5, 10, 15, 20].map(cnt => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => handleSetAllGrandTestMcqCounts(cnt)}
                      className="px-1.5 py-0.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded text-[10.5px] font-semibold cursor-pointer"
                      title={`Set all active subjects to ${cnt} MCQs`}
                    >
                      {cnt} Qs
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 pl-2 border-l border-slate-200">
                  <span className="text-slate-500 text-[11px]">Pool:</span>
                  <button
                    type="button"
                    onClick={() => setGrandTestScope(grandTestScope === 'specific' ? 'all_classes' : 'specific')}
                    className={`px-2 py-0.5 rounded font-bold transition-colors ${
                      grandTestScope === 'all_classes'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {grandTestScope === 'all_classes' ? 'All Classes Pool' : `${grandTestClass} Only`}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {grandTestSubjects.map(sub => {
                const chapters = getSubjectChapters(sub.name);
                const subPool = getQuestionsForSubject(sub.name, grandTestClass, sub.selectedChapters, grandTestScope);
                const availableCount = subPool.filter(q => q.type === 'mcq').length;

                return (
                  <div
                    key={sub.id}
                    className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between ${
                      sub.selected
                        ? 'bg-emerald-50/40 border-emerald-300 shadow-xs ring-1 ring-emerald-500/20'
                        : 'bg-slate-50/70 border-slate-200 opacity-60'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={sub.selected}
                            onChange={() => handleToggleGrandTestSubject(sub.id)}
                            className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                          <div>
                            <span className="font-bold text-slate-900 text-xs">{sub.name}</span>
                            <span className="block text-[10px] text-emerald-800 font-sans font-semibold" dir="rtl">
                              {sub.sindhiName}
                            </span>
                          </div>
                        </label>

                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-mono font-bold bg-white text-slate-700 px-2 py-0.5 rounded border border-slate-200" title="Available in Question Bank">
                            Bank: {availableCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveGrandTestSubject(sub.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                            title="Remove subject from this test"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {sub.selected && (
                        <div className="mt-3 pt-2.5 border-t border-emerald-200/60 space-y-2.5 text-xs">
                          {/* MCQs Allocation and Marks */}
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-600 font-medium text-[11px]">MCQs:</span>
                              {[5, 10, 15, 20].map(cnt => (
                                <button
                                  key={cnt}
                                  type="button"
                                  onClick={() => handleGrandTestMcqCountChange(sub.id, cnt)}
                                  className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold border transition-colors cursor-pointer ${
                                    sub.mcqCount === cnt && sub.selectedQuestionIds.length === 0
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                  }`}
                                >
                                  {cnt}
                                </button>
                              ))}
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={sub.mcqCount}
                                onChange={(e) => handleGrandTestMcqCountChange(sub.id, Number(e.target.value) || 1)}
                                className="w-12 px-1 py-0.5 bg-white border border-slate-300 rounded font-bold text-center text-xs"
                                title="Set any custom number of questions for this subject"
                              />
                            </div>

                            <div className="flex items-center gap-1">
                              <span className="text-[10px] font-bold text-slate-600">Marks:</span>
                              <input
                                type="number"
                                min={1}
                                max={10}
                                value={sub.marksPerMcq}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 1;
                                  setGrandTestSubjects(prev =>
                                    prev.map(s => (s.id === sub.id ? { ...s, marksPerMcq: val } : s))
                                  );
                                }}
                                className="w-10 px-1 py-0.5 bg-white border border-slate-300 rounded font-bold text-center text-xs"
                              />
                            </div>
                          </div>

                          {/* Chapter Multi-Select Chips */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-slate-700">Chapters:</span>
                              <span className="text-[10px] text-slate-500 font-mono">
                                {sub.selectedChapters.includes('all') ? 'All' : `${sub.selectedChapters.length} Selected`}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto p-1 bg-white rounded-lg border border-emerald-100">
                              <button
                                type="button"
                                onClick={() => handleGrandTestChapterToggle(sub.id, 'all')}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                                  sub.selectedChapters.includes('all')
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                All
                              </button>
                              {chapters.map(ch => {
                                const isChSelected = !sub.selectedChapters.includes('all') && sub.selectedChapters.includes(ch);
                                return (
                                  <button
                                    key={ch}
                                    type="button"
                                    onClick={() => handleGrandTestChapterToggle(sub.id, ch)}
                                    className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors truncate max-w-[140px] cursor-pointer ${
                                      isChSelected
                                        ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                    }`}
                                    title={ch}
                                  >
                                    {ch}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {sub.selected && (
                      <div className="mt-2.5 pt-2 border-t border-emerald-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPickerSearch('');
                            setActiveGrandTestPickerSubjectId(sub.id);
                          }}
                          className={`flex-1 flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            sub.selectedQuestionIds.length > 0
                              ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-2xs'
                              : 'bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                          }`}
                        >
                          <ListFilter size={13} />
                          <span>
                            {sub.selectedQuestionIds.length > 0
                              ? `Selected (${sub.selectedQuestionIds.length} Picked)`
                              : `Pick Questions (${availableCount})`}
                          </span>
                        </button>

                        {sub.selectedQuestionIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setGrandTestSubjects(prev =>
                                prev.map(s => (s.id === sub.id ? { ...s, selectedQuestionIds: [] } : s))
                              );
                            }}
                            className="text-[10px] text-slate-500 hover:text-rose-600 underline font-semibold cursor-pointer px-1"
                            title="Switch back to Automatic Picking"
                          >
                            Reset Auto
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Add New Subject Card */}
              <div
                onClick={() => setIsAddGrandTestSubjectOpen(true)}
                className="p-4 rounded-xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/30 hover:bg-emerald-50 flex flex-col items-center justify-center gap-2 cursor-pointer transition-all min-h-[140px] text-center group"
              >
                <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Plus size={20} />
                </div>
                <div>
                  <span className="font-bold text-slate-800 text-xs block">+ Add Another Subject</span>
                  <span className="text-[10px] text-emerald-800 font-sans block" dir="rtl">نئون مضمون شامل ڪريو</span>
                </div>
              </div>
            </div>
          </div>

          {/* Grand Test Layout Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs pt-3 border-t border-emerald-200 bg-emerald-50/50 p-2.5 rounded-xl">
            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Font Size (فونٽ سائيز):</label>
              <select
                value={fontSize}
                onChange={(e) => setFontSize(e.target.value as any)}
                className="w-full bg-white border border-slate-300 text-slate-900 rounded px-2 py-1 font-medium"
              >
                <option value="7pt">7 pt (Ultra Compact)</option>
                <option value="8pt">8 pt (Recommended / مناسب)</option>
                <option value="9pt">9 pt (Normal)</option>
                <option value="10pt">10 pt (Large)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Columns per Subject (ڪالم):</label>
              <select
                value={mcqColumns}
                onChange={(e) => setMcqColumns(parseInt(e.target.value, 10))}
                className="w-full bg-white border border-slate-300 text-slate-900 rounded px-2 py-1 font-bold text-emerald-800"
              >
                <option value={2}>2 Columns (Standard / 2 ڪالم)</option>
                <option value={1}>1 Column (سنگل ڪالم)</option>
                <option value={3}>3 Columns (3 ڪالم)</option>
                <option value={4}>4 Columns (4 ڪالم)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Column Flow (نمبرنگ ونڊ):</label>
              <select
                value={mcqOrderFlow}
                onChange={(e) => setMcqOrderFlow(e.target.value as any)}
                className="w-full bg-white border border-slate-300 text-slate-900 rounded px-2 py-1 font-semibold text-emerald-800"
              >
                <option value="down_columns">Down Columns (1-5 Left, 6-10 Right)</option>
                <option value="across_rows">Across Rows (1, 2, 3, 4, 5...)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Question Spacing (وٿي):</label>
              <select
                value={mcqGap}
                onChange={(e) => setMcqGap(e.target.value as any)}
                className="w-full bg-white border border-slate-300 text-slate-900 rounded px-2 py-1 font-medium"
              >
                <option value="ultra_compact">Ultra Compact (گهٽ ۾ گهٽ وٿي)</option>
                <option value="compact">Compact (Standard / تنگ وٿي)</option>
                <option value="normal">Normal</option>
                <option value="relaxed">Relaxed (وڏي وٿي)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Options Layout:</label>
              <select
                value={optionsLayout}
                onChange={(e) => setOptionsLayout(e.target.value as any)}
                className="w-full bg-white border border-slate-300 text-slate-900 rounded px-2 py-1 font-semibold text-emerald-800"
              >
                <option value="single_row">1 Row (Force Single)</option>
                <option value="auto">Auto Wrap</option>
                <option value="two_columns">2 Columns (2x2)</option>
                <option value="stacked">Vertical Stack</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Bilingual Text:</label>
              <select
                value={includeBilingual ? 'yes' : 'no'}
                onChange={(e) => setIncludeBilingual(e.target.value === 'yes')}
                className="w-full bg-white border border-slate-300 text-slate-900 rounded px-2 py-1 font-medium"
              >
                <option value="yes">Sindhi & English</option>
                <option value="no">English Only</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-0.5 text-[11px]">Answer Key View:</label>
              <button
                type="button"
                onClick={() => setShowAnswerKey(!showAnswerKey)}
                className={`w-full py-1 px-2 rounded font-bold text-[11px] flex items-center justify-center gap-1 border transition-colors cursor-pointer ${
                  showAnswerKey
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <KeyRound size={12} />
                <span>{showAnswerKey ? 'Hide Key' : 'Show Answer Key'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. PRINTABLE EXAM PAPER / GRAND TEST CANVAS CONTAINER                     */}
      {/* ========================================================================= */}
      <div
        id="paper-generator-printable-area"
        className={`printable-area bg-white text-slate-950 rounded-2xl shadow-xl border-2 border-slate-900 p-6 md:p-8 mx-auto relative text-xs print:p-0 print:border-none print:shadow-none flex flex-col justify-between ${
          generatorMode === 'single_subject' && paperFormat === 'subjective_only' && subjectiveTwoPerPage && subjectiveTwoUpOrientation === 'side_by_side'
            ? 'max-w-[297mm] min-h-[205mm]'
            : 'max-w-[210mm] min-h-[297mm]'
        }`}
      >
        {generatorMode === 'single_subject' && paperFormat === 'subjective_only' && subjectiveTwoPerPage ? (
          selectedShorts.length === 0 && selectedLongs.length === 0 ? (
            <div className="py-16 text-center text-slate-400 space-y-3 no-print">
              <AlertCircle size={44} className="mx-auto text-slate-300" />
              <p className="font-bold text-sm text-slate-700">No subjective questions selected for this exam paper.</p>
              <p className="text-xs text-slate-500">Pick Short or Long questions from the Question Bank above to generate 2 copies on 1 page.</p>
            </div>
          ) : subjectiveTwoUpOrientation === 'side_by_side' ? (
            <div className="two-up-page-wrapper two-up-horizontal grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2 items-stretch">
              {renderSubjectiveTwoUpCopy(1)}
              <div className="flex md:flex-col items-center justify-center py-1 px-1">
                <div className="w-full h-px md:w-px md:h-full border-t-2 md:border-t-0 md:border-l-2 border-dashed border-slate-400 relative flex items-center justify-center">
                  <span className="bg-white p-1 text-slate-500">
                    <Scissors size={12} className="md:rotate-90" />
                  </span>
                </div>
              </div>
              {renderSubjectiveTwoUpCopy(2)}
            </div>
          ) : (
            <div className="two-up-page-wrapper two-up-vertical flex flex-col justify-between gap-2">
              {renderSubjectiveTwoUpCopy(1)}
              <div className="relative flex items-center justify-center py-0.5">
                <div className="w-full border-t-2 border-dashed border-slate-400" />
                <span className="absolute bg-white px-2 text-[9px] font-bold text-slate-500 flex items-center gap-1 uppercase tracking-wider">
                  <Scissors size={11} />
                  <span>Cut Here / هتان ڪٽيو</span>
                </span>
              </div>
              {renderSubjectiveTwoUpCopy(2)}
            </div>
          )
        ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="p-0 font-normal text-left border-0">
                {/* School & Assessment Header */}
                <div className="relative z-10 border-b-2 border-slate-900 pb-2 mb-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="shrink-0">
                      <SchoolLogo size={80} />
                    </div>

                    <div className="text-center flex-1">
                      <h4 className="text-[11px] font-sans font-bold text-slate-800 tracking-wide" dir="rtl">
                        اسڪول ايڊيوڪيشن اينڊ لٽريسي ڊپارٽمينٽ، حڪومت سنڌ
                      </h4>
                      <h2 className="text-sm sm:text-base font-black uppercase text-slate-950 tracking-wider">
                        {settings.schoolName}
                      </h2>
                      <p className="text-[10px] font-mono text-slate-700 font-bold">
                        SEMIS CODE: {settings.semisCode} • TALUKA: {settings.taluka || 'Khipro'} • DISTRICT: {settings.district || 'Sanghar'}
                      </p>

                      <div className="mt-1 inline-block px-4 py-0.5 bg-slate-900 text-white font-black rounded text-xs uppercase tracking-widest">
                        {generatorMode === 'single_subject'
                          ? `${selectedTerm} — ${selectedSubject}`
                          : grandTestTitle}
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono text-[10.5px] space-y-0.5">
                      <div className="font-bold">
                        Class: <span className="bg-slate-100 px-1.5 py-0.5 border border-slate-300 rounded font-black">{generatorMode === 'single_subject' ? selectedClass : grandTestClass}</span>
                      </div>
                      {showPaperDate && (
                        <div>
                          Date:{' '}
                          <strong>
                            {(generatorMode === 'single_subject' ? paperDate : grandTestDate) ? (
                              formatPaperDateDisplay(generatorMode === 'single_subject' ? paperDate : grandTestDate)
                            ) : (
                              <span className="border-b border-dotted border-slate-700 inline-block w-16"></span>
                            )}
                          </strong>
                        </div>
                      )}
                      <div>
                        Time: <strong>{generatorMode === 'single_subject' ? timeAllowed : grandTestTime}</strong>
                      </div>
                      <div>
                        Max Marks: <strong className="text-blue-950 text-xs">{generatorMode === 'single_subject' ? singleCalculatedTotal : grandTestCalculatedTotalMarks}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Candidate Information Strip */}
                <div className="relative z-10 grid grid-cols-3 gap-2 bg-slate-100/80 p-2 border border-slate-400 text-[10.5px] font-bold mb-2">
                  <div>
                    Student's Name: <span className="border-b border-dotted border-slate-700 inline-block w-28"></span>
                  </div>
                  <div>
                    Father's Name: <span className="border-b border-dotted border-slate-700 inline-block w-28"></span>
                  </div>
                  <div>
                    Roll No: <span className="border-b border-dotted border-slate-700 inline-block w-12"></span> Sec: <span className="border-b border-dotted border-slate-700 inline-block w-8"></span>
                  </div>
                </div>

                {/* Instructions */}
                <div className="relative z-10 text-[9.5px] text-slate-700 font-semibold italic pb-1.5 border-b border-slate-300 mb-2">
                  {generatorMode === 'single_subject' && paperFormat === 'subjective_only'
                    ? 'Instructions: Attempt questions according to the instructions given in each section. Write neat and clear answers.'
                    : 'Instructions: Attempt all questions. Choose only one correct option for each question. Overwriting or double marking is strictly prohibited.'}
                </div>
              </th>
            </tr>
          </thead>

          <tbody>
            <tr>
              <td className="p-0 border-0">
                {/* ------------------------------------------------------------- */}
                {/* CASE A: SINGLE SUBJECT MODE PREVIEW                           */}
                {/* ------------------------------------------------------------- */}
                {generatorMode === 'single_subject' && (
                  <div>
                    {selectedMcqs.length === 0 && selectedShorts.length === 0 && selectedLongs.length === 0 ? (
                      <div className="py-16 text-center text-slate-400 space-y-3 no-print">
                        <AlertCircle size={44} className="mx-auto text-slate-300" />
                        <p className="font-bold text-sm text-slate-700">No questions selected for this exam paper.</p>
                        <p className="text-xs text-slate-500">Pick MCQs from the Question Bank above or add new questions.</p>
                      </div>
                    ) : (
                      <>
                        {/* Section A: MCQs */}
                        {paperFormat !== 'subjective_only' && selectedMcqs.length > 0 && (
                          <div className="relative z-10 space-y-1.5 mb-3">
                            <div className="flex items-center justify-between bg-slate-200 px-3 py-1 border border-slate-700 font-black uppercase text-[11px] break-inside-avoid break-after-avoid">
                              <span>
                                {paperFormat === 'mcq_only'
                                  ? `OBJECTIVE PAPER (MULTIPLE CHOICE QUESTIONS — MCQs ${isForcedSplit && mcqsPage2.length > 0 ? 'PART 1' : ''})`
                                  : "SECTION 'A' (MULTIPLE CHOICE QUESTIONS - MCQs)"}
                              </span>
                              <span>Marks: ({mcqsPage1.reduce((s, q) => s + q.marks, 0)})</span>
                            </div>
                            <p className="text-[10px] font-bold text-slate-800 break-inside-avoid break-after-avoid">
                              Q1. Choose the correct answer from the given options for each question:
                            </p>

                            {renderBalancedMcqGrid(mcqsPage1, 0)}
                          </div>
                        )}

                        {/* Forced Split Page 2 */}
                        {isForcedSplit && mcqsPage2.length > 0 && (
                          <div className="page-break-before pt-2">
                            <div className="border-b-2 border-slate-900 pb-2 mb-3 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <SchoolLogo size={36} />
                                <div>
                                  <h3 className="font-bold text-xs uppercase">{settings.schoolName}</h3>
                                  <p className="text-[10px] text-slate-600 font-mono">
                                    SUBJECT: {selectedSubject} • CLASS: {selectedClass} • {selectedTerm}
                                    {showPaperDate && paperDate ? ` • DATE: ${formatPaperDateDisplay(paperDate)}` : ''}
                                  </p>
                                </div>
                              </div>
                              <span className="inline-block bg-slate-900 text-white font-bold text-[10px] px-2 py-0.5 rounded font-mono">
                                PAGE 2 OF 2
                              </span>
                            </div>

                            <div className="space-y-1.5 mb-3">
                              <div className="flex items-center justify-between bg-slate-200 px-3 py-1 border border-slate-700 font-black uppercase text-[11px] break-inside-avoid break-after-avoid">
                                <span>OBJECTIVE PAPER (MCQs PART 2 — QUESTIONS {mcqHalfIndex + 1} TO {selectedMcqs.length})</span>
                                <span>Marks: ({mcqsPage2.reduce((s, q) => s + q.marks, 0)})</span>
                              </div>

                              {renderBalancedMcqGrid(mcqsPage2, mcqHalfIndex)}
                            </div>
                          </div>
                        )}

                        {/* Section B: Short Questions */}
                        {paperFormat !== 'mcq_only' && selectedShorts.length > 0 && (
                          <div className="relative z-10 mt-6 space-y-2.5 mb-4">
                            <div className="flex items-center justify-between bg-slate-200 px-3 py-1 border border-slate-700 font-black uppercase text-[11px] break-inside-avoid break-after-avoid">
                              <span>{paperFormat === 'subjective_only' ? "SECTION 'A' (SHORT ANSWER QUESTIONS)" : "SECTION 'B' (SHORT ANSWER QUESTIONS)"}</span>
                              <div className="flex items-center gap-2">
                                {/* Interactive Choice Selector in Preview (No Print) */}
                                <div className="no-print flex items-center gap-1 bg-white/95 px-2 py-0.5 rounded border border-slate-400 text-[10px] font-sans font-bold normal-case text-slate-800 shadow-2xs">
                                  <span className="text-slate-500 font-semibold">Choice:</span>
                                  <select
                                    value={shortAttemptMode === 'all' ? 'all' : String(effectiveShortAttemptCount)}
                                    onChange={(e) => {
                                      if (e.target.value === 'all') {
                                        setShortAttemptMode('all');
                                      } else {
                                        setShortAttemptMode('choice');
                                        setShortAttemptCount(Number(e.target.value));
                                      }
                                    }}
                                    className="bg-transparent font-black text-blue-800 focus:outline-none cursor-pointer"
                                    title="Choose how many short questions must be attempted"
                                  >
                                    <option value="all">Attempt All ({selectedShorts.length})</option>
                                    {Array.from({ length: selectedShorts.length }, (_, i) => i + 1).map(num => (
                                      <option key={num} value={num}>
                                        Attempt Any {num} of {selectedShorts.length}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <span>Marks: ({shortSectionMarks})</span>
                              </div>
                            </div>

                            {/* Section B Instruction Line */}
                            <div className="space-y-0.5 break-inside-avoid break-after-avoid">
                              <p className="text-[10px] sm:text-[10.5px] font-bold text-slate-800 leading-snug">
                                {shortCustomInstruction || (
                                  shortAttemptMode === 'all' || effectiveShortAttemptCount >= selectedShorts.length ? (
                                    <>{paperFormat === 'subjective_only' ? '' : 'Q2. '}Attempt all questions from the following. All questions carry equal marks ({selectedShorts[0]?.marks || 4} marks each):</>
                                  ) : (
                                    <>{paperFormat === 'subjective_only' ? '' : 'Q2. '}Attempt any <strong>{effectiveShortAttemptCount}</strong> questions from the following. All questions carry equal marks ({selectedShorts[0]?.marks || 4} marks each):</>
                                  )
                                )}
                              </p>
                              {includeBilingual && (
                                <p className="text-[10px] sm:text-[10.5px] font-bold text-emerald-950 font-sans text-right leading-snug" dir="rtl">
                                  {shortCustomInstructionSindhi || (
                                    shortAttemptMode === 'all' || effectiveShortAttemptCount >= selectedShorts.length ? (
                                      <>{paperFormat === 'subjective_only' ? '' : 'سوال 2: '}هيٺ ڏنل سمورن سوالن جا مختصر جواب لکو. سڀني سوالن جا مارڪس برابر آهن ({selectedShorts[0]?.marks || 4} مارڪس في سوال):</>
                                    ) : (
                                      <>{paperFormat === 'subjective_only' ? '' : 'سوال 2: '}هيٺ ڏنل مان ڪنهن به <strong>{effectiveShortAttemptCount}</strong> سوالن جا مختصر جواب لکو. سڀني سوالن جا مارڪس برابر آهن ({selectedShorts[0]?.marks || 4} مارڪس في سوال):</>
                                    )
                                  )}
                                </p>
                              )}
                            </div>

                            <div className="space-y-2">
                              {selectedShorts.map((q, idx) => {
                                const resolved = resolveQuestionContent(q);
                                return (
                                <div key={q.id} className="group relative flex justify-between items-start text-[11px] border-b border-dotted border-slate-300 pb-1.5 break-inside-avoid hover:bg-slate-50 p-1 rounded">
                                  <div className="no-print absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 z-20 bg-white/95 px-1 py-0.5 rounded shadow-xs border border-slate-200">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenPreviewEdit(q, idx)}
                                      className="p-1 hover:bg-blue-50 text-blue-600 rounded transition-colors"
                                      title="Edit question"
                                    >
                                      <Edit3 size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemovePreviewQuestion(q.id)}
                                      className="p-1 hover:bg-rose-50 text-rose-600 rounded transition-colors"
                                      title="Remove question"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                  <div className="space-y-0.5 flex-1 pr-4">
                                    <p className="font-bold text-slate-950 whitespace-pre-line">
                                      Q{idx + 1}. {resolved.promptText || q.questionText}
                                    </p>
                                    {isArabicOrSindhiScript(resolved.sindhiPromptText) && includeBilingual && (
                                      <p className="text-[11px] text-emerald-950 font-bold font-sans text-right whitespace-pre-line" dir="rtl">
                                        {resolved.sindhiPromptText}
                                      </p>
                                    )}
                                    {resolved.tableData && (
                                      <QuestionTableBlock tableData={resolved.tableData} variant="paper" />
                                    )}
                                    {(q.diagramUrl || q.diagramSvg) && (
                                      <QuestionDiagramBlock
                                        diagramUrl={q.diagramUrl}
                                        diagramSvg={q.diagramSvg}
                                        diagramCaption={q.diagramCaption}
                                        diagramWidthPercent={q.diagramWidthPercent}
                                        variant="paper"
                                      />
                                    )}
                                  </div>
                                  <span className="font-mono font-bold text-slate-800 shrink-0">
                                    [{q.marks} Marks]
                                  </span>
                                </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Section C: Long Questions */}
                        {paperFormat !== 'mcq_only' && selectedLongs.length > 0 && (
                          <div className="relative z-10 mt-6 space-y-2.5 mb-4">
                            <div className="flex items-center justify-between bg-slate-200 px-3 py-1 border border-slate-700 font-black uppercase text-[11px] break-inside-avoid break-after-avoid">
                              <span>{paperFormat === 'subjective_only' ? "SECTION 'B' (DETAILED / DESCRIPTIVE QUESTIONS)" : "SECTION 'C' (DETAILED / DESCRIPTIVE QUESTIONS)"}</span>
                              <div className="flex items-center gap-2">
                                {/* Interactive Choice Selector in Preview (No Print) */}
                                <div className="no-print flex items-center gap-1 bg-white/95 px-2 py-0.5 rounded border border-slate-400 text-[10px] font-sans font-bold normal-case text-slate-800 shadow-2xs">
                                  <span className="text-slate-500 font-semibold">Choice:</span>
                                  <select
                                    value={longAttemptMode === 'all' ? 'all' : String(effectiveLongAttemptCount)}
                                    onChange={(e) => {
                                      if (e.target.value === 'all') {
                                        setLongAttemptMode('all');
                                      } else {
                                        setLongAttemptMode('choice');
                                        setLongAttemptCount(Number(e.target.value));
                                      }
                                    }}
                                    className="bg-transparent font-black text-purple-800 focus:outline-none cursor-pointer"
                                    title="Choose how many long questions must be attempted"
                                  >
                                    <option value="all">Attempt All ({selectedLongs.length})</option>
                                    {Array.from({ length: selectedLongs.length }, (_, i) => i + 1).map(num => (
                                      <option key={num} value={num}>
                                        Attempt Any {num} of {selectedLongs.length}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <span>Marks: ({longSectionMarks})</span>
                              </div>
                            </div>

                            {/* Section C Instruction Line */}
                            <div className="space-y-0.5 break-inside-avoid break-after-avoid">
                              <p className="text-[10px] sm:text-[10.5px] font-bold text-slate-800 leading-snug">
                                {longCustomInstruction || (
                                  longAttemptMode === 'all' || effectiveLongAttemptCount >= selectedLongs.length ? (
                                    <>Attempt all descriptive questions in detail with diagrams where necessary ({selectedLongs[0]?.marks || 8} marks each):</>
                                  ) : (
                                    <>Attempt any <strong>{effectiveLongAttemptCount}</strong> questions in detail with diagrams where necessary ({selectedLongs[0]?.marks || 8} marks each):</>
                                  )
                                )}
                              </p>
                              {includeBilingual && (
                                <p className="text-[10px] sm:text-[10.5px] font-bold text-emerald-950 font-sans text-right leading-snug" dir="rtl">
                                  {longCustomInstructionSindhi || (
                                    longAttemptMode === 'all' || effectiveLongAttemptCount >= selectedLongs.length ? (
                                      <>ضرورت موجب خاڪا (ڊائگرام) ٺاهي سمورن سوالن جا تفصيلي جواب لکو ({selectedLongs[0]?.marks || 8} مارڪس في سوال):</>
                                    ) : (
                                      <>ضرورت موجب خاڪا (ڊائگرام) ٺاهي ڪنهن به <strong>{effectiveLongAttemptCount}</strong> سوالن جا تفصيلي جواب لکو ({selectedLongs[0]?.marks || 8} مارڪس في سوال):</>
                                    )
                                  )}
                                </p>
                              )}
                            </div>

                            <div className="space-y-3">
                              {selectedLongs.map((q, idx) => {
                                const resolved = resolveQuestionContent(q);
                                return (
                                <div key={q.id} className="group relative flex justify-between items-start text-[11px] border-b border-dotted border-slate-300 pb-2 break-inside-avoid hover:bg-slate-50 p-1 rounded">
                                  <div className="no-print absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 z-20 bg-white/95 px-1 py-0.5 rounded shadow-xs border border-slate-200">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenPreviewEdit(q, idx)}
                                      className="p-1 hover:bg-blue-50 text-blue-600 rounded transition-colors"
                                      title="Edit question"
                                    >
                                      <Edit3 size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemovePreviewQuestion(q.id)}
                                      className="p-1 hover:bg-rose-50 text-rose-600 rounded transition-colors"
                                      title="Remove question"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                  <div className="space-y-0.5 flex-1 pr-4">
                                    <p className="font-bold text-slate-950 whitespace-pre-line">
                                      Q{idx + 1}. {resolved.promptText || q.questionText}
                                    </p>
                                    {isArabicOrSindhiScript(resolved.sindhiPromptText) && includeBilingual && (
                                      <p className="text-[11px] text-emerald-950 font-bold font-sans text-right whitespace-pre-line" dir="rtl">
                                        {resolved.sindhiPromptText}
                                      </p>
                                    )}
                                    {resolved.tableData && (
                                      <QuestionTableBlock tableData={resolved.tableData} variant="paper" />
                                    )}
                                    {(q.diagramUrl || q.diagramSvg) && (
                                      <QuestionDiagramBlock
                                        diagramUrl={q.diagramUrl}
                                        diagramSvg={q.diagramSvg}
                                        diagramCaption={q.diagramCaption}
                                        diagramWidthPercent={q.diagramWidthPercent}
                                        variant="paper"
                                      />
                                    )}
                                  </div>
                                  <span className="font-mono font-bold text-slate-800 shrink-0">
                                    [{q.marks} Marks]
                                  </span>
                                </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* ------------------------------------------------------------- */}
                {/* CASE B: GRAND TEST MULTI-SUBJECT PREVIEW                      */}
                {/* ------------------------------------------------------------- */}
                {generatorMode === 'grand_test' && (
                  <div className="space-y-4">
                    {grandTestSectionsData.filter(s => s.questions.length > 0).length === 0 ? (
                      <div className="py-16 text-center text-slate-400 space-y-3 no-print">
                        <AlertCircle size={44} className="mx-auto text-slate-300" />
                        <p className="font-bold text-sm text-slate-700">No questions available in selected subjects.</p>
                        <p className="text-xs text-slate-500">Please select subjects with MCQs in Question Bank or click "Import Questions".</p>
                      </div>
                    ) : (
                      <>
                        {/* Notice for empty subjects in preview UI only (hidden in print) */}
                        {grandTestSectionsData.some(s => s.questions.length === 0) && (
                          <div className="no-print p-2.5 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-900 flex items-center justify-between gap-2 mb-2">
                            <span>
                              <strong>Notice:</strong> Some selected subjects have 0 MCQs in Question Bank (
                              {grandTestSectionsData
                                .filter(s => s.questions.length === 0)
                                .map(s => s.subjectConfig.name)
                                .join(', ')}
                              ) and are excluded from the printed exam paper.
                            </span>
                          </div>
                        )}

                        {grandTestSectionsData
                          .filter(sec => sec.questions.length > 0)
                          .map((sec, activeSecIdx) => {
                            const sectionLetter = String.fromCharCode(65 + activeSecIdx);

                            return (
                              <div key={sec.subjectConfig.id} className="relative z-10 space-y-1 mb-3 break-inside-auto">
                                {/* Section Subject Header */}
                                <div className="flex items-center justify-between bg-slate-200 px-2.5 py-0.5 border border-slate-800 font-black text-[10.5px] break-inside-avoid break-after-avoid mb-1">
                                  <div className="flex items-center gap-2">
                                    <span className="bg-slate-900 text-white px-2 py-0.5 rounded text-[9.5px] font-mono">
                                      SECTION '{sectionLetter}'
                                    </span>
                                    <span className="uppercase tracking-wide font-black text-slate-950 text-[11px]">
                                      {sec.subjectConfig.name}
                                    </span>
                                    <span className="font-sans font-bold text-emerald-950 text-xs" dir="rtl">
                                      ({sec.subjectConfig.sindhiName})
                                    </span>
                                  </div>
                                  <span className="font-mono font-bold text-slate-900 text-[10px]">
                                    [{sec.totalMarks} Marks • {sec.questions.length} Questions]
                                  </span>
                                </div>

                                {/* Section Questions - Strictly balanced across columns */}
                                {renderBalancedMcqGrid(sec.questions, 0, sec.subjectConfig.id)}
                              </div>
                            );
                          })}
                      </>
                    )}
                  </div>
                )}
              </td>
            </tr>
          </tbody>

          <tfoot className="table-footer-group print:table-footer-group">
            <tr>
              <td className="p-0 border-0">
                <div className="h-0 print:h-[9mm]" />
                <div className="paper-footer relative z-10 mt-auto pt-1.5 pb-0.5 border-t-2 border-slate-900 flex justify-between items-center text-[10px] text-slate-900 font-bold break-inside-avoid">
                  <span className="whitespace-nowrap font-mono text-[9px] print:text-[8pt]">
                    SEMIS: {settings.semisCode || 'N/A'} • {generatorMode === 'single_subject' ? selectedSubject : 'Grand Test Assessment'}
                  </span>
                  <span className="uppercase tracking-widest text-slate-900 font-black whitespace-nowrap text-[10.5px] print:text-[8.5pt]">
                    *** BEST OF LUCK ***
                  </span>
                  <span className="whitespace-nowrap truncate max-w-[40%] text-right text-[9px] print:text-[8pt]">
                    {settings.schoolName}
                  </span>
                </div>
              </td>
            </tr>
          </tfoot>
        </table>
        )}
      </div>

      {/* Official Master Answer Key Sheet */}
      {showAnswerKey && (
        <div className="bg-amber-50/80 border-2 border-amber-300 rounded-2xl p-6 max-w-[210mm] mx-auto space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between border-b border-amber-300 pb-3">
            <div>
              <h2 className="text-base font-bold text-amber-950 flex items-center gap-2">
                <KeyRound size={18} className="text-amber-700" />
                <span>Confidential Examination Master Answer Key</span>
              </h2>
              <p className="text-xs text-amber-800 font-medium mt-0.5">
                {generatorMode === 'single_subject'
                  ? `Subject: ${selectedSubject} • Class: ${selectedClass} • Total MCQs: ${selectedMcqs.length}`
                  : `${grandTestTitle} • Class: ${grandTestClass} • Total Questions: ${grandTestTotalQuestionsCount}`}
              </p>
            </div>
            <button
              onClick={() => setShowAnswerKey(false)}
              className="p-1 text-amber-700 hover:bg-amber-200 rounded cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {generatorMode === 'single_subject' ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2 text-xs">
              {selectedMcqs.map((q, idx) => (
                <div key={q.id} className="bg-white p-2 rounded border border-amber-200 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">Q.{idx + 1}</span>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 font-black rounded text-[11px] truncate max-w-[100px]">
                      {q.correctAnswer || 'Ans Key'}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 truncate mt-1" title={q.questionText}>
                    {q.questionText}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {grandTestSectionsData.map((sec, secIdx) => (
                <div key={sec.subjectConfig.id} className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-900 bg-amber-200/80 px-2.5 py-1 rounded">
                    Section {String.fromCharCode(65 + secIdx)}: {sec.subjectConfig.name} ({sec.questions.length} MCQs)
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2 text-xs">
                    {sec.questions.map((q, idx) => (
                      <div key={q.id} className="bg-white p-2 rounded border border-amber-200 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700">Q.{idx + 1}</span>
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 font-black rounded text-[11px] truncate max-w-[100px]">
                            {q.correctAnswer || 'Ans Key'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 truncate mt-1" title={q.questionText}>
                          {q.questionText}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: QUESTION IMPORT MODAL (CSV & TEMPLATE)                           */}
      {/* ========================================================================= */}
      <QuestionImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        subjects={subjects}
        defaultClass={generatorMode === 'single_subject' ? selectedClass : grandTestClass}
        defaultSubject={selectedSubject}
        onImportQuestions={(qs) => handleImportQuestionsToBank(qs, paperFormat === 'subjective_only')}
      />

      {/* ========================================================================= */}
      {/* MODAL 1B: SUBJECTIVE QUESTION IMPORT & HANDWRITTEN PAGE SCANNER           */}
      {/* ========================================================================= */}
      <SubjectiveQuestionImportModal
        isOpen={isSubjectiveImportOpen}
        onClose={() => setIsSubjectiveImportOpen(false)}
        subjects={subjects}
        defaultClass={generatorMode === 'single_subject' ? selectedClass : grandTestClass}
        defaultSubject={selectedSubject}
        initialTab={subjectiveImportInitialTab}
        onImportQuestions={(qs) => handleImportQuestionsToBank(qs, true)}
      />

      {/* ========================================================================= */}
      {/* MODAL 2: IN-PREVIEW QUESTION EDITOR & REMOVER                            */}
      {/* ========================================================================= */}
      <InPreviewQuestionEditorModal
        isOpen={!!previewEditingQuestion}
        question={previewEditingQuestion}
        questionIndex={previewEditingIndex}
        onClose={() => {
          setPreviewEditingQuestion(null);
          setPreviewEditingIndex(undefined);
          setPreviewEditingSubjectId(undefined);
        }}
        onSaveQuestion={handleSavePreviewQuestion}
        onRemoveQuestion={(qId) => handleRemovePreviewQuestion(qId, previewEditingSubjectId)}
      />

      {/* ========================================================================= */}
      {/* MODAL 3: SINGLE SUBJECT MCQ PICKER                                        */}
      {/* ========================================================================= */}
      {isMcqPickerOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <ListFilter size={18} className="text-blue-400" />
                  Select & Pick MCQs from Question Bank
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Select exact questions from {selectedSubject} ({classScope === 'all_classes' ? 'All Classes' : selectedClass}) repository.
                </p>
              </div>
              <button
                onClick={() => setIsMcqPickerOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col gap-3 text-xs">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                  <input
                    type="text"
                    placeholder="Search questions or keywords..."
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={handleSelectAllAvailableMcqs}
                    className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg font-bold transition-colors cursor-pointer"
                  >
                    Select All ({availableMcqs.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSelectedMcqs}
                    className="px-3 py-1.5 bg-white text-slate-700 hover:bg-slate-100 border border-slate-300 rounded-lg font-semibold transition-colors cursor-pointer"
                  >
                    Clear Selection
                  </button>
                  <div className="bg-slate-900 text-amber-300 px-3 py-1.5 rounded-lg font-mono font-bold">
                    Selected: {selectedMcqIds.length} / {availableMcqs.length}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2 divide-y divide-slate-100">
              {availableMcqs.length === 0 ? (
                <div className="py-12 text-center text-slate-500 space-y-2">
                  <AlertCircle size={36} className="mx-auto text-slate-300" />
                  <p className="font-bold text-slate-700">No MCQs found for this Subject & Class in Question Bank</p>
                </div>
              ) : (
                availableMcqs
                  .filter(q => {
                    const query = pickerSearch.toLowerCase();
                    const matchText =
                      q.questionText.toLowerCase().includes(query) ||
                      (q.sindhiUrduText && q.sindhiUrduText.toLowerCase().includes(query)) ||
                      (q.diagramCaption && q.diagramCaption.toLowerCase().includes(query)) ||
                      q.chapter.toLowerCase().includes(query) ||
                      tableDataToSearchText(q.tableData).includes(query);
                    return matchText;
                  })
                  .map((q, idx) => {
                    const isSelected = selectedMcqIds.includes(q.id);
                    const resolved = resolveQuestionContent(q);
                    return (
                      <div
                        key={q.id}
                        onClick={() => handleToggleMcqSelection(q.id)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                          isSelected
                            ? 'bg-blue-50/70 border-blue-400 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0 text-blue-600">
                          {isSelected ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-400" />}
                        </div>

                        <div className="flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                            <span className="font-bold text-slate-600 font-mono">
                              #{idx + 1} • {q.chapter}
                            </span>
                            <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-semibold">
                              {q.targetClass}
                            </span>
                          </div>

                          <p className="font-bold text-slate-900 text-xs whitespace-pre-line">{resolved.promptText || q.questionText}</p>
                          {resolved.sindhiPromptText && (
                            <p className="text-[11px] text-emerald-950 font-bold font-sans text-right whitespace-pre-line" dir="rtl">
                              {resolved.sindhiPromptText}
                            </p>
                          )}
                          {resolved.tableData && (
                            <QuestionTableBlock tableData={resolved.tableData} variant="picker" />
                          )}
                          {(q.diagramUrl || q.diagramSvg) && (
                            <QuestionDiagramBlock
                              diagramUrl={q.diagramUrl}
                              diagramSvg={q.diagramSvg}
                              diagramCaption={q.diagramCaption}
                              variant="picker"
                            />
                          )}

                          {q.options && q.options.length > 0 && (
                            <div className="flex flex-wrap gap-2 text-[10.5px] text-slate-600 pt-1">
                              {q.options.map((opt, i) => (
                                <span key={i} className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                  <strong>({String.fromCharCode(65 + i)})</strong> {opt}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>

            <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                {selectedMcqIds.length} MCQs Selected for Paper
              </span>
              <button
                type="button"
                onClick={() => setIsMcqPickerOpen(false)}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Apply Selection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3B: SINGLE SUBJECT SUBJECTIVE PICKER (SHORT & LONG WITH CHOICE)     */}
      {/* ========================================================================= */}
      {isSubjectivePickerOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <FileText size={18} className="text-amber-400" />
                  Select Subjective Questions &amp; Configure Choice (سبجيڪٽو سوال ۽ چوائس)
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Subject: <strong>{selectedSubject}</strong> • Class: <strong>{classScope === 'all_classes' ? 'All Classes' : selectedClass}</strong>
                </p>
              </div>
              <button
                onClick={() => setIsSubjectivePickerOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Sub-bar: Tabs & Filter Bar */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col gap-3 text-xs">
              {/* Tab Selector */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 bg-slate-200/80 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSubjectivePickerTab('short')}
                    className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                      subjectivePickerTab === 'short'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-300/50'
                    }`}
                  >
                    <span>Short Questions (مختصر سوال)</span>
                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                      subjectivePickerTab === 'short' ? 'bg-blue-800 text-white' : 'bg-slate-300 text-slate-800'
                    }`}>
                      {selectedShortIds.length}/{availableShorts.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubjectivePickerTab('long')}
                    className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                      subjectivePickerTab === 'long'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-300/50'
                    }`}
                  >
                    <span>Descriptive / Long Questions (تفصيلي سوال)</span>
                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                      subjectivePickerTab === 'long' ? 'bg-purple-800 text-white' : 'bg-slate-300 text-slate-800'
                    }`}>
                      {selectedLongIds.length}/{availableLongs.length}
                    </span>
                  </button>
                </div>

                {/* Quick Selection Presets */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {subjectivePickerTab === 'short' ? (
                    <>
                      <button
                        type="button"
                        onClick={handleSelectAllAvailableShorts}
                        className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg font-bold text-[11px] cursor-pointer"
                      >
                        Select All ({availableShorts.length})
                      </button>
                      <button
                        type="button"
                        onClick={handleClearSelectedShorts}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-semibold text-[11px] cursor-pointer"
                      >
                        Clear
                      </button>
                      {[5, 6, 8].map(cnt => (
                        cnt <= availableShorts.length && (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setSelectedShortIds(availableShorts.slice(0, cnt).map(q => q.id))}
                            className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-semibold text-[11px] cursor-pointer"
                          >
                            Pick {cnt}
                          </button>
                        )
                      ))}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleSelectAllAvailableLongs}
                        className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg font-bold text-[11px] cursor-pointer"
                      >
                        Select All ({availableLongs.length})
                      </button>
                      <button
                        type="button"
                        onClick={handleClearSelectedLongs}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-semibold text-[11px] cursor-pointer"
                      >
                        Clear
                      </button>
                      {[2, 3, 4].map(cnt => (
                        cnt <= availableLongs.length && (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setSelectedLongIds(availableLongs.slice(0, cnt).map(q => q.id))}
                            className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-semibold text-[11px] cursor-pointer"
                          >
                            Pick {cnt}
                          </button>
                        )
                      ))}
                    </>
                  )}
                </div>
              </div>

              {/* Search & Choice Selector Row */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                  <input
                    type="text"
                    placeholder="Search questions or keywords..."
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-amber-500 text-xs"
                  />
                </div>

                {/* Attempt Choice Setting in Modal */}
                {subjectivePickerTab === 'short' ? (
                  <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl">
                    <span className="font-bold text-blue-900 text-[11px]">Short Questions Attempt:</span>
                    <select
                      value={shortAttemptMode === 'all' ? 'all' : String(effectiveShortAttemptCount)}
                      onChange={(e) => {
                        if (e.target.value === 'all') {
                          setShortAttemptMode('all');
                        } else {
                          setShortAttemptMode('choice');
                          setShortAttemptCount(Number(e.target.value));
                        }
                      }}
                      className="bg-white border border-blue-300 text-blue-950 rounded px-2 py-0.5 font-bold text-xs"
                    >
                      <option value="all">Attempt All ({selectedShorts.length})</option>
                      {Array.from({ length: selectedShorts.length }, (_, i) => i + 1).map(num => (
                        <option key={num} value={num}>Attempt Any {num} of {selectedShorts.length}</option>
                      ))}
                    </select>
                    <span className="text-blue-800 font-mono font-bold text-[11px]">
                      = {shortSectionMarks} Marks
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 bg-purple-50 border border-purple-200 px-3 py-1.5 rounded-xl">
                    <span className="font-bold text-purple-900 text-[11px]">Long Questions Attempt:</span>
                    <select
                      value={longAttemptMode === 'all' ? 'all' : String(effectiveLongAttemptCount)}
                      onChange={(e) => {
                        if (e.target.value === 'all') {
                          setLongAttemptMode('all');
                        } else {
                          setLongAttemptMode('choice');
                          setLongAttemptCount(Number(e.target.value));
                        }
                      }}
                      className="bg-white border border-purple-300 text-purple-950 rounded px-2 py-0.5 font-bold text-xs"
                    >
                      <option value="all">Attempt All ({selectedLongs.length})</option>
                      {Array.from({ length: selectedLongs.length }, (_, i) => i + 1).map(num => (
                        <option key={num} value={num}>Attempt Any {num} of {selectedLongs.length}</option>
                      ))}
                    </select>
                    <span className="text-purple-800 font-mono font-bold text-[11px]">
                      = {longSectionMarks} Marks
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Questions List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2 divide-y divide-slate-100">
              {subjectivePickerTab === 'short' ? (
                availableShorts.length === 0 ? (
                  <div className="py-12 text-center text-slate-500 space-y-2">
                    <AlertCircle size={36} className="mx-auto text-slate-300" />
                    <p className="font-bold text-slate-700">No Short Questions found in Question Bank for {selectedSubject}</p>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAddForm(prev => ({ ...prev, subject: selectedSubject, targetClass: selectedClass, type: 'short', marks: 4 }));
                          setIsQuickAddOpen(true);
                        }}
                        className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        + Add Short Question (+ Diagram)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSubjectiveImportInitialTab('scanner');
                          setIsSubjectiveImportOpen(true);
                        }}
                        className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Scan Handwritten Page
                      </button>
                    </div>
                  </div>
                ) : (
                  availableShorts
                    .filter(q => {
                      const query = pickerSearch.toLowerCase();
                      return (
                        q.questionText.toLowerCase().includes(query) ||
                        (q.sindhiUrduText && q.sindhiUrduText.toLowerCase().includes(query)) ||
                        (q.diagramCaption && q.diagramCaption.toLowerCase().includes(query)) ||
                        q.chapter.toLowerCase().includes(query) ||
                        tableDataToSearchText(q.tableData).includes(query)
                      );
                    })
                    .map((q, idx) => {
                      const isSelected = selectedShortIds.includes(q.id);
                      const resolved = resolveQuestionContent(q);
                      return (
                        <div
                          key={q.id}
                          onClick={() => handleToggleShortSelection(q.id)}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                            isSelected
                              ? 'bg-blue-50/70 border-blue-400 shadow-xs'
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="mt-0.5 shrink-0 text-blue-600">
                            {isSelected ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-400" />}
                          </div>

                          <div className="flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                              <span className="font-bold text-slate-600 font-mono">
                                #{idx + 1} • {q.chapter}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-semibold">
                                  {q.targetClass}
                                </span>
                                <span className="px-1.5 py-0.5 bg-blue-100 text-blue-900 rounded text-[10px] font-bold font-mono">
                                  {q.marks || 4} Marks
                                </span>
                              </div>
                            </div>

                            <p className="font-bold text-slate-900 text-xs whitespace-pre-line">{resolved.promptText || q.questionText}</p>
                            {resolved.sindhiPromptText && (
                              <p className="text-[11px] text-emerald-950 font-bold font-sans text-right whitespace-pre-line" dir="rtl">
                                {resolved.sindhiPromptText}
                              </p>
                            )}
                            {resolved.tableData && (
                              <QuestionTableBlock tableData={resolved.tableData} variant="picker" />
                            )}
                            {(q.diagramUrl || q.diagramSvg) && (
                              <QuestionDiagramBlock
                                diagramUrl={q.diagramUrl}
                                diagramSvg={q.diagramSvg}
                                diagramCaption={q.diagramCaption}
                                variant="picker"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })
                )
              ) : (
                availableLongs.length === 0 ? (
                  <div className="py-12 text-center text-slate-500 space-y-2">
                    <AlertCircle size={36} className="mx-auto text-slate-300" />
                    <p className="font-bold text-slate-700">No Descriptive / Long Questions found in Question Bank for {selectedSubject}</p>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAddForm(prev => ({ ...prev, subject: selectedSubject, targetClass: selectedClass, type: 'long', marks: 8 }));
                          setIsQuickAddOpen(true);
                        }}
                        className="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        + Add Long Question (+ Diagram)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSubjectiveImportInitialTab('scanner');
                          setIsSubjectiveImportOpen(true);
                        }}
                        className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Scan Handwritten Page
                      </button>
                    </div>
                  </div>
                ) : (
                  availableLongs
                    .filter(q => {
                      const query = pickerSearch.toLowerCase();
                      return (
                        q.questionText.toLowerCase().includes(query) ||
                        (q.sindhiUrduText && q.sindhiUrduText.toLowerCase().includes(query)) ||
                        (q.diagramCaption && q.diagramCaption.toLowerCase().includes(query)) ||
                        q.chapter.toLowerCase().includes(query) ||
                        tableDataToSearchText(q.tableData).includes(query)
                      );
                    })
                    .map((q, idx) => {
                      const isSelected = selectedLongIds.includes(q.id);
                      const resolved = resolveQuestionContent(q);
                      return (
                        <div
                          key={q.id}
                          onClick={() => handleToggleLongSelection(q.id)}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                            isSelected
                              ? 'bg-purple-50/70 border-purple-400 shadow-xs'
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="mt-0.5 shrink-0 text-purple-600">
                            {isSelected ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-400" />}
                          </div>

                          <div className="flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                              <span className="font-bold text-slate-600 font-mono">
                                #{idx + 1} • {q.chapter}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-semibold">
                                  {q.targetClass}
                                </span>
                                <span className="px-1.5 py-0.5 bg-purple-100 text-purple-900 rounded text-[10px] font-bold font-mono">
                                  {q.marks || 8} Marks
                                </span>
                              </div>
                            </div>

                            <p className="font-bold text-slate-900 text-xs whitespace-pre-line">{resolved.promptText || q.questionText}</p>
                            {resolved.sindhiPromptText && (
                              <p className="text-[11px] text-emerald-950 font-bold font-sans text-right whitespace-pre-line" dir="rtl">
                                {resolved.sindhiPromptText}
                              </p>
                            )}
                            {resolved.tableData && (
                              <QuestionTableBlock tableData={resolved.tableData} variant="picker" />
                            )}
                            {(q.diagramUrl || q.diagramSvg) && (
                              <QuestionDiagramBlock
                                diagramUrl={q.diagramUrl}
                                diagramSvg={q.diagramSvg}
                                diagramCaption={q.diagramCaption}
                                variant="picker"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })
                )
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-100 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs flex-wrap">
                <span className="font-bold text-slate-700">Selected for Paper:</span>
                <span className="bg-blue-100 text-blue-900 px-2 py-0.5 rounded font-mono font-bold text-[11px]">
                  {selectedShorts.length} Short ({effectiveShortAttemptCount} to attempt = {shortSectionMarks} Marks)
                </span>
                <span className="bg-purple-100 text-purple-900 px-2 py-0.5 rounded font-mono font-bold text-[11px]">
                  {selectedLongs.length} Long ({effectiveLongAttemptCount} to attempt = {longSectionMarks} Marks)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsSubjectivePickerOpen(false)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Apply to Exam Paper
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: QUICK ADD QUESTION MODAL                                         */}
      {/* ========================================================================= */}
      {isQuickAddOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Plus size={18} className="text-blue-400" />
                Add Question to Bank & Select for Paper
              </h3>
              <button
                onClick={() => setIsQuickAddOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleQuickAddSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Subject:</label>
                  <select
                    value={quickAddForm.subject}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, subject: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-medium"
                  >
                    {subjects.map(s => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Class:</label>
                  <select
                    value={quickAddForm.targetClass}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, targetClass: e.target.value as StudentClass })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-medium"
                  >
                    {ALL_CLASSES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Question Type (قسم):</label>
                  <select
                    value={quickAddForm.type || 'mcq'}
                    onChange={(e) => {
                      const nextType = e.target.value as QuestionType;
                      setQuickAddForm(prev => ({
                        ...prev,
                        type: nextType,
                        marks: nextType === 'mcq' ? 1 : nextType === 'short' ? 4 : 8
                      }));
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-bold text-slate-900"
                  >
                    <option value="mcq">Objective MCQ</option>
                    <option value="short">Subjective: Short Question</option>
                    <option value="long">Subjective: Long / Descriptive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Marks (مارڪس):</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={quickAddForm.marks ?? 1}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, marks: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Chapter / Topic:</label>
                <input
                  type="text"
                  value={quickAddForm.chapter}
                  onChange={(e) => setQuickAddForm({ ...quickAddForm, chapter: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-medium"
                  placeholder="e.g. Chapter 1: Introduction"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Question (English):</label>
                <textarea
                  value={quickAddForm.questionText}
                  onChange={(e) => setQuickAddForm({ ...quickAddForm, questionText: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 font-medium"
                  rows={2}
                  placeholder="Type question text..."
                />
              </div>

              <div>
                <label className="block text-emerald-900 font-semibold mb-1 text-right" dir="rtl">
                  سوال (سنڌي ترجمو):
                </label>
                <textarea
                  value={quickAddForm.sindhiUrduText}
                  onChange={(e) => setQuickAddForm({ ...quickAddForm, sindhiUrduText: e.target.value })}
                  dir="rtl"
                  className="w-full bg-emerald-50/50 border border-emerald-300 rounded-lg p-2 font-sans text-right font-bold"
                  rows={2}
                  placeholder="سنڌي ۾ سوال لکو..."
                />
              </div>

              {/* Question Table Builder */}
              <QuestionTableEditor
                tableData={quickAddForm.tableData}
                onChange={(nextTable) => setQuickAddForm({ ...quickAddForm, tableData: nextTable })}
              />

              {/* Question Diagram Builder */}
              <QuestionDiagramEditor
                diagramUrl={quickAddForm.diagramUrl}
                diagramSvg={quickAddForm.diagramSvg}
                diagramCaption={quickAddForm.diagramCaption}
                diagramWidthPercent={quickAddForm.diagramWidthPercent}
                onChange={(diag) => setQuickAddForm({ ...quickAddForm, ...diag })}
              />

              {quickAddForm.type === 'mcq' && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <label className="block text-slate-700 font-semibold">Options (A, B, C, D):</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['A', 'B', 'C', 'D'].map((lbl, idx) => (
                      <input
                        key={lbl}
                        type="text"
                        placeholder={`Option ${lbl}`}
                        value={quickAddForm.options?.[idx] || ''}
                        onChange={(e) => {
                          const copy = [...(quickAddForm.options || ['', '', '', ''])];
                          copy[idx] = e.target.value;
                          setQuickAddForm({ ...quickAddForm, options: copy });
                        }}
                        className="bg-slate-50 border border-slate-300 rounded-lg p-1.5"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="px-4 py-2 bg-white text-slate-700 rounded-lg border border-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Save & Add to Paper
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: GRAND TEST SUBJECT QUESTION PICKER MODAL                         */}
      {/* ========================================================================= */}
      {activeGrandTestPickerSubjectId && (() => {
        const activeSub = grandTestSubjects.find(s => s.id === activeGrandTestPickerSubjectId);
        if (!activeSub) return null;

        const subPool = getQuestionsForSubject(activeSub.name, grandTestClass, activeSub.selectedChapters, grandTestScope);
        const subMcqs = subPool.filter(q => q.type === 'mcq');
        const isAllSelected = subMcqs.length > 0 && activeSub.selectedQuestionIds.length === subMcqs.length;

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
              {/* Modal Header */}
              <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <Award size={18} className="text-emerald-400" />
                    <span>Select Questions for {activeSub.name}</span>
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Grand Test: {grandTestClass} • {activeSub.sindhiName} • {subMcqs.length} Available in Question Bank
                  </p>
                </div>
                <button
                  onClick={() => setActiveGrandTestPickerSubjectId(null)}
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Filter and Quick Select Bar */}
              <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col gap-3 text-xs">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                    <input
                      type="text"
                      placeholder="Search questions or keywords..."
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
                    {[5, 10, 15, 20].map(cnt => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          const picked = subMcqs.slice(0, cnt).map(q => q.id);
                          setGrandTestSubjects(prev =>
                            prev.map(s => s.id === activeSub.id ? { ...s, selectedQuestionIds: picked, mcqCount: picked.length } : s)
                          );
                        }}
                        className="px-2 py-1 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded font-bold text-[11px] cursor-pointer"
                      >
                        Pick {cnt}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => {
                        const allIds = isAllSelected ? [] : subMcqs.map(q => q.id);
                        setGrandTestSubjects(prev =>
                          prev.map(s => s.id === activeSub.id ? { ...s, selectedQuestionIds: allIds, mcqCount: allIds.length || 10 } : s)
                        );
                      }}
                      className="px-2.5 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 rounded font-bold text-[11px] cursor-pointer"
                    >
                      {isAllSelected ? 'Clear All' : `Select All (${subMcqs.length})`}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const shuffled = [...subMcqs].sort(() => Math.random() - 0.5).slice(0, activeSub.mcqCount).map(q => q.id);
                        setGrandTestSubjects(prev =>
                          prev.map(s => s.id === activeSub.id ? { ...s, selectedQuestionIds: shuffled } : s)
                        );
                      }}
                      className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded font-medium text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw size={11} />
                      <span>Shuffle</span>
                    </button>

                    <div className="bg-emerald-950 text-amber-300 px-3 py-1 rounded-lg font-mono font-bold text-xs">
                      {activeSub.selectedQuestionIds.length > 0 ? `${activeSub.selectedQuestionIds.length} Selected` : `Auto Pick: ${activeSub.mcqCount}`} / {subMcqs.length}
                    </div>
                  </div>
                </div>
              </div>

              {/* Questions List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2 divide-y divide-slate-100">
                {subMcqs.length === 0 ? (
                  <div className="py-12 text-center text-slate-500 space-y-3">
                    <AlertCircle size={36} className="mx-auto text-slate-300" />
                    <p className="font-bold text-slate-700">No MCQs found for {activeSub.name} ({grandTestClass}) in Question Bank</p>
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveGrandTestPickerSubjectId(null);
                          setIsImportModalOpen(true);
                        }}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload size={14} />
                        <span>Import Questions for this Subject</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  subMcqs
                    .filter(q => {
                      const query = pickerSearch.toLowerCase();
                      const matchText =
                        q.questionText.toLowerCase().includes(query) ||
                        (q.sindhiUrduText && q.sindhiUrduText.toLowerCase().includes(query)) ||
                        (q.diagramCaption && q.diagramCaption.toLowerCase().includes(query)) ||
                        q.chapter.toLowerCase().includes(query) ||
                        tableDataToSearchText(q.tableData).includes(query);
                      return matchText;
                    })
                    .map((q, idx) => {
                      const isSelected = activeSub.selectedQuestionIds.includes(q.id);
                      const resolved = resolveQuestionContent(q);
                      return (
                        <div
                          key={q.id}
                          onClick={() => {
                            setGrandTestSubjects(prev =>
                              prev.map(s => {
                                if (s.id !== activeSub.id) return s;
                                const current = s.selectedQuestionIds.length > 0 ? [...s.selectedQuestionIds] : [];
                                const updated = current.includes(q.id) ? current.filter(id => id !== q.id) : [...current, q.id];
                                return { ...s, selectedQuestionIds: updated, mcqCount: updated.length || s.mcqCount };
                              })
                            );
                          }}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                            isSelected
                              ? 'bg-emerald-50/70 border-emerald-400 shadow-xs'
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="mt-0.5 shrink-0 text-emerald-600">
                            {isSelected ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-400" />}
                          </div>

                          <div className="flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                              <span className="font-bold text-slate-600 font-mono">
                                #{idx + 1} • {q.chapter}
                              </span>
                              <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-semibold">
                                {q.targetClass}
                              </span>
                            </div>

                            <p className="font-bold text-slate-900 text-xs whitespace-pre-line">{resolved.promptText || q.questionText}</p>
                            {resolved.sindhiPromptText && (
                              <p className="text-[11px] text-emerald-950 font-bold font-sans text-right whitespace-pre-line" dir="rtl">
                                {resolved.sindhiPromptText}
                              </p>
                            )}
                            {resolved.tableData && (
                              <QuestionTableBlock tableData={resolved.tableData} variant="picker" />
                            )}
                            {(q.diagramUrl || q.diagramSvg) && (
                              <QuestionDiagramBlock
                                diagramUrl={q.diagramUrl}
                                diagramSvg={q.diagramSvg}
                                diagramCaption={q.diagramCaption}
                                variant="picker"
                              />
                            )}

                            {q.options && q.options.length > 0 && (
                              <div className="flex flex-wrap gap-2 text-[10.5px] text-slate-600 pt-1">
                                {q.options.map((opt, i) => (
                                  <span key={i} className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                    <strong>({String.fromCharCode(65 + i)})</strong> {opt}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setGrandTestSubjects(prev =>
                      prev.map(s => s.id === activeSub.id ? { ...s, selectedQuestionIds: [] } : s)
                    );
                    setActiveGrandTestPickerSubjectId(null);
                  }}
                  className="px-3 py-2 bg-white hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg border border-slate-300 transition-colors cursor-pointer"
                >
                  Reset to Automatic Pick
                </button>

                <button
                  type="button"
                  onClick={() => setActiveGrandTestPickerSubjectId(null)}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Apply & Done ({activeSub.selectedQuestionIds.length > 0 ? activeSub.selectedQuestionIds.length : activeSub.mcqCount} Questions)
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* MODAL 6: ADD CUSTOM SUBJECT TO GRAND TEST MODAL                           */}
      {/* ========================================================================= */}
      {isAddGrandTestSubjectOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Plus size={18} className="text-emerald-400" />
                <span>Add Subject to {grandTestClass} Grand Test</span>
              </h3>
              <button
                onClick={() => setIsAddGrandTestSubjectOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddCustomGrandTestSubject(
                  newGrandTestSubjectForm.name,
                  newGrandTestSubjectForm.sindhiName,
                  newGrandTestSubjectForm.mcqCount,
                  newGrandTestSubjectForm.marksPerMcq
                );
              }}
              className="p-6 space-y-4 text-xs flex-1 overflow-y-auto"
            >
              {/* Quick Select from Registered Subjects */}
              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Pick from Registered School Subjects:
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-xl">
                  {subjects.map(s => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setNewGrandTestSubjectForm(prev => ({
                          ...prev,
                          name: s.name,
                          sindhiName: s.name
                        }));
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                        newGrandTestSubjectForm.name === s.name
                          ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Subject English Name */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Subject Name (English / Urdu):
                </label>
                <input
                  type="text"
                  value={newGrandTestSubjectForm.name}
                  onChange={(e) => setNewGrandTestSubjectForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. General Knowledge, Drawing, Arabic..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              {/* Subject Sindhi Name */}
              <div>
                <label className="block text-emerald-950 font-bold mb-1 text-right" dir="rtl">
                  مضمون جو نالو (سنڌي سليس / عربي):
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={newGrandTestSubjectForm.sindhiName}
                  onChange={(e) => setNewGrandTestSubjectForm(prev => ({ ...prev, sindhiName: e.target.value }))}
                  placeholder="مثال: عام معلومات، ڊرائنگ، عربي / تجويد..."
                  className="w-full bg-emerald-50/50 border border-emerald-300 rounded-xl px-3 py-2 font-sans text-right font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Number of MCQs (سوالن جو تعداد):
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={newGrandTestSubjectForm.mcqCount}
                    onChange={(e) => setNewGrandTestSubjectForm(prev => ({ ...prev, mcqCount: Number(e.target.value) || 1 }))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Marks per Question:
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={newGrandTestSubjectForm.marksPerMcq}
                    onChange={(e) => setNewGrandTestSubjectForm(prev => ({ ...prev, marksPerMcq: Number(e.target.value) || 1 }))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              </div>

              <div className="p-4 bg-slate-100 border-t border-slate-200 -mx-6 -mb-6 mt-4 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsAddGrandTestSubjectOpen(false)}
                  className="px-4 py-2 bg-white text-slate-700 rounded-lg border border-slate-300 font-semibold cursor-pointer hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newGrandTestSubjectForm.name.trim()}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  Add Subject to Grand Test
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
