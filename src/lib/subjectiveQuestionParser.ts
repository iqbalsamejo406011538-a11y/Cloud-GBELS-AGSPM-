import { QuestionItem, StudentClass, QuestionType, QuestionTableData } from '../types';
import { parseCsvRows, normalizeClass } from './questionParser';
import {
  isPipeTableCandidateLine,
  isTsvTableCandidateLine,
  isMarkdownSeparatorRow,
  parseTableFromLines,
  splitQuestionTextAndTable,
  parseTableFromUnknown,
  normalizeTableData
} from './questionTable';

export type SubjectiveImportTypeMode = 'short' | 'long' | 'auto';

export interface SubjectiveParseOptions {
  subject: string;
  targetClass: StudentClass;
  chapter: string;
  typeMode: SubjectiveImportTypeMode;
  defaultMarks: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  overrideSubjectAndClass?: boolean;
}

const ARABIC_SINDHI_REGEX = /[\u0600-\u06FF]/;
const LATIN_ALPHA_REGEX = /[A-Za-z]/;

function stripLeadingQuestionNumber(text: string): string {
  return text
    .replace(/^(?:Q(?:uestion)?\s*\.?\s*\d+\s*[:.)\-]?|سوال\s*(?:نمبر)?\s*\d+\s*[:.)\-]?|\(\d+\)\s*|\d+\s*[:.)\-]\s*|[•\-*]\s+)/i, '')
    .trim();
}

function extractInlineMarks(text: string, fallbackMarks: number): { cleaned: string; marks: number; foundExplicit: boolean } {
  const match = text.match(/(?:\(|\[)\s*(\d{1,2})\s*(?:marks?|mark|pts?|points?|مارڪس|نمبر)?\s*(?:\)|\])\s*$/i);
  if (match) {
    const parsed = parseInt(match[1], 10);
    if (!isNaN(parsed) && parsed > 0 && parsed <= 100) {
      return {
        cleaned: text.slice(0, match.index).trim(),
        marks: parsed,
        foundExplicit: true
      };
    }
  }
  return { cleaned: text.trim(), marks: fallbackMarks, foundExplicit: false };
}

