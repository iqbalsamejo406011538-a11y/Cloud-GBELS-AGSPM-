import React, { useMemo, useState } from 'react';
import {
  Plus,
  Minus,
  Trash2,
  Copy,
  ClipboardPaste,
  Edit3,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Check,
  X,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Printer,
  Columns3,
  Rows3,
  Eraser,
  Coffee,
  Grid2x2Check
} from 'lucide-react';
import {
  CustomTimetableCell,
  CustomTimetableColumn,
  CustomTimetableGrid,
  CustomTimetableRow,
  InstitutionalSettings,
  SubjectItem,
  Teacher,
  TimetableCellTheme,
  WeeklyTimetable
} from '../types';
import { ALL_CLASSES, triggerPrint } from '../lib/utils';
import { SchoolHeader } from './SchoolHeader';

interface CustomTimetableStudioProps {
  timetable: WeeklyTimetable;
  teachers: Teacher[];
  subjects: SubjectItem[];
  settings: InstitutionalSettings;
  onUpdateGrid: (grid: CustomTimetableGrid) => void;
}

const CELL_THEME_CLASSES: Record<TimetableCellTheme, { bg: string; border: string; title: string; sub: string; swatch: string; label: string }> = {
  default: {
    bg: 'bg-white',
    border: 'border-slate-200',
    title: 'text-slate-900',
    sub: 'text-slate-600',
    swatch: 'bg-white border-slate-300',
    label: 'Default'
  },
  blue: {
    bg: 'bg-sky-50/90',
    border: 'border-sky-200',
    title: 'text-sky-950',
    sub: 'text-sky-800',
    swatch: 'bg-sky-500 border-sky-600',
    label: 'Sky'
  },
  emerald: {
    bg: 'bg-emerald-50/90',
    border: 'border-emerald-200',
    title: 'text-emerald-950',
    sub: 'text-emerald-800',
    swatch: 'bg-emerald-500 border-emerald-600',
    label: 'Emerald'
  },
  amber: {
    bg: 'bg-amber-50/90',
    border: 'border-amber-200',
    title: 'text-amber-950',
    sub: 'text-amber-800',
    swatch: 'bg-amber-500 border-amber-600',
    label: 'Amber'
  },
  rose: {
    bg: 'bg-rose-50/90',
    border: 'border-rose-200',
    title: 'text-rose-950',
    sub: 'text-rose-800',
    swatch: 'bg-rose-500 border-rose-600',
    label: 'Rose'
  },
  violet: {
    bg: 'bg-violet-50/90',
    border: 'border-violet-200',
    title: 'text-violet-950',
    sub: 'text-violet-800',
    swatch: 'bg-violet-500 border-violet-600',
    label: 'Violet'
  },
  slate: {
    bg: 'bg-slate-100',
    border: 'border-slate-300',
    title: 'text-slate-800',
    sub: 'text-slate-600',
    swatch: 'bg-slate-500 border-slate-600',
    label: 'Break / Slate'
  }
};

const QUICK_ACTIVITIES = [
  { label: 'Morning Assembly / دعا', theme: 'amber' as TimetableCellTheme },
  { label: 'Recess Break / تفريح', theme: 'slate' as TimetableCellTheme, isBreak: true },
  { label: 'Quran Nazra / ناظره', theme: 'emerald' as TimetableCellTheme },
  { label: 'Library / لائبريري', theme: 'violet' as TimetableCellTheme },
  { label: 'Sports & PT / راند', theme: 'blue' as TimetableCellTheme },
  { label: 'Computer Lab', theme: 'blue' as TimetableCellTheme },
  { label: 'Weekly Test / ٽيسٽ', theme: 'rose' as TimetableCellTheme }
];

