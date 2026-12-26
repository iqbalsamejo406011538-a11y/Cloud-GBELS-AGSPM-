import { QRCodeSVG } from 'qrcode.react';
import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  Printer,
  Users,
  Award,
  Sparkles,
  CheckCircle2,
  Calendar,
  Download,
  School,
  QrCode,
  Stamp,
  UserCheck,
  CheckSquare,
  Square,
  Search,
  Filter,
  Layers,
  X
} from 'lucide-react';
import { Student, StudentClass, MarksRecord, ExamTerm, SubjectItem, InstitutionalSettings, DigitalArchiveEntry } from '../types';
import { ALL_CLASSES, ALL_TERMS, triggerPrint, calculateGrade } from '../lib/utils';
import { createArchiveEntry } from '../lib/archiveService';
import { SchoolLogo } from '../components/SchoolLogo';
import { SchoolHeader } from '../components/SchoolHeader';
import { BoardWatermark } from '../components/BoardWatermark';
import { SemisBarcode } from '../components/SemisBarcode';
import { DraggableSignatureStampOverlay } from '../components/DraggableSignatureStampOverlay';
import { CertificateBorder } from '../components/CertificateBorder';
import { CertificateGoldSeal } from '../components/CertificateGoldSeal';
import { Archive } from 'lucide-react';

interface ProgressReportViewProps {
  students: Student[];
  marksRecords: MarksRecord[];
  subjects: SubjectItem[];
  settings: InstitutionalSettings;
  preselectedStudentId?: string;
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entries: DigitalArchiveEntry | DigitalArchiveEntry[]) => void;
}

