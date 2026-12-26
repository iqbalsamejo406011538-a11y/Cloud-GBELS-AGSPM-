import { QRCodeSVG } from 'qrcode.react';
import Barcode from 'react-barcode';
import React, { useState } from 'react';
import {
  CreditCard,
  Printer,
  X,
  Search
} from 'lucide-react';
import { Teacher, InstitutionalSettings } from '../types';
import { getStaffCategory } from '../lib/utils';
import { DraggableSignatureStampOverlay } from './DraggableSignatureStampOverlay';
import { SchoolLogo } from './SchoolLogo';

interface BatchTeacherIDCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  teachers: Teacher[];
  settings: InstitutionalSettings;
  initialSelectedTeacherId?: string;
}

export const BatchTeacherIDCardModal: React.FC<BatchTeacherIDCardModalProps> = ({
  isOpen,
  onClose,
  teachers,
  settings,
  initialSelectedTeacherId
}) => {
  if (!isOpen) return null;

  // Selection & Filtering State
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'Teaching' | 'Non-Teaching'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    if (initialSelectedTeacherId) {
      return new Set([initialSelectedTeacherId]);
    }
    return new Set(teachers.map(t => t.id));
  });

  // Card Design Customization Options - Default to Light Clean Themes optimal for B&W & Color printers
  const [cardTheme, setCardTheme] = useState<'govt_light_blue' | 'bw_mono_clean' | 'light_emerald' | 'light_ivory_gold'>('govt_light_blue');
  const [showQrCode, setShowQrCode] = useState<boolean>(true);
  const [showBarcode, setShowBarcode] = useState<boolean>(true);
  const [showSignature, setShowSignature] = useState<boolean>(true);
  const [showStamp, setShowStamp] = useState<boolean>(true);

  // Filter teachers based on selection criteria
  const filteredTeachers = teachers.filter(t => {
    const cat = getStaffCategory(t);
    const matchesCategory = selectedCategory === 'all' || cat === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesQuery = !q ||
      t.name.toLowerCase().includes(q) ||
      t.fatherName.toLowerCase().includes(q) ||
      t.personalNo.toLowerCase().includes(q) ||
      t.cnic.toLowerCase().includes(q) ||
      t.designation.toLowerCase().includes(q);

    return matchesCategory && matchesQuery;
  });

  // Get array of actually selected teachers to print
  const selectedTeachersToPrint = teachers.filter(t => selectedIds.has(t.id));

  // Chunk selected teachers into pages of 10 cards per A4 page
  const chunkSize = 10;
  const cardPages: Teacher[][] = [];
  for (let i = 0; i < selectedTeachersToPrint.length; i += chunkSize) {
    cardPages.push(selectedTeachersToPrint.slice(i, i + chunkSize));
  }

  // Toggle selection helpers
  const handleToggleSelectAll = () => {
    if (selectedIds.size === filteredTeachers.length && filteredTeachers.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTeachers.map(t => t.id)));
    }
  };

  const handleToggleTeacher = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Helper to get card background theme classes (Light, high-contrast, black-and-white printer friendly)
  const getThemeClasses = () => {
    switch (cardTheme) {
      case 'bw_mono_clean':
        return 'bg-white border-2 border-slate-900 text-slate-950 shadow-sm';
      case 'light_emerald':
        return 'bg-gradient-to-b from-emerald-50/80 via-white to-teal-50/50 border-2 border-emerald-700/80 text-slate-950 shadow-sm';
      case 'light_ivory_gold':
        return 'bg-gradient-to-b from-amber-50/60 via-white to-slate-50 border-2 border-amber-800/70 text-slate-950 shadow-sm';
      default: // govt_light_blue
        return 'bg-gradient-to-b from-sky-50 via-white to-blue-50/60 border-2 border-blue-700/80 text-slate-950 shadow-sm';
    }
  };

  // Header background accent based on theme
  const getHeaderAccent = () => {
    switch (cardTheme) {
      case 'bw_mono_clean':
        return 'bg-slate-100 border-b border-slate-900 text-slate-950';
      case 'light_emerald':
        return 'bg-emerald-100/70 border-b border-emerald-700 text-emerald-950';
      case 'light_ivory_gold':
        return 'bg-amber-100/60 border-b border-amber-800 text-amber-950';
      default:
        return 'bg-blue-100/70 border-b border-blue-700 text-blue-950';
    }
  };

  // Print function with zero-clipping exact A4 height layout (10 cards fully guaranteed)
  const handlePrint = () => {
    let styleEl = document.getElementById('cnic-teacher-id-card-print-style') as HTMLStyleElement;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'cnic-teacher-id-card-print-style';
      document.head.appendChild(styleEl);
    }
    
    styleEl.textContent = `
      @media print {
        @page {
          size: A4 portrait;
          margin: 4mm 5mm;
        }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          width: 100% !important;
          background: #ffffff !important;
        }
        body * {
          visibility: hidden;
        }
        #cnic-teacher-print-area, #cnic-teacher-print-area * {
          visibility: visible;
        }
        #cnic-teacher-print-area {
          position: absolute;
          left: 0;
          top: 0;
          width: 100%;
          margin: 0 !important;
          padding: 0 !important;
        }
        .cnic-page-grid {
          display: grid !important;
          grid-template-columns: repeat(2, 85.6mm) !important;
          grid-template-rows: repeat(5, 52.8mm) !important;
          gap: 2mm 5mm !important;
          height: 278mm !important;
          max-height: 282mm !important;
          width: 180mm !important;
          margin: 0 auto 0 auto !important;
          padding: 1mm 0 !important;
          page-break-after: always !important;
          break-after: page !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          align-content: center !important;
          justify-content: center !important;
          box-sizing: border-box !important;
          overflow: hidden !important;
        }
        .cnic-card-box {
          width: 85.6mm !important;
          height: 52.8mm !important;
          max-height: 52.8mm !important;
          box-sizing: border-box !important;
          overflow: hidden !important;
          border-radius: 2.5mm !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          padding: 1.5mm 2.2mm !important;
        }
        .no-print {
          display: none !important;
        }
      }
    `;

    setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-3 z-50 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-6xl shadow-2xl text-slate-900 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95">
        
        {/* Header Modal Bar */}
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600/30 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shadow-inner">
              <CreditCard size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm text-white tracking-tight">
                  Staff & Teacher Official CNIC Size ID Card Studio (اسٽاف آئي ڊي ڪارڊ اسٽوڊيو)
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500 text-slate-950 uppercase">
                  10 Cards Full A4 • Zero Cut / Clipping
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Attendance QR & Barcode Ready • 10 Cards Per A4 Page (5 Rows × 2 Columns)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              disabled={selectedTeachersToPrint.length === 0}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer hover:scale-105"
            >
              <Printer size={16} />
              <span>Print {selectedTeachersToPrint.length} Staff Cards ({cardPages.length} A4 Pages)</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Modal Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden">
          
          {/* Left Panel: Filters & Staff Multi-Selection */}
          <div className="lg:col-span-4 border-r border-slate-200 bg-slate-50 p-4 space-y-3 flex flex-col overflow-y-auto">
            
            {/* Design Customizations */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2.5 text-xs">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                Staff Card Theme (Light & B&W Optimal)
              </span>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Color Theme</label>
                  <select
                    value={cardTheme}
                    onChange={(e) => setCardTheme(e.target.value as any)}
                    className="w-full bg-slate-100 border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-900"
                  >
                    <option value="govt_light_blue">Light Govt. Blue (لائيٽ سرڪاري)</option>
                    <option value="bw_mono_clean">Pure B&W Laser (بلئڪ اينڊ وائيٽ)</option>
                    <option value="light_emerald">Light Emerald (لائيٽ ايمرلڊ)</option>
                    <option value="light_ivory_gold">Light Ivory (لائيٽ آئيوري)</option>
                  </select>
                </div>

                <div className="space-y-1 pt-3">
                  <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showQrCode}
                      onChange={(e) => setShowQrCode(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>Show Large QR Code</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showBarcode}
                      onChange={(e) => setShowBarcode(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>Show Barcode</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showSignature}
                    onChange={(e) => setShowSignature(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>Principal Signature</span>
                </label>
                <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showStamp}
                    onChange={(e) => setShowStamp(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>Official Round Stamp</span>
                </label>
              </div>
            </div>

            {/* Filters */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search staff name, PNO, CNIC..."
                    className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs font-medium focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as any)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Categories</option>
                  <option value="Teaching">Teaching</option>
                  <option value="Non-Teaching">Non-Teaching</option>
                </select>
              </div>

              <div className="flex items-center justify-between text-xs px-1 text-slate-600 font-bold">
                <span>Filtered: {filteredTeachers.length} staff</span>
                <button
                  onClick={handleToggleSelectAll}
                  className="text-blue-600 hover:underline cursor-pointer"
                >
                  {selectedIds.size === filteredTeachers.length ? 'Deselect All' : 'Select All'}
                </button>
              </div>
            </div>

            {/* Staff List Checkboxes */}
            <div className="flex-1 bg-white border border-slate-200 rounded-xl overflow-y-auto p-2 space-y-1">
              {filteredTeachers.map(t => {
                const isSelected = selectedIds.has(t.id);
                return (
                  <div
                    key={t.id}
                    onClick={() => handleToggleTeacher(t.id)}
                    className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${
                      isSelected ? 'bg-emerald-50 border border-emerald-200 text-emerald-950 font-bold' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 overflow-hidden">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <div className="truncate">
                        <p className="text-xs truncate">{t.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {t.designation} (PNO: #{t.personalNo})
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono shrink-0 font-bold">
                      BPS-{t.bpsGrade}
                    </span>
                  </div>
                );
              })}
              {filteredTeachers.length === 0 && (
                <div className="text-center py-8 text-xs text-slate-400">
                  No staff members found matching criteria.
                </div>
              )}
            </div>

          </div>

          {/* Right Panel: Live CNIC ID Card Preview & Printable Pages */}
          <div className="lg:col-span-8 bg-slate-100 p-6 overflow-y-auto flex flex-col items-center">
            
            <div className="w-full max-w-2xl mb-4 flex items-center justify-between text-xs text-slate-600 font-bold">
              <span>Live A4 Page Preview (Fits 10 Staff Cards Exactly)</span>
              <span className="text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full font-bold">
                {selectedTeachersToPrint.length} Staff Cards Selected
              </span>
            </div>

            {/* Printable Area Wrapper */}
            <div id="cnic-teacher-print-area" className="w-full flex flex-col items-center gap-8">
              {cardPages.map((pageTeachers, pageIdx) => (
                <div
                  key={pageIdx}
                  className="cnic-page-grid bg-white p-4 shadow-2xl rounded-2xl border border-slate-300 relative w-full max-w-[210mm] flex flex-col justify-start"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 85.6mm)',
                    gridTemplateRows: 'repeat(5, 52.8mm)',
                    gap: '2mm 5mm',
                    justifyContent: 'center',
                    alignContent: 'center'
                  }}
                >
                  {/* Watermark Page Header for Screen View */}
                  <div className="no-print absolute -top-5 left-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    A4 Sheet #{pageIdx + 1} (Contains 10 Cards • Zero Cut / Clipping)
                  </div>

                  {pageTeachers.map((t) => {
                    const qrDataPayload = `SELD-TEACHER-ID|ID:${t.id}|PNO:${t.personalNo}|NAME:${t.name}|CNIC:${t.cnic}`;
                    const barcodeValue = (t.personalNo || t.id).replace(/[^a-zA-Z0-9]/g, '');

                    return (
                      <div
                        key={t.id}
                        className={`cnic-card-box relative overflow-hidden flex flex-col justify-between p-1.5 rounded-lg border ${getThemeClasses()}`}
                        style={{ width: '85.6mm', height: '52.8mm', boxSizing: 'border-box' }}
                      >
                        {/* Top Institution Header with Light Clean Accent */}
                        <div className={`flex items-center gap-1.5 px-1 py-0.5 rounded mb-0.5 z-10 ${getHeaderAccent()}`}>
                          <SchoolLogo
                            size={22}
                            schoolNameText={settings.schoolName}
                            semisCodeText={`SEMIS: ${settings.semisCode}`}
                            className="shrink-0"
                          />
                          <div className="flex-1 text-center pr-1 min-w-0">
                            <p className="text-[5.5px] font-black uppercase tracking-wider text-slate-700 leading-none">
                              Govt. of Sindh • School Education Dept.
                            </p>
                            <h4 className="text-[8px] font-black text-slate-950 leading-tight font-serif truncate mt-0.5">
                              {settings.schoolName || 'Government School Sindh'}
                            </h4>
                            <p className="text-[5.5px] text-slate-700 font-mono font-bold leading-none">
                              SEMIS: {settings.semisCode}
                            </p>
                          </div>
                          <span className="px-1.5 py-0.2 bg-slate-900 text-white rounded text-[6.5px] font-black uppercase tracking-wider shrink-0 shadow-xs">
                            BPS-{t.bpsGrade}
                          </span>
                        </div>

                        {/* Middle Body: Photo & Teacher Particulars with Crisp Dark Text for B&W Printers */}
                        <div className="flex items-center justify-between gap-1.5 my-auto py-0.5 z-10">
                          {/* Staff Photo */}
                          <div className="w-11 h-13 rounded bg-white border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
                            {t.photoUrl ? (
                              <img src={t.photoUrl} alt={t.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            ) : (
                              <div className="w-full h-full bg-slate-100 flex items-center justify-center text-slate-800 font-black text-xs">
                                {t.name.charAt(0)}
                              </div>
                            )}
                          </div>

                          {/* Staff Details with Bold, High-Contrast Text */}
                          <div className="flex-1 min-w-0 space-y-0.2 text-[7.5px] leading-tight">
                            <div>
                              <span className="text-[5.5px] text-slate-600 uppercase font-black tracking-wider block">Staff Name:</span>
                              <p className="font-black text-slate-950 text-[10px] leading-tight truncate">{t.name}</p>
                            </div>
                            <div>
                              <span className="text-[5.5px] text-slate-600 uppercase font-black tracking-wider block">Father Name:</span>
                              <p className="font-bold text-slate-900 text-[8px] leading-tight truncate">{t.fatherName || 'N/A'}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-1 pt-0.5">
                              <div>
                                <span className="text-[5.5px] text-slate-600 uppercase font-black">Designation:</span>
                                <p className="font-black text-slate-950 text-[7.5px] truncate">{t.designation}</p>
                              </div>
                              <div>
                                <span className="text-[5.5px] text-slate-600 uppercase font-black">Personal No:</span>
                                <p className="font-mono font-black text-slate-950 text-[7.5px] truncate">#{t.personalNo}</p>
                              </div>
                            </div>
                          </div>

                          {/* Right-Center Large QR Code with Crisp White Backdrop */}
                          {showQrCode && (
                            <div className="w-13 h-13 bg-white p-0.5 rounded-md border border-slate-800 shadow-xs shrink-0 flex items-center justify-center self-center">
                              <QRCodeSVG
                                value={qrDataPayload}
                                size={44}
                                level="M"
                                className="w-full h-full"
                              />
                            </div>
                          )}
                        </div>

                        {/* Bottom Footer: Barcode in Bottom-Center */}
                        <div className="pt-0.5 border-t border-slate-300 flex items-center justify-between text-[6px] text-slate-700 min-w-0 z-10">
                          <div className="text-left font-mono font-bold text-[5.5px]">
                            <span>CNIC: {t.cnic}</span>
                          </div>

                          {/* 1D Barcode Bottom-Center */}
                          {showBarcode && (
                            <div className="bg-white px-1 py-0.2 rounded border border-slate-400 shrink-0 flex items-center justify-center overflow-hidden shadow-2xs mx-auto scale-90">
                              <Barcode
                                value={barcodeValue}
                                width={1.05}
                                height={13}
                                fontSize={6}
                                margin={0}
                                displayValue={true}
                                background="#ffffff"
                              />
                            </div>
                          )}

                          <div className="text-right font-black text-slate-950 text-[5.5px]">
                            <span>Principal Signature</span>
                          </div>
                        </div>

                        {/* Optional Draggable / Static Signature & Stamp Overlay */}
                        {(showSignature || showStamp) && (
                          <div className="absolute right-1 bottom-1 z-20 pointer-events-none opacity-95 scale-75">
                            <DraggableSignatureStampOverlay
                              showSignature={showSignature}
                              showStamp={showStamp}
                              settings={settings}
                              signaturePos={{ x: 0, y: 0 }}
                              stampPos={{ x: 0, y: 0 }}
                              onUpdateSignaturePos={() => {}}
                              onUpdateStampPos={() => {}}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

          </div>

        </div>

      </div>
    </div>
  );
};
