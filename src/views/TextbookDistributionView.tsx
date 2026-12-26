import React, { useState } from 'react';
import {
  Library,
  BookOpen,
  Plus,
  Search,
  Printer,
  Download,
  CheckCircle2,
  Package,
  Users,
  Calendar,
  Trash2,
  Sparkles,
  FileSpreadsheet,
  X
} from 'lucide-react';
import { Student, InstitutionalSettings, TextbookItem, TextbookDistributionRecord, StudentClass } from '../types';
import { ALL_CLASSES, triggerPrint } from '../lib/utils';
import { SchoolHeader } from '../components/SchoolHeader';
import * as XLSX from 'xlsx';

interface TextbookDistributionViewProps {
  students: Student[];
  settings: InstitutionalSettings;
  distributionRecords: TextbookDistributionRecord[];
  onSaveDistributionRecords: (records: TextbookDistributionRecord[]) => void;
  textbookItems: TextbookItem[];
  onSaveTextbookItems: (items: TextbookItem[]) => void;
}

const defaultTextbookStock: TextbookItem[] = [
  { id: 'tb-1', bookName: 'Sindhi Text Book (Class 1)', subjectOrCategory: 'Sindhi', classLevel: 'Class 1', totalStock: 120, distributedCount: 45 },
  { id: 'tb-2', bookName: 'English Text Book (Class 1)', subjectOrCategory: 'English', classLevel: 'Class 1', totalStock: 120, distributedCount: 48 },
  { id: 'tb-3', bookName: 'Mathematics (Class 1)', subjectOrCategory: 'Math', classLevel: 'Class 1', totalStock: 120, distributedCount: 46 },
  { id: 'tb-4', bookName: 'Islamiat / Nazra Quran (Class 1)', subjectOrCategory: 'Islamiat', classLevel: 'Class 1', totalStock: 120, distributedCount: 45 },
  { id: 'tb-5', bookName: 'Sindhi Text Book (Class 5)', subjectOrCategory: 'Sindhi', classLevel: 'Class 5', totalStock: 150, distributedCount: 88 },
  { id: 'tb-6', bookName: 'General Science (Class 5)', subjectOrCategory: 'Science', classLevel: 'Class 5', totalStock: 150, distributedCount: 90 },
  { id: 'tb-7', bookName: 'Mathematics (Class 5)', subjectOrCategory: 'Math', classLevel: 'Class 5', totalStock: 150, distributedCount: 85 },
  { id: 'tb-8', bookName: 'Free School Bag & Stationery Kit', subjectOrCategory: 'Stationery', classLevel: 'Class 1', totalStock: 200, distributedCount: 140 },
  { id: 'tb-9', bookName: 'Free Student Uniform Set', subjectOrCategory: 'Uniform', classLevel: 'Class 2', totalStock: 180, distributedCount: 120 }
];

