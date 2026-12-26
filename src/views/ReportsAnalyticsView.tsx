import React, { useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  Users,
  GraduationCap,
  Award,
  FileSpreadsheet,
  Printer,
  CalendarCheck2,
  Download,
  School,
  CheckCircle2,
  PieChart
} from 'lucide-react';
import { Student, Teacher, AttendanceRecord, MarksRecord, CertificateRecord, OutwardDakRecord, InstitutionalSettings } from '../types';
import { triggerPrint, ALL_CLASSES } from '../lib/utils';
import { SchoolLogo } from '../components/SchoolLogo';

interface ReportsAnalyticsViewProps {
  students: Student[];
  teachers: Teacher[];
  attendance: AttendanceRecord[];
  marksRecords: MarksRecord[];
  certificates: CertificateRecord[];
  outwardRecords: OutwardDakRecord[];
  settings: InstitutionalSettings;
}

export const ReportsAnalyticsView: React.FC<ReportsAnalyticsViewProps> = ({
  students,
  teachers,
  attendance,
  marksRecords,
  certificates,
  outwardRecords,
  settings
}) => {
  const [selectedReportType, setSelectedReportType] = useState<'enrollment' | 'examination' | 'staff' | 'semis'>('enrollment');

  const activeStudents = students.filter(s => s.status === 'Active');
  const maleStudents = activeStudents.filter(s => s.gender === 'Male').length;
  const femaleStudents = activeStudents.filter(s => s.gender === 'Female').length;

  const passedStudents = marksRecords.filter(m => m.isPassed).length;
  const passPercentage = marksRecords.length > 0 ? Math.round((passedStudents / marksRecords.length) * 100) : null;

  return (
    <div className="space-y-6">
      {/* View Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold mb-2">
            <BarChart3 size={14} />
            <span>SEMIS Analytics & Institutional Reports</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
            Reports & Analytical Dashboard
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-0.5 font-medium">
            Generate and print official statistical reports for Sindh Education Department audit & SEMIS compliance.
          </p>
        </div>

        <button
          onClick={() => triggerPrint()}
          className="no-print flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors shrink-0"
        >
          <Printer size={15} />
          <span>Print Analytics Report</span>
        </button>
      </div>

      {/* Tabs Selector */}
      <div className="no-print flex flex-wrap gap-2 bg-slate-200/60 p-1.5 rounded-xl text-xs font-semibold">
        <button
          onClick={() => setSelectedReportType('enrollment')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
            selectedReportType === 'enrollment'
              ? 'bg-white text-blue-700 shadow-xs font-bold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users size={15} />
          <span>Student Enrollment & Gender</span>
        </button>

        <button
          onClick={() => setSelectedReportType('examination')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
            selectedReportType === 'examination'
              ? 'bg-white text-blue-700 shadow-xs font-bold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Award size={15} />
          <span>Academic & Exam Results</span>
        </button>

        <button
          onClick={() => setSelectedReportType('staff')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
            selectedReportType === 'staff'
              ? 'bg-white text-blue-700 shadow-xs font-bold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <GraduationCap size={15} />
          <span>Staff & Faculty Ratios</span>
        </button>

        <button
          onClick={() => setSelectedReportType('semis')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
            selectedReportType === 'semis'
              ? 'bg-white text-blue-700 shadow-xs font-bold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <School size={15} />
          <span>SEMIS Official Summary</span>
        </button>
      </div>

      {/* Printable Report Document Card */}
      <div id="print-area" className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 shadow-xs space-y-6">
        {/* Printable Official Header */}
        <div className="border-b-2 border-slate-900 pb-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <SchoolLogo size={78} />
            <div>
              <h2 className="text-lg font-bold text-slate-900 uppercase tracking-tight">
                {settings.schoolName}
              </h2>
              <p className="text-xs text-slate-600 font-medium">
                {settings.sindhiUrduName} • SEMIS Code: <strong className="font-mono">{settings.semisCode}</strong>
              </p>
              <p className="text-[11px] text-slate-500 font-sans mt-0.5">
                Taluka: {settings.taluka} | District: {settings.district} | Session: {settings.currentAcademicYear}
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="inline-block px-3 py-1 rounded bg-slate-100 border border-slate-300 text-[11px] font-bold uppercase text-slate-800">
              Official Institutional Report
            </span>
            <p className="text-[10px] text-slate-500 font-mono mt-1">
              Date: {new Date().toLocaleDateString('en-GB')}
            </p>
          </div>
        </div>

        {/* Enrollment Analytics */}
        {selectedReportType === 'enrollment' && (
          <div className="space-y-6">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
              <Users size={16} className="text-blue-600" /> Class-wise Enrollment & Gender Distribution
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-center">
                <p className="text-xs font-bold text-blue-700 uppercase">Total Boys Enrolled</p>
                <p className="text-3xl font-black text-blue-900 mt-1">{maleStudents}</p>
              </div>
              <div className="p-4 rounded-xl bg-pink-50 border border-pink-200 text-center">
                <p className="text-xs font-bold text-pink-700 uppercase">Total Girls Enrolled</p>
                <p className="text-3xl font-black text-pink-900 mt-1">{femaleStudents}</p>
              </div>
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-center">
                <p className="text-xs font-bold text-amber-800 uppercase">Total Net Strength</p>
                <p className="text-3xl font-black text-amber-900 mt-1">{activeStudents.length}</p>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase font-bold text-[10px] border-b">
                  <tr>
                    <th className="p-3">Class Level</th>
                    <th className="p-3 text-center">Boys</th>
                    <th className="p-3 text-center">Girls</th>
                    <th className="p-3 text-center">Total Strength</th>
                    <th className="p-3 text-right">Gender Ratio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ALL_CLASSES.map((cls) => {
                    const clsStudents = activeStudents.filter(s => s.currentClass === cls);
                    const boys = clsStudents.filter(s => s.gender === 'Male').length;
                    const girls = clsStudents.filter(s => s.gender === 'Female').length;
                    const total = clsStudents.length;
                    const ratio = total > 0 ? `${Math.round((boys/total)*100)}% B / ${Math.round((girls/total)*100)}% G` : '0%';
                    return (
                      <tr key={cls} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900">{cls}</td>
                        <td className="p-3 text-center text-blue-700 font-semibold">{boys}</td>
                        <td className="p-3 text-center text-pink-700 font-semibold">{girls}</td>
                        <td className="p-3 text-center font-bold text-slate-900">{total}</td>
                        <td className="p-3 text-right font-mono text-slate-600">{ratio}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Examination Analytics */}
        {selectedReportType === 'examination' && (
          <div className="space-y-6">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
              <Award size={16} className="text-blue-600" /> Academic Results & Pass Percentage Summary
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                <p className="text-xs font-bold text-emerald-800 uppercase">Overall Pass Rate</p>
                <p className="text-3xl font-black text-emerald-900 mt-1 tabular-nums">
                  {passPercentage !== null ? `${passPercentage}%` : '—'}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-center">
                <p className="text-xs font-bold text-blue-800 uppercase">Total Exam Records</p>
                <p className="text-3xl font-black text-blue-900 mt-1">{marksRecords.length}</p>
              </div>
              <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 text-center">
                <p className="text-xs font-bold text-purple-800 uppercase">Certificates Issued</p>
                <p className="text-3xl font-black text-purple-900 mt-1">{certificates.length}</p>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase font-bold text-[10px] border-b">
                  <tr>
                    <th className="p-3">Student Name</th>
                    <th className="p-3">Class</th>
                    <th className="p-3">Exam Term</th>
                    <th className="p-3 text-center">Obtained / Total</th>
                    <th className="p-3 text-center">Percentage</th>
                    <th className="p-3 text-center">Grade</th>
                    <th className="p-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {marksRecords.slice(0, 10).map((record) => {
                    const st = students.find(s => s.id === record.studentId);
                    return (
                      <tr key={record.id} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900">{st?.name || 'Student'}</td>
                        <td className="p-3">{record.studentClass}</td>
                        <td className="p-3 text-slate-600">{record.examTerm}</td>
                        <td className="p-3 text-center font-mono">{record.totalObtainedMarks} / {record.totalMaxMarks}</td>
                        <td className="p-3 text-center font-bold text-blue-700">{record.percentage}%</td>
                        <td className="p-3 text-center font-bold">{record.grade}</td>
                        <td className="p-3 text-right">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            record.isPassed ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                          }`}>
                            {record.isPassed ? 'PASSED' : 'FAILED'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Faculty Ratios */}
        {selectedReportType === 'staff' && (
          <div className="space-y-6">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
              <GraduationCap size={16} className="text-blue-600" /> Teaching Faculty & Student-Teacher Ratios
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-center">
                <p className="text-xs font-bold text-indigo-800 uppercase">Total Sanctioned Staff</p>
                <p className="text-3xl font-black text-indigo-900 mt-1">{teachers.length}</p>
              </div>
              <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-center">
                <p className="text-xs font-bold text-teal-800 uppercase">Active Teaching Staff</p>
                <p className="text-3xl font-black text-teal-900 mt-1">{teachers.filter(t => t.status === 'Active').length}</p>
              </div>
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-center">
                <p className="text-xs font-bold text-amber-800 uppercase">Student-Teacher Ratio</p>
                <p className="text-3xl font-black text-amber-900 mt-1">
                  {teachers.length > 0 ? `${Math.round(activeStudents.length / teachers.length)} : 1` : 'N/A'}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase font-bold text-[10px] border-b">
                  <tr>
                    <th className="p-3">Personal No.</th>
                    <th className="p-3">Staff Name</th>
                    <th className="p-3">Designation</th>
                    <th className="p-3">BPS Grade</th>
                    <th className="p-3">CNIC</th>
                    <th className="p-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {teachers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono font-bold text-blue-700">{t.personalNo}</td>
                      <td className="p-3 font-bold text-slate-900">{t.name}</td>
                      <td className="p-3">{t.designation}</td>
                      <td className="p-3 font-mono">BPS-{t.bpsGrade}</td>
                      <td className="p-3 font-mono text-slate-600">{t.cnic}</td>
                      <td className="p-3 text-right">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          {t.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SEMIS Summary */}
        {selectedReportType === 'semis' && (
          <div className="space-y-6">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
              <School size={16} className="text-blue-600" /> SEMIS Official Compliance Report Sheet
            </h3>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <span className="text-slate-500 block">School SEMIS Code:</span>
                  <strong className="font-mono text-blue-700 text-sm">{settings.semisCode}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">District:</span>
                  <strong className="text-slate-900">{settings.district}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Taluka:</span>
                  <strong className="text-slate-900">{settings.taluka}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Union Council:</span>
                  <strong className="text-slate-900">{settings.unionCouncil}</strong>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 border border-slate-200 rounded-xl space-y-2">
                <h4 className="font-bold text-slate-900 uppercase border-b pb-1">Enrolment Totals</h4>
                <div className="flex justify-between py-1"><span>Total Active Students:</span><strong className="font-mono">{activeStudents.length}</strong></div>
                <div className="flex justify-between py-1"><span>Boys Enrolled:</span><strong className="font-mono text-blue-700">{maleStudents}</strong></div>
                <div className="flex justify-between py-1"><span>Girls Enrolled:</span><strong className="font-mono text-pink-700">{femaleStudents}</strong></div>
              </div>

              <div className="p-4 border border-slate-200 rounded-xl space-y-2">
                <h4 className="font-bold text-slate-900 uppercase border-b pb-1">Administrative Status</h4>
                <div className="flex justify-between py-1"><span>Headmaster Incharge:</span><strong>{settings.headmasterName}</strong></div>
                <div className="flex justify-between py-1"><span>Designation:</span><strong>{settings.headmasterDesignation}</strong></div>
                <div className="flex justify-between py-1"><span>Helpline Contact:</span><strong className="font-mono">{settings.contactNumber}</strong></div>
              </div>
            </div>
          </div>
        )}

        {/* Official Signatures Bar */}
        <div className="pt-12 border-t flex justify-between items-end text-center text-xs">
          <div>
            <div className="w-40 border-b border-slate-400 mb-1"></div>
            <p className="font-bold text-slate-900">School Incharge / Clerk</p>
            <p className="text-[10px] text-slate-500">Signature & Date</p>
          </div>
          <div>
            <div className="w-48 border-b border-slate-400 mb-1"></div>
            <p className="font-bold text-slate-900">{settings.headmasterName}</p>
            <p className="text-[10px] text-slate-500">Headmaster (Stamp & Sign)</p>
          </div>
        </div>
      </div>
    </div>
  );
};
