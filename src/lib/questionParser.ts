import { QuestionItem, StudentClass, QuestionType } from '../types';
import { parseTableFromUnknown, splitQuestionTextAndTable } from './questionTable';

/**
 * RFC 4180 compliant CSV parser that correctly handles:
 * - Quoted fields with embedded commas and newlines
 * - Escaped double quotes ("")
 * - Windows (\r\n) and Unix (\n) line breaks
 * - BOM header characters (\uFEFF)
 */
export function parseCsvRows(csvText: string): string[][] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          // Escaped quote
          currentField += '"';
          i++; // skip next quote
        } else {
          // End of quoted field
          inQuotes = false;
        }
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\r') {
        if (nextChar === '\n') {
          i++; // Skip \n
        }
        currentRow.push(currentField.trim());
        if (currentRow.some(cell => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else if (char === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some(cell => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  // Push trailing field/row
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some(cell => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

/**
 * Normalizes class strings (e.g. "8", "VIII", "Class-8" -> "Class 8")
 */
export function normalizeClass(val?: string, defaultClass: StudentClass = 'Class 8'): StudentClass {
  if (!val) return defaultClass;
  const clean = val.toLowerCase().replace(/[^0-9a-z]/g, '');
  if (clean === 'ece' || clean === 'kachi' || clean === 'nursery') return 'ECE';
  if (clean === '1' || clean === 'class1' || clean === 'i') return 'Class 1';
  if (clean === '2' || clean === 'class2' || clean === 'ii') return 'Class 2';
  if (clean === '3' || clean === 'class3' || clean === 'iii') return 'Class 3';
  if (clean === '4' || clean === 'class4' || clean === 'iv') return 'Class 4';
  if (clean === '5' || clean === 'class5' || clean === 'v') return 'Class 5';
  if (clean === '6' || clean === 'class6' || clean === 'vi') return 'Class 6';
  if (clean === '7' || clean === 'class7' || clean === 'vii') return 'Class 7';
  if (clean === '8' || clean === 'class8' || clean === 'viii') return 'Class 8';
  return defaultClass;
}

/**
 * Parses Question Items from CSV rows with intelligent header detection
 */
export function parseQuestionsFromCsv(
  csvContent: string,
  defaultSubject: string = 'Mathematics (حساب / رياضي)',
  defaultClass: StudentClass = 'Class 8',
  defaultChapter: string = 'General'
): { questions: QuestionItem[]; errors: string[] } {
  const rows = parseCsvRows(csvContent);
  if (rows.length < 2) {
    return { questions: [], errors: ['File is empty or does not contain header and data rows.'] };
  }

  const headerRow = rows[0].map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  
  // Find column indices with exact or fuzzy matching
  const findCol = (exactKeywords: string[], substringKeywords: string[]) => {
    // 1. First attempt exact match
    const exactIdx = headerRow.findIndex(h => exactKeywords.includes(h));
    if (exactIdx >= 0) return exactIdx;
    // 2. Substring match
    return headerRow.findIndex(h => substringKeywords.some(k => h.includes(k)));
  };

  const subjectIdx = findCol(['subject'], ['subject', 'mazmoon', 'sabq']);
  const classIdx = findCol(['class', 'grade'], ['class', 'grade', 'darja']);
  const chapterIdx = findCol(['chapter', 'unit'], ['chapter', 'unit', 'topic', 'baab']);
  const typeIdx = findCol(['type', 'qtype'], ['type', 'qtype', 'format']);
  const diffIdx = findCol(['difficulty', 'diff'], ['diff', 'level']);
  const marksIdx = findCol(['marks', 'mark'], ['mark', 'numbar']);
  const qTextIdx = findCol(['questiontextenglish', 'questiontext', 'question', 'qtext'], ['question', 'qtext', 'english', 'primarytext', 'sawal']);
  const sindhiIdx = findCol(['sindhiurdutext', 'sindhi', 'urdu'], ['sindhi', 'urdu', 'trans', 'translation', 'rtl']);
  
  // Specific option column matching to prevent 'optiona' from falsely matching 'a'
  const optAIdx = findCol(['optiona', 'opta', 'choicea', 'choice1'], ['optiona', 'opta', 'choice1']);
  const optBIdx = findCol(['optionb', 'optb', 'choiceb', 'choice2'], ['optionb', 'optb', 'choice2']);
  const optCIdx = findCol(['optionc', 'optc', 'choicec', 'choice3'], ['optionc', 'optc', 'choice3']);
  const optDIdx = findCol(['optiond', 'optd', 'choiced', 'choice4'], ['optiond', 'optd', 'choice4']);
  const ansIdx = findCol(['correctanswer', 'correct', 'answer', 'ans', 'key'], ['correct', 'answer', 'ans', 'key', 'jawwab']);
  const tableIdx = findCol(['tabledata', 'table', 'matchtable'], ['table', 'matchtable']);

  const questions: QuestionItem[] = [];
  const errors: string[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length === 0 || row.every(c => !c)) continue;

    // Fallback if headers were not detected standardly
    const qText = (qTextIdx >= 0 ? row[qTextIdx] : row[6] || row[0]) || '';
    if (!qText.trim()) continue;

    const subject = (subjectIdx >= 0 ? row[subjectIdx] : row[0]) || defaultSubject;
    const targetClass = normalizeClass(classIdx >= 0 ? row[classIdx] : row[1], defaultClass);
    const chapter = (chapterIdx >= 0 ? row[chapterIdx] : row[2]) || defaultChapter;
    const rawType = (typeIdx >= 0 ? row[typeIdx] : row[3] || 'mcq').toLowerCase();
    const type: QuestionType = rawType.includes('short') ? 'short' : rawType.includes('long') ? 'long' : 'mcq';
    
    const diffRaw = (diffIdx >= 0 ? row[diffIdx] : row[4] || 'Medium');
    const difficulty: 'Easy' | 'Medium' | 'Hard' = diffRaw.toLowerCase().includes('easy')
      ? 'Easy'
      : diffRaw.toLowerCase().includes('hard')
      ? 'Hard'
      : 'Medium';

    const marksVal = Number(marksIdx >= 0 ? row[marksIdx] : row[5]) || (type === 'mcq' ? 1 : type === 'short' ? 2 : 5);
    const sindhiUrduText = (sindhiIdx >= 0 ? row[sindhiIdx] : row[7]) || '';

    let options: string[] | undefined = undefined;
    let correctAnswer: string = '';

    if (type === 'mcq') {
      const optA = (optAIdx >= 0 ? row[optAIdx] : row[8]) || '';
      const optB = (optBIdx >= 0 ? row[optBIdx] : row[9]) || '';
      const optC = (optCIdx >= 0 ? row[optCIdx] : row[10]) || '';
      const optD = (optDIdx >= 0 ? row[optDIdx] : row[11]) || '';

      // Only strip prefix if it looks like an explicit label e.g., "A)", "(A)", "A.", "a - "
      const cleanOpt = (opt: string) => {
        if (!opt) return '';
        const trimmed = opt.trim();
        // Match only leading (A), A), A., A:, [A] or lowercase equivalents
        const prefixMatch = trimmed.match(/^(\([A-Da-d1-4]\)|[A-Da-d1-4][\)\.\:\-]|[الف|ب|ج|د][\)\.\:\-])\s*(.*)$/);
        if (prefixMatch && prefixMatch[2]) {
          return prefixMatch[2].trim();
        }
        return trimmed;
      };

      const rawOpts = [optA, optB, optC, optD].filter(o => o !== undefined && o !== '');
      if (rawOpts.length >= 2) {
        options = [
          cleanOpt(optA),
          cleanOpt(optB),
          cleanOpt(optC),
          cleanOpt(optD)
        ];
      }

      const rawAns = ((ansIdx >= 0 ? row[ansIdx] : row[12]) || '').trim();
      // If answer is letter "A", "B", "C", "D" or "Option A"
      const ansUpper = rawAns.toUpperCase();
      if (ansUpper === 'A' || ansUpper === 'OPTION A' || ansUpper === '(A)' || ansUpper === 'A)' || ansUpper === 'A.') {
        correctAnswer = options ? options[0] : rawAns;
      } else if (ansUpper === 'B' || ansUpper === 'OPTION B' || ansUpper === '(B)' || ansUpper === 'B)' || ansUpper === 'B.') {
        correctAnswer = options ? options[1] : rawAns;
      } else if (ansUpper === 'C' || ansUpper === 'OPTION C' || ansUpper === '(C)' || ansUpper === 'C)' || ansUpper === 'C.') {
        correctAnswer = options ? options[2] : rawAns;
      } else if (ansUpper === 'D' || ansUpper === 'OPTION D' || ansUpper === '(D)' || ansUpper === 'D)' || ansUpper === 'D.') {
        correctAnswer = options ? options[3] : rawAns;
      } else {
        correctAnswer = cleanOpt(rawAns);
      }
    }

    const rawTable = tableIdx >= 0 ? (row[tableIdx] || '').trim() : '';
    const splitQ = splitQuestionTextAndTable(qText.trim());
    const splitSin = splitQuestionTextAndTable(sindhiUrduText.trim());
    const tableData = parseTableFromUnknown(rawTable) || splitQ.tableData || splitSin.tableData;

    questions.push({
      id: `q-csv-${Date.now()}-${i}`,
      subject: subject.trim(),
      targetClass,
      chapter: chapter.trim(),
      type,
      difficulty,
      marks: marksVal,
      questionText: splitQ.promptText || qText.trim(),
      sindhiUrduText: splitSin.promptText || sindhiUrduText.trim(),
      tableData,
      options,
      correctAnswer,
      createdAt: new Date().toISOString().split('T')[0]
    });
  }

  return { questions, errors };
}

/**
 * Intelligent client-side rule-based parser for raw unstructured text
 */
export function parseUnstructuredQuestions(
  rawText: string,
  defaultSubject: string = 'Mathematics (حساب / رياضي)',
  defaultClass: StudentClass = 'Class 8',
  defaultChapter: string = 'Chapter 3: Number System'
): QuestionItem[] {
  if (!rawText || !rawText.trim()) return [];

  // If text starts with CSV-like headers, try CSV parsing first
  if (rawText.includes(',') && (rawText.toLowerCase().includes('subject') || rawText.toLowerCase().includes('question'))) {
    const csvRes = parseQuestionsFromCsv(rawText, defaultSubject, defaultClass, defaultChapter);
    if (csvRes.questions.length > 0) return csvRes.questions;
  }

  const items: QuestionItem[] = [];
  // Split into question blocks based on numbered patterns (e.g. "1.", "Q1:", "1)", "(1)", "Q.1", etc.)
  const questionBlocks = rawText.split(/(?:^|\n+)(?:Q\s*\.?\s*\d+[:.)]|\(?\d+\)[:.)]?|\d+[:.)])\s*/i);

  for (let i = 0; i < questionBlocks.length; i++) {
    const block = questionBlocks[i].trim();
    if (!block || block.length < 5) continue;
    
    // Check for Answer pattern
    const ansMatch = block.match(/(?:(?:Ans|Answer|Correct Answer|Correct|Key|جواب|صحيح جواب)[\s:-]+)([^\n\r]+)/i);
    let correctAnswer = ansMatch ? ansMatch[1].trim() : '';

    // Remove Answer line from block to parse options cleanly
    const blockWithoutAns = block.replace(/(?:(?:Ans|Answer|Correct Answer|Correct|Key|جواب|صحيح جواب)[\s:-]+)([^\n\r]+)/i, '').trim();

    // Extract options
    const extractedOpts: string[] = [];
    const lines = blockWithoutAns.split('\n').map(l => l.trim()).filter(Boolean);
    let questionText = lines[0] || '';
    let sindhiUrduText = '';

    // Check if line 1 or 2 is Sindhi/Urdu
    if (lines.length > 1 && /[\u0600-\u06FF]/.test(lines[1]) && !lines[1].match(/^[A-Da-d1-4(]/)) {
      sindhiUrduText = lines[1];
    } else if (/[\u0600-\u06FF]/.test(questionText) && !/[a-zA-Z]/.test(questionText)) {
      // Question itself is Sindhi
      sindhiUrduText = questionText;
    }

    // Try finding option lines
    for (let j = 1; j < lines.length; j++) {
      const line = lines[j];
      const match = line.match(/^(?:\([A-Da-d1-4]\)|[A-Da-d1-4][).:-]|[الف|ب|ج|د][).:-])\s*(.*)$/);
      if (match) {
        extractedOpts.push(match[1].trim());
      } else {
        // Line might contain inline options like "A) 101101  B) 110101  C) 101011  D) 100101"
        const inlineMatches = Array.from(line.matchAll(/(?:\([A-Da-d1-4]\)|[A-Da-d1-4][).:-]|[الف|ب|ج|د][).:-])\s*([^\sA-Da-d(1-4]+|\S+)/g));
        if (inlineMatches.length >= 2) {
          inlineMatches.forEach(m => extractedOpts.push(m[1].trim()));
        }
      }
    }

    // If options were not found via line by line, search regex in whole block
    if (extractedOpts.length < 2) {
      const allOptMatches = Array.from(blockWithoutAns.matchAll(/(?:\([A-Da-d1-4]\)|[A-Da-d1-4][).:-]|[الف|ب|ج|د][).:-])\s*([^A-Da-d(\n\r\t]+)/g));
      if (allOptMatches.length >= 2) {
        allOptMatches.forEach(m => extractedOpts.push(m[1].trim()));
      }
    }

    const type: QuestionType = extractedOpts.length >= 2 ? 'mcq' : 'short';

    // Normalize correct answer
    if (type === 'mcq' && extractedOpts.length > 0) {
      if (correctAnswer.toUpperCase() === 'A' || correctAnswer === '1') {
        correctAnswer = extractedOpts[0] || '';
      } else if (correctAnswer.toUpperCase() === 'B' || correctAnswer === '2') {
        correctAnswer = extractedOpts[1] || '';
      } else if (correctAnswer.toUpperCase() === 'C' || correctAnswer === '3') {
        correctAnswer = extractedOpts[2] || '';
      } else if (correctAnswer.toUpperCase() === 'D' || correctAnswer === '4') {
        correctAnswer = extractedOpts[3] || '';
      }
    }

    // Clean question text of options if attached
    if (questionText.includes('A)') || questionText.includes('(A)')) {
      questionText = questionText.split(/(?:A\)|\(A\))/)[0].trim();
    }

    items.push({
      id: `q-ai-parsed-${Date.now()}-${items.length + 1}`,
      subject: defaultSubject,
      targetClass: defaultClass,
      chapter: defaultChapter,
      type,
      difficulty: 'Medium',
      marks: type === 'mcq' ? 1 : 2,
      questionText: questionText.replace(/^[0-9\.\:\)\s]+/, '').trim(),
      sindhiUrduText: sindhiUrduText.replace(/^[0-9\.\:\)\s]+/, '').trim(),
      options: type === 'mcq' && extractedOpts.length >= 2 ? extractedOpts.slice(0, 4) : undefined,
      correctAnswer
    });
  }

  return items;
}

