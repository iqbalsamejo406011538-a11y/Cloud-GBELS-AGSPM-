import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Printer,
  Bell,
  Menu,
  X,
  Calendar,
  RefreshCw,
  QrCode,
  Globe,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  SlidersHorizontal,
  LogOut,
  Share2,
  Cloud,
  CloudOff,
  Loader2
} from 'lucide-react';
import {
  AppUser,
  AttendanceRecord,
  InstitutionalSettings,
  LeaveRequest,
  NavigationTab,
  Student,
  Teacher,
  TeacherAttendance
} from '../types';
import { triggerPrint } from '../lib/utils';
import { SchoolLogo } from './SchoolLogo';
import {
  computePendingNotifications,
  getWorkingHoursStatus
} from '../lib/notifications';
import { HOLIDAYS_UPDATED_EVENT } from '../lib/holidays';
import { PWAInstallButton } from './PWAInstallButton';
import { runBidirectionalSync, useCloudSyncStatus } from '../lib/firestoreSync';
import { getRoleDisplayLabel, isAdminRole } from '../lib/cloudRbac';

interface HeaderProps {
  settings: InstitutionalSettings;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  onQuickSearch: (query: string) => void;
  onOpenQRAttendance?: () => void;
  students?: Student[];
  teachers?: Teacher[];
  attendance?: AttendanceRecord[];
  teacherAttendance?: TeacherAttendance[];
  leaves?: LeaveRequest[];
  onSaveSettings?: (settings: InstitutionalSettings) => void;
  currentUser?: AppUser | null;
  onSignOut?: () => void;
  onOpenShareModal?: (section?: 'share' | 'apk') => void;
  onRefreshApp?: () => Promise<void>;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  setActiveTab,
  mobileMenuOpen,
  setMobileMenuOpen,
  onQuickSearch,
  onOpenQRAttendance,
  students = [],
  teachers = [],
  attendance = [],
  teacherAttendance = [],
  leaves = [],
  onSaveSettings,
  currentUser,
  onSignOut,
  onOpenShareModal,
  onRefreshApp
}) => {
  const [searchValue, setSearchValue] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [editingHours, setEditingHours] = useState(false);
  const [startDraft, setStartDraft] = useState(settings.workingStartTime || '08:00');
  const [endDraft, setEndDraft] = useState(settings.workingEndTime || '14:00');
  const [savedToast, setSavedToast] = useState(false);
  const [isRefreshingApp, setIsRefreshingApp] = useState(false);
  const [tick, setTick] = useState(0);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const cloudSync = useCloudSyncStatus();

  useEffect(() => {
    setStartDraft(settings.workingStartTime || '08:00');
    setEndDraft(settings.workingEndTime || '14:00');
  }, [settings.workingStartTime, settings.workingEndTime]);

  // Refresh time-sensitive working hours & pending attendance checks every 60s and when holidays update
  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    const interval = window.setInterval(bump, 60000);
    window.addEventListener(HOLIDAYS_UPDATED_EVENT, bump);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener(HOLIDAYS_UPDATED_EVENT, bump);
    };
  }, []);

  // Close popover when clicking outside
  useEffect(() => {
    if (!showNotifications) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showNotifications]);

  const workingStatus = useMemo(
    () => getWorkingHoursStatus(settings, new Date()),
    [settings, tick]
  );

  const pendingNotifications = useMemo(
    () =>
      computePendingNotifications({
        students,
        teachers,
        attendance,
        teacherAttendance,
        leaves,
        settings,
        now: new Date(),
        lookbackDays: 7
      }),
    [students, teachers, attendance, teacherAttendance, leaves, settings, tick]
  );

  const pendingCount = pendingNotifications.length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchValue.trim()) {
      onQuickSearch(searchValue.trim());
      setActiveTab('search_print');
    }
  };

  const currentDate = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const handleHardRefresh = async () => {
    if (isRefreshingApp) return;
    if (onRefreshApp) {
      setIsRefreshingApp(true);
      try {
        await onRefreshApp();
      } finally {
        setIsRefreshingApp(false);
      }
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then(registrations =>
          Promise.allSettled(registrations.map(registration => registration.update()))
        )
        .finally(() => {
          window.location.reload();
        });
    } else {
      window.location.reload();
    }
  };

  const handleSaveWorkingTime = () => {
    if (!onSaveSettings) return;
    onSaveSettings({
      ...settings,
      workingStartTime: startDraft || '08:00',
      workingEndTime: endDraft || '14:00'
    });
    setEditingHours(false);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2500);
  };

  const handleNavigateAction = (tab: NavigationTab) => {
    setActiveTab(tab);
    setShowNotifications(false);
  };

  return (
    <header className="no-print sticky top-0 z-30 h-16 bg-white border-b border-slate-200 text-slate-900 px-4 lg:px-8 flex items-center justify-between transition-all shadow-2xs">
      <div className="flex items-center justify-between gap-4 w-full">
        {/* Left: Mobile Toggle & School Branding */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors border border-slate-200"
            title="Toggle Navigation"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          <div
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-3 cursor-pointer group"
          >
            <SchoolLogo
              size={36}
              schoolNameText={settings.schoolName}
              semisCodeText={`SEMIS CODE: ${settings.semisCode}`}
              colorTheme={settings.logoColorTheme}
            />
            <div className="hidden sm:block">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm md:text-base tracking-tight text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1">
                  {settings.shortName || 'GBELS AGSPM'}
                </span>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold">
                  SEMIS: {settings.semisCode}
                </span>
              </div>
              <p className="text-xs text-slate-500 line-clamp-1 font-normal">
                {settings.schoolName}
              </p>
            </div>
          </div>
        </div>

        {/* Center: Universal Quick Finder */}
        <div className="flex-1 max-w-md hidden md:block">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              type="text"
              value={searchValue}
              onChange={e => setSearchValue(e.target.value)}
              placeholder="Search students, teachers, marks, or records..."
              className="w-full bg-slate-100 hover:bg-slate-50/80 focus:bg-white border border-slate-200 text-slate-800 text-xs rounded-lg pl-9 pr-18 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all placeholder:text-slate-400"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded-md transition-colors shadow-2xs"
            >
              Search
            </button>
          </form>
        </div>

        {/* Right: Actions & Profile */}
        <div className="flex items-center gap-2.5">
          {/* Academic Session */}
          <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-600 font-medium">
            <Calendar size={14} className="text-blue-600" />
            <span>
              Session: <strong className="text-slate-900 font-mono">{settings.currentAcademicYear}</strong>
            </span>
          </div>

          {/* Live Cloud Sync Indicator & Manual Two-Way Sync Button */}
          <div className="hidden sm:flex items-center gap-1">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                cloudSync.status === 'syncing'
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : cloudSync.status === 'error' || (cloudSync.moduleErrorCount || 0) > 0
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : cloudSync.status === 'offline' || cloudSync.status === 'pending' || (cloudSync.pendingUploadCount || 0) > 0
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : cloudSync.status === 'synced' && cloudSync.lastSyncedAt
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
              title={[
                cloudSync.status === 'syncing' && cloudSync.syncProgress
                  ? `${cloudSync.syncProgress.stage} (${cloudSync.syncProgress.percent}%)`
                  : '',
                cloudSync.lastError ||
                  (cloudSync.lastSyncedAt
                    ? `Last Synced: ${new Date(cloudSync.lastSyncedAt).toLocaleString()}`
                    : 'Cloud Database Sync Status'),
                cloudSync.mirrorRecordCount !== undefined
                  ? `Offline Mirror: ${cloudSync.mirrorRecordCount} records saved in IndexedDB`
                  : '',
                (cloudSync.pendingUploadCount || 0) > 0
                  ? `Pending Offline Uploads: ${cloudSync.pendingUploadCount}`
                  : '',
                (cloudSync.moduleErrorCount || 0) > 0
                  ? `Module Errors: ${cloudSync.moduleErrorCount}`
                  : '',
                cloudSync.lastSyncSummary || '',
              ]
                .filter(Boolean)
                .join(' • ')}
            >
              {cloudSync.status === 'syncing' ? (
                <Loader2 size={13} className="animate-spin shrink-0" />
              ) : cloudSync.status === 'offline' ? (
                <CloudOff size={13} className="shrink-0" />
              ) : cloudSync.status === 'error' || (cloudSync.moduleErrorCount || 0) > 0 ? (
                <AlertTriangle size={13} className="shrink-0" />
              ) : (
                <Cloud size={13} className="shrink-0" />
              )}
              <span className="hidden xl:inline">
                {cloudSync.status === 'syncing'
                  ? cloudSync.syncProgress
                    ? `Syncing ${cloudSync.syncProgress.percent}%`
                    : 'Syncing'
                  : cloudSync.status === 'offline'
                  ? `Offline (${cloudSync.mirrorRecordCount ?? 0})`
                  : cloudSync.status === 'error' || (cloudSync.moduleErrorCount || 0) > 0
                  ? 'Sync Error'
                  : (cloudSync.pendingUploadCount || 0) > 0
                  ? `${cloudSync.pendingUploadCount} Queued`
                  : cloudSync.status === 'synced' && cloudSync.lastSyncedAt
                  ? 'Cloud Synced'
                  : 'Not Synced'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                runBidirectionalSync({ isManual: true, reason: 'manual' }).catch(() => {});
              }}
              disabled={cloudSync.status === 'syncing' || cloudSync.status === 'offline'}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              title={
                cloudSync.status === 'offline'
                  ? `Offline Mode — ${cloudSync.mirrorRecordCount ?? 0} synced records available locally`
                  : cloudSync.status === 'syncing' && cloudSync.syncProgress
                  ? `${cloudSync.syncProgress.stage} (${cloudSync.syncProgress.percent}%)`
                  : cloudSync.lastSyncedAt
                  ? `Sync Now / Refresh Cloud Data (Last synced: ${new Date(cloudSync.lastSyncedAt).toLocaleTimeString()})`
                  : 'Sync Now / Refresh Cloud Data (Upload local edits & download updates)'
              }
            >
              <RefreshCw
                size={12}
                className={cloudSync.status === 'syncing' || cloudSync.isManualSyncing ? 'animate-spin' : ''}
              />
              <span className="hidden lg:inline">
                {cloudSync.status === 'syncing' || cloudSync.isManualSyncing
                  ? cloudSync.syncProgress
                    ? `${cloudSync.syncProgress.percent}%`
                    : 'Syncing...'
                  : 'Sync Now'}
              </span>
              {(cloudSync.pendingUploadCount || 0) > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[9px] font-black tabular-nums">
                  {cloudSync.pendingUploadCount}
                </span>
              )}
            </button>
          </div>

          {/* Google & Web Hub Quick Button */}
          <button
            onClick={() => setActiveTab('google_hub')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold shadow-2xs transition-colors cursor-pointer"
            title="Open Google & Web Hub Dashboard"
          >
            <Globe size={14} className="text-blue-600" />
            <span className="hidden md:inline">Google Hub</span>
          </button>

          {/* Quick Offline QR Attendance Scanner Button */}
          {onOpenQRAttendance && (
            <button
              onClick={onOpenQRAttendance}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-700 text-xs font-bold shadow-xs transition-colors cursor-pointer"
              title="Open Offline QR ID Card Attendance Scanner (حاضري اسڪينر)"
            >
              <QrCode size={14} />
              <span className="hidden lg:inline">QR Attendance</span>
            </button>
          )}

          {/* QR & Barcode Quick Scanner Button */}
          <button
            onClick={() => setActiveTab('qr_barcode_studio')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold shadow-2xs transition-colors cursor-pointer"
            title="Open QR & Barcode Studio"
          >
            <QrCode size={14} className="text-emerald-600" />
            <span className="hidden md:inline">QR / Barcode</span>
          </button>

          {/* Refresh App Button */}
          <button
            type="button"
            onClick={handleHardRefresh}
            disabled={isRefreshingApp}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 text-indigo-700 border border-indigo-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            title="Refresh App from IndexedDB Vault & Sync Cloud Updates"
          >
            <RefreshCw size={14} className={`text-indigo-600 ${isRefreshingApp ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isRefreshingApp ? 'Refreshing...' : 'Refresh App'}</span>
          </button>

          {/* Print Trigger Button */}
          <button
            onClick={() => triggerPrint()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors"
            title="Print Current Screen"
          >
            <Printer size={14} className="text-slate-500" />
            <span className="hidden sm:inline">Print</span>
          </button>

          {/* Share App & Login on Another Device */}
          {onOpenShareModal && (
            <button
              type="button"
              onClick={() => onOpenShareModal('share')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Share App to another phone & sign in, or get Android APK"
            >
              <Share2 size={14} />
              <span className="hidden sm:inline">Share</span>
            </button>
          )}

          {/* Install Mobile App (PWA) Button — auto-hides once installed */}
          <PWAInstallButton compact />

          {/* Pending-Work Notification Button */}
          <div className="relative" ref={notifContainerRef}>
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className={`p-2 rounded-lg border transition-colors relative cursor-pointer ${
                pendingCount > 0
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200'
              }`}
              title={
                pendingCount > 0
                  ? `${pendingCount} Pending School Task(s)`
                  : 'All School Tasks Completed'
              }
            >
              <Bell size={16} />
              {pendingCount > 0 ? (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black tabular-nums flex items-center justify-center shadow-xs">
                  {pendingCount > 9 ? '9+' : pendingCount}
                </span>
              ) : (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500" />
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-96 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-2xl shadow-xl p-4 text-xs z-50 text-slate-900">
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Bell size={15} className={pendingCount > 0 ? 'text-rose-600' : 'text-emerald-600'} />
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">
                        Pending School Tasks & Alerts
                      </h4>
                      <p className="text-[10px] text-slate-500">{currentDate}</p>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold tabular-nums ${
                      pendingCount > 0
                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    {pendingCount > 0 ? `${pendingCount} Pending` : 'All Clear'}
                  </span>
                </div>

                {/* School Working Time Card */}
                <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock size={14} className="text-blue-600 shrink-0" />
                      <div>
                        <p className="font-bold text-slate-800 text-[11px]">
                          School Working Time
                        </p>
                        <p className="text-[11px] font-mono font-bold text-blue-700 tabular-nums">
                          {workingStatus.startLabel} – {workingStatus.endLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          workingStatus.isWithinWorkingHours
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : workingStatus.isTodayWorkingDay
                              ? 'bg-slate-200 text-slate-700 border-slate-300'
                              : 'bg-amber-100 text-amber-800 border-amber-200'
                        }`}
                      >
                        {workingStatus.isWithinWorkingHours
                          ? 'Open Now'
                          : workingStatus.isTodayWorkingDay
                            ? 'Outside Hours'
                            : 'Holiday'}
                      </span>

                      {onSaveSettings && (
                        <button
                          type="button"
                          onClick={() => setEditingHours(!editingHours)}
                          className="p-1.5 rounded-lg bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-200 transition-colors cursor-pointer"
                          title="Set School Working Time"
                        >
                          <SlidersHorizontal size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {savedToast && (
                    <p className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                      Working hours saved ({workingStatus.startLabel} – {workingStatus.endLabel})
                    </p>
                  )}

                  {editingHours && onSaveSettings && (
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                            Opening Time
                          </label>
                          <input
                            type="time"
                            value={startDraft}
                            onChange={e => setStartDraft(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-bold text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                            Closing Time
                          </label>
                          <input
                            type="time"
                            value={endDraft}
                            onChange={e => setEndDraft(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-bold text-slate-900"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setStartDraft('08:00');
                            setEndDraft('14:00');
                          }}
                          className="text-[10px] font-semibold text-blue-600 hover:underline cursor-pointer"
                        >
                          Reset 8 AM – 2 PM
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingHours(false)}
                            className="px-2.5 py-1 rounded-md border border-slate-200 text-slate-600 font-semibold hover:bg-slate-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveWorkingTime}
                            className="px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                          >
                            Save Time
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Pending Tasks List */}
                <div className="mt-3 max-h-72 overflow-y-auto space-y-2 pr-0.5">
                  {pendingCount === 0 ? (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-1">
                      <CheckCircle2 size={24} className="text-emerald-600 mx-auto" />
                      <p className="font-bold text-emerald-900 text-xs">
                        All School Work Complete
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Attendance registers and pending requests are up to date for all recent working days.
                      </p>
                    </div>
                  ) : (
                    pendingNotifications.map(item => {
                      const isUrgent = item.severity === 'urgent';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigateAction(item.actionTab)}
                          className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer group ${
                            isUrgent
                              ? 'bg-rose-50/80 hover:bg-rose-100/70 border-rose-200'
                              : 'bg-amber-50/70 hover:bg-amber-100/60 border-amber-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2">
                              <AlertTriangle
                                size={14}
                                className={`mt-0.5 shrink-0 ${
                                  isUrgent ? 'text-rose-600' : 'text-amber-600'
                                }`}
                              />
                              <div>
                                <p className="font-bold text-slate-900 text-[11px] leading-snug">
                                  {item.title}
                                </p>
                                <p className="text-[10.5px] text-slate-600 mt-0.5 leading-snug">
                                  {item.description}
                                </p>
                              </div>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center justify-between pt-1.5 border-t border-black/5">
                            {item.countLabel && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded tabular-nums ${
                                  isUrgent
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-amber-600 text-white'
                                }`}
                              >
                                {item.countLabel}
                              </span>
                            )}
                            <span className="ml-auto inline-flex items-center gap-1 text-[10.5px] font-bold text-blue-700 group-hover:translate-x-0.5 transition-transform">
                              {item.actionLabel} <ArrowRight size={11} />
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Signed-In User & Sign Out Controls */}
          <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="flex items-center gap-2.5 cursor-pointer group text-left"
              title="Account & School Settings"
            >
              <div className="text-right hidden sm:block max-w-[140px]">
                <p className="text-xs font-semibold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                  {currentUser?.name || settings.headmasterName}
                </p>
                <p className="text-[10px] text-slate-500 truncate">
                  {currentUser
                    ? currentUser.displayRoleLabel || getRoleDisplayLabel(currentUser.role)
                    : settings.headmasterDesignation || 'Headmaster'}
                </p>
              </div>
              <div
                className={`w-9 h-9 rounded-full border flex items-center justify-center font-bold text-xs shadow-2xs transition-colors shrink-0 ${
                  isAdminRole(currentUser?.role)
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 group-hover:bg-emerald-100'
                    : 'bg-blue-50 border-blue-200 text-blue-700 group-hover:bg-blue-100'
                }`}
              >
                {(currentUser?.name || settings.headmasterName || 'U')
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map(w => w[0]?.toUpperCase())
                  .join('') || 'U'}
              </div>
            </button>

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                title="Sign Out"
              >
                <LogOut size={14} />
                <span className="hidden lg:inline">Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
