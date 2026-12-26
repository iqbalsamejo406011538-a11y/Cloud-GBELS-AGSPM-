import { QuestionTableData } from '../types';

const SEPARATOR_CELL_REGEX = /^:?-{2,}:?$/;

export function isMarkdownSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitPipeCells(trimmed);
  return cells.length >= 2 && cells.every(c => SEPARATOR_CELL_REGEX.test(c.trim()));
}

export function splitPipeCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map(c => c.trim());
}

export function isPipeTableCandidateLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  if (trimmed.startsWith('|') || trimmed.endsWith('|')) {
    return splitPipeCells(trimmed).length >= 2;
  }
  const pipeCount = (trimmed.match(/\|/g) || []).length;
  return pipeCount >= 2;
}

export function isTsvTableCandidateLine(line: string): boolean {
  if (!line.includes('\t')) return false;
  const parts = line.split('\t').map(p => p.trim());
  return parts.length >= 2 && parts.some(p => p.length > 0);
}

export function normalizeTableData(table?: QuestionTableData | null): QuestionTableData | undefined {
  if (!table || typeof table !== 'object') return undefined;

  const rawHeaders = Array.isArray(table.headers) ? table.headers.map(h => String(h ?? '').trim()) : [];
  const rawRows = Array.isArray(table.rows)
    ? table.rows
        .filter(r => Array.isArray(r))
        .map(r => r.map(c => String(c ?? '').trim()))
    : [];

  const maxCols = Math.max(
    rawHeaders.length,
    ...rawRows.map(r => r.length),
    0
  );

  if (maxCols < 1) return undefined;

  const hasContent =
    rawHeaders.some(h => h.length > 0) ||
    rawRows.some(r => r.some(c => c.length > 0));

  if (!hasContent) return undefined;

  const headers = Array.from({ length: maxCols }, (_, i) => rawHeaders[i] ?? '');
  const rows = rawRows
    .filter(r => r.some(c => c.length > 0))
    .map(r => Array.from({ length: maxCols }, (_, i) => r[i] ?? ''));

  return { headers, rows };
}

/**
 * Parses a block of pipe-delimited or tab-separated lines into QuestionTableData.
 */
export function parseTableFromLines(rawLines: string[]): QuestionTableData | undefined {
  const lines = rawLines.map(l => l.trimEnd()).filter(l => l.trim().length > 0);
  if (lines.length < 2) return undefined;

  const pipeLines = lines.filter(l => l.includes('|'));
  if (pipeLines.length >= 2) {
    const parsedRows: string[][] = [];
    let sawSeparator = false;

    for (const line of lines) {
      if (!line.includes('|')) continue;
      if (isMarkdownSeparatorRow(line)) {
        sawSeparator = true;
        continue;
      }
      const cells = splitPipeCells(line);
      if (cells.length >= 2) {
        parsedRows.push(cells);
      }
    }

    if (parsedRows.length >= 2 || (sawSeparator && parsedRows.length >= 1)) {
      const [headers, ...rows] = parsedRows;
      return normalizeTableData({ headers, rows });
    }
  }

  const tsvLines = lines.filter(isTsvTableCandidateLine);
  if (tsvLines.length >= 2) {
    const parsedRows = tsvLines.map(l => l.split('\t').map(c => c.trim()));
    const [headers, ...rows] = parsedRows;
    return normalizeTableData({ headers, rows });
  }

  return undefined;
}

/**
 * Splits a question string into clean prompt text + extracted inline Markdown/TSV table (if present).
 */
