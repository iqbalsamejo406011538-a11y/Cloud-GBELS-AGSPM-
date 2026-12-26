import React, { useState, useEffect, useCallback } from 'react';
import type { User } from 'firebase/auth';
import {
  FolderOpen,
  Video,
  FormInput,
  CheckSquare,
  Mail,
  FileText,
  FileSpreadsheet,
  Calendar,
  Presentation,
  MessageSquare,
  StickyNote,
  Users,
  GraduationCap,
  CloudUpload,
  RefreshCw,
  LogOut,
  Plus,
  Trash2,
  Send,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  Search,
  CheckCircle2,
  Loader2,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  auth,
  authFetch,
  getInMemoryWorkspaceToken,
  getWorkspaceAccountProfile,
  initWorkspaceAuth,
  logOutWorkspace,
  preloadGisClient,
  signInWithGoogle,
  type WorkspaceAccountProfile,
} from '../lib/firebase';
import {
  addQuestionToGoogleForm,
  appendSpreadsheetRows,
  appendTextToGoogleDoc,
  createCalendarEvent,
  createContact,
  createCourseAnnouncement,
  createGoogleDoc,
  createGoogleForm,
  createKeepNote,
  createMeetSpace,
  createPresentation,
  createSpreadsheet,
  createTask,
  deleteCalendarEvent,
  deleteContact,
  deleteTask,
  getGoogleDoc,
  getGoogleFormResponses,
  getPresentation,
  getSpreadsheetValues,
  listCalendarEvents,
  listChatMessages,
  listChatSpaces,
  listClassroomCourses,
  listContacts,
  listCourseAnnouncements,
  listCourseWork,
  listDriveFilesByMime,
  listGmailMessages,
  listKeepNotes,
  listMeetConferenceRecords,
  listTaskLists,
  listTasks,
  openGooglePicker,
  sendChatMessage,
  sendGmailMessage,
  toggleTaskStatus,
  trashGmailMessage,
  WorkspaceApiError,
  type CalendarEventItem,
  type GmailMessageSummary,
  type GoogleContactPerson,
  type GoogleTaskItem,
  type GoogleTaskList,
  type MeetSpaceInfo,
  type PickedDriveFile,
} from '../lib/googleWorkspace';
import { StorageService } from '../lib/storage';
import { InstitutionalSettings } from '../types';

export type WorkspaceServiceId =
  | 'picker'
  | 'gmail'
  | 'calendar'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'forms'
  | 'meet'
  | 'tasks'
  | 'chat'
  | 'keep'
  | 'contacts'
  | 'classroom'
  | 'cloud_sync';

interface ConfirmActionState {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

interface CloudSnapshotMeta {
  id: number;
  schoolName: string;
  semisCode: string;
  studentCount: number;
  teacherCount: number;
  createdAt: string;
}

interface WorkspaceActivityMeta {
  id: number;
  serviceName: string;
  action: string;
  summary: string;
  createdAt: string;
}

interface GoogleWorkspacePanelProps {
  settings: InstitutionalSettings;
  onAddSavedLink?: (item: {
    title: string;
    url: string;
    category: 'google_docs' | 'google_drive' | 'google_forms' | 'custom';
    description?: string;
  }) => void;
}

const SERVICE_TABS: Array<{ id: WorkspaceServiceId; label: string; icon: React.FC<any> }> = [
  { id: 'picker', label: 'Picker & Drive', icon: FolderOpen },
  { id: 'gmail', label: 'Gmail', icon: Mail },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'docs', label: 'Docs', icon: FileText },
  { id: 'sheets', label: 'Sheets', icon: FileSpreadsheet },
  { id: 'slides', label: 'Slides', icon: Presentation },
  { id: 'forms', label: 'Forms', icon: FormInput },
  { id: 'meet', label: 'Meet', icon: Video },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'keep', label: 'Keep', icon: StickyNote },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'classroom', label: 'Classroom', icon: GraduationCap },
  { id: 'cloud_sync', label: 'Cloud Backup', icon: CloudUpload },
];

