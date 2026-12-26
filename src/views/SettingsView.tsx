import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Settings,
  Building,
  Save,
  Download,
  Upload,
  RotateCcw,
  BookOpen,
  Plus,
  Trash2,
  CheckCircle2,
  ShieldAlert,
  MapPin,
  Sparkles,
  Map as MapIcon,
  Globe,
  Printer,
  ExternalLink,
  Database,
  Users,
  GraduationCap,
  Award,
  Loader2,
  HardDrive,
  FileCheck,
  Check,
  FileText,
  Sliders,
  Type,
  Maximize2,
  Bold,
  Camera,
  Image as ImageIcon,
  Clock,
  Share2,
  Copy,
  ShieldCheck,
  UserCheck,
  Cloud,
  RefreshCw,
  UserPlus,
  Power,
  Edit3,
  Lock,
  CheckSquare,
  Square,
  AlertCircle
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AppUser,
  InstitutionalSettings,
  SubjectItem,
  StudentClass,
  LogoColorTheme,
  UserRole,
  StaffAccountRecord,
  StaffPermissions
} from '../types';
import { ALL_CLASSES, triggerPrint } from '../lib/utils';
import { formatTime12h } from '../lib/notifications';
import { StorageService } from '../lib/storage';
import { savePermanentRecord } from '../lib/indexedDBStorage';
import { isAbortError, type BackupProgress } from '../lib/backupCodec';
import { SchoolMapPicker } from '../components/SchoolMapPicker';
import { SchoolHeader } from '../components/SchoolHeader';
import { SchoolLogo, LOGO_THEMES } from '../components/SchoolLogo';
import { CertificateGoldSeal } from '../components/CertificateGoldSeal';
import { GoogleDriveBackupCard } from '../components/GoogleDriveBackupCard';
import { SCHOOL_GEOFENCE_RADIUS_FEET, SCHOOL_LOCATION_UPDATED_EVENT } from '../lib/geofence';
import { getStoredUsers, hydrateUsersFromVaultAsync, updateAppUserRole } from '../lib/auth';
import {
  DEFAULT_TEACHER_PERMISSIONS,
  DEFAULT_TEACHER_SLOT_PRESETS,
  PERMISSION_LABELS,
  getRoleDisplayLabel,
  isAdminRole,
  resolveEffectivePermissions
} from '../lib/cloudRbac';
import {
  CLOUD_SYNC_COMPLETED_EVENT,
  CloudBackupSnapshotMeta,
  createCloudBackupSnapshot,
  deleteCloudBackupSnapshot,
  deleteCloudStaffAccount,
  getAutoSyncIntervalMs,
  getCloudCollectionCounts,
  getDetailedSyncDiagnostics,
  listCloudBackupSnapshots,
  listCloudStaffAccounts,
  restoreCloudBackupSnapshot,
  runBidirectionalSync,
  saveCloudStaffAccount,
  setAutoSyncIntervalMs,
  useCloudSyncStatus,
} from '../lib/firestoreSync';
import {
  CloudMigrationReport,
  LocalDataSummary,
  getCloudMigrationStatus,
  inspectLocalDataSummaryAsync,
  migrateAllLocalDataToCloud
} from '../lib/firestoreMigration';

