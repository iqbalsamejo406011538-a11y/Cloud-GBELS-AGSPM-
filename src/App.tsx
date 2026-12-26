import React, { useState, useEffect, useRef } from 'react';
import { StorageService } from './lib/storage';
import { hydrateHolidaysFromVaultAsync } from './lib/holidays';
import { generateOutwardNumber, generateFullOutwardNo, sortOutwardRecords } from './lib/utils';
import { loadPermanentArchive, loadAllPermanentStudentMedia, loadAllPermanentTeacherMedia } from './lib/indexedDBStorage';
import { initGlobalDriveAutoSync, initGoogleDriveAuth } from './lib/googleDriveBackup';
import {
  Student,
  Teacher,
  AttendanceRecord,
  TeacherAttendance,
  MarksRecord,
  SubjectItem,
  QuestionItem,
  CertificateRecord,
  LeaveRequest,
  OutwardDakRecord,
  InstitutionalSettings,
  NavigationTab,
  WeeklyTimetable,
  DigitalArchiveEntry,
  TextbookItem,
  TextbookDistributionRecord,
  SchoolRequirementEstimate,
  StudentTestRecord,
  SmsLogEntry,
  SmsSettingsConfig,
  AppUser
} from './types';
import {
  ACTIVE_SESSION_STORAGE_KEY,
  consumeIncomingDeviceShareFromUrl,
  getActiveAuthenticatedUser,
  persistCloudUserSession,
  restoreAuthenticatedUserAsync,
  signOutUser,
  warmOfflineAppCache
} from './lib/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, logOut } from './lib/firebase';
import { isAdminRole } from './lib/cloudRbac';
import {
  CLOUD_NOTICE_EVENT,
  CLOUD_SYNC_COMPLETED_EVENT,
  flushPendingCloudSyncs,
  getAutoSyncIntervalMs,
  hasAnyPendingCloudData,
  initCloudAutoUploadOnReconnect,
  refreshSyncMetricsFromIndexedDB,
  resetCloudSyncCaches,
  resolveCloudIdentityOnAuth,
  runBidirectionalSync,
  subscribeSchoolCloudData,
  syncArchiveToCloud,
  syncAttendanceToCloud,
  syncCertificatesToCloud,
  syncEstimatesToCloud,
  syncInstitutionalSettingsToCloud,
  syncLeavesToCloud,
  syncMarksToCloud,
  syncOutwardToCloud,
  syncQuestionsToCloud,
  syncSharedConfigDoc,
  syncSmsLogsToCloud,
  syncSmsSettingsToCloud,
  syncStudentTestsToCloud,
  syncStudentsToCloud,
  syncSubjectsToCloud,
  syncTeacherAttendanceToCloud,
  syncTeachersToCloud,
  syncTextbookItemsToCloud,
  syncTimetablesToCloud,
  type CloudSchoolCallbacks,
} from './lib/firestoreSync';
import {
  dedupeAttendanceRecords,
  dedupeTeacherAttendanceRecords,
  reconcileVaultAndMirrorStartupAsync,
} from './lib/bidirectionalSyncCore';
import {
  LOCAL_MIGRATION_MARKER_KEY,
  getCloudMigrationStatus,
  migrateAllLocalDataToCloud
} from './lib/firestoreMigration';
import {
  SCHOOL_GEOFENCE_RADIUS_FEET,
  SCHOOL_LOCATION_UPDATED_EVENT,
  useSchoolGeofence
} from './lib/geofence';
import {
  GeofenceVoiceZone,
  initGeofenceVoiceEngine,
  speakGeofenceZoneAlert
} from './lib/voiceAlert';
import { AlertTriangle, CheckCircle2, Cloud, ExternalLink, MessageSquareText, Smartphone, X } from 'lucide-react';
import {
  buildAbsentSmsLog,
  buildAdmissionSmsLog,
  buildCertificateSmsLog,
  buildCommonBatchMessageFromLogs,
  buildDeviceSmsUri,
  buildGroupDeviceSmsUri,
  buildGroupSmsBatches,
  buildResultSmsLog,
  buildVacationSmsLog,
  DEFAULT_SIM_PHONE_NUMBER,
  DEFAULT_SMS_SENDER_ID,
  isValidParentMobile,
  mergeSmsSettings
} from './lib/sindhiSms';
import { UpperOfficeInsertHandlers } from './components/UpperOfficeScannerModal';

// Components
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { GeneralAIAssistant } from './components/GeneralAIAssistant';
import { AuthScreen } from './components/AuthScreen';
import { ShareAppModal } from './components/ShareAppModal';

// Views
import { DashboardView } from './views/DashboardView';
import { StudentsView } from './views/StudentsView';
import { GeneralRegisterView } from './views/GeneralRegisterView';
import { ClassEnrollmentView } from './views/ClassEnrollmentView';
import { AttendanceView } from './views/AttendanceView';
import { TeachersView } from './views/TeachersView';
import { TeacherAttendanceView } from './views/TeacherAttendanceView';
import { LeaveManagementView } from './views/LeaveManagementView';
import { ExamsMarksView } from './views/ExamsMarksView';
import { ResultManagementView } from './views/ResultManagementView';
import { AnnualResultSheetView } from './views/AnnualResultSheetView';
import { ProgressReportView } from './views/ProgressReportView';
import { QuestionBankView } from './views/QuestionBankView';
import { PaperGeneratorView } from './views/PaperGeneratorView';
import { OMRScannerView } from './views/OMRScannerView';
import { CertificateCenterView } from './views/CertificateCenterView';
import { OutwardRegisterView } from './views/OutwardRegisterView';
import { SettingsView } from './views/SettingsView';
import { PhotoStudioView } from './views/PhotoStudioView';
import { AIBookScannerView } from './views/AIBookScannerView';
import { BispSlipView } from './views/BispSlipView';
import { ReportsAnalyticsView } from './views/ReportsAnalyticsView';
import { SearchPrintView } from './views/SearchPrintView';
import { DataImportView } from './views/DataImportView';
import { OfficeLettersView } from './views/OfficeLettersView';
import { ExamSlipView } from './views/ExamSlipView';
import { TimetableManagementView } from './views/TimetableManagementView';
import { DigitalArchiveView } from './views/DigitalArchiveView';
import { SignatureStampView } from './views/SignatureStampView';
import { QRBarcodeView } from './views/QRBarcodeView';
import { GoogleHubView } from './views/GoogleHubView';
import PosterMakerView from './views/PosterMakerView';
import { MCQMarksheetView } from './views/MCQMarksheetView';
import { TextbookDistributionView } from './views/TextbookDistributionView';
import { SchoolEstimatesView } from './views/SchoolEstimatesView';
import { SchoolCalendarView } from './views/SchoolCalendarView';
import { SmsCenterView } from './views/SmsCenterView';
import { OfflineQRAttendanceModal } from './components/OfflineQRAttendanceModal';