function addMinutes(timeStr: string, mins: number): string {
  const [h, m] = timeStr.split(':').map(Number);
  const safeH = isNaN(h) ? 8 : h;
  const safeM = isNaN(m) ? 0 : m;
  const total = safeH * 60 + safeM + mins;
  const endH = Math.floor(total / 60) % 24;
  const endM = total % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

export function buildDefaultCustomGrid(
  timetable: WeeklyTimetable,
  subjects: SubjectItem[],
  teachers: Teacher[],
  startTime = '08:00',
  preset: 'weekdays_periods' | 'classes_periods' | 'blank' = 'weekdays_periods'
): CustomTimetableGrid {
  const makeId = (prefix: string, idx: number) => `${prefix}-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`;

  if (preset === 'blank') {
    const rows: CustomTimetableRow[] = Array.from({ length: 5 }, (_, i) => ({
      id: makeId('row', i),
      label: `Row ${i + 1}`,
      subLabel: ''
    }));
    const columns: CustomTimetableColumn[] = Array.from({ length: 5 }, (_, i) => ({
      id: makeId('col', i),
      label: `Column ${i + 1}`,
      subLabel: ''
    }));
    return {
      cornerLabel: 'Day / Period',
      rows,
      columns,
      cells: {},
      tableTheme: 'executive',
      orientation: 'landscape',
      cellDensity: 'normal',
      fontSize: 12,
      showSchoolHeaderOnPrint: true,
      showSignaturesOnPrint: true,
      customFooterNote: 'نوٽ: سڀ استاد مقرر وقت تي پيريئڊ شروع ڪرڻ جا پابند هوندا.'
    };
  }

  // Build rows from weekdays or existing entries or classes
  const rowLabels =
    preset === 'classes_periods'
      ? ALL_CLASSES.slice(3, 11) // Class 1 .. Class 8
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const sindhiDayMap: Record<string, string> = {
    Monday: 'سومر',
    Tuesday: 'اڱارو',
    Wednesday: 'اربع',
    Thursday: 'خميس',
    Friday: 'جمعو',
    Saturday: 'ڇنڇر'
  };

  const rows: CustomTimetableRow[] = rowLabels.map((lbl, i) => ({
    id: makeId('row', i),
    label: lbl,
    subLabel: sindhiDayMap[lbl] || ''
  }));

  // Columns: Period 1-4, Recess, Period 5-6
  let cur = startTime || '08:00';
  const columns: CustomTimetableColumn[] = [];
  for (let p = 1; p <= 6; p++) {
    const next = addMinutes(cur, 40);
    columns.push({
      id: makeId('col', p),
      label: `Period ${p}`,
      subLabel: `${cur} - ${next}`
    });
    cur = next;
    if (p === 4) {
      const breakEnd = addMinutes(cur, 20);
      columns.push({
        id: makeId('col-brk', p),
        label: 'Recess',
        subLabel: `${cur} - ${breakEnd}`,
        isBreak: true
      });
      cur = breakEnd;
    }
  }

  const cells: Record<string, CustomTimetableCell> = {};
  const classSubs = subjects.filter(s => s.applicableClasses.includes(timetable.classId));
  const poolSubs = classSubs.length > 0 ? classSubs : subjects;
  const themes: TimetableCellTheme[] = ['blue', 'emerald', 'violet', 'amber', 'rose', 'default'];

  rows.forEach((r, rIdx) => {
    columns.forEach((c, cIdx) => {
      const key = `${r.id}__${c.id}`;
      if (c.isBreak) {
        cells[key] = {
          primaryText: 'Recess / تفريح',
          secondaryText: 'Break Time',
          theme: 'slate',
          isBreak: true,
          isBold: true,
          align: 'center'
        };
        return;
      }

      // Match existing timetable entry if preset is weekdays_periods
      if (preset === 'weekdays_periods' && timetable.entries.length > 0) {
        const daySlots = timetable.entries
          .filter(e => e.day === r.label)
          .sort((a, b) => a.startTime.localeCompare(b.startTime));
        const periodNum = cIdx > 4 ? cIdx - 1 : cIdx;
        const matched = daySlots[periodNum];
        if (matched) {
          const sub = subjects.find(s => s.id === matched.subjectId);
          const tch = teachers.find(t => t.id === matched.teacherId);
          cells[key] = {
            primaryText: sub?.name || 'Subject',
            secondaryText: tch?.name || '',
            tertiaryText: matched.roomNo || '',
            theme: themes[(periodNum + rIdx) % themes.length],
            align: 'center'
          };
          return;
        }
      }

      const sub = poolSubs.length > 0 ? poolSubs[(cIdx + rIdx) % poolSubs.length] : undefined;
      const tch = teachers.length > 0 ? teachers[(cIdx + rIdx) % teachers.length] : undefined;
      if (sub) {
        cells[key] = {
          primaryText: sub.name,
          secondaryText: tch?.name || '',
          tertiaryText: `Room ${timetable.classId.replace(/[^0-9]/g, '') || '01'}`,
          theme: themes[cIdx % themes.length],
          align: 'center'
        };
      }
    });
  });

  return {
    cornerLabel: preset === 'classes_periods' ? 'Class \\ Period' : 'Day \\ Period',
    rows,
    columns,
    cells,
    tableTheme: 'executive',
    orientation: 'landscape',
    cellDensity: 'normal',
    fontSize: 12,
    showSchoolHeaderOnPrint: true,
    showSignaturesOnPrint: true,
    customFooterNote: 'نوٽ: سڀ استاد مقرر وقت تي پيريئڊ شروع ڪرڻ جا پابند هوندا.'
  };
}

export const CustomTimetableStudio: React.FC<CustomTimetableStudioProps> = ({
  timetable,
  teachers,
  subjects,
  settings,
  onUpdateGrid
}) => {
  const grid = useMemo(
    () =>
      timetable.customGrid ||
      buildDefaultCustomGrid(timetable, subjects, teachers, settings.workingStartTime || '08:00', 'weekdays_periods'),
    [timetable, subjects, teachers, settings.workingStartTime]
  );

  const [selectedCell, setSelectedCell] = useState<{ rowId: string; colId: string } | null>(null);
  const [clipboardCell, setClipboardCell] = useState<CustomTimetableCell | null>(null);
  const [editingHeader, setEditingHeader] = useState<{ type: 'row' | 'col' | 'corner'; id?: string } | null>(null);
  const [headerLabelDraft, setHeaderLabelDraft] = useState('');
  const [headerSubDraft, setHeaderSubDraft] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  const commitGrid = (next: CustomTimetableGrid) => {
    onUpdateGrid(next);
  };

  // --- ROW COUNT CONTROLS ---
  const setRowCount = (targetCount: number) => {
    const safeCount = Math.max(1, Math.min(20, targetCount));
    const current = [...grid.rows];
    if (safeCount === current.length) return;
    if (safeCount > current.length) {
      for (let i = current.length; i < safeCount; i++) {
        current.push({
          id: `row-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          label: `Row ${i + 1}`,
          subLabel: ''
        });
      }
    } else {
      current.length = safeCount;
    }
    commitGrid({ ...grid, rows: current });
  };

  // --- COLUMN COUNT CONTROLS ---
  const setColumnCount = (targetCount: number) => {
    const safeCount = Math.max(1, Math.min(15, targetCount));
    const current = [...grid.columns];
    if (safeCount === current.length) return;
    if (safeCount > current.length) {
      for (let i = current.length; i < safeCount; i++) {
        current.push({
          id: `col-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          label: `Period ${i + 1}`,
          subLabel: ''
        });
      }
    } else {
      current.length = safeCount;
    }
    commitGrid({ ...grid, columns: current });
  };

  const insertRowAfter = (idx: number) => {
    const nextRows = [...grid.rows];
    nextRows.splice(idx + 1, 0, {
      id: `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      label: `Row ${nextRows.length + 1}`,
      subLabel: ''
    });
    commitGrid({ ...grid, rows: nextRows });
  };

  const deleteRow = (rowId: string) => {
    if (grid.rows.length <= 1) return;
    const nextCells = { ...grid.cells };
    grid.columns.forEach(c => delete nextCells[`${rowId}__${c.id}`]);
    commitGrid({ ...grid, rows: grid.rows.filter(r => r.id !== rowId), cells: nextCells });
    if (selectedCell?.rowId === rowId) setSelectedCell(null);
  };

  const moveRow = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= grid.rows.length) return;
    const nextRows = [...grid.rows];
    [nextRows[idx], nextRows[target]] = [nextRows[target], nextRows[idx]];
    commitGrid({ ...grid, rows: nextRows });
  };

  const insertColAfter = (idx: number) => {
    const nextCols = [...grid.columns];
    nextCols.splice(idx + 1, 0, {
      id: `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      label: `Col ${nextCols.length + 1}`,
      subLabel: ''
    });
    commitGrid({ ...grid, columns: nextCols });
  };

  const deleteCol = (colId: string) => {
    if (grid.columns.length <= 1) return;
    const nextCells = { ...grid.cells };
    grid.rows.forEach(r => delete nextCells[`${r.id}__${colId}`]);
    commitGrid({ ...grid, columns: grid.columns.filter(c => c.id !== colId), cells: nextCells });
    if (selectedCell?.colId === colId) setSelectedCell(null);
  };

  const moveCol = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= grid.columns.length) return;
    const nextCols = [...grid.columns];
    [nextCols[idx], nextCols[target]] = [nextCols[target], nextCols[idx]];
    commitGrid({ ...grid, columns: nextCols });
  };

  const toggleColumnBreak = (colId: string) => {
    const col = grid.columns.find(c => c.id === colId);
    if (!col) return;
    const willBeBreak = !col.isBreak;
    const nextCols = grid.columns.map(c =>
      c.id === colId ? { ...c, isBreak: willBeBreak, label: willBeBreak ? 'Recess / تفريح' : c.label } : c
    );
    const nextCells = { ...grid.cells };
    grid.rows.forEach(r => {
      const k = `${r.id}__${colId}`;
      if (willBeBreak) {
        nextCells[k] = {
          primaryText: 'Recess / تفريح',
          secondaryText: 'Break',
          theme: 'slate',
          isBreak: true,
          isBold: true,
          align: 'center'
        };
      } else if (nextCells[k]?.isBreak) {
        delete nextCells[k];
      }
    });
    commitGrid({ ...grid, columns: nextCols, cells: nextCells });
    showToast(willBeBreak ? 'Column marked as Break / Recess' : 'Break mode cleared for column');
  };

  // --- CELL UPDATE HELPERS ---
  const activeCellKey = selectedCell ? `${selectedCell.rowId}__${selectedCell.colId}` : null;
  const activeCellData: CustomTimetableCell = (activeCellKey && grid.cells[activeCellKey]) || {
    primaryText: '',
    secondaryText: '',
    tertiaryText: '',
    theme: 'default',
    align: 'center'
  };

  const updateActiveCell = (patch: Partial<CustomTimetableCell>) => {
    if (!activeCellKey) return;
    const merged: CustomTimetableCell = { ...activeCellData, ...patch };
    const nextCells = { ...grid.cells, [activeCellKey]: merged };
    commitGrid({ ...grid, cells: nextCells });
  };

  const clearActiveCell = () => {
    if (!activeCellKey) return;
    const nextCells = { ...grid.cells };
    delete nextCells[activeCellKey];
    commitGrid({ ...grid, cells: nextCells });
  };

  const applyActiveCellToColumn = () => {
    if (!selectedCell) return;
    const nextCells = { ...grid.cells };
    grid.rows.forEach(r => {
      nextCells[`${r.id}__${selectedCell.colId}`] = { ...activeCellData };
    });
    commitGrid({ ...grid, cells: nextCells });
    showToast('Cell content applied to entire column!');
  };

  const applyActiveCellToRow = () => {
    if (!selectedCell) return;
    const nextCells = { ...grid.cells };
    grid.columns.forEach(c => {
      nextCells[`${selectedCell.rowId}__${c.id}`] = { ...activeCellData };
    });
    commitGrid({ ...grid, cells: nextCells });
    showToast('Cell content applied to entire row!');
  };

  const handleAutoFillEmptyCells = () => {
    const classSubs = subjects.filter(s => s.applicableClasses.includes(timetable.classId));
    const poolSubs = classSubs.length > 0 ? classSubs : subjects;
    if (poolSubs.length === 0) return;

    const themes: TimetableCellTheme[] = ['blue', 'emerald', 'violet', 'amber', 'rose', 'default'];
    const nextCells = { ...grid.cells };
    let filled = 0;

    grid.rows.forEach((r, rIdx) => {
      if (r.isBreak) return;
      grid.columns.forEach((c, cIdx) => {
        if (c.isBreak) return;
        const k = `${r.id}__${c.id}`;
        if (!nextCells[k] || !nextCells[k].primaryText.trim()) {
          const sub = poolSubs[(cIdx + rIdx) % poolSubs.length];
          const tch = teachers.length > 0 ? teachers[(cIdx + rIdx) % teachers.length] : undefined;
          nextCells[k] = {
            primaryText: sub.name,
            secondaryText: tch?.name || '',
            tertiaryText: '',
            theme: themes[cIdx % themes.length],
            align: 'center'
          };
          filled++;
        }
      });
    });

    commitGrid({ ...grid, cells: nextCells });
    showToast(`Auto-filled ${filled} empty cells!`);
  };

  const handleApplyPreset = (preset: 'weekdays_periods' | 'classes_periods' | 'blank') => {
    const fresh = buildDefaultCustomGrid(
      timetable,
      subjects,
      teachers,
      settings.workingStartTime || '08:00',
      preset
    );
    commitGrid({
      ...fresh,
      tableTheme: grid.tableTheme || 'executive',
      orientation: grid.orientation || 'landscape',
      cellDensity: grid.cellDensity || 'normal',
      fontSize: grid.fontSize || 12
    });
    setSelectedCell(null);
    showToast('Grid preset applied — customize any row, column, or cell below.');
  };

  const openHeaderEditor = (type: 'row' | 'col' | 'corner', id?: string) => {
    if (type === 'corner') {
      setHeaderLabelDraft(grid.cornerLabel || 'Day / Period');
      setHeaderSubDraft('');
    } else if (type === 'row' && id) {
      const r = grid.rows.find(x => x.id === id);
      setHeaderLabelDraft(r?.label || '');
      setHeaderSubDraft(r?.subLabel || '');
    } else if (type === 'col' && id) {
      const c = grid.columns.find(x => x.id === id);
      setHeaderLabelDraft(c?.label || '');
      setHeaderSubDraft(c?.subLabel || '');
    }
    setEditingHeader({ type, id });
  };

  const saveHeaderEditor = () => {
    if (!editingHeader) return;
    if (editingHeader.type === 'corner') {
      commitGrid({ ...grid, cornerLabel: headerLabelDraft.trim() || 'Day / Period' });
    } else if (editingHeader.type === 'row' && editingHeader.id) {
      commitGrid({
        ...grid,
        rows: grid.rows.map(r =>
          r.id === editingHeader.id ? { ...r, label: headerLabelDraft.trim() || r.label, subLabel: headerSubDraft.trim() } : r
        )
      });
    } else if (editingHeader.type === 'col' && editingHeader.id) {
      commitGrid({
        ...grid,
        columns: grid.columns.map(c =>
          c.id === editingHeader.id ? { ...c, label: headerLabelDraft.trim() || c.label, subLabel: headerSubDraft.trim() } : c
        )
      });
    }
    setEditingHeader(null);
  };

  const densityPadding =
    grid.cellDensity === 'compact' ? 'p-1.5' : grid.cellDensity === 'spacious' ? 'p-3.5' : 'p-2.5';
  const themeStyle = grid.tableTheme || 'executive';

  const headerBgClass =
    themeStyle === 'classic'
      ? 'bg-slate-950 text-white border-slate-900'
      : themeStyle === 'minimal'
        ? 'bg-slate-100 text-slate-900 border-slate-300'
        : 'bg-slate-900 text-white border-slate-800';

  const tableBorderClass =
    themeStyle === 'classic' ? 'border-slate-900' : themeStyle === 'minimal' ? 'border-slate-200' : 'border-slate-300';

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl border border-slate-700 flex items-center gap-2 text-xs font-semibold">
          <Check size={15} className="text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* DESIGNER STUDIO TOOLBAR */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          {/* Rows & Columns Steppers */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Rows Count */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <Rows3 size={15} className="text-blue-600" />
              <span className="text-xs font-bold text-slate-700">Rows:</span>
              <button
                type="button"
                onClick={() => setRowCount(grid.rows.length - 1)}
                disabled={grid.rows.length <= 1}
                className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Remove last row"
              >
                <Minus size={13} />
              </button>
              <input
                type="number"
                min={1}
                max={20}
                value={grid.rows.length}
                onChange={e => setRowCount(Number(e.target.value) || 1)}
                className="w-11 text-center font-mono text-xs font-bold border border-slate-200 rounded-lg py-1 bg-white tabular-nums"
              />
              <button
                type="button"
                onClick={() => setRowCount(grid.rows.length + 1)}
                disabled={grid.rows.length >= 20}
                className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Add new row"
              >
                <Plus size={13} />
              </button>
            </div>

            {/* Columns Count */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <Columns3 size={15} className="text-emerald-600" />
              <span className="text-xs font-bold text-slate-700">Columns:</span>
              <button
                type="button"
                onClick={() => setColumnCount(grid.columns.length - 1)}
                disabled={grid.columns.length <= 1}
                className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Remove last column"
              >
                <Minus size={13} />
              </button>
              <input
                type="number"
                min={1}
                max={15}
                value={grid.columns.length}
                onChange={e => setColumnCount(Number(e.target.value) || 1)}
                className="w-11 text-center font-mono text-xs font-bold border border-slate-200 rounded-lg py-1 bg-white tabular-nums"
              />
              <button
                type="button"
                onClick={() => setColumnCount(grid.columns.length + 1)}
                disabled={grid.columns.length >= 15}
                className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="Add new column"
              >
                <Plus size={13} />
              </button>
            </div>

            <button
              type="button"
              onClick={handleAutoFillEmptyCells}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Sparkles size={14} />
              Auto-Fill Empty Cells
            </button>
          </div>

          {/* Layout & Style Controls */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={themeStyle}
              onChange={e => commitGrid({ ...grid, tableTheme: e.target.value as any })}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
              title="Table visual theme"
            >
              <option value="executive">Executive Theme</option>
              <option value="classic">Classic Official Print</option>
              <option value="minimal">Clean Minimal</option>
            </select>

            <select
              value={grid.cellDensity || 'normal'}
              onChange={e => commitGrid({ ...grid, cellDensity: e.target.value as any })}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
              title="Cell spacing"
            >
              <option value="compact">Compact Cells</option>
              <option value="normal">Normal Spacing</option>
              <option value="spacious">Spacious Cells</option>
            </select>

            <select
              value={grid.orientation || 'landscape'}
              onChange={e => commitGrid({ ...grid, orientation: e.target.value as any })}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
              title="Print paper orientation"
            >
              <option value="landscape">Landscape Print</option>
              <option value="portrait">Portrait Print</option>
            </select>

            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
              <span className="text-[11px] font-semibold text-slate-500">Text</span>
              <input
                type="number"
                min={9}
                max={16}
                value={grid.fontSize || 12}
                onChange={e => commitGrid({ ...grid, fontSize: Math.max(9, Math.min(16, Number(e.target.value) || 12)) })}
                className="w-10 text-center font-mono text-xs font-bold bg-white border border-slate-200 rounded"
              />
            </div>

            <button
              type="button"
              onClick={() => triggerPrint()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold cursor-pointer whitespace-nowrap"
            >
              <Printer size={14} />
              Print Matrix
            </button>
          </div>
        </div>

        {/* Quick Grid Templates + Tip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-500 mr-1">Grid Presets:</span>
            <button
              type="button"
              onClick={() => handleApplyPreset('weekdays_periods')}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
            >
              Mon–Sat × 6 Periods + Break
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('classes_periods')}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
            >
              All Classes (1–8) × Periods
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('blank')}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
            >
              Blank 5×5 Custom Table
            </button>
          </div>

          <span className="text-[11px] text-slate-500">
            Click any <strong>Cell</strong> to write or customize · Click any <strong>Row / Column Header</strong> to rename or adjust time
          </span>
        </div>
      </div>

      {/* MAIN WORKSPACE: INTERACTIVE MATRIX + RIGHT CELL INSPECTOR */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Printable Matrix Canvas */}
        <div
          className={`${
            selectedCell ? 'xl:col-span-8' : 'xl:col-span-12'
          } printable-area bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 overflow-x-auto`}
        >
          <style
            dangerouslySetInnerHTML={{
              __html: `
              @media print {
                @page { size: ${grid.orientation === 'portrait' ? 'portrait' : 'landscape'}; margin: 6mm; }
                .printable-area { max-width: 100% !important; padding: 3mm !important; border: none !important; }
                .no-print { display: none !important; }
              }
            `
            }}
          />

          {/* Official Print Header */}
          {grid.showSchoolHeaderOnPrint !== false && (
            <div className="print-only mb-4">
              <SchoolHeader
                settings={settings}
                title={`OFFICIAL TIMETABLE: ${timetable.name.toUpperCase()}`}
                sindhiTitle="اسڪول جو باضابطہ ٽائم ٽيبل"
                refNo={`REF: TT-${settings.semisCode}-${timetable.classId.replace(/[^0-9]/g, '') || '01'}`}
                session={settings.currentAcademicYear}
                logoSize={72}
              />
            </div>
          )}

          {/* Screen Title Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-200">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">{timetable.name}</h2>
              <p className="text-[11px] text-slate-500">
                {timetable.classId} ({timetable.section}) · {timetable.shift || 'Morning'} · Effective: {timetable.effectiveDate}
              </p>
            </div>
            <div className="no-print text-[11px] font-mono font-bold text-slate-500 tabular-nums">
              {grid.rows.length} Rows × {grid.columns.length} Columns
            </div>
          </div>

          {/* THE MATRIX TABLE */}
          <table
            className={`w-full border-collapse border ${tableBorderClass}`}
            style={{ fontSize: `${grid.fontSize || 12}px` }}
          >
            <thead>
              <tr>
                {/* Corner Header */}
                <th
                  onClick={() => openHeaderEditor('corner')}
                  className={`border ${tableBorderClass} ${headerBgClass} ${densityPadding} text-center font-bold cursor-pointer group min-w-[115px] relative`}
                  title="Click to edit corner header"
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>{grid.cornerLabel || 'Day / Period'}</span>
                    <Edit3 size={11} className="no-print opacity-0 group-hover:opacity-80" />
                  </div>
                </th>

                {/* Dynamic Column Headers */}
                {grid.columns.map((col, colIdx) => (
                  <th
                    key={col.id}
                    className={`border ${tableBorderClass} ${
                      col.isBreak
                        ? 'bg-amber-100 text-amber-950'
                        : headerBgClass
                    } ${densityPadding} text-center font-bold align-middle min-w-[110px] group relative`}
                  >
                    <div
                      onClick={() => openHeaderEditor('col', col.id)}
                      className="cursor-pointer space-y-0.5"
                      title="Click to rename column or set timing"
                    >
                      <div className="font-bold leading-tight">{col.label}</div>
                      {col.subLabel && (
                        <div
                          className={`text-[0.82em] font-mono font-medium tabular-nums ${
                            col.isBreak
                              ? 'text-amber-800'
                              : themeStyle === 'minimal'
                                ? 'text-slate-500'
                                : 'text-slate-300'
                          }`}
                        >
                          {col.subLabel}
                        </div>
                      )}
                    </div>

                    {/* Hover Column Controls */}
                    <div className="no-print opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-0.5 mt-1.5">
                      <button
                        type="button"
                        onClick={() => moveCol(colIdx, -1)}
                        disabled={colIdx === 0}
                        className="p-0.5 rounded bg-black/20 hover:bg-black/40 disabled:opacity-30 cursor-pointer"
                        title="Move Left"
                      >
                        <ArrowLeft size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleColumnBreak(col.id)}
                        className={`p-0.5 rounded cursor-pointer ${
                          col.isBreak ? 'bg-amber-600 text-white' : 'bg-black/20 hover:bg-black/40'
                        }`}
                        title="Toggle Break / Recess Column"
                      >
                        <Coffee size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertColAfter(colIdx)}
                        className="p-0.5 rounded bg-black/20 hover:bg-black/40 cursor-pointer"
                        title="Insert Column Right"
                      >
                        <Plus size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCol(col.id)}
                        disabled={grid.columns.length <= 1}
                        className="p-0.5 rounded bg-rose-600/80 hover:bg-rose-600 text-white disabled:opacity-30 cursor-pointer"
                        title="Delete Column"
                      >
                        <Trash2 size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveCol(colIdx, 1)}
                        disabled={colIdx === grid.columns.length - 1}
                        className="p-0.5 rounded bg-black/20 hover:bg-black/40 disabled:opacity-30 cursor-pointer"
                        title="Move Right"
                      >
                        <ArrowRight size={10} />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {grid.rows.map((row, rowIdx) => (
                <tr key={row.id}>
                  {/* Row Header */}
                  <th
                    className={`border ${tableBorderClass} bg-slate-50 text-slate-900 ${densityPadding} text-left align-middle group min-w-[115px]`}
                  >
                    <div
                      onClick={() => openHeaderEditor('row', row.id)}
                      className="cursor-pointer space-y-0.5"
                      title="Click to rename row"
                    >
                      <div className="font-bold leading-tight">{row.label}</div>
                      {row.subLabel && (
                        <div className="text-[0.82em] text-slate-500 font-medium">{row.subLabel}</div>
                      )}
                    </div>

                    <div className="no-print opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 mt-1">
                      <button
                        type="button"
                        onClick={() => moveRow(rowIdx, -1)}
                        disabled={rowIdx === 0}
                        className="p-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 disabled:opacity-30 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveRow(rowIdx, 1)}
                        disabled={rowIdx === grid.rows.length - 1}
                        className="p-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 disabled:opacity-30 cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertRowAfter(rowIdx)}
                        className="p-0.5 rounded bg-blue-100 hover:bg-blue-200 text-blue-700 cursor-pointer"
                        title="Insert Row Below"
                      >
                        <Plus size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRow(row.id)}
                        disabled={grid.rows.length <= 1}
                        className="p-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-700 disabled:opacity-30 cursor-pointer"
                        title="Delete Row"
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  </th>

                  {/* Interactive Data Cells */}
                  {grid.columns.map(col => {
                    const key = `${row.id}__${col.id}`;
                    const cell = grid.cells[key];
                    const isSelected = selectedCell?.rowId === row.id && selectedCell?.colId === col.id;
                    const cTheme = CELL_THEME_CLASSES[cell?.theme || (col.isBreak ? 'slate' : 'default')];
                    const alignClass =
                      cell?.align === 'left'
                        ? 'text-left'
                        : cell?.align === 'right'
                          ? 'text-right'
                          : 'text-center';

                    return (
                      <td
                        key={key}
                        onClick={() => setSelectedCell({ rowId: row.id, colId: col.id })}
                        className={`border ${tableBorderClass} ${cTheme.bg} ${densityPadding} ${alignClass} align-middle cursor-pointer transition-all relative ${
                          isSelected
                            ? 'ring-2 ring-inset ring-blue-600 z-10'
                            : 'hover:brightness-97'
                        }`}
                      >
                        {cell && (cell.primaryText || cell.secondaryText || cell.tertiaryText) ? (
                          <div className="space-y-0.5 leading-snug">
                            {cell.primaryText && (
                              <div className={`${cell.isBold !== false ? 'font-bold' : 'font-medium'} ${cTheme.title}`}>
                                {cell.primaryText}
                              </div>
                            )}
                            {cell.secondaryText && (
                              <div className={`text-[0.86em] font-medium ${cTheme.sub}`}>
                                {cell.secondaryText}
                              </div>
                            )}
                            {cell.tertiaryText && (
                              <div className="text-[0.78em] font-mono text-slate-500">
                                {cell.tertiaryText}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="no-print text-[10px] text-slate-300 font-medium py-2 select-none">
                            + Click to edit
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          {/* Footer Note + Official Print Signatures */}
          {grid.customFooterNote && (
            <p className="mt-3 text-[11px] font-semibold text-slate-600" dir="auto">
              {grid.customFooterNote}
            </p>
          )}

          {grid.showSignaturesOnPrint !== false && (
            <div className="mt-8 grid grid-cols-3 text-center text-xs font-bold text-slate-800">
              <div>
                <div className="border-b border-slate-400 mx-auto w-32 mb-1 h-8" />
                <p>Class Teacher</p>
                <p className="text-[9px] text-slate-500 font-normal">ڪلاس ٽيچر</p>
              </div>
              <div>
                <div className="border-b border-slate-400 mx-auto w-32 mb-1 h-8" />
                <p>Timetable Incharge</p>
                <p className="text-[9px] text-slate-500 font-normal">ٽائم ٽيبل انچارج</p>
              </div>
              <div>
                <div className="border-b border-slate-400 mx-auto w-32 mb-1 h-8" />
                <p>Head Master / Incharge</p>
                <p className="text-[9px] text-slate-500 font-normal">{settings.headmasterName || 'هيڊ ماستر'}</p>
              </div>
            </div>
          )}
        </div>

        {/* CELL EDITOR INSPECTOR PANEL */}
        {selectedCell && (
          <div className="no-print xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 sticky top-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Edit Cell Content</h3>
                <p className="text-[11px] text-slate-500">
                  {grid.rows.find(r => r.id === selectedCell.rowId)?.label} ·{' '}
                  {grid.columns.find(c => c.id === selectedCell.colId)?.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                title="Close inspector"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Primary Text + Quick Subject Selector */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">Main Text (Subject / Title)</label>
                  <select
                    value=""
                    onChange={e => {
                      if (e.target.value) updateActiveCell({ primaryText: e.target.value, isBreak: false });
                    }}
                    className="text-[11px] border border-slate-200 rounded-lg px-2 py-0.5 bg-slate-50 font-semibold text-blue-700 max-w-[155px]"
                  >
                    <option value="">+ Pick Subject...</option>
                    {subjects.map(s => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  dir="auto"
                  value={activeCellData.primaryText}
                  onChange={e => updateActiveCell({ primaryText: e.target.value })}
                  placeholder="e.g. Mathematics / حساب / Assembly"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Quick Activity Chips */}
              <div className="flex flex-wrap gap-1">
                {QUICK_ACTIVITIES.map(act => (
                  <button
                    key={act.label}
                    type="button"
                    onClick={() =>
                      updateActiveCell({
                        primaryText: act.label,
                        theme: act.theme,
                        isBreak: Boolean(act.isBreak)
                      })
                    }
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10.5px] font-semibold text-slate-700 cursor-pointer"
                  >
                    {act.label}
                  </button>
                ))}
              </div>

              {/* Secondary Text + Teacher Selector */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">Teacher / Subtitle</label>
                  <select
                    value=""
                    onChange={e => {
                      if (e.target.value) updateActiveCell({ secondaryText: e.target.value });
                    }}
                    className="text-[11px] border border-slate-200 rounded-lg px-2 py-0.5 bg-slate-50 font-semibold text-emerald-700 max-w-[155px]"
                  >
                    <option value="">+ Pick Teacher...</option>
                    {teachers.map(t => (
                      <option key={t.id} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  dir="auto"
                  value={activeCellData.secondaryText || ''}
                  onChange={e => updateActiveCell({ secondaryText: e.target.value })}
                  placeholder="e.g. Sir Iqbal Ahmed"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-medium"
                />
              </div>

              {/* Tertiary Text (Room / Time / Note) */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Room / Time / Extra Note</label>
                <input
                  type="text"
                  dir="auto"
                  value={activeCellData.tertiaryText || ''}
                  onChange={e => updateActiveCell({ tertiaryText: e.target.value })}
                  placeholder="e.g. Room 04 or Science Lab"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono text-[11px]"
                />
              </div>

              {/* Cell Color Swatches */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Cell Highlight Color</label>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(CELL_THEME_CLASSES) as TimetableCellTheme[]).map(tKey => {
                    const active = (activeCellData.theme || 'default') === tKey;
                    return (
                      <button
                        key={tKey}
                        type="button"
                        onClick={() => updateActiveCell({ theme: tKey })}
                        className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center cursor-pointer transition-transform ${
                          CELL_THEME_CLASSES[tKey].swatch
                        } ${active ? 'scale-110 ring-2 ring-slate-900' : 'opacity-85 hover:opacity-100'}`}
                        title={CELL_THEME_CLASSES[tKey].label}
                      >
                        {active && (
                          <Check
                            size={13}
                            className={tKey === 'default' ? 'text-slate-900' : 'text-white'}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Alignment & Bold */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  {(
                    [
                      { id: 'left', icon: AlignLeft },
                      { id: 'center', icon: AlignCenter },
                      { id: 'right', icon: AlignRight }
                    ] as const
                  ).map(al => {
                    const Icon = al.icon;
                    const active = (activeCellData.align || 'center') === al.id;
                    return (
                      <button
                        key={al.id}
                        type="button"
                        onClick={() => updateActiveCell({ align: al.id })}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        <Icon size={13} />
                      </button>
                    );
                  })}
                </div>

                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeCellData.isBold !== false}
                    onChange={e => updateActiveCell({ isBold: e.target.checked })}
                    className="rounded text-blue-600"
                  />
                  Bold Title
                </label>
              </div>

              {/* Copy / Paste / Fill Row or Col / Clear */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setClipboardCell({ ...activeCellData });
                    showToast('Cell copied!');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  <Copy size={12} />
                  Copy Cell
                </button>
                <button
                  type="button"
                  disabled={!clipboardCell}
                  onClick={() => {
                    if (clipboardCell) {
                      updateActiveCell(clipboardCell);
                      showToast('Cell pasted!');
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  <ClipboardPaste size={12} />
                  Paste Cell
                </button>
                <button
                  type="button"
                  onClick={applyActiveCellToColumn}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold cursor-pointer"
                >
                  <Grid2x2Check size={12} />
                  Fill Column
                </button>
                <button
                  type="button"
                  onClick={applyActiveCellToRow}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold cursor-pointer"
                >
                  <Grid2x2Check size={12} />
                  Fill Row
                </button>
              </div>

              <button
                type="button"
                onClick={clearActiveCell}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
              >
                <Eraser size={13} />
                Clear This Cell
              </button>
            </div>

            {/* Print Options Box */}
            <div className="pt-3 border-t border-slate-100 space-y-2 text-[11px]">
              <p className="font-bold text-slate-700">Print &amp; Footer Note</p>
              <input
                type="text"
                dir="auto"
                value={grid.customFooterNote || ''}
                onChange={e => commitGrid({ ...grid, customFooterNote: e.target.value })}
                placeholder="Footer note (English / Sindhi)..."
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
              />
              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={grid.showSchoolHeaderOnPrint !== false}
                    onChange={e => commitGrid({ ...grid, showSchoolHeaderOnPrint: e.target.checked })}
                    className="rounded"
                  />
                  Official Header
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={grid.showSignaturesOnPrint !== false}
                    onChange={e => commitGrid({ ...grid, showSignaturesOnPrint: e.target.checked })}
                    className="rounded"
                  />
                  Signatures
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* HEADER RENAME MODAL */}
      {editingHeader && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                {editingHeader.type === 'corner'
                  ? 'Edit Corner Label'
                  : editingHeader.type === 'row'
                    ? 'Edit Row Header'
                    : 'Edit Column Header & Time'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingHeader(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Header Title (English / Sindhi / Urdu)</label>
              <input
                type="text"
                dir="auto"
                value={headerLabelDraft}
                onChange={e => setHeaderLabelDraft(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                autoFocus
              />
            </div>

            {editingHeader.type !== 'corner' && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {editingHeader.type === 'col' ? 'Time Range / Sub-label (e.g. 08:00 - 08:40)' : 'Sub-label (e.g. سومر / Room)'}
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={headerSubDraft}
                  onChange={e => setHeaderSubDraft(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingHeader(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveHeaderEditor}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold cursor-pointer"
              >
                Save Header
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