interface SettingsViewProps {
  settings: InstitutionalSettings;
  onSaveSettings: (settings: InstitutionalSettings) => void;
  subjects: SubjectItem[];
  onSaveSubjects: (subjects: SubjectItem[]) => void;
  onResetAllData: () => void;
  initialTab?: 'profile' | 'subjects' | 'location' | 'backup' | 'users';
  currentUser?: AppUser | null;
  onCurrentUserUpdate?: (user: AppUser) => void;
  onOpenShareModal?: (section?: 'share' | 'apk') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  subjects,
  onSaveSubjects,
  onResetAllData,
  initialTab,
  currentUser,
  onCurrentUserUpdate,
  onOpenShareModal
}) => {
  const [formData, setFormData] = useState<InstitutionalSettings>(() => {
    const savedSize = typeof window !== 'undefined' ? localStorage.getItem('gbels_logo_size') : null;
    const savedWeight = typeof window !== 'undefined' ? localStorage.getItem('gbels_logo_font_weight') : null;
    const savedSizeMod = typeof window !== 'undefined' ? localStorage.getItem('gbels_logo_font_size_mod') : null;
    const savedLetterSpacing = typeof window !== 'undefined' ? localStorage.getItem('gbels_logo_letter_spacing') : null;
    const savedTransform = typeof window !== 'undefined' ? localStorage.getItem('gbels_logo_name_transform') : null;
    const savedCustomLogo = typeof window !== 'undefined' ? localStorage.getItem('gbels_custom_logo_url') : null;
    const savedSealMode = typeof window !== 'undefined' ? localStorage.getItem('gbels_gold_seal_logo_mode') : null;

    return {
      ...settings,
      workingStartTime: settings.workingStartTime || '08:00',
      workingEndTime: settings.workingEndTime || '14:00',
      customLogoUrl: settings.customLogoUrl || savedCustomLogo || undefined,
      goldSealLogoMode: settings.goldSealLogoMode || (savedSealMode as any) || 'golden',
      logoSize: settings.logoSize || (savedSize ? parseInt(savedSize, 10) : 80),
      logoFontWeight: settings.logoFontWeight || (savedWeight as any) || 'bold',
      logoFontSizeModifier: settings.logoFontSizeModifier !== undefined ? settings.logoFontSizeModifier : (savedSizeMod ? parseFloat(savedSizeMod) : 0),
      logoLetterSpacingModifier: settings.logoLetterSpacingModifier !== undefined ? settings.logoLetterSpacingModifier : (savedLetterSpacing ? parseFloat(savedLetterSpacing) : 0),
      logoSchoolNameTransform: settings.logoSchoolNameTransform || (savedTransform as any) || 'uppercase'
    };
  });
  const [activeTab, setActiveTab] = useState<'profile' | 'subjects' | 'location' | 'backup' | 'users'>(() => {
    if (typeof window !== 'undefined') {
      const target = sessionStorage.getItem('gbels_settings_target_tab');
      if (target === 'location' || target === 'profile' || target === 'subjects' || target === 'backup' || target === 'users') {
        sessionStorage.removeItem('gbels_settings_target_tab');
        return target;
      }
    }
    return initialTab || 'profile';
  });
  const [registeredUsers, setRegisteredUsers] = useState<AppUser[]>(() => getStoredUsers());
  const [userRoleNotice, setUserRoleNotice] = useState<string | null>(null);

  const isAdmin = isAdminRole(currentUser?.role);
  const canEditSettings = isAdmin || Boolean(currentUser?.permissions?.canEditSettings);

  // Cloud Staff Accounts (Admin & Teacher 1/2/3 RBAC)
  const [cloudStaff, setCloudStaff] = useState<StaffAccountRecord[]>([]);
  const [isLoadingStaff, setIsLoadingStaff] = useState(false);
  const [isSavingStaff, setIsSavingStaff] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [editingStaff, setEditingStaff] = useState<{
    id: string;
    email: string;
    name: string;
    role: Exclude<UserRole, 'user'>;
    displayRoleLabel: string;
    mobileNumber: string;
    cnic: string;
    designation: string;
    isActive: boolean;
    permissions: StaffPermissions;
  } | null>(null);

  // Cloud Migration & Cloud Backup Snapshots
  const [localSummary, setLocalSummary] = useState<LocalDataSummary | null>(null);
  const [cloudCounts, setCloudCounts] = useState<Record<string, number> | null>(null);
  const [migrationStatusInfo, setMigrationStatusInfo] = useState<{
    migrated: boolean;
    migratedAt?: string;
    migratedByEmail?: string;
  } | null>(null);
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationProgress, setMigrationProgress] = useState<{ label: string; percent: number } | null>(null);
  const [migrationReport, setMigrationReport] = useState<CloudMigrationReport | null>(null);
  const [migrationError, setMigrationError] = useState<string | null>(null);
  const [forceOverwriteMigration, setForceOverwriteMigration] = useState(false);

  const [cloudSnapshots, setCloudSnapshots] = useState<CloudBackupSnapshotMeta[]>([]);
  const [isLoadingSnapshots, setIsLoadingSnapshots] = useState(false);
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false);
  const [restoringSnapshotId, setRestoringSnapshotId] = useState<string | null>(null);
  const [snapshotLabelInput, setSnapshotLabelInput] = useState('');
  const [snapshotFeedback, setSnapshotFeedback] = useState<string | null>(null);

  const cloudSyncState = useCloudSyncStatus();
  const [autoSyncIntervalMs, setAutoSyncIntervalState] = useState<number>(() => getAutoSyncIntervalMs());
  const [statsRevision, setStatsRevision] = useState(0);
  const [syncDiagnostics, setSyncDiagnostics] = useState<{
    pendingCount: number;
    mirrorTotal: number;
    cursorCount: number;
    errorCount: number;
    pendingByCollection: Record<string, { count: number; errorCount: number; retryingCount: number; sampleError?: string }>;
    cursors: Record<string, { lastSyncedAtIso?: string; lastError?: string; lastErrorAtIso?: string; lastPushCount?: number; lastPullCount?: number }>;
  } | null>(null);
  const [manualSyncFeedback, setManualSyncFeedback] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<BackupProgress | null>(null);
  const [importProgress, setImportProgress] = useState<BackupProgress | null>(null);
  const [snapshotProgress, setSnapshotProgress] = useState<BackupProgress | null>(null);
  const [backupUiFeedback, setBackupUiFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const migrationAbortRef = useRef<AbortController | null>(null);
  const snapshotAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const importAbortRef = useRef<AbortController | null>(null);
  const lastCloudStatsFetchAtRef = useRef(0);
  const statsDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadCloudStaff = async () => {
    if (!isAdmin) return;
    setIsLoadingStaff(true);
    setStaffError(null);
    try {
      const list = await listCloudStaffAccounts();
      setCloudStaff(list);
    } catch (err: any) {
      setStaffError(err?.message || 'Unable to load cloud staff directory.');
    } finally {
      setIsLoadingStaff(false);
    }
  };

  const loadCloudBackupAndMigrationState = async (forceCloudRefresh = false) => {
    const shouldFetchCloud =
      forceCloudRefresh || Date.now() - lastCloudStatsFetchAtRef.current > 15_000;

    try {
      const [localSum, diag] = await Promise.all([
        inspectLocalDataSummaryAsync(),
        getDetailedSyncDiagnostics().catch(() => null),
      ]);
      setLocalSummary(localSum);
      if (diag) {
        let errorCount = 0;
        const pendingMap = (diag.pendingByCollection || {}) as Record<string, { count: number; errorCount: number; retryingCount: number; sampleError?: string }>;
        const cursorsMap = (diag.cursors || {}) as Record<string, { lastSyncedAtIso?: string; lastError?: string; lastErrorAtIso?: string; lastPushCount?: number; lastPullCount?: number }>;
        for (const p of Object.values(pendingMap)) {
          if (p.errorCount > 0) errorCount++;
        }
        for (const c of Object.values(cursorsMap)) {
          if (c.lastError) errorCount++;
        }
        setSyncDiagnostics({
          pendingCount: diag.pendingMutations.length,
          mirrorTotal: diag.mirrorStats.totalRecords,
          cursorCount: Object.keys(cursorsMap).length,
          errorCount,
          pendingByCollection: pendingMap,
          cursors: cursorsMap,
        });
      }
    } catch {
      // ignore non-fatal local load warnings
    }

    if (!shouldFetchCloud) return;
    lastCloudStatsFetchAtRef.current = Date.now();

    try {
      const [counts, migStatus] = await Promise.all([
        getCloudCollectionCounts(forceCloudRefresh).catch(() => null),
        getCloudMigrationStatus().catch(() => ({ migrated: false })),
      ]);
      if (counts) setCloudCounts(counts);
      setMigrationStatusInfo(migStatus);
    } catch {
      // ignore non-fatal cloud load warnings
    }

    if (isAdmin) {
      setIsLoadingSnapshots(true);
      try {
        const snaps = await listCloudBackupSnapshots();
        setCloudSnapshots(snaps);
      } catch {
        // ignore if rules block non-admin
      } finally {
        setIsLoadingSnapshots(false);
      }
    }
  };

  useEffect(() => {
    hydrateUsersFromVaultAsync().then(setRegisteredUsers).catch(() => {});
    if (activeTab === 'users' && isAdmin) {
      loadCloudStaff();
    }
    if (activeTab === 'backup') {
      loadCloudBackupAndMigrationState(false);
    }
  }, [activeTab, isAdmin]);

  useEffect(() => {
    const onRefreshStats = () => {
      if (statsDebounceTimerRef.current) clearTimeout(statsDebounceTimerRef.current);
      statsDebounceTimerRef.current = setTimeout(() => {
        statsDebounceTimerRef.current = null;
        if (activeTab === 'backup') {
          setStatsRevision(r => r + 1);
          loadCloudBackupAndMigrationState(false);
        }
      }, 500);
    };
    window.addEventListener('gbels_storage_update', onRefreshStats);
    window.addEventListener(CLOUD_SYNC_COMPLETED_EVENT, onRefreshStats);
    return () => {
      if (statsDebounceTimerRef.current) {
        clearTimeout(statsDebounceTimerRef.current);
        statsDebounceTimerRef.current = null;
      }
      window.removeEventListener('gbels_storage_update', onRefreshStats);
      window.removeEventListener(CLOUD_SYNC_COMPLETED_EVENT, onRefreshStats);
    };
  }, [activeTab, isAdmin]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const target = sessionStorage.getItem('gbels_settings_target_tab');
      if (target === 'location' || target === 'profile' || target === 'subjects' || target === 'backup' || target === 'users') {
        sessionStorage.removeItem('gbels_settings_target_tab');
        setActiveTab(target);
        return;
      }
    }
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  useEffect(() => {
    setFormData(prev => {
      if (prev.latitude === settings.latitude && prev.longitude === settings.longitude) {
        return prev;
      }
      return {
        ...prev,
        latitude: settings.latitude,
        longitude: settings.longitude
      };
    });
  }, [settings.latitude, settings.longitude]);
  const [previewTab, setPreviewTab] = useState<'logo' | 'goldSeal'>('logo');
  const logoFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  const processLogoImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 600;
          let width = img.width;
          let height = img.height;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(mimeType, 0.92));
        };
        img.onerror = () => resolve(e.target?.result as string);
        img.src = e.target?.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditSettings) {
      showShareFeedback('Only Admin or authorized staff can modify school branding.');
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingLogo(true);
    try {
      const dataUrl = await processLogoImage(file);
      if (typeof window !== 'undefined') {
        try { localStorage.setItem('gbels_custom_logo_url', dataUrl); } catch (err) {}
      }
      await savePermanentRecord('gbels_custom_logo_url', dataUrl).catch(console.warn);

      const updated = { ...formData, customLogoUrl: dataUrl };
      setFormData(updated);
      onSaveSettings(updated);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('logo-theme-changed'));
        window.dispatchEvent(new Event('storage'));
      }
    } catch (err) {
      console.error('Error uploading logo:', err);
      alert('تصوير پروسيس ڪرڻ ۾ مسئلو آيو. مهرباني ڪري ٻي تصوير چونڊيو.');
    } finally {
      setIsUploadingLogo(false);
      if (logoFileInputRef.current) {
        logoFileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveCustomLogo = async () => {
    if (!canEditSettings) {
      showShareFeedback('Only Admin or authorized staff can modify school branding.');
      return;
    }
    if (confirm('ڇا توھان اپلوڊ ٿيل تصوير هٽائي اصل سرڪاري وڪٽر لوگو بحال ڪرڻ چاهيو ٿا؟ (Are you sure you want to remove the uploaded logo and restore the default vector emblem?)')) {
      if (typeof window !== 'undefined') {
        try { localStorage.removeItem('gbels_custom_logo_url'); } catch (err) {}
      }
      await savePermanentRecord('gbels_custom_logo_url', '').catch(console.warn);

      const updated = { ...formData, customLogoUrl: '' };
      setFormData(updated);
      onSaveSettings(updated);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('logo-theme-changed'));
        window.dispatchEvent(new Event('storage'));
      }
    }
  };

  const handleGoldSealModeChange = (mode: 'golden' | 'original') => {
    setFormData(prev => {
      const updated = { ...prev, goldSealLogoMode: mode };
      if (typeof window !== 'undefined') {
        localStorage.setItem('gbels_gold_seal_logo_mode', mode);
        window.dispatchEvent(new Event('logo-theme-changed'));
      }
      return updated;
    });
    onSaveSettings({
      ...formData,
      goldSealLogoMode: mode
    });
  };

  const updateLogoSetting = (key: keyof InstitutionalSettings, val: any, storageKey?: string) => {
    setFormData(prev => {
      const updated = { ...prev, [key]: val };
      if (typeof window !== 'undefined' && storageKey) {
        localStorage.setItem(storageKey, String(val));
        window.dispatchEvent(new Event('logo-theme-changed'));
      }
      return updated;
    });
  };

  const [shareToast, setShareToast] = useState<string | null>(null);
  const [certImgError, setCertImgError] = useState(false);

  const googleMapsApiKey = (import.meta as any).env.VITE_GOOGLE_MAPS_API_KEY || '';

  const showShareFeedback = (msg: string) => {
    setShareToast(msg);
    window.setTimeout(() => setShareToast(null), 3000);
  };

  const handleCopyMapLink = async () => {
    const lat = formData.latitude || '24.3948';
    const lng = formData.longitude || '68.2231';
    const url = `https://www.google.com/maps?q=${lat},${lng}`;
    try {
      await navigator.clipboard.writeText(url);
      showShareFeedback('Google Maps link copied!');
    } catch {
      showShareFeedback(url);
    }
  };

  const handleCopyLocationDetails = async () => {
    const lat = formData.latitude || '24.3948';
    const lng = formData.longitude || '68.2231';
    const text = `${formData.schoolName}\nSEMIS: ${formData.semisCode}\nAddress: ${formData.schoolAddress}\nCoordinates: ${lat}, ${lng}\nMap: https://www.google.com/maps?q=${lat},${lng}`;
    try {
      await navigator.clipboard.writeText(text);
      showShareFeedback('Full school address & GPS copied!');
    } catch {
      showShareFeedback('Coordinates copied.');
    }
  };

  const handleNativeShareLocation = async () => {
    const lat = formData.latitude || '24.3948';
    const lng = formData.longitude || '68.2231';
    const url = `https://www.google.com/maps?q=${lat},${lng}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${formData.schoolName} Location`,
          text: `${formData.schoolName} (SEMIS: ${formData.semisCode})\n${formData.schoolAddress}\nGPS: ${lat}, ${lng}`,
          url
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await handleCopyMapLink();
  };

  const handleLocationSelect = (lat: number, lng: number) => {
    setCertImgError(false);
    setFormData(prev => ({
      ...prev,
      latitude: lat.toString(),
      longitude: lng.toString()
    }));
  };

  const [newSubject, setNewSubject] = useState<Partial<SubjectItem>>({
    name: '',
    sindhiName: '',
    code: 'GEN-01',
    totalMarks: 100,
    passingMarks: 33,
    applicableClasses: ['Class 6', 'Class 7', 'Class 8']
  });

  const dispatchSavedSchoolLocation = (latStr?: string, lngStr?: string) => {
    if (typeof window === 'undefined') return;
    const lat = parseFloat(String(latStr || '').trim());
    const lng = parseFloat(String(lngStr || '').trim());
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      window.dispatchEvent(new CustomEvent(SCHOOL_LOCATION_UPDATED_EVENT, { detail: { lat, lng } }));
    }
  };

  const handleSaveSchoolLocation = () => {
    if (!canEditSettings) {
      showShareFeedback('Protected Setting: Only Admin (School Head) can change the school coordinates.');
      return;
    }
    const rawLat = String(formData.latitude || '').trim();
    const rawLng = String(formData.longitude || '').trim();
    const lat = parseFloat(rawLat);
    const lng = parseFloat(rawLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      showShareFeedback('Enter valid numeric Latitude (-90..90) and Longitude (-180..180).');
      return;
    }
    const fixedLat = lat.toFixed(6);
    const fixedLng = lng.toFixed(6);
    const finalLogo = formData.customLogoUrl || (typeof window !== 'undefined' ? localStorage.getItem('gbels_custom_logo_url') : null) || undefined;
    const updatedSettings: InstitutionalSettings = {
      ...formData,
      latitude: fixedLat,
      longitude: fixedLng,
      workingStartTime: formData.workingStartTime || '08:00',
      workingEndTime: formData.workingEndTime || '14:00',
      customLogoUrl: finalLogo
    };
    setFormData(updatedSettings);
    onSaveSettings(updatedSettings);
    dispatchSavedSchoolLocation(fixedLat, fixedLng);
    showShareFeedback(`School Location saved! 100 ft radius anchored at ${fixedLat}, ${fixedLng}`);
  };

  const handleSaveProfile = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canEditSettings) {
      showShareFeedback('Protected Setting: Only Admin (School Head) can modify institutional settings.');
      return;
    }
    const finalLogo = formData.customLogoUrl || (typeof window !== 'undefined' ? localStorage.getItem('gbels_custom_logo_url') : null) || undefined;
    const updatedSettings: InstitutionalSettings = {
      ...formData,
      workingStartTime: formData.workingStartTime || '08:00',
      workingEndTime: formData.workingEndTime || '14:00',
      customLogoUrl: finalLogo
    };
    onSaveSettings(updatedSettings);
    dispatchSavedSchoolLocation(updatedSettings.latitude, updatedSettings.longitude);
    if (typeof window !== 'undefined') {
      if (finalLogo) {
        try { localStorage.setItem('gbels_custom_logo_url', finalLogo); } catch (err) {}
        savePermanentRecord('gbels_custom_logo_url', finalLogo).catch(console.warn);
      }
      if (formData.goldSealLogoMode) {
        try { localStorage.setItem('gbels_gold_seal_logo_mode', formData.goldSealLogoMode); } catch (err) {}
        savePermanentRecord('gbels_gold_seal_logo_mode', formData.goldSealLogoMode).catch(console.warn);
      }
      if (formData.logoSize) localStorage.setItem('gbels_logo_size', String(formData.logoSize));
      if (formData.logoFontWeight) localStorage.setItem('gbels_logo_font_weight', formData.logoFontWeight);
      if (formData.logoFontSizeModifier !== undefined) localStorage.setItem('gbels_logo_font_size_mod', String(formData.logoFontSizeModifier));
      if (formData.logoLetterSpacingModifier !== undefined) localStorage.setItem('gbels_logo_letter_spacing', String(formData.logoLetterSpacingModifier));
      if (formData.logoSchoolNameTransform) localStorage.setItem('gbels_logo_name_transform', formData.logoSchoolNameTransform);
      window.dispatchEvent(new Event('logo-theme-changed'));
    }
    showShareFeedback('Institutional Settings saved & synced to cloud successfully!');
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings) {
      showShareFeedback('Protected Setting: Only Admin can modify curriculum subjects.');
      return;
    }
    if (!newSubject.name) return;

    const created: SubjectItem = {
      id: `sub-${Date.now()}`,
      name: newSubject.name || 'Subject',
      sindhiName: newSubject.sindhiName,
      code: newSubject.code || 'SUB',
      totalMarks: Number(newSubject.totalMarks) || 100,
      passingMarks: Number(newSubject.passingMarks) || 33,
      applicableClasses: newSubject.applicableClasses || ['Class 8']
    };

    onSaveSubjects([...subjects, created]);
    setNewSubject({
      name: '',
      sindhiName: '',
      code: '',
      totalMarks: 100,
      passingMarks: 33,
      applicableClasses: ['Class 6', 'Class 7', 'Class 8']
    });
  };

  const handleDeleteSubject = (id: string) => {
    if (!isAdmin && !currentUser?.permissions?.canDeleteRecords) {
      showShareFeedback('Only Admin can delete curriculum subjects.');
      return;
    }
    if (window.confirm('Remove this subject from curriculum?')) {
      onSaveSubjects(subjects.filter(s => s.id !== id));
    }
  };

  const handleManualBidirectionalSync = async () => {
    setManualSyncFeedback(null);
    try {
      const res = await runBidirectionalSync({ isManual: true, reason: 'manual' });
      setManualSyncFeedback(
        `Sync complete: uploaded ${res.pushed}, downloaded ${res.pulled}${
          res.deletedRemotely > 0 ? `, removed ${res.deletedRemotely}` : ''
        }. ${res.mirrorTotal} records saved permanently offline in IndexedDB.`
      );
      await loadCloudBackupAndMigrationState(true);
    } catch (err: any) {
      setManualSyncFeedback(
        `Sync notice: ${err?.message || 'Unable to reach Cloud Firestore. Offline IndexedDB mirror remains intact.'}`
      );
    }
  };

  const handleRunCloudMigration = async () => {
    if (!isAdmin) return;
    const controller = new AbortController();
    migrationAbortRef.current = controller;
    setIsMigrating(true);
    setMigrationError(null);
    setMigrationReport(null);
    try {
      const report = await migrateAllLocalDataToCloud({
        forceOverwrite: forceOverwriteMigration,
        signal: controller.signal,
        onProgress: (label, percent) => setMigrationProgress({ label, percent })
      });
      setMigrationReport(report);
      await loadCloudBackupAndMigrationState(true);
    } catch (err: any) {
      if (isAbortError(err)) {
        setMigrationError('Cloud migration cancelled safely. Existing local and uploaded records remain intact.');
      } else {
        setMigrationError(err?.message || 'Cloud migration encountered an error. Local records are untouched.');
      }
    } finally {
      migrationAbortRef.current = null;
      setIsMigrating(false);
    }
  };

  const handleCreateCloudSnapshot = async () => {
    if (!isAdmin) return;
    const controller = new AbortController();
    snapshotAbortRef.current = controller;
    setIsCreatingSnapshot(true);
    setSnapshotFeedback(null);
    setSnapshotProgress({ percent: 4, stage: 'Starting cloud snapshot backup...' });
    try {
      const snap = await createCloudBackupSnapshot(snapshotLabelInput.trim() || undefined, {
        signal: controller.signal,
        onProgress: setSnapshotProgress,
      });
      setSnapshotLabelInput('');
      setSnapshotFeedback(`Cloud snapshot "${snap.label}" saved securely!`);
      await loadCloudBackupAndMigrationState(true);
    } catch (err: any) {
      if (isAbortError(err)) {
        setSnapshotFeedback('Cloud snapshot creation cancelled safely.');
      } else {
        setSnapshotFeedback(`Error: ${err?.message || 'Unable to create cloud backup.'}`);
      }
    } finally {
      snapshotAbortRef.current = null;
      setIsCreatingSnapshot(false);
      setSnapshotProgress(null);
    }
  };

  const handleRestoreCloudSnapshot = async (snap: CloudBackupSnapshotMeta) => {
    if (!isAdmin) return;
    if (!window.confirm(`Restore school database from cloud snapshot "${snap.label}"? All devices will update after restore.`)) {
      return;
    }
    const controller = new AbortController();
    snapshotAbortRef.current = controller;
    setRestoringSnapshotId(snap.id);
    setSnapshotFeedback(null);
    setSnapshotProgress({ percent: 5, stage: `Downloading snapshot "${snap.label}"...` });
    try {
      const res = await restoreCloudBackupSnapshot(snap.id, {
        signal: controller.signal,
        onProgress: setSnapshotProgress,
      });
      if (res.cancelled) {
        setSnapshotFeedback('Snapshot restore cancelled safely. Existing local records were untouched.');
        return;
      }
      setSnapshotProgress({ percent: 94, stage: 'Syncing restored snapshot to Cloud Firestore...' });
      await migrateAllLocalDataToCloud({ forceOverwrite: true, signal: controller.signal });
      setSnapshotFeedback(`Restored "${snap.label}" and synchronized to Cloud Firestore. Reloading...`);
      window.setTimeout(() => window.location.reload(), 1100);
    } catch (err: any) {
      if (isAbortError(err)) {
        setSnapshotFeedback('Snapshot restore cancelled safely. Existing local records were untouched.');
      } else {
        setSnapshotFeedback(`Restore error: ${err?.message || 'Unable to restore snapshot.'}`);
      }
    } finally {
      snapshotAbortRef.current = null;
      setRestoringSnapshotId(null);
      setSnapshotProgress(null);
    }
  };

  const handleDeleteCloudSnapshot = async (snap: CloudBackupSnapshotMeta) => {
    if (!isAdmin) return;
    if (!window.confirm(`Delete cloud snapshot "${snap.label}"?`)) return;
    try {
      await deleteCloudBackupSnapshot(snap.id);
      setCloudSnapshots(prev => prev.filter(s => s.id !== snap.id));
      setSnapshotFeedback(`Deleted snapshot "${snap.label}".`);
    } catch (err: any) {
      setSnapshotFeedback(`Delete error: ${err?.message || 'Unable to delete snapshot.'}`);
    }
  };

  const openStaffEditor = (preset?: {
    id: string;
    role: Exclude<UserRole, 'user'>;
    displayRoleLabel: string;
    name?: string;
    designation?: string;
    existing?: StaffAccountRecord;
  }) => {
    const existing = preset?.existing;
    const role = (existing?.role || preset?.role || 'teacher_1') as Exclude<UserRole, 'user'>;
    setEditingStaff({
      id: existing?.id || preset?.id || `staff_${Date.now()}`,
      email: existing?.email || '',
      name: existing?.name || preset?.name || '',
      role,
      displayRoleLabel: existing?.displayRoleLabel || preset?.displayRoleLabel || getRoleDisplayLabel(role),
      mobileNumber: existing?.mobileNumber || '',
      cnic: existing?.cnic || '',
      designation: existing?.designation || preset?.designation || 'PST / JEST',
      isActive: existing ? existing.isActive : true,
      permissions: resolveEffectivePermissions(role, existing?.permissions || DEFAULT_TEACHER_PERMISSIONS)
    });
    setStaffError(null);
  };

  const handleSaveCloudStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || !isAdmin) return;
    if (!editingStaff.email.trim() || !editingStaff.email.includes('@')) {
      setStaffError('Enter the teacher’s exact Google / sign-in email address.');
      return;
    }
    setIsSavingStaff(true);
    setStaffError(null);
    try {
      const saved = await saveCloudStaffAccount({
        id: editingStaff.id,
        email: editingStaff.email.trim().toLowerCase(),
        name: editingStaff.name.trim() || editingStaff.displayRoleLabel,
        role: editingStaff.role,
        displayRoleLabel: editingStaff.displayRoleLabel,
        mobileNumber: editingStaff.mobileNumber.trim(),
        cnic: editingStaff.cnic.trim(),
        designation: editingStaff.designation.trim(),
        isActive: editingStaff.isActive,
        permissions: editingStaff.permissions
      });
      setCloudStaff(prev => {
        const others = prev.filter(s => s.id !== saved.id);
        return [...others, saved].sort((a, b) => a.id.localeCompare(b.id));
      });
      setUserRoleNotice(`Saved cloud account for ${saved.name} (${saved.displayRoleLabel} · ${saved.email}).`);
      setEditingStaff(null);
    } catch (err: any) {
      setStaffError(err?.message || 'Failed to save staff account.');
    } finally {
      setIsSavingStaff(false);
    }
  };

  const handleToggleStaffActive = async (rec: StaffAccountRecord) => {
    if (!isAdmin || rec.id === 'slot-admin') return;
    try {
      const saved = await saveCloudStaffAccount({
        ...rec,
        role: rec.role,
        isActive: !rec.isActive
      });
      setCloudStaff(prev => prev.map(s => (s.id === saved.id ? saved : s)));
      setUserRoleNotice(
        `${saved.name} (${saved.displayRoleLabel}) is now ${saved.isActive ? 'ACTIVE' : 'DEACTIVATED'}.`
      );
    } catch (err: any) {
      setStaffError(err?.message || 'Unable to update staff status.');
    }
  };

  const handleDeleteStaff = async (rec: StaffAccountRecord) => {
    if (!isAdmin || rec.id === 'slot-admin') return;
    if (!window.confirm(`Remove cloud access for ${rec.name} (${rec.email})? They will immediately lose school data access.`)) {
      return;
    }
    try {
      await deleteCloudStaffAccount(rec.id);
      setCloudStaff(prev => prev.filter(s => s.id !== rec.id));
      setUserRoleNotice(`Removed cloud access for ${rec.email}.`);
    } catch (err: any) {
      setStaffError(err?.message || 'Unable to remove staff account.');
    }
  };

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const dbStats = useMemo(() => {
    if (activeTab !== 'backup') {
      return {
        studentsCount: 0,
        teachersCount: 0,
        attendanceCount: 0,
        teacherAttendanceCount: 0,
        marksCount: 0,
        lettersCount: 0,
        textbooksCount: 0,
        examSlipsCount: 0,
        archiveCount: 0,
        certificatesCount: 0,
        totalKeys: 0
      };
    }

    let examSlipsCount = 0;
    let totalKeys = 0;
    try {
      const rawSlip = localStorage.getItem('gbels_exam_slip_datesheet_v2');
      if (rawSlip) {
        const parsed = JSON.parse(rawSlip);
        if (Array.isArray(parsed)) examSlipsCount = parsed.length;
      }
      totalKeys = localStorage.length;
    } catch {
      // non-fatal
    }

    // Read counts from async cursor-scanned localSummary instead of synchronously parsing multi-MB base64/HTML blobs
    return {
      studentsCount: localSummary?.students ?? 0,
      teachersCount: localSummary?.teachers ?? 0,
      attendanceCount: localSummary?.attendance ?? 0,
      teacherAttendanceCount: localSummary?.teacherAttendance ?? 0,
      marksCount: localSummary?.marks ?? 0,
      lettersCount: localSummary?.officeLetters ?? 0,
      textbooksCount: (localSummary?.textbookItems ?? 0) + (localSummary?.textbookDistributions ?? 0),
      examSlipsCount,
      archiveCount: localSummary?.archive ?? 0,
      certificatesCount: localSummary?.certificates ?? 0,
      totalKeys
    };
  }, [activeTab, statsRevision, localSummary]);

  const handleExportJSON = async () => {
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setBackupUiFeedback(null);
    setExportProgress({ percent: 4, stage: 'Starting background backup export...' });
    try {
      setIsExporting(true);
      let blob: Blob;
      try {
        const pkg = await StorageService.exportFullBackupPackageAsync({
          signal: controller.signal,
          onProgress: setExportProgress
        });
        blob = pkg.blob;
      } catch (e) {
        if (isAbortError(e)) throw e;
        console.warn('Async backup notice, falling back to sync dump:', e);
        const data = StorageService.exportFullBackup();
        blob = new Blob([data], { type: 'application/json' });
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = new Date().toISOString().split('T')[0];
      a.download = `GBELS_AGSPM_Total_A_to_Z_Backup_${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setBackupUiFeedback({
        type: 'success',
        text: `Backup file (${(blob.size / (1024 * 1024)).toFixed(2)} MB) generated and downloaded safely.`
      });
    } catch (err) {
      if (isAbortError(err)) {
        setBackupUiFeedback({
          type: 'error',
          text: 'Backup export cancelled safely. No files were downloaded.'
        });
      } else {
        console.error('Export failed:', err);
        setBackupUiFeedback({
          type: 'error',
          text: 'Backup export failed. Please try again.'
        });
      }
    } finally {
      exportAbortRef.current = null;
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const confirmRestore = window.confirm(
      `Restore all data from "${file.name}" (${(file.size / (1024 * 1024)).toFixed(2)} MB)?\n\n` +
      'This safely merges 100% of school records (Students GR, Teachers, Attendance, Marks, Letters, Textbooks, Exam Slips, and Settings) into IndexedDB.'
    );
    if (!confirmRestore) {
      e.target.value = '';
      return;
    }

    const controller = new AbortController();
    importAbortRef.current = controller;
    setBackupUiFeedback(null);
    setImportProgress({ percent: 5, stage: `Sending ${file.name} to background worker...` });

    try {
      setIsImporting(true);
      // Pass File directly so decoding & JSON.parse run inside the Web Worker without freezing mobile UI
      const res = await StorageService.importFullBackupAsync(file, {
        signal: controller.signal,
        onProgress: setImportProgress
      });
      if (res.cancelled) {
        setBackupUiFeedback({
          type: 'error',
          text: res.message || 'Restore cancelled safely. Existing local records were untouched.'
        });
        return;
      }
      if (res.success) {
        setBackupUiFeedback({
          type: 'success',
          text: `Restored Students: ${res.stats?.studentsCount ?? 0}, Teachers: ${res.stats?.teachersCount ?? 0}, Attendance: ${res.stats?.attendanceCount ?? 0}, Marks: ${res.stats?.marksCount ?? 0}, Certs: ${res.stats?.certificatesCount ?? 0}, Archive: ${res.stats?.archiveCount ?? 0}. Reloading...`
        });
        window.setTimeout(() => window.location.reload(), 900);
      } else {
        setBackupUiFeedback({
          type: 'error',
          text: `Failed to restore backup: ${res.message || 'Invalid or corrupted file.'}`
        });
      }
    } catch (err) {
      if (isAbortError(err)) {
        setBackupUiFeedback({
          type: 'error',
          text: 'Backup restore cancelled safely. Existing local records were untouched.'
        });
      } else {
        console.error('Import failed:', err);
        setBackupUiFeedback({
          type: 'error',
          text: 'Failed to parse or restore backup JSON file.'
        });
      }
    } finally {
      importAbortRef.current = null;
      setIsImporting(false);
      setImportProgress(null);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print bg-white border border-slate-200 p-6 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Settings className="text-blue-600" size={22} />
            Institutional Settings & System Configuration
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            School identity, SEMIS registry codes, curriculum subjects, and secure database backups.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          <button
            onClick={() => setActiveTab('profile')}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'profile' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            School Profile
          </button>
          <button
            onClick={() => setActiveTab('subjects')}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'subjects' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Curriculum Subjects
          </button>
          <button
            onClick={() => setActiveTab('location')}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'location' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Satellite Location
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'users' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            User Accounts
          </button>
          <button
            onClick={() => setActiveTab('backup')}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'backup' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Backup & Reset
          </button>
        </div>
      </div>

      {!canEditSettings && (activeTab === 'profile' || activeTab === 'subjects' || activeTab === 'location') && (
        <div className="no-print bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center gap-3 text-xs text-amber-950">
          <Lock size={18} className="text-amber-700 shrink-0" />
          <div>
            <p className="font-bold">Protected Institutional Settings (Read-Only View)</p>
            <p className="text-[11px] text-amber-800 mt-0.5">
              You are signed in as {currentUser?.displayRoleLabel || getRoleDisplayLabel(currentUser?.role)}. Only the Admin (School Head / Principal) can modify school profile, curriculum subjects, or GPS coordinates.
            </p>
          </div>
        </div>
      )}

      {/* Tab: Location Settings */}
      {activeTab === 'location' && (
        <div className="space-y-6">
          <div className="no-print bg-white border border-slate-200 p-6 rounded-xl shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Globe size={18} className="text-blue-600" />
                  Google Maps Location & Pinpoint Studio
                </h3>
                <p className="text-[11px] text-slate-500 font-medium">
                  Pinpoint your school&apos;s exact location on Google Maps and share coordinates or QR code with staff and officials.
                </p>
              </div>
              <button
                onClick={() => triggerPrint()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
              >
                <Printer size={14} />
                Print Location Doc
              </button>
            </div>

            {shareToast && (
              <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-600" />
                {shareToast}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <div className="min-h-[480px]">
                  <SchoolMapPicker
                    apiKey={googleMapsApiKey}
                    initialLat={parseFloat(formData.latitude || '24.3948')}
                    initialLng={parseFloat(formData.longitude || '68.2231')}
                    onLocationSelect={handleLocationSelect}
                    height="480px"
                    schoolName={formData.schoolName}
                    schoolAddress={formData.schoolAddress}
                    semisCode={formData.semisCode}
                    radiusFeet={SCHOOL_GEOFENCE_RADIUS_FEET}
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl space-y-3">
                  <div>
                    <h4 className="text-[11px] font-bold text-blue-900 uppercase tracking-wider">
                      Saved School Location (100 ft Radius Center)
                    </h4>
                    <p className="text-[10.5px] text-blue-800/90 mt-1 leading-snug">
                      The 100 ft (30.48 m) radius always measures from these saved coordinates — never from your device map automatically.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] text-blue-700 font-bold mb-1">Latitude</label>
                      <input
                        type="text"
                        value={formData.latitude || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          const pair = val.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
                          if (pair) {
                            setFormData({ ...formData, latitude: pair[1], longitude: pair[2] });
                          } else {
                            setFormData({ ...formData, latitude: val });
                          }
                        }}
                        placeholder="24.3948"
                        className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-blue-700 font-bold mb-1">Longitude</label>
                      <input
                        type="text"
                        value={formData.longitude || ''}
                        onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                        placeholder="68.2231"
                        className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveSchoolLocation}
                    className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-colors"
                  >
                    <Save size={14} />
                    Save School Location & Set 100 ft Radius
                  </button>

                  {(formData.latitude !== settings.latitude || formData.longitude !== settings.longitude) ? (
                    <p className="text-[10.5px] font-bold text-amber-800 bg-amber-100 border border-amber-300 rounded-lg px-2.5 py-1.5">
                      Unsaved change — click "Save School Location" above to update the active 100 ft radius (currently {settings.latitude || '—'}, {settings.longitude || '—'}).
                    </p>
                  ) : (
                    settings.latitude && settings.longitude && (
                      <div className="pt-2 border-t border-blue-200/60 flex items-center justify-between text-[10px]">
                        <span className="text-emerald-800 font-bold">
                          Active Radius Center: {settings.latitude}, {settings.longitude}
                        </span>
                        <a
                          href={`https://www.google.com/maps?q=${settings.latitude},${settings.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 underline"
                        >
                          Maps <ExternalLink size={10} />
                        </a>
                      </div>
                    )
                  )}
                </div>

                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2.5">
                  <h4 className="text-[11px] font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Share2 size={13} className="text-emerald-700" />
                    Share School Location
                  </h4>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={handleCopyMapLink}
                      className="w-full py-2 px-3 rounded-lg bg-white hover:bg-emerald-100/60 border border-emerald-200 text-emerald-900 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Copy size={13} />
                      Copy Google Maps Link
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLocationDetails}
                      className="w-full py-2 px-3 rounded-lg bg-white hover:bg-emerald-100/60 border border-emerald-200 text-emerald-900 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <MapPin size={13} />
                      Copy Full Address & GPS
                    </button>
                    <button
                      type="button"
                      onClick={handleNativeShareLocation}
                      className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    >
                      <Share2 size={13} />
                      Share via WhatsApp / Apps
                    </button>
                  </div>
                </div>

                <div className="p-4 bg-slate-900 text-white rounded-xl shadow-sm">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      {googleMapsApiKey ? 'Google Maps Platform Active' : 'Offline Coordinate Mode'}
                    </h4>
                  </div>
                  <p className="text-[10px] text-slate-300 leading-relaxed">
                    {googleMapsApiKey
                      ? 'Interactive Google Maps with Places search, Satellite/Hybrid imagery, draggable AdvancedMarker pins, and live QR sharing is active.'
                      : 'Coordinates and location sharing work offline. Add a Google Maps key to load live map tiles and Places autocomplete.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => handleSaveProfile()}
                className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-lg shadow-blue-200 transition-all cursor-pointer"
              >
                <Save size={16} />
                Save Institutional Settings
              </button>
            </div>
          </div>

          {/* Printable Location Document */}
          <div className="printable-area bg-white border border-slate-300 rounded-xl p-8 space-y-8">
            <style dangerouslySetInnerHTML={{ __html: `
              @media print {
                @page { size: portrait; margin: 15mm; }
                .printable-area { border: none !important; padding: 0 !important; }
                .no-print { display: none !important; }
              }
            ` }} />
            
            <SchoolHeader
              settings={settings}
              title="SCHOOL GEOGRAPHICAL LOCATION CERTIFICATE"
              sindhiTitle="اسڪول جي جاگرافيائي مقام جو سرٽيفڪيٽ"
            />

            <div className="grid grid-cols-2 gap-8">
              <div className="space-y-6">
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-900 border-b-2 border-slate-900 pb-1">INSTITUTIONAL IDENTITY</h4>
                  <div className="grid grid-cols-1 gap-2 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-600 font-medium">School Name:</span>
                      <span className="font-bold">{settings.schoolName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 font-medium">SEMIS Code:</span>
                      <span className="font-bold">{settings.semisCode}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 font-medium">Address:</span>
                      <span className="font-bold text-right max-w-[180px]">{settings.schoolAddress}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-900 border-b-2 border-slate-900 pb-1">GPS COORDINATES</h4>
                  <div className="grid grid-cols-1 gap-2 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-600 font-medium">Latitude:</span>
                      <span className="font-mono font-bold text-blue-700">{formData.latitude}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 font-medium">Longitude:</span>
                      <span className="font-mono font-bold text-blue-700">{formData.longitude}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 font-medium">Datum:</span>
                      <span className="font-bold">WGS 84</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl text-center">
                  <p className="text-[10px] text-slate-600 font-medium leading-relaxed italic">
                    "This is to certify that the above coordinates represent the accurate geographical location of {settings.schoolName} as verified via satellite imagery and GPS data on {new Date().toLocaleDateString('en-GB')}."
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="text-xs font-bold text-slate-900 border-b-2 border-slate-900 pb-1 uppercase">Verified Map & Location QR</h4>
                <div className="aspect-square bg-slate-900 border border-slate-300 rounded-xl overflow-hidden flex items-center justify-center relative shadow-inner">
                  {(() => {
                    const lat = parseFloat(formData.latitude || '24.3948');
                    const lng = parseFloat(formData.longitude || '68.2231');
                    const mapUrl = `https://www.google.com/maps?q=${lat},${lng}`;
                    const certSatelliteImg = googleMapsApiKey && !certImgError
                      ? `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=17&size=600x600&maptype=hybrid&markers=color:red%7Clabel:S%7C${lat},${lng}&key=${googleMapsApiKey}`
                      : '';

                    return (
                      <>
                        {certSatelliteImg ? (
                          <img
                            src={certSatelliteImg}
                            alt="Google Maps Satellite View"
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                            onError={() => setCertImgError(true)}
                          />
                        ) : (
                          <div className="w-full h-full bg-slate-900 text-white flex flex-col items-center justify-center p-6 text-center space-y-3">
                            <MapPin size={32} className="text-rose-400" />
                            <div>
                              <p className="text-xs font-bold">{formData.schoolName}</p>
                              <p className="text-[11px] font-mono text-emerald-400 mt-1 tabular-nums">
                                {lat.toFixed(6)}, {lng.toFixed(6)}
                              </p>
                            </div>
                          </div>
                        )}
                        <div className="absolute bottom-2 left-2 bg-white p-1.5 rounded-lg shadow-md border border-slate-200">
                          <QRCodeSVG value={mapUrl} size={64} />
                        </div>
                      </>
                    );
                  })()}
                  <div className="absolute top-2 right-2 px-2 py-1 bg-black/70 text-emerald-400 text-[8px] font-bold rounded uppercase tracking-widest border border-white/10">
                    Google Maps Verified
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-12 grid grid-cols-2 gap-12 text-center">
              <div>
                <div className="border-b border-slate-900 mx-auto w-40 mb-2 h-12"></div>
                <p className="text-[10px] font-bold uppercase">Authorized Signatory</p>
                <p className="text-[9px] text-slate-500">Stamp & Signature</p>
              </div>
              <div>
                <div className="border-b border-slate-900 mx-auto w-40 mb-2 h-12 flex items-center justify-center">
                   <SchoolLogo size={32} className="opacity-30 grayscale" />
                </div>
                <p className="text-[10px] font-bold uppercase">Institutional Seal</p>
                <p className="text-[9px] text-slate-500">GBELS AGSPM</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 1: Profile Settings */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 p-6 rounded-xl shadow-xs space-y-4 text-xs">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
            <Building size={16} className="text-blue-600" />
            Institutional Master Details
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Official School Name (English) *</label>
              <input
                type="text"
                required
                value={formData.schoolName}
                onChange={(e) => setFormData({ ...formData, schoolName: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2.5 font-bold shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Sindhi / Urdu Institutional Name</label>
              <input
                type="text"
                dir="rtl"
                value={formData.sindhiUrduName}
                onChange={(e) => setFormData({ ...formData, sindhiUrduName: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-blue-700 rounded-lg px-3 py-2.5 font-bold font-sans text-right shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">SEMIS Code *</label>
              <input
                type="text"
                required
                value={formData.semisCode}
                onChange={(e) => setFormData({ ...formData, semisCode: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-blue-600 font-mono font-bold rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Established Year</label>
              <input
                type="text"
                value={formData.establishedYear}
                onChange={(e) => setFormData({ ...formData, establishedYear: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-mono rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">District</label>
              <input
                type="text"
                value={formData.district}
                onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Taluka</label>
              <input
                type="text"
                value={formData.taluka}
                onChange={(e) => setFormData({ ...formData, taluka: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Union Council</label>
              <input
                type="text"
                value={formData.unionCouncil}
                onChange={(e) => setFormData({ ...formData, unionCouncil: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Helpline / Phone Number</label>
              <input
                type="text"
                value={formData.helplineNumber || ''}
                onChange={(e) => setFormData({ ...formData, helplineNumber: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-mono rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">School Contact Number *</label>
              <input
                type="text"
                required
                value={formData.contactNumber || ''}
                onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-mono rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">School Email Address *</label>
              <input
                type="email"
                required
                value={formData.emailAddress || ''}
                onChange={(e) => setFormData({ ...formData, emailAddress: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-mono rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1 flex items-center gap-1">
                <MapPin size={12} className="text-blue-500" />
                Latitude
              </label>
              <input
                type="text"
                placeholder="e.g. 24.3948"
                value={formData.latitude || ''}
                onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-mono rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1 flex items-center gap-1">
                <MapPin size={12} className="text-blue-500" />
                Longitude
              </label>
              <input
                type="text"
                placeholder="e.g. 68.2231"
                value={formData.longitude || ''}
                onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-mono rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Headmaster / Principal Name</label>
              <input
                type="text"
                value={formData.headmasterName}
                onChange={(e) => setFormData({ ...formData, headmasterName: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-bold rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Headmaster Designation</label>
              <input
                type="text"
                value={formData.headmasterDesignation}
                onChange={(e) => setFormData({ ...formData, headmasterDesignation: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Academic Session</label>
              <input
                type="text"
                value={formData.currentAcademicYear}
                onChange={(e) => setFormData({ ...formData, currentAcademicYear: e.target.value })}
                className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-blue-600 font-mono font-bold rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* School Working Time Configuration */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock size={16} className="text-blue-600 shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-slate-900">
                    School Working Time & Attendance Alert Schedule
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Default schedule is 8:00 AM to 2:00 PM. Attendance alerts activate during school working hours.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFormData(prev => ({
                    ...prev,
                    workingStartTime: '08:00',
                    workingEndTime: '14:00'
                  }))
                }
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-100 border border-blue-200 text-blue-700 font-bold text-[11px] cursor-pointer self-start sm:self-auto"
              >
                Reset 8:00 AM – 2:00 PM
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Opening Time (Start)</label>
                <input
                  type="time"
                  value={formData.workingStartTime || '08:00'}
                  onChange={(e) => setFormData({ ...formData, workingStartTime: e.target.value })}
                  className="w-full bg-white border border-slate-200 text-slate-900 font-mono font-bold rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Closing Time (End)</label>
                <input
                  type="time"
                  value={formData.workingEndTime || '14:00'}
                  onChange={(e) => setFormData({ ...formData, workingEndTime: e.target.value })}
                  className="w-full bg-white border border-slate-200 text-slate-900 font-mono font-bold rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="bg-white border border-blue-200 rounded-lg px-3 py-2">
                <p className="text-[10px] font-semibold text-slate-500 uppercase">Active Schedule Preview</p>
                <p className="text-xs font-bold text-blue-800 font-mono tabular-nums mt-0.5">
                  {formatTime12h(formData.workingStartTime, '08:00')} – {formatTime12h(formData.workingEndTime, '14:00')}
                </p>
              </div>
            </div>
          </div>

          {shareToast && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 size={14} className="text-emerald-600" />
              {shareToast}
            </div>
          )}

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Mark Sheet & Certificate Watermark Text</label>
            <input
              type="text"
              value={formData.watermarkText}
              onChange={(e) => setFormData({ ...formData, watermarkText: e.target.value })}
              className="w-full bg-white hover:bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 font-semibold rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* School Emblem / Logo Style & Color Themes */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div>
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles size={16} className="text-amber-600" />
                  Official School Logo Theme & Color Choices (اسڪول لوگو جا رنگ ۽ پرنٽ اسٽائل)
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Select your preferred color palette. Bright & high-contrast themes guarantee crystal-clear legibility when printed on paper.
                </p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 self-start sm:self-auto font-mono">
                Active: {LOGO_THEMES[formData.logoColorTheme || 'emerald']?.name || 'Sindh Emerald'}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Live Logo Preview Box */}
              <div className="lg:col-span-4 flex flex-col items-center justify-center p-4 bg-white border border-slate-200 rounded-2xl shadow-xs text-center sticky top-4">
                {/* Preview Selector: School Logo vs Certificate Gold Seal */}
                <div className="flex items-center gap-1 w-full mb-2.5 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('logo')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      previewTab === 'logo'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ImageIcon size={13} />
                    <span>School Logo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('goldSeal')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      previewTab === 'goldSeal'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Sparkles size={13} />
                    <span>Gold Seal</span>
                  </button>
                </div>

                <div className="flex items-center justify-between w-full mb-2">
                  <span className="text-[10px] uppercase font-black tracking-wider text-slate-500">
                    {previewTab === 'logo' ? 'Official Logo Preview' : 'Certificate Gold Seal'}
                  </span>
                  <span className="text-[10px] font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                    {previewTab === 'logo' ? `${formData.logoSize || 96}px` : 'Gold Embossed'}
                  </span>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-center min-h-[220px] w-full shadow-inner overflow-auto">
                  {previewTab === 'logo' ? (
                    <SchoolLogo 
                      size={Math.min(220, Math.max(50, formData.logoSize || 96))} 
                      schoolNameText={formData.schoolName || settings.schoolName}
                      semisCodeText={`SEMIS CODE: ${formData.semisCode || settings.semisCode}`}
                      colorTheme={formData.logoColorTheme || 'emerald'}
                      fontWeight={formData.logoFontWeight || 'bold'}
                      fontSizeModifier={formData.logoFontSizeModifier || 0}
                      letterSpacingModifier={formData.logoLetterSpacingModifier || 0}
                      textTransform={formData.logoSchoolNameTransform || 'uppercase'}
                      customLogoUrl={formData.customLogoUrl}
                    />
                  ) : (
                    <CertificateGoldSeal 
                      size={170} 
                      schoolNameText={formData.schoolName || settings.schoolName}
                      semisCodeText={`SEMIS CODE: ${formData.semisCode || settings.semisCode}`}
                      customLogoUrl={formData.customLogoUrl}
                      goldSealLogoMode={formData.goldSealLogoMode || 'golden'}
                    />
                  )}
                </div>

                <div className="mt-3 w-full text-center">
                  {formData.customLogoUrl ? (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <Check size={11} />
                        Custom Gallery Logo Active
                      </span>
                      <p className="text-[10.5px] text-slate-600 font-sindhi">
                        گيلري مان اپلوڊ ٿيل تصوير ڪاميابيءَ سان لاڳو ٿيل آهي
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs font-bold text-slate-800">
                        {LOGO_THEMES[formData.logoColorTheme || 'emerald']?.name}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-600 font-sindhi mt-0.5">
                        {LOGO_THEMES[formData.logoColorTheme || 'emerald']?.sindhiName}
                      </p>
                      <p className="text-[9.5px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg py-1 px-2 mt-2 font-medium">
                        ✓ Clear vector curve typography for 100% sharp printing
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Logo Typography & Theme Settings Controls */}
              <div className="lg:col-span-8 space-y-4">
                {/* 0. Mobile Gallery Logo Upload Card */}
                <div className="bg-gradient-to-br from-blue-50/70 via-indigo-50/50 to-white p-4 rounded-xl border border-blue-200/80 shadow-xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-blue-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-blue-600 text-white shadow-xs">
                        <Camera size={16} />
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-slate-900">
                          Upload School Logo from Mobile Gallery (موبائيل گيلري مان لوگو اپلوڊ ڪريو)
                        </h5>
                        <p className="text-[11px] text-slate-600">
                          Select any school emblem/badge photo directly from your phone gallery or computer.
                        </p>
                      </div>
                    </div>
                    {formData.customLogoUrl ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-mono shrink-0 flex items-center gap-1">
                        <CheckCircle2 size={12} className="text-emerald-600" />
                        لوگو محفوظ ٿيل آھي (Permanent Logo Saved)
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-300 font-mono shrink-0">
                        Default Vector Emblem
                      </span>
                    )}
                  </div>

                  <input
                    ref={logoFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleLogoUpload}
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => logoFileInputRef.current?.click()}
                      disabled={isUploadingLogo}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingLogo ? (
                        <>
                          <Loader2 size={15} className="animate-spin" />
                          <span>Processing Image...</span>
                        </>
                      ) : (
                        <>
                          <Upload size={15} />
                          <span>Choose from Mobile Gallery / Files (گيلري مان چونڊيو)</span>
                        </>
                      )}
                    </button>

                    {formData.customLogoUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveCustomLogo}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                        title="Remove custom uploaded image and return to official Sindh Education vector logo"
                      >
                        <Trash2 size={14} />
                        <span>Reset to Default Vector (ڊفالٽ بحال ڪريو)</span>
                      </button>
                    )}
                  </div>

                  {formData.customLogoUrl && (
                    <div className="bg-white/90 p-3 rounded-lg border border-blue-100 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                          <Sparkles size={13} className="text-amber-500" />
                          Gold Seal Display Style (گولڊن سيل ۾ لوگو جو اسٽائل):
                        </label>
                        <span className="text-[10px] text-slate-500 font-semibold font-sindhi">
                          گولڊ سيل ۾ لوگو ڪيئن ڏسڻ گهرجي
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleGoldSealModeChange('golden')}
                          className={`py-2 px-3 rounded-lg border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                            (formData.goldSealLogoMode || 'golden') === 'golden'
                              ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-300/60 shadow-xs'
                              : 'bg-slate-50 hover:bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-amber-600 via-yellow-400 to-amber-200 flex items-center justify-center shrink-0 shadow-2xs">
                            <Sparkles size={11} className="text-amber-950" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900 leading-tight">Shining Metallic Gold</div>
                            <div className="text-[10px] text-amber-800 font-sindhi">سونهري مٽيلڪ رنگ (تجويز ڪيل)</div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleGoldSealModeChange('original')}
                          className={`py-2 px-3 rounded-lg border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                            formData.goldSealLogoMode === 'original'
                              ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-300/60 shadow-xs'
                              : 'bg-slate-50 hover:bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-indigo-500 to-emerald-400 flex items-center justify-center shrink-0 shadow-2xs">
                            <ImageIcon size={11} className="text-white" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900 leading-tight">Original Image Colors</div>
                            <div className="text-[10px] text-blue-800 font-sindhi">اصل تصوير جا رنگ</div>
                          </div>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {/* 1. Logo Size Controls */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Maximize2 size={14} className="text-blue-600" />
                      School Logo Size (لوگو جي سائيز - وڏي سائيز جي چونڊ):
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-black text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                        {formData.logoSize || 80} px
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={50}
                      max={360}
                      step={2}
                      value={formData.logoSize || 80}
                      onChange={(e) => updateLogoSetting('logoSize', parseInt(e.target.value, 10), 'gbels_logo_size')}
                      className="flex-1 accent-blue-600 h-2 bg-slate-200 rounded-lg cursor-pointer"
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={40}
                        max={400}
                        value={formData.logoSize || 80}
                        onChange={(e) => updateLogoSetting('logoSize', Math.min(400, Math.max(40, parseInt(e.target.value, 10) || 80)), 'gbels_logo_size')}
                        className="w-16 px-2 py-1 text-xs font-mono font-black text-blue-900 bg-blue-50/50 border border-blue-300 rounded-md text-center focus:ring-1 focus:ring-blue-500"
                        title="Enter exact pixel size (up to 400px)"
                      />
                      <span className="text-[10px] text-slate-500 font-bold">px</span>
                    </div>
                  </div>

                  {/* Size Preset Buttons with Large, Jumbo & Massive options */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-1.5 pt-1">
                    {[
                      { label: 'Standard', sindhi: 'عام', size: 80, desc: '80px' },
                      { label: 'Medium', sindhi: 'درمياني', size: 110, desc: '110px' },
                      { label: 'Large', sindhi: 'وڏي', size: 150, desc: '150px' },
                      { label: 'X-Large', sindhi: 'تمام وڏي', size: 200, desc: '200px' },
                      { label: 'Jumbo', sindhi: 'گهڻي وڏي', size: 250, desc: '250px' },
                      { label: 'Massive', sindhi: 'سڀ کان وڏي', size: 300, desc: '300px' }
                    ].map(p => (
                      <button
                        key={p.size}
                        type="button"
                        onClick={() => updateLogoSetting('logoSize', p.size, 'gbels_logo_size')}
                        className={`py-1.5 px-1.5 rounded-lg text-center border transition-all cursor-pointer ${
                          (formData.logoSize || 80) === p.size
                            ? 'bg-blue-600 text-white border-blue-600 font-bold shadow-xs ring-2 ring-blue-300'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white font-medium hover:border-blue-300'
                        }`}
                      >
                        <div className="text-[11px] font-bold leading-tight">{p.label}</div>
                        <div className="text-[9px] opacity-90 font-sindhi leading-tight">{p.sindhi}</div>
                        <div className="text-[9px] opacity-75 font-mono mt-0.5">{p.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Circular Writing Font Weight / Boldness */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Bold size={14} className="text-indigo-600" />
                      Logo Text Boldness / Weight (لکت جو ٿُلهه / بولڊ):
                    </label>
                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                      {(formData.logoFontWeight || 'bold').toUpperCase()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { key: 'normal', label: 'Normal', weight: '400', desc: 'Slim & Light' },
                      { key: 'semibold', label: 'Semi-Bold', weight: '600', desc: 'Medium Crisp' },
                      { key: 'bold', label: 'Bold (سفارش ٿيل)', weight: '700', desc: 'Sharp Print' },
                      { key: 'black', label: 'Extra Bold / Black', weight: '900', desc: 'Heavy Dark' }
                    ].map(w => {
                      const isSel = (formData.logoFontWeight || 'bold') === w.key;
                      return (
                        <button
                          key={w.key}
                          type="button"
                          onClick={() => updateLogoSetting('logoFontWeight', w.key, 'gbels_logo_font_weight')}
                          className={`p-2 rounded-xl text-left border transition-all cursor-pointer ${
                            isSel
                              ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-500/20 text-indigo-950 shadow-xs'
                              : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white'
                          }`}
                        >
                          <div className={`text-xs ${isSel ? 'font-black text-indigo-900' : 'font-bold'}`}>
                            {w.label}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">{w.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Circular Writing Font Size Modifier & Letter Spacing */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Font Size Modifier */}
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                        <Type size={13} className="text-amber-600" />
                        Font Size (فونٽ سائيز):
                      </label>
                      <span className="text-xs font-mono font-bold text-amber-800 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                        {(formData.logoFontSizeModifier || 0) > 0 ? `+${formData.logoFontSizeModifier}` : formData.logoFontSizeModifier || 0} pt
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-1">
                      {[
                        { val: -1.5, label: '-1.5' },
                        { val: 0, label: '0 Std' },
                        { val: 1, label: '+1' },
                        { val: 2, label: '+2' },
                        { val: 3, label: '+3 Max' }
                      ].map(item => (
                        <button
                          key={item.val}
                          type="button"
                          onClick={() => updateLogoSetting('logoFontSizeModifier', item.val, 'gbels_logo_font_size_mod')}
                          className={`py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                            (formData.logoFontSizeModifier || 0) === item.val
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Letter Spacing */}
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                        <Sliders size={13} className="text-teal-600" />
                        Letter Spacing (وٿي):
                      </label>
                      <span className="text-xs font-mono font-bold text-teal-800 bg-teal-50 px-1.5 py-0.2 rounded border border-teal-200">
                        {formData.logoLetterSpacingModifier || 0}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { val: -0.5, label: 'Tight' },
                        { val: 0, label: 'Default' },
                        { val: 0.8, label: 'Wide' },
                        { val: 1.5, label: 'Spaced' }
                      ].map(item => (
                        <button
                          key={item.val}
                          type="button"
                          onClick={() => updateLogoSetting('logoLetterSpacingModifier', item.val, 'gbels_logo_letter_spacing')}
                          className={`py-1 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer ${
                            (formData.logoLetterSpacingModifier || 0) === item.val
                              ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 4. Text Capitalization Case */}
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    School Name Letter Case (لکت جو اکر انداز):
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[
                      { key: 'uppercase', label: 'UPPERCASE (سفارش ٿيل)' },
                      { key: 'capitalize', label: 'Title Case' },
                      { key: 'original', label: 'Original' }
                    ].map(c => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => updateLogoSetting('logoSchoolNameTransform', c.key, 'gbels_logo_name_transform')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          (formData.logoSchoolNameTransform || 'uppercase') === c.key
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 5. Theme Palette Choices Grid */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">
                      Color Palette & Ink Presets (رنگن جا سيٽ):
                    </label>
                    <span className="text-[10px] text-slate-400 font-medium">8 Theme Palettes</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(Object.keys(LOGO_THEMES) as LogoColorTheme[]).map((themeKey) => {
                      const t = LOGO_THEMES[themeKey];
                      const isSelected = (formData.logoColorTheme || 'emerald') === themeKey;
                      return (
                        <button
                          key={themeKey}
                          type="button"
                          onClick={() => {
                            setFormData({ ...formData, logoColorTheme: themeKey });
                            if (typeof window !== 'undefined') {
                              localStorage.setItem('gbels_logo_color_theme', themeKey);
                              window.dispatchEvent(new Event('logo-theme-changed'));
                            }
                          }}
                          className={`text-left p-2 rounded-lg border transition-all flex items-start gap-2 cursor-pointer ${
                            isSelected 
                              ? 'bg-blue-50/80 border-blue-500 ring-2 ring-blue-500/20 shadow-xs' 
                              : 'bg-slate-50/60 border-slate-200 hover:border-slate-300 hover:bg-white'
                          }`}
                        >
                          <div className={`w-5 h-5 rounded-full shrink-0 mt-0.5 flex items-center justify-center shadow-xs ${t.badgeBg}`}>
                            {isSelected && <CheckCircle2 size={12} className={themeKey === 'print-contrast' || themeKey === 'monochrome' ? 'text-blue-600' : 'text-white'} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <p className="text-xs font-bold text-slate-900 truncate">{t.name}</p>
                              {t.isPrintLight && (
                                <span className="text-[8px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.2 rounded font-mono uppercase shrink-0">
                                  Print Best
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] font-semibold text-slate-600 font-sindhi">{t.sindhiName}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs flex items-center gap-2 transition-colors"
            >
              <Save size={16} />
              <span>Save Institutional Settings</span>
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Subjects Management */}
      {activeTab === 'subjects' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-xs space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Plus size={16} className="text-blue-600" />
              Add Curriculum Subject
            </h3>

            <form onSubmit={handleAddSubject} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Subject Name (English):</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Social Studies"
                  value={newSubject.name}
                  onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 shadow-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Sindhi / Urdu Name:</label>
                <input
                  type="text"
                  dir="rtl"
                  placeholder="سماجي اڀياس"
                  value={newSubject.sindhiName}
                  onChange={(e) => setNewSubject({ ...newSubject, sindhiName: e.target.value })}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 text-right font-sans shadow-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Total Marks:</label>
                <input
                  type="number"
                  value={newSubject.totalMarks}
                  onChange={(e) => setNewSubject({ ...newSubject, totalMarks: parseInt(e.target.value, 10) || 100 })}
                  className="w-full bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 text-slate-900 rounded-lg px-3 py-2 font-mono shadow-xs focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus size={15} />
                  <span>Add Subject</span>
                </button>
              </div>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">Active Curriculum Subjects ({subjects.length})</h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-slate-700 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Subject Name</th>
                    <th className="py-3 px-4">Sindhi/Urdu</th>
                    <th className="py-3 px-3">Total Marks</th>
                    <th className="py-3 px-3">Passing Marks</th>
                    <th className="py-3 px-4">Applicable Classes</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {subjects.map(s => (
                    <tr key={s.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-bold text-slate-900">{s.name}</td>
                      <td className="py-3 px-4 font-sans text-blue-700">{s.sindhiName || '—'}</td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">{s.totalMarks}</td>
                      <td className="py-3 px-3 font-mono">{s.passingMarks}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {s.applicableClasses.map(cls => (
                            <span key={cls} className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                              {cls}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={() => handleDeleteSubject(s.id)}
                          className="p-1.5 rounded bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Backup & Reset */}
      {activeTab === 'backup' && (
        <div className="space-y-5 text-xs">
          {/* Cloud Firestore Central Database Migration & Verification */}
          <div className="bg-white border border-blue-200 p-5 rounded-xl shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-600 text-white rounded-lg shadow-xs">
                  <Cloud size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    Central Cloud Firestore Sync &amp; Data Migration
                    {migrationStatusInfo?.migrated ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                        Cloud Verified
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                        Ready to Sync
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Safely copy existing local &amp; IndexedDB records into Cloud Firestore without deleting or duplicating any local data.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={handleManualBidirectionalSync}
                  disabled={cloudSyncState.status === 'syncing' || cloudSyncState.isManualSyncing}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  {cloudSyncState.status === 'syncing' || cloudSyncState.isManualSyncing ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <RefreshCw size={14} />
                  )}
                  <span>
                    {cloudSyncState.status === 'syncing' || cloudSyncState.isManualSyncing
                      ? 'Syncing Two-Way...'
                      : 'Sync Now / Refresh Cloud Data'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => loadCloudBackupAndMigrationState(true)}
                  className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Refresh Counts</span>
                </button>
              </div>
            </div>

            {/* Two-Way Bidirectional Sync & Permanent Offline Mirror Summary */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      cloudSyncState.status === 'syncing'
                        ? 'bg-blue-100 text-blue-800 border-blue-200'
                        : cloudSyncState.status === 'offline'
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : cloudSyncState.status === 'error' || (syncDiagnostics?.errorCount ?? cloudSyncState.moduleErrorCount ?? 0) > 0
                        ? 'bg-rose-100 text-rose-800 border-rose-200'
                        : cloudSyncState.status === 'pending' || (syncDiagnostics?.pendingCount ?? cloudSyncState.pendingUploadCount ?? 0) > 0
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : cloudSyncState.status === 'synced' && cloudSyncState.lastSyncedAt
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-slate-200 text-slate-700 border-slate-300'
                    }`}
                  >
                    {cloudSyncState.status === 'syncing'
                      ? 'Syncing...'
                      : cloudSyncState.status === 'offline'
                      ? 'Offline Mirror Active'
                      : cloudSyncState.status === 'error' || (syncDiagnostics?.errorCount ?? cloudSyncState.moduleErrorCount ?? 0) > 0
                      ? 'Sync Errors Found'
                      : cloudSyncState.status === 'pending' || (syncDiagnostics?.pendingCount ?? cloudSyncState.pendingUploadCount ?? 0) > 0
                      ? 'Pending Uploads'
                      : cloudSyncState.status === 'synced' && cloudSyncState.lastSyncedAt
                      ? 'Two-Way Synced'
                      : 'Not Synced Yet'}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">
                    {cloudSyncState.lastSyncedAt
                      ? `Last Sync: ${new Date(cloudSyncState.lastSyncedAt).toLocaleString()}`
                      : 'Waiting for first verified cloud sync'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                  <span className="text-slate-700">
                    Offline Mirror: <strong>{syncDiagnostics?.mirrorTotal ?? cloudSyncState.mirrorRecordCount ?? 0}</strong> records
                  </span>
                  <span className={(syncDiagnostics?.pendingCount ?? cloudSyncState.pendingUploadCount ?? 0) > 0 ? 'text-amber-700 font-bold' : 'text-emerald-700'}>
                    Pending Uploads: <strong>{syncDiagnostics?.pendingCount ?? cloudSyncState.pendingUploadCount ?? 0}</strong>
                  </span>
                  <span className="text-blue-700">
                    Sync Cursors: <strong>{syncDiagnostics?.cursorCount ?? 0}</strong>
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] font-sans text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-1">
                    <span className="font-semibold text-slate-600">Auto-Sync Cycle:</span>
                    <select
                      value={autoSyncIntervalMs}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setAutoSyncIntervalMs(next);
                        setAutoSyncIntervalState(next);
                      }}
                      className="bg-transparent font-bold text-blue-700 focus:outline-none cursor-pointer"
                    >
                      <option value={0}>Manual Only (Local View First)</option>
                      <option value={60000}>Every 1 Min</option>
                      <option value={180000}>Every 3 Min (Default)</option>
                      <option value={300000}>Every 5 Min</option>
                      <option value={900000}>Every 15 Min</option>
                    </select>
                  </label>
                </div>
              </div>
              {cloudSyncState.status === 'syncing' && cloudSyncState.syncProgress && (
                <div className="space-y-1 bg-blue-50 border border-blue-200 rounded-lg p-2.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-blue-900">
                    <span>{cloudSyncState.syncProgress.stage}</span>
                    <span className="font-mono">{cloudSyncState.syncProgress.percent}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-blue-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all duration-200"
                      style={{ width: `${cloudSyncState.syncProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}
              {cloudSyncState.status === 'error' && cloudSyncState.lastError && (
                <p className="text-[11px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  Sync Error: {cloudSyncState.lastError}
                </p>
              )}
              {cloudSyncState.lastSyncSummary && (
                <p className="text-[11px] text-slate-600">{cloudSyncState.lastSyncSummary}</p>
              )}
              {manualSyncFeedback && (
                <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                  {manualSyncFeedback}
                </p>
              )}
            </div>

            {migrationStatusInfo?.migrated && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 text-[11px] text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Last verified cloud migration: <strong>{new Date(migrationStatusInfo.migratedAt || '').toLocaleString()}</strong>
                  {migrationStatusInfo.migratedByEmail ? ` by ${migrationStatusInfo.migratedByEmail}` : ''}
                </span>
                <span className="font-semibold text-emerald-700">Local safety copy preserved</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                { key: 'students', label: 'Students', local: localSummary?.students ?? dbStats.studentsCount, cloud: cloudCounts?.students },
                { key: 'teachers', label: 'Teachers', local: localSummary?.teachers ?? dbStats.teachersCount, cloud: cloudCounts?.teachers },
                { key: 'attendance', label: 'Student Att.', local: localSummary?.attendance ?? 0, cloud: cloudCounts?.attendance },
                { key: 'teacher_attendance', label: 'Teacher Att.', local: localSummary?.teacherAttendance ?? 0, cloud: cloudCounts?.teacher_attendance },
                { key: 'leaves', label: 'Leaves', local: localSummary?.leaves ?? 0, cloud: cloudCounts?.leaves },
                { key: 'subjects', label: 'Subjects', local: localSummary?.subjects ?? 0, cloud: cloudCounts?.subjects },
                { key: 'marks', label: 'Marks', local: localSummary?.marks ?? dbStats.marksCount, cloud: cloudCounts?.marks },
                { key: 'student_tests', label: 'Student Tests', local: localSummary?.studentTests ?? 0, cloud: cloudCounts?.student_tests },
                { key: 'questions', label: 'Questions', local: localSummary?.questions ?? 0, cloud: cloudCounts?.questions },
                { key: 'papers', label: 'Exam Papers', local: localSummary?.papers ?? 0, cloud: cloudCounts?.papers },
                { key: 'omr_records', label: 'OMR Records', local: localSummary?.omr ?? 0, cloud: cloudCounts?.omr_records },
                { key: 'certificates', label: 'Certificates', local: localSummary?.certificates ?? dbStats.certificatesCount, cloud: cloudCounts?.certificates },
                { key: 'outward', label: 'Outward Dak', local: localSummary?.outward ?? 0, cloud: cloudCounts?.outward },
                { key: 'archive', label: 'Archive Docs', local: localSummary?.archive ?? dbStats.archiveCount, cloud: cloudCounts?.archive },
                { key: 'office_letters', label: 'Office Letters', local: localSummary?.officeLetters ?? dbStats.lettersCount, cloud: cloudCounts?.office_letters },
                { key: 'timetables', label: 'Timetables', local: localSummary?.timetables ?? 0, cloud: cloudCounts?.timetables },
                { key: 'estimates', label: 'Estimates', local: localSummary?.estimates ?? 0, cloud: cloudCounts?.estimates },
                { key: 'sms_logs', label: 'SMS Logs', local: localSummary?.smsLogs ?? 0, cloud: cloudCounts?.sms_logs },
                { key: 'books', label: 'Saved Books', local: localSummary?.books ?? 0, cloud: cloudCounts?.books },
                { key: 'textbooks', label: 'Textbooks', local: (localSummary?.textbookItems ?? 0) + (localSummary?.textbookDistributions ?? 0), cloud: cloudCounts?.textbooks },
              ].map((stat) => {
                const pend = syncDiagnostics?.pendingByCollection?.[stat.key];
                const cur = syncDiagnostics?.cursors?.[stat.key];
                const pendingCount = pend?.count ?? 0;
                const errCount = pend?.errorCount ?? (cur?.lastError ? 1 : 0);
                const errMsg = pend?.sampleError || cur?.lastError;
                const lastIso = cur?.lastSyncedAtIso;
                const isCloudMatch = stat.cloud !== undefined && stat.cloud >= 0 && stat.cloud === stat.local;
                const badgeText = errCount > 0
                  ? `${errCount} Error${errCount > 1 ? 's' : ''}`
                  : pendingCount > 0
                  ? `${pendingCount} Pending`
                  : lastIso && isCloudMatch
                  ? 'Synced'
                  : lastIso
                  ? 'Checked'
                  : 'Idle';
                const badgeCls = errCount > 0
                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                  : pendingCount > 0
                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                  : lastIso && isCloudMatch
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  : 'bg-slate-200 text-slate-700 border-slate-300';

                return (
                  <div
                    key={stat.key}
                    className={`border rounded-lg p-2.5 ${
                      errCount > 0
                        ? 'bg-rose-50/50 border-rose-200'
                        : pendingCount > 0
                        ? 'bg-amber-50/40 border-amber-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                    title={errMsg || undefined}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold text-slate-700 truncate">{stat.label}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border shrink-0 ${badgeCls}`}>
                        {badgeText}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between mt-1.5 text-[11px] font-mono">
                      <span className="font-bold text-slate-800">Local: {stat.local}</span>
                      <span className={`font-bold ${
                        stat.cloud !== undefined && stat.cloud >= stat.local ? 'text-emerald-700' : 'text-blue-700'
                      }`}>
                        Cloud: {stat.cloud !== undefined && stat.cloud >= 0 ? stat.cloud : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-1 text-[10px] text-slate-500 font-mono">
                      <span className={pendingCount > 0 ? 'text-amber-700 font-bold' : ''}>
                        Pending: {pendingCount}
                      </span>
                      <span className="truncate ml-1">
                        {lastIso ? new Date(lastIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'No sync yet'}
                      </span>
                    </div>
                    {errMsg && (() => {
                      let displayErr = errMsg;
                      try {
                        const colonIdx = errMsg.indexOf('{');
                        if (colonIdx >= 0) {
                          const prefix = errMsg.slice(0, colonIdx).trim();
                          const parsed = JSON.parse(errMsg.slice(colonIdx));
                          const errText = parsed?.error || errMsg;
                          const errPath = parsed?.path ? ` @ ${parsed.path}` : '';
                          displayErr = `${prefix ? prefix + ' ' : ''}${errText}${errPath}`;
                        }
                      } catch {
                        // keep raw string
                      }
                      return (
                        <p className="mt-1 text-[9.5px] font-semibold text-rose-700 break-words line-clamp-2" title={errMsg}>
                          {displayErr}
                        </p>
                      );
                    })()}
                  </div>
                );
              })}
            </div>

            {migrationProgress && isMigrating && (
              <div className="space-y-1.5 bg-blue-50 border border-blue-200 rounded-lg p-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-blue-900">
                  <span className="truncate">{migrationProgress.label}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono">{migrationProgress.percent}%</span>
                    <button
                      type="button"
                      onClick={() => migrationAbortRef.current?.abort()}
                      className="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-[10.5px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
                <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-300"
                    style={{ width: `${migrationProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {migrationError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{migrationError}</span>
              </div>
            )}

            {migrationReport && (
              <div className={`p-3 rounded-lg border space-y-1.5 ${
                migrationReport.warnings && migrationReport.warnings.length > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}>
                <p className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 size={15} className={migrationReport.warnings?.length ? 'text-amber-600' : 'text-emerald-600'} />
                  Cloud Migration Complete &amp; Verified!
                </p>
                <p className="text-[11px]">{migrationReport.message}</p>
                {migrationReport.warnings && migrationReport.warnings.length > 0 && (
                  <ul className="text-[10.5px] list-disc list-inside space-y-0.5 pt-1 text-amber-800">
                    {migrationReport.warnings.slice(0, 6).map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {isAdmin ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={forceOverwriteMigration}
                    onChange={(e) => setForceOverwriteMigration(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Force re-upload all local records (overwrite existing cloud docs with local versions)</span>
                </label>
                <button
                  type="button"
                  onClick={handleRunCloudMigration}
                  disabled={isMigrating}
                  className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer shrink-0"
                >
                  {isMigrating ? <Loader2 size={15} className="animate-spin" /> : <Cloud size={15} />}
                  <span>{isMigrating ? 'Migrating to Cloud...' : 'Migrate Local Data to Cloud Firestore'}</span>
                </button>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 flex items-center gap-2">
                <Lock size={14} className="text-slate-500 shrink-0" />
                <span>Only the Admin (School Head) can execute full cloud migration or restore snapshots.</span>
              </div>
            )}
          </div>

          {/* Admin-Controlled Cloud Backup Snapshots */}
          {isAdmin && (
            <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck size={17} className="text-indigo-600" />
                    Admin Cloud Backup &amp; Restore Snapshots
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Save complete point-in-time snapshots in Cloud Firestore so only the Admin can restore the school database cleanly.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={snapshotLabelInput}
                    onChange={(e) => setSnapshotLabelInput(e.target.value)}
                    placeholder="Optional label (e.g. Before Annual Exams)"
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 w-56"
                  />
                  <button
                    type="button"
                    onClick={handleCreateCloudSnapshot}
                    disabled={isCreatingSnapshot}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {isCreatingSnapshot ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>Save Cloud Snapshot</span>
                  </button>
                </div>
              </div>

              {snapshotProgress && (isCreatingSnapshot || restoringSnapshotId) && (
                <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-indigo-900">
                    <span className="truncate">{snapshotProgress.stage}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono">{snapshotProgress.percent}%</span>
                      <button
                        type="button"
                        onClick={() => snapshotAbortRef.current?.abort()}
                        className="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-[10.5px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-indigo-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-200"
                      style={{ width: `${Math.min(100, Math.max(0, snapshotProgress.percent))}%` }}
                    />
                  </div>
                </div>
              )}

              {snapshotFeedback && (
                <div className="p-2.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 font-semibold">
                  {snapshotFeedback}
                </div>
              )}

              {isLoadingSnapshots ? (
                <div className="py-4 text-center text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 size={15} className="animate-spin" />
                  <span>Loading cloud backup snapshots...</span>
                </div>
              ) : cloudSnapshots.length === 0 ? (
                <p className="text-slate-500 italic py-2">No cloud backup snapshots saved yet. Click “Save Cloud Snapshot” above to create one.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {cloudSnapshots.map((snap) => (
                    <div key={snap.id} className="p-3 bg-white hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">{snap.label}</p>
                        <p className="text-[11px] text-slate-500">
                          {snap.createdAtText ? new Date(snap.createdAtText).toLocaleString() : 'Just now'} · By {snap.createdByEmail} ·
                          Students: {snap.summary?.students ?? 0}, Marks: {snap.summary?.marks ?? 0}, Certs: {snap.summary?.certificates ?? 0}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRestoreCloudSnapshot(snap)}
                          disabled={restoringSnapshotId === snap.id}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          {restoringSnapshotId === snap.id ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCloudSnapshot(snap)}
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 cursor-pointer"
                          title="Delete snapshot"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Total A to Z Verification Banner */}
          <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200 p-5 rounded-xl shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-200/60 pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-600 text-white rounded-lg shadow-xs">
                  <Database size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    Total A to Z Comprehensive School Database Backup
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                      100% Data Included
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Backup file mein app ka tamam data (General Register, Teachers, Marks, Letters, Textbooks, Exam Slips, OMR, Archive) A to Z mehfooz hota hai.
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[11px] font-mono font-bold text-emerald-700 bg-white px-3 py-1.5 rounded-lg border border-emerald-200 shadow-2xs inline-block">
                  {dbStats.totalKeys} Storage Records Active
                </span>
              </div>
            </div>

            {/* Urdu / Sindhi Institutional Assurance */}
            <div className="bg-white/80 backdrop-blur-xs p-3 rounded-lg border border-emerald-100 mb-4 text-slate-700 leading-relaxed">
              <p className="text-right font-sans text-xs text-emerald-900 font-semibold mb-1" dir="rtl">
                هي بيڪ اپ فائل اسڪول جي سڄي ڊيٽا (A کان Z تائين) مڪمل طور محفوظ ڪري ٿي، جنهن ۾ شاگردن جو جنرل رجسٽر، استادن جي لسٽ، نتيجا، امتحان سلپس، ڪتاب ۽ آفيس ليٽر شامل آهن.
              </p>
              <p className="text-[11px] text-slate-600">
                Download button par click karny se aap ki poori application ka mukammal backup JSON format mein download ho jata hai. Is file se kisi bhi waqt doosre device par ya naye browser par 100% data restore kiya ja sakta hai.
              </p>
            </div>

            {/* Live Data Coverage Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <GraduationCap size={15} className="text-blue-600" />
                  <span className="text-[11px] font-semibold">General Register</span>
                </div>
                <div className="text-base font-bold text-slate-900 font-mono">
                  {dbStats.studentsCount} <span className="text-[10px] font-normal text-slate-500">Students</span>
                </div>
                <span className="text-[9px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                  <Check size={10} /> Full Bio &amp; Photos
                </span>
              </div>

              <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <Users size={15} className="text-indigo-600" />
                  <span className="text-[11px] font-semibold">Faculty Staff</span>
                </div>
                <div className="text-base font-bold text-slate-900 font-mono">
                  {dbStats.teachersCount} <span className="text-[10px] font-normal text-slate-500">Teachers</span>
                </div>
                <span className="text-[9px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                  <Check size={10} /> Profiles &amp; Docs
                </span>
              </div>

              <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <Award size={15} className="text-amber-600" />
                  <span className="text-[11px] font-semibold">Marks &amp; Exams</span>
                </div>
                <div className="text-base font-bold text-slate-900 font-mono">
                  {dbStats.marksCount} <span className="text-[10px] font-normal text-slate-500">Mark Entries</span>
                </div>
                <span className="text-[9px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                  <Check size={10} /> Term &amp; Annual
                </span>
              </div>

              <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <FileText size={15} className="text-rose-600" />
                  <span className="text-[11px] font-semibold">HM Office Letters</span>
                </div>
                <div className="text-base font-bold text-slate-900 font-mono">
                  {dbStats.lettersCount} <span className="text-[10px] font-normal text-slate-500">Letters</span>
                </div>
                <span className="text-[9px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                  <Check size={10} /> Official Dispatches
                </span>
              </div>

              <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <BookOpen size={15} className="text-teal-600" />
                  <span className="text-[11px] font-semibold">Sindh Textbooks</span>
                </div>
                <div className="text-base font-bold text-slate-900 font-mono">
                  {dbStats.textbooksCount} <span className="text-[10px] font-normal text-slate-500">Items/Dist.</span>
                </div>
                <span className="text-[9px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                  <Check size={10} /> Stock &amp; Student Issues
                </span>
              </div>

              <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <Printer size={15} className="text-violet-600" />
                  <span className="text-[11px] font-semibold">Exam Slips &amp; Dates</span>
                </div>
                <div className="text-base font-bold text-slate-900 font-mono">
                  {dbStats.examSlipsCount} <span className="text-[10px] font-normal text-slate-500">Papers</span>
                </div>
                <span className="text-[9px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                  <Check size={10} /> Timetable &amp; Sessions
                </span>
              </div>

              <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <HardDrive size={15} className="text-cyan-600" />
                  <span className="text-[11px] font-semibold">Digital Archive</span>
                </div>
                <div className="text-base font-bold text-slate-900 font-mono">
                  {dbStats.archiveCount} <span className="text-[10px] font-normal text-slate-500">Vault Docs</span>
                </div>
                <span className="text-[9px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                  <Check size={10} /> Permanent Scans
                </span>
              </div>

              <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <FileCheck size={15} className="text-emerald-600" />
                  <span className="text-[11px] font-semibold">Raw Storage Dump</span>
                </div>
                <div className="text-base font-bold text-slate-900 font-mono">
                  100% <span className="text-[10px] font-normal text-slate-500">Coverage</span>
                </div>
                <span className="text-[9px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                  <Check size={10} /> All LocalStorage Keys
                </span>
              </div>
            </div>
          </div>

          {/* Google Drive Cloud Backup */}
          <GoogleDriveBackupCard schoolName={formData.schoolName} />

          {backupUiFeedback && (
            <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              backupUiFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              {backupUiFeedback.type === 'success' ? (
                <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle size={15} className="shrink-0 text-rose-600" />
              )}
              <span>{backupUiFeedback.text}</span>
            </div>
          )}

          {/* Export & Import Action Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-xs space-y-4 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Download size={16} className="text-blue-600" />
                  Download Total A to Z Backup (JSON)
                </h3>
                <p className="text-slate-500 leading-relaxed mt-1">
                  Generates an all-inclusive JSON snapshot containing every single module: General Register students, faculty staff, examination results, HM office letters, textbooks, exam slip timetables, certificates, OMR logs, and settings.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200 font-semibold">Students GR</span>
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200 font-semibold">Teachers</span>
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200 font-semibold">
                    Attendance ({dbStats.attendanceCount + dbStats.teacherAttendanceCount})
                  </span>
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200 font-semibold">Office Letters</span>
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200 font-semibold">Exam Slips</span>
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200 font-semibold">Textbooks</span>
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200 font-semibold">Marks</span>
                </div>
              </div>

              <div className="space-y-2.5">
                {exportProgress && isExporting && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-blue-900">
                      <span className="truncate">{exportProgress.stage}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono">{exportProgress.percent}%</span>
                        <button
                          type="button"
                          onClick={() => exportAbortRef.current?.abort()}
                          className="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-[10.5px] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                    <div className="w-full h-1.5 bg-blue-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(0, exportProgress.percent))}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  onClick={handleExportJSON}
                  disabled={isExporting}
                  className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isExporting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Preparing Backup ({exportProgress?.percent ?? 0}%)...</span>
                    </>
                  ) : (
                    <>
                      <Download size={16} />
                      <span>Download Total A to Z Backup File</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-xs space-y-4 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Upload size={16} className="text-emerald-600" />
                  Restore School Database from Backup
                </h3>
                <p className="text-slate-500 leading-relaxed mt-1">
                  Upload a previously exported JSON backup file to immediately restore all school records. Both legacy backups and modern Total A to Z backups are supported seamlessly.
                </p>
                <div className="mt-3 text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 p-2 rounded-lg font-medium">
                  ✓ Off-thread background restore with safe cancellation and database integrity verification.
                </div>
              </div>

              <div className="space-y-2.5">
                {importProgress && isImporting && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-900">
                      <span className="truncate">{importProgress.stage}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono">{importProgress.percent}%</span>
                        {importProgress.percent < 82 && (
                          <button
                            type="button"
                            onClick={() => importAbortRef.current?.abort()}
                            className="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-[10.5px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-1.5 bg-emerald-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(0, importProgress.percent))}%` }}
                      />
                    </div>
                  </div>
                )}

                <label className={`w-full py-2.5 rounded-lg font-semibold flex items-center justify-center gap-2 border shadow-xs transition-colors ${
                  isImporting || !isAdmin
                    ? 'bg-slate-200 text-slate-500 border-slate-300 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 cursor-pointer'
                }`}>
                  {isImporting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Restoring ({importProgress?.percent ?? 0}%)...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={16} />
                      <span>{isAdmin ? 'Select & Restore Backup JSON File' : 'Admin Only Restore'}</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleImportJSON}
                    disabled={isImporting || !isAdmin}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {isAdmin && (
              <div className="md:col-span-2 bg-rose-50/60 border border-rose-200 p-5 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-rose-900 flex items-center gap-2">
                    <ShieldAlert size={16} />
                    Reset Application to Default Seed Records
                  </h3>
                  <p className="text-slate-600 text-xs mt-1">
                    Restore the clean initial dataset for Government Boys Elementary Lower Secondary School AGSPM. This will remove custom additions and revert to standard school defaults.
                  </p>
                </div>

                <button
                  onClick={onResetAllData}
                  className="px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-xs shrink-0 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw size={16} />
                  <span>Reset Database</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: User Accounts & Admin Roles */}
      {activeTab === 'users' && (
        <div className="space-y-5 text-xs">
          <div className="bg-white border border-slate-200 p-6 rounded-xl shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck size={18} className="text-emerald-600" />
                  Cloud Accounts, Role Permissions &amp; Staff Directory
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Multi-user Cloud Firestore access for Admin (School Head) and Teachers (Teacher 1, Teacher 2, Teacher 3) with Firestore Security Rule enforcement.
                </p>
              </div>
              {currentUser && (
                <div className="text-right">
                  <span className="text-xs font-bold text-slate-900">{currentUser.name}</span>
                  <span className="block text-[11px] font-mono text-slate-500">
                    {currentUser.email || `@${currentUser.username}`} · {currentUser.displayRoleLabel || getRoleDisplayLabel(currentUser.role)}
                  </span>
                </div>
              )}
            </div>

            {currentUser && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div>
                  <span className="block text-[10px] font-semibold text-slate-500">Full Name</span>
                  <span className="font-bold text-slate-900">{currentUser.name}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold text-slate-500">Cloud Email / Username</span>
                  <span className="font-mono font-bold text-slate-900 break-all">
                    {currentUser.email || `@${currentUser.username}`}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold text-slate-500">Mobile &amp; CNIC</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900">
                    {currentUser.mobileNumber || '—'} {currentUser.cnic ? `· ${currentUser.cnic}` : ''}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold text-slate-500">Active Role</span>
                  <span className={`font-bold ${isAdmin ? 'text-emerald-700' : 'text-blue-700'}`}>
                    {currentUser.displayRoleLabel || getRoleDisplayLabel(currentUser.role)}
                  </span>
                </div>
              </div>
            )}

            {onOpenShareModal && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-blue-950">Share App &amp; Sign In on Another Device</p>
                  <p className="text-[11px] text-blue-800 mt-0.5">
                    Generate a QR code or WhatsApp link for Teacher 1, Teacher 2, and Teacher 3 to open this portal on their phone or PC, or download the Android APK kit.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenShareModal('share')}
                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Share2 size={14} />
                    <span>Share &amp; Login</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenShareModal('apk')}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Download size={14} />
                    <span>Android APK Kit</span>
                  </button>
                </div>
              </div>
            )}

            {userRoleNotice && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold flex items-center gap-2">
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                <span>{userRoleNotice}</span>
              </div>
            )}

            {staffError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{staffError}</span>
              </div>
            )}

            {isAdmin ? (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Authorized Teacher &amp; Staff Slots (Teacher 1, Teacher 2, Teacher 3 &amp; Custom)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Assign each teacher’s exact Google email address so they can sign in securely and receive real-time school updates.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={loadCloudStaff}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw size={13} className={isLoadingStaff ? 'animate-spin' : ''} />
                      <span>Refresh</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openStaffEditor({
                          id: `staff_${Date.now()}`,
                          role: 'teacher',
                          displayRoleLabel: 'Teacher',
                          name: '',
                          designation: 'PST / JEST'
                        })
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus size={14} />
                      <span>Add Staff Account</span>
                    </button>
                  </div>
                </div>

                {/* Quick Teacher 1 / 2 / 3 Slot Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {DEFAULT_TEACHER_SLOT_PRESETS.map((preset) => {
                    const existing = cloudStaff.find((s) => s.id === preset.slotId);
                    return (
                      <div
                        key={preset.slotId}
                        className={`p-4 rounded-xl border transition-all space-y-2.5 ${
                          existing
                            ? existing.isActive
                              ? 'bg-white border-emerald-200 shadow-2xs'
                              : 'bg-rose-50/40 border-rose-200'
                            : 'bg-slate-50 border-dashed border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                              {preset.displayRoleLabel}
                            </span>
                            <h5 className="font-bold text-slate-900 text-sm">
                              {existing ? existing.name : 'Not Assigned Yet'}
                            </h5>
                            <p className="text-[11px] font-mono text-slate-600 break-all mt-0.5">
                              {existing?.email || 'Click Assign Email below'}
                            </p>
                          </div>
                          {existing && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                existing.isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {existing.isActive ? 'Active' : 'Inactive'}
                            </span>
                          )}
                        </div>

                        {existing && (
                          <div className="text-[10px] text-slate-500">
                            {existing.linkedUid ? '✓ Verified & Signed In' : 'Pending first Google sign-in'} ·{' '}
                            {Object.values(existing.permissions).filter(Boolean).length} permissions enabled
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              openStaffEditor({
                                id: preset.slotId,
                                role: preset.role,
                                displayRoleLabel: preset.displayRoleLabel,
                                name: preset.defaultName,
                                designation: preset.defaultDesignation,
                                existing
                              })
                            }
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Edit3 size={12} />
                            <span>{existing ? 'Edit & Permissions' : `Setup ${preset.displayRoleLabel}`}</span>
                          </button>
                          {existing && (
                            <button
                              type="button"
                              onClick={() => handleToggleStaffActive(existing)}
                              className={`py-1.5 px-2.5 rounded-lg font-bold border flex items-center gap-1 cursor-pointer ${
                                existing.isActive
                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                              }`}
                              title={existing.isActive ? 'Deactivate Teacher' : 'Activate Teacher'}
                            >
                              <Power size={12} />
                              <span>{existing.isActive ? 'Deactivate' : 'Activate'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Inline Editor Form */}
                {editingStaff && (
                  <form
                    onSubmit={handleSaveCloudStaff}
                    className="bg-slate-50 border-2 border-blue-300 rounded-xl p-5 space-y-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                      <h5 className="text-sm font-bold text-slate-900">
                        Configure Staff Account: {editingStaff.displayRoleLabel}
                      </h5>
                      <button
                        type="button"
                        onClick={() => setEditingStaff(null)}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Authorized Email Address *</label>
                        <input
                          type="email"
                          required
                          value={editingStaff.email}
                          onChange={(e) => setEditingStaff({ ...editingStaff, email: e.target.value })}
                          placeholder="teacher@gmail.com"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                        <input
                          type="text"
                          required
                          value={editingStaff.name}
                          onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                          placeholder="e.g. Sir Altaf Hussain"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Role / Slot</label>
                        <select
                          value={editingStaff.role}
                          onChange={(e) => {
                            const nextRole = e.target.value as Exclude<UserRole, 'user'>;
                            setEditingStaff({
                              ...editingStaff,
                              role: nextRole,
                              displayRoleLabel: getRoleDisplayLabel(nextRole),
                              permissions: resolveEffectivePermissions(nextRole, editingStaff.permissions)
                            });
                          }}
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 font-semibold"
                        >
                          <option value="teacher_1">Teacher 1</option>
                          <option value="teacher_2">Teacher 2</option>
                          <option value="teacher_3">Teacher 3</option>
                          <option value="teacher">Teacher (General)</option>
                          <option value="admin">Admin (School Head / Co-Admin)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                        <input
                          type="text"
                          value={editingStaff.designation}
                          onChange={(e) => setEditingStaff({ ...editingStaff, designation: e.target.value })}
                          placeholder="PST / JEST / HST"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Mobile Number</label>
                        <input
                          type="text"
                          value={editingStaff.mobileNumber}
                          onChange={(e) => setEditingStaff({ ...editingStaff, mobileNumber: e.target.value })}
                          placeholder="03001234567"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">CNIC</label>
                        <input
                          type="text"
                          value={editingStaff.cnic}
                          onChange={(e) => setEditingStaff({ ...editingStaff, cnic: e.target.value })}
                          placeholder="41504-1234567-1"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono text-xs text-slate-900"
                        />
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingStaff.isActive}
                        onChange={(e) => setEditingStaff({ ...editingStaff, isActive: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>Account Active (Uncheck to suspend access immediately)</span>
                    </label>

                    <div className="space-y-2">
                      <p className="font-bold text-slate-800">Role Permissions (Enforced by Cloud Firestore Rules):</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {PERMISSION_LABELS.map((perm) => {
                          const enabled = Boolean(editingStaff.permissions[perm.key]);
                          const lockedAdmin = editingStaff.role === 'admin';
                          return (
                            <button
                              key={perm.key}
                              type="button"
                              disabled={lockedAdmin}
                              onClick={() =>
                                setEditingStaff({
                                  ...editingStaff,
                                  permissions: {
                                    ...editingStaff.permissions,
                                    [perm.key]: !enabled
                                  }
                                })
                              }
                              className={`text-left p-2.5 rounded-lg border flex items-start gap-2 transition-colors ${
                                enabled
                                  ? perm.sensitive
                                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                                    : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                  : 'bg-white border-slate-200 text-slate-600'
                              } ${lockedAdmin ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              {enabled ? (
                                <CheckSquare size={15} className="shrink-0 mt-0.5 text-emerald-600" />
                              ) : (
                                <Square size={15} className="shrink-0 mt-0.5 text-slate-400" />
                              )}
                              <div>
                                <p className="font-bold text-[11px]">{perm.label}</p>
                                <p className="text-[10px] opacity-80 leading-snug">{perm.description}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingStaff(null)}
                        className="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingStaff}
                        className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {isSavingStaff ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        <span>Save Cloud Staff Account</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Full Cloud Staff Directory Table */}
                {cloudStaff.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                          <th className="py-2.5 px-4">Staff Member</th>
                          <th className="py-2.5 px-3">Email</th>
                          <th className="py-2.5 px-3">Role</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {cloudStaff.map((staff) => (
                          <tr key={staff.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-bold text-slate-900">
                              {staff.name}
                              {staff.designation && (
                                <span className="block text-[10px] font-normal text-slate-500">{staff.designation}</span>
                              )}
                            </td>
                            <td className="py-3 px-3 font-mono text-slate-700">{staff.email}</td>
                            <td className="py-3 px-3 font-semibold text-blue-700">{staff.displayRoleLabel}</td>
                            <td className="py-3 px-3">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  staff.isActive
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {staff.isActive ? 'Active' : 'Deactivated'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {staff.id !== 'slot-admin' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openStaffEditor({
                                          id: staff.id,
                                          role: staff.role === 'user' ? 'teacher' : staff.role,
                                          displayRoleLabel: staff.displayRoleLabel,
                                          existing: staff
                                        })
                                      }
                                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleStaffActive(staff)}
                                      className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold cursor-pointer"
                                    >
                                      {staff.isActive ? 'Deactivate' : 'Activate'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteStaff(staff)}
                                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                      title="Remove staff access"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </>
                                )}
                                {staff.id === 'slot-admin' && (
                                  <span className="text-[10px] font-semibold text-emerald-700">Primary Admin</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Legacy Offline Local Directory (Preserved) */}
                {registeredUsers.length > 0 && (
                  <details className="border border-slate-200 rounded-xl bg-slate-50/50">
                    <summary className="px-4 py-3 font-bold text-slate-700 cursor-pointer select-none">
                      Legacy Local Offline Accounts ({registeredUsers.length})
                    </summary>
                    <div className="overflow-x-auto border-t border-slate-200 bg-white rounded-b-xl">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                            <th className="py-2.5 px-4">Full Name</th>
                            <th className="py-2.5 px-3">Username</th>
                            <th className="py-2.5 px-3">Mobile Number</th>
                            <th className="py-2.5 px-3">CNIC</th>
                            <th className="py-2.5 px-3">Role</th>
                            <th className="py-2.5 px-4 text-right">Manage Role</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {registeredUsers.map((usr, index) => (
                            <tr key={usr.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4 font-bold text-slate-900">
                                {usr.name}
                                {index === 0 && (
                                  <span className="ml-2 text-[10px] font-semibold text-emerald-700">
                                    · First Account
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono text-slate-700">@{usr.username}</td>
                              <td className="py-3 px-3 font-mono tabular-nums text-slate-700">{usr.mobileNumber}</td>
                              <td className="py-3 px-3 font-mono tabular-nums text-slate-700">{usr.cnic}</td>
                              <td className="py-3 px-3 font-semibold">
                                <span className={usr.role === 'admin' ? 'text-emerald-700' : 'text-slate-600'}>
                                  {usr.role === 'admin' ? 'Admin' : 'User'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextRole: UserRole = usr.role === 'admin' ? 'user' : 'admin';
                                    const res = updateAppUserRole(usr.id, nextRole);
                                    if ('error' in res) {
                                      setUserRoleNotice(res.error);
                                      return;
                                    }
                                    setRegisteredUsers(res.users);
                                    if (currentUser && usr.id === currentUser.id && onCurrentUserUpdate) {
                                      onCurrentUserUpdate({ ...currentUser, role: nextRole });
                                    }
                                    setUserRoleNotice(`Updated ${usr.name} to ${nextRole === 'admin' ? 'Admin' : 'User'}.`);
                                  }}
                                  className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {usr.role === 'admin' ? 'Set User' : 'Make Admin'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 flex items-center gap-2.5">
                  <UserCheck size={16} className="text-blue-600 shrink-0" />
                  <span>
                    You are signed in as <strong>{currentUser?.displayRoleLabel || getRoleDisplayLabel(currentUser?.role)}</strong>. Only the Admin (School Head) can create, activate, deactivate, or edit staff accounts.
                  </span>
                </div>
                {currentUser?.permissions && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {PERMISSION_LABELS.map((perm) => {
                      const has = Boolean(currentUser.permissions?.[perm.key]);
                      return (
                        <div
                          key={perm.key}
                          className={`p-2.5 rounded-lg border flex items-center gap-2 ${
                            has ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-400'
                          }`}
                        >
                          {has ? <CheckCircle2 size={14} className="text-emerald-600 shrink-0" /> : <Lock size={14} className="shrink-0" />}
                          <span className="font-semibold text-[11px]">{perm.label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
