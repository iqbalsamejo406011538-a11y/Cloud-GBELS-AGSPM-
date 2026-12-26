import React, { useState } from 'react';
import {
  CalendarDays,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  UserCheck,
  AlertTriangle,
  X,
  FileText,
  Trash2,
  Printer,
  Send,
  Sparkles,
  Search,
  Check,
  Eye
} from 'lucide-react';
import { LeaveRequest, Teacher, Student, InstitutionalSettings, OutwardDakRecord, DigitalArchiveEntry } from '../types';
import { TeacherLeaveModal } from '../components/TeacherLeaveModal';

interface LeaveManagementViewProps {
  leaves: LeaveRequest[];
  onSaveLeaves: (leaves: LeaveRequest[]) => void;
  teachers: Teacher[];
  students: Student[];
  settings: InstitutionalSettings;
  outwardRecords?: OutwardDakRecord[];
  onSaveOutward?: (record: OutwardDakRecord) => void;
  onIssueOutward?: (data: Partial<OutwardDakRecord>) => OutwardDakRecord;
  archive?: DigitalArchiveEntry[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
}

export const LeaveManagementView: React.FC<LeaveManagementViewProps> = ({
  leaves,
  onSaveLeaves,
  teachers,
  students,
  settings,
  outwardRecords = [],
  onSaveOutward,
  onIssueOutward,
  archive = [],
  onSaveArchive
}) => {
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [isTeacherLeaveModalOpen, setIsTeacherLeaveModalOpen] = useState(false);
  const [selectedTeacherForLeave, setSelectedTeacherForLeave] = useState<string>('');
  const [selectedLeaveForView, setSelectedLeaveForView] = useState<LeaveRequest | undefined>(undefined);

  const [filterType, setFilterType] = useState<'all' | 'teacher' | 'student'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeaveIds, setSelectedLeaveIds] = useState<Set<string>>(new Set());

  // Student quick leave form data
  const [studentFormData, setStudentFormData] = useState<Partial<LeaveRequest>>({
    applicantType: 'student',
    applicantId: students[0]?.id || '',
    applicantName: students[0]?.name || '',
    leaveType: 'Casual',
    fromDate: new Date().toISOString().split('T')[0],
    toDate: new Date().toISOString().split('T')[0],
    daysCount: 1,
    reason: 'Family urgent domestic work / sickness',
    status: 'Approved',
    appliedOn: new Date().toISOString().split('T')[0]
  });

