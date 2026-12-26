import React, { useState, useEffect } from 'react';
import {
  Send,
  Plus,
  Search,
  Filter,
  Printer,
  Calendar,
  Building2,
  FileText,
  CheckCircle2,
  X,
  Trash2,
  Sliders,
  Maximize2,
  Minimize2,
  Type,
  Layers,
  Archive,
  Eye,
  RotateCcw,
  Check,
  ShieldCheck,
  Sparkles,
  Edit2
} from 'lucide-react';
import { OutwardDakRecord, InstitutionalSettings, DigitalArchiveEntry } from '../types';
import { triggerPrint, generateOutwardNumber, generateFullOutwardNo, getCategoryPrefixCode, sortOutwardRecords } from '../lib/utils';
import { SchoolLogo } from '../components/SchoolLogo';
import { createArchiveEntry } from '../lib/archiveService';
import { CLOUD_CONFIG_UPDATED_EVENT, syncSharedConfigDoc } from '../lib/firestoreSync';

interface OutwardRegisterViewProps {
  outwardRecords: OutwardDakRecord[];
  onSaveOutward: (records: OutwardDakRecord[]) => void;
  settings: InstitutionalSettings;
  onIssueOutward?: (data: Partial<OutwardDakRecord>) => OutwardDakRecord;
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entry: DigitalArchiveEntry) => void;
}