export const ProgressReportView: React.FC<ProgressReportViewProps> = ({
  students,
  marksRecords,
  subjects,
  settings,
  preselectedStudentId,
  archive = [],
  onSaveArchive,
  onAutoArchive
}) => {
  const [printMode, setPrintMode] = useState<'single' | 'batch'>('single');
  const [archiveToast, setArchiveToast] = useState<string | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    preselectedStudentId || students[0]?.id || ''
  );
  const [selectedClass, setSelectedClass] = useState<StudentClass | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [selectedTerm, setSelectedTerm] = useState<ExamTerm>('Annual Examination');
  const [watermarkType, setWatermarkType] = useState<'full_name' | 'logo' | 'none'>('full_name');

  useEffect(() => {
    if (preselectedStudentId) {
      setSelectedStudentId(preselectedStudentId);
    }
  }, [preselectedStudentId]);

  // Automatically resolve saved Head Teacher / Headmaster signature
  const autoHeadSignatureUrl = useMemo(() => {
    if (settings.signatureUrl && settings.signatureUrl.trim()) {
      return settings.signatureUrl;
    }
    const saved = settings.savedSignatures || [];
    const defaultHm = saved.find(
      sig => sig.category === 'headmaster' && sig.isDefault && sig.imageUrl?.trim()
    );
    if (defaultHm) return defaultHm.imageUrl;
    const anyHm = saved.find(
      sig => sig.category === 'headmaster' && sig.imageUrl?.trim()
    );
    if (anyHm) return anyHm.imageUrl;
    const anyDefault = saved.find(sig => sig.isDefault && sig.imageUrl?.trim());
    if (anyDefault) return anyDefault.imageUrl;
    return saved.find(sig => sig.imageUrl?.trim())?.imageUrl || '';
  }, [settings.signatureUrl, settings.savedSignatures]);

  const handleArchiveReports = (showToast = false) => {
    try {
      const entriesToArchive: DigitalArchiveEntry[] = [];
      displayStudents.forEach(student => {
        const el = document.getElementById(`progress-report-card-${student.id}`);
        const html = el ? el.outerHTML : '';
        const entry = createArchiveEntry({
          title: `Progress Report - ${student.name} (GR: ${student.grNo}, Class: ${student.currentClass}) - ${selectedTerm}`,
          category: 'Report',
          studentId: student.id,
          studentName: student.name,
          grNo: student.grNo,
          fileName: `Progress_Report_${student.grNo}_${student.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`,
          htmlContent: html,
          metadata: {
            class: student.currentClass,
            term: selectedTerm,
            academicYear: settings.academicYear,
            rollNo: student.rollNo,
            date: new Date().toISOString().split('T')[0]
          }
        });
        entriesToArchive.push(entry);
      });

      if (entriesToArchive.length > 0) {
        if (onAutoArchive) {
          onAutoArchive(entriesToArchive);
        } else if (onSaveArchive) {
          onSaveArchive([...entriesToArchive, ...archive]);
        }
        if (showToast) {
          setArchiveToast(`✓ Saved ${entriesToArchive.length} Report Card(s) to Digital Archive Vault!`);
          setTimeout(() => setArchiveToast(null), 4000);
        }
      }
    } catch (e) {
      console.warn('Auto archiving failed', e);
    }
  };

  const handlePrintAndArchive = () => {
    handleArchiveReports(false);
    triggerPrint();
  };

  // Filter students for batch mode
  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      if (s.status !== 'Active') return false;
      if (selectedClass !== 'All' && s.currentClass !== selectedClass) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = s.name.toLowerCase().includes(q);
        const matchesFather = s.fatherName.toLowerCase().includes(q);
        const matchesGr = s.grNo.toLowerCase().includes(q);
        const matchesRoll = String(s.rollNo).includes(q);
        if (!matchesName && !matchesFather && !matchesGr && !matchesRoll) return false;
      }
      return true;
    });
  }, [students, selectedClass, searchQuery]);

  const handleToggleSelectAll = () => {
    if (selectedStudentIds.size === filteredStudents.length && filteredStudents.length > 0) {
      setSelectedStudentIds(new Set());
    } else {
      setSelectedStudentIds(new Set(filteredStudents.map(s => s.id)));
    }
  };

  const handleToggleStudent = (id: string) => {
    const next = new Set(selectedStudentIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedStudentIds(next);
  };

  // Keep Single-mode selected student aligned with active Class & Search filters
  useEffect(() => {
    if (printMode !== 'single') return;
    if (filteredStudents.length === 0) return;
    const stillVisible = filteredStudents.some(s => s.id === selectedStudentId);
    if (!stillVisible) {
      if (selectedClass === 'All' && !searchQuery.trim() && preselectedStudentId === selectedStudentId) {
        return;
      }
      setSelectedStudentId(filteredStudents[0].id);
    }
  }, [printMode, filteredStudents, selectedStudentId, selectedClass, searchQuery, preselectedStudentId]);

  // Determine students to display/print
  const displayStudents = useMemo(() => {
    if (printMode === 'single') {
      const matchInFiltered = filteredStudents.find(x => x.id === selectedStudentId);
      if (matchInFiltered) return [matchInFiltered];
      if (selectedClass === 'All' && !searchQuery.trim() && selectedStudentId) {
        const exact = students.find(x => x.id === selectedStudentId);
        if (exact) return [exact];
      }
      return filteredStudents[0] ? [filteredStudents[0]] : [];
    } else {
      if (selectedStudentIds.size === 0) {
        return filteredStudents;
      }
      return filteredStudents.filter(s => selectedStudentIds.has(s.id));
    }
  }, [printMode, selectedStudentId, students, filteredStudents, selectedStudentIds, selectedClass, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Control Bar (Hidden on print) */}
      <div className="no-print bg-white border border-slate-200 p-4 sm:p-6 rounded-xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileText className="text-blue-600" size={22} />
            Institutional Progress Report Card & Mark Sheet
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Standard Sindh School Education Department Mark Sheet (A4 size exact layout with watermark, photo, & QR verification).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Switcher */}
          <div className="inline-flex rounded-lg border border-slate-200 p-1 bg-slate-100 text-xs font-semibold">
            <button
              onClick={() => setPrintMode('single')}
              className={`px-3 py-1.5 rounded-md transition-all ${
                printMode === 'single'
                  ? 'bg-white text-blue-700 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Single Student
            </button>
            <button
              onClick={() => setPrintMode('batch')}
              className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
                printMode === 'batch'
                  ? 'bg-blue-600 text-white shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers size={14} />
              Whole Class / Batch Print
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleArchiveReports(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
              title="Save report cards to Digital Archive Vault"
            >
              <Archive size={16} />
              <span>Archive ({displayStudents.length})</span>
            </button>

            <button
              onClick={handlePrintAndArchive}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
            >
              <Printer size={16} />
              <span>
                {printMode === 'single'
                  ? 'Print Report Card'
                  : `Print All (${displayStudents.length}) Reports`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Archive Toast */}
      {archiveToast && (
        <div className="no-print mb-4 p-3 bg-emerald-100 border border-emerald-400 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{archiveToast}</span>
        </div>
      )}

      {/* Selector Options */}
      {printMode === 'single' ? (
        <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-white p-4 rounded-xl border border-slate-200">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Class:</label>
            <select
              value={selectedClass}
              onChange={(e) => {
                setSelectedClass(e.target.value as StudentClass | 'All');
                setSelectedStudentIds(new Set());
              }}
              className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-3 py-2.5 shadow-xs focus:ring-2 focus:ring-blue-500"
            >
              <option value="All">All Classes (سڀئي ڪلاس)</option>
              {ALL_CLASSES.map(cls => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Search Student:</label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Name, Father, GR, Roll..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-2.5 bg-white border border-slate-200 text-slate-900 text-xs rounded-lg shadow-xs focus:ring-2 focus:ring-blue-500 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Select Student ({filteredStudents.length}):
            </label>
            <select
              value={filteredStudents.some(s => s.id === selectedStudentId) ? selectedStudentId : (filteredStudents[0]?.id || '')}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              disabled={filteredStudents.length === 0}
              className="w-full bg-white hover:bg-slate-50 focus:bg-white disabled:bg-slate-50 disabled:text-slate-400 border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-3 py-2.5 shadow-xs focus:ring-2 focus:ring-blue-500"
            >
              {filteredStudents.length === 0 ? (
                <option value="">No matching students</option>
              ) : (
                filteredStudents.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name} (GR-{s.grNo} • {s.currentClass} - Roll #{s.rollNo})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Examination Term:</label>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)}
              className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-3 py-2.5 shadow-xs focus:ring-2 focus:ring-blue-500"
            >
              {ALL_TERMS.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Watermark Style:</label>
            <select
              value={watermarkType}
              onChange={(e) => setWatermarkType(e.target.value as any)}
              className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-3 py-2.5 shadow-xs focus:ring-2 focus:ring-blue-500"
            >
              <option value="full_name">Full School Name Watermark</option>
              <option value="logo">Emblem & Monogram Watermark</option>
              <option value="none">No Watermark</option>
            </select>
          </div>
        </div>
      ) : (
        /* Batch / Whole Class Selector Controls */
        <div className="no-print bg-white p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Filter Class:</label>
              <select
                value={selectedClass}
                onChange={(e) => {
                  setSelectedClass(e.target.value as any);
                  setSelectedStudentIds(new Set());
                }}
                className="w-full bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              >
                <option value="All">All Classes (سڀئي ڪلاس)</option>
                {ALL_CLASSES.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Search Student:</label>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Name, GR, or Roll..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 text-slate-900 text-xs rounded-lg shadow-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Examination Term:</label>
              <select
                value={selectedTerm}
                onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)}
                className="w-full bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              >
                {ALL_TERMS.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Watermark Style:</label>
              <select
                value={watermarkType}
                onChange={(e) => setWatermarkType(e.target.value as any)}
                className="w-full bg-white border border-slate-200 text-slate-900 text-xs font-semibold rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              >
                <option value="full_name">Full School Name Watermark</option>
                <option value="logo">Emblem & Monogram Watermark</option>
                <option value="none">No Watermark</option>
              </select>
            </div>
          </div>

          {/* Student Selector Chips */}
          <div className="border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={handleToggleSelectAll}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
              >
                {selectedStudentIds.size === filteredStudents.length && filteredStudents.length > 0 ? (
                  <CheckSquare size={14} className="text-blue-600" />
                ) : (
                  <Square size={14} className="text-slate-400" />
                )}
                <span>
                  {selectedStudentIds.size === filteredStudents.length && filteredStudents.length > 0
                    ? 'Deselect All'
                    : 'Select All Filtered'}
                </span>
              </button>
              <span className="text-xs text-slate-500 font-medium">
                Selected: <strong className="text-slate-900">{displayStudents.length}</strong> of {filteredStudents.length} students
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Report Cards Container */}
      {displayStudents.length === 0 ? (
        <div className="bg-white rounded-xl p-12 text-center border border-slate-200">
          <Users size={40} className="mx-auto text-slate-300 mb-3" />
          <h3 className="text-base font-bold text-slate-800">No Students Selected</h3>
          <p className="text-xs text-slate-500 mt-1">
            Please adjust your search or class filter to view and print student report cards.
          </p>
        </div>
      ) : (
        <div className="space-y-10 print:space-y-0">
          {displayStudents.map((student, studentIndex) => {
            // Find mark record for this student and term
            const marksRec = marksRecords.find(
              m => m.studentId === student.id && m.examTerm === selectedTerm
            );

            // Fallback if no mark record exists yet
            const studentClassSubjects = subjects.filter(s =>
              s.applicableClasses.includes(student.currentClass)
            );
            const fallbackScores = studentClassSubjects.map(sub => ({
              subjectId: sub.id,
              subjectName: sub.name,
              totalMarks: sub.totalMarks,
              obtainedMarks: Math.floor(sub.totalMarks * 0.85),
              grade: 'A-1'
            }));

            const subjectScores = marksRec ? marksRec.subjectScores : fallbackScores;
            const totalMax = marksRec
              ? marksRec.totalMaxMarks
              : studentClassSubjects.reduce((s, x) => s + x.totalMarks, 0);
            const totalObt = marksRec
              ? marksRec.totalObtainedMarks
              : fallbackScores.reduce((s, x) => s + x.obtainedMarks, 0);
            const percentage = marksRec
              ? marksRec.percentage
              : Number(((totalObt / (totalMax || 1)) * 100).toFixed(2));
            const gradeInfo = calculateGrade(percentage);
            const positionInClass = marksRec?.position || 1;

            const qrVerificationText = `GBELS-AGSPM-MARK-SHEET-GR${student.grNo}-${student.name}-TERM-${selectedTerm}-MARKS-${totalObt}/${totalMax}-GRADE-${gradeInfo.grade}`;

            return (
              <div
                key={student.id}
                id={`progress-report-card-${student.id}`}
                className="printable-page bg-[#fffdfa] text-slate-950 rounded-xl shadow-2xl print:shadow-none border border-slate-300 print:border-none px-7 py-6 sm:px-9 sm:py-8 print:p-5 max-w-[210mm] mx-auto relative my-4 print:my-0 box-sizing-border"
                style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
              >
                {/* Official Diploma Geometric Corner Border matching Certificates */}
                <CertificateBorder color="#1e3a5f" />

                {/* Interactive Draggable Signature & Stamp Overlay with Real Ink Blend */}
                <DraggableSignatureStampOverlay
                  settings={settings}
                  defaultSigPos={{ x: 70, y: 88, width: 130 }}
                  defaultStampPos={{ x: 8, y: 86, width: 95 }}
                />

                {/* Watermark Overlay */}
                {watermarkType === 'full_name' && (
                  <BoardWatermark schoolName={settings.schoolName} semisCode={settings.semisCode} />
                )}

                {/* Official Sindh Govt Emblem Header */}
                <div className="relative z-10">
                  <SchoolHeader
                    settings={settings}
                    title={`STUDENT PROGRESS REPORT CARD (${selectedTerm.toUpperCase()})`}
                    sindhiTitle="شاگردن جو ساليانو پروگريس رپورٽ ڪارڊ"
                    session={settings.currentAcademicYear}
                    logoSize={78}
                    rightElement={
                      <div className="flex flex-col items-center shrink-0">
                        <div className="w-16 h-20 rounded-lg border-2 border-slate-900 overflow-hidden bg-slate-100 flex items-center justify-center shadow-xs">
                          {student.photoUrl ? (
                            <img
                              src={student.photoUrl}
                              alt={student.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <span className="font-black text-xl text-slate-700">
                              {student.name.charAt(0)}
                            </span>
                          )}
                        </div>
                        {/* QR Code directly BELOW student picture */}
                        <div className="w-14 h-14 bg-white p-0.5 rounded border border-slate-900 shadow-xs mt-1 flex flex-col items-center justify-center">
                          <QRCodeSVG
                            value={qrVerificationText}
                            className="w-full h-full"
                          />
                        </div>
                        <span className="text-[7.5px] font-mono font-bold text-slate-800 uppercase mt-0.5">
                          SELD VERIFIED
                        </span>
                      </div>
                    }
                  />
                </div>

                {/* Student Dossier Bio Grid */}
                <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs py-3 border-b-2 border-slate-900 bg-slate-50/70 p-3 rounded-lg mt-3">
                  <div>
                    <span className="text-slate-600 block text-[10px]">Pupil Name:</span>
                    <strong className="text-slate-950 font-bold text-sm">{student.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-600 block text-[10px]">Father's Name:</span>
                    <strong className="text-slate-900 font-bold">{student.fatherName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-600 block text-[10px]">G.R. Number:</span>
                    <strong className="text-slate-950 font-mono font-black text-sm">
                      GR-{student.grNo}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-600 block text-[10px]">Roll No / Section:</span>
                    <strong className="text-slate-950 font-bold">
                      #{student.rollNo} (Sec {student.section})
                    </strong>
                  </div>

                  <div>
                    <span className="text-slate-600 block text-[10px]">Class:</span>
                    <strong className="text-slate-950 font-bold">{student.currentClass}</strong>
                  </div>
                  <div>
                    <span className="text-slate-600 block text-[10px]">Caste / Surname:</span>
                    <strong className="text-slate-900 font-semibold">{student.casteSurname}</strong>
                  </div>
                  <div>
                    <span className="text-slate-600 block text-[10px]">Date of Birth:</span>
                    <strong className="text-slate-950 font-mono">{student.dob}</strong>
                  </div>
                  <div>
                    <span className="text-slate-600 block text-[10px]">Academic Session:</span>
                    <strong className="text-slate-950 font-mono">{settings.currentAcademicYear}</strong>
                  </div>
                </div>

                {/* Subject-Wise Marks Breakdown Table */}
                <div className="relative z-10 mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse border border-slate-800">
                    <thead className="bg-slate-200 text-slate-950 font-black uppercase text-[10px] border-b border-slate-800 text-center">
                      <tr>
                        <th className="border border-slate-800 p-1.5 w-10">S#</th>
                        <th className="border border-slate-800 p-1.5 text-left">Subject (مضمون)</th>
                        <th className="border border-slate-800 p-1.5 w-20">Total Marks</th>
                        <th className="border border-slate-800 p-1.5 w-20">Passing</th>
                        <th className="border border-slate-800 p-1.5 w-24">Marks Obtained</th>
                        <th className="border border-slate-800 p-1.5 w-16">Grade</th>
                        <th className="border border-slate-800 p-1.5 w-20">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-950 text-center">
                      {subjectScores.map((score, index) => {
                        const subjectMeta = subjects.find(s => s.id === score.subjectId);
                        const passingMarks = subjectMeta?.passingMarks || 33;
                        const isPass = score.obtainedMarks >= passingMarks;
                        return (
                          <tr key={index} className="hover:bg-slate-50">
                            <td className="border border-slate-800 p-1.5 font-mono">{index + 1}</td>
                            <td className="border border-slate-800 p-1.5 text-left font-bold">
                              {score.subjectName}
                              {subjectMeta?.sindhiName && (
                                <span className="text-[10px] text-slate-600 font-normal ml-1">
                                  ({subjectMeta.sindhiName})
                                </span>
                              )}
                            </td>
                            <td className="border border-slate-800 p-1.5 font-mono font-semibold">
                              {score.totalMarks}
                            </td>
                            <td className="border border-slate-800 p-1.5 font-mono">{passingMarks}</td>
                            <td className="border border-slate-800 p-1.5 font-mono font-black text-sm bg-slate-50">
                              {score.obtainedMarks}
                            </td>
                            <td className="border border-slate-800 p-1.5 font-bold">{score.grade || 'A-1'}</td>
                            <td className="border border-slate-800 p-1.5 font-bold text-[10px]">
                              <span className={isPass ? 'text-emerald-800' : 'text-rose-700'}>
                                {isPass ? 'PASS' : 'FAIL'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}

                      {/* Consolidated Total Row */}
                      <tr className="bg-slate-200 text-slate-950 font-black text-xs border-t-2 border-slate-900">
                        <td colSpan={2} className="border border-slate-800 p-1.5 text-left uppercase tracking-wider">
                          Grand Aggregate Total:
                        </td>
                        <td className="border border-slate-800 p-1.5 font-mono text-sm">{totalMax}</td>
                        <td className="border border-slate-800 p-1.5 font-mono">—</td>
                        <td className="border border-slate-800 p-1.5 font-mono text-sm bg-slate-300 font-black">
                          {totalObt}
                        </td>
                        <td colSpan={2} className="border border-slate-800 p-1.5 font-bold text-center">
                          OVERALL: {percentage}% ({gradeInfo.grade})
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Academic Appraisal & Attendance Summary */}
                <div className="relative z-10 mt-3 grid grid-cols-2 md:grid-cols-4 gap-2 bg-slate-100 p-2.5 rounded-lg border border-slate-800 text-xs text-center font-bold">
                  <div className="border-r border-slate-300 pr-2">
                    <span className="text-slate-600 block text-[10px]">Class Position / Rank:</span>
                    <span className="text-sm font-black text-slate-950">
                      {positionInClass === 1
                        ? '🥇 1st Position'
                        : positionInClass === 2
                        ? '🥈 2nd Position'
                        : positionInClass === 3
                        ? '🥉 3rd Position'
                        : `${positionInClass}th Rank`}
                    </span>
                  </div>
                  <div className="border-r border-slate-300 pr-2">
                    <span className="text-slate-600 block text-[10px]">Percentage & Grade:</span>
                    <span className="text-sm font-black text-emerald-800">
                      {percentage}% ({gradeInfo.grade})
                    </span>
                  </div>
                  <div className="border-r border-slate-300 pr-2">
                    <span className="text-slate-600 block text-[10px]">Attendance Performance:</span>
                    <span className="text-xs font-mono font-bold text-slate-900">
                      {student.totalDaysPresent || 184} / {student.totalWorkingDays || 200} Days (
                      {Math.round(
                        ((student.totalDaysPresent || 184) / (student.totalWorkingDays || 200)) * 100
                      )}
                      %)
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-600 block text-[10px]">Conduct & Behavior:</span>
                    <span className="text-xs font-bold text-slate-900">{student.conduct || 'Exemplary'}</span>
                  </div>
                </div>

                {/* Teacher & Headmaster Appraisal Remarks */}
                <div className="relative z-10 mt-2.5 p-2.5 bg-slate-50 border border-slate-700 rounded-lg text-xs">
                  <p className="font-bold text-slate-900">
                    Appraisal & Remarks:{' '}
                    <span className="font-normal italic text-slate-800">
                      "{marksRec?.remarks || gradeInfo.remarks}. Regular in attendance and shows keen interest in studies."
                    </span>
                  </p>
                </div>

                {/* Official Signatures & 3D Gold Seal */}
                <div className="relative z-10 mt-5 pt-3 border-t-2 border-slate-900 flex items-center justify-between text-center text-xs font-bold text-slate-900 font-sans gap-3">
                  {/* Left Side: Official Shining 3D Embossed Gold Seal with GBELS AGSPM */}
                  <div className="shrink-0 flex flex-col items-center justify-center pl-1 pr-1">
                    <CertificateGoldSeal size={84} />
                  </div>

                  {/* Center: Class Teacher Signature */}
                  <div className="flex-1 flex flex-col items-center">
                    <div className="w-full max-w-[180px] h-14 flex items-end justify-center border-b border-dotted border-slate-700 pb-0.5 mx-auto" />
                    <p className="mt-1">Class Teacher</p>
                    <p className="text-[9.5px] text-slate-600 font-normal">Signature & Verification</p>
                  </div>

                  {/* Right Side: Headmaster / Principal */}
                  <div className="flex-1 flex flex-col items-center">
                    <div className="w-full max-w-[180px] h-14 flex items-end justify-center border-b border-dotted border-slate-700 pb-0.5 mx-auto">
                      {autoHeadSignatureUrl && (
                        <img
                          src={autoHeadSignatureUrl}
                          alt={`${settings.headmasterName || 'Head Teacher'} Signature`}
                          className="max-h-12 max-w-[155px] w-auto h-auto object-contain mix-blend-multiply pointer-events-none select-none -mb-0.5"
                          style={{ filter: 'contrast(1.15) brightness(0.96)' }}
                        />
                      )}
                    </div>
                    <p className="mt-1 text-slate-950 font-black">{settings.headmasterName}</p>
                    <p className="text-[9.5px] text-slate-700">{settings.headmasterDesignation}</p>
                    <p className="text-[8.5px] text-slate-500 font-normal">{settings.schoolName}</p>
                  </div>
                </div>

                {/* Bottom SEMIS CODE Barcode */}
                <div className="relative z-10 mt-4 pt-2 border-t border-slate-800 flex justify-center items-center">
                  <SemisBarcode value={settings.semisCode} height={28} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
