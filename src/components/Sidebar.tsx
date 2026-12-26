import React from 'react';
import {
  LayoutDashboard,
  Users,
  BookOpenCheck,
  GraduationCap,
  CalendarCheck2,
  Briefcase,
  Clock,
  CalendarDays,
  FileSpreadsheet,
  Award,
  FileText,
  HelpCircle,
  ScanLine,
  Stamp,
  Send,
  BarChart3,
  Search,
  UploadCloud,
  Settings,
  X,
  Camera,
  Sparkles,
  Ticket,
  Library,
  PenTool,
  QrCode,
  Globe,
  Palette,
  Calculator,
  Cloud,
  MessageSquareText,
  LogOut,
  ShieldCheck,
  Share2,
  Smartphone
} from 'lucide-react';
import { AppUser } from '../types';
import { getRoleDisplayLabel, isAdminRole } from '../lib/cloudRbac';
import { useCloudSyncStatus } from '../lib/firestoreSync';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  counts: {
    students: number;
    teachers: number;
    certificates: number;
    outward: number;
    questions: number;
    archive: number;
    pendingSms?: number;
  };
  currentUser?: AppUser | null;
  onSignOut?: () => void;
  onOpenShareModal?: (section?: 'share' | 'apk') => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  mobileOpen,
  setMobileOpen,
  counts,
  currentUser,
  onSignOut,
  onOpenShareModal
}) => {
  const cloudSync = useCloudSyncStatus();
  const navSections = [
    {
      group: "ACADEMIC & STUDENTS",
      color: "text-blue-300",
      items: [
        { id: 'dashboard', label: 'Dashboard & Overview', icon: LayoutDashboard, textColor: 'text-cyan-300' },
        { id: 'students', label: 'Student Directory', icon: Users, badge: counts.students, textColor: 'text-emerald-300' },
        { id: 'textbook_register', label: 'Free Textbooks & Materials', icon: Library, highlight: true, textColor: 'text-amber-200' },
        { id: 'photo-studio', label: 'Photo Studio & BG Remove', icon: Camera, highlight: true, textColor: 'text-amber-300' },
        { id: 'general_register', label: 'General Register (G.R.)', icon: BookOpenCheck, textColor: 'text-purple-300' },
        { id: 'kachi_register', label: 'Kachi Register (ڪچي درجو)', icon: Sparkles, highlight: true, textColor: 'text-amber-300' },
        { id: 'timetable_management', label: 'School Timetable', icon: CalendarDays, highlight: true, textColor: 'text-rose-300' },
        { id: 'school_calendar', label: 'School Calendar & Holidays', icon: CalendarDays, highlight: true, textColor: 'text-amber-300' },
        { id: 'class_enrollment', label: 'Enrollment & Promotion', icon: GraduationCap, textColor: 'text-indigo-300' },
        { id: 'attendance', label: 'Student Attendance', icon: CalendarCheck2, textColor: 'text-teal-300' }
      ]
    },
    {
      group: "FACULTY & STAFF",
      color: "text-emerald-300",
      items: [
        { id: 'teachers', label: 'Staff Directory', icon: Briefcase, badge: counts.teachers, textColor: 'text-sky-300' },
        { id: 'teacher_attendance', label: 'Staff Attendance & Time', icon: Clock, textColor: 'text-orange-300' },
        { id: 'leave_management', label: 'Leave Management', icon: CalendarDays, textColor: 'text-lime-300' }
      ]
    },
    {
      group: "EXAMINATION & EVALUATION",
      color: "text-purple-300",
      items: [
        { id: 'mcq_marksheet', label: 'MCQ Tests & Marks Sheet', icon: FileSpreadsheet, highlight: true, textColor: 'text-cyan-300' },
        { id: 'exams_marks', label: 'Marks Entry & Results', icon: FileSpreadsheet, textColor: 'text-fuchsia-300' },
        { id: 'annual_result_sheet', label: 'Annual Result Gazette (PDF)', icon: Award, highlight: true, textColor: 'text-amber-300' },
        { id: 'results', label: 'Tabulation & Gazette', icon: Award, textColor: 'text-violet-300' },
        { id: 'progress_reports', label: 'Progress Reports (Cards)', icon: FileText, textColor: 'text-pink-300' },
        { id: 'exam_slips', label: 'Exam Roll No Slips', icon: Ticket, highlight: true, textColor: 'text-yellow-300' },
        { id: 'ai_book_scanner', label: 'AI Book & PDF Auto MCQs', icon: Sparkles, highlight: true, textColor: 'text-cyan-200' },
        { id: 'paper_generator', label: 'Exam Paper Generator', icon: FileText, highlight: true, textColor: 'text-emerald-200' },
        { id: 'question_bank', label: 'Question Bank', icon: HelpCircle, badge: counts.questions, textColor: 'text-amber-200' },
        { id: 'omr_scanner', label: 'OMR & MCQ Scanner', icon: ScanLine, highlight: true, textColor: 'text-purple-200' },
        { id: 'qr_barcode_studio', label: 'QR & Barcode Studio', icon: QrCode, highlight: true, textColor: 'text-emerald-300' }
      ]
    },
    {
      group: "OFFICIAL & RECORDS",
      color: "text-amber-300",
      items: [
        { id: 'certificates', label: 'Certificate Center', icon: Stamp, badge: counts.certificates, textColor: 'text-rose-200' },
        { id: 'sms_center', label: 'Parent Sindhi SMS', icon: MessageSquareText, badge: counts.pendingSms && counts.pendingSms > 0 ? counts.pendingSms : undefined, highlight: true, textColor: 'text-emerald-300' },
        { id: 'google_hub', label: 'Google & Web Link Hub', icon: Globe, highlight: true, textColor: 'text-blue-300' },
        { id: 'poster_maker', label: 'Poster & Banner Studio', icon: Palette, highlight: true, textColor: 'text-pink-300' },
        { id: 'signature_stamp_studio', label: 'Signature & Stamp Studio', icon: PenTool, highlight: true, textColor: 'text-amber-200' },
        { id: 'hm_office_letters', label: 'HM Letter/Memo Maker', icon: FileText, highlight: true, textColor: 'text-indigo-200' },
        { id: 'school_estimates', label: 'School Requirements Estimate', icon: Calculator, highlight: true, textColor: 'text-emerald-300' },
        { id: 'digital_archive', label: 'Digital Archive Vault', icon: Library, badge: counts.archive, highlight: true, textColor: 'text-teal-200' },
        { id: 'bisp_slip', label: 'BISP Verification Slips', icon: Stamp, highlight: true, textColor: 'text-sky-200' },
        { id: 'outward_register', label: 'Outward Register (Dak)', icon: Send, badge: counts.outward, textColor: 'text-orange-200' },
        { id: 'reports_analytics', label: 'Reports & Analytics', icon: BarChart3, textColor: 'text-lime-200' },
        { id: 'search_print', label: 'Quick Print & Search', icon: Search, textColor: 'text-fuchsia-200' }
      ]
    },
    {
      group: "SYSTEM & BACKUP",
      color: "text-cyan-300",
      items: [
        { id: 'data_import', label: 'Data Import & CSV', icon: UploadCloud, textColor: 'text-violet-200' },
        { id: 'google_drive_backup', label: 'Google Drive Backup', icon: Cloud, highlight: true, textColor: 'text-sky-200' },
        { id: 'settings', label: 'Settings & Backup', icon: Settings, textColor: 'text-yellow-200' }
      ]
    }
  ];

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    if (mobileOpen) {
      setMobileOpen(false);
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-40 lg:hidden modal-backdrop"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed lg:sticky top-0 lg:top-[64px] left-0 h-screen lg:h-[calc(100vh-64px)] w-70 bg-slate-950 border-r border-slate-800/80 z-40 flex flex-col shrink-0 transition-transform duration-300 ease-in-out shadow-2xl ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Mobile Header Inside Drawer */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800 lg:hidden bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-amber-200 font-bold text-sm shadow-md">
              GB
            </div>
            <span className="font-bold text-sm text-cyan-200 tracking-tight">GBELS AGSPM</span>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-cyan-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Nav Items */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 space-y-6">
          {navSections.map((section, idx) => (
            <div key={idx} className="space-y-1.5">
              <h3 className={`px-3 text-[10px] font-extrabold uppercase tracking-widest ${section.color} opacity-95 flex items-center gap-1.5`}>
                <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                {section.group}
              </h3>
              <div className="space-y-1 mt-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectTab(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold tracking-wide transition-all group relative overflow-hidden ${
                        isActive
                          ? 'bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-amber-200 shadow-md active:translate-y-0.5 border-2 border-cyan-400 ring-2 ring-cyan-400/30'
                          : 'bg-slate-900/90 text-slate-200 hover:bg-slate-850 hover:text-white border-2 border-slate-700/80 hover:border-cyan-400 shadow-xs active:translate-y-0.5'
                      }`}
                    >
                      {/* Active indicator left bar */}
                      {isActive && (
                        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-amber-400 rounded-r shadow-sm" />
                      )}

                      <div className="flex items-center gap-3 truncate pl-1">
                        <div className={`p-1.5 rounded-lg border transition-colors ${
                          isActive 
                            ? 'bg-amber-400/20 text-amber-300 border-amber-400/40 shadow-xs' 
                            : (item as any).highlight 
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 group-hover:bg-amber-500/25 group-hover:border-amber-400/50' 
                              : 'bg-slate-950 text-slate-300 border-slate-800 group-hover:bg-slate-900 group-hover:border-slate-700'
                        }`}>
                          <Icon size={16} className="shrink-0" />
                        </div>
                        <span className={`truncate font-extrabold ${isActive ? 'text-amber-200' : item.textColor}`}>
                          {item.label.toUpperCase()}
                        </span>
                      </div>

                      {item.badge !== undefined && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold border transition-all ${
                            isActive
                              ? 'bg-amber-400/25 text-amber-200 border-amber-400/40'
                              : 'bg-slate-950 text-amber-300 border-slate-800 group-hover:border-slate-700 group-hover:bg-slate-900'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Institutional Footer & Signed-In Account */}
        <div className="p-3.5 mt-auto border-t border-slate-800 bg-slate-950/90 space-y-2.5">
          {currentUser && (
            <div className="bg-slate-900 rounded-xl p-2.5 border border-slate-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{currentUser.name}</p>
                <p className="text-[10.5px] text-slate-400 truncate flex items-center gap-1">
                  <ShieldCheck size={11} className={isAdminRole(currentUser.role) ? 'text-emerald-400 shrink-0' : 'text-sky-400 shrink-0'} />
                  <span>
                    {currentUser.displayRoleLabel || getRoleDisplayLabel(currentUser.role)}
                  </span>
                </p>
              </div>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-rose-600/20 text-slate-300 hover:text-rose-300 border border-slate-700 transition-colors cursor-pointer shrink-0"
                  title="Sign Out"
                >
                  <LogOut size={14} />
                </button>
              )}
            </div>
          )}

          {onOpenShareModal && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onOpenShareModal('share')}
                className="py-1.5 px-2.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 text-blue-200 border border-blue-500/30 text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Share2 size={12} />
                <span>Share Login</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenShareModal('apk')}
                className="py-1.5 px-2.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 border border-emerald-500/30 text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Smartphone size={12} />
                <span>Android APK</span>
              </button>
            </div>
          )}

          <div className="px-1 flex items-center justify-between text-[10px] text-slate-400">
            <span>Govt. of Sindh Education Dept.</span>
            <span className={cloudSync.status === 'offline' ? 'text-amber-300 font-semibold' : cloudSync.status === 'error' ? 'text-rose-300 font-semibold' : 'text-emerald-300 font-semibold'}>
              {cloudSync.status === 'offline' ? 'Offline Cache' : cloudSync.status === 'syncing' ? 'Syncing...' : cloudSync.status === 'error' ? 'Sync Notice' : 'Cloud Sync'}
            </span>
          </div>
        </div>
      </aside>
    </>
  );
};

