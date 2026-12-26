import React, { useState } from 'react';
import { Plus, Trash2, Table as TableIcon, Columns, Rows, ClipboardPaste } from 'lucide-react';
import { QuestionTableData } from '../types';
import { isArabicOrSindhiScript } from '../lib/questionTranslator';
import { createDefaultMatchTableData, parseTableFromLines } from '../lib/questionTable';

interface QuestionTableBlockProps {
  tableData?: QuestionTableData;
  variant?: 'bank' | 'picker' | 'paper' | 'paper_compact';
  className?: string;
}

export const QuestionTableBlock: React.FC<QuestionTableBlockProps> = ({
  tableData,
  variant = 'paper',
  className = ''
}) => {
  if (!tableData) return null;
  const headers = Array.isArray(tableData.headers) ? tableData.headers : [];
  const rows = Array.isArray(tableData.rows) ? tableData.rows : [];
  const hasHeaders = headers.some(h => h && h.trim() !== '');

  if (!hasHeaders && rows.length === 0) return null;

  const colCount = Math.max(headers.length, ...rows.map(r => r.length), 1);

  const isPaper = variant === 'paper' || variant === 'paper_compact';
  const tableClass =
    variant === 'paper_compact'
      ? 'paper-question-table w-auto min-w-[70%] max-w-full border-collapse border border-slate-800 my-1 text-[0.92em]'
      : variant === 'paper'
        ? 'paper-question-table w-auto min-w-[65%] max-w-[96%] border-collapse border border-slate-800 my-1.5 text-[10.5px]'
        : variant === 'picker'
          ? 'w-auto min-w-[60%] max-w-full border-collapse border border-slate-300 my-1.5 text-[11px] bg-white'
          : 'w-auto min-w-[55%] max-w-full border-collapse border border-slate-300 my-2 text-xs bg-white rounded overflow-hidden';

  const thClass =
    variant === 'paper_compact'
      ? 'border border-slate-800 bg-slate-100/90 px-2 py-0.5 font-black text-slate-950'
      : isPaper
        ? 'border border-slate-800 bg-slate-100/90 px-2.5 py-1 font-black text-slate-950'
        : 'border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold text-slate-800';

  const tdClass =
    variant === 'paper_compact'
      ? 'border border-slate-700 px-2 py-0.5 font-semibold text-slate-950'
      : isPaper
        ? 'border border-slate-700 px-2.5 py-1 font-semibold text-slate-950'
        : 'border border-slate-300 px-3 py-1.5 font-medium text-slate-800';

  return (
    <div className={`overflow-x-auto break-inside-avoid ${className}`}>
      <table className={tableClass}>
        {hasHeaders && (
          <thead>
            <tr>
              {Array.from({ length: colCount }, (_, cIdx) => {
                const cell = headers[cIdx] || '';
                const rtl = isArabicOrSindhiScript(cell);
                return (
                  <th
                    key={cIdx}
                    dir={rtl ? 'rtl' : 'ltr'}
                    className={`${thClass} ${rtl ? 'text-right font-sans' : 'text-left'}`}
                  >
                    {cell}
                  </th>
                );
              })}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, rIdx) => (
            <tr key={rIdx} className={isPaper ? '' : 'odd:bg-white even:bg-slate-50/50'}>
              {Array.from({ length: colCount }, (_, cIdx) => {
                const cell = row[cIdx] ?? '';
                const rtl = isArabicOrSindhiScript(cell);
                return (
                  <td
                    key={cIdx}
                    dir={rtl ? 'rtl' : 'ltr'}
                    className={`${tdClass} ${rtl ? 'text-right font-sans' : 'text-left'}`}
                  >
                    {cell}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

interface QuestionTableEditorProps {
  tableData?: QuestionTableData;
  onChange: (nextTable: QuestionTableData | undefined) => void;
  compact?: boolean;
}

export const QuestionTableEditor: React.FC<QuestionTableEditorProps> = ({
  tableData,
  onChange,
  compact = false
}) => {
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteInput, setPasteInput] = useState('');

  if (!tableData) {
    return (
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => onChange(createDefaultMatchTableData(2))}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold transition-colors cursor-pointer ${
            compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
          }`}
        >
          <TableIcon size={compact ? 12 : 14} />
          <span>+ Add Match / Question Table (ٽيبل شامل ڪريو)</span>
        </button>

        {!compact && (
          <button
            type="button"
            onClick={() => onChange(createDefaultMatchTableData(3))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] transition-colors cursor-pointer"
          >
            <Columns size={13} />
            <span>+ 3-Column Table</span>
          </button>
        )}
      </div>
    );
  }

  const colCount = Math.max(
    tableData.headers?.length || 0,
    ...(tableData.rows || []).map(r => r.length),
    2
  );
  const headers = Array.from({ length: colCount }, (_, i) => tableData.headers?.[i] ?? '');
  const rows = (tableData.rows && tableData.rows.length > 0 ? tableData.rows : [['', '']]).map(r =>
    Array.from({ length: colCount }, (_, i) => r[i] ?? '')
  );

  const handleHeaderChange = (cIdx: number, value: string) => {
    const nextHeaders = [...headers];
    nextHeaders[cIdx] = value;
    onChange({ headers: nextHeaders, rows });
  };

  const handleCellChange = (rIdx: number, cIdx: number, value: string) => {
    const nextRows = rows.map((row, idx) =>
      idx === rIdx ? row.map((cell, ci) => (ci === cIdx ? value : cell)) : row
    );
    onChange({ headers, rows: nextRows });
  };

  const handleAddRow = () => {
    onChange({
      headers,
      rows: [...rows, Array.from({ length: colCount }, () => '')]
    });
  };

  const handleRemoveRow = (rIdx: number) => {
    if (rows.length <= 1) {
      onChange(undefined);
      return;
    }
    onChange({
      headers,
      rows: rows.filter((_, idx) => idx !== rIdx)
    });
  };

  const handleAddColumn = () => {
    onChange({
      headers: [...headers, `Column ${String.fromCharCode(65 + colCount)}`],
      rows: rows.map(r => [...r, ''])
    });
  };

  const handleRemoveColumn = (cIdx: number) => {
    if (colCount <= 2) return;
    onChange({
      headers: headers.filter((_, idx) => idx !== cIdx),
      rows: rows.map(r => r.filter((_, idx) => idx !== cIdx))
    });
  };

  const handleApplyPastedTable = () => {
    const parsed = parseTableFromLines(pasteInput.split('\n'));
    if (parsed) {
      onChange(parsed);
      setPasteInput('');
      setShowPasteBox(false);
    } else {
      alert('Paste at least 2 rows using "|" (e.g. | Word | Meaning |) or tab-separated columns from Excel.');
    }
  };

  return (
    <div className={`border border-indigo-200 bg-indigo-50/40 rounded-xl ${compact ? 'p-2 space-y-1.5' : 'p-3 space-y-2.5'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-indigo-900 font-bold text-[11px]">
          <TableIcon size={13} className="text-indigo-600" />
          <span>Question Table (Match the Word / Columns)</span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={handleAddRow}
            className="px-2 py-0.5 rounded bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
          >
            <Rows size={11} />
            <span>+ Row</span>
          </button>
          <button
            type="button"
            onClick={handleAddColumn}
            className="px-2 py-0.5 rounded bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
          >
            <Columns size={11} />
            <span>+ Col</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPasteBox(v => !v)}
            className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-[10px] flex items-center gap-1 cursor-pointer"
            title="Paste table from Excel / Markdown"
          >
            <ClipboardPaste size={11} />
            <span>Paste</span>
          </button>
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="px-2 py-0.5 rounded bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
            title="Remove table from this question"
          >
            <Trash2 size={11} />
            <span>Remove Table</span>
          </button>
        </div>
      </div>

      {showPasteBox && (
        <div className="bg-white border border-indigo-200 rounded-lg p-2 space-y-1.5">
          <textarea
            rows={3}
            value={pasteInput}
            onChange={(e) => setPasteInput(e.target.value)}
            placeholder={`Paste table rows here:\n| Column A | Column B |\n| Brave | Fearless |\n| Honest | Truthful |`}
            className="w-full p-1.5 text-[11px] font-mono border border-slate-200 rounded bg-slate-50"
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setShowPasteBox(false)}
              className="px-2 py-0.5 text-[10px] text-slate-600 bg-slate-100 rounded font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyPastedTable}
              className="px-2.5 py-0.5 text-[10px] text-white bg-indigo-600 hover:bg-indigo-700 rounded font-bold cursor-pointer"
            >
              Apply Pasted Table
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto bg-white border border-slate-300 rounded-lg">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-100">
              {headers.map((h, cIdx) => {
                const rtl = isArabicOrSindhiScript(h);
                return (
                  <th key={cIdx} className="border border-slate-300 p-1 min-w-[100px]">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        dir={rtl ? 'rtl' : 'ltr'}
                        value={h}
                        onChange={(e) => handleHeaderChange(cIdx, e.target.value)}
                        placeholder={`Header ${cIdx + 1}`}
                        className={`w-full bg-transparent px-1.5 py-0.5 font-bold text-slate-900 focus:bg-white focus:outline-none ${
                          rtl ? 'text-right font-sans' : 'text-left'
                        }`}
                      />
                      {colCount > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveColumn(cIdx)}
                          className="text-slate-400 hover:text-rose-600 px-1 font-bold cursor-pointer"
                          title="Delete column"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </th>
                );
              })}
              <th className="border border-slate-300 w-7 text-center text-[10px] text-slate-400">Row</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-slate-50/70">
                {row.map((cell, cIdx) => {
                  const rtl = isArabicOrSindhiScript(cell);
                  return (
                    <td key={cIdx} className="border border-slate-300 p-1">
                      <input
                        type="text"
                        dir={rtl ? 'rtl' : 'ltr'}
                        value={cell}
                        onChange={(e) => handleCellChange(rIdx, cIdx, e.target.value)}
                        placeholder={`Cell ${rIdx + 1}.${cIdx + 1}`}
                        className={`w-full bg-transparent px-1.5 py-0.5 text-slate-800 focus:bg-white focus:outline-none ${
                          rtl ? 'text-right font-sans font-semibold' : 'text-left'
                        }`}
                      />
                    </td>
                  );
                })}
                <td className="border border-slate-300 text-center p-0.5">
                  <button
                    type="button"
                    onClick={() => handleRemoveRow(rIdx)}
                    className="p-0.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                    title="Delete row"
                  >
                    <Trash2 size={11} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