export const GoogleWorkspacePanel: React.FC<GoogleWorkspacePanelProps> = ({
  settings,
  onAddSavedLink,
}) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<WorkspaceAccountProfile | User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeService, setActiveService] = useState<WorkspaceServiceId>('picker');
  const [loading, setLoading] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Explicit confirmation dialog state (required before any mutating/destructive action)
  const [confirmModal, setConfirmModal] = useState<ConfirmActionState | null>(null);
  const [isConfirmExecuting, setIsConfirmExecuting] = useState(false);

  // Picker state
  const [pickedFiles, setPickedFiles] = useState<PickedDriveFile[]>([]);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  // Gmail state
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [selectedMail, setSelectedMail] = useState<GmailMessageSummary | null>(null);
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');

  // Calendar state
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [eventStart, setEventStart] = useState('09:00');
  const [eventEnd, setEventEnd] = useState('10:00');
  const [eventDesc, setEventDesc] = useState('');

  // Docs state
  const [docsList, setDocsList] = useState<any[]>([]);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocBody, setNewDocBody] = useState('');
  const [selectedDocContent, setSelectedDocContent] = useState<{
    documentId: string;
    title: string;
    text: string;
  } | null>(null);
  const [appendDocText, setAppendDocText] = useState('');

  // Sheets state
  const [sheetsList, setSheetsList] = useState<any[]>([]);
  const [newSheetTitle, setNewSheetTitle] = useState('');
  const [selectedSheet, setSelectedSheet] = useState<{
    spreadsheetId: string;
    title: string;
    sheetTitle: string;
    rows: string[][];
  } | null>(null);
  const [sheetRowInput, setSheetRowInput] = useState('');

  // Slides state
  const [slidesList, setSlidesList] = useState<any[]>([]);
  const [newSlideTitle, setNewSlideTitle] = useState('');
  const [selectedSlideMeta, setSelectedSlideMeta] = useState<any | null>(null);

  // Forms state
  const [formsList, setFormsList] = useState<any[]>([]);
  const [newFormTitle, setNewFormTitle] = useState('');
  const [selectedForm, setSelectedForm] = useState<any | null>(null);
  const [formResponses, setFormResponses] = useState<any[]>([]);
  const [newFormQuestion, setNewFormQuestion] = useState('');

  // Meet state
  const [meetSpaces, setMeetSpaces] = useState<MeetSpaceInfo[]>([]);
  const [conferenceRecords, setConferenceRecords] = useState<any[]>([]);

  // Tasks state
  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedTaskListId, setSelectedTaskListId] = useState<string>('');
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');

  // Chat state
  const [chatSpaces, setChatSpaces] = useState<any[]>([]);
  const [selectedChatSpace, setSelectedChatSpace] = useState<any | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [chatNotice, setChatNotice] = useState<string | null>(null);

  // Keep state
  const [keepNotes, setKeepNotes] = useState<any[]>([]);
  const [keepNotice, setKeepNotice] = useState<string | null>(null);
  const [newKeepTitle, setNewKeepTitle] = useState('');
  const [newKeepBody, setNewKeepBody] = useState('');

  // Contacts state
  const [contacts, setContacts] = useState<GoogleContactPerson[]>([]);
  const [contactSearch, setContactSearch] = useState('');
  const [newContactName, setNewContactName] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');

  // Classroom state
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<any | null>(null);
  const [courseWork, setCourseWork] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [newAnnouncementText, setNewAnnouncementText] = useState('');

  // Cloud Sync state
  const [snapshots, setSnapshots] = useState<CloudSnapshotMeta[]>([]);
  const [activities, setActivities] = useState<WorkspaceActivityMeta[]>([]);

  useEffect(() => {
    preloadGisClient().catch(() => {});
    const existing = getInMemoryWorkspaceToken();
    const existingProfile = getWorkspaceAccountProfile() || auth.currentUser;
    if (existing && existingProfile) {
      setUser(existingProfile);
      setAccessToken(existing);
      setNeedsAuth(false);
      setIsCheckingAuth(false);
    }

    const unsubscribe = initWorkspaceAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      (currentUser) => {
        setUser(currentUser);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, []);

  const logActivity = useCallback(async (serviceName: string, action: string, summary: string, externalId = '') => {
    try {
      await authFetch('/api/sql/workspace-activity', {
        method: 'POST',
        body: JSON.stringify({ serviceName, action, summary, externalId }),
      });
    } catch {
      // Non-blocking audit log
    }
  }, []);

  const handleApiError = useCallback((err: unknown, fallbackMessage: string) => {
    if (err instanceof WorkspaceApiError && err.status === 401) {
      setAccessToken(null);
      setNeedsAuth(true);
      setAuthNotice('Your Google session expired. Please sign in again to continue.');
      return;
    }
    const msg = err instanceof Error ? err.message : fallbackMessage;
    setErrorNotice(msg);
  }, []);

  const handleGoogleLogin = async (switchAccount = false) => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setErrorNotice(null);
    try {
      const result = await signInWithGoogle({ switchAccount });
      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
      // Warm up Cloud SQL user profile
      authFetch('/api/sql/me').catch(() => {});
    } catch (err: any) {
      console.error('Workspace sign-in failed:', err);
      const code = String(err?.code || '');
      if (code === 'auth/popup-blocked' || code === 'popup_failed_to_open') {
        setAuthNotice('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
      } else {
        setAuthNotice(
          err?.message || 'Sign-in was cancelled or incomplete. Please try again to connect Google Workspace.',
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logOutWorkspace();
    setAccessToken(null);
    setUser(null);
    setNeedsAuth(true);
    setSuccessNotice(null);
    setErrorNotice(null);
  };

  const loadActiveServiceData = useCallback(
    async (serviceId: WorkspaceServiceId, tok: string) => {
      setLoading(true);
      setErrorNotice(null);
      try {
        switch (serviceId) {
          case 'picker': {
            break;
          }
          case 'gmail': {
            const msgs = await listGmailMessages(tok, 12);
            setGmailMessages(msgs);
            break;
          }
          case 'calendar': {
            const events = await listCalendarEvents(tok);
            setCalendarEvents(events);
            break;
          }
          case 'docs': {
            const files = await listDriveFilesByMime(tok, 'application/vnd.google-apps.document');
            setDocsList(files);
            break;
          }
          case 'sheets': {
            const files = await listDriveFilesByMime(tok, 'application/vnd.google-apps.spreadsheet');
            setSheetsList(files);
            break;
          }
          case 'slides': {
            const files = await listDriveFilesByMime(tok, 'application/vnd.google-apps.presentation');
            setSlidesList(files);
            break;
          }
          case 'forms': {
            const files = await listDriveFilesByMime(tok, 'application/vnd.google-apps.form');
            setFormsList(files);
            break;
          }
          case 'meet': {
            const records = await listMeetConferenceRecords(tok);
            setConferenceRecords(records);
            break;
          }
          case 'tasks': {
            const lists = await listTaskLists(tok);
            setTaskLists(lists);
            const activeListId = selectedTaskListId || lists[0]?.id || '@default';
            if (lists[0]?.id && !selectedTaskListId) {
              setSelectedTaskListId(lists[0].id);
            }
            const items = await listTasks(tok, activeListId);
            setTasks(items);
            break;
          }
          case 'chat': {
            setChatNotice(null);
            try {
              const spaces = await listChatSpaces(tok);
              setChatSpaces(spaces);
            } catch (chatErr) {
              if (chatErr instanceof WorkspaceApiError) {
                if (
                  chatErr.status === 404 ||
                  chatErr.message.toLowerCase().includes('chat app not found')
                ) {
                  setChatNotice(
                    'Google Chat requires a Business or Enterprise Google Workspace account and configuring the Chat App in Google Cloud Console (APIs > Google Chat API > Configuration) for project directed-blueprint-wlcf1.',
                  );
                } else {
                  setChatNotice(chatErr.message);
                }
                setChatSpaces([]);
              } else {
                throw chatErr;
              }
            }
            break;
          }
          case 'keep': {
            setKeepNotice(null);
            try {
              const notes = await listKeepNotes(tok);
              setKeepNotes(notes);
            } catch (keepErr) {
              if (keepErr instanceof WorkspaceApiError) {
                setKeepNotice(
                  'Google Keep API is restricted to Enterprise Google Workspace accounts with domain-wide delegation enabled. Consumer @gmail.com accounts cannot access Keep notes via OAuth.',
                );
                setKeepNotes([]);
              } else {
                throw keepErr;
              }
            }
            break;
          }
          case 'contacts': {
            const people = await listContacts(tok);
            setContacts(people);
            break;
          }
          case 'classroom': {
            const list = await listClassroomCourses(tok);
            setCourses(list);
            break;
          }
          case 'cloud_sync': {
            const res = await authFetch('/api/sql/me');
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || 'Unable to load saved cloud records.');
            setSnapshots(Array.isArray(data.snapshots) ? data.snapshots : []);
            setActivities(Array.isArray(data.activities) ? data.activities : []);
            break;
          }
        }
      } catch (err) {
        handleApiError(err, 'Failed to load data from Google Workspace.');
      } finally {
        setLoading(false);
      }
    },
    [handleApiError, selectedTaskListId],
  );

  useEffect(() => {
    if (!needsAuth && accessToken) {
      loadActiveServiceData(activeService, accessToken);
    }
  }, [activeService, accessToken, needsAuth, loadActiveServiceData]);

  const requestConfirm = (config: ConfirmActionState) => {
    setConfirmModal(config);
  };

  const runConfirmedAction = async () => {
    if (!confirmModal) return;
    setIsConfirmExecuting(true);
    setErrorNotice(null);
    setSuccessNotice(null);
    try {
      await confirmModal.onConfirm();
      setConfirmModal(null);
    } catch (err) {
      setConfirmModal(null);
      handleApiError(err, 'Action could not be completed.');
    } finally {
      setIsConfirmExecuting(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 1800);
  };

  if (isCheckingAuth) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3 shadow-sm">
        <Loader2 size={28} className="mx-auto text-blue-600 animate-spin" />
        <p className="text-sm font-bold text-slate-700">Checking Google Workspace connection...</p>
      </div>
    );
  }

  if (needsAuth || !accessToken) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-sm text-slate-900">
        <div className="max-w-2xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-extrabold">
            <GraduationCap size={15} />
            <span>Google Workspace Suite & Cloud Backup</span>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-black text-slate-900 tracking-tight">
              Connect Your Google Account
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with Google to access Google Picker, Meet, Forms, Tasks, Gmail, Docs, Sheets,
              Calendar, Slides, Chat, Keep, Contacts, Google Classroom, and encrypted school cloud backups directly inside your dashboard.
            </p>
          </div>

          {authNotice && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-center gap-2">
              <AlertTriangle size={16} className="shrink-0 text-amber-600" />
              <span>{authNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-left">
            {[
              { label: 'Gmail & Chat', icon: Mail },
              { label: 'Docs, Sheets & Slides', icon: FileText },
              { label: 'Meet & Calendar', icon: Video },
              { label: 'Classroom, Forms & Tasks', icon: GraduationCap },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2"
                >
                  <Icon size={16} className="text-blue-600 shrink-0" />
                  <span className="text-xs font-bold text-slate-700">{item.label}</span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleGoogleLogin(false)}
              disabled={isLoggingIn}
              className="gsi-material-button inline-flex items-center gap-3 px-6 py-3 bg-white hover:bg-slate-50 active:bg-slate-100 border border-[#747775] rounded-full shadow-sm hover:shadow transition-all cursor-pointer disabled:opacity-60"
            >
              <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-5 h-5 block">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </span>
              <span className="text-sm font-semibold text-[#1f1f1f] tracking-wide">
                {isLoggingIn ? 'Connecting...' : 'Sign in with Google'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleGoogleLogin(true)}
              disabled={isLoggingIn}
              className="inline-flex items-center gap-2 px-5 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-full text-slate-700 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>Choose Another Google Account</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Connected Account Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Google User'}
              className="w-10 h-10 rounded-full border border-slate-200 object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 font-black flex items-center justify-center">
              {(user?.displayName || user?.email || 'G')[0].toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-sm font-black text-slate-900">
              {user?.displayName || 'Google Workspace Connected'}
            </p>
            <p className="text-xs text-slate-500 font-medium">{user?.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleGoogleLogin(true)}
            disabled={isLoggingIn}
            className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            Switch Account
          </button>

          <button
            type="button"
            onClick={() => loadActiveServiceData(activeService, accessToken)}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleGoogleLogout}
            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut size={14} />
            <span>Disconnect</span>
          </button>
        </div>
      </div>

      {/* Notices */}
      {errorNotice && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0 text-rose-600" />
            <span>{errorNotice}</span>
          </div>
          <button type="button" onClick={() => setErrorNotice(null)} className="text-rose-500 hover:text-rose-700">
            <X size={15} />
          </button>
        </div>
      )}

      {successNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
            <span>{successNotice}</span>
          </div>
          <button type="button" onClick={() => setSuccessNotice(null)} className="text-emerald-600 hover:text-emerald-800">
            <X size={15} />
          </button>
        </div>
      )}

      {/* Workspace Service Navigation Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2.5 shadow-2xs flex flex-wrap gap-1.5">
        {SERVICE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeService === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveService(tab.id);
                setErrorNotice(null);
                setSuccessNotice(null);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Service Content Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs min-h-[420px]">
        {loading ? (
          <div className="py-16 text-center space-y-3">
            <Loader2 size={28} className="mx-auto text-blue-600 animate-spin" />
            <p className="text-xs font-bold text-slate-600">Loading live Google Workspace data...</p>
          </div>
        ) : (
          <>
            {/* 1. GOOGLE PICKER */}
            {activeService === 'picker' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Google Picker & Drive Files</h3>
                    <p className="text-xs text-slate-500">
                      Open Google Picker to select any Drive document, sheet, presentation, or folder for school use.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setErrorNotice(null);
                      try {
                        const file = await openGooglePicker(accessToken);
                        if (file) {
                          setPickedFiles((prev) => [file, ...prev.filter((p) => p.id !== file.id)]);
                          setSuccessNotice(`Selected "${file.name}" from Google Drive.`);
                          await logActivity('Google Picker', 'select_file', `Picked ${file.name}`, file.id);
                        }
                      } catch (err) {
                        handleApiError(err, 'Unable to open Google Picker.');
                      }
                    }}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-sm"
                  >
                    <FolderOpen size={15} />
                    <span>Open Google Picker</span>
                  </button>
                </div>

                {pickedFiles.length === 0 ? (
                  <div className="py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
                    <FolderOpen size={30} className="mx-auto text-slate-400" />
                    <p className="text-xs font-bold text-slate-700">No files picked in this session yet</p>
                    <p className="text-[11px] text-slate-500">
                      Click "Open Google Picker" above to choose files directly from your Google Drive.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pickedFiles.map((f) => (
                      <div key={f.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{f.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{f.mimeType || 'Drive File'}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onAddSavedLink && (
                            <button
                              type="button"
                              onClick={() => {
                                onAddSavedLink({
                                  title: f.name,
                                  url: f.url,
                                  category: 'google_drive',
                                  description: 'Picked via Google Picker',
                                });
                                setSuccessNotice(`Saved "${f.name}" to your Dashboard Links.`);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Save Link
                            </button>
                          )}
                          <a
                            href={f.url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-blue-600"
                          >
                            <ExternalLink size={14} />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 2. GMAIL */}
            {activeService === 'gmail' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-3">
                  <h3 className="text-base font-black text-slate-900">Recent Inbox Messages</h3>
                  {gmailMessages.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
                      No messages returned from Gmail.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                      {gmailMessages.map((msg) => (
                        <div
                          key={msg.id}
                          onClick={() => setSelectedMail(msg)}
                          className={`p-3 rounded-xl border cursor-pointer transition-all ${
                            selectedMail?.id === msg.id
                              ? 'border-blue-500 bg-blue-50'
                              : 'border-slate-200 bg-white hover:border-blue-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-black text-slate-900 truncate">{msg.subject}</p>
                              <p className="text-[11px] text-slate-500 truncate">{msg.from}</p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                requestConfirm({
                                  title: 'Move Email to Trash?',
                                  description: `Are you sure you want to move "${msg.subject}" to Gmail Trash?`,
                                  confirmLabel: 'Move to Trash',
                                  danger: true,
                                  onConfirm: async () => {
                                    await trashGmailMessage(accessToken, msg.id);
                                    setGmailMessages((prev) => prev.filter((m) => m.id !== msg.id));
                                    if (selectedMail?.id === msg.id) setSelectedMail(null);
                                    setSuccessNotice('Email moved to Trash.');
                                    await logActivity('Gmail', 'trash_message', msg.subject, msg.id);
                                  },
                                });
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Move to Trash"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1.5 line-clamp-2">{msg.snippet}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                  <h4 className="text-sm font-black text-slate-900">Compose Email via Gmail</h4>
                  <input
                    type="email"
                    value={mailTo}
                    onChange={(e) => setMailTo(e.target.value)}
                    placeholder="Recipient email (e.g. teacher@school.edu.pk)"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    value={mailSubject}
                    onChange={(e) => setMailSubject(e.target.value)}
                    placeholder="Subject"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <textarea
                    rows={5}
                    value={mailBody}
                    onChange={(e) => setMailBody(e.target.value)}
                    placeholder="Write official message..."
                    className="w-full p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={!mailTo.trim() || !mailSubject.trim() || !mailBody.trim()}
                    onClick={() => {
                      requestConfirm({
                        title: 'Send Email via Gmail?',
                        description: `Send email "${mailSubject}" to ${mailTo}?`,
                        confirmLabel: 'Send Email',
                        onConfirm: async () => {
                          const sent = await sendGmailMessage(accessToken, mailTo, mailSubject, mailBody);
                          setMailTo('');
                          setMailSubject('');
                          setMailBody('');
                          setSuccessNotice('Email sent via Gmail.');
                          await logActivity('Gmail', 'send_email', `Sent to ${mailTo}`, sent?.id || '');
                        },
                      });
                    }}
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send size={14} />
                    <span>Review & Send Email</span>
                  </button>
                </div>
              </div>
            )}

            {/* 3. GOOGLE CALENDAR */}
            {activeService === 'calendar' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-3">
                  <h3 className="text-base font-black text-slate-900">Upcoming School Calendar Events</h3>
                  {calendarEvents.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
                      No upcoming events on your primary Google Calendar.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                      {calendarEvents.map((ev) => (
                        <div key={ev.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-900 truncate">{ev.summary || 'Untitled Event'}</p>
                            <p className="text-[11px] text-slate-500">
                              {ev.start?.dateTime
                                ? new Date(ev.start.dateTime).toLocaleString()
                                : ev.start?.date || ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {ev.htmlLink && (
                              <a
                                href={ev.htmlLink}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:text-blue-600"
                              >
                                <ExternalLink size={14} />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                requestConfirm({
                                  title: 'Delete Calendar Event?',
                                  description: `Remove "${ev.summary || 'this event'}" from your Google Calendar?`,
                                  confirmLabel: 'Delete Event',
                                  danger: true,
                                  onConfirm: async () => {
                                    await deleteCalendarEvent(accessToken, ev.id);
                                    setCalendarEvents((prev) => prev.filter((item) => item.id !== ev.id));
                                    setSuccessNotice('Calendar event deleted.');
                                    await logActivity('Google Calendar', 'delete_event', ev.summary || ev.id, ev.id);
                                  },
                                });
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                  <h4 className="text-sm font-black text-slate-900">Schedule Calendar Event</h4>
                  <input
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="Event title (e.g. Parent-Teacher Meeting)"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                    />
                    <input
                      type="time"
                      value={eventStart}
                      onChange={(e) => setEventStart(e.target.value)}
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                    />
                    <input
                      type="time"
                      value={eventEnd}
                      onChange={(e) => setEventEnd(e.target.value)}
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={eventDesc}
                    onChange={(e) => setEventDesc(e.target.value)}
                    placeholder="Agenda or notes..."
                    className="w-full p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={!eventTitle.trim() || !eventDate}
                    onClick={() => {
                      requestConfirm({
                        title: 'Add Event to Google Calendar?',
                        description: `Schedule "${eventTitle}" on ${eventDate} (${eventStart} - ${eventEnd})?`,
                        confirmLabel: 'Create Event',
                        onConfirm: async () => {
                          const created = await createCalendarEvent(accessToken, {
                            summary: eventTitle,
                            description: eventDesc,
                            date: eventDate,
                            startTime: eventStart,
                            endTime: eventEnd,
                          });
                          setCalendarEvents((prev) => [created, ...prev]);
                          setEventTitle('');
                          setEventDesc('');
                          setSuccessNotice('Event added to Google Calendar.');
                          await logActivity('Google Calendar', 'create_event', created.summary, created.id);
                        },
                      });
                    }}
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Schedule Event</span>
                  </button>
                </div>
              </div>
            )}

            {/* 4. GOOGLE DOCS */}
            {activeService === 'docs' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 space-y-3">
                  <h3 className="text-base font-black text-slate-900">Your Google Docs</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newDocTitle}
                      onChange={(e) => setNewDocTitle(e.target.value)}
                      placeholder="New Google Doc title..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={!newDocTitle.trim()}
                      onClick={() => {
                        requestConfirm({
                          title: 'Create New Google Doc?',
                          description: `Create a new Google Doc titled "${newDocTitle}"?`,
                          confirmLabel: 'Create Doc',
                          onConfirm: async () => {
                            const created = await createGoogleDoc(accessToken, newDocTitle, newDocBody);
                            const docObj = {
                              id: created.documentId,
                              name: created.title || newDocTitle,
                              webViewLink: `https://docs.google.com/document/d/${created.documentId}/edit`,
                            };
                            setDocsList((prev) => [docObj, ...prev]);
                            setNewDocTitle('');
                            setNewDocBody('');
                            setSuccessNotice(`Created Google Doc "${docObj.name}".`);
                            await logActivity('Google Docs', 'create_doc', docObj.name, docObj.id);
                          },
                        });
                      }}
                      className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                    >
                      Create Doc
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={newDocBody}
                    onChange={(e) => setNewDocBody(e.target.value)}
                    placeholder="Optional initial paragraph text..."
                    className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
                  />

                  <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                    {docsList.length === 0 ? (
                      <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl">
                        No Google Docs found. Create one above!
                      </p>
                    ) : (
                      docsList.map((d) => (
                        <div
                          key={d.id}
                          onClick={async () => {
                            try {
                              const content = await getGoogleDoc(accessToken, d.id);
                              setSelectedDocContent(content);
                            } catch (err) {
                              handleApiError(err, 'Unable to read Google Doc.');
                            }
                          }}
                          className="p-3 rounded-xl border border-slate-200 hover:border-blue-400 cursor-pointer flex items-center justify-between gap-2"
                        >
                          <span className="text-xs font-bold text-slate-900 truncate">{d.name}</span>
                          {d.webViewLink && (
                            <a
                              href={d.webViewLink}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="p-1 text-slate-400 hover:text-blue-600"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                  {selectedDocContent ? (
                    <>
                      <h4 className="text-sm font-black text-slate-900">{selectedDocContent.title}</h4>
                      <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap max-h-[220px] overflow-y-auto">
                        {selectedDocContent.text.trim() || '(Empty document)'}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={appendDocText}
                          onChange={(e) => setAppendDocText(e.target.value)}
                          placeholder="Append text to document..."
                          className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={!appendDocText.trim()}
                          onClick={() => {
                            requestConfirm({
                              title: 'Update Google Doc?',
                              description: `Append this text to "${selectedDocContent.title}"?`,
                              confirmLabel: 'Append Text',
                              onConfirm: async () => {
                                await appendTextToGoogleDoc(
                                  accessToken,
                                  selectedDocContent.documentId,
                                  appendDocText,
                                );
                                const refreshed = await getGoogleDoc(accessToken, selectedDocContent.documentId);
                                setSelectedDocContent(refreshed);
                                setAppendDocText('');
                                setSuccessNotice('Document updated.');
                                await logActivity('Google Docs', 'append_text', selectedDocContent.title, selectedDocContent.documentId);
                              },
                            });
                          }}
                          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                        >
                          Append
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500 py-16">
                      Click any Google Doc on the left to read or append text.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 5. GOOGLE SHEETS */}
            {activeService === 'sheets' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 space-y-3">
                  <h3 className="text-base font-black text-slate-900">Your Google Sheets</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSheetTitle}
                      onChange={(e) => setNewSheetTitle(e.target.value)}
                      placeholder="New spreadsheet title..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={!newSheetTitle.trim()}
                      onClick={() => {
                        requestConfirm({
                          title: 'Create New Google Sheet?',
                          description: `Create spreadsheet "${newSheetTitle}" with school metadata header?`,
                          confirmLabel: 'Create Sheet',
                          onConfirm: async () => {
                            const created = await createSpreadsheet(accessToken, newSheetTitle, [
                              ['School', 'Date', 'Notes'],
                              [settings.schoolName || 'GBELS School', new Date().toISOString().split('T')[0], 'Created via School Hub'],
                            ]);
                            setSheetsList((prev) => [
                              {
                                id: created.spreadsheetId,
                                name: created.properties?.title || newSheetTitle,
                                webViewLink: created.spreadsheetUrl,
                              },
                              ...prev,
                            ]);
                            setNewSheetTitle('');
                            setSuccessNotice('Spreadsheet created in Google Sheets.');
                            await logActivity('Google Sheets', 'create_sheet', newSheetTitle, created.spreadsheetId);
                          },
                        });
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                    >
                      Create
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {sheetsList.length === 0 ? (
                      <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl">
                        No Google Sheets found.
                      </p>
                    ) : (
                      sheetsList.map((s) => (
                        <div
                          key={s.id}
                          onClick={async () => {
                            try {
                              const loaded = await getSpreadsheetValues(accessToken, s.id);
                              setSelectedSheet(loaded);
                            } catch (err) {
                              handleApiError(err, 'Unable to read spreadsheet.');
                            }
                          }}
                          className="p-3 rounded-xl border border-slate-200 hover:border-emerald-500 cursor-pointer flex items-center justify-between gap-2"
                        >
                          <span className="text-xs font-bold text-slate-900 truncate">{s.name}</span>
                          {s.webViewLink && (
                            <a
                              href={s.webViewLink}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="p-1 text-slate-400 hover:text-emerald-600"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                  {selectedSheet ? (
                    <>
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-black text-slate-900">
                          {selectedSheet.title} ({selectedSheet.sheetTitle})
                        </h4>
                      </div>
                      <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl max-h-[240px]">
                        <table className="w-full text-left text-xs">
                          <tbody>
                            {selectedSheet.rows.length === 0 ? (
                              <tr>
                                <td className="p-4 text-slate-500">Sheet tab is empty.</td>
                              </tr>
                            ) : (
                              selectedSheet.rows.map((row, rIdx) => (
                                <tr key={rIdx} className="border-b border-slate-100">
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="px-3 py-1.5 text-slate-800 whitespace-nowrap">
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={sheetRowInput}
                          onChange={(e) => setSheetRowInput(e.target.value)}
                          placeholder="Append row (comma-separated, e.g. Class 8, 32, Present)"
                          className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={!sheetRowInput.trim() || !selectedSheet.sheetTitle}
                          onClick={() => {
                            const cells = sheetRowInput.split(',').map((c) => c.trim());
                            requestConfirm({
                              title: 'Append Row to Google Sheet?',
                              description: `Add [${cells.join(' | ')}] to "${selectedSheet.title}"?`,
                              confirmLabel: 'Append Row',
                              onConfirm: async () => {
                                await appendSpreadsheetRows(
                                  accessToken,
                                  selectedSheet.spreadsheetId,
                                  selectedSheet.sheetTitle,
                                  [cells],
                                );
                                const refreshed = await getSpreadsheetValues(accessToken, selectedSheet.spreadsheetId);
                                setSelectedSheet(refreshed);
                                setSheetRowInput('');
                                setSuccessNotice('Row appended to spreadsheet.');
                                await logActivity('Google Sheets', 'append_row', selectedSheet.title, selectedSheet.spreadsheetId);
                              },
                            });
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                        >
                          Add Row
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500 py-16">
                      Select a spreadsheet on the left to view rows or append data.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 6. GOOGLE SLIDES */}
            {activeService === 'slides' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Google Slides Presentations</h3>
                    <p className="text-xs text-slate-500">Create and inspect lesson or assembly presentations.</p>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSlideTitle}
                      onChange={(e) => setNewSlideTitle(e.target.value)}
                      placeholder="New presentation title..."
                      className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={!newSlideTitle.trim()}
                      onClick={() => {
                        requestConfirm({
                          title: 'Create Google Slides Deck?',
                          description: `Create presentation "${newSlideTitle}" in your Google Drive?`,
                          confirmLabel: 'Create Presentation',
                          onConfirm: async () => {
                            const created = await createPresentation(accessToken, newSlideTitle);
                            setSlidesList((prev) => [
                              {
                                id: created.presentationId,
                                name: created.title || newSlideTitle,
                                webViewLink: `https://docs.google.com/presentation/d/${created.presentationId}/edit`,
                              },
                              ...prev,
                            ]);
                            setNewSlideTitle('');
                            setSuccessNotice('Presentation created.');
                            await logActivity('Google Slides', 'create_presentation', newSlideTitle, created.presentationId);
                          },
                        });
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                    >
                      New Deck
                    </button>
                  </div>
                </div>

                {selectedSlideMeta && (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center justify-between">
                    <div>
                      <span className="font-black">{selectedSlideMeta.title}</span> —{' '}
                      {Array.isArray(selectedSlideMeta.slides) ? selectedSlideMeta.slides.length : 0} slide(s)
                    </div>
                    <a
                      href={`https://docs.google.com/presentation/d/${selectedSlideMeta.presentationId}/edit`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-amber-800 underline flex items-center gap-1"
                    >
                      Open in Slides <ExternalLink size={13} />
                    </a>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {slidesList.length === 0 ? (
                    <div className="col-span-full py-10 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                      No presentations found in Drive.
                    </div>
                  ) : (
                    slidesList.map((sl) => (
                      <div
                        key={sl.id}
                        onClick={async () => {
                          try {
                            const meta = await getPresentation(accessToken, sl.id);
                            setSelectedSlideMeta(meta);
                          } catch (err) {
                            handleApiError(err, 'Unable to load presentation details.');
                          }
                        }}
                        className="p-3.5 rounded-xl border border-slate-200 hover:border-amber-400 cursor-pointer flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-bold text-slate-900 truncate">{sl.name}</span>
                        {sl.webViewLink && (
                          <a
                            href={sl.webViewLink}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="p-1 text-slate-400 hover:text-amber-600"
                          >
                            <ExternalLink size={14} />
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 7. GOOGLE FORMS */}
            {activeService === 'forms' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 space-y-3">
                  <h3 className="text-base font-black text-slate-900">Google Forms</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newFormTitle}
                      onChange={(e) => setNewFormTitle(e.target.value)}
                      placeholder="New form title..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={!newFormTitle.trim()}
                      onClick={() => {
                        requestConfirm({
                          title: 'Create New Google Form?',
                          description: `Create Google Form "${newFormTitle}"?`,
                          confirmLabel: 'Create Form',
                          onConfirm: async () => {
                            const created = await createGoogleForm(accessToken, newFormTitle);
                            setFormsList((prev) => [
                              {
                                id: created.formId,
                                name: created.info?.title || newFormTitle,
                                webViewLink: created.responderUri,
                              },
                              ...prev,
                            ]);
                            setNewFormTitle('');
                            setSuccessNotice('Google Form created.');
                            await logActivity('Google Forms', 'create_form', newFormTitle, created.formId);
                          },
                        });
                      }}
                      className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                    >
                      Create Form
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {formsList.length === 0 ? (
                      <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl">
                        No Google Forms found.
                      </p>
                    ) : (
                      formsList.map((fm) => (
                        <div
                          key={fm.id}
                          onClick={async () => {
                            try {
                              const [resps] = await Promise.all([
                                getGoogleFormResponses(accessToken, fm.id).catch(() => []),
                              ]);
                              setSelectedForm(fm);
                              setFormResponses(resps);
                            } catch (err) {
                              handleApiError(err, 'Unable to load form details.');
                            }
                          }}
                          className="p-3 rounded-xl border border-slate-200 hover:border-purple-400 cursor-pointer flex items-center justify-between gap-2"
                        >
                          <span className="text-xs font-bold text-slate-900 truncate">{fm.name}</span>
                          {fm.webViewLink && (
                            <a
                              href={fm.webViewLink}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="p-1 text-slate-400 hover:text-purple-600"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                  {selectedForm ? (
                    <>
                      <h4 className="text-sm font-black text-slate-900">{selectedForm.name}</h4>
                      <p className="text-xs text-slate-600">
                        Total Submissions: <span className="font-bold">{formResponses.length}</span>
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newFormQuestion}
                          onChange={(e) => setNewFormQuestion(e.target.value)}
                          placeholder="Add a text question to this form..."
                          className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={!newFormQuestion.trim()}
                          onClick={() => {
                            requestConfirm({
                              title: 'Add Question to Form?',
                              description: `Insert question "${newFormQuestion}" into "${selectedForm.name}"?`,
                              confirmLabel: 'Add Question',
                              onConfirm: async () => {
                                await addQuestionToGoogleForm(accessToken, selectedForm.id, newFormQuestion);
                                setNewFormQuestion('');
                                setSuccessNotice('Question added to Google Form.');
                                await logActivity('Google Forms', 'add_question', selectedForm.name, selectedForm.id);
                              },
                            });
                          }}
                          className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                        >
                          Add Question
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500 py-16">
                      Select a form on the left to inspect responses or add a question.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 8. GOOGLE MEET */}
            {activeService === 'meet' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Google Meet Video Rooms</h3>
                    <p className="text-xs text-slate-500">
                      Create instant Google Meet links for parent conferences or staff briefings.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      requestConfirm({
                        title: 'Create New Google Meet Room?',
                        description: 'Create an open Google Meet video conference space on your account?',
                        confirmLabel: 'Create Meet Room',
                        onConfirm: async () => {
                          const space = await createMeetSpace(accessToken, 'OPEN');
                          setMeetSpaces((prev) => [space, ...prev]);
                          setSuccessNotice(`Google Meet room created: ${space.meetingCode}`);
                          await logActivity('Google Meet', 'create_space', space.meetingUri, space.meetingCode);
                        },
                      });
                    }}
                    className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black flex items-center gap-2 cursor-pointer"
                  >
                    <Video size={15} />
                    <span>Create Instant Meet Space</span>
                  </button>
                </div>

                {meetSpaces.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase text-slate-500">Created Spaces</h4>
                    {meetSpaces.map((sp) => (
                      <div key={sp.name} className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-black text-teal-950">Code: {sp.meetingCode}</p>
                          <p className="text-xs text-teal-700 font-mono">{sp.meetingUri}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyToClipboard(sp.meetingUri)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-teal-300 text-teal-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            {copiedText === sp.meetingUri ? <Check size={13} /> : <Copy size={13} />}
                            <span>{copiedText === sp.meetingUri ? 'Copied' : 'Copy Link'}</span>
                          </button>
                          <a
                            href={sp.meetingUri}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-bold flex items-center gap-1"
                          >
                            Join <ExternalLink size={13} />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase text-slate-500">Recent Conference History</h4>
                  {conferenceRecords.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                      No past Meet conference logs found.
                    </div>
                  ) : (
                    conferenceRecords.map((rec, idx) => (
                      <div key={rec.name || idx} className="p-3 rounded-xl border border-slate-200 text-xs flex justify-between">
                        <span className="font-bold text-slate-800">{rec.space || rec.name}</span>
                        <span className="text-slate-500">
                          {rec.startTime ? new Date(rec.startTime).toLocaleString() : ''}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 9. GOOGLE TASKS */}
            {activeService === 'tasks' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-4 space-y-2">
                  <h3 className="text-base font-black text-slate-900">Task Lists</h3>
                  {taskLists.map((tl) => (
                    <button
                      key={tl.id}
                      type="button"
                      onClick={async () => {
                        setSelectedTaskListId(tl.id);
                        const items = await listTasks(accessToken, tl.id);
                        setTasks(items);
                      }}
                      className={`w-full text-left p-3 rounded-xl border text-xs font-bold cursor-pointer ${
                        selectedTaskListId === tl.id
                          ? 'border-blue-500 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {tl.title}
                    </button>
                  ))}
                </div>

                <div className="lg:col-span-8 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="New school task..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      value={newTaskNotes}
                      onChange={(e) => setNewTaskNotes(e.target.value)}
                      placeholder="Optional notes"
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={!newTaskTitle.trim()}
                      onClick={() => {
                        const listId = selectedTaskListId || '@default';
                        requestConfirm({
                          title: 'Create Google Task?',
                          description: `Add task "${newTaskTitle}" to your Google Tasks?`,
                          confirmLabel: 'Add Task',
                          onConfirm: async () => {
                            const created = await createTask(accessToken, listId, newTaskTitle, newTaskNotes);
                            setTasks((prev) => [created, ...prev]);
                            setNewTaskTitle('');
                            setNewTaskNotes('');
                            setSuccessNotice('Task created.');
                            await logActivity('Google Tasks', 'create_task', created.title, created.id);
                          },
                        });
                      }}
                      className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                    >
                      Add Task
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[340px] overflow-y-auto">
                    {tasks.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                        No tasks in this list.
                      </div>
                    ) : (
                      tasks.map((t) => (
                        <div key={t.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={t.status === 'completed'}
                              onChange={() => {
                                const listId = selectedTaskListId || '@default';
                                requestConfirm({
                                  title: t.status === 'completed' ? 'Reopen Task?' : 'Mark Task Completed?',
                                  description: `Update status for "${t.title}"?`,
                                  confirmLabel: 'Update Task',
                                  onConfirm: async () => {
                                    const updated = await toggleTaskStatus(accessToken, listId, t);
                                    setTasks((prev) => prev.map((x) => (x.id === t.id ? updated : x)));
                                  },
                                });
                              }}
                              className="w-4 h-4 rounded cursor-pointer"
                            />
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-bold truncate ${
                                  t.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900'
                                }`}
                              >
                                {t.title}
                              </p>
                              {t.notes && <p className="text-[11px] text-slate-500 truncate">{t.notes}</p>}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const listId = selectedTaskListId || '@default';
                              requestConfirm({
                                title: 'Delete Task?',
                                description: `Permanently remove task "${t.title}"?`,
                                confirmLabel: 'Delete Task',
                                danger: true,
                                onConfirm: async () => {
                                  await deleteTask(accessToken, listId, t.id);
                                  setTasks((prev) => prev.filter((x) => x.id !== t.id));
                                  setSuccessNotice('Task deleted.');
                                },
                              });
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 10. GOOGLE CHAT */}
            {activeService === 'chat' && (
              <div className="space-y-4">
                <h3 className="text-base font-black text-slate-900">Google Chat Spaces & Messages</h3>
                {chatNotice ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                    <p className="font-bold">{chatNotice}</p>
                    <a
                      href="https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=directed-blueprint-wlcf1"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-blue-700 underline"
                    >
                      Configure Google Chat API in Cloud Console <ExternalLink size={13} />
                    </a>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-5 space-y-2">
                      {chatSpaces.length === 0 ? (
                        <div className="p-6 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                          No Google Chat spaces found.
                        </div>
                      ) : (
                        chatSpaces.map((sp) => (
                          <button
                            key={sp.name}
                            type="button"
                            onClick={async () => {
                              setSelectedChatSpace(sp);
                              const msgs = await listChatMessages(accessToken, sp.name);
                              setChatMessages(msgs);
                            }}
                            className={`w-full text-left p-3 rounded-xl border text-xs font-bold cursor-pointer ${
                              selectedChatSpace?.name === sp.name
                                ? 'border-blue-500 bg-blue-50'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            {sp.displayName || sp.name}
                          </button>
                        ))
                      )}
                    </div>
                    <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                      {selectedChatSpace ? (
                        <>
                          <div className="space-y-2 max-h-[260px] overflow-y-auto">
                            {chatMessages.map((m, i) => (
                              <div key={m.name || i} className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs">
                                <span className="font-bold text-slate-900">{m.sender?.displayName || 'Member'}: </span>
                                <span className="text-slate-700">{m.text}</span>
                              </div>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={chatDraft}
                              onChange={(e) => setChatDraft(e.target.value)}
                              placeholder="Type Chat message..."
                              className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                            />
                            <button
                              type="button"
                              disabled={!chatDraft.trim()}
                              onClick={() => {
                                requestConfirm({
                                  title: 'Send Google Chat Message?',
                                  description: `Post message to "${selectedChatSpace.displayName || selectedChatSpace.name}"?`,
                                  confirmLabel: 'Send Message',
                                  onConfirm: async () => {
                                    const posted = await sendChatMessage(accessToken, selectedChatSpace.name, chatDraft);
                                    setChatMessages((prev) => [...prev, posted]);
                                    setChatDraft('');
                                    setSuccessNotice('Message posted to Google Chat.');
                                  },
                                });
                              }}
                              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                            >
                              Send
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="py-12 text-center text-xs text-slate-500">
                          Select a Chat space to view or post messages.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 11. GOOGLE KEEP */}
            {activeService === 'keep' && (
              <div className="space-y-4">
                <h3 className="text-base font-black text-slate-900">Google Keep Notes</h3>
                {keepNotice ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    {keepNotice}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                      <h4 className="text-sm font-black text-slate-900">Create Keep Note</h4>
                      <input
                        type="text"
                        value={newKeepTitle}
                        onChange={(e) => setNewKeepTitle(e.target.value)}
                        placeholder="Note title..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                      />
                      <textarea
                        rows={4}
                        value={newKeepBody}
                        onChange={(e) => setNewKeepBody(e.target.value)}
                        placeholder="Note content..."
                        className="w-full p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        disabled={!newKeepTitle.trim() || !newKeepBody.trim()}
                        onClick={() => {
                          requestConfirm({
                            title: 'Create Google Keep Note?',
                            description: `Save note "${newKeepTitle}" to Google Keep?`,
                            confirmLabel: 'Create Note',
                            onConfirm: async () => {
                              const note = await createKeepNote(accessToken, newKeepTitle, newKeepBody);
                              setKeepNotes((prev) => [note, ...prev]);
                              setNewKeepTitle('');
                              setNewKeepBody('');
                              setSuccessNotice('Keep note created.');
                            },
                          });
                        }}
                        className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-black disabled:opacity-50 cursor-pointer"
                      >
                        Save Keep Note
                      </button>
                    </div>
                    <div className="lg:col-span-7 space-y-2">
                      {keepNotes.length === 0 ? (
                        <div className="p-8 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                          No Keep notes returned.
                        </div>
                      ) : (
                        keepNotes.map((n, i) => (
                          <div key={n.name || i} className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/60">
                            <p className="text-xs font-black text-slate-900">{n.title || 'Untitled Note'}</p>
                            <p className="text-xs text-slate-700 mt-1">{n.body?.text?.text || ''}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 12. GOOGLE CONTACTS */}
            {activeService === 'contacts' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-black text-slate-900">Google Contacts</h3>
                    <div className="relative w-56">
                      <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="text"
                        value={contactSearch}
                        onChange={(e) => setContactSearch(e.target.value)}
                        placeholder="Search contacts..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {contacts
                      .filter(
                        (c) =>
                          !contactSearch.trim() ||
                          c.displayName.toLowerCase().includes(contactSearch.toLowerCase()) ||
                          c.email.toLowerCase().includes(contactSearch.toLowerCase()) ||
                          c.phone.includes(contactSearch),
                      )
                      .map((c) => (
                        <div key={c.resourceName} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-900 truncate">{c.displayName}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {[c.phone, c.email, c.organization].filter(Boolean).join(' • ') || 'No details'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              requestConfirm({
                                title: 'Delete Contact?',
                                description: `Permanently delete "${c.displayName}" from your Google Contacts?`,
                                confirmLabel: 'Delete Contact',
                                danger: true,
                                onConfirm: async () => {
                                  await deleteContact(accessToken, c.resourceName);
                                  setContacts((prev) => prev.filter((p) => p.resourceName !== c.resourceName));
                                  setSuccessNotice('Contact deleted.');
                                },
                              });
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    {contacts.length === 0 && (
                      <div className="p-8 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                        No contacts found in your Google account.
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                  <h4 className="text-sm font-black text-slate-900">Add Google Contact</h4>
                  <input
                    type="text"
                    value={newContactName}
                    onChange={(e) => setNewContactName(e.target.value)}
                    placeholder="Full name *"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <input
                    type="tel"
                    value={newContactPhone}
                    onChange={(e) => setNewContactPhone(e.target.value)}
                    placeholder="Phone number"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <input
                    type="email"
                    value={newContactEmail}
                    onChange={(e) => setNewContactEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={!newContactName.trim()}
                    onClick={() => {
                      requestConfirm({
                        title: 'Add New Google Contact?',
                        description: `Save "${newContactName}" to your Google Contacts?`,
                        confirmLabel: 'Save Contact',
                        onConfirm: async () => {
                          await createContact(accessToken, {
                            givenName: newContactName,
                            phone: newContactPhone,
                            email: newContactEmail,
                          });
                          const refreshed = await listContacts(accessToken);
                          setContacts(refreshed);
                          setNewContactName('');
                          setNewContactPhone('');
                          setNewContactEmail('');
                          setSuccessNotice('Contact added to Google Contacts.');
                        },
                      });
                    }}
                    className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                  >
                    Save Contact
                  </button>
                </div>
              </div>
            )}

            {/* 13. GOOGLE CLASSROOM */}
            {activeService === 'classroom' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 space-y-2">
                  <h3 className="text-base font-black text-slate-900">Your Google Classroom Courses</h3>
                  {courses.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                      No Classroom courses found on this Google account.
                    </div>
                  ) : (
                    courses.map((course) => (
                      <button
                        key={course.id}
                        type="button"
                        onClick={async () => {
                          setSelectedCourse(course);
                          const [cw, ann] = await Promise.all([
                            listCourseWork(accessToken, course.id).catch(() => []),
                            listCourseAnnouncements(accessToken, course.id).catch(() => []),
                          ]);
                          setCourseWork(cw);
                          setAnnouncements(ann);
                        }}
                        className={`w-full text-left p-3 rounded-xl border cursor-pointer ${
                          selectedCourse?.id === course.id
                            ? 'border-emerald-500 bg-emerald-50'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <p className="text-xs font-black text-slate-900">{course.name}</p>
                        <p className="text-[11px] text-slate-500">{course.section || course.courseState}</p>
                      </button>
                    ))
                  )}
                </div>

                <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                  {selectedCourse ? (
                    <>
                      <h4 className="text-sm font-black text-slate-900">{selectedCourse.name}</h4>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newAnnouncementText}
                          onChange={(e) => setNewAnnouncementText(e.target.value)}
                          placeholder="Post class announcement..."
                          className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={!newAnnouncementText.trim()}
                          onClick={() => {
                            requestConfirm({
                              title: 'Post Classroom Announcement?',
                              description: `Publish announcement to "${selectedCourse.name}"?`,
                              confirmLabel: 'Publish',
                              onConfirm: async () => {
                                const created = await createCourseAnnouncement(
                                  accessToken,
                                  selectedCourse.id,
                                  newAnnouncementText,
                                );
                                setAnnouncements((prev) => [created, ...prev]);
                                setNewAnnouncementText('');
                                setSuccessNotice('Classroom announcement published.');
                              },
                            });
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                        >
                          Publish
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-black uppercase text-slate-500">Announcements</p>
                          {announcements.length === 0 ? (
                            <p className="text-xs text-slate-400">No announcements yet.</p>
                          ) : (
                            announcements.slice(0, 6).map((a, i) => (
                              <div key={a.id || i} className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700">
                                {a.text}
                              </div>
                            ))
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-black uppercase text-slate-500">Assignments</p>
                          {courseWork.length === 0 ? (
                            <p className="text-xs text-slate-400">No coursework items.</p>
                          ) : (
                            courseWork.slice(0, 6).map((w, i) => (
                              <div key={w.id || i} className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800">
                                {w.title}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-12 text-center text-xs text-slate-500">
                      Select a Classroom course to view assignments or post announcements.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 14. SCHOOL CLOUD BACKUP SYNC */}
            {activeService === 'cloud_sync' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900">School Cloud Backup & Sync</h3>
                    <p className="text-xs text-slate-500">
                      Save a secure cloud copy of your school records, students, teachers, and settings to your account.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      requestConfirm({
                        title: 'Save School Cloud Backup?',
                        description: `Upload current school records for "${settings.schoolName || 'GBELS School'}" to your cloud archive?`,
                        confirmLabel: 'Save Backup',
                        onConfirm: async () => {
                          const jsonStr = await StorageService.exportFullBackupAsync();
                          const parsed = JSON.parse(jsonStr);
                          const students = StorageService.getStudents();
                          const teachers = StorageService.getTeachers();
                          const res = await authFetch('/api/sql/school-sync', {
                            method: 'POST',
                            body: JSON.stringify({
                              schoolName: settings.schoolName || 'GBELS School',
                              semisCode: settings.semisCode || '',
                              studentCount: students.length,
                              teacherCount: teachers.length,
                              snapshotJson: parsed,
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok) throw new Error(data?.error || 'Failed to save cloud backup.');
                          setSnapshots((prev) => [data.snapshot, ...prev]);
                          setSuccessNotice('School cloud backup saved successfully.');
                        },
                      });
                    }}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-2 cursor-pointer"
                  >
                    <CloudUpload size={15} />
                    <span>Save Cloud Backup Now</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7 space-y-2.5">
                    <h4 className="text-xs font-black uppercase text-slate-500">Saved School Backups</h4>
                    {snapshots.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                        No saved cloud backups yet.
                      </div>
                    ) : (
                      snapshots.map((snap) => (
                        <div key={snap.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-black text-slate-900">
                              {snap.schoolName} {snap.semisCode ? `(${snap.semisCode})` : ''}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {snap.studentCount} Students • {snap.teacherCount} Teachers •{' '}
                              {new Date(snap.createdAt).toLocaleString()}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              requestConfirm({
                                title: 'Restore School Cloud Backup?',
                                description: `Restore data from "${snap.schoolName}" (${new Date(snap.createdAt).toLocaleString()}) onto this device?`,
                                confirmLabel: 'Restore Backup',
                                danger: true,
                                onConfirm: async () => {
                                  const res = await authFetch(`/api/sql/school-sync/${snap.id}`);
                                  const data = await res.json();
                                  if (!res.ok || !data?.snapshot?.snapshotJson) {
                                    throw new Error(data?.error || 'Could not retrieve backup.');
                                  }
                                  await StorageService.importFullBackupAsync(
                                    JSON.stringify(data.snapshot.snapshotJson),
                                  );
                                  setSuccessNotice('School records restored from cloud backup. Reloading view...');
                                },
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <RotateCcw size={13} />
                            <span>Restore</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="lg:col-span-5 space-y-2">
                    <h4 className="text-xs font-black uppercase text-slate-500">Recent Workspace History</h4>
                    {activities.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                        No recent Workspace actions recorded.
                      </div>
                    ) : (
                      activities.slice(0, 8).map((act) => (
                        <div key={act.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                          <span className="font-black text-blue-700">{act.serviceName}: </span>
                          <span className="text-slate-700">{act.summary}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Explicit Confirmation Modal for ALL Destructive / Mutating Workspace Operations */}
      {confirmModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-slate-900">
            <div className="p-4 border-b border-slate-200 flex items-center gap-2.5 bg-slate-50">
              <AlertTriangle
                size={18}
                className={confirmModal.danger ? 'text-rose-600' : 'text-blue-600'}
              />
              <h3 className="text-sm font-black text-slate-900">{confirmModal.title}</h3>
            </div>
            <div className="p-5 text-xs text-slate-600 leading-relaxed">{confirmModal.description}</div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isConfirmExecuting}
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isConfirmExecuting}
                onClick={runConfirmedAction}
                className={`px-4 py-2 rounded-xl text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  confirmModal.danger
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isConfirmExecuting && <Loader2 size={13} className="animate-spin" />}
                <span>{confirmModal.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
