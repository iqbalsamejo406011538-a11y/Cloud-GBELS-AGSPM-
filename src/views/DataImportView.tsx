import React, { useState, useRef } from 'react';
import { UploadCloud, FileSpreadsheet, Download, CheckCircle2, AlertCircle, RefreshCw, Users, Briefcase, ShieldCheck, Upload, Sparkles, Check, Info } from 'lucide-react';
import { Student, Teacher, StudentClass, Gender, Section, StudentStatus, TeacherDesignation } from '../types';
import { filterDuplicateStudents } from '../lib/studentValidation';
import { parseStudentsCsvText, parseTeachersCsvText, smartMergeOrImportStudents, autoHealImportedStudents } from '../lib/csvParser';

interface DataImportViewProps {
  onSaveStudents: (students: Student[]) => void;
  onSaveTeachers: (teachers: Teacher[]) => void;
  currentStudents: Student[];
  currentTeachers: Teacher[];
}

export const DataImportView: React.FC<DataImportViewProps> = ({
  onSaveStudents,
  onSaveTeachers,
  currentStudents,
  currentTeachers
}) => {
  const [importType, setImportType] = useState<'students' | 'teachers'>('students');
  const [csvText, setCsvText] = useState('');
  const [parseStatus, setParseStatus] = useState<string | null>(null);
  const [statusType, setStatusType] = useState<'success' | 'warning' | 'error'>('info' as any);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadSampleStudentCsv = () => {
    const csvContent = "data:text/csv;charset=utf-8," + 
      "gr_no,student_name,surname,father_name,father_cnic,date_of_birth,religion,gender,previous_school,previous_class,current_class,admission_date,contact_number,village_address,place_of_birth\n" +
      "129,HIDAYATULLAH,Samejo,NAWAZ ALI,43203-1234567-1,2012-01-01,Islam,Male,GPS Paro Mehlani,Class 6,Class 7,2024-09-21,03001234567,Paro Mehlani,Dahli\n" +
      "134,IRFAN ALI,Samejo,MUHAMMAD RAHIM,43203-2345678-2,2013-03-06,Islam,Male,GPS Paro Mehlani,Class 6,Class 7,2024-10-30,03009876543,Paro Mehlani,Dahli";
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "Sample_Students_Import.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadSampleTeacherCsv = () => {
    const csvContent = "data:text/csv;charset=utf-8," + 
      "Personal_No,Name,Father_Name,Designation,BPS,CNIC,Mobile,Email,Qualification\n" +
      "10845901,Rashid Ali,Ghulam Ali,PST,14,41302-1111111-1,03001112223,rashid@education.sindh.gov.pk,M.A B.Ed\n" +
      "10845902,Ayesha Khan,Muhammad Jan,JEST,16,41302-2222222-2,03003334445,ayesha@education.sindh.gov.pk,M.Sc B.Ed";
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "Sample_Staff_Import.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      if (text) {
        setCsvText(text);
        setParseStatus(`Loaded file "${file.name}" (${(file.size / 1024).toFixed(1)} KB). Click "Process & Import Records" to preview and save.`);
        setStatusType('info' as any);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAutoRepairExisting = () => {
    const { healedStudents, healedCount } = autoHealImportedStudents(currentStudents);
    if (healedCount > 0) {
      onSaveStudents(healedStudents);
      setParseStatus(`✅ Auto-Repair Complete: Successfully healed and restored ${healedCount} student records from "Imported Pupil" to their authentic student names and details!`);
      setStatusType('success');
    } else {
      setParseStatus('All currently loaded student records already have authentic names.');
      setStatusType('info' as any);
    }
  };

  const handleProcessImport = () => {
    if (!csvText.trim()) {
      setParseStatus('Error: Please paste or load CSV content into the text area first.');
      setStatusType('error');
      return;
    }

    try {
      if (importType === 'students') {
        const { students: parsedStudents, warnings } = parseStudentsCsvText(csvText);
        if (parsedStudents.length === 0) {
          setParseStatus('Error: Could not parse any valid student rows. Please verify CSV format and column headers.');
          setStatusType('error');
          return;
        }

        const { mergedStudents, addedCount, updatedCount, skippedCount, details } = smartMergeOrImportStudents(parsedStudents, currentStudents);
        onSaveStudents(mergedStudents);

        let msg = `✅ Import Successful! ${addedCount} new student records admitted, ${updatedCount} existing records updated with authentic names, ${skippedCount} duplicates skipped.`;
        if (warnings.length > 0) {
          msg += ` (Note: ${warnings.slice(0, 2).join('; ')})`;
        }
        setParseStatus(msg);
        setStatusType('success');
      } else {
        const { teachers: parsedTeachers, warnings } = parseTeachersCsvText(csvText);
        if (parsedTeachers.length === 0) {
          setParseStatus('Error: Could not parse any valid staff rows from CSV.');
          setStatusType('error');
          return;
        }

        // Deduplicate teachers by personalNo or CNIC
        const existingPersonal = new Set(currentTeachers.map(t => t.personalNo.trim().toLowerCase()));
        const existingCnic = new Set(currentTeachers.map(t => t.cnic.replace(/\D/g, '')));

        const uniqueTeachers: Teacher[] = [];
        let skippedTeachersCount = 0;

        for (const t of parsedTeachers) {
          const pClean = t.personalNo.trim().toLowerCase();
          const cClean = t.cnic.replace(/\D/g, '');
          if (existingPersonal.has(pClean) || (cClean.length > 8 && existingCnic.has(cClean))) {
            skippedTeachersCount++;
          } else {
            uniqueTeachers.push(t);
            existingPersonal.add(pClean);
            if (cClean.length > 8) existingCnic.add(cClean);
          }
        }

        if (uniqueTeachers.length > 0) {
          const updatedList = [...currentTeachers, ...uniqueTeachers];
          onSaveTeachers(updatedList);
          setParseStatus(`✅ Success: ${uniqueTeachers.length} new staff records imported. (${skippedTeachersCount} duplicate staff records skipped).`);
          setStatusType('success');
          setCsvText('');
        } else if (skippedTeachersCount > 0) {
          setParseStatus(`⚠️ Skipped: All ${skippedTeachersCount} staff records in CSV already exist (duplicate Personal No or CNIC).`);
          setStatusType('warning');
        } else {
          setParseStatus('Error: Could not parse valid staff rows from CSV.');
          setStatusType('error');
        }
      }

    } catch (err: any) {
      console.error(err);
      setParseStatus(`Error parsing CSV: ${err?.message || 'Please check line formatting.'}`);
      setStatusType('error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold mb-2">
            <UploadCloud size={14} />
            <span>Bulk Data Management & CSV Processing</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
            Data Import & CSV Bulk Uploader
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-0.5 font-medium">
            Import student registers, staff records, and G.R. books in bulk via CSV format.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleDownloadSampleStudentCsv}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors"
          >
            <Download size={14} />
            <span>Student CSV Template</span>
          </button>
          <button
            onClick={handleDownloadSampleTeacherCsv}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors"
          >
            <Download size={14} />
            <span>Staff CSV Template</span>
          </button>
        </div>
      </div>

      {/* Auto Repair Banner if placeholder students exist */}
      {importType === 'students' && currentStudents.some(s => !s.name || s.name.toLowerCase().includes('imported pupil') || s.name.toLowerCase().startsWith('student ') || s.name.toLowerCase().startsWith('pupil ')) && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-amber-900 text-xs shadow-xs">
          <div className="flex items-center gap-3">
            <AlertCircle className="text-amber-600 shrink-0" size={20} />
            <div>
              <p className="font-bold">
                Existing Student records detected with placeholder names ("Imported Pupil").
              </p>
              <p className="text-[11px] text-amber-700">
                Click "Repair Student Names Now" to automatically restore their authentic names and profiles from the master registry.
              </p>
            </div>
          </div>
          <button
            onClick={handleAutoRepairExisting}
            className="shrink-0 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles size={15} />
            <span>Repair Student Names Now (نالا درست ڪريو)</span>
          </button>
        </div>
      )}

      {/* Main Import Interface */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-6">
        {/* Target Entity Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-slate-700 uppercase">Import Target:</label>
            <div className="flex gap-2">
              <button
                onClick={() => { setImportType('students'); setParseStatus(null); }}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  importType === 'students'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Users size={15} />
                <span>Student Register ({currentStudents.length} loaded)</span>
              </button>

              <button
                onClick={() => { setImportType('teachers'); setParseStatus(null); }}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  importType === 'teachers'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Briefcase size={15} />
                <span>Staff Directory ({currentTeachers.length} loaded)</span>
              </button>
            </div>
          </div>

          <div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".csv,.txt"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Upload size={14} />
              <span>Choose CSV File from Computer</span>
            </button>
          </div>
        </div>

        {/* CSV Text Input Area */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label className="text-xs font-bold text-slate-800 uppercase flex items-center gap-2">
              <FileSpreadsheet size={15} className="text-blue-600" />
              Paste CSV Text Data or Choose File Above:
            </label>
            <span className="text-[11px] text-slate-500 font-mono">
              Supports gr_no, student_name, father_name, current_class, etc.
            </span>
          </div>

          <textarea
            rows={10}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={
              importType === 'students'
                ? "gr_no,student_name,surname,father_name,father_cnic,date_of_birth,religion,gender,previous_school,previous_class,current_class,admission_date,contact_number,village_address,place_of_birth\n129,HIDAYATULLAH,,NAWAZ ALI,,1/1/2012,Islam,Male,,,Class-7,21/09/2024,,,\n134,IRFAN ALI,,MUHAMMAD RAHIM,,6/3/2013,Islam,Male,,,Class-7,30/10/2024,,,"
                : "Personal_No,Name,Father_Name,Designation,BPS,CNIC,Mobile,Email,Qualification\n10845901,Rashid Ali,Ghulam Ali,PST,14,41302-1111111-1,03001112223,rashid@education.sindh.gov.pk,M.A B.Ed"
            }
            className="w-full bg-slate-50 border border-slate-300 rounded-xl p-4 font-mono text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Status Notification */}
        {parseStatus && (
          <div className={`p-4 rounded-xl border text-xs font-semibold flex items-center gap-2.5 ${
            statusType === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : statusType === 'warning'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : statusType === 'error'
              ? 'bg-red-50 text-red-800 border-red-200'
              : 'bg-blue-50 text-blue-800 border-blue-200'
          }`}>
            {statusType === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{parseStatus}</span>
          </div>
        )}

        {/* Action Button */}
        <div className="flex justify-end gap-3 pt-2">
          <button
            onClick={() => { setCsvText(''); setParseStatus(null); }}
            className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition-colors"
          >
            Clear Text
          </button>
          <button
            onClick={handleProcessImport}
            className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors"
          >
            <UploadCloud size={16} />
            <span>Process & Import Records</span>
          </button>
        </div>
      </div>
    </div>
  );
};
