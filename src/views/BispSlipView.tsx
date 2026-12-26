import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Student, InstitutionalSettings, Teacher, DigitalArchiveEntry } from '../types';
import { Printer, Plus, Trash2, Stamp, Archive, CheckCircle2 } from 'lucide-react';
import { DraggableSignatureStampOverlay } from '../components/DraggableSignatureStampOverlay';
import { triggerPrint } from '../lib/utils';
import { createArchiveEntry } from '../lib/archiveService';
import bispLogoAsset from '../assets/images/bisp_logo_1787475688134.jpg';

interface BispSlipViewProps {
  students: Student[];
  teachers: Teacher[];
  settings: InstitutionalSettings;
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entries: DigitalArchiveEntry | DigitalArchiveEntry[]) => void;
}

// BISP Logo Component using the official BISP emblem with Benazir Bhutto picture
const BispLogo: React.FC = () => {
  const [imgIndex, setImgIndex] = useState(0);
  const imageSources = [
    bispLogoAsset,
    '/bisp_logo.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Benazir_Bhutto.jpg/220px-Benazir_Bhutto.jpg'
  ];

  return (
    <div className="w-[50px] h-[50px] sm:w-[54px] sm:h-[54px] print:w-[46px] print:h-[46px] rounded-full border-2 border-[#1B5E20] overflow-hidden bg-white flex items-center justify-center shrink-0 relative shadow-sm">
      {imgIndex < imageSources.length ? (
        <img 
          src={imageSources[imgIndex]} 
          alt="BISP Official Logo" 
          className="w-full h-full object-cover" 
          referrerPolicy="no-referrer"
          onError={() => setImgIndex(prev => prev + 1)}
        />
      ) : (
        <div className="w-full h-full bg-[#1B5E20] text-white flex flex-col items-center justify-center text-[8px] font-bold leading-none p-0.5">
          <span>BISP</span>
        </div>
      )}
    </div>
  );
};

// Helper components for the exact PDF style
const Checkbox = ({ label, checked, num }: { label: React.ReactNode, checked: boolean, num?: string }) => (
  <span className="inline-flex items-center mx-1 gap-0.5 shrink-0">
    {num && <span className="font-semibold text-[9.5px] sm:text-[10px] print:text-[9px]">{num}.</span>}
    <span className="text-[9.5px] sm:text-[10px] print:text-[9px]">{label}</span>
    <span className="w-3 h-3 sm:w-3.5 sm:h-3.5 border border-black inline-flex items-center justify-center font-bold text-[8.5px] sm:text-[9px] leading-none shrink-0 bg-white relative top-[0.5px]">
      {checked ? '✓' : ''}
    </span>
  </span>
);

const FieldLine = ({ label, value, width = "auto", className = "" }: { label: React.ReactNode, value: React.ReactNode, width?: string, className?: string }) => (
  <span className={`inline-flex items-end ${className}`} style={{ width: width !== 'auto' ? width : undefined, flex: width === 'auto' ? 1 : undefined }}>
    <span className="shrink-0 leading-none pb-0.5 font-semibold text-[9.5px] sm:text-[10px] print:text-[9px] text-black">{label}</span>
    <span className="flex-1 border-b border-black border-dotted leading-none pb-0.5 ml-1 px-1 text-center font-bold font-serif relative top-[1px] min-w-[15px] text-[10px] sm:text-[10.5px] print:text-[9.5px] text-black truncate">
      {value || '\u00A0'}
    </span>
  </span>
);

