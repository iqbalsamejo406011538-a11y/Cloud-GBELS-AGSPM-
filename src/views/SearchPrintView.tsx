import React, { useState } from 'react';
import { Search, Printer, Users, Briefcase, Stamp, Send, BookOpenCheck, ArrowRight, Sparkles } from 'lucide-react';
import { Student, Teacher, CertificateRecord, OutwardDakRecord, InstitutionalSettings } from '../types';
import { triggerPrint } from '../lib/utils';

interface SearchPrintViewProps {
  students: Student[];
  teachers: Teacher[];
  certificates: CertificateRecord[];
  outwardRecords: OutwardDakRecord[];
  settings: InstitutionalSettings;
  onNavigateTab: (tab: any) => void;
  onSelectStudentForReport: (studentId: string) => void;
}

export const SearchPrintView: React.FC<SearchPrintViewProps> = ({
  students,
  teachers,
  certificates,
  outwardRecords,
  settings,
  onNavigateTab,
  onSelectStudentForReport
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const term = searchTerm.toLowerCase().trim();

  const filteredStudents = students.filter(s =>
    !term ||
    s.name.toLowerCase().includes(term) ||
    s.fatherName.toLowerCase().includes(term) ||
    s.grNo.toLowerCase().includes(term) ||
    String(s.rollNo) === term ||
    s.bFormNo.includes(term) ||
    s.fatherCnic.includes(term)
  );

  const filteredTeachers = teachers.filter(t =>
    !term ||
    t.name.toLowerCase().includes(term) ||
    t.personalNo.toLowerCase().includes(term) ||
    t.cnic.includes(term) ||
    t.designation.toLowerCase().includes(term)
  );

  const filteredCerts = certificates.filter(c =>
    !term ||
    c.certificateNo.toLowerCase().includes(term) ||
    c.studentName.toLowerCase().includes(term) ||
    c.grNo.toLowerCase().includes(term)
  );

  const filteredOutward = outwardRecords.filter(o =>
    !term ||
    (o.outwardNo && o.outwardNo.toLowerCase().includes(term)) ||
    o.subject.toLowerCase().includes(term) ||
    (o.addressedTo && o.addressedTo.toLowerCase().includes(term))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold mb-2">
            <Search size={14} />
            <span>Universal Instant Finder & Document Print</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
            Quick Print & Multi-Index Search
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-0.5 font-medium">
            Search across Students, GR Book, Staff Directory, Certificates, and Outward Dak in real-time.
          </p>
        </div>

        <button
          onClick={() => triggerPrint()}
          className="no-print flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors shrink-0"
        >
          <Printer size={15} />
          <span>Print Current View</span>
        </button>
      </div>

      {/* Search Input Box */}
      <div className="no-print relative max-w-3xl mx-auto">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by Student Name, GR No, Roll No, Teacher Name, Personal No, CNIC, Certificate No..."
          className="w-full bg-white border-2 border-blue-500/80 focus:border-blue-600 text-slate-900 font-medium text-sm md:text-base rounded-2xl pl-12 pr-12 py-3.5 focus:outline-none focus:ring-4 focus:ring-blue-500/20 shadow-md transition-all placeholder:text-slate-400"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-xs bg-slate-200 hover:bg-slate-300 px-2 py-1 rounded text-slate-700 font-bold"
          >
            CLEAR
          </button>
        )}
      </div>

      {/* Results Section */}
      <div className="space-y-6">
        {/* Students Match */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Users size={16} className="text-blue-600" /> Student Directory Matches ({filteredStudents.length})
            </h3>
            <button
              onClick={() => onNavigateTab('students')}
              className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
            >
              Full Directory <ArrowRight size={13} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredStudents.slice(0, 6).map((st) => (
              <div key={st.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-blue-300 hover:shadow-xs transition-all space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                      G.R. {st.grNo}
                    </span>
                    <h4 className="font-bold text-slate-900 text-sm mt-1">{st.name}</h4>
                    <p className="text-xs text-slate-500">S/o: {st.fatherName}</p>
                  </div>
                  <span className="text-xs font-bold text-slate-700 bg-slate-200 px-2 py-0.5 rounded">
                    {st.currentClass}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-mono">B-Form: {st.bFormNo}</span>
                  <button
                    onClick={() => onSelectStudentForReport(st.id)}
                    className="text-[11px] font-bold text-blue-600 hover:bg-blue-50 px-2 py-1 rounded transition-colors"
                  >
                    Report Card
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Teachers Match */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Briefcase size={16} className="text-purple-600" /> Staff Directory Matches ({filteredTeachers.length})
            </h3>
            <button
              onClick={() => onNavigateTab('teachers')}
              className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
            >
              Staff Portal <ArrowRight size={13} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredTeachers.slice(0, 6).map((t) => (
              <div key={t.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-purple-300 hover:shadow-xs transition-all space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded">
                      P# {t.personalNo}
                    </span>
                    <h4 className="font-bold text-slate-900 text-sm mt-1">{t.name}</h4>
                    <p className="text-xs text-slate-500">{t.designation} (BPS-{t.bpsGrade})</p>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                    {t.status}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-200/60 text-[11px] text-slate-500 font-mono">
                  CNIC: {t.cnic} | Mobile: {t.mobile}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Certificates & Outward Matches */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
              <Stamp size={16} className="text-amber-600" /> Certificates ({filteredCerts.length})
            </h3>
            <div className="space-y-2">
              {filteredCerts.slice(0, 4).map((c) => (
                <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between items-center">
                  <div>
                    <span className="font-mono font-bold text-amber-800">{c.certificateNo}</span>
                    <p className="font-bold text-slate-900">{c.studentName} (GR #{c.grNo})</p>
                  </div>
                  <span className="text-[10px] bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded">{c.type}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
              <Send size={16} className="text-rose-600" /> Outward Register ({filteredOutward.length})
            </h3>
            <div className="space-y-2">
              {filteredOutward.slice(0, 4).map((o) => (
                <div key={o.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between items-center">
                  <div>
                    <span className="font-mono font-bold text-rose-800">{o.outwardNo}</span>
                    <p className="font-bold text-slate-900 truncate max-w-[200px]">{o.subject}</p>
                  </div>
                  <span className="text-[10px] bg-slate-200 text-slate-800 font-bold px-2 py-0.5 rounded">{o.date}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