export const OutwardRegisterView: React.FC<OutwardRegisterViewProps> = ({
  outwardRecords,
  onSaveOutward,
  settings,
  onIssueOutward,
  archive,
  onSaveArchive,
  onAutoArchive
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedRecordIds, setSelectedRecordIds] = useState<Set<string>>(new Set());
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<OutwardDakRecord | null>(null);
  const [isControlsOpen, setIsControlsOpen] = useState(true);

  const handleSaveEditedRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;

    const updated = outwardRecords.map(r => r.id === editingRecord.id ? editingRecord : r);
    onSaveOutward(updated);
    setEditingRecord(null);
  };

  // --- Print & Layout Customization Settings ---
  const [fontSize, setFontSize] = useState<number>(8.5); // in pt (7 to 13)
  const [rowDensity, setRowDensity] = useState<'compact' | 'standard' | 'relaxed' | 'roomy'>('standard');
  const [tableWidthPercent, setTableWidthPercent] = useState<number>(100); // 90 to 100%
  const [logoSize, setLogoSize] = useState<number>(72);
  const [showLogo, setShowLogo] = useState<boolean>(true);
  const [showSindhiSubtitles, setShowSindhiSubtitles] = useState<boolean>(true);
  const [showCategoryColumn, setShowCategoryColumn] = useState<boolean>(true);
  const [showPeonSignBox, setShowPeonSignBox] = useState<boolean>(true);
  const [zoomScale, setZoomScale] = useState<number>(100); // 85% to 115%
  const [archivedSuccessToast, setArchivedSuccessToast] = useState<string>('');

  // Load user saved print preferences from localStorage & Cloud Firestore
  useEffect(() => {
    const applyPrefsFromStorage = () => {
      try {
        const savedPref = localStorage.getItem('outward_print_preferences');
        if (savedPref) {
          const p = JSON.parse(savedPref);
          if (p.fontSize) setFontSize(p.fontSize);
          if (p.rowDensity) setRowDensity(p.rowDensity);
          if (p.tableWidthPercent) setTableWidthPercent(p.tableWidthPercent);
          if (p.logoSize) setLogoSize(p.logoSize);
          if (p.showLogo !== undefined) setShowLogo(p.showLogo);
          if (p.showSindhiSubtitles !== undefined) setShowSindhiSubtitles(p.showSindhiSubtitles);
          if (p.showCategoryColumn !== undefined) setShowCategoryColumn(p.showCategoryColumn);
          if (p.showPeonSignBox !== undefined) setShowPeonSignBox(p.showPeonSignBox);
          if (p.zoomScale) setZoomScale(p.zoomScale);
        }
      } catch (e) {
        console.warn('Could not load outward print preferences:', e);
      }
    };
    applyPrefsFromStorage();
    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, applyPrefsFromStorage);
    return () => window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, applyPrefsFromStorage);
  }, []);

  const savePrintPreferences = (updated: Record<string, any>) => {
    try {
      const current = {
        fontSize,
        rowDensity,
        tableWidthPercent,
        logoSize,
        showLogo,
        showSindhiSubtitles,
        showCategoryColumn,
        showPeonSignBox,
        zoomScale,
        ...updated
      };
      localStorage.setItem('outward_print_preferences', JSON.stringify(current));
      syncSharedConfigDoc('outward_print_preferences', 'outward', { prefs: current }).catch(() => {});
    } catch (e) {
      console.warn('Could not save outward print preferences:', e);
    }
  };

  const handleResetDefaults = () => {
    setFontSize(8.5);
    setRowDensity('standard');
    setTableWidthPercent(100);
    setLogoSize(56);
    setShowLogo(true);
    setShowSindhiSubtitles(true);
    setShowCategoryColumn(true);
    setShowPeonSignBox(true);
    setZoomScale(100);
    localStorage.removeItem('outward_print_preferences');
  };

  const currentYear = new Date().getFullYear();
  
  const [formData, setFormData] = useState<Partial<OutwardDakRecord>>({
    dispatchNo: '',
    dispatchDate: new Date().toISOString().split('T')[0],
    recipient: '',
    subject: '',
    category: 'Official Letter',
    dispatchedBy: settings.headmasterName,
    remarks: 'Hand delivered / signed on Peon Book'
  });

  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const filteredRecords = React.useMemo(() => {
    const matched = (outwardRecords || []).filter(r => {
      const sQuery = (searchQuery || '').toLowerCase().trim();
      if (!sQuery && selectedCategory === 'all') return true;

      const dispatchNum = (r.dispatchNo || r.outwardNo || '').toLowerCase();
      const recipientName = (r.recipient || r.addressedTo || '').toLowerCase();
      const subjectText = (r.subject || '').toLowerCase();
      const categoryText = r.category || 'Official Letter';

      const matchesSearch =
        !sQuery ||
        dispatchNum.includes(sQuery) ||
        recipientName.includes(sQuery) ||
        subjectText.includes(sQuery);

      const matchesCategory = selectedCategory === 'all' ||
        categoryText.toLowerCase() === selectedCategory.toLowerCase() ||
        getCategoryPrefixCode(categoryText) === getCategoryPrefixCode(selectedCategory);

      return matchesSearch && matchesCategory;
    });

    // Primary sort: Date of Issue | Secondary sort: Outward sequence number
    return sortOutwardRecords(matched, sortOrder === 'asc');
  }, [outwardRecords, searchQuery, selectedCategory, sortOrder]);

  const handleToggleSelectAll = () => {
    if (selectedRecordIds.size > 0 && selectedRecordIds.size === filteredRecords.length) {
      setSelectedRecordIds(new Set());
    } else {
      setSelectedRecordIds(new Set(filteredRecords.map(r => r.id)));
    }
  };

  const handleToggleSelectRecord = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedRecordIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleOpenAddModal = () => {
    const defaultCat = 'Official Letter';
    const today = new Date().toISOString().split('T')[0];
    const fullNo = generateFullOutwardNo(outwardRecords, defaultCat, today);

    setFormData({
      dispatchNo: fullNo,
      dispatchDate: today,
      recipient: 'Taluka Education Officer (TEO Primary / Elementary), Dahli',
      subject: '',
      category: defaultCat,
      dispatchedBy: settings.headmasterName,
      remarks: 'Hand delivered / signed on Peon Book'
    });
    setIsAddModalOpen(true);
  };

  const handleCategoryChangeInForm = (newCat: string) => {
    const fullNo = generateFullOutwardNo(outwardRecords, newCat, formData.dispatchDate);
    setFormData(prev => ({
      ...prev,
      category: newCat as any,
      dispatchNo: fullNo
    }));
  };

  const handleDateChangeInForm = (newDate: string) => {
    const fullNo = generateFullOutwardNo(outwardRecords, formData.category || 'Official Letter', newDate);
    setFormData(prev => ({
      ...prev,
      dispatchDate: newDate,
      dispatchNo: fullNo
    }));
  };

  const handleCreateRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.subject || !formData.recipient) {
      alert('Please fill out Subject and Recipient.');
      return;
    }

    const newRecord: OutwardDakRecord = {
      id: `out-${Date.now()}`,
      dispatchNo: formData.dispatchNo || `OUT-${Date.now()}`,
      dispatchDate: formData.dispatchDate || new Date().toISOString().split('T')[0],
      recipient: formData.recipient || '',
      subject: formData.subject || '',
      category: (formData.category as any) || 'Official Letter',
      dispatchedBy: formData.dispatchedBy || settings.headmasterName,
      remarks: formData.remarks || ''
    };

    onSaveOutward([newRecord, ...outwardRecords]);
    setIsAddModalOpen(false);
  };

  const handleDeleteOutward = (recordId: string) => {
    if (window.confirm('Are you sure you want to delete this outward dispatch record?')) {
      const updated = outwardRecords.filter(r => r.id !== recordId);
      onSaveOutward(updated);
      setSelectedRecordIds(prev => {
        const next = new Set(prev);
        next.delete(recordId);
        return next;
      });
    }
  };

  const handleDeleteSelected = () => {
    if (selectedRecordIds.size === 0) return;
    const count = selectedRecordIds.size;
    if (window.confirm(`Are you sure you want to permanently delete ${count} selected dispatch record${count > 1 ? 's' : ''}?`)) {
      const updated = outwardRecords.filter(r => !selectedRecordIds.has(r.id));
      onSaveOutward(updated);
      setSelectedRecordIds(new Set());
    }
  };

  const handlePrintAndArchive = (printAfter: boolean = true) => {
    if (onAutoArchive) {
      const el = document.getElementById('outward-register-printable-table');
      const htmlContent = el ? el.outerHTML : '';
      const entry = createArchiveEntry({
        title: `Outward Dispatch Register (جاور رجسٽر) - ${filteredRecords.length} Records (Landscape)`,
        category: 'Official Letter',
        fileName: `Outward_Register_Landscape_${Date.now()}.html`,
        htmlContent,
        metadata: {
          categoryFilter: selectedCategory,
          totalRecords: filteredRecords.length,
          academicYear: settings.currentAcademicYear
        }
      });
      onAutoArchive(entry);
      setArchivedSuccessToast(`Archived ${filteredRecords.length} dispatch logs into Permanent Digital Vault.`);
      setTimeout(() => setArchivedSuccessToast(''), 4000);
    }
    if (printAfter) {
      triggerPrint();
    }
  };

  // Row height & cell padding mapping
  const getRowPaddingClass = () => {
    switch (rowDensity) {
      case 'compact': return 'py-1 px-1.5 leading-tight';
      case 'relaxed': return 'py-3 px-3 leading-normal';
      case 'roomy': return 'py-4 px-3.5 leading-relaxed';
      case 'standard':
      default: return 'py-2 px-2.5 leading-snug';
    }
  };

  const getPrintPaddingCss = () => {
    switch (rowDensity) {
      case 'compact': return '2px 3px';
      case 'relaxed': return '6px 6px';
      case 'roomy': return '8px 8px';
      case 'standard':
      default: return '4px 4px';
    }
  };

  const totalColumns = (showCategoryColumn ? 7 : 6);

  return (
    <div className="space-y-5">
      {/* Dynamic CSS Stylesheet for High-Precision Landscape Edge-to-Edge Printing */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page {
            size: A4 landscape !important;
            margin: 4mm 4mm 4mm 4mm !important;
          }
          html, body {
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print,
          nav, aside, header, .sidebar, button, input[type="checkbox"] {
            display: none !important;
          }
          .outward-printable-container {
            width: ${tableWidthPercent}% !important;
            max-width: 100% !important;
            margin: 0 auto !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            background: #ffffff !important;
            overflow: visible !important;
            display: block !important;
            zoom: ${zoomScale}%;
          }
          .overflow-x-auto {
            overflow: visible !important;
            width: 100% !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
            font-size: ${fontSize}pt !important;
            table-layout: auto !important;
            border: 1.5px solid #0f172a !important;
          }
          thead {
            display: table-header-group !important;
          }
          tbody tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          th {
            padding: ${getPrintPaddingCss()} !important;
            background-color: #f1f5f9 !important;
            -webkit-print-color-adjust: exact !important;
            border: 1px solid #0f172a !important;
            color: #0f172a !important;
            font-size: ${Math.max(7.5, fontSize * 0.95)}pt !important;
          }
          td {
            padding: ${getPrintPaddingCss()} !important;
            border: 1px solid #0f172a !important;
            font-size: ${fontSize}pt !important;
            color: #0f172a !important;
            word-wrap: break-word !important;
            overflow-wrap: break-word !important;
            word-break: break-word !important;
            white-space: normal !important;
          }
          .print-header-repeat th {
            border: none !important;
            border-bottom: 2px solid #0f172a !important;
            background-color: #ffffff !important;
            padding: 4px 6px 8px 6px !important;
          }
          .print-meta-subbar th {
            border: 1px solid #0f172a !important;
            background-color: #f8fafc !important;
            padding: 3px 6px !important;
          }
        }
      `}} />

      {/* Top Header Card */}
      <div className="no-print bg-white border border-slate-200 p-5 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
              <Send size={20} />
            </div>
            <div>
              <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
                Official Outward / Dak Dispatch Register
                <span className="text-xs font-mono font-bold bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full border border-indigo-200">
                  A4 Landscape
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Government dispatch records, letter serial numbers, and physical postal delivery logbook (جاور رجسٽر).
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Customizer Drawer Toggle */}
          <button
            onClick={() => setIsControlsOpen(!isControlsOpen)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
              isControlsOpen
                ? 'bg-indigo-50 border-indigo-300 text-indigo-700 shadow-2xs'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle Print Layout & Font/Height Controls"
          >
            <Sliders size={14} className={isControlsOpen ? 'text-indigo-600' : 'text-slate-500'} />
            <span>{isControlsOpen ? 'Hide Print Controls' : 'Print Controls (Font/Width/Height)'}</span>
          </button>

          {/* Archive Action */}
          <button
            onClick={() => handlePrintAndArchive(false)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-xs transition-colors cursor-pointer"
            title="Save high-fidelity copy directly to the permanent Digital Archive Vault"
          >
            <Archive size={14} className="text-emerald-700" />
            <span>Save to Archive</span>
          </button>

          {/* Primary Print Button */}
          <button
            onClick={() => handlePrintAndArchive(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
          >
            <Printer size={15} />
            <span>Print Landscape Register</span>
          </button>

          {/* Log Entry Button */}
          <button
            onClick={handleOpenAddModal}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>New Dispatch Entry</span>
          </button>
        </div>
      </div>

      {/* Success Toast for Archiving */}
      {archivedSuccessToast && (
        <div className="no-print bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{archivedSuccessToast}</span>
        </div>
      )}

      {/* Comprehensive Print & Layout Customization Toolbar */}
      {isControlsOpen && (
        <div className="no-print bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 border border-indigo-200/80 p-4 rounded-xl shadow-xs space-y-3.5">
          <div className="flex items-center justify-between border-b border-indigo-100 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                ⚙️
              </span>
              <h3 className="font-bold text-xs text-slate-900">
                Landscape Register Layout & Print Customizer (سائيز، فونٽ، ۽ اوچائي ڪنٽرول)
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleResetDefaults}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 bg-white px-2.5 py-1 rounded border border-slate-200 transition-colors"
                title="Reset all settings to recommended defaults"
              >
                <RotateCcw size={12} />
                <span>Reset Defaults</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            {/* 1. Data Font Size Control */}
            <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Type size={14} className="text-indigo-600" />
                  <span>Data Font Size:</span>
                </label>
                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded text-[11px]">
                  {fontSize} pt
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="7"
                  max="12"
                  step="0.5"
                  value={fontSize}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setFontSize(val);
                    savePrintPreferences({ fontSize: val });
                  }}
                  className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium">
                <button onClick={() => { setFontSize(7.5); savePrintPreferences({ fontSize: 7.5 }); }} className="hover:text-indigo-600">Compact (7.5pt)</button>
                <button onClick={() => { setFontSize(8.5); savePrintPreferences({ fontSize: 8.5 }); }} className="hover:text-indigo-600 font-bold">Standard (8.5pt)</button>
                <button onClick={() => { setFontSize(10); savePrintPreferences({ fontSize: 10 }); }} className="hover:text-indigo-600">Large (10pt)</button>
              </div>
            </div>

            {/* 2. Row Height & Density Control */}
            <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Layers size={14} className="text-indigo-600" />
                  <span>Row Height & Spacing:</span>
                </label>
                <span className="font-bold text-indigo-700 uppercase text-[10px] bg-indigo-50 px-1.5 py-0.5 rounded">
                  {rowDensity}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['compact', 'standard', 'relaxed', 'roomy'] as const).map(density => (
                  <button
                    key={density}
                    onClick={() => {
                      setRowDensity(density);
                      savePrintPreferences({ rowDensity: density });
                    }}
                    className={`py-1 text-[10.5px] font-bold rounded capitalize border transition-all cursor-pointer ${
                      rowDensity === density
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {density === 'compact' ? 'Tight' : density === 'standard' ? 'Normal' : density === 'relaxed' ? 'Roomy' : 'Tall'}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-400">
                Tight fits more entries per printed page; Tall leaves room for manual handwriting.
              </p>
            </div>

            {/* 3. Table Edge-to-Edge Width & Scaling */}
            <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Maximize2 size={14} className="text-indigo-600" />
                  <span>Landscape Table Width:</span>
                </label>
                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded text-[11px]">
                  {tableWidthPercent}% (Full-Bleed)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {[100, 98, 95].map(w => (
                  <button
                    key={w}
                    onClick={() => {
                      setTableWidthPercent(w);
                      savePrintPreferences({ tableWidthPercent: w });
                    }}
                    className={`flex-1 py-1 text-[10.5px] font-bold rounded border transition-all cursor-pointer ${
                      tableWidthPercent === w
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {w === 100 ? '100% (Edges)' : `${w}% Fit`}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                <span>Zoom Scale: {zoomScale}%</span>
                <div className="flex gap-1">
                  <button 
                    onClick={() => { const z = Math.max(80, zoomScale - 5); setZoomScale(z); savePrintPreferences({ zoomScale: z }); }}
                    className="px-1.5 py-0.5 bg-slate-100 rounded border hover:bg-slate-200 font-mono font-bold"
                  >
                    -
                  </button>
                  <button 
                    onClick={() => { const z = Math.min(120, zoomScale + 5); setZoomScale(z); savePrintPreferences({ zoomScale: z }); }}
                    className="px-1.5 py-0.5 bg-slate-100 rounded border hover:bg-slate-200 font-mono font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Monogram & Column Elements */}
            <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs space-y-2">
              <label className="font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles size={14} className="text-amber-600" />
                <span>Header & Columns Options:</span>
              </label>
              <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                <button
                  onClick={() => {
                    const next = !showLogo;
                    setShowLogo(next);
                    savePrintPreferences({ showLogo: next });
                  }}
                  className={`px-2 py-1 rounded font-semibold border text-left flex items-center justify-between transition-colors cursor-pointer ${
                    showLogo ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span>School Logo</span>
                  {showLogo && <Check size={12} className="text-emerald-600 shrink-0" />}
                </button>

                <button
                  onClick={() => {
                    const next = !showSindhiSubtitles;
                    setShowSindhiSubtitles(next);
                    savePrintPreferences({ showSindhiSubtitles: next });
                  }}
                  className={`px-2 py-1 rounded font-semibold border text-left flex items-center justify-between transition-colors cursor-pointer ${
                    showSindhiSubtitles ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span>سنڌي Titles</span>
                  {showSindhiSubtitles && <Check size={12} className="text-emerald-600 shrink-0" />}
                </button>

                <button
                  onClick={() => {
                    const next = !showCategoryColumn;
                    setShowCategoryColumn(next);
                    savePrintPreferences({ showCategoryColumn: next });
                  }}
                  className={`px-2 py-1 rounded font-semibold border text-left flex items-center justify-between transition-colors cursor-pointer ${
                    showCategoryColumn ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span>Category Col</span>
                  {showCategoryColumn && <Check size={12} className="text-emerald-600 shrink-0" />}
                </button>

                <button
                  onClick={() => {
                    const next = !showPeonSignBox;
                    setShowPeonSignBox(next);
                    savePrintPreferences({ showPeonSignBox: next });
                  }}
                  className={`px-2 py-1 rounded font-semibold border text-left flex items-center justify-between transition-colors cursor-pointer ${
                    showPeonSignBox ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span>Peon Signature</span>
                  {showPeonSignBox && <Check size={12} className="text-emerald-600 shrink-0" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Category Series Quick Overview */}
      <div className="no-print grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
        {[
          { key: 'Official Letter', label: 'Official Letters', code: 'LTR', icon: '✉️', color: 'bg-blue-50/80 border-blue-200 text-blue-900' },
          { key: 'Certificate Issuance', label: 'Certificates', code: 'CERT', icon: '📜', color: 'bg-emerald-50/80 border-emerald-200 text-emerald-900' },
          { key: 'Teacher Report', label: 'Teacher Reports', code: 'TCH', icon: '👨‍🏫', color: 'bg-amber-50/80 border-amber-200 text-amber-900' },
          { key: 'Leave Application', label: 'Leave Apps', code: 'LEAVE', icon: '📝', color: 'bg-purple-50/80 border-purple-200 text-purple-900' },
          { key: 'Budget / Financial', label: 'Financial & BISP', code: 'FIN', icon: '💰', color: 'bg-indigo-50/80 border-indigo-200 text-indigo-900' },
          { key: 'Result Gazette', label: 'Results & OMR', code: 'RESULT', icon: '📊', color: 'bg-rose-50/80 border-rose-200 text-rose-900' },
        ].map(catItem => {
          const nextSeq = generateOutwardNumber(outwardRecords, catItem.key, currentYear);
          const sampleNo = generateFullOutwardNo(outwardRecords, catItem.key, currentYear);
          const count = (outwardRecords || []).filter(r => getCategoryPrefixCode(r.category) === catItem.code).length;
          const isSelected = selectedCategory === catItem.key || (selectedCategory !== 'all' && getCategoryPrefixCode(selectedCategory) === catItem.code);

          return (
            <button
              key={catItem.key}
              onClick={() => setSelectedCategory(isSelected ? 'all' : catItem.key)}
              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${catItem.color} ${
                isSelected ? 'ring-2 ring-blue-600 shadow-md scale-[1.02]' : 'hover:shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-base">{catItem.icon}</span>
                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-white/90 border border-slate-300 font-mono shadow-2xs">
                  Series #{nextSeq}
                </span>
              </div>
              <p className="font-bold text-xs truncate">{catItem.label}</p>
              <p className="text-[9.5px] font-mono opacity-80 truncate mt-0.5" title={sampleNo}>
                {sampleNo}
              </p>
              <p className="text-[9px] opacity-75 mt-0.5 font-semibold">
                {count} {count === 1 ? 'record' : 'records'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedRecordIds.size > 0 && (
        <div className="no-print bg-rose-50 border-2 border-rose-300 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md animate-in fade-in sticky top-2 z-20">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-rose-600 text-white font-black flex items-center justify-center text-xs shadow-xs">
              {selectedRecordIds.size}
            </span>
            <div>
              <span className="font-bold text-slate-900 block text-xs">
                {selectedRecordIds.size} Outward Record{selectedRecordIds.size > 1 ? 's' : ''} Selected
              </span>
              <span className="text-[10px] text-rose-700 font-medium">
                Bulk action active. Delete selected dispatches permanently.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedRecordIds(new Set())}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold transition-colors cursor-pointer text-xs"
            >
              Deselect All
            </button>
            <button
              onClick={handleDeleteSelected}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer text-xs"
            >
              <Trash2 size={14} />
              <span>Delete Selected ({selectedRecordIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="no-print bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex-1 w-full relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Dispatch No, Recipient Office, or Letter Subject..."
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg pl-9 pr-4 py-2 focus:ring-2 focus:ring-blue-500 transition-all placeholder:text-slate-400"
          />
        </div>

        <div className="w-full md:w-56">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 text-xs rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Dispatch Categories</option>
            <option value="Official Letter">Official Letters</option>
            <option value="Certificate">Certificates / SLC Dispatches</option>
            <option value="Attendance Report">Attendance Reports</option>
            <option value="Result Gazette">Result Gazettes</option>
            <option value="Budget / Financial">Budget / Financial Daks</option>
          </select>
        </div>

        {/* Sort indicator & toggle: Date then Number */}
        <button
          type="button"
          onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
          className="no-print w-full md:w-auto shrink-0 px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
          title="Sorted first by Date of Issue, then by Outward Sequence Number"
        >
          <span className="font-sans">ترتيب:</span>
          <span>Date & No. ({sortOrder === 'asc' ? 'Earliest First ↑' : 'Latest First ↓'})</span>
        </button>

        {filteredRecords.length > 0 && (
          <button
            onClick={handleToggleSelectAll}
            className="no-print w-full md:w-auto shrink-0 px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition-colors cursor-pointer"
          >
            {selectedRecordIds.size > 0 && selectedRecordIds.size === filteredRecords.length
              ? 'Deselect All'
              : `Select All (${filteredRecords.length})`}
          </button>
        )}
      </div>

      {/* Printable Area - Formatted Specifically for High-Fidelity Multi-Page Landscape Printing */}
      <div 
        id="outward-register-printable-table" 
        className="outward-printable-container bg-white text-slate-900 rounded-xl overflow-hidden shadow-xs border border-slate-300"
        style={{ width: `${tableWidthPercent}%`, margin: '0 auto' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse border border-slate-900">
            {/* THEAD: Repeated automatically by browser print engine on EVERY printed page! */}
            <thead>
              {/* Top Repeating School Header Row */}
              <tr className="print-header-repeat bg-white text-slate-950">
                <th colSpan={totalColumns + 1} className="p-3 bg-white border-b-2 border-slate-900 text-left font-normal">
                  <div className="flex items-center justify-between gap-3">
                    {/* Left: School Emblem Monogram */}
                    {showLogo && (
                      <div className="shrink-0">
                        <SchoolLogo
                          size={logoSize}
                          schoolNameText={settings.schoolName}
                          semisCodeText={`SEMIS: ${settings.semisCode}`}
                          className="shadow-2xs border border-amber-400"
                        />
                      </div>
                    )}

                    {/* Center: Official Government & School Hierarchy */}
                    <div className="flex-1 text-center px-2">
                      <p className="text-[10px] md:text-[11px] font-black uppercase tracking-wider text-slate-800 leading-tight">
                        Government of Sindh • School Education & Literacy Department
                      </p>

                      <h1 className="font-black uppercase tracking-tight text-slate-950 mt-0.5 font-serif text-sm md:text-base lg:text-lg leading-tight">
                        {settings.schoolName}
                      </h1>

                      {showSindhiSubtitles && settings.sindhiUrduName && (
                        <p className="text-xs md:text-sm font-bold text-slate-900 mt-0.5 font-sans leading-tight" dir="rtl">
                          {settings.sindhiUrduName}
                        </p>
                      )}

                      <p className="text-[10px] md:text-[10.5px] text-slate-700 font-mono mt-0.5 font-semibold">
                        SEMIS Code: <strong>{settings.semisCode}</strong>
                        {settings.taluka && <> • Taluka: <strong>{settings.taluka}</strong></>}
                        {settings.district && <> • District: <strong>{settings.district}</strong></>}
                        {settings.headmasterName && <> • Headmaster: <strong>{settings.headmasterName}</strong></>}
                      </p>

                      <div className="inline-block mt-1 bg-slate-900 text-white px-3 py-0.5 rounded font-bold text-[11px] uppercase tracking-wide">
                        OFFICIAL OUTWARD / DAK DISPATCH REGISTER (جاور رجسٽر)
                      </div>
                    </div>

                    {/* Right: Print Date, Verification & Academic Year */}
                    <div className="shrink-0 text-right text-[10px] font-mono font-semibold space-y-0.5 border-l border-slate-300 pl-3">
                      <div className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-300 font-bold">
                        YEAR: {settings.currentAcademicYear || currentYear}
                      </div>
                      <div className="text-slate-600">
                        Date: {new Date().toLocaleDateString('en-GB')}
                      </div>
                      <div className="text-[9px] text-emerald-800 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                        ✓ Official Record
                      </div>
                    </div>
                  </div>
                </th>
              </tr>

              {/* Sub-meta row: Filter details & Total Counts */}
              <tr className="print-meta-subbar bg-slate-100 text-slate-800 text-[10px] font-mono border-b border-slate-900">
                <th colSpan={totalColumns + 1} className="py-1.5 px-3 bg-slate-100 border border-slate-900">
                  <div className="flex justify-between items-center text-[10px] font-mono font-bold text-slate-800">
                    <span>CATEGORY FILTER: <strong>{selectedCategory.toUpperCase()}</strong></span>
                    <span>TOTAL LOGGED ENTRIES: <strong>{filteredRecords.length} DISPATCHES</strong></span>
                    <span>PAGE ORIENTATION: <strong>A4 LANDSCAPE (FULL BLEED)</strong></span>
                  </div>
                </th>
              </tr>

              {/* Column Headers with Dual Language Labels */}
              <tr className="bg-slate-200 text-slate-950 font-bold border-b-2 border-slate-900 text-center text-[10.5px]">
                <th className="border border-slate-900 p-2 w-8 text-center no-print">
                  <input
                    type="checkbox"
                    checked={filteredRecords.length > 0 && selectedRecordIds.size === filteredRecords.length}
                    onChange={handleToggleSelectAll}
                    className="w-3.5 h-3.5 rounded border-slate-400 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    title="Select all"
                  />
                </th>
                <th className="border border-slate-900 p-2 w-10 text-center">
                  S#<br/>
                  {showSindhiSubtitles && <span className="text-[8.5px] font-normal">نمبر</span>}
                </th>
                <th className="border border-slate-900 p-2 w-36 text-left">
                  Dispatch / Outward No<br/>
                  {showSindhiSubtitles && <span className="text-[8.5px] font-normal">جاور خط نمبر</span>}
                </th>
                <th className="border border-slate-900 p-2 w-24 text-center">
                  Date<br/>
                  {showSindhiSubtitles && <span className="text-[8.5px] font-normal">تاريخ</span>}
                </th>
                <th className="border border-slate-900 p-2 min-w-[200px] text-left">
                  To Whom Addressed (Recipient Office / Authority)<br/>
                  {showSindhiSubtitles && <span className="text-[8.5px] font-normal">جنهن ڏانهن اماڻجي / آفيس جو نالو</span>}
                </th>
                <th className="border border-slate-900 p-2 min-w-[240px] text-left">
                  Subject Matter / Detailed Description<br/>
                  {showSindhiSubtitles && <span className="text-[8.5px] font-normal">خط يا دستاويز جو موضوع ۽ تفصيل</span>}
                </th>
                {showCategoryColumn && (
                  <th className="border border-slate-900 p-2 w-28 text-center">
                    Category<br/>
                    {showSindhiSubtitles && <span className="text-[8.5px] font-normal">قسم</span>}
                  </th>
                )}
                <th className="border border-slate-900 p-2 min-w-[150px] text-left">
                  Remarks / Peon Signature<br/>
                  {showSindhiSubtitles && <span className="text-[8.5px] font-normal">پٽيوالو دستخط ۽ رمارڪس</span>}
                </th>
                <th className="border border-slate-900 p-2 w-14 text-center no-print">
                  Action
                </th>
              </tr>
            </thead>

            {/* TBODY: Rows formatting */}
            <tbody className="divide-y divide-slate-800 text-slate-900">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={totalColumns + 1} className="text-center py-12 text-slate-400 font-medium">
                    No outward dispatch records logged yet. Click "New Dispatch Entry" to add your first letter.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec, idx) => {
                  const isSelected = selectedRecordIds.has(rec.id);
                  return (
                    <tr 
                      key={rec.id} 
                      className={`border-b border-slate-800 transition-colors ${
                        isSelected ? 'bg-rose-50/80' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'
                      }`}
                    >
                      {/* Checkbox column */}
                      <td className="border border-slate-900 p-1.5 text-center no-print">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => handleToggleSelectRecord(rec.id, e as any)}
                          className="w-3.5 h-3.5 rounded border-slate-400 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* S# */}
                      <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-bold text-center text-slate-950`}>
                        {idx + 1}
                      </td>

                      {/* Dispatch No */}
                      <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono font-bold text-blue-900 whitespace-nowrap`}>
                        {rec.dispatchNo || rec.outwardNo || '—'}
                      </td>

                      {/* Date */}
                      <td className={`border border-slate-900 ${getRowPaddingClass()} font-mono text-center text-slate-800 whitespace-nowrap`}>
                        {rec.dispatchDate || rec.date || '—'}
                      </td>

                      {/* Recipient */}
                      <td className={`border border-slate-900 ${getRowPaddingClass()} font-bold text-slate-950 break-words`}>
                        {rec.recipient || rec.addressedTo || '—'}
                      </td>

                      {/* Subject */}
                      <td className={`border border-slate-900 ${getRowPaddingClass()} text-slate-900 font-medium break-words`}>
                        {rec.subject || '—'}
                      </td>

                      {/* Category */}
                      {showCategoryColumn && (
                        <td className={`border border-slate-900 ${getRowPaddingClass()} text-center`}>
                          <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[10px] border border-slate-300">
                            {rec.category || 'Official Letter'}
                          </span>
                        </td>
                      )}

                      {/* Remarks / Peon Signature */}
                      <td className={`border border-slate-900 ${getRowPaddingClass()} text-slate-800 text-[11px]`}>
                        {rec.remarks ? (
                          <span>{rec.remarks}</span>
                        ) : showPeonSignBox ? (
                          <div className="h-6 border-b border-dotted border-slate-400"></div>
                        ) : (
                          '—'
                        )}
                      </td>

                      {/* Action */}
                      <td className="border border-slate-900 p-1 text-center no-print">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setEditingRecord(rec)}
                            className="p-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 transition-colors cursor-pointer"
                            title="Edit Outward Record, Subject, Teacher Report & Copy Forwarded"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            onClick={() => handleDeleteOutward(rec.id)}
                            className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors cursor-pointer"
                            title="Delete Record"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Outward Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 shadow-2xl space-y-4 text-xs text-slate-900">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Send size={16} className="text-blue-600" />
                Log New Outward Dak Entry (جاور اندراج)
              </h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateRecord} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Dispatch / Outward No *</label>
                  <input
                    type="text"
                    required
                    value={formData.dispatchNo}
                    onChange={(e) => setFormData({ ...formData, dispatchNo: e.target.value })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-blue-600 font-mono font-bold rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Dispatch Date</label>
                  <input
                    type="date"
                    value={formData.dispatchDate}
                    onChange={(e) => handleDateChangeInForm(e.target.value)}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 font-mono rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Addressed To (Recipient Authority / Office) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Taluka Education Officer (TEO Primary), Dahli"
                  value={formData.recipient}
                  onChange={(e) => setFormData({ ...formData, recipient: e.target.value })}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 font-semibold rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Subject Matter / Description *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g. Submission of Monthly Pupil Attendance Report & BISP Verification for May 2026"
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Dak Category *</label>
                  <select
                    value={formData.category}
                    onChange={(e) => handleCategoryChangeInForm(e.target.value)}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 font-medium"
                  >
                    <option value="Official Letter">Official Letter (GBELS/OUT/LTR/...)</option>
                    <option value="Certificate Issuance">Certificate / SLC (GBELS/CERT/...)</option>
                    <option value="Teacher Report">Teacher Report (GBELS/OUT/TCH/...)</option>
                    <option value="Leave Application">Leave Application (GBELS/OUT/LEAVE/...)</option>
                    <option value="Result Gazette">Result Gazette (GBELS/OUT/RESULT/...)</option>
                    <option value="Budget / Financial">Budget / Financial (GBELS/OUT/FIN/...)</option>
                    <option value="BISP Verification">BISP Verification (GBELS/OUT/BISP/...)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Delivery / Remarks</label>
                  <input
                    type="text"
                    placeholder="Hand delivered / signed on Peon Book"
                    value={formData.remarks}
                    onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                    className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  Save Dispatch Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Outward Dak Record Modal */}
      {editingRecord && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 shadow-2xl space-y-4 text-xs text-slate-900">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Edit2 size={16} className="text-blue-600" />
                Edit Outward Dak Record (جاور تبديل ڪريو)
              </h3>
              <button onClick={() => setEditingRecord(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEditedRecord} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Dispatch / Outward No *</label>
                  <input
                    type="text"
                    required
                    value={editingRecord.dispatchNo || editingRecord.outwardNo || ''}
                    onChange={(e) => setEditingRecord({
                      ...editingRecord,
                      dispatchNo: e.target.value,
                      outwardNo: e.target.value
                    })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-200 text-blue-600 font-mono font-bold rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Dispatch Date</label>
                  <input
                    type="date"
                    value={editingRecord.dispatchDate || editingRecord.date || ''}
                    onChange={(e) => setEditingRecord({
                      ...editingRecord,
                      dispatchDate: e.target.value,
                      date: e.target.value
                    })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-mono rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Addressed To (Recipient Authority / Office) *</label>
                <input
                  type="text"
                  required
                  value={editingRecord.recipient || editingRecord.addressedTo || ''}
                  onChange={(e) => setEditingRecord({
                    ...editingRecord,
                    recipient: e.target.value,
                    addressedTo: e.target.value
                  })}
                  className="w-full bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-semibold rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Subject Matter / Description *</label>
                <textarea
                  rows={2}
                  required
                  value={editingRecord.subject || ''}
                  onChange={(e) => setEditingRecord({ ...editingRecord, subject: e.target.value })}
                  className="w-full bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Teacher Report Details (استاد رپورٽ تفصيل)</label>
                <textarea
                  rows={2}
                  value={editingRecord.teacherReportDetails || ''}
                  onChange={(e) => setEditingRecord({ ...editingRecord, teacherReportDetails: e.target.value })}
                  placeholder="Type teacher report summary, joining/relieving or performance details..."
                  className="w-full bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Dak Category *</label>
                  <select
                    value={editingRecord.category || 'Official Letter'}
                    onChange={(e) => setEditingRecord({ ...editingRecord, category: e.target.value as any })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 font-medium"
                  >
                    <option value="Official Letter">Official Letter (GBELS/OUT/LTR/...)</option>
                    <option value="Certificate Issuance">Certificate / SLC (GBELS/CERT/...)</option>
                    <option value="Teacher Report">Teacher Report (GBELS/OUT/TCH/...)</option>
                    <option value="Leave Application">Leave Application (GBELS/OUT/LEAVE/...)</option>
                    <option value="Result Gazette">Result Gazette (GBELS/OUT/RESULT/...)</option>
                    <option value="Budget / Financial">Budget / Financial (GBELS/OUT/FIN/...)</option>
                    <option value="BISP Verification">BISP Verification (GBELS/OUT/BISP/...)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Delivery / Remarks</label>
                  <input
                    type="text"
                    value={editingRecord.remarks || ''}
                    onChange={(e) => setEditingRecord({ ...editingRecord, remarks: e.target.value })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Dynamic Copy Forwarded (C.C.) List */}
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-slate-800 font-bold text-xs">
                    Copy Forwarded To (C.C. List - ڪاپي ٻين ڏانهن اماڻجي):
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const currentCc = editingRecord.copyForwarded && editingRecord.copyForwarded.length > 0
                        ? editingRecord.copyForwarded
                        : ['Taluka Education Officer (TEO Primary), Dahli', 'Office Master File'];
                      setEditingRecord({
                        ...editingRecord,
                        copyForwarded: [...currentCc, 'New copy recipient authority / official.']
                      });
                    }}
                    className="px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    + Add Copy Recipient
                  </button>
                </div>

                <div className="space-y-1.5 max-h-36 overflow-y-auto p-1">
                  {(editingRecord.copyForwarded && editingRecord.copyForwarded.length > 0
                    ? editingRecord.copyForwarded
                    : ['Taluka Education Officer (TEO Primary), Dahli.', 'District Education Officer (Elementary), Tharparkar at Mithi.', 'Office Master Copy.']
                  ).map((ccItem, cIdx) => (
                    <div key={cIdx} className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-bold text-slate-500 w-5">{cIdx + 1}.</span>
                      <input
                        type="text"
                        value={ccItem}
                        onChange={(e) => {
                          const currentCc = [...(editingRecord.copyForwarded && editingRecord.copyForwarded.length > 0
                            ? editingRecord.copyForwarded
                            : ['Taluka Education Officer (TEO Primary), Dahli.', 'District Education Officer (Elementary), Tharparkar at Mithi.', 'Office Master Copy.'])];
                          currentCc[cIdx] = e.target.value;
                          setEditingRecord({ ...editingRecord, copyForwarded: currentCc });
                        }}
                        className="flex-1 bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-xs text-slate-900 focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const currentCc = [...(editingRecord.copyForwarded || [])];
                          currentCc.splice(cIdx, 1);
                          setEditingRecord({ ...editingRecord, copyForwarded: currentCc });
                        }}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                        title="Remove Copy Recipient"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  Save & Update Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