function detectSectionHeader(line: string): 'short' | 'long' | null {
  const trimmed = line.trim().replace(/^[-=*#\s]+|[-=*#\s]+$/g, '');
  if (!trimmed || trimmed.length > 75) return null;

  const lower = trimmed.toLowerCase();
  const isLongHeader =
    /^(?:section\s*['"]?[bc]['"]?|part\s*['"]?[bc23]['"]?|long\s+questions?|descriptive\s+questions?|detailed\s+questions?|essay\s+questions?|تفصيلي\s+سوال)/i.test(lower) ||
    lower === 'long' ||
    lower === 'descriptive' ||
    lower === 'essay';

  if (isLongHeader && !trimmed.endsWith('?')) {
    return 'long';
  }

  const isShortHeader =
    /^(?:section\s*['"]?[ab]['"]?|part\s*['"]?[ab12]['"]?|short\s+questions?|short\s+answer(?:\s+questions?)?|brief\s+questions?|مختصر\s+سوال)/i.test(lower) ||
    lower === 'short' ||
    lower === 'short answers';

  if (isShortHeader && !trimmed.endsWith('?')) {
    return 'short';
  }

  return null;
}

function normalizeSubjectiveType(raw: string | undefined, fallback: 'short' | 'long'): 'short' | 'long' {
  const val = (raw || '').toLowerCase().trim();
  if (!val) return fallback;
  if (val.includes('long') || val.includes('essay') || val.includes('desc') || val.includes('detail') || val === 'c') {
    return 'long';
  }
  if (val.includes('short') || val.includes('brief') || val === 'b') {
    return 'short';
  }
  return fallback;
}

/**
 * Parses Subjective Questions (Short / Long) from CSV content.
 */
export function parseSubjectiveQuestionsFromCsv(
  csvContent: string,
  options: SubjectiveParseOptions
): { questions: QuestionItem[]; errors: string[] } {
  const rows = parseCsvRows(csvContent);
  if (rows.length < 2) {
    return { questions: [], errors: ['CSV file is empty or does not have a header row and data rows.'] };
  }

  const headerRow = rows[0].map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (exact: string[], partial: string[]) => {
    const eIdx = headerRow.findIndex(h => exact.includes(h));
    if (eIdx >= 0) return eIdx;
    return headerRow.findIndex(h => partial.some(k => h.includes(k)));
  };

  const subjectIdx = findCol(['subject'], ['subject', 'mazmoon', 'sabq']);
  const classIdx = findCol(['class', 'grade'], ['class', 'grade', 'darja']);
  const chapterIdx = findCol(['chapter', 'unit'], ['chapter', 'unit', 'topic', 'baab']);
  const typeIdx = findCol(['type', 'qtype', 'section'], ['type', 'section', 'format']);
  const diffIdx = findCol(['difficulty', 'diff'], ['diff', 'level']);
  const marksIdx = findCol(['marks', 'mark'], ['mark', 'numbar']);
  const qTextIdx = findCol(
    ['questiontextenglish', 'questiontext', 'question', 'qtext'],
    ['question', 'qtext', 'english', 'sawal']
  );
  const sindhiIdx = findCol(
    ['sindhiurdutext', 'sindhi', 'urdu'],
    ['sindhi', 'urdu', 'trans', 'rtl']
  );
  const ansIdx = findCol(
    ['modelanswer', 'correctanswer', 'answer', 'keypoints', 'hint'],
    ['model', 'answer', 'keypoint', 'hint', 'jawwab']
  );
  const tableIdx = findCol(
    ['tabledata', 'table', 'matchtable'],
    ['table', 'matchtable', 'columns']
  );

  const fallbackType: 'short' | 'long' = options.typeMode === 'long' ? 'long' : 'short';
  const today = new Date().toISOString().split('T')[0];
  const parsed: QuestionItem[] = [];
  const errors: string[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length === 0 || row.every(c => !c)) continue;

    // Support both full 13-col Question Bank CSV and concise Subjective CSV
    const rawQuestion = (qTextIdx >= 0 ? row[qTextIdx] : row[6] || row[0] || '').trim();
    const rawSindhi = (sindhiIdx >= 0 ? row[sindhiIdx] : row[7] || '').trim();
    const rawTable = tableIdx >= 0 ? (row[tableIdx] || '').trim() : '';

    if (!rawQuestion && !rawSindhi && !rawTable) continue;

    const rawTypeVal = typeIdx >= 0 ? row[typeIdx] : row[3];
    if (rawTypeVal && rawTypeVal.toLowerCase().trim() === 'mcq') {
      errors.push(`Row ${i + 1}: Skipped MCQ row ("${rawQuestion.slice(0, 35)}..."). Use "Import CSV" for MCQs.`);
      continue;
    }

    const qType: QuestionType =
      options.typeMode === 'auto'
        ? normalizeSubjectiveType(rawTypeVal, fallbackType)
        : options.typeMode;

    const defaultMarksForType =
      options.typeMode === 'auto'
        ? qType === 'long'
          ? Math.max(options.defaultMarks, 8)
          : options.defaultMarks
        : options.defaultMarks;

    const marksRaw = Number(marksIdx >= 0 ? row[marksIdx] : row[5]);
    const finalMarks = !isNaN(marksRaw) && marksRaw > 0 ? marksRaw : defaultMarksForType;

    const diffRaw = (diffIdx >= 0 ? row[diffIdx] : row[4] || options.difficulty).toLowerCase();
    const difficulty: 'Easy' | 'Medium' | 'Hard' = diffRaw.includes('easy')
      ? 'Easy'
      : diffRaw.includes('hard')
      ? 'Hard'
      : options.difficulty;

    const csvSubject = subjectIdx >= 0 ? (row[subjectIdx] || '').trim() : '';
    const csvClass = classIdx >= 0 ? (row[classIdx] || '').trim() : '';
    const csvChapter = chapterIdx >= 0 ? (row[chapterIdx] || '').trim() : '';
    const csvAns = ansIdx >= 0 ? (row[ansIdx] || '').trim() : '';

    const subject = options.overrideSubjectAndClass || !csvSubject ? options.subject : csvSubject;
    const targetClass =
      options.overrideSubjectAndClass || !csvClass
        ? options.targetClass
        : normalizeClass(csvClass, options.targetClass);
    const chapter = csvChapter || options.chapter || 'General';

    const primaryRaw = rawQuestion || rawSindhi;
    const secondaryRaw = rawQuestion ? rawSindhi : '';

    const splitEng = splitQuestionTextAndTable(primaryRaw);
    const splitSin = splitQuestionTextAndTable(secondaryRaw);
    const parsedExplicitTable = parseTableFromUnknown(rawTable);
    const tableData = parsedExplicitTable || splitEng.tableData || splitSin.tableData;

    parsed.push({
      id: `q-subj-csv-${Date.now()}-${i}`,
      subject,
      targetClass,
      chapter,
      type: qType,
      difficulty,
      marks: finalMarks,
      questionText: stripLeadingQuestionNumber(splitEng.promptText || (tableData ? 'Match the following:' : '')),
      sindhiUrduText: splitSin.promptText,
      tableData,
      correctAnswer: csvAns,
      createdAt: today
    });
  }

  return { questions: parsed, errors };
}

/**
 * Parses unstructured pasted subjective text, numbered lists, bilingual blocks, or .txt files.
 */
export function parseSubjectiveQuestionsFromText(
  rawText: string,
  options: SubjectiveParseOptions
): { questions: QuestionItem[]; errors: string[] } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { questions: [], errors: ['Please enter or upload subjective questions first.'] };
  }

  // Check if content looks like CSV
  const firstLine = trimmed.split('\n')[0] || '';
  if (
    firstLine.includes(',') &&
    /(?:question|subject|marks|type|sawal)/i.test(firstLine)
  ) {
    const csvRes = parseSubjectiveQuestionsFromCsv(trimmed, options);
    if (csvRes.questions.length > 0) {
      return csvRes;
    }
  }

  const lines = trimmed.replace(/\r\n/g, '\n').split('\n');
  const questionStartPattern = /^(?:Q(?:uestion)?\s*\.?\s*\d+\s*[:.)\-]|سوال\s*(?:نمبر)?\s*\d+\s*[:.)\-]|\(\d+\)\s+|\d+\s*[:.)\-]\s+|[•\-*]\s+)/i;

  const isTableRowLine = (line: string): boolean => {
    const t = line.trim();
    return isPipeTableCandidateLine(t) || isMarkdownSeparatorRow(t) || isTsvTableCandidateLine(line);
  };

  const hasNumberedMarkers = lines.some(l => questionStartPattern.test(l.trim()));
  const hasBlankLineSeparators = /\n\s*\n/.test(trimmed);

  type RawBlock = { lines: string[]; sectionHint: 'short' | 'long' | null };
  const blocks: RawBlock[] = [];
  let currentSectionHint: 'short' | 'long' | null = null;
  let currentLines: string[] = [];

  const flushBlock = () => {
    if (currentLines.length > 0) {
      blocks.push({ lines: currentLines, sectionHint: currentSectionHint });
      currentLines = [];
    }
  };

  if (hasNumberedMarkers) {
    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      const trimmedLine = line.trim();
      if (!trimmedLine) continue;

      const headerHint = detectSectionHeader(trimmedLine);
      if (headerHint) {
        flushBlock();
        currentSectionHint = headerHint;
        continue;
      }

      if (questionStartPattern.test(trimmedLine) && !isTableRowLine(line)) {
        flushBlock();
        currentLines.push(line);
      } else {
        currentLines.push(line);
      }
    }
    flushBlock();
  } else if (hasBlankLineSeparators) {
    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      const trimmedLine = line.trim();
      if (!trimmedLine) {
        flushBlock();
        continue;
      }
      const headerHint = detectSectionHeader(trimmedLine);
      if (headerHint) {
        flushBlock();
        currentSectionHint = headerHint;
        continue;
      }
      currentLines.push(line);
    }
    flushBlock();
  } else {
    // Line-by-line mode (keep contiguous table rows attached to their prompt line)
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmedLine = rawLine.trim();
      if (!trimmedLine) continue;
      const headerHint = detectSectionHeader(trimmedLine);
      if (headerHint) {
        flushBlock();
        currentSectionHint = headerHint;
        continue;
      }

      if (isTableRowLine(rawLine)) {
        if (blocks.length > 0 && currentLines.length === 0) {
          // Attach consecutive table lines to the immediately preceding question block
          blocks[blocks.length - 1].lines.push(rawLine);
        } else {
          currentLines.push(rawLine);
        }
      } else {
        flushBlock();
        blocks.push({ lines: [trimmedLine], sectionHint: currentSectionHint });
      }
    }
    flushBlock();
  }

  const today = new Date().toISOString().split('T')[0];
  const results: QuestionItem[] = [];

  blocks.forEach((blk, idx) => {
    const englishParts: string[] = [];
    const sindhiParts: string[] = [];
    const answerParts: string[] = [];
    const candidateTableLines: string[] = [];

    // Count how many table-like lines are in this block to avoid confusing table rows with single-line "English | Sindhi"
    const pipeOrTsvLineCount = blk.lines.filter(l => isTableRowLine(l)).length;
    const hasBlockTable = pipeOrTsvLineCount >= 2;

    for (let li = 0; li < blk.lines.length; li++) {
      let line = blk.lines[li].trim();
      if (li === 0) {
        line = stripLeadingQuestionNumber(line);
      }

      if (hasBlockTable && (isPipeTableCandidateLine(line) || isMarkdownSeparatorRow(line) || isTsvTableCandidateLine(blk.lines[li]))) {
        candidateTableLines.push(blk.lines[li]);
        continue;
      }

      // Check for Answer / Key Points prefix
      const ansMatch = line.match(/^(?:Ans(?:wer)?|Model Answer|Key Points?|Hint|Notes?|جواب|صحيح جواب)\s*[:.\-]\s*(.+)$/i);
      if (ansMatch) {
        answerParts.push(ansMatch[1].trim());
        continue;
      }

      // Check for pipe-separated bilingual question on single line: "English | Sindhi"
      if (!hasBlockTable && line.includes('|')) {
        const [left, right] = line.split('|').map(s => s.trim());
        if (left && right) {
          if (ARABIC_SINDHI_REGEX.test(right) && !ARABIC_SINDHI_REGEX.test(left)) {
            englishParts.push(left);
            sindhiParts.push(right);
            continue;
          } else if (ARABIC_SINDHI_REGEX.test(left) && !ARABIC_SINDHI_REGEX.test(right)) {
            sindhiParts.push(left);
            englishParts.push(right);
            continue;
          }
        }
      }

      if (ARABIC_SINDHI_REGEX.test(line) && !LATIN_ALPHA_REGEX.test(line)) {
        sindhiParts.push(line);
      } else {
        englishParts.push(line);
      }
    }

    const tableData: QuestionTableData | undefined =
      candidateTableLines.length >= 2 ? parseTableFromLines(candidateTableLines) : undefined;

    let questionText = englishParts.join(' ').trim();
    let sindhiUrduText = sindhiParts.join(' ').trim();

    // If question is purely in Sindhi/Urdu with no English text, store in questionText so PaperGenerator always renders it
    if (!questionText && sindhiUrduText) {
      questionText = sindhiUrduText;
      sindhiUrduText = '';
    }

    if (!questionText && tableData) {
      questionText = 'Match the following:';
    }

    if (!questionText) return;

    // Extract inline marks like "(4 Marks)" or "[8]" from either English or Sindhi text
    const fallbackBaseMarks =
      options.typeMode === 'auto'
        ? blk.sectionHint === 'long'
          ? Math.max(options.defaultMarks, 8)
          : options.defaultMarks
        : options.defaultMarks;

    const engMarks = extractInlineMarks(questionText, fallbackBaseMarks);
    questionText = engMarks.cleaned;

    let marks = engMarks.marks;
    let foundExplicitMarks = engMarks.foundExplicit;

    if (sindhiUrduText) {
      const sinMarks = extractInlineMarks(sindhiUrduText, marks);
      sindhiUrduText = sinMarks.cleaned;
      if (sinMarks.foundExplicit && !foundExplicitMarks) {
        marks = sinMarks.marks;
        foundExplicitMarks = true;
      }
    }

    let resolvedType: 'short' | 'long';
    if (options.typeMode === 'short' || options.typeMode === 'long') {
      resolvedType = options.typeMode;
    } else {
      if (blk.sectionHint) {
        resolvedType = blk.sectionHint;
      } else if (foundExplicitMarks && marks >= 6) {
        resolvedType = 'long';
      } else if (/^(?:explain in detail|write an essay|describe in detail|discuss in detail|تفصيلي|تفصيل سان)/i.test(questionText)) {
        resolvedType = 'long';
      } else {
        resolvedType = 'short';
      }
    }

    if (!foundExplicitMarks && options.typeMode === 'auto') {
      marks = resolvedType === 'long' ? 8 : options.defaultMarks;
    }

    results.push({
      id: `q-subj-${Date.now()}-${idx + 1}`,
      subject: options.subject,
      targetClass: options.targetClass,
      chapter: options.chapter.trim() || 'General',
      type: resolvedType,
      difficulty: options.difficulty,
      marks,
      questionText,
      sindhiUrduText,
      tableData: normalizeTableData(tableData),
      correctAnswer: answerParts.join(' '),
      createdAt: today
    });
  });

  if (results.length === 0) {
    return { questions: [], errors: ['Could not extract valid subjective questions. Please check your text format.'] };
  }

  return { questions: results, errors: [] };
}