/**
 * AI Question Bank Assistant: calls /api/parse-questions on server with client-side fallback
 */
export async function parseQuestionsWithAiAssistant(
  rawText: string,
  defaultSubject: string,
  defaultClass: StudentClass,
  defaultChapter: string
): Promise<{ success: boolean; questions: QuestionItem[]; message: string; method: 'ai' | 'fallback' }> {
  try {
    const res = await fetch('/api/parse-questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: rawText,
        defaultSubject,
        defaultClass,
        defaultChapter
      })
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.questions) && data.questions.length > 0) {
        const mapped: QuestionItem[] = data.questions.map((q: any, idx: number) => {
          const splitQ = splitQuestionTextAndTable(String(q.questionText || ''));
          const tableData = parseTableFromUnknown(q.tableData) || splitQ.tableData;
          return {
            id: `q-ai-${Date.now()}-${idx + 1}`,
            subject: q.subject || defaultSubject,
            targetClass: normalizeClass(q.targetClass, defaultClass),
            chapter: q.chapter || defaultChapter,
            type: (q.type === 'short' || q.type === 'long' ? q.type : 'mcq') as QuestionType,
            difficulty: (q.difficulty === 'Easy' || q.difficulty === 'Hard' ? q.difficulty : 'Medium') as 'Easy' | 'Medium' | 'Hard',
            marks: Number(q.marks) || (q.type === 'mcq' ? 1 : 2),
            questionText: splitQ.promptText || q.questionText || '',
            sindhiUrduText: q.sindhiUrduText || '',
            tableData,
            options: Array.isArray(q.options) && q.options.length > 0 ? q.options : undefined,
            correctAnswer: q.correctAnswer || ''
          };
        });
        return {
          success: true,
          questions: mapped,
          message: `AI successfully analyzed and structured ${mapped.length} questions.`,
          method: 'ai'
        };
      }
    }
  } catch (err) {
    console.warn('AI Parser endpoint error, using smart rule-based parser fallback:', err);
  }

  // Fallback to Smart Rule-Based Parser
  const localQuestions = parseUnstructuredQuestions(rawText, defaultSubject, defaultClass, defaultChapter);
  if (localQuestions.length > 0) {
    return {
      success: true,
      questions: localQuestions,
      message: `Parsed ${localQuestions.length} questions using Smart Rule-Based Engine.`,
      method: 'fallback'
    };
  }

  return {
    success: false,
    questions: [],
    message: 'Could not extract valid questions from the provided text. Please check format or template.',
    method: 'fallback'
  };
}