  const filteredLeaves = leaves.filter(l => {
    const matchesType = filterType === 'all' || l.applicantType === filterType;
    const matchesSearch =
      l.applicantName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (l.outwardNo && l.outwardNo.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (l.reason && l.reason.toLowerCase().includes(searchQuery.toLowerCase())) ||
      l.leaveType.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesType && matchesSearch;
  });

  const handleToggleSelectAll = () => {
    if (selectedLeaveIds.size > 0 && selectedLeaveIds.size === filteredLeaves.length) {
      setSelectedLeaveIds(new Set());
    } else {
      setSelectedLeaveIds(new Set(filteredLeaves.map(l => l.id)));
    }
  };

  const handleToggleSelectLeave = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedLeaveIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleStatusChange = (leaveId: string, newStatus: 'Approved' | 'Rejected') => {
    const updated = leaves.map(l => l.id === leaveId ? { ...l, status: newStatus, approvedBy: settings.headmasterName } : l);
    onSaveLeaves(updated);
  };

  const handleDeleteLeave = (leaveId: string) => {
    if (window.confirm('Are you sure you want to delete this leave application?')) {
      const updated = leaves.filter(l => l.id !== leaveId);
      onSaveLeaves(updated);
      setSelectedLeaveIds(prev => {
        const next = new Set(prev);
        next.delete(leaveId);
        return next;
      });
    }
  };

  const handleDeleteSelected = () => {
    if (selectedLeaveIds.size === 0) return;
    const count = selectedLeaveIds.size;
    if (window.confirm(`Are you sure you want to delete ${count} selected leave request${count > 1 ? 's' : ''}?`)) {
      const updated = leaves.filter(l => !selectedLeaveIds.has(l.id));
      onSaveLeaves(updated);
      setSelectedLeaveIds(new Set());
    }
  };

  const handleSaveTeacherLeave = (newOrUpdatedLeave: LeaveRequest) => {
    const existingIndex = leaves.findIndex(l => l.id === newOrUpdatedLeave.id);
    if (existingIndex >= 0) {
      const copy = [...leaves];
      copy[existingIndex] = newOrUpdatedLeave;
      onSaveLeaves(copy);
    } else {
      onSaveLeaves([newOrUpdatedLeave, ...leaves]);
    }
  };

  const handleCreateStudentLeave = (e: React.FormEvent) => {
    e.preventDefault();
    const s = students.find(x => x.id === studentFormData.applicantId);
    const name = s ? `${s.name} (GR-${s.grNo} • ${s.currentClass})` : (studentFormData.applicantName || 'Student');

    const newLeave: LeaveRequest = {
      id: `lv-${Date.now()}`,
      applicantType: 'student',
      applicantId: studentFormData.applicantId || '',
      applicantName: name,
      leaveType: (studentFormData.leaveType as any) || 'Casual',
      fromDate: studentFormData.fromDate || new Date().toISOString().split('T')[0],
      toDate: studentFormData.toDate || new Date().toISOString().split('T')[0],
      daysCount: Number(studentFormData.daysCount) || 1,
      reason: studentFormData.reason || 'Domestic affairs / unwell',
      status: 'Approved',
      appliedOn: new Date().toISOString().split('T')[0],
      approvedBy: settings.headmasterName
    };

    onSaveLeaves([newLeave, ...leaves]);
    setIsStudentModalOpen(false);
  };

  const handleOpenTeacherLeaveModal = (teacherId?: string, existingLeave?: LeaveRequest) => {
    setSelectedTeacherForLeave(teacherId || (teachers[0]?.id || ''));
    setSelectedLeaveForView(existingLeave);
    setIsTeacherLeaveModalOpen(true);
  };

  return (
    <div className="leave-view-container space-y-6">
      {/* Top Banner */}
      <div className="bg-white border border-slate-200 p-5 sm:p-6 rounded-xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg md:text-xl font-black text-slate-900 flex items-center gap-2">
            <CalendarDays className="text-blue-600" size={24} />
            Institutional Leave Management & Sanction Portal
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Generate official teacher leave applications with automatic Outward Dak registration, charge handover, and single-page A4 printouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsStudentModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-300 transition-colors cursor-pointer"
          >
            <Plus size={15} />
            <span>Pupil Leave</span>
          </button>

          <button
            onClick={() => handleOpenTeacherLeaveModal()}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-sm transition-all active:scale-95 cursor-pointer"
          >
            <Sparkles size={16} className="text-amber-300" />
            <span>Teacher Leave (with Auto Outward)</span>
          </button>
        </div>
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedLeaveIds.size > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md animate-in fade-in sticky top-2 z-20">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-rose-600 text-white font-black flex items-center justify-center text-xs shadow-xs">
              {selectedLeaveIds.size}
            </span>
            <div>
              <span className="font-bold text-slate-900 block text-xs">
                {selectedLeaveIds.size} Leave Request{selectedLeaveIds.size > 1 ? 's' : ''} Selected
              </span>
              <span className="text-[10px] text-rose-700 font-medium">
                Delete selected leave requests permanently.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedLeaveIds(new Set())}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold transition-colors cursor-pointer text-xs"
            >
              Deselect All
            </button>
            <button
              onClick={handleDeleteSelected}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer text-xs"
            >
              <Trash2 size={14} />
              <span>Delete Selected ({selectedLeaveIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* Leave Application Log */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="font-black text-sm text-slate-900">Leave Applications & Outward Register</h3>
            <span className="text-xs font-mono font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full">
              {filteredLeaves.length} Records
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search teacher, outward, reason..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 w-48 sm:w-64"
              />
            </div>

            {/* Filter Buttons */}
            <div className="flex items-center gap-1 text-xs">
              <button
                onClick={() => setFilterType('all')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${filterType === 'all' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 hover:bg-slate-200 text-slate-700'}`}
              >
                All
              </button>
              <button
                onClick={() => setFilterType('teacher')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${filterType === 'teacher' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 hover:bg-slate-200 text-slate-700'}`}
              >
                Teachers ({leaves.filter(l => l.applicantType === 'teacher').length})
              </button>
              <button
                onClick={() => setFilterType('student')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${filterType === 'student' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 hover:bg-slate-200 text-slate-700'}`}
              >
                Pupils ({leaves.filter(l => l.applicantType === 'student').length})
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
              <tr>
                <th className="py-3 px-3 w-8 text-center">
                  <input
                    type="checkbox"
                    checked={filteredLeaves.length > 0 && selectedLeaveIds.size === filteredLeaves.length}
                    onChange={handleToggleSelectAll}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    title="Select all"
                  />
                </th>
                <th className="py-3 px-3">Applicant Faculty / Pupil</th>
                <th className="py-3 px-3">Outward Dak No.</th>
                <th className="py-3 px-3">Leave Type</th>
                <th className="py-3 px-3">Duration (From - To)</th>
                <th className="py-3 px-3 text-center">Days</th>
                <th className="py-3 px-4">Reason & Ground</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-right">Official Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredLeaves.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-400 font-medium">
                    <CalendarDays size={36} className="mx-auto text-slate-300 mb-2" />
                    No leave requests found. Click "Teacher Leave (with Auto Outward)" to generate an official application.
                  </td>
                </tr>
              ) : (
                filteredLeaves.map((leave) => {
                  const isSelected = selectedLeaveIds.has(leave.id);
                  const isTeacher = leave.applicantType === 'teacher';

                  return (
                    <tr key={leave.id} className={`transition-colors ${isSelected ? 'bg-rose-50/70' : 'hover:bg-slate-50/70'}`}>
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => handleToggleSelectLeave(leave.id, e as any)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${isTeacher ? 'bg-blue-600' : 'bg-emerald-500'}`} />
                          <div>
                            <span className="font-bold text-slate-950 block text-xs">{leave.applicantName}</span>
                            <span className="text-[10px] text-slate-400 font-normal capitalize">
                              {leave.applicantType === 'teacher' ? 'Faculty Member' : 'Enrolled Student'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono">
                        {leave.outwardNo ? (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-bold text-[10.5px] block truncate max-w-[180px]" title={leave.outwardNo}>
                            {leave.outwardNo}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[10px]">
                            {isTeacher ? 'Not yet registered' : 'N/A (Student)'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-[11px]">
                          {leave.leaveType}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-700">
                        <span className="font-semibold">{leave.fromDate}</span>
                        <span className="text-slate-400 mx-1">→</span>
                        <span className="font-semibold">{leave.toDate}</span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="font-mono font-black text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 text-[11px]">
                          {leave.daysCount} d
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700 max-w-xs">
                        <p className="line-clamp-2 text-[11px] leading-snug">{leave.reason}</p>
                        {leave.sindhiReason && (
                          <p className="font-sindhi text-[10px] text-slate-500 text-right line-clamp-1 mt-0.5" dir="rtl">
                            {leave.sindhiReason}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          leave.status === 'Approved' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                          leave.status === 'Rejected' ? 'bg-rose-100 text-rose-800 border border-rose-300' :
                          'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}>
                          {leave.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isTeacher && (
                            <button
                              onClick={() => handleOpenTeacherLeaveModal(leave.applicantId, leave)}
                              className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[10.5px] font-bold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                              title="View and print official SELD leave document"
                            >
                              <Printer size={12} />
                              <span>Print A4</span>
                            </button>
                          )}

                          {leave.status === 'Pending' && (
                            <>
                              <button
                                onClick={() => handleStatusChange(leave.id, 'Approved')}
                                className="p-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 cursor-pointer"
                                title="Approve Leave"
                              >
                                <CheckCircle2 size={14} />
                              </button>
                              <button
                                onClick={() => handleStatusChange(leave.id, 'Rejected')}
                                className="p-1 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 cursor-pointer"
                                title="Reject Leave"
                              >
                                <XCircle size={14} />
                              </button>
                            </>
                          )}

                          <button
                            onClick={() => handleDeleteLeave(leave.id)}
                            className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                            title="Delete Request"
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

      {/* Student Quick Leave Modal */}
      {isStudentModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-xs text-slate-900">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                <CalendarDays size={18} className="text-blue-600" />
                Submit Pupil Leave Application
              </h3>
              <button onClick={() => setIsStudentModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateStudentLeave} className="space-y-3">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Select Student:</label>
                <select
                  value={studentFormData.applicantId}
                  onChange={(e) => setStudentFormData({ ...studentFormData, applicantId: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold focus:ring-2 focus:ring-blue-500"
                >
                  {students.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} (GR#{s.grNo} • {s.currentClass})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Leave Type:</label>
                <select
                  value={studentFormData.leaveType}
                  onChange={(e) => setStudentFormData({ ...studentFormData, leaveType: e.target.value as any })}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-bold"
                >
                  <option value="Casual">Casual / Urgent Work (ضروري ڪم)</option>
                  <option value="Medical">Medical / Illness (طبي موڪل)</option>
                  <option value="Emergency">Family Emergency (ايمرجنسي)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">From Date:</label>
                  <input
                    type="date"
                    value={studentFormData.fromDate}
                    onChange={(e) => setStudentFormData({ ...studentFormData, fromDate: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">To Date:</label>
                  <input
                    type="date"
                    value={studentFormData.toDate}
                    onChange={(e) => setStudentFormData({ ...studentFormData, toDate: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Reason / Explanation:</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Domestic work / Sickness / Travel..."
                  value={studentFormData.reason}
                  onChange={(e) => setStudentFormData({ ...studentFormData, reason: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsStudentModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-black shadow-xs transition-colors cursor-pointer"
                >
                  Sanction & Approve
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Teacher Leave Modal & Document Portal */}
      {isTeacherLeaveModalOpen && (
        <TeacherLeaveModal
          isOpen={isTeacherLeaveModalOpen}
          onClose={() => {
            setIsTeacherLeaveModalOpen(false);
            setSelectedLeaveForView(undefined);
          }}
          teachers={teachers}
          settings={settings}
          initialTeacherId={selectedTeacherForLeave}
          initialLeave={selectedLeaveForView}
          onSaveLeave={handleSaveTeacherLeave}
          onSaveOutward={onSaveOutward}
          onIssueOutward={onIssueOutward}
          outwardRecords={outwardRecords}
          archive={archive}
          onSaveArchive={onSaveArchive}
        />
      )}
    </div>
  );
};
