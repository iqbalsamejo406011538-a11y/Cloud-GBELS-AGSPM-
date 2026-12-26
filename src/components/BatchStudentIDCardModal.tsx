import { QRCodeSVG } from 'qrcode.react';
import Barcode from 'react-barcode';
import React, { useState } from 'react';
import {
  CreditCard,
  Printer,
  X,
  Search
} from 'lucide-react';
import { Student, InstitutionalSettings } from '../types';
import { DraggableSignatureStampOverlay } from './DraggableSignatureStampOverlay';
import { SchoolLogo } from './SchoolLogo';

interface BatchStudentIDCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  settings: InstitutionalSettings;
  initialSelectedStudentId?: string;
}

export const BatchStudentIDCardModal: React.FC<BatchStudentIDCardModalProps> = ({
  isOpen,
  onClose,
  students,
  settings,
  initialSelectedStudentId
}) => {
  if (!isOpen) return null;

  // Selection & Filtering State
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    if (initialSelectedStudentId) {
      return new Set([initialSelectedStudentId]);
    }
    return new Set(students.map(s => s.id));
  });

  // Card Design Customization Options - Default to Light Clean Themes optimal for B&W & Color printers
  const [cardTheme, setCardTheme] = useState<'govt_light_blue' | 'bw_mono_clean' | 'light_emerald' | 'light_ivory_gold'>('govt_light_blue');
  const [showQrCode, setShowQrCode] = useState<boolean>(true);
  const [showBarcode, setShowBarcode] = useState<boolean>(true);
  const [showSignature, setShowSignature] = useState<boolean>(true);
  const [showStamp, setShowStamp] = useState<boolean>(true);

  // Filter students based on selection criteria
  const filteredStudents = students.filter(s => {
    const matchesClass = selectedClass === 'all' || s.currentClass === selectedClass;
    const matchesSection = selectedSection === 'all' || s.section === selectedSection;
    const q = searchQuery.toLowerCase().trim();
    const matchesQuery = !q ||
      s.name.toLowerCase().includes(q) ||
      s.fatherName.toLowerCase().includes(q) ||
      s.grNo.toLowerCase().includes(q);

    return matchesClass && matchesSection && matchesQuery;
  });

  // Get array of actually selected students to print
  const selectedStudentsToPrint = students.filter(s => selectedIds.has(s.id));

  // Chunk selected students into pages of 10 cards per A4 page
  const chunkSize = 10;
  const cardPages: Student[][] = [];
  for (let i = 0; i < selectedStudentsToPrint.length; i += chunkSize) {
    cardPages.push(selectedStudentsToPrint.slice(i, i + chunkSize));
  }

  // Toggle selection helpers
  const handleToggleSelectAll = () => {
    if (selectedIds.size === filteredStudents.length && filteredStudents.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredStudents.map(s => s.id)));
    }
  };

  const handleToggleStudent = (id: string) => {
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
    let styleEl = document.getElementById('cnic-id-card-print-style') as HTMLStyleElement;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'cnic-id-card-print-style';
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
        #cnic-print-area, #cnic-print-area * {
          visibility: visible;
        }
        #cnic-print-area {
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
            <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/40 flex items-center justify-center text-blue-300 shadow-inner">
              <CreditCard size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm text-white tracking-tight">
                  CNIC Size Student ID Card Studio (اسٽوڊنٽ آئي ڊي ڪارڊ اسٽوڊيو)
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500 text-slate-950 uppercase">
                  10 Cards Full A4 • Zero Cut / Clipping
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Guaranteed 10 Cards Per A4 Page (5 Rows × 2 Columns) • Bottom Cards Fit 100%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              disabled={selectedStudentsToPrint.length === 0}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-extrabold text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer hover:scale-105"
            >
              <Printer size={16} />
              <span>Print {selectedStudentsToPrint.length} Selected Cards ({cardPages.length} A4 Pages)</span>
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
          
          {/* Left Panel: Filters & Student Multi-Selection */}
          <div className="lg:col-span-4 border-r border-slate-200 bg-slate-50 p-4 space-y-3 flex flex-col overflow-y-auto">
            
            {/* Design Customizations */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2.5 text-xs">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                Card Theme (Light & B&W Optimal)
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
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student name, father name, GR#..."
                  className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs font-medium focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Classes</option>
                  {Array.from(new Set(students.map(s => s.currentClass))).filter(Boolean).map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>

                <select
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Sections</option>
                  {Array.from(new Set(students.map(s => s.section))).filter(Boolean).map(sec => (
                    <option key={sec} value={sec}>Section {sec}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between text-xs px-1 text-slate-600 font-bold">
                <span>Filtered: {filteredStudents.length} students</span>
                <button
                  onClick={handleToggleSelectAll}
                  className="text-blue-600 hover:underline cursor-pointer"
                >
                  {selectedIds.size === filteredStudents.length ? 'Deselect All' : 'Select All'}
                </button>
              </div>
            </div>

            {/* Students List Checkboxes */}
            <div className="flex-1 bg-white border border-slate-200 rounded-xl overflow-y-auto p-2 space-y-1">
              {filteredStudents.map(s => {
                const isSelected = selectedIds.has(s.id);
                return (
                  <div
                    key={s.id}
                    onClick={() => handleToggleStudent(s.id)}
                    className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${
                      isSelected ? 'bg-blue-50 border border-blue-200 text-blue-950 font-bold' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 overflow-hidden">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      <div className="truncate">
                        <p className="text-xs truncate">{s.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          S/O: {s.fatherName} • GR#{s.grNo}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono shrink-0 font-bold">
                      {s.currentClass}
                    </span>
                  </div>
                );
              })}
              {filteredStudents.length === 0 && (
                <div className="text-center py-8 text-xs text-slate-400">
                  No students found matching criteria.
                </div>
              )}
            </div>

          </div>

          {/* Right Panel: Live CNIC ID Card Preview & Printable Pages */}
          <div className="lg:col-span-8 bg-slate-100 p-6 overflow-y-auto flex flex-col items-center">
            
            <div className="w-full max-w-2xl mb-4 flex items-center justify-between text-xs text-slate-600 font-bold">
              <span>Live A4 Page Preview (Fits 10 Cards Exactly)</span>
              <span className="text-blue-800 bg-blue-100 px-2.5 py-0.5 rounded-full font-bold">
                {selectedStudentsToPrint.length} Cards Selected for Printing
              </span>
            </div>

            {/* Printable Area Wrapper */}
            <div id="cnic-print-area" className="w-full flex flex-col items-center gap-8">
              {cardPages.length > 0 ? (
                cardPages.map((pageStudents, pageIdx) => (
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

                    {pageStudents.map((st) => (
                      <div
                        key={st.id}
                        className={`cnic-card-box rounded-lg border p-1.5 relative overflow-hidden flex flex-col justify-between shadow-xs transition-all ${getThemeClasses()}`}
                        style={{
                          width: '85.6mm',
                          height: '52.8mm',
                          boxSizing: 'border-box'
                        }}
                      >
                        {/* Interactive Draggable Official Signature & Stamp Overlay */}
                        <DraggableSignatureStampOverlay
                          settings={settings}
                          defaultSigPos={{ x: 65, y: 78, width: 65 }}
                          defaultStampPos={{ x: 42, y: 74, width: 50 }}
                          compactToolbar={true}
                        />

                        {/* Top School Header with Light Clean Accent */}
                        <div className={`flex items-center gap-1.5 px-1 py-0.5 rounded mb-0.5 z-10 ${getHeaderAccent()}`}>
                          <SchoolLogo
                            size={22}
                            schoolNameText={settings.schoolName}
                            semisCodeText={`SEMIS: ${settings.semisCode}`}
                            colorTheme={settings.logoColorTheme}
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
                            {st.currentClass}
                          </span>
                        </div>

                        {/* Middle Student Photo & Info + Right-Center Large QR Code */}
                        <div className="flex items-center justify-between gap-1.5 my-auto py-0.5 z-10">
                          {/* Student Photo */}
                          <div className="w-11 h-13 rounded bg-white border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
                            {st.photoUrl ? (
                              <img
                                src={st.photoUrl}
                                alt={st.name}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <span className="font-black text-xs text-slate-800">
                                {st.name.charAt(0)}
                              </span>
                            )}
                          </div>

                          {/* Student Details with Crisp Dark Text for B&W Printers */}
                          <div className="flex-1 min-w-0 text-[7.5px] space-y-0.2 leading-tight">
                            <div>
                              <span className="text-[5.5px] text-slate-600 uppercase font-black tracking-wider block">Student Name:</span>
                              <p className="font-black text-slate-950 text-[10px] leading-tight truncate">
                                {st.name}
                              </p>
                            </div>
                            <div>
                              <span className="text-[5.5px] text-slate-600 uppercase font-black tracking-wider block">Father Name:</span>
                              <p className="font-bold text-slate-900 text-[8px] leading-tight truncate">
                                S/O {st.fatherName}
                              </p>
                            </div>
                            
                            <div className="flex items-center gap-1 pt-0.5">
                              <span className="font-mono text-slate-950 font-black text-[7px] bg-slate-200 border border-slate-400 px-1 py-0.2 rounded">
                                GR#{st.grNo}
                              </span>
                              <span className="bg-slate-200 border border-slate-400 px-1 py-0.2 rounded text-[6.5px] font-black text-slate-950">
                                Sec: {st.section || 'A'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 text-[6px] text-slate-700 font-mono font-bold">
                              <span>DOB: {st.dob || '2016-01-01'}</span>
                              <span>B.G: {st.bloodGroup || 'B+'}</span>
                            </div>
                          </div>

                          {/* Right-Center Large QR Code with Crisp White Backdrop */}
                          {showQrCode && (
                            <div className="w-13 h-13 bg-white p-0.5 rounded-md border border-slate-800 shadow-xs shrink-0 flex items-center justify-center self-center">
                              <QRCodeSVG
                                value={`SINDH-EDU-STUDENT-GR${st.grNo}-${st.name}`}
                                size={44}
                                level="M"
                                className="w-full h-full"
                              />
                            </div>
                          )}
                        </div>

                        {/* Bottom Footer: Barcode in Bottom-Center */}
                        <div className="flex items-center justify-between pt-0.5 border-t border-slate-300 text-[6px] text-slate-700 min-w-0 z-10">
                          <div className="text-left font-mono font-bold text-[5.5px]">
                            <span>Session {settings.currentAcademicYear}</span>
                          </div>

                          {/* 1D Barcode Bottom-Center */}
                          {showBarcode && (
                            <div className="bg-white px-1 py-0.2 rounded border border-slate-400 shrink-0 flex items-center justify-center overflow-hidden shadow-2xs mx-auto scale-90">
                              <Barcode 
                                value={(st.grNo || '1001').replace(/[^a-zA-Z0-9]/g, '')}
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
                      </div>
                    ))}
                  </div>
                ))
              ) : (
                <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
                  <CreditCard size={36} className="mx-auto text-slate-300" />
                  <p className="text-sm font-bold text-slate-600">No students selected for ID card printing</p>
                  <p className="text-xs text-slate-400">Select students from the left sidebar checklist to preview 10-card A4 sheets.</p>
                </div>
              )}
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};