/**
 * Generates a complete Multi-Subject Grand Test CSV template ready for Excel / Google Sheets
 */
export function generateGrandTestMultiSubjectCsvTemplate(targetClass: StudentClass = 'Class 6'): string {
  const headers = [
    'Subject',
    'Class',
    'Chapter',
    'Type (mcq/short/long)',
    'Difficulty (Easy/Medium/Hard)',
    'Marks',
    'Question Text (English)',
    'Sindhi/Urdu Text',
    'Option A',
    'Option B',
    'Option C',
    'Option D',
    'Correct Answer'
  ];

  const sampleRows = [
    // 1. English
    [
      '"English Language"',
      `"${targetClass}"`,
      '"Unit 1: Grammar & Vocabulary"',
      '"mcq"',
      '"Easy"',
      '1',
      '"Identify the noun in the sentence: The clever boy solved the difficult puzzle."',
      '"هن جملي ۾ اسم (Noun) جي سڃاڻپ ڪريو."',
      '"clever"',
      '"boy"',
      '"solved"',
      '"difficult"',
      '"boy"'
    ],
    [
      '"English Language"',
      `"${targetClass}"`,
      '"Unit 2: Tenses"',
      '"mcq"',
      '"Medium"',
      '1',
      '"Which tense is used in: They have completed their homework?"',
      '"هن جملي ۾ ڪهڙو زمان (Tense) استعمال ٿيل آهي؟"',
      '"Present Simple"',
      '"Past Continuous"',
      '"Present Perfect"',
      '"Past Perfect"',
      '"Present Perfect"'
    ],
    // 2. Sindhi
    [
      '"Sindhi (سنڌي سليس)"',
      `"${targetClass}"`,
      '"باب 1: سنڌي گرامر"',
      '"mcq"',
      '"Easy"',
      '1',
      '"What is the definition of Ism (Noun) in Sindhi grammar?"',
      '"سنڌي گرامر موجب ڪنهن ماڻهو، جاءِ يا شيءِ جي نالي کي ڇا چئبو آهي؟"',
      '"اسم (Ism)"',
      '"ضمير (Zameer)"',
      '"فعل (Fail)"',
      '"صفت (Sifat)"',
      '"اسم (Ism)"'
    ],
    [
      '"Sindhi (سنڌي سليس)"',
      `"${targetClass}"`,
      '"باب 2: سنڌ جا مشهور شاعر"',
      '"mcq"',
      '"Medium"',
      '1',
      '"Who is known as the greatest Sufi poet of Sindh?"',
      '"سنڌ جو عظيم صوفي ۽ قومي شاعر ڪنهن کي چيو وڃي ٿو؟"',
      '"شاهه عبداللطيف ڀٽائي رحه"',
      '"سچل سرمست رحه"',
      '"سامي"',
      '"شيخ اياز"',
      '"شاهه عبداللطيف ڀٽائي رحه"'
    ],
    // 3. Urdu
    [
      '"Urdu (اردو سليس)"',
      `"${targetClass}"`,
      '"سبق 1: اردو قواعد"',
      '"mcq"',
      '"Easy"',
      '1',
      '"Which of the following is an example of Sifat (Adjective)?"',
      '"مندرجہ ذیل میں سے صفت (Adjective) کی مثال کون سی ہے؟"',
      '"خوبصورت"',
      '"کتاب"',
      '"پڑھنا"',
      '"لاہور"',
      '"خوبصورت"'
    ],
    // 4. Islamiyat
    [
      '"Islamiyat / Ethics (اسلاميات)"',
      `"${targetClass}"`,
      '"باب 1: ايمانيات ۽ عبادات"',
      '"mcq"',
      '"Easy"',
      '1',
      '"How many daily obligatory prayers (Farz Namaz) are there in Islam?"',
      '"اسلام ۾ ڏينهن ۽ رات ۾ ڪيتريون فرض نمازون مقرر ڪيل آهن؟"',
      '"3"',
      '"4"',
      '"5"',
      '"6"',
      '"5"'
    ],
    [
      '"Islamiyat / Ethics (اسلاميات)"',
      `"${targetClass}"`,
      '"باب 2: سيرت طيبه"',
      '"mcq"',
      '"Medium"',
      '1',
      '"At what age was Prophet Muhammad (PBUH) granted Prophethood?"',
      '"حضرت محمد ﷺ کي ڪيتري عمر ۾ نبوت عطا ڪئي وئي؟"',
      '"25 سال"',
      '"35 سال"',
      '"40 سال"',
      '"63 سال"',
      '"40 سال"'
    ],
    // 5. Mathematics
    [
      '"Mathematics (حساب / رياضي)"',
      `"${targetClass}"`,
      '"Chapter 1: Sets & Operations"',
      '"mcq"',
      '"Easy"',
      '1',
      '"A set with no elements is called a:"',
      '"اهڙو سيٽ جنهن ۾ ڪوبه ميمبر نه هجي ان کي ڇا چئبو آهي؟"',
      '"Empty Set (خالي سيٽ)"',
      '"Universal Set (عالمگير سيٽ)"',
      '"Finite Set (ڳڻپ لائق سيٽ)"',
      '"Infinite Set (اڻ کٽ سيٽ)"',
      '"Empty Set (خالي سيٽ)"'
    ],
    [
      '"Mathematics (حساب / رياضي)"',
      `"${targetClass}"`,
      '"Chapter 2: Integers & Fractions"',
      '"mcq"',
      '"Medium"',
      '1',
      '"What is the value of: (-15) + (+8)?"',
      '"هن حساب جو جواب ڇا ٿيندو: (-15) + (+8)؟"',
      '"-7"',
      '"+7"',
      '"-23"',
      '"+23"',
      '"-7"'
    ],
    // 6. Science
    [
      '"General Science (سائنس)"',
      `"${targetClass}"`,
      '"Chapter 1: Cellular Organization"',
      '"mcq"',
      '"Easy"',
      '1',
      '"What is known as the powerhouse of the cell?"',
      '"سيل (خاني) جو پاور هائوس ڪنهن کي چيو وڃي ٿو؟"',
      '"Mitochondria (مائيٽوڪانڊريا)"',
      '"Nucleus (مرڪزو / نيوڪليس)"',
      '"Ribosome (رائبوسوم)"',
      '"Cell Wall (سيل وال)"',
      '"Mitochondria (مائيٽوڪانڊريا)"'
    ],
    [
      '"General Science (سائنس)"',
      `"${targetClass}"`,
      '"Chapter 2: Photosynthesis & Respiration"',
      '"mcq"',
      '"Medium"',
      '1',
      '"Which gas is absorbed by plants during photosynthesis?"',
      '"ٻوٽا فوٽوسنٿيسز جي عمل دوران هوا مان ڪهڙي گئس جذب ڪندا آهن؟"',
      '"Carbon Dioxide (ڪاربان ڊاءِ آڪسائيڊ)"',
      '"Oxygen (آڪسيجن)"',
      '"Nitrogen (نائٽروجن)"',
      '"Hydrogen (هائيڊروجن)"',
      '"Carbon Dioxide (ڪاربان ڊاءِ آڪسائيڊ)"'
    ],
    // 7. Computer Education
    [
      '"Computer Education (ڪمپيوٽر)"',
      `"${targetClass}"`,
      '"Chapter 1: Introduction to Computers"',
      '"mcq"',
      '"Easy"',
      '1',
      '"Which of the following is an input device?"',
      '"هيٺين مان ڪهڙو ان پُٽ ڊوائيس (Input Device) آهي؟"',
      '"Keyboard (ڪيبورڊ)"',
      '"Monitor (مانيٽر)"',
      '"Printer (پرنٽر)"',
      '"Speaker (اسپيڪر)"',
      '"Keyboard (ڪيبورڊ)"'
    ],
    [
      '"Computer Education (ڪمپيوٽر)"',
      `"${targetClass}"`,
      '"Chapter 2: Hardware & Software"',
      '"mcq"',
      '"Medium"',
      '1',
      '"The main brain of the computer system is:"',
      '"ڪمپيوٽر سسٽم جو مرڪزي دماغ ڪنهن کي چيو ويندو آهي؟"',
      '"CPU (سينٽرل پروسيسنگ يونٽ)"',
      '"RAM (ريم)"',
      '"Hard Disk (هارڊ ڊسڪ)"',
      '"Motherboard (مدر بورڊ)"',
      '"CPU (سينٽرل پروسيسنگ يونٽ)"'
    ],
    // 8. Social Studies
    [
      '"Social Studies (سماجي اڀياس)"',
      `"${targetClass}"`,
      '"باب 1: جاگرافي ۽ تاريخ"',
      '"mcq"',
      '"Easy"',
      '1',
      '"Which is the longest river in Pakistan flowing through Sindh?"',
      '"پاڪستان جو سڀ کان ڊگهو درياهه ڪهڙو آهي جيڪو سنڌ مان وهندو سمنڊ ۾ ڇوڙ ڪري ٿو؟"',
      '"درياءِ سنڌ (Indus River)"',
      '"درياءِ جهلم"',
      '"درياءِ راوي"',
      '"درياءِ چناب"',
      '"درياءِ سنڌ (Indus River)"'
    ]
  ];

  return '\uFEFF' + [headers.join(','), ...sampleRows.map(r => r.join(','))].join('\n');
}