/**
 * Generates a dedicated Subjective Questions (Short & Long) CSV template for Subject Papers.
 */
export function generateSubjectiveCsvTemplate(
  selectedSubject: string = 'General Science (سائنس)',
  targetClass: StudentClass = 'Class 8'
): string {
  const headers = [
    'Subject',
    'Class',
    'Chapter',
    'Type (short/long)',
    'Difficulty (Easy/Medium/Hard)',
    'Marks',
    'Question Text (English)',
    'Sindhi/Urdu Text',
    'Model Answer / Key Points',
    'Table (JSON or Pipe)'
  ];

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;

  const sampleRows = [
    [
      esc(selectedSubject),
      esc(targetClass),
      esc('Unit 1: Core Concepts'),
      esc('short'),
      esc('Easy'),
      '4',
      esc('Define photosynthesis and write its basic word equation.'),
      esc('فوٽوسنٿيسز جي تعريف لکو ۽ ان جي بنيادي مساوات بيان ڪريو.'),
      esc('Process by which green plants prepare food using sunlight, CO2, and water.'),
      esc('')
    ],
    [
      esc('English Language'),
      esc(targetClass),
      esc('Unit 2: Vocabulary'),
      esc('short'),
      esc('Easy'),
      '5',
      esc('Match the words in Column A with their meanings in Column B:'),
      esc('ڪالم الف جي لفظن کي ڪالم ب جي معنائن سان ملايو:'),
      esc('Brave-Fearless, Honest-Truthful, Ancient-Old, Rapid-Fast'),
      esc('| Column A | Column B |\n| Brave | Fearless |\n| Honest | Truthful |\n| Ancient | Old |\n| Rapid | Fast |')
    ],
    [
      esc(selectedSubject),
      esc(targetClass),
      esc('Unit 2: Detailed Study'),
      esc('long'),
      esc('Medium'),
      '8',
      esc('Describe the structure and functions of the human heart with a labeled diagram.'),
      esc('انساني دل جي بناوت ۽ ڪمن کي ليبل ٿيل خاڪي سميت تفصيل سان بيان ڪريو.'),
      esc('Four chambers (2 atria, 2 ventricles), valves, pulmonary and systemic circulation.'),
      esc('')
    ]
  ];

  return '\uFEFF' + [headers.join(','), ...sampleRows.map(r => r.join(','))].join('\n');
}
