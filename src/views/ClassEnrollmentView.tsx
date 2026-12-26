import React, { useState } from 'react';
import {
  GraduationCap,
  Users,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Save,
  Filter
} from 'lucide-react';
import { Student, StudentClass, Section, InstitutionalSettings } from '../types';
import { ALL_CLASSES } from '../lib/utils';

interface ClassEnrollmentViewProps {
  students: Student[];
  onSaveStudents: (students: Student[]) => void;
  settings: InstitutionalSettings;
}

export const ClassEnrollmentView: React.FC<ClassEnrollmentViewProps> = ({
  students,
  onSaveStudents,
  settings
}) => {
  const [selectedClass, setSelectedClass] = useState<StudentClass>('Class 8');
  const [showPromotionWizard, setShowPromotionWizard] = useState(false);
  const [promotionTargetYear, setPromotionTargetYear] = useState('2026-2027');

  const classStudents = students.filter(
    s => s.currentClass === selectedClass && s.status === 'Active'
  ).sort((a, b) => a.rollNo - b.rollNo);

  const handleUpdateStudentClassInfo = (studentId: string, updates: Partial<Student>) => {
    const updated = students.map(s => s.id === studentId ? { ...s, ...updates } : s);
    onSaveStudents(updated);
  };

  const handleExecuteAnnualPromotion = () => {
    if (!window.confirm(`Are you sure you want to promote all active students to the next class for session ${promotionTargetYear}? Class 8 students will be marked as Passed Out.`)) {
      return;
    }

    const classOrder: StudentClass[] = [
      'Kachi',
      'Class 1',
      'Class 2',
      'Class 3',
      'Class 4',
      'Class 5',
      'Class 6',
      'Class 7',
      'Class 8'
    ];

    // Find highest original G.R. number in register for Kachi -> Class 1 promotion
    let maxOriginalGr = 0;
    for (const s of students) {
      const isKachi = s.currentClass === 'Kachi' || s.currentClass === 'Nursery' || s.currentClass === 'ECE';
      if (!isKachi && s.grNo && !s.grNo.toUpperCase().startsWith('K')) {
        const num = parseInt(s.grNo.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxOriginalGr) {
          maxOriginalGr = num;
        }
      }
    }
    let nextGrForKachi = maxOriginalGr + 1;
    let kachiPromotedCount = 0;

    const updated = students.map(s => {
      if (s.status !== 'Active') return s;

      const currentIndex = classOrder.indexOf(s.currentClass);
      if (currentIndex === -1) return s;

      if (currentIndex === classOrder.length - 1) {
        // Class 8 passed out
        return {
          ...s,
          status: 'Passed Out' as const,
          dateOfLeaving: new Date().toISOString().split('T')[0],
          reasonOfLeaving: 'Successfully completed Elementary Lower Secondary Education (Class 8)'
        };
      }

      // Promote to next class
      const nextClass = classOrder[currentIndex + 1];

      // If promoting Kachi to Class 1, assign auto next G.R. number in Original Register
      if ((s.currentClass === 'Kachi' || s.currentClass === 'Nursery' || s.currentClass === 'ECE') && nextClass === 'Class 1') {
        const assignedGr = String(nextGrForKachi++);
        kachiPromotedCount++;
        return {
          ...s,
          currentClass: nextClass,
          admissionClass: s.admissionClass || 'Class 1',
          grNo: assignedGr,
          remarks: (s.remarks ? s.remarks + ' | ' : '') + `Promoted from Kachi to Class 1 on ${new Date().toISOString().split('T')[0]} (Old Reg: ${s.grNo})`
        };
      }

      return {
        ...s,
        currentClass: nextClass
      };
    });

    onSaveStudents(updated);
    setShowPromotionWizard(false);
    const msg = kachiPromotedCount > 0
      ? `Annual Student Promotion completed successfully!\n\n🎓 ${kachiPromotedCount} Kachi pupils promoted to Class 1 and assigned sequential G.R. Numbers in the Original General Register (starting from #${maxOriginalGr + 1}).`
      : 'Annual Student Promotion completed successfully!';
    alert(msg);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 p-6 rounded-xl shadow-xs">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <GraduationCap className="text-blue-600" size={22} />
            Class Enrollment & Promotion Wizard
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage section allocations, roll number sequences, and automated annual class promotions.
          </p>
        </div>

        <button
          onClick={() => setShowPromotionWizard(true)}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors"
        >
          <Sparkles size={16} />
          <span>Annual Session Promotion Wizard</span>
        </button>
      </div>

      {/* Class Selector Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-2">
        {ALL_CLASSES.map(cls => {
          const count = students.filter(s => s.currentClass === cls && s.status === 'Active').length;
          const isSelected = selectedClass === cls;
          return (
            <button
              key={cls}
              onClick={() => setSelectedClass(cls)}
              className={`p-3 rounded-xl border text-center transition-all ${
                isSelected
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs font-bold'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <p className="text-xs font-semibold">{cls}</p>
              <p className={`text-base font-bold mt-0.5 ${isSelected ? 'text-white' : 'text-blue-600'}`}>
                {count}
              </p>
              <p className={`text-[9px] ${isSelected ? 'text-blue-100' : 'text-slate-400'}`}>Pupils</p>
            </button>
          );
        })}
      </div>

      {/* Class Roster Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <span>{selectedClass} Enrollment Roster</span>
              <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono font-semibold">
                {classStudents.length} Active Students
              </span>
            </h3>
          </div>
          <span className="text-xs text-slate-500 font-medium">Academic Year: {settings.currentAcademicYear}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 font-semibold">
              <tr>
                <th className="py-3 px-3.5">Roll No.</th>
                <th className="py-3 px-3">GR No.</th>
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Father Name</th>
                <th className="py-3 px-3">Section</th>
                <th className="py-3 px-3">Gender</th>
                <th className="py-3 px-3">B-Form / Mobile</th>
                <th className="py-3 px-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-slate-400">
                    No active students enrolled in {selectedClass}. Use Student Directory or New Admission to register pupils.
                  </td>
                </tr>
              ) : (
                classStudents.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-3.5">
                      <input
                        type="number"
                        min="1"
                        value={student.rollNo}
                        onChange={(e) => handleUpdateStudentClassInfo(student.id, { rollNo: parseInt(e.target.value, 10) || 1 })}
                        className="w-16 bg-white border border-slate-300 text-blue-600 font-mono font-bold rounded-lg px-2 py-1 text-xs text-center focus:ring-2 focus:ring-blue-500"
                      />
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-slate-900">
                      GR-{student.grNo}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {student.name}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {student.fatherName}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={student.section}
                        onChange={(e) => handleUpdateStudentClassInfo(student.id, { section: e.target.value as Section })}
                        className="bg-white border border-slate-300 text-slate-800 text-xs rounded-lg px-2 py-1 font-medium focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="A">Section A</option>
                        <option value="B">Section B</option>
                        <option value="C">Section C</option>
                        <option value="General">General</option>
                      </select>
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {student.gender}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                      <div>{student.bFormNo || '—'}</div>
                      <div className="text-[10px] text-slate-400">{student.guardianPhone}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-[10px] px-2 py-0.5 rounded bg-green-100 text-green-700 font-bold">
                        Enrolled
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Promotion Wizard Modal */}
      {showPromotionWizard && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 shadow-2xl space-y-4 text-slate-900">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Sparkles className="text-blue-600" size={18} />
                Annual Session Promotion Wizard
              </h3>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 space-y-2">
              <p className="font-bold flex items-center gap-1.5 text-blue-950 text-sm">
                <AlertTriangle size={16} className="text-amber-500 shrink-0" />
                Automatic Batch Promotion Rules:
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-700">
                <li>Class 8 students will graduate and be marked as <strong>Passed Out</strong>.</li>
                <li>Class 7 students will be promoted to <strong>Class 8</strong>.</li>
                <li>Class 6 to Class 7, Class 5 to Class 6, Class 4 to Class 5, etc.</li>
                <li>Kachi class students will be promoted to <strong>Class 1</strong>.</li>
              </ul>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                New Target Academic Session:
              </label>
              <input
                type="text"
                value={promotionTargetYear}
                onChange={(e) => setPromotionTargetYear(e.target.value)}
                placeholder="2026-2027"
                className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 text-xs font-mono font-bold focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
              <button
                onClick={() => setShowPromotionWizard(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteAnnualPromotion}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs flex items-center gap-2 transition-colors"
              >
                <CheckCircle2 size={16} />
                <span>Confirm & Promote All Classes</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