export function splitQuestionTextAndTable(text: string): {
  promptText: string;
  tableData?: QuestionTableData;
} {
  if (!text) return { promptText: '' };

  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  // Scan for contiguous pipe or TSV table block (>= 2 lines)
  let bestStart = -1;
  let bestEnd = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const isPipe = isPipeTableCandidateLine(line) || isMarkdownSeparatorRow(line);
    const isTsv = !isPipe && isTsvTableCandidateLine(lines[i]);

    if (isPipe || isTsv) {
      let j = i + 1;
      while (j < lines.length) {
        const nextLine = lines[j].trim();
        const nextMatch = isPipe
          ? isPipeTableCandidateLine(nextLine) || isMarkdownSeparatorRow(nextLine) || (nextLine.includes('|') && splitPipeCells(nextLine).length >= 2)
          : isTsvTableCandidateLine(lines[j]);
        if (!nextMatch) break;
        j++;
      }

      if (j - i >= 2) {
        bestStart = i;
        bestEnd = j;
        break;
      }
    }
  }

  if (bestStart === -1) {
    return { promptText: text.trim() };
  }

  const tableLines = lines.slice(bestStart, bestEnd);
  const tableData = parseTableFromLines(tableLines);
  if (!tableData) {
    return { promptText: text.trim() };
  }

  const remainingLines = [...lines.slice(0, bestStart), ...lines.slice(bestEnd)];
  return {
    promptText: remainingLines.join('\n').trim(),
    tableData
  };
}

/**
 * Resolves final display prompt text, Sindhi prompt text, and structured tableData
 * from either explicit tableData or inline markdown/TSV tables in text fields.
 */
export function resolveQuestionContent(q: {
  questionText: string;
  sindhiUrduText?: string;
  tableData?: QuestionTableData;
}): {
  promptText: string;
  sindhiPromptText: string;
  tableData?: QuestionTableData;
} {
  const engSplit = splitQuestionTextAndTable(q.questionText || '');
  const sinSplit = splitQuestionTextAndTable(q.sindhiUrduText || '');
  const explicitTable = normalizeTableData(q.tableData);

  const tableData = explicitTable || engSplit.tableData || sinSplit.tableData;

  return {
    promptText: engSplit.promptText || (tableData ? '' : (q.questionText || '').trim()),
    sindhiPromptText: sinSplit.promptText || '',
    tableData
  };
}

/**
 * Parses unknown serialized table input (object, JSON string, or Markdown/TSV string).
 */
export function parseTableFromUnknown(input: unknown): QuestionTableData | undefined {
  if (!input) return undefined;

  if (typeof input === 'object') {
    const obj = input as any;
    if (Array.isArray(obj.headers) || Array.isArray(obj.rows)) {
      return normalizeTableData({
        headers: Array.isArray(obj.headers) ? obj.headers : [],
        rows: Array.isArray(obj.rows) ? obj.rows : []
      });
    }
    return undefined;
  }

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return undefined;

    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        return parseTableFromUnknown(parsed);
      } catch {
        // Ignore JSON failure and try markdown/TSV lines
      }
    }

    const lines = trimmed.replace(/\\n/g, '\n').split('\n');
    return parseTableFromLines(lines);
  }

  return undefined;
}

export function tableDataToMarkdown(tableData: QuestionTableData): string {
  const norm = normalizeTableData(tableData);
  if (!norm) return '';

  const headerLine = `| ${norm.headers.map(h => h || ' ').join(' | ')} |`;
  const sepLine = `| ${norm.headers.map(() => '---').join(' | ')} |`;
  const rowLines = norm.rows.map(r => `| ${r.map(c => c || ' ').join(' | ')} |`);
  return [headerLine, sepLine, ...rowLines].join('\n');
}

export function tableDataToSearchText(tableData?: QuestionTableData): string {
  if (!tableData) return '';
  const parts: string[] = [];
  if (Array.isArray(tableData.headers)) parts.push(...tableData.headers);
  if (Array.isArray(tableData.rows)) {
    tableData.rows.forEach(row => {
      if (Array.isArray(row)) parts.push(...row);
    });
  }
  return parts.join(' ').toLowerCase();
}

export function createDefaultMatchTableData(columns = 2): QuestionTableData {
  if (columns === 3) {
    return {
      headers: ['Word', 'Synonym', 'Antonym'],
      rows: [
        ['', '', ''],
        ['', '', ''],
        ['', '', '']
      ]
    };
  }
  return {
    headers: ['Column A', 'Column B'],
    rows: [
      ['', ''],
      ['', ''],
      ['', ''],
      ['', '']
    ]
  };
}