export const TextbookDistributionView: React.FC<TextbookDistributionViewProps> = ({
  students,
  settings,
  distributionRecords,
  onSaveDistributionRecords,
  textbookItems = defaultTextbookStock,
  onSaveTextbookItems
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'distribution' | 'inventory'>('distribution');

  // Form state for distributing items to a student
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [selectedItemsMap, setSelectedItemsMap] = useState<Record<string, { qty: number; condition: 'New' | 'Good' | 'Fair' }>>({});
  const [distributionDate, setDistributionDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [remarks, setRemarks] = useState<string>('Free Government Textbook Supply Scheme');

  const filteredRecords = distributionRecords.filter(r => {
    const matchesSearch =
      r.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.grNo.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesClass = selectedClassFilter === 'all' || r.currentClass === selectedClassFilter;
    return matchesSearch && matchesClass;
  });

  const handleDistribute = (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find(s => s.id === selectedStudentId);
    if (!student) {
      alert('Please select a valid student.');
      return;
    }

    const itemsReceived = Object.entries(selectedItemsMap)
      .filter(([_, val]: [string, { qty: number; condition: 'New' | 'Good' | 'Fair' }]) => val.qty > 0)
      .map(([itemId, val]: [string, { qty: number; condition: 'New' | 'Good' | 'Fair' }]) => {
        const tb = textbookItems.find(t => t.id === itemId);
        return {
          itemId,
          bookName: tb?.bookName || 'Textbook / Material',
          quantity: val.qty,
          condition: val.condition
        };
      });

    if (itemsReceived.length === 0) {
      alert('Please select at least one item quantity to distribute.');
      return;
    }

    const newRecord: TextbookDistributionRecord = {
      id: `dist-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      studentId: student.id,
      studentName: student.name,
      grNo: student.grNo,
      currentClass: student.currentClass,
      section: student.section,
      itemsReceived,
      distributionDate,
      distributedBy: settings.headmasterName,
      remarks
    };

    // Update stock counts
    const updatedStock = textbookItems.map(item => {
      const match = itemsReceived.find(i => i.itemId === item.id);
      if (match) {
        return { ...item, distributedCount: item.distributedCount + match.quantity };
      }
      return item;
    });

    onSaveTextbookItems(updatedStock);
    onSaveDistributionRecords([newRecord, ...distributionRecords]);
    setIsModalOpen(false);
    setSelectedItemsMap({});
    alert('Textbook & material distribution successfully logged!');
  };

  const handleExportExcel = () => {
    const data = distributionRecords.map((r, i) => ({
      'S.No': i + 1,
      'GR No': r.grNo,
      'Student Name': r.studentName,
      'Class': r.currentClass,
      'Section': r.section,
      'Items & Quantities': r.itemsReceived.map(i => `${i.bookName} (Qty: ${i.quantity}, ${i.condition})`).join('; '),
      'Distribution Date': r.distributionDate,
      'Distributed By': r.distributedBy,
      'Remarks': r.remarks || ''
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Free Textbooks Distribution');
    XLSX.writeFile(wb, `Textbook_Distribution_Register_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleDeleteRecord = (id: string) => {
    if (window.confirm('Delete this distribution log entry?')) {
      onSaveDistributionRecords(distributionRecords.filter(r => r.id !== id));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print bg-white border border-slate-200 p-6 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Library className="text-emerald-600" size={24} />
            Free Textbooks, Stationery & Uniform Distribution Register
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Government free textbook supply scheme & material inventory tracking for students (Fee-free administration).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('distribution')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'distribution' ? 'bg-emerald-600 text-white shadow-md' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Distribution Log ({distributionRecords.length})
          </button>
          <button
            onClick={() => setActiveTab('inventory')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'inventory' ? 'bg-emerald-600 text-white shadow-md' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Stock & Inventory ({textbookItems.length})
          </button>
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all"
          >
            <FileSpreadsheet size={15} />
            Export Excel
          </button>
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all"
          >
            <Plus size={16} />
            Distribute Books/Items
          </button>
          <button
            onClick={() => triggerPrint('landscape')}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg shadow-sm transition-all"
          >
            <Printer size={15} />
            Print Register
          </button>
        </div>
      </div>

      {/* Printable Area */}
      <div className="printable-area bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        <div className="hidden print:block mb-4">
          <SchoolHeader settings={settings} title="FREE TEXTBOOKS & MATERIALS DISTRIBUTION REGISTER" />
        </div>

        {activeTab === 'distribution' ? (
          <div>
            <div className="no-print flex flex-col sm:flex-row gap-3 mb-4 items-center justify-between">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                <input
                  type="text"
                  placeholder="Search student or GR no..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-xs text-slate-500 font-semibold">Class Filter:</span>
                <select
                  value={selectedClassFilter}
                  onChange={e => setSelectedClassFilter(e.target.value)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="all">All Classes</option>
                  {ALL_CLASSES.map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white font-bold uppercase text-[10px]">
                    <th className="p-2.5 border border-slate-800">#</th>
                    <th className="p-2.5 border border-slate-800">GR No</th>
                    <th className="p-2.5 border border-slate-800">Student Name & Father</th>
                    <th className="p-2.5 border border-slate-800">Class</th>
                    <th className="p-2.5 border border-slate-800">Free Books & Items Received</th>
                    <th className="p-2.5 border border-slate-800">Date</th>
                    <th className="p-2.5 border border-slate-800">Distributed By</th>
                    <th className="no-print p-2.5 border border-slate-800 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-8 text-slate-400 italic">
                        No textbook distribution records found. Click "Distribute Books/Items" to record new supplies.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((r, idx) => {
                      const st = students.find(s => s.id === r.studentId);
                      return (
                        <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                          <td className="p-2.5 border border-slate-200 font-mono text-slate-500">{idx + 1}</td>
                          <td className="p-2.5 border border-slate-200 font-mono font-bold">{r.grNo}</td>
                          <td className="p-2.5 border border-slate-200">
                            <span className="font-bold text-slate-900">{r.studentName}</span>
                            {st && <span className="block text-[10px] text-slate-500">S/o {st.fatherName}</span>}
                          </td>
                          <td className="p-2.5 border border-slate-200 font-semibold">{r.currentClass} - {r.section}</td>
                          <td className="p-2.5 border border-slate-200">
                            <div className="space-y-1">
                              {r.itemsReceived.map((item, i) => (
                                <div key={i} className="inline-block bg-emerald-50 text-emerald-900 border border-emerald-200 rounded px-2 py-0.5 text-[11px] mr-1 mb-1 font-medium">
                                  📚 {item.bookName} (Qty: {item.quantity})
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="p-2.5 border border-slate-200 font-mono">{r.distributionDate}</td>
                          <td className="p-2.5 border border-slate-200">{r.distributedBy}</td>
                          <td className="no-print p-2.5 border border-slate-200 text-center">
                            <button
                              onClick={() => handleDeleteRecord(r.id)}
                              className="p-1 hover:bg-rose-50 text-rose-600 rounded transition-colors"
                              title="Delete record"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-900 uppercase">Government Textbook & Material Stock Inventory</h2>
              <span className="text-xs text-slate-500">Total Registered Items: {textbookItems.length}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {textbookItems.map(item => {
                const remaining = item.totalStock - item.distributedCount;
                const percent = Math.round((item.distributedCount / (item.totalStock || 1)) * 100);
                return (
                  <div key={item.id} className="bg-slate-50 border border-slate-200 p-4 rounded-xl shadow-xs space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                          {item.classLevel} • {item.subjectOrCategory}
                        </span>
                        <h3 className="text-xs font-bold text-slate-900 mt-2">{item.bookName}</h3>
                      </div>
                      <Package className="text-slate-400" size={20} />
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-center">
                      <div className="bg-white p-2 rounded border border-slate-200">
                        <span className="block text-[10px] text-slate-500 font-semibold">Total Stock</span>
                        <span className="text-sm font-black text-slate-900">{item.totalStock}</span>
                      </div>
                      <div className="bg-white p-2 rounded border border-slate-200">
                        <span className="block text-[10px] text-slate-500 font-semibold">Distributed</span>
                        <span className="text-sm font-black text-emerald-600">{item.distributedCount}</span>
                      </div>
                      <div className="bg-white p-2 rounded border border-slate-200">
                        <span className="block text-[10px] text-slate-500 font-semibold">Remaining</span>
                        <span className="text-sm font-black text-blue-600">{remaining}</span>
                      </div>
                    </div>

                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div className="bg-emerald-600 h-full transition-all" style={{ width: `${Math.min(percent, 100)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Distribution Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="text-emerald-600" size={18} />
                Distribute Free Textbooks & Stationery to Student
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="p-1 hover:bg-slate-100 rounded-lg">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleDistribute} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Student:</label>
                <select
                  value={selectedStudentId}
                  onChange={e => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                >
                  {students.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} (GR: {s.grNo} - {s.currentClass} {s.section})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Distribution Date:</label>
                  <input
                    type="date"
                    value={distributionDate}
                    onChange={e => setDistributionDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Distributed By:</label>
                  <input
                    type="text"
                    value={settings.headmasterName}
                    readOnly
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-300 rounded-lg text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-2">Select Books & Items to Issue:</label>
                <div className="space-y-2 max-h-56 overflow-y-auto p-2 border border-slate-200 rounded-lg bg-slate-50">
                  {textbookItems.map(tb => {
                    const currentEntry = selectedItemsMap[tb.id] || { qty: 0, condition: 'New' };
                    return (
                      <div key={tb.id} className="flex items-center justify-between bg-white p-2.5 rounded border border-slate-200 gap-2">
                        <div className="flex-1">
                          <span className="font-bold text-slate-900 block">{tb.bookName}</span>
                          <span className="text-[10px] text-slate-500">{tb.classLevel} • Available Stock: {tb.totalStock - tb.distributedCount}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={currentEntry.condition}
                            onChange={e => setSelectedItemsMap({
                              ...selectedItemsMap,
                              [tb.id]: { ...currentEntry, condition: e.target.value as any }
                            })}
                            className="px-2 py-1 border border-slate-300 rounded text-[11px]"
                          >
                            <option value="New">Brand New</option>
                            <option value="Good">Good</option>
                            <option value="Fair">Fair</option>
                          </select>
                          <input
                            type="number"
                            min="0"
                            max="5"
                            value={currentEntry.qty}
                            onChange={e => setSelectedItemsMap({
                              ...selectedItemsMap,
                              [tb.id]: { ...currentEntry, qty: parseInt(e.target.value) || 0 }
                            })}
                            className="w-16 px-2 py-1 border border-slate-300 rounded text-center font-bold text-xs"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Remarks / Scheme Details:</label>
                <input
                  type="text"
                  value={remarks}
                  onChange={e => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-md"
                >
                  Confirm & Log Distribution
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