export function App() {
  // Offline-first + Firebase Cloud Auth State
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => getActiveAuthenticatedUser());
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [unauthorizedInfo, setUnauthorizedInfo] = useState<{
    email: string;
    reason: 'not_authorized' | 'deactivated' | 'email_unverified';
  } | null>(null);
  const [cloudNotice, setCloudNotice] = useState<{
    type: 'info' | 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const currentUserRef = useRef<AppUser | null>(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Navigation State
  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [selectedReportStudentId, setSelectedReportStudentId] = useState<string | undefined>(undefined);
  const [isGlobalQrAttendanceOpen, setIsGlobalQrAttendanceOpen] = useState(false);
  const [shareModalState, setShareModalState] = useState<{ open: boolean; section: 'share' | 'apk' }>({
    open: false,
    section: 'share'
  });

  // Application Data States
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [teacherAttendance, setTeacherAttendance] = useState<TeacherAttendance[]>([]);
  const [marksRecords, setMarksRecords] = useState<MarksRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [outwardRecords, setOutwardRecords] = useState<OutwardDakRecord[]>([]);
  const [timetables, setTimetables] = useState<WeeklyTimetable[]>([]);
  const [archive, setArchive] = useState<DigitalArchiveEntry[]>([]);
  const [estimates, setEstimates] = useState<SchoolRequirementEstimate[]>([]);
  const [studentTestRecords, setStudentTestRecords] = useState<StudentTestRecord[]>([]);
  const [smsLogs, setSmsLogs] = useState<SmsLogEntry[]>([]);
  const outwardRecordsRef = useRef<OutwardDakRecord[]>([]);
  const archiveRef = useRef<DigitalArchiveEntry[]>([]);
  const studentTestRecordsRef = useRef<StudentTestRecord[]>([]);
  const smsLogsRef = useRef<SmsLogEntry[]>([]);
  const attendanceRef = useRef<AttendanceRecord[]>([]);
  const teacherAttendanceRef = useRef<TeacherAttendance[]>([]);
  const marksRecordsRef = useRef<MarksRecord[]>([]);
  useEffect(() => {
    outwardRecordsRef.current = outwardRecords;
  }, [outwardRecords]);
  useEffect(() => {
    archiveRef.current = archive;
  }, [archive]);
  useEffect(() => {
    studentTestRecordsRef.current = studentTestRecords;
  }, [studentTestRecords]);
  useEffect(() => {
    smsLogsRef.current = smsLogs;
  }, [smsLogs]);
  useEffect(() => {
    attendanceRef.current = attendance;
  }, [attendance]);
  useEffect(() => {
    teacherAttendanceRef.current = teacherAttendance;
  }, [teacherAttendance]);
  useEffect(() => {
    marksRecordsRef.current = marksRecords;
  }, [marksRecords]);

  const [smsSettings, setSmsSettings] = useState<SmsSettingsConfig>(() =>
    mergeSmsSettings(StorageService.getSmsSettings())
  );
  const [smsBannerPrompt, setSmsBannerPrompt] = useState<{
    count: number;
    label: string;
    latestSms?: SmsLogEntry;
    batchLogs?: SmsLogEntry[];
    deliveryState?: 'sending' | 'auto_sent' | 'needs_gateway' | 'offline_ready' | 'failed';
    sentCount?: number;
    senderId?: string;
    statusNote?: string;
  } | null>(null);
  const [settings, setSettings] = useState<InstitutionalSettings>(StorageService.getSettings());
  const [showGmpQuotaBanner, setShowGmpQuotaBanner] = useState(false);

  const studentsRef = useRef<Student[]>(students);
  const settingsRef = useRef<InstitutionalSettings>(settings);
  const smsSettingsRef = useRef<SmsSettingsConfig>(smsSettings);
  useEffect(() => {
    studentsRef.current = students;
  }, [students]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    smsSettingsRef.current = smsSettings;
  }, [smsSettings]);

  // Listen for Google Maps Platform Case A Quota Exceeded events
  useEffect(() => {
    const onQuotaExceeded = () => setShowGmpQuotaBanner(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Global 100% Offline 100-Feet School Radius Geofence + Instant Clear Voice Alert across ALL screens
  const geofence = useSchoolGeofence(settings, SCHOOL_GEOFENCE_RADIUS_FEET, Boolean(currentUser));
  const lastVoiceZoneRef = useRef<GeofenceVoiceZone | null>(null);

  useEffect(() => {
    return initGeofenceVoiceEngine();
  }, []);

  useEffect(() => {
    if (!currentUser) {
      lastVoiceZoneRef.current = null;
      return;
    }
    if (geofence.isFromCachedFix) return;
    if (geofence.status !== 'inside' && geofence.status !== 'outside') return;

    if (lastVoiceZoneRef.current !== geofence.status) {
      lastVoiceZoneRef.current = geofence.status;
      speakGeofenceZoneAlert(geofence.status);
    }
  }, [currentUser, geofence.status, geofence.isFromCachedFix]);

  // Initialize persistent Google Drive auth + global offline-queued auto-backup + Cloud reconnect auto-upload
  useEffect(() => {
    const stopDriveAuth = initGoogleDriveAuth();
    const stopAutoSync = initGlobalDriveAutoSync();
    const stopCloudAutoUpload = initCloudAutoUploadOnReconnect();
    return () => {
      stopDriveAuth();
      stopAutoSync();
      stopCloudAutoUpload();
    };
  }, []);

  const [textbookItems, setTextbookItems] = useState<TextbookItem[]>(() => {
    const saved = localStorage.getItem('school_textbook_items');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return [
      { id: 'tb-1', bookName: 'Sindhi Text Book (Class 1)', subjectOrCategory: 'Sindhi', classLevel: 'Class 1', totalStock: 120, distributedCount: 45 },
      { id: 'tb-2', bookName: 'English Text Book (Class 1)', subjectOrCategory: 'English', classLevel: 'Class 1', totalStock: 120, distributedCount: 48 },
      { id: 'tb-3', bookName: 'Mathematics (Class 1)', subjectOrCategory: 'Math', classLevel: 'Class 1', totalStock: 120, distributedCount: 46 },
      { id: 'tb-4', bookName: 'Islamiat / Nazra Quran (Class 1)', subjectOrCategory: 'Islamiat', classLevel: 'Class 1', totalStock: 120, distributedCount: 45 },
      { id: 'tb-5', bookName: 'Sindhi Text Book (Class 5)', subjectOrCategory: 'Sindhi', classLevel: 'Class 5', totalStock: 150, distributedCount: 88 },
      { id: 'tb-6', bookName: 'General Science (Class 5)', subjectOrCategory: 'Science', classLevel: 'Class 5', totalStock: 150, distributedCount: 90 },
      { id: 'tb-7', bookName: 'Mathematics (Class 5)', subjectOrCategory: 'Math', classLevel: 'Class 5', totalStock: 150, distributedCount: 85 },
      { id: 'tb-8', bookName: 'Free School Bag & Stationery Kit', subjectOrCategory: 'Stationery', classLevel: 'Class 1', totalStock: 200, distributedCount: 140 },
      { id: 'tb-9', bookName: 'Free Student Uniform Set', subjectOrCategory: 'Uniform', classLevel: 'Class 2', totalStock: 180, distributedCount: 120 }
    ];
  });

  const [textbookDistributionRecords, setTextbookDistributionRecords] = useState<TextbookDistributionRecord[]>(() => {
    const saved = localStorage.getItem('school_textbook_dist_records');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return [];
  });

  const canDeleteRecords =
    isAdminRole(currentUser?.role) || Boolean(currentUser?.permissions?.canDeleteRecords);
  const canEditSettings =
    isAdminRole(currentUser?.role) || Boolean(currentUser?.permissions?.canEditSettings);

  const showNotice = (type: 'info' | 'success' | 'warning' | 'error', message: string) => {
    setCloudNotice({ type, message });
  };

  const pushCloudAsync = (promise: Promise<any>, moduleLabel: string) => {
    promise.catch((err: any) => {
      console.warn(`Cloud sync warning (${moduleLabel}):`, err);
      const msg = String(err?.message || '');
      if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
        showNotice('warning', `Permission denied while saving ${moduleLabel} to Cloud. Ask Admin if you need write access.`);
      } else if (typeof navigator === 'undefined' || navigator.onLine) {
        showNotice('warning', `Could not sync ${moduleLabel} right now — saved locally and queued.`);
      }
    });
  };

  const handleSaveTextbookItems = (items: TextbookItem[]) => {
    setTextbookItems(items);
    localStorage.setItem('school_textbook_items', JSON.stringify(items));
    pushCloudAsync(syncTextbookItemsToCloud(items, textbookDistributionRecords, canDeleteRecords), 'Textbooks');
  };

  const handleSaveTextbookDistributionRecords = (records: TextbookDistributionRecord[]) => {
    setTextbookDistributionRecords(records);
    localStorage.setItem('school_textbook_dist_records', JSON.stringify(records));
    pushCloudAsync(syncTextbookItemsToCloud(textbookItems, records, canDeleteRecords), 'Textbook Distributions');
  };

  // Load data from Storage, subscribe to Firebase Auth + real-time Firestore cloud sync
  useEffect(() => {
    let stopCloudListeners: (() => void) | null = null;
    let cancelled = false;

    const onCloudNotice = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail?.message) {
        setCloudNotice({ type: detail.type || 'info', message: detail.message });
      }
    };
    window.addEventListener(CLOUD_NOTICE_EVENT, onCloudNotice);

    const onPermissionsUpdated = (ev: Event) => {
      const rec = (ev as CustomEvent)?.detail;
      if (!rec) return;
      setCurrentUser(prev => {
        if (!prev) return prev;
        const next: AppUser = {
          ...prev,
          name: rec.name || prev.name,
          role: rec.role || prev.role,
          displayRoleLabel: rec.displayRoleLabel || prev.displayRoleLabel,
          permissions: rec.permissions || prev.permissions,
          isActive: rec.isActive !== false
        };
        persistCloudUserSession(next);
        return next;
      });
    };
    window.addEventListener('gbels-staff-permissions-updated', onPermissionsUpdated);

    const buildMirrorCallbacks = (
      onAuthorizationRevoked?: CloudSchoolCallbacks['onAuthorizationRevoked']
    ): CloudSchoolCallbacks => ({
      onStudents: (items) => setStudents(items),
      onTeachers: (items) => setTeachers(items),
      onAttendance: (items) => {
        const clean = dedupeAttendanceRecords(items);
        attendanceRef.current = clean;
        setAttendance(clean);
      },
      onTeacherAttendance: (items) => {
        const clean = dedupeTeacherAttendanceRecords(items);
        teacherAttendanceRef.current = clean;
        setTeacherAttendance(clean);
      },
      onLeaves: (items) => setLeaves(items),
      onSubjects: (items) => setSubjects(items),
      onMarks: (items) => {
        marksRecordsRef.current = items;
        setMarksRecords(items);
      },
      onStudentTests: (items) => {
        studentTestRecordsRef.current = items;
        setStudentTestRecords(items);
      },
      onQuestions: (items) => setQuestions(items),
      onCertificates: (items) => setCertificates(items),
      onOutward: (items) => {
        outwardRecordsRef.current = items;
        setOutwardRecords(items);
      },
      onArchive: (items) => {
        archiveRef.current = items;
        setArchive(items);
      },
      onTimetables: (items) => setTimetables(items),
      onEstimates: (items) => setEstimates(items),
      onSmsLogs: (items) => {
        smsLogsRef.current = items;
        setSmsLogs(items);
      },
      onSettings: (cfg) => setSettings(cfg),
      onSmsSettings: (cfg) => setSmsSettings(cfg),
      onTextbookItems: (items) => setTextbookItems(items),
      onTextbookDistributions: (recs) => setTextbookDistributionRecords(recs),
      onAuthorizationRevoked,
    });

    const attachCloudSubscription = (identity: Parameters<typeof subscribeSchoolCloudData>[0]) => {
      if (stopCloudListeners) {
        stopCloudListeners();
        stopCloudListeners = null;
      }
      stopCloudListeners = subscribeSchoolCloudData(
        identity,
        buildMirrorCallbacks((reason) => {
          const email = currentUserRef.current?.email || auth.currentUser?.email || '';
          if (stopCloudListeners) {
            stopCloudListeners();
            stopCloudListeners = null;
          }
          signOutUser();
          resetCloudSyncCaches();
          setCurrentUser(null);
          setUnauthorizedInfo({
            email,
            reason: reason === 'deactivated' ? 'deactivated' : 'not_authorized'
          });
          logOut().catch(() => {});
        })
      );
    };

    const unsubFirebaseAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (cancelled) return;
      if (!fbUser) {
        if (stopCloudListeners) {
          stopCloudListeners();
          stopCloudListeners = null;
        }
        // Only clear cached cloud session when online and Firebase confirms no user
        if (typeof navigator === 'undefined' || navigator.onLine) {
          const active = getActiveAuthenticatedUser();
          if (active && active.authMode === 'firebase_cloud') {
            signOutUser();
            resetCloudSyncCaches();
            setCurrentUser(null);
          }
        }
        setIsRestoringSession(false);
        return;
      }

      try {
        const resolution = await resolveCloudIdentityOnAuth(fbUser, settingsRef.current);
        if (cancelled) return;

        if (!resolution.authorized || !resolution.user) {
          signOutUser();
          resetCloudSyncCaches();
          setCurrentUser(null);
          setUnauthorizedInfo({
            email: resolution.email || fbUser.email || '',
            reason: resolution.reason || 'not_authorized'
          });
          setIsRestoringSession(false);
          return;
        }

        setUnauthorizedInfo(null);
        persistCloudUserSession(resolution.user);
        setCurrentUser(resolution.user);

        attachCloudSubscription(resolution);

        // Upload pending offline mutations if online; only auto-pull on startup when Auto-Sync is active
        // or the local offline mirror is empty (first-time device bootstrap) so local view stays untouched in Manual mode.
        let startupSyncPromise: Promise<unknown> = Promise.resolve();
        if (typeof navigator === 'undefined' || navigator.onLine !== false) {
          const metrics = await refreshSyncMetricsFromIndexedDB().catch(() => ({
            pendingUploadCount: 0,
            mirrorRecordCount: 0,
          }));
          const hasPending = hasAnyPendingCloudData() || metrics.pendingUploadCount > 0;
          const shouldRunTwoWay = getAutoSyncIntervalMs() > 0 || metrics.mirrorRecordCount === 0;
          if (shouldRunTwoWay) {
            // runBidirectionalSync executes flushPendingCloudSyncs in Phase 1, avoiding duplicate uploads
            startupSyncPromise = runBidirectionalSync({
              silent: !hasPending,
              reason: 'startup',
              callbacks: buildMirrorCallbacks(),
            }).catch((e) => console.warn('Startup bidirectional sync deferred:', e));
          } else if (hasPending) {
            startupSyncPromise = flushPendingCloudSyncs().catch((e) =>
              console.warn('Startup upload flush deferred:', e)
            );
          }
        } else {
          refreshSyncMetricsFromIndexedDB().catch(() => {});
        }

        warmOfflineAppCache();

        // Safe one-time auto-migration when Admin first connects to Cloud Firestore.
        // Serialized AFTER startup sync so both never write the same documents concurrently.
        if (
          isAdminRole(resolution.user.role) &&
          typeof window !== 'undefined' &&
          !localStorage.getItem(LOCAL_MIGRATION_MARKER_KEY)
        ) {
          startupSyncPromise
            .then(() => getCloudMigrationStatus())
            .then((st) => {
              if (!st.migrated) {
                return migrateAllLocalDataToCloud().then((rep) => {
                  setCloudNotice({
                    type: 'success',
                    message: rep.message
                  });
                });
              }
              return undefined;
            })
            .catch((e) => console.warn('Auto migration skipped/deferred:', e));
        }
      } catch (err) {
        console.warn('Cloud auth restore notice (continuing with offline cache if signed in):', err);
      } finally {
        if (!cancelled) {
          setIsRestoringSession(false);
        }
      }
    });

    (async () => {
      try {
        const shareResult = await consumeIncomingDeviceShareFromUrl((summary) => {
          if (summary.latitude && summary.longitude) {
            setSettings(prev => {
              const updated: InstitutionalSettings = {
                ...prev,
                schoolName: prev.schoolName || summary.schoolName || prev.schoolName,
                shortName: prev.shortName || summary.shortName || prev.shortName,
                semisCode: prev.semisCode || summary.semisCode || prev.semisCode,
                schoolAddress: prev.schoolAddress || summary.schoolAddress || prev.schoolAddress,
                latitude: summary.latitude || prev.latitude,
                longitude: summary.longitude || prev.longitude
              };
              StorageService.saveSettings(updated);
              window.dispatchEvent(
                new CustomEvent(SCHOOL_LOCATION_UPDATED_EVENT, {
                  detail: {
                    lat: parseFloat(String(updated.latitude)),
                    lng: parseFloat(String(updated.longitude))
                  }
                })
              );
              return updated;
            });
          }
        });

        if (shareResult?.autoSignedInUser) {
          setCurrentUser(shareResult.autoSignedInUser);
          setIsRestoringSession(false);
          return;
        }
        if (shareResult && (shareResult.importedCount > 0 || shareResult.prefillUsername)) {
          window.dispatchEvent(new Event('gbels-device-sync-imported'));
        }

        const restored = await restoreAuthenticatedUserAsync();
        if (restored) {
          setCurrentUser(prev => prev || restored);
          if (typeof navigator !== 'undefined' && navigator.onLine) {
            warmOfflineAppCache();
          } else {
            // Offline mode: immediately allow entry for already-verified cached account
            setIsRestoringSession(false);
          }
        }
      } catch {
        // Ignore session recovery error
      }
    })();

    const handleSessionStorageSync = (e: StorageEvent) => {
      if (e.key !== ACTIVE_SESSION_STORAGE_KEY) return;
      if (e.newValue === null) {
        setCurrentUser(null);
      } else {
        restoreAuthenticatedUserAsync()
          .then(u => {
            if (u) setCurrentUser(u);
          })
          .catch(() => {});
      }
    };
    window.addEventListener('storage', handleSessionStorageSync);

    const data = StorageService.loadAllData();
    setStudents(data.students);
    setTeachers(data.teachers);
    setAttendance(data.attendance);
    setTeacherAttendance(data.teacherAttendance);
    setMarksRecords(data.marksRecords);
    setStudentTestRecords(data.studentTestRecords || []);
    setSubjects(data.subjects);
    setQuestions(data.questions);
    setCertificates(data.certificates);
    setLeaves(data.leaves);
    setOutwardRecords(sortOutwardRecords(data.outwardRecords || []));
    setTimetables(data.timetables || []);
    setArchive(data.archive || []);
    setEstimates(data.estimates || []);
    setSmsLogs(data.smsLogs || []);
    setSmsSettings(mergeSmsSettings(data.smsSettings));
    setSettings(data.settings);

    // Deep permanent retrieval for all core data from IndexedDB Vault
    StorageService.loadAllDataFromVaultAsync().then((vaultData) => {
      if (vaultData) {
        if (vaultData.students && Array.isArray(vaultData.students) && vaultData.students.length > 0) {
          setStudents(vaultData.students);
        }
        if (vaultData.teachers && Array.isArray(vaultData.teachers) && vaultData.teachers.length > 0) {
          setTeachers(vaultData.teachers);
        }
        if (vaultData.settings) {
          setSettings(prev => ({ 
            ...prev, 
            ...vaultData.settings,
            customLogoUrl: vaultData.settings.customLogoUrl || prev.customLogoUrl || (typeof window !== 'undefined' ? localStorage.getItem('gbels_custom_logo_url') : null) || undefined,
            goldSealLogoMode: vaultData.settings.goldSealLogoMode || prev.goldSealLogoMode || 'golden'
          }));
        }
        if (vaultData.marksRecords && Array.isArray(vaultData.marksRecords) && vaultData.marksRecords.length > 0) {
          setMarksRecords(vaultData.marksRecords);
        }
        if (vaultData.studentTestRecords && Array.isArray(vaultData.studentTestRecords) && vaultData.studentTestRecords.length > 0) {
          studentTestRecordsRef.current = vaultData.studentTestRecords;
          setStudentTestRecords(vaultData.studentTestRecords);
        }
        if (vaultData.outwardRecords && Array.isArray(vaultData.outwardRecords) && vaultData.outwardRecords.length > 0) {
          const sortedOutward = sortOutwardRecords(vaultData.outwardRecords);
          outwardRecordsRef.current = sortedOutward;
          setOutwardRecords(sortedOutward);
        }
        if (vaultData.attendance && Array.isArray(vaultData.attendance) && vaultData.attendance.length > 0) {
          setAttendance(vaultData.attendance);
        }
        if (vaultData.teacherAttendance && Array.isArray(vaultData.teacherAttendance) && vaultData.teacherAttendance.length > 0) {
          setTeacherAttendance(vaultData.teacherAttendance);
        }
        if (vaultData.certificates && Array.isArray(vaultData.certificates) && vaultData.certificates.length > 0) {
          setCertificates(vaultData.certificates);
        }
        if (vaultData.leaves && Array.isArray(vaultData.leaves) && vaultData.leaves.length > 0) {
          setLeaves(vaultData.leaves);
        }
        if (vaultData.subjects && Array.isArray(vaultData.subjects) && vaultData.subjects.length > 0) {
          setSubjects(vaultData.subjects);
        }
        if (vaultData.questions && Array.isArray(vaultData.questions) && vaultData.questions.length > 0) {
          setQuestions(vaultData.questions);
        }
        if (vaultData.timetables && Array.isArray(vaultData.timetables) && vaultData.timetables.length > 0) {
          setTimetables(vaultData.timetables);
        }
        if (vaultData.estimates && Array.isArray(vaultData.estimates) && vaultData.estimates.length > 0) {
          setEstimates(vaultData.estimates);
        }
        if (vaultData.smsLogs && Array.isArray(vaultData.smsLogs) && vaultData.smsLogs.length > 0) {
          smsLogsRef.current = vaultData.smsLogs;
          setSmsLogs(vaultData.smsLogs);
        }
        if (vaultData.smsSettings) {
          setSmsSettings(mergeSmsSettings(vaultData.smsSettings));
        }
        if (vaultData.textbookItems && Array.isArray(vaultData.textbookItems) && vaultData.textbookItems.length > 0) {
          setTextbookItems(vaultData.textbookItems);
        }
        if (vaultData.textbookDistributions && Array.isArray(vaultData.textbookDistributions) && vaultData.textbookDistributions.length > 0) {
          setTextbookDistributionRecords(vaultData.textbookDistributions);
        }
      }
      // Non-destructively reconcile app_all_records, cloud_mirror_records, and pending_mutations
      // so backup imports, offline attendance edits, and cloud mirror records never overwrite each other.
      reconcileVaultAndMirrorStartupAsync(buildMirrorCallbacks())
        .then(() => refreshSyncMetricsFromIndexedDB())
        .catch(() => {});
    });

    const onCloudSyncDone = () => {
      refreshSyncMetricsFromIndexedDB().catch(() => {});
    };
    window.addEventListener(CLOUD_SYNC_COMPLETED_EVENT, onCloudSyncDone);

    // Hydrate permanent school holidays / vacations from IndexedDB vault
    hydrateHolidaysFromVaultAsync().catch(() => {});

    // Deep permanent retrieval for Digital Archive Vault from IndexedDB
    StorageService.getArchiveAsync().then((permanentArchive) => {
      if (permanentArchive && permanentArchive.length > 0) {
        setArchive(prev => {
          const map = new Map<string, DigitalArchiveEntry>();
          prev.forEach(item => map.set(item.id, item));
          permanentArchive.forEach(item => {
            const existing = map.get(item.id);
            if (!existing || (item.htmlContent && !existing.htmlContent)) {
              map.set(item.id, item);
            }
          });
          const merged = Array.from(map.values());
          merged.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
          return merged;
        });
      }
    });

    // Rehydrate student permanent media (photos, B-Form images, Father CNIC images, Mobile No) ONLY if missing
    loadAllPermanentStudentMedia().then((mediaMap) => {
      if (mediaMap && Object.keys(mediaMap).length > 0) {
        setStudents(prev => {
          let hasChanges = false;
          const updated = prev.map(s => {
            const media = mediaMap[s.id];
            if (!media) return s;
            const newPhoto = (!s.photoUrl || s.photoUrl.length < 50) && media.photoUrl ? media.photoUrl : s.photoUrl;
            const newBForm = (!s.bFormUrl || s.bFormUrl.length < 50) && media.bFormUrl ? media.bFormUrl : s.bFormUrl;
            const newParentCnic = (!s.parentCnicUrl || s.parentCnicUrl.length < 50) && media.parentCnicUrl ? media.parentCnicUrl : s.parentCnicUrl;
            const newBFormNo = (!s.bFormNo || !s.bFormNo.trim()) && media.bFormNo ? media.bFormNo : s.bFormNo;
            const newFatherCnic = (!s.fatherCnic || !s.fatherCnic.trim()) && media.fatherCnic ? media.fatherCnic : s.fatherCnic;
            const newGuardianPhone = (!s.guardianPhone || !s.guardianPhone.trim()) && media.guardianPhone ? media.guardianPhone : s.guardianPhone;

            if (
              newPhoto !== s.photoUrl ||
              newBForm !== s.bFormUrl ||
              newParentCnic !== s.parentCnicUrl ||
              newBFormNo !== s.bFormNo ||
              newFatherCnic !== s.fatherCnic ||
              newGuardianPhone !== s.guardianPhone
            ) {
              hasChanges = true;
              return {
                ...s,
                photoUrl: newPhoto,
                bFormUrl: newBForm,
                parentCnicUrl: newParentCnic,
                bFormNo: newBFormNo,
                fatherCnic: newFatherCnic,
                guardianPhone: newGuardianPhone
              };
            }
            return s;
          });
          return hasChanges ? updated : prev;
        });
      }
    });

    // Rehydrate teacher permanent media (profile photos, digital signatures, attached documents) ONLY if missing
    loadAllPermanentTeacherMedia().then((teacherMediaMap) => {
      if (teacherMediaMap && Object.keys(teacherMediaMap).length > 0) {
        setTeachers(prev => {
          let hasChanges = false;
          const updated = prev.map(t => {
            const vault = teacherMediaMap[t.id];
            if (!vault) return t;
            const newPhoto = (!t.photoUrl || t.photoUrl.length < 50) && vault.photoUrl ? vault.photoUrl : t.photoUrl;
            const newSig = (!t.signatureUrl || t.signatureUrl.length < 50) && vault.signatureUrl ? vault.signatureUrl : t.signatureUrl;
            const newDocs = (!t.documents || t.documents.length === 0) && vault.documents && vault.documents.length > 0 ? vault.documents : t.documents;

            if (
              newPhoto !== t.photoUrl ||
              newSig !== t.signatureUrl ||
              (vault.documents && (!t.documents || t.documents.length === 0) && vault.documents.length > 0)
            ) {
              hasChanges = true;
              return {
                ...t,
                photoUrl: newPhoto,
                signatureUrl: newSig,
                documents: newDocs
              };
            }
            return t;
          });
          return hasChanges ? updated : prev;
        });
      }
    });

    return () => {
      cancelled = true;
      unsubFirebaseAuth();
      if (stopCloudListeners) stopCloudListeners();
      window.removeEventListener('storage', handleSessionStorageSync);
      window.removeEventListener(CLOUD_NOTICE_EVENT, onCloudNotice);
      window.removeEventListener(CLOUD_SYNC_COMPLETED_EVENT, onCloudSyncDone);
      window.removeEventListener('gbels-staff-permissions-updated', onPermissionsUpdated);
    };
  }, []);

  const handleSaveSmsLogs = (updated: SmsLogEntry[]) => {
    smsLogsRef.current = updated;
    setSmsLogs(updated);
    StorageService.saveSmsLogs(updated);
    pushCloudAsync(syncSmsLogsToCloud(updated, canDeleteRecords), 'SMS Logs');
  };

  const handleSaveSmsSettings = (cfg: SmsSettingsConfig) => {
    if (!canEditSettings) {
      showNotice('warning', 'Protected Setting: Only Admin (School Head) can modify SMS configuration.');
      return;
    }
    const merged = mergeSmsSettings(cfg);
    setSmsSettings(merged);
    StorageService.saveSmsSettings(merged);
    pushCloudAsync(syncSmsSettingsToCloud(merged), 'SMS Settings');
  };

  const enqueueAutoSms = (incoming: SmsLogEntry[], eventLabel: string) => {
    if (!incoming || incoming.length === 0) return;

    const currentLogs = smsLogsRef.current;
    const existingKeys = new Set(currentLogs.map(l => l.dedupeKey).filter(Boolean));
    const addedItems = incoming.filter(item => !item.dedupeKey || !existingKeys.has(item.dedupeKey));
    if (addedItems.length === 0) return;

    const activeSenderId = smsSettings.simPhoneNumber?.trim() || smsSettings.senderId?.trim() || DEFAULT_SMS_SENDER_ID;
    const normalizedAdded = addedItems.map(item => ({
      ...item,
      senderId: item.senderId || activeSenderId
    }));

    const nextLogs = [...normalizedAdded, ...currentLogs];
    smsLogsRef.current = nextLogs;
    setSmsLogs(nextLogs);
    StorageService.saveSmsLogs(nextLogs);
    pushCloudAsync(syncSmsLogsToCloud(nextLogs, canDeleteRecords), 'SMS Logs');

    const validMsgs = normalizedAdded.filter(l => isValidParentMobile(l.parentMobile));
    const missingPhoneIds = new Set(
      normalizedAdded.filter(l => !isValidParentMobile(l.parentMobile)).map(l => l.id)
    );

    if (missingPhoneIds.size > 0) {
      const withPhoneErrors = nextLogs.map(l =>
        missingPhoneIds.has(l.id) ? { ...l, status: 'failed' as const, errorMessage: 'Missing valid parent mobile number' } : l
      );
      smsLogsRef.current = withPhoneErrors;
      setSmsLogs(withPhoneErrors);
      StorageService.saveSmsLogs(withPhoneErrors);
    }

    if (validMsgs.length === 0) {
      setSmsBannerPrompt({
        count: normalizedAdded.length,
        label: eventLabel,
        latestSms: normalizedAdded[0],
        batchLogs: [],
        deliveryState: 'failed',
        sentCount: 0,
        senderId: activeSenderId,
        statusNote: 'Parent mobile number is missing or invalid on the student record.'
      });
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSmsBannerPrompt({
        count: normalizedAdded.length,
        label: eventLabel,
        latestSms: normalizedAdded[0],
        batchLogs: validMsgs,
        deliveryState: 'offline_ready',
        sentCount: 0,
        senderId: activeSenderId,
        statusNote: `Offline Mode Ready — Tap "One-Click Send All (${validMsgs.length})" below to send directly via SIM ${activeSenderId} (no internet needed).`
      });
      return;
    }

    setSmsBannerPrompt({
      count: normalizedAdded.length,
      label: eventLabel,
      latestSms: normalizedAdded[0],
      batchLogs: validMsgs,
      deliveryState: 'sending',
      sentCount: 0,
      senderId: activeSenderId,
      statusNote: `Auto-sending ${validMsgs.length} SMS via SIM ${activeSenderId}...`
    });

    fetch('/api/send-sms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gatewayUrl: smsSettings.gatewayWebhookUrl || '',
        senderId: activeSenderId,
        preferredDispatchMode: smsSettings.preferredDispatchMode || 'sim_03491434794',
        prependSenderInSimMode: smsSettings.prependSenderInSimMode !== false,
        messages: validMsgs.map(m => ({ id: m.id, to: m.parentMobile, message: m.messageSindhi }))
      })
    })
      .then(async res => {
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || `Gateway responded with ${res.status}`);
        }
        return data;
      })
      .then(data => {
        const resultMap = new Map<string, { ok: boolean; error?: string }>();
        if (Array.isArray(data?.results)) {
          data.results.forEach((r: any) => {
            if (r?.id) resultMap.set(String(r.id), { ok: Boolean(r.ok), error: r.error });
          });
        }
        const nowIso = new Date().toISOString();
        const resolvedSender = data?.senderId || activeSenderId;
        const providerMissing = data?.providerConfigured === false;

        setSmsLogs(prev => {
          const updated = prev.map(l => {
            const resItem = resultMap.get(l.id);
            if (!resItem) return l;
            if (resItem.ok) {
              return {
                ...l,
                status: 'dispatched' as const,
                dispatchChannel: 'gateway_api' as const,
                dispatchedAt: nowIso,
                senderId: resolvedSender,
                errorMessage: undefined
              };
            }
            if (providerMissing) {
              return {
                ...l,
                status: 'pending' as const,
                senderId: resolvedSender,
                errorMessage: 'Configure SMS gateway secret on server for automatic carrier delivery'
              };
            }
            return {
              ...l,
              status: 'failed' as const,
              senderId: resolvedSender,
              errorMessage: resItem.error || 'Carrier delivery failed'
            };
          });
          smsLogsRef.current = updated;
          StorageService.saveSmsLogs(updated);
          return updated;
        });

        const sentCount = Number(data?.sentCount || 0);
        if (sentCount > 0) {
          setSmsBannerPrompt({
            count: normalizedAdded.length,
            label: eventLabel,
            latestSms: normalizedAdded[0],
            batchLogs: validMsgs,
            deliveryState: 'auto_sent',
            sentCount,
            senderId: resolvedSender,
            statusNote: `Automatically delivered ${sentCount}/${validMsgs.length} SMS from ${resolvedSender}.`
          });
        } else if (providerMissing) {
          setSmsBannerPrompt({
            count: normalizedAdded.length,
            label: eventLabel,
            latestSms: normalizedAdded[0],
            batchLogs: validMsgs,
            deliveryState: 'needs_gateway',
            sentCount: 0,
            senderId: resolvedSender,
            statusNote: `Ready in Outbox — tap "One-Click Send All (${validMsgs.length})" via SIM ${DEFAULT_SIM_PHONE_NUMBER} or connect SMSGate once.`
          });
        } else {
          setSmsBannerPrompt({
            count: normalizedAdded.length,
            label: eventLabel,
            latestSms: normalizedAdded[0],
            batchLogs: validMsgs,
            deliveryState: 'failed',
            sentCount: 0,
            senderId: resolvedSender,
            statusNote: data?.error || 'Auto-send failed; tap One-Click Phone SMS or review inside SMS Center.'
          });
        }
      })
      .catch((err: any) => {
        const isOfflineErr = typeof navigator !== 'undefined' && !navigator.onLine;
        const errMsg = isOfflineErr
          ? `Offline Mode Ready — Tap One-Click Send All (${validMsgs.length}) via SIM ${activeSenderId}.`
          : err?.message || 'Unable to reach server SMS dispatcher';
        if (!isOfflineErr) {
          setSmsLogs(prev => {
            const validIds = new Set(validMsgs.map(m => m.id));
            const updated = prev.map(l =>
              validIds.has(l.id) ? { ...l, status: 'failed' as const, errorMessage: errMsg } : l
            );
            smsLogsRef.current = updated;
            StorageService.saveSmsLogs(updated);
            return updated;
          });
        }
        setSmsBannerPrompt({
          count: normalizedAdded.length,
          label: eventLabel,
          latestSms: normalizedAdded[0],
          batchLogs: validMsgs,
          deliveryState: isOfflineErr ? 'offline_ready' : 'failed',
          sentCount: 0,
          senderId: activeSenderId,
          statusNote: errMsg
        });
      });
  };

  // Auto-listen for Calendar Vacations / Holidays & Activity SMS triggers
  useEffect(() => {
    const onVacationTrigger = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || !detail.title) return;
      const cfg = smsSettingsRef.current;
      if (cfg.autoGenerateOnHoliday === false) return;
      const activeList = studentsRef.current.filter(s => s.status === 'Active');
      if (activeList.length === 0) return;

      const vacLogs = activeList.map(st =>
        buildVacationSmsLog(
          st,
          {
            startDate: detail.startDate || new Date().toISOString().split('T')[0],
            endDate: detail.endDate,
            title: detail.title,
            sindhiTitle: detail.sindhiTitle,
            details: detail.details
          },
          settingsRef.current,
          cfg
        )
      );
      enqueueAutoSms(vacLogs, 'Vacation / Holiday Sindhi SMS');
    };

    window.addEventListener('gbels-vacation-sms-trigger', onVacationTrigger);
    return () => window.removeEventListener('gbels-vacation-sms-trigger', onVacationTrigger);
  }, []);

  // Update handlers (Local Cache + Real-time Cloud Firestore Sync)
  const handleSaveStudents = (updated: Student[]) => {
    const cfg = smsSettingsRef.current;
    if (cfg.autoGenerateOnAdmission) {
      const prevIds = new Set(studentsRef.current.map(s => s.id));
      const newlyAdded = updated.filter(s => !prevIds.has(s.id));
      // Trigger auto-admission SMS for individual/small admissions (avoid bulk CSV flood)
      if (newlyAdded.length > 0 && newlyAdded.length <= 5) {
        const admLogs = newlyAdded.map(st => buildAdmissionSmsLog(st, settingsRef.current, cfg));
        enqueueAutoSms(admLogs, 'New Admission Sindhi SMS');
      }
    }
    studentsRef.current = updated;
    setStudents(updated);
    StorageService.saveStudents(updated);
    pushCloudAsync(syncStudentsToCloud(updated, canDeleteRecords), 'Students');
  };

  const getNextOutwardNo = (category: string = 'Official Letter', dateStr?: string) => {
    return generateOutwardNumber(outwardRecords, category, dateStr);
  };

  const handleIssueOutward = (data: Partial<OutwardDakRecord>) => {
    const current = outwardRecordsRef.current;
    const category = data.category || 'Official Letter';
    const issueDate = data.dispatchDate || data.date || new Date().toISOString().split('T')[0];
    const fullNo = data.dispatchNo || data.outwardNo || generateFullOutwardNo(current, category, issueDate);

    const newRecord: OutwardDakRecord = {
      id: `out-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      outwardNo: fullNo,
      dispatchNo: fullNo,
      dispatchDate: issueDate,
      date: issueDate,
      subject: data.subject || 'Official Correspondence',
      recipient: data.recipient || 'District Education Officer',
      category: category as any,
      dispatchedBy: settings.headmasterName,
      remarks: data.remarks || 'Auto-generated from system',
      ...data
    };

    const updated = sortOutwardRecords([newRecord, ...current]);
    outwardRecordsRef.current = updated;
    setOutwardRecords(updated);
    StorageService.saveOutwardRecords(updated);
    pushCloudAsync(syncOutwardToCloud(updated, canDeleteRecords), 'Outward Register');
    return newRecord;
  };

  const handleBatchIssueOutward = (records: Partial<OutwardDakRecord>[]): OutwardDakRecord[] => {
    if (!records || records.length === 0) return [];
    const current = outwardRecordsRef.current;

    const newRecords: OutwardDakRecord[] = records.map((data, idx) => {
      const category = data.category || 'Official Letter';
      const issueDate = data.dispatchDate || data.date || new Date().toISOString().split('T')[0];
      const fullNo = data.dispatchNo || data.outwardNo || generateFullOutwardNo(current, category, issueDate, settings.schoolPrefix || 'GBELS');

      return {
        id: data.id || `out-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 5)}`,
        outwardNo: fullNo,
        dispatchNo: fullNo,
        dispatchDate: issueDate,
        date: issueDate,
        subject: data.subject || 'Official Correspondence',
        recipient: data.recipient || 'District Education Officer',
        category: category as any,
        dispatchedBy: settings.headmasterName,
        remarks: data.remarks || 'Auto-generated from system',
        ...data
      };
    });

    const existingNos = new Set(current.map(r => r.dispatchNo || r.outwardNo));
    const freshNew = newRecords.filter(r => !existingNos.has(r.dispatchNo || r.outwardNo));
    const updated = sortOutwardRecords([...freshNew, ...current]);
    outwardRecordsRef.current = updated;
    setOutwardRecords(updated);
    StorageService.saveOutwardRecords(updated);
    pushCloudAsync(syncOutwardToCloud(updated, canDeleteRecords), 'Outward Register');

    return newRecords;
  };

  const handleAutoArchive = (entryOrEntries: DigitalArchiveEntry | DigitalArchiveEntry[]) => {
    const entries = Array.isArray(entryOrEntries) ? entryOrEntries : [entryOrEntries];
    if (entries.length === 0) return;

    const current = archiveRef.current;
    const existingIds = new Set(current.map(item => item.id));
    const newItems = entries.filter(item => !existingIds.has(item.id));
    const updated = [...newItems, ...current];
    archiveRef.current = updated;
    setArchive(updated);
    StorageService.saveArchive(updated);
    pushCloudAsync(syncArchiveToCloud(updated, canDeleteRecords), 'Digital Archive');
  };

  const handleSaveTeachers = (updated: Teacher[]) => {
    setTeachers(updated);
    StorageService.saveTeachers(updated);
    pushCloudAsync(syncTeachersToCloud(updated, canDeleteRecords), 'Teachers');
  };

  const handleSaveAttendance = (updated: AttendanceRecord[]) => {
    const cleanUpdated = dedupeAttendanceRecords(updated);
    if (smsSettings.autoGenerateOnAbsent) {
      const prevMap = new Map<string, AttendanceRecord>();
      attendanceRef.current.forEach(a => prevMap.set(`${a.date}__${a.studentId}`, a));

      const newlyAbsent = cleanUpdated.filter(a => {
        if (a.status !== 'Absent') return false;
        const prev = prevMap.get(`${a.date}__${a.studentId}`);
        return !prev || prev.status !== 'Absent';
      });

      if (newlyAbsent.length > 0) {
        const studentMap = new Map<string, Student>();
        studentsRef.current.forEach(s => studentMap.set(s.id, s));
        const absLogs: SmsLogEntry[] = [];
        newlyAbsent.forEach(rec => {
          const st = studentMap.get(rec.studentId);
          if (st) {
            absLogs.push(buildAbsentSmsLog(st, rec.date, settingsRef.current, smsSettingsRef.current));
          }
        });
        enqueueAutoSms(absLogs, 'Absent Alert Sindhi SMS');
      }
    }
    attendanceRef.current = cleanUpdated;
    setAttendance(cleanUpdated);
    StorageService.saveAttendance(cleanUpdated);
    pushCloudAsync(syncAttendanceToCloud(cleanUpdated, canDeleteRecords), 'Student Attendance');
  };

  const handleSaveTeacherAttendance = (updated: TeacherAttendance[]) => {
    const cleanUpdated = dedupeTeacherAttendanceRecords(updated);
    teacherAttendanceRef.current = cleanUpdated;
    setTeacherAttendance(cleanUpdated);
    StorageService.saveTeacherAttendance(cleanUpdated);
    pushCloudAsync(syncTeacherAttendanceToCloud(cleanUpdated, canDeleteRecords), 'Teacher Attendance');
  };

  const handleSaveArchive = (updated: DigitalArchiveEntry[]) => {
    archiveRef.current = updated;
    setArchive(updated);
    StorageService.saveArchive(updated);
    pushCloudAsync(syncArchiveToCloud(updated, canDeleteRecords), 'Digital Archive');
  };

  const handleSaveMarks = (updated: MarksRecord[]) => {
    if (smsSettings.autoGenerateOnResult) {
      const prevMap = new Map<string, MarksRecord>();
      marksRecordsRef.current.forEach(m => prevMap.set(m.id, m));

      const changedOrNew = updated.filter(m => {
        const old = prevMap.get(m.id);
        return (
          !old ||
          old.totalObtainedMarks !== m.totalObtainedMarks ||
          old.totalMaxMarks !== m.totalMaxMarks
        );
      });

      if (changedOrNew.length > 0 && changedOrNew.length <= 120) {
        const studentMap = new Map<string, Student>();
        studentsRef.current.forEach(s => studentMap.set(s.id, s));
        const resLogs: SmsLogEntry[] = [];
        changedOrNew.forEach(rec => {
          const st = studentMap.get(rec.studentId);
          if (!st) return;
          resLogs.push(
            buildResultSmsLog(
              st,
              {
                testTitle: rec.examTerm,
                testDate: rec.testDate || new Date().toISOString().split('T')[0],
                obtainedMarks: rec.totalObtainedMarks,
                totalMarks: rec.totalMaxMarks,
                percentage: rec.percentage,
                grade: rec.grade,
                isPassed: rec.isPassed
              },
              settings,
              smsSettings
            )
          );
        });
        enqueueAutoSms(resLogs, 'Exam Result Sindhi SMS');
      }
    }
    marksRecordsRef.current = updated;
    setMarksRecords(updated);
    StorageService.saveMarksRecords(updated);
    pushCloudAsync(syncMarksToCloud(updated, canDeleteRecords), 'Exam Marks');
  };

  const handleAddStudentTestRecord = (record: StudentTestRecord) => {
    const updated = [record, ...studentTestRecordsRef.current];
    studentTestRecordsRef.current = updated;
    setStudentTestRecords(updated);
    StorageService.saveStudentTestRecords(updated);
    pushCloudAsync(syncStudentTestsToCloud(updated, canDeleteRecords), 'Student Tests');
  };

  const handleDeleteStudentTestRecord = (recordId: string) => {
    if (!canDeleteRecords) {
      showNotice('warning', 'Only Admin (or authorized teachers) can delete saved test records.');
      return;
    }
    const updated = studentTestRecordsRef.current.filter(r => r.id !== recordId);
    studentTestRecordsRef.current = updated;
    setStudentTestRecords(updated);
    StorageService.saveStudentTestRecords(updated);
    pushCloudAsync(syncStudentTestsToCloud(updated, true), 'Student Tests');
  };

  const handleUpsertStudentTestRecords = (incoming: StudentTestRecord[]) => {
    if (!incoming || incoming.length === 0) return;

    if (smsSettings.autoGenerateOnResult) {
      // Skip exam_grid because handleSaveMarks already generates SMS for those records
      const testItems = incoming.filter(r => r.source !== 'exam_grid');
      if (testItems.length > 0 && testItems.length <= 120) {
        const studentMap = new Map<string, Student>();
        students.forEach(s => studentMap.set(s.id, s));
        const resLogs: SmsLogEntry[] = [];
        testItems.forEach(rec => {
          const st = studentMap.get(rec.studentId);
          if (!st) return;
          resLogs.push(
            buildResultSmsLog(
              st,
              {
                testTitle: `${rec.testTitle} (${rec.subjectName})`,
                testDate: rec.testDate,
                obtainedMarks: rec.obtainedMarks,
                totalMarks: rec.totalMarks,
                percentage: rec.percentage,
                grade: rec.grade || '-',
                isPassed: rec.isPassed
              },
              settings,
              smsSettings
            )
          );
        });
        enqueueAutoSms(resLogs, 'Test Result Sindhi SMS');
      }
    }

    const current = studentTestRecordsRef.current;
    const incomingIds = new Set(incoming.map(r => r.id));
    const incomingSourceIds = new Set(
      incoming.map(r => r.sourceId).filter((v): v is string => Boolean(v))
    );
    const filtered = current.filter(
      r => !incomingIds.has(r.id) && !(r.sourceId && incomingSourceIds.has(r.sourceId))
    );
    const updated = [...incoming, ...filtered];
    studentTestRecordsRef.current = updated;
    setStudentTestRecords(updated);
    StorageService.saveStudentTestRecords(updated);
    pushCloudAsync(syncStudentTestsToCloud(updated, canDeleteRecords), 'Student Tests');
  };

  const handleSaveSubjects = (updated: SubjectItem[]) => {
    if (!canEditSettings) {
      showNotice('warning', 'Protected Setting: Only Admin (School Head) can edit curriculum subjects.');
      return;
    }
    setSubjects(updated);
    StorageService.saveSubjects(updated);
    pushCloudAsync(syncSubjectsToCloud(updated, canDeleteRecords), 'Subjects');
  };

  const handleSaveQuestions = (updated: QuestionItem[]) => {
    setQuestions(updated);
    StorageService.saveQuestions(updated);
    pushCloudAsync(syncQuestionsToCloud(updated, canDeleteRecords), 'Question Bank');
    try {
      const deletedRaw = localStorage.getItem('gbels_deleted_question_ids_v2');
      const deletedIds = deletedRaw ? JSON.parse(deletedRaw) : [];
      if (Array.isArray(deletedIds)) {
        pushCloudAsync(
          syncSharedConfigDoc('deleted_question_ids', 'papers', { items: deletedIds }),
          'Question Bank Exclusions'
        );
      }
    } catch {}
  };

  const handleSaveCertificates = (updated: CertificateRecord[]) => {
    if (smsSettings.autoGenerateOnCertificate) {
      const prevIds = new Set(certificates.map(c => c.id));
      const newlyIssued = updated.filter(c => !prevIds.has(c.id));
      if (newlyIssued.length > 0 && newlyIssued.length <= 15) {
        const studentMap = new Map<string, Student>();
        students.forEach(s => studentMap.set(s.id, s));
        const certLogs: SmsLogEntry[] = [];
        newlyIssued.forEach(c => {
          const st = studentMap.get(c.studentId);
          if (st) {
            certLogs.push(
              buildCertificateSmsLog(
                st,
                c.certificateNo,
                String(c.type),
                c.issueDate || new Date().toISOString().split('T')[0],
                settings,
                smsSettings
              )
            );
          }
        });
        enqueueAutoSms(certLogs, 'Certificate Sindhi SMS');
      }
    }
    setCertificates(updated);
    StorageService.saveCertificates(updated);
    pushCloudAsync(syncCertificatesToCloud(updated, canDeleteRecords), 'Certificates');
  };

  const handleSaveLeaves = (updated: LeaveRequest[]) => {
    setLeaves(updated);
    StorageService.saveLeaves(updated);
    pushCloudAsync(syncLeavesToCloud(updated, canDeleteRecords), 'Leave Requests');
  };

  const handleSaveOutward = (updated: OutwardDakRecord[]) => {
    const sorted = sortOutwardRecords(updated);
    outwardRecordsRef.current = sorted;
    setOutwardRecords(sorted);
    StorageService.saveOutwardRecords(sorted);
    pushCloudAsync(syncOutwardToCloud(sorted, canDeleteRecords), 'Outward Register');
  };

  const handleSaveTimetables = (updated: WeeklyTimetable[]) => {
    setTimetables(updated);
    StorageService.saveTimetables(updated);
    pushCloudAsync(syncTimetablesToCloud(updated, canDeleteRecords), 'Timetables');
  };

  const handleAppendOutward = (record: OutwardDakRecord) => {
    const current = outwardRecordsRef.current;
    const exists = current.some(r => r.id === record.id || (r.dispatchNo && r.dispatchNo === record.dispatchNo));
    const updatedList: OutwardDakRecord[] = exists
      ? current.map(r => (r.id === record.id || r.dispatchNo === record.dispatchNo ? { ...r, ...record } : r))
      : [record, ...current];
    const updated = sortOutwardRecords<OutwardDakRecord>(updatedList);
    outwardRecordsRef.current = updated;
    setOutwardRecords(updated);
    StorageService.saveOutwardRecords(updated);
    pushCloudAsync(syncOutwardToCloud(updated, canDeleteRecords), 'Outward Register');
  };

  const handleSaveSettings = (updated: InstitutionalSettings) => {
    if (!canEditSettings) {
      showNotice('warning', 'Protected Setting: Only Admin (School Head) can modify school settings.');
      return;
    }
    setSettings(updated);
    StorageService.saveSettings(updated);
    pushCloudAsync(syncInstitutionalSettingsToCloud(updated), 'School Settings');
  };

  const handleSaveEstimates = (updated: SchoolRequirementEstimate[]) => {
    setEstimates(updated);
    StorageService.saveEstimates(updated);
    pushCloudAsync(syncEstimatesToCloud(updated, canDeleteRecords), 'School Estimates');
  };

  const handleResetAllData = () => {
    if (!isAdminRole(currentUser?.role)) {
      showNotice('warning', 'Only Admin (School Head) can reset the school database.');
      return;
    }
    if (window.confirm('Reset all records to default Sindh Education Department institutional dataset?')) {
      StorageService.resetToDefaults();
      const fresh = StorageService.loadAllData();
      setStudents(fresh.students);
      setTeachers(fresh.teachers);
      setAttendance(fresh.attendance);
      setTeacherAttendance(fresh.teacherAttendance);
      setMarksRecords(fresh.marksRecords);
      setStudentTestRecords(fresh.studentTestRecords || []);
      setSubjects(fresh.subjects);
      setQuestions(fresh.questions);
      setCertificates(fresh.certificates);
      setLeaves(fresh.leaves);
      setOutwardRecords(fresh.outwardRecords);
      setTimetables(fresh.timetables || []);
      setEstimates(fresh.estimates || []);
      setSmsLogs(fresh.smsLogs || []);
      setSmsSettings(mergeSmsSettings(fresh.smsSettings));
      setSettings(fresh.settings);
      migrateAllLocalDataToCloud({ forceOverwrite: true }).catch(() => {});
      alert('System successfully restored to default state!');
    }
  };

  // Helper navigate to report card
  const handleGenerateReportCard = (studentId: string) => {
    setSelectedReportStudentId(studentId);
    setActiveTab('progress_reports');
  };

  const handleRefreshApp = async () => {
    const refreshCallbacks: CloudSchoolCallbacks = {
      onStudents: (items) => {
        studentsRef.current = items;
        setStudents(items);
      },
      onTeachers: (items) => setTeachers(items),
      onAttendance: (items) => {
        const clean = dedupeAttendanceRecords(items);
        attendanceRef.current = clean;
        setAttendance(clean);
      },
      onTeacherAttendance: (items) => {
        const clean = dedupeTeacherAttendanceRecords(items);
        teacherAttendanceRef.current = clean;
        setTeacherAttendance(clean);
      },
      onLeaves: (items) => setLeaves(items),
      onSubjects: (items) => setSubjects(items),
      onMarks: (items) => setMarksRecords(items),
      onStudentTests: (items) => {
        studentTestRecordsRef.current = items;
        setStudentTestRecords(items);
      },
      onQuestions: (items) => setQuestions(items),
      onCertificates: (items) => setCertificates(items),
      onOutward: (items) => {
        const sorted = sortOutwardRecords(items);
        outwardRecordsRef.current = sorted;
        setOutwardRecords(sorted);
      },
      onArchive: (items) => {
        archiveRef.current = items;
        setArchive(items);
      },
      onTimetables: (items) => setTimetables(items),
      onEstimates: (items) => setEstimates(items),
      onSmsLogs: (items) => {
        smsLogsRef.current = items;
        setSmsLogs(items);
      },
      onSettings: (cfg) => setSettings(cfg),
      onSmsSettings: (cfg) => setSmsSettings(mergeSmsSettings(cfg)),
      onTextbookItems: (items) => setTextbookItems(items),
      onTextbookDistributions: (recs) => setTextbookDistributionRecords(recs),
    };

    try {
      // 1. Reload all local modules safely from IndexedDB permanent vault
      const [vaultData, permanentArchive] = await Promise.all([
        StorageService.loadAllDataFromVaultAsync().catch(() => null),
        StorageService.getArchiveAsync().catch(() => []),
        hydrateHolidaysFromVaultAsync().catch(() => {}),
      ]);

      if (vaultData) {
        if (Array.isArray(vaultData.students) && vaultData.students.length > 0) {
          studentsRef.current = vaultData.students;
          setStudents(vaultData.students);
        }
        if (Array.isArray(vaultData.teachers) && vaultData.teachers.length > 0) setTeachers(vaultData.teachers);
        if (vaultData.settings) {
          setSettings(prev => ({
            ...prev,
            ...vaultData.settings,
            customLogoUrl: vaultData.settings.customLogoUrl || prev.customLogoUrl,
            goldSealLogoMode: vaultData.settings.goldSealLogoMode || prev.goldSealLogoMode || 'golden',
          }));
        }
        if (Array.isArray(vaultData.marksRecords) && vaultData.marksRecords.length > 0) setMarksRecords(vaultData.marksRecords);
        if (Array.isArray(vaultData.studentTestRecords) && vaultData.studentTestRecords.length > 0) {
          studentTestRecordsRef.current = vaultData.studentTestRecords;
          setStudentTestRecords(vaultData.studentTestRecords);
        }
        if (Array.isArray(vaultData.outwardRecords) && vaultData.outwardRecords.length > 0) {
          const sorted = sortOutwardRecords(vaultData.outwardRecords);
          outwardRecordsRef.current = sorted;
          setOutwardRecords(sorted);
        }
        if (Array.isArray(vaultData.attendance) && vaultData.attendance.length > 0) {
          const clean = dedupeAttendanceRecords(vaultData.attendance);
          attendanceRef.current = clean;
          setAttendance(clean);
        }
        if (Array.isArray(vaultData.teacherAttendance) && vaultData.teacherAttendance.length > 0) {
          const clean = dedupeTeacherAttendanceRecords(vaultData.teacherAttendance);
          teacherAttendanceRef.current = clean;
          setTeacherAttendance(clean);
        }
        if (Array.isArray(vaultData.certificates) && vaultData.certificates.length > 0) setCertificates(vaultData.certificates);
        if (Array.isArray(vaultData.leaves) && vaultData.leaves.length > 0) setLeaves(vaultData.leaves);
        if (Array.isArray(vaultData.subjects) && vaultData.subjects.length > 0) setSubjects(vaultData.subjects);
        if (Array.isArray(vaultData.questions) && vaultData.questions.length > 0) setQuestions(vaultData.questions);
        if (Array.isArray(vaultData.timetables) && vaultData.timetables.length > 0) setTimetables(vaultData.timetables);
        if (Array.isArray(vaultData.estimates) && vaultData.estimates.length > 0) setEstimates(vaultData.estimates);
        if (Array.isArray(vaultData.smsLogs) && vaultData.smsLogs.length > 0) {
          smsLogsRef.current = vaultData.smsLogs;
          setSmsLogs(vaultData.smsLogs);
        }
        if (vaultData.smsSettings) setSmsSettings(mergeSmsSettings(vaultData.smsSettings));
        if (Array.isArray(vaultData.textbookItems) && vaultData.textbookItems.length > 0) setTextbookItems(vaultData.textbookItems);
        if (Array.isArray(vaultData.textbookDistributions) && vaultData.textbookDistributions.length > 0) {
          setTextbookDistributionRecords(vaultData.textbookDistributions);
        }
      }

      if (permanentArchive.length > 0) {
        archiveRef.current = permanentArchive;
        setArchive(permanentArchive);
      }

      // 2. Non-destructively reconcile local vault with Cloud mirror
      await reconcileVaultAndMirrorStartupAsync(refreshCallbacks).catch(() => {});

      // 3. If online & authenticated, push pending mutations & pull cloud updates cleanly + check SW updates
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (isOnline && auth.currentUser?.uid) {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker
            .getRegistrations()
            .then(regs => Promise.allSettled(regs.map(r => r.update())))
            .catch(() => {});
        }
        const res = await runBidirectionalSync({
          isManual: true,
          reason: 'manual',
          silent: true,
          callbacks: refreshCallbacks,
        });
        const detail =
          res.remainingPending > 0
            ? `Refreshed (${res.pushed} uploaded, ${res.pulled} downloaded, ${res.remainingPending} pending).`
            : `App refreshed & synced (${res.pushed} uploaded, ${res.pulled} downloaded, ${res.mirrorTotal} saved locally).`;
        setCloudNotice({ type: res.remainingPending > 0 ? 'warning' : 'success', message: detail });
      } else {
        const metrics = await refreshSyncMetricsFromIndexedDB().catch(() => ({
          pendingUploadCount: 0,
          mirrorRecordCount: 0,
        }));
        setCloudNotice({
          type: 'info',
          message: `Refreshed offline from IndexedDB Vault (${metrics.mirrorRecordCount} records ready${metrics.pendingUploadCount > 0 ? `, ${metrics.pendingUploadCount} queued for cloud` : ''}).`,
        });
      }
    } catch (err: any) {
      setCloudNotice({
        type: 'warning',
        message: err?.message || 'Refreshed local data; cloud sync will retry automatically when ready.',
      });
    }
  };

  const handleSignOut = () => {
    signOutUser();
    resetCloudSyncCaches();
    setCurrentUser(null);
    setUnauthorizedInfo(null);
    setIsMobileSidebarOpen(false);
    logOut().catch(() => {});
  };

  if (!currentUser) {
    if (isRestoringSession) {
      return (
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-200">Restoring your signed-in session...</p>
          </div>
        </div>
      );
    }
    return (
      <AuthScreen
        settings={settings}
        unauthorizedInfo={unauthorizedInfo}
        onClearUnauthorized={() => setUnauthorizedInfo(null)}
        onAuthSuccess={(user) => {
          setUnauthorizedInfo(null);
          setCurrentUser(user);
          setActiveTab('dashboard');
          warmOfflineAppCache();
        }}
      />
    );
  }

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-[#F1F5F9] text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
      {/* Cloud Sync / Permission Notice Banner */}
      {cloudNotice && (
        <div
          className={`no-print sticky top-0 z-50 border-b px-4 py-2 text-xs flex items-center justify-between gap-3 shadow-xs ${
            cloudNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : cloudNotice.type === 'warning' || cloudNotice.type === 'error'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-blue-50 border-blue-300 text-blue-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 font-semibold">
            {cloudNotice.type === 'success' ? (
              <CheckCircle2 size={15} className="text-emerald-700 shrink-0" />
            ) : (
              <Cloud size={15} className="text-blue-700 shrink-0" />
            )}
            <span className="truncate">{cloudNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setCloudNotice(null)}
            className="p-1 rounded-md hover:bg-black/5 cursor-pointer shrink-0"
            title="Dismiss notice"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Google Maps Platform Quota Exceeded Warning Banner */}
      {showGmpQuotaBanner && (
        <div className="no-print sticky top-0 z-50 bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2 text-xs flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle size={15} className="text-amber-700 shrink-0" />
            <span className="font-semibold">
              Google Maps Platform quota or key authorization limit reached. Use your own Google Cloud API key to continue high-volume mapping, or use the offline coordinates &amp; share tools below.
            </span>
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-amber-900 underline shrink-0"
            >
              Quota Help <ExternalLink size={11} />
            </a>
          </div>
          <button
            type="button"
            onClick={() => setShowGmpQuotaBanner(false)}
            className="p-1 rounded-md hover:bg-amber-200/70 text-amber-900 cursor-pointer shrink-0"
            title="Dismiss notice"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Top Fixed Header */}
      <Header
        settings={settings}
        activeTab={activeTab}
        setActiveTab={(tab) => setActiveTab(tab as any)}
        mobileMenuOpen={isMobileSidebarOpen}
        setMobileMenuOpen={setIsMobileSidebarOpen}
        onQuickSearch={(query) => {
          // Handled via quick navigation
        }}
        onOpenQRAttendance={() => setIsGlobalQrAttendanceOpen(true)}
        students={students}
        teachers={teachers}
        attendance={attendance}
        teacherAttendance={teacherAttendance}
        leaves={leaves}
        onSaveSettings={handleSaveSettings}
        currentUser={currentUser}
        onSignOut={handleSignOut}
        onOpenShareModal={(sec = 'share') => setShareModalState({ open: true, section: sec })}
        onRefreshApp={handleRefreshApp}
      />

      {/* Main Layout Container */}
      <div className="flex-1 flex overflow-hidden print:block print:overflow-visible">
        {/* Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={(tab) => {
            setActiveTab(tab as any);
            setIsMobileSidebarOpen(false);
          }}
          mobileOpen={isMobileSidebarOpen}
          setMobileOpen={setIsMobileSidebarOpen}
          currentUser={currentUser}
          onSignOut={handleSignOut}
          onOpenShareModal={(sec = 'share') => {
            setIsMobileSidebarOpen(false);
            setShareModalState({ open: true, section: sec });
          }}
          counts={{
            students: students.length,
            teachers: teachers.length,
            certificates: certificates.length,
            outward: outwardRecords.length,
            questions: questions.length,
            archive: archive.length,
            pendingSms: smsLogs.filter(l => l.status === 'pending').length
          }}
        />

        {/* Dynamic Viewport Area */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 custom-scrollbar bg-[#F1F5F9]">
          <div className="max-w-7xl mx-auto pb-12 print:max-w-none print:w-full print:mx-0 print:pb-0">
            {activeTab === 'dashboard' && (
              <DashboardView
                students={students}
                teachers={teachers}
                attendance={attendance}
                teacherAttendance={teacherAttendance}
                marksRecords={marksRecords}
                certificates={certificates}
                outwardRecords={outwardRecords}
                settings={settings}
                onSaveSettings={handleSaveSettings}
                onNavigate={(tab) => setActiveTab(tab)}
                onSelectStudentForReport={handleGenerateReportCard}
                studentTestRecords={studentTestRecords}
                subjects={subjects}
                onAddStudentTestRecord={handleAddStudentTestRecord}
                onDeleteStudentTestRecord={handleDeleteStudentTestRecord}
                upperOfficeInsertHandlers={{
                  onInsertStudents: (newSts) => {
                    const merged = [...newSts, ...students];
                    handleSaveStudents(merged);
                  },
                  onInsertTeachers: (newTchs) => {
                    const merged = [...newTchs, ...teachers];
                    handleSaveTeachers(merged);
                  },
                  onIssueOutward: handleIssueOutward,
                  onAddArchive: handleAutoArchive,
                  onAddTimetable: (tt) => handleSaveTimetables([tt, ...timetables]),
                  onAddTextbooks: (items) => handleSaveTextbookItems([...items, ...textbookItems]),
                  onAddEstimate: (est) => handleSaveEstimates([est, ...estimates]),
                  onAddQuestions: (items) => handleSaveQuestions([...items, ...questions])
                } as UpperOfficeInsertHandlers}
                geofenceState={geofence}
              />
            )}

            {activeTab === 'students' && (
              <StudentsView
                students={students}
                onSaveStudents={handleSaveStudents}
                settings={settings}
                onViewStudentProfile={(studentId) => {
                  handleGenerateReportCard(studentId);
                }}
                onGenerateReportCard={handleGenerateReportCard}
                onGenerateCertificate={(studentId, type) => {
                  setActiveTab('certificates');
                }}
                marksRecords={marksRecords}
                studentTestRecords={studentTestRecords}
                subjects={subjects}
                onAddStudentTestRecord={handleAddStudentTestRecord}
                onDeleteStudentTestRecord={handleDeleteStudentTestRecord}
              />
            )}

            {activeTab === 'textbook_register' && (
              <TextbookDistributionView
                students={students}
                settings={settings}
                distributionRecords={textbookDistributionRecords}
                onSaveDistributionRecords={handleSaveTextbookDistributionRecords}
                textbookItems={textbookItems}
                onSaveTextbookItems={handleSaveTextbookItems}
              />
            )}

            {(activeTab === 'general_register' || activeTab === 'kachi_register') && (
              <GeneralRegisterView
                students={students}
                onSaveStudents={handleSaveStudents}
                settings={settings}
                initialRegister={activeTab === 'kachi_register' ? 'kachi' : 'original'}
                onViewStudentProfile={(studentId) => {
                  handleGenerateReportCard(studentId);
                }}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'class_enrollment' && (
              <ClassEnrollmentView
                students={students}
                onSaveStudents={handleSaveStudents}
                settings={settings}
              />
            )}

            {activeTab === 'attendance' && (
              <AttendanceView
                students={students}
                teachers={teachers}
                attendance={attendance}
                teacherAttendance={teacherAttendance}
                onSaveAttendance={handleSaveAttendance}
                onSaveTeacherAttendance={handleSaveTeacherAttendance}
                settings={settings}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'teachers' && (
              <TeachersView
                teachers={teachers}
                onSaveTeachers={handleSaveTeachers}
                settings={settings}
                onNavigateToAttendance={() => setActiveTab('teacher_attendance')}
                outwardRecords={outwardRecords}
                onSaveOutward={handleAppendOutward}
                onIssueOutward={handleIssueOutward}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                leaves={leaves}
                onSaveLeaves={handleSaveLeaves}
              />
            )}

            {activeTab === 'teacher_attendance' && (
              <TeacherAttendanceView
                teachers={teachers}
                students={students}
                attendance={teacherAttendance}
                studentAttendance={attendance}
                onSaveAttendance={handleSaveTeacherAttendance}
                onSaveStudentAttendance={handleSaveAttendance}
                settings={settings}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'leave_management' && (
              <LeaveManagementView
                leaves={leaves}
                onSaveLeaves={handleSaveLeaves}
                teachers={teachers}
                students={students}
                settings={settings}
                outwardRecords={outwardRecords}
                onSaveOutward={handleSaveOutward}
                onIssueOutward={handleIssueOutward}
                archive={archive}
                onSaveArchive={handleSaveArchive}
              />
            )}

            {activeTab === 'timetable_management' && (
              <TimetableManagementView
                teachers={teachers}
                subjects={subjects}
                settings={settings}
                timetables={timetables}
                onSaveTimetables={handleSaveTimetables}
              />
            )}

            {activeTab === 'school_calendar' && (
              <SchoolCalendarView
                settings={settings}
              />
            )}

            {activeTab === 'mcq_marksheet' && (
              <MCQMarksheetView
                students={students}
                settings={settings}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
                onUpsertStudentTestRecords={handleUpsertStudentTestRecords}
              />
            )}

            {activeTab === 'exams_marks' && (
              <ExamsMarksView
                students={students}
                subjects={subjects}
                marksRecords={marksRecords}
                onSaveMarks={handleSaveMarks}
                settings={settings}
                onNavigateToTabulation={() => setActiveTab('results')}
                studentTestRecords={studentTestRecords}
                onUpsertStudentTestRecords={handleUpsertStudentTestRecords}
                onDeleteStudentTestRecord={handleDeleteStudentTestRecord}
              />
            )}

            {activeTab === 'results' && (
              <ResultManagementView
                students={students}
                marksRecords={marksRecords}
                subjects={subjects}
                settings={settings}
                onGenerateReportCard={handleGenerateReportCard}
                onSaveMarks={handleSaveMarks}
                canDeleteRecords={canDeleteRecords}
              />
            )}

            {activeTab === 'annual_result_sheet' && (
              <AnnualResultSheetView
                settings={settings}
                studentsList={students}
                teachersList={teachers}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'progress_reports' && (
              <ProgressReportView
                students={students}
                marksRecords={marksRecords}
                subjects={subjects}
                settings={settings}
                preselectedStudentId={selectedReportStudentId}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'exam_slips' && (
              <ExamSlipView
                students={students}
                subjects={subjects}
                settings={settings}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'question_bank' && (
              <QuestionBankView
                questions={questions}
                subjects={subjects}
                onSaveQuestions={handleSaveQuestions}
                onNavigateToPaperGen={() => setActiveTab('paper_generator')}
              />
            )}
            {activeTab === 'ai_book_scanner' && (
              <AIBookScannerView
                questions={questions}
                onSaveQuestions={handleSaveQuestions}
                canDeleteRecords={canDeleteRecords}
              />
            )}
            
            {activeTab === 'bisp_slip' && (
              <BispSlipView
                students={students}
                teachers={teachers}
                settings={settings}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'paper_generator' && (
              <PaperGeneratorView
                questions={questions}
                subjects={subjects}
                settings={settings}
                onNavigateToQuestionBank={() => setActiveTab('question_bank')}
                onSaveQuestions={handleSaveQuestions}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'omr_scanner' && (
              <OMRScannerView
                students={students}
                settings={settings}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
                archive={archive}
                onUpsertStudentTestRecords={handleUpsertStudentTestRecords}
              />
            )}

            {activeTab === 'certificates' && (
              <CertificateCenterView
                students={students}
                certificates={certificates}
                onSaveCertificates={handleSaveCertificates}
                onSaveStudents={handleSaveStudents}
                settings={settings}
                onIssueOutward={handleIssueOutward}
                onBatchIssueOutward={handleBatchIssueOutward}
                outwardRecords={outwardRecords}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'signature_stamp_studio' && (
              <SignatureStampView
                settings={settings}
                onSaveSettings={handleSaveSettings}
                students={students}
                teachers={teachers}
                onSaveTeachers={handleSaveTeachers}
              />
            )}

            {activeTab === 'qr_barcode_studio' && (
              <QRBarcodeView
                students={students}
                teachers={teachers}
                settings={settings}
                outwardRecords={outwardRecords}
                onSelectTab={setActiveTab}
              />
            )}

            {activeTab === 'google_hub' && (
              <GoogleHubView
                settings={settings}
              />
            )}

            {activeTab === 'sms_center' && (
              <SmsCenterView
                students={students}
                attendance={attendance}
                marksRecords={marksRecords}
                studentTestRecords={studentTestRecords}
                smsLogs={smsLogs}
                smsSettings={smsSettings}
                settings={settings}
                onSaveSmsLogs={handleSaveSmsLogs}
                onSaveSmsSettings={handleSaveSmsSettings}
                onSaveStudents={handleSaveStudents}
              />
            )}

            {activeTab === 'outward_register' && (
              <OutwardRegisterView
                outwardRecords={outwardRecords}
                onSaveOutward={handleSaveOutward}
                settings={settings}
                onIssueOutward={handleIssueOutward}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'hm_office_letters' && (
              <OfficeLettersView
                settings={settings}
                onSaveOutward={handleSaveOutward}
                onIssueOutward={handleIssueOutward}
                outwardRecords={outwardRecords}
                archive={archive}
                onSaveArchive={handleSaveArchive}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'school_estimates' && (
              <SchoolEstimatesView
                settings={settings}
                estimates={estimates}
                onSaveEstimates={handleSaveEstimates}
                outwardRecords={outwardRecords}
                onSaveOutward={handleAppendOutward}
                onIssueOutward={handleIssueOutward}
                onAutoArchive={handleAutoArchive}
              />
            )}

            {activeTab === 'photo-studio' && (
              <PhotoStudioView
                students={students}
                onSaveStudents={handleSaveStudents}
              />
            )}

            {activeTab === 'reports_analytics' && (
              <ReportsAnalyticsView
                students={students}
                teachers={teachers}
                attendance={attendance}
                marksRecords={marksRecords}
                certificates={certificates}
                outwardRecords={outwardRecords}
                settings={settings}
              />
            )}

            {activeTab === 'search_print' && (
              <SearchPrintView
                students={students}
                teachers={teachers}
                certificates={certificates}
                outwardRecords={outwardRecords}
                settings={settings}
                onNavigateTab={(tab) => setActiveTab(tab)}
                onSelectStudentForReport={handleGenerateReportCard}
              />
            )}

            {activeTab === 'digital_archive' && (
              <DigitalArchiveView
                archive={archive}
                onSaveArchive={handleSaveArchive}
              />
            )}

            {activeTab === 'data_import' && (
              <DataImportView
                onSaveStudents={handleSaveStudents}
                onSaveTeachers={handleSaveTeachers}
                currentStudents={students}
                currentTeachers={teachers}
              />
            )}

            {(activeTab === 'settings' || activeTab === 'google_drive_backup') && (
              <SettingsView
                settings={settings}
                onSaveSettings={handleSaveSettings}
                subjects={subjects}
                onSaveSubjects={handleSaveSubjects}
                onResetAllData={handleResetAllData}
                initialTab={activeTab === 'google_drive_backup' ? 'backup' : 'profile'}
                currentUser={currentUser}
                onCurrentUserUpdate={(updated) => setCurrentUser(updated)}
                onOpenShareModal={(sec = 'share') => setShareModalState({ open: true, section: sec })}
              />
            )}

            {activeTab === 'poster_maker' && (
              <PosterMakerView settings={settings} />
            )}
          </div>
        </main>
      </div>
      {/* Share App & Cross-Device Login + Android APK Modal */}
      <ShareAppModal
        isOpen={shareModalState.open}
        onClose={() => setShareModalState(prev => ({ ...prev, open: false }))}
        currentUser={currentUser}
        settings={settings}
        initialSection={shareModalState.section}
      />

      {/* Global Offline QR Attendance Scanner Modal */}
      <OfflineQRAttendanceModal
        isOpen={isGlobalQrAttendanceOpen}
        onClose={() => setIsGlobalQrAttendanceOpen(false)}
        students={students}
        teachers={teachers}
        studentAttendance={attendance}
        teacherAttendance={teacherAttendance}
        onSaveStudentAttendance={handleSaveAttendance}
        onSaveTeacherAttendance={handleSaveTeacherAttendance}
        settings={settings}
        defaultMode="all"
      />

      {/* Floating Sindhi SMS Auto-Dispatch Status Toast */}
      {smsBannerPrompt && (
        <div className="no-print fixed bottom-5 left-5 z-50 max-w-md bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 p-4 flex flex-col gap-2.5 animate-in fade-in slide-in-from-bottom-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div
                className={`p-2 rounded-xl text-white shrink-0 ${
                  smsBannerPrompt.deliveryState === 'auto_sent'
                    ? 'bg-emerald-600'
                    : smsBannerPrompt.deliveryState === 'failed'
                    ? 'bg-rose-600'
                    : 'bg-amber-600'
                }`}
              >
                <MessageSquareText size={16} />
              </div>
              <div>
                <p className="text-xs font-bold text-white">
                  {smsBannerPrompt.deliveryState === 'auto_sent'
                    ? `${smsBannerPrompt.sentCount || smsBannerPrompt.count} ${smsBannerPrompt.label} Auto-Sent (${smsBannerPrompt.senderId || DEFAULT_SMS_SENDER_ID})`
                    : smsBannerPrompt.deliveryState === 'sending'
                    ? `Sending ${smsBannerPrompt.count} ${smsBannerPrompt.label} (${smsBannerPrompt.senderId || DEFAULT_SMS_SENDER_ID})...`
                    : `${smsBannerPrompt.count} ${smsBannerPrompt.label} (${smsBannerPrompt.senderId || DEFAULT_SMS_SENDER_ID})`}
                </p>
                <p className="text-[11px] text-emerald-300 mt-0.5">
                  {smsBannerPrompt.statusNote || 'Sindhi SMS prepared for parent mobile.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSmsBannerPrompt(null)}
              className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              title="Dismiss"
            >
              <X size={14} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {smsBannerPrompt.deliveryState !== 'auto_sent' &&
              ((smsBannerPrompt.batchLogs && smsBannerPrompt.batchLogs.length > 0) ||
                (smsBannerPrompt.latestSms && isValidParentMobile(smsBannerPrompt.latestSms.parentMobile))) && (() => {
                const batch =
                  smsBannerPrompt.batchLogs && smsBannerPrompt.batchLogs.length > 0
                    ? smsBannerPrompt.batchLogs
                    : smsBannerPrompt.latestSms
                    ? [smsBannerPrompt.latestSms]
                    : [];
                const simNum = smsSettings.simPhoneNumber || DEFAULT_SIM_PHONE_NUMBER;
                const batches = buildGroupSmsBatches(batch, settings, simNum, 20);
                const firstBatch = batches[0];
                const smsUri =
                  firstBatch?.smsUri ||
                  (batch.length === 1
                    ? buildDeviceSmsUri(batch[0].parentMobile, batch[0].messageSindhi)
                    : buildGroupDeviceSmsUri(
                        batch.map(b => b.parentMobile),
                        buildCommonBatchMessageFromLogs(batch, settings, simNum)
                      ));
                const sentChunkIds = new Set((firstBatch?.logs || batch).map(b => b.id));
                const sendCountLabel = firstBatch ? firstBatch.logs.length : batch.length;
                return smsUri ? (
                  <a
                    href={smsUri}
                    onClick={() => {
                      const nowIso = new Date().toISOString();
                      // Delay React state/unmount briefly so Android/iOS handles sms: URI reliably
                      window.setTimeout(() => {
                        handleSaveSmsLogs(
                          smsLogsRef.current.map(l =>
                            sentChunkIds.has(l.id)
                              ? {
                                  ...l,
                                  status: 'dispatched',
                                  dispatchChannel: 'device_sms',
                                  dispatchedAt: nowIso,
                                  senderId: simNum,
                                  errorMessage: undefined
                                }
                              : l
                          )
                        );
                        if (batches.length <= 1) {
                          setSmsBannerPrompt(null);
                        } else {
                          const remaining = batch.filter(b => !sentChunkIds.has(b.id));
                          setSmsBannerPrompt({
                            ...smsBannerPrompt,
                            batchLogs: remaining,
                            count: remaining.length,
                            statusNote: `Batch 1 opened! Tap Send Next (${remaining.length}) or open SMS Center for remaining batches.`
                          });
                        }
                      }, 450);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                  >
                    <Smartphone size={13} />
                    {batch.length > 1
                      ? `One-Click Send All (${sendCountLabel}${batches.length > 1 ? ` of ${batch.length}` : ''}) via ${simNum}`
                      : `Send Offline via SIM ${simNum}`}
                  </a>
                ) : null;
              })()}
            <button
              type="button"
              onClick={() => {
                setActiveTab('sms_center');
                setSmsBannerPrompt(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold cursor-pointer"
            >
              {smsBannerPrompt.deliveryState === 'needs_gateway'
                ? 'Setup Auto-SMS Gateway'
                : 'Open SMS Center'}
            </button>
          </div>
        </div>
      )}

      <GeneralAIAssistant
        schoolData={{
          settings,
          students,
          teachers,
          attendance,
          teacherAttendance,
          marksRecords,
          studentTestRecords,
          subjects,
          certificates,
          outwardRecords,
          textbookItems,
          estimates
        }}
      />
    </div>
  );
}

export default App;