/**
 * Generates an authentic CSV template ready for Excel / Google Sheets
 */
export function generateQuestionBankCsvTemplate(): string {
  const headers = [
    'Subject',
    'Class',
    'Chapter',
    'Type (mcq/short/long)',
    'Difficulty (Easy/Medium/Hard)',
    'Marks',
    'Question Text (English)',
    'Sindhi/Urdu Text',
    'Option A',
    'Option B',
    'Option C',
    'Option D',
    'Correct Answer'
  ];

  const sampleRows = [
    [
      '"Mathematics (حساب / رياضي)"',
      '"Class 8"',
      '"Chapter 3: Number System"',
      '"mcq"',
      '"Medium"',
      '1',
      '"Which of the following binary numbers is equal to decimal 45?"',
      '"هيٺين مان ڪهڙو ٻهائي (بائنري) عدد ڏهائي عدد 45 جي برابر آهي؟"',
      '"101101"',
      '"110101"',
      '"101011"',
      '"100101"',
      '"101101"'
    ],
    [
      '"General Science (سائنس)"',
      '"Class 8"',
      '"Chapter 1: Human Organ Systems"',
      '"mcq"',
      '"Easy"',
      '1',
      '"Which part of the brain controls voluntary actions like walking and talking?"',
      '"دماغ جو ڪهڙو حصو ارادي عملن (جهڙوڪ هلڻ، ڳالهائڻ) کي ڪنٽرول ڪري ٿو؟"',
      '"Cerebrum (سيريبرم)"',
      '"Cerebellum (سيريبيلم)"',
      '"Medulla (ميڊيولا)"',
      '"Pons (پونز)"',
      '"Cerebrum (سيريبرم)"'
    ],
    [
      '"English Language"',
      '"Class 8"',
      '"Unit 2: Active & Passive Voice"',
      '"short"',
      '"Medium"',
      '2',
      '"Change into passive voice: The teacher explained the lesson clearly."',
      '"جملا غير فاعلي (Passive) ۾ تبديل ڪريو."',
      '""',
      '""',
      '""',
      '""',
      '"The lesson was explained clearly by the teacher."'
    ]
  ];

  return '\uFEFF' + [headers.join(','), ...sampleRows.map(r => r.join(','))].join('\n');
}