export const BispSlipView: React.FC<BispSlipViewProps> = ({
  students,
  teachers,
  settings,
  archive = [],
  onSaveArchive,
  onAutoArchive
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [archiveToast, setArchiveToast] = useState<string | null>(null);
  
  // Custom manual settings
  const [schoolNameOverride, setSchoolNameOverride] = useState('GBELS ABDUL GHAFOOR SAMEJO PARO MEHLANI');
  const [defaultMotherName, setDefaultMotherName] = useState("");
  const [defaultTeacher, setDefaultTeacher] = useState('Iqbal Ahmed');
  const [defaultContact, setDefaultContact] = useState('03491434794');
  const [tehsil, setTehsil] = useState(settings.taluka || 'Dahli');
  const [district, setDistrict] = useState(settings.district || 'Tharparkar');
  const [addressOverride, setAddressOverride] = useState(settings.schoolAddress || 'Village Mehlani Union Council Gul Muhammad Rahimoon');

  // Slips to print
  const [slips, setSlips] = useState<any[]>([]);

  // Searchable Dropdown State
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const lowerQuery = searchQuery.toLowerCase();
    return students.filter(s => 
      s.name.toLowerCase().includes(lowerQuery) ||
      s.fatherName.toLowerCase().includes(lowerQuery) ||
      String(s.grNo).toLowerCase().includes(lowerQuery)
    );
  }, [students, searchQuery]);

  const handleAddSlip = (student?: Student) => {
    if (student) {
      setSlips(prev => [...prev, {
        id: `slip-${Date.now()}-${Math.random()}`,
        studentName: student.name,
        fatherName: student.fatherName,
        motherName: student.motherName || defaultMotherName,
        schoolName: schoolNameOverride || settings.schoolName || 'GBELS ABDUL GHAFOOR SAMEJO PARO MEHLANI',
        emisCode: settings.semisCode,
        address: addressOverride,
        tehsil: tehsil,
        district: district,
        class: student.currentClass,
        section: student.section,
        group: '',
        grNo: student.grNo,
        gerNo: student.grNo, // GER/Admission usually same
        teacherName: defaultTeacher,
        teacherContact: defaultContact
      }]);
    } else {
      // Manual empty slip
      setSlips(prev => [...prev, {
        id: `slip-${Date.now()}-${Math.random()}`,
        studentName: '',
        fatherName: '',
        motherName: defaultMotherName,
        schoolName: schoolNameOverride || settings.schoolName || 'GBELS ABDUL GHAFOOR SAMEJO PARO MEHLANI',
        emisCode: settings.semisCode,
        address: addressOverride,
        tehsil: tehsil,
        district: district,
        class: '',
        section: '',
        group: '',
        grNo: '',
        gerNo: '',
        teacherName: defaultTeacher,
        teacherContact: defaultContact
      }]);
    }
  };

  const removeSlip = (id: string) => {
    setSlips(prev => prev.filter(s => s.id !== id));
  };

  const updateSlip = (id: string, field: string, value: string) => {
    setSlips(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const handleArchiveSlips = (showToast = false) => {
    try {
      const el = document.getElementById('bisp-slips-print-container');
      const html = el ? el.outerHTML : '';
      const entry = createArchiveEntry({
        title: `BISP Verification Slips (${slips.length} Slips) - ${new Date().toLocaleDateString()}`,
        category: 'Official Document',
        fileName: `BISP_Slips_${Date.now()}.html`,
        htmlContent: html,
        metadata: {
          slipCount: slips.length,
          school: schoolNameOverride || settings.schoolName,
          date: new Date().toISOString().split('T')[0]
        }
      });

      if (onAutoArchive) {
        onAutoArchive(entry);
      } else if (onSaveArchive) {
        onSaveArchive([entry, ...(archive || [])]);
      }

      if (showToast) {
        setArchiveToast(`✓ Saved ${slips.length} BISP Slip(s) to Digital Archive Vault!`);
        setTimeout(() => setArchiveToast(null), 4000);
      }
    } catch (e) {
      console.warn('Auto archiving failed', e);
    }
  };

  const handlePrint = () => {
    handleArchiveSlips(false);
    triggerPrint();
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Header controls bar */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 print:hidden">
        <div>
          <h1 className="text-xl font-bold text-slate-900">BISP Verification Slips</h1>
          <p className="text-sm text-slate-500 mt-1">Generate horizontal verification slips (4 slips per A4 page).</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleAddSlip()}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus size={16} /> Add Blank Slip
          </button>
          <button
            onClick={() => handleArchiveSlips(true)}
            disabled={slips.length === 0}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-semibold flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            title="Save to Digital Archive Vault"
          >
            <Archive size={16} /> Archive ({slips.length})
          </button>
          <button
            onClick={handlePrint}
            disabled={slips.length === 0}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Printer size={16} /> Print Slips ({slips.length})
          </button>
        </div>
      </div>

      {/* Archive Toast */}
      {archiveToast && (
        <div className="m-4 mb-0 p-3 bg-emerald-100 border border-emerald-400 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2 animate-fadeIn print:hidden">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{archiveToast}</span>
        </div>
      )}

      <div className="flex-1 overflow-hidden flex flex-col lg:flex-row print:block print:overflow-visible">
        {/* Settings / Controls Sidebar */}
        <div className="w-full lg:w-80 border-r border-slate-200 bg-white overflow-y-auto p-4 shrink-0 print:hidden custom-scrollbar">
          <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Slip Controls</h2>
          
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Auto-fill from Student Data</label>
              <div className="flex gap-2 relative" ref={dropdownRef}>
                <div className="flex-1 relative">
                  <input
                    type="text"
                    placeholder="Search Name, Father or GR No..."
                    value={searchQuery}
                    onFocus={() => setIsDropdownOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setIsDropdownOpen(true);
                      setSelectedStudentId('');
                    }}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                  {isDropdownOpen && (
                    <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto custom-scrollbar">
                      {filteredStudents.length > 0 ? (
                        filteredStudents.map(s => (
                          <div 
                            key={s.id} 
                            onClick={() => {
                              setSelectedStudentId(s.id);
                              setSearchQuery(`${s.name} (GR-${s.grNo})`);
                              setIsDropdownOpen(false);
                            }}
                            className={`px-3 py-2 text-sm cursor-pointer hover:bg-blue-50 border-b border-slate-100 last:border-0 ${selectedStudentId === s.id ? 'bg-blue-50 text-blue-900' : 'text-slate-700'}`}
                          >
                            <div className="font-semibold">{s.name}</div>
                            <div className="text-xs text-slate-500 truncate">S/o {s.fatherName} • GR-{s.grNo}</div>
                          </div>
                        ))
                      ) : (
                        <div className="px-3 py-4 text-sm text-slate-500 text-center">No students found</div>
                      )}
                    </div>
                  )}
                </div>
                <button 
                  onClick={() => {
                    const st = students.find(s => s.id === selectedStudentId);
                    if (st) {
                      handleAddSlip(st);
                      setSearchQuery('');
                      setSelectedStudentId('');
                    }
                  }}
                  disabled={!selectedStudentId}
                  className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-bold disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-700 border-b pb-1">Default Fallback Values</h3>
              
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Select Default Teacher</label>
                <select 
                  className="w-full border border-slate-300 rounded px-2 py-1 text-sm bg-slate-50 outline-none focus:ring-1 focus:ring-blue-500"
                  onChange={(e) => {
                    const t = teachers.find(t => t.id === e.target.value);
                    if (t) {
                      setDefaultTeacher(t.name);
                      setDefaultContact(t.contact || '');
                    }
                  }}
                >
                  <option value="">-- Choose Teacher --</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">School Name</label>
                <input type="text" value={schoolNameOverride} onChange={e => setSchoolNameOverride(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1 text-sm bg-slate-50 font-medium" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Mother Name / CNIC</label>
                <input type="text" value={defaultMotherName} onChange={e => setDefaultMotherName(e.target.value)} placeholder="Auto-fill empty mother names" className="w-full border border-slate-300 rounded px-2 py-1 text-sm bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Teacher Name</label>
                <input type="text" value={defaultTeacher} onChange={e => setDefaultTeacher(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1 text-sm bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Teacher Contact</label>
                <input type="text" value={defaultContact} onChange={e => setDefaultContact(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1 text-sm bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tehsil</label>
                <input type="text" value={tehsil} onChange={e => setTehsil(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1 text-sm bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">District</label>
                <input type="text" value={district} onChange={e => setDistrict(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1 text-sm bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Address / Village / UC</label>
                <textarea value={addressOverride} onChange={e => setAddressOverride(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1 text-sm bg-slate-50 resize-none h-16" />
              </div>
            </div>
          </div>
        </div>

        {/* Print Preview Area */}
        <div className="flex-1 overflow-y-auto bg-slate-200 p-4 sm:p-6 print:p-0 print:bg-white custom-scrollbar print:overflow-visible">
          <style dangerouslySetInnerHTML={{ __html: `
            @media print {
              @page {
                size: portrait;
                margin: 8mm 6mm;
              }
              body {
                background: white !important;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
              }
            }
          ` }} />
          {slips.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 print:hidden py-16">
              <Stamp size={48} className="mb-4 opacity-50" />
              <p className="font-medium">Add students or blank slips to preview and print.</p>
              <p className="text-xs mt-1 text-slate-400">4 horizontal slips fit on each A4 page.</p>
            </div>
          ) : (
            <div id="bisp-slips-print-container" className="w-full max-w-[210mm] mx-auto bg-white print:shadow-none shadow-xl print:m-0 print:w-[210mm] relative p-3 sm:p-4 print:p-0 print:min-h-0 min-h-[297mm]">
              
              {/* Stacked Horizontal Slips - 4 Per A4 Page */}
              <div className="flex flex-col gap-2 sm:gap-3 print:gap-[1mm]">
                {slips.map((slip, idx) => (
                  <div 
                    key={slip.id} 
                    className={`relative group printable-slip w-full ${((idx + 1) % 4 === 0 && idx < slips.length - 1) ? 'print:break-after-page mb-4 print:mb-0' : ''}`} 
                    style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                  >
                    <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity z-10 print:hidden">
                      <button onClick={() => removeSlip(slip.id)} className="bg-red-500 text-white p-1 rounded shadow-sm hover:bg-red-600">
                        <Trash2 size={13} />
                      </button>
                    </div>

                    {/* SLIP CONTAINER - Horizontal Strip (Height ~68mm to fit 4 per A4 page without cutoff) */}
                    <div className="border-[1.5px] border-dashed border-black p-2 sm:p-2.5 print:p-2 bg-white text-black font-serif text-[10px] sm:text-[10.5px] print:text-[9.5px] leading-tight relative box-border overflow-hidden min-h-[66mm] print:h-[68.5mm] w-full flex flex-col justify-between print:break-inside-avoid">
                      {/* Interactive Draggable Signature & Stamp Overlay with Real Ink Blend */}
                      <DraggableSignatureStampOverlay
                        settings={settings}
                        defaultSigPos={{ x: 74, y: 72, width: 110 }}
                        defaultStampPos={{ x: 62, y: 68, width: 75 }}
                      />

                      <div>
                        {/* Top Header */}
                        <div className="flex items-center justify-between mb-1 pb-0.5 border-b border-black/30">
                          {/* Left: Benazir Bhutto Portrait Logo */}
                          <div className="flex items-center gap-2">
                            <BispLogo />
                          </div>
                          
                          {/* Center: Title & Urdu Heading */}
                          <div className="flex-1 text-center flex flex-col items-center px-1">
                            <span className="inline-block bg-[#1B5E20] text-white px-2 py-0.5 text-[8.5px] sm:text-[9px] print:text-[8px] font-sans font-bold leading-none mb-0.5 tracking-widest border border-black">بينظير انکم سپورٹ پروگرام</span>
                            <h2 className="font-bold text-[12px] sm:text-[13px] print:text-[11px] underline tracking-tight uppercase leading-none">SCHOOL/COLLEGE VERIFICATION SLIP</h2>
                          </div>
                          
                          {/* Right: Balance spacing */}
                          <div className="w-[44px] sm:w-[48px] print:w-[42px] shrink-0"></div>
                        </div>

                        {/* Row 1: Student Details */}
                        <div className="flex items-end mb-0.5 gap-2 whitespace-nowrap">
                          <FieldLine label="Student Name:" value={<><input type="text" value={slip.studentName} onChange={e => updateSlip(slip.id, 'studentName', e.target.value)} className="w-full bg-transparent text-center outline-none print:hidden" /><span className="hidden print:inline">{slip.studentName}</span></>} className="flex-[3]" />
                          <FieldLine label="Father Name:" value={<><input type="text" value={slip.fatherName} onChange={e => updateSlip(slip.id, 'fatherName', e.target.value)} className="w-full bg-transparent text-center outline-none print:hidden" /><span className="hidden print:inline">{slip.fatherName}</span></>} className="flex-[3]" />
                          <FieldLine label="Mother Name / CNIC:" value={<><input type="text" value={slip.motherName} onChange={e => updateSlip(slip.id, 'motherName', e.target.value)} className="w-full bg-transparent text-center outline-none print:hidden" /><span className="hidden print:inline">{slip.motherName}</span></>} className="flex-[3]" />
                        </div>

                        {/* Row 2: School Name & Code */}
                        <div className="flex items-end mb-0.5 gap-2 whitespace-nowrap">
                          <FieldLine label="School Name:" value={<><input type="text" value={slip.schoolName} onChange={e => updateSlip(slip.id, 'schoolName', e.target.value)} className="w-full bg-transparent text-center outline-none print:hidden font-bold" /><span className="hidden print:inline">{slip.schoolName}</span></>} className="flex-[4]" />
                          <FieldLine label="School EMIS/College Code:" value={slip.emisCode} className="flex-[2]" />
                        </div>

                        {/* Row 3: Address & Tehsil */}
                        <div className="flex items-end mb-0.5 gap-2 whitespace-nowrap">
                          <FieldLine label="School/College Address:" value={`${slip.address} Taluka ${slip.tehsil} District ${slip.district}`} className="flex-[5]" />
                          <FieldLine label="Tehsil:" value={slip.tehsil} className="flex-[1]" />
                        </div>

                        {/* Row 4: School Type & Shift */}
                        <div className="flex items-center justify-between mb-0.5 whitespace-nowrap pt-0.5">
                          <div className="flex items-center text-[9.5px] sm:text-[10px] print:text-[9px]">
                            <span className="font-semibold mr-1">Type of School:</span>
                            <Checkbox num="1" label="Govt. School" checked={true} />
                            <Checkbox num="2" label="Private" checked={false} />
                            <Checkbox num="3" label="Semi Private" checked={false} />
                            <Checkbox num="4" label="Community School" checked={false} />
                          </div>
                          <div className="flex items-center text-[9.5px] sm:text-[10px] print:text-[9px] ml-2">
                            <Checkbox label="a. Morning Shift" checked={true} />
                            <Checkbox label="b. Evening Shift" checked={false} />
                          </div>
                        </div>

                        {/* Row 5: Class Details */}
                        <div className="flex items-end mb-0.5 gap-1.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-0.5">
                            <span className="font-semibold text-[9.5px] sm:text-[10px] print:text-[9px]">Class:</span> 
                            <span className="border border-black px-1.5 font-bold bg-white min-w-[36px] text-center leading-tight text-[10px]">{slip.class || '\u00A0'}</span>
                          </span>
                          <FieldLine label="Section:" value={slip.section} width="auto" />
                          <FieldLine label="Group:" value={slip.group} width="auto" />
                          <FieldLine label="GR / Admission #:" value={<><input type="text" value={slip.grNo} onChange={e => updateSlip(slip.id, 'grNo', e.target.value)} className="w-full bg-transparent text-center outline-none print:hidden" /><span className="hidden print:inline">{slip.grNo}</span></>} width="auto" />
                        </div>

                        {/* Row 6: Admission & Child Out of School */}
                        <div className="flex items-center justify-between mb-0.5 whitespace-nowrap pt-0.5 border-t border-black/10 text-[9px] sm:text-[9.5px] print:text-[8.5px]">
                          <div className="flex items-center">
                            <span className="font-semibold mr-1">Admission status:</span>
                            <Checkbox num="1" label="New Admission" checked={true} />
                            <Checkbox num="2" label="Old Admission" checked={false} />
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="font-semibold">Child Out of School:</span>
                            <span className="inline-flex items-center"><span className="font-bold mr-0.5">1.</span> Out of School (2 yrs delayed)</span>
                            <span className="w-3 h-3 border border-black inline-flex items-center justify-center font-bold text-[8px] shrink-0 bg-white"></span>
                            
                            <span className="inline-flex items-center ml-1"><span className="font-bold mr-0.5">2.</span> Dropped Out (1 yr gap)</span>
                            <span className="w-3 h-3 border border-black inline-flex items-center justify-center font-bold text-[8px] shrink-0 bg-white"></span>

                            <span className="inline-flex items-center ml-1"><span className="font-bold mr-0.5">3.</span> Regular</span>
                            <span className="w-3 h-3 border border-black inline-flex items-center justify-center font-bold text-[8px] shrink-0 bg-white">✓</span>
                          </div>
                        </div>
                      </div>

                      {/* Row 7: Teacher Details & Head Master Signature */}
                      <div className="flex justify-between items-end mt-1 pt-0.5 border-t border-black">
                        <div className="flex gap-4 flex-1 pr-4">
                          <FieldLine label="Teacher Name:" value={slip.teacherName} width="auto" />
                          <FieldLine label="Teacher Contact:" value={slip.teacherContact} width="auto" />
                        </div>
                        
                        {/* Stamp and Signature Area */}
                        <div className="relative w-[150px] sm:w-[170px] flex flex-col items-center shrink-0">
                           <div className="border-b border-black w-full mb-0.5"></div>
                           <h4 className="font-bold text-[9.5px] sm:text-[10px] print:text-[9px] leading-tight text-center">HEAD MASTER SIGN/STAMP</h4>
                        </div>
                      </div>

                    </div>
                  </div>
                ))}
              </div>

            </div>
          )}
        </div>
      </div>
    </div>
  );
};

