// Live Client-Side Google Workspace REST & Picker API Helpers
// Access tokens stay strictly in-memory via ./firebase.ts

export class WorkspaceApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
    this.code = code;
  }
}

async function wsFetch<T = any>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const errMsg =
      data?.error?.message ||
      data?.error_description ||
      data?.message ||
      `Google Workspace request failed (${res.status})`;
    const errStatus = data?.error?.status || undefined;
    throw new WorkspaceApiError(errMsg, res.status, errStatus);
  }

  return data as T;
}

// ============================================================================
// 1. GOOGLE PICKER API (Client-side JS widget - no developer key)
// ============================================================================
export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  url: string;
  iconUrl?: string;
  lastEditedUtc?: number;
}

let gapiScriptPromise: Promise<void> | null = null;

function ensureGapiLoaded(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker is only available in the browser.'));
  }
  const win = window as any;
  if (win.gapi && win.google?.picker) {
    return Promise.resolve();
  }
  if (gapiScriptPromise) return gapiScriptPromise;

  gapiScriptPromise = new Promise<void>((resolve, reject) => {
    const finishLoad = () => {
      if (!win.gapi) {
        gapiScriptPromise = null;
        reject(new Error('Failed to load Google API script.'));
        return;
      }
      win.gapi.load('picker', {
        callback: () => resolve(),
        onerror: () => {
          gapiScriptPromise = null;
          reject(new Error('Failed to load Google Picker module.'));
        },
      });
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://apis.google.com/js/api.js"]',
    );
    if (existing && win.gapi) {
      finishLoad();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = finishLoad;
    script.onerror = () => {
      gapiScriptPromise = null;
      reject(new Error('Unable to load Google Picker script while offline or blocked.'));
    };
    document.head.appendChild(script);
  });

  return gapiScriptPromise;
}

export async function openGooglePicker(accessToken: string): Promise<PickedDriveFile | null> {
  await ensureGapiLoaded();
  const win = window as any;

  const pickerOrigin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  return new Promise<PickedDriveFile | null>((resolve) => {
    const picker = new win.google.picker.PickerBuilder()
      .addView(win.google.picker.ViewId.DOCS)
      .setOAuthToken(accessToken)
      .setOrigin(pickerOrigin)
      .setCallback((data: any) => {
        if (data.action === win.google.picker.Action.PICKED && Array.isArray(data.docs) && data.docs[0]) {
          const doc = data.docs[0];
          resolve({
            id: String(doc.id || ''),
            name: String(doc.name || 'Selected Google File'),
            mimeType: String(doc.mimeType || ''),
            url: String(doc.url || `https://drive.google.com/file/d/${encodeURIComponent(doc.id)}/view`),
            iconUrl: doc.iconUrl,
            lastEditedUtc: doc.lastEditedUtc,
          });
        } else if (data.action === win.google.picker.Action.CANCEL) {
          resolve(null);
        }
      })
      .build();
    picker.setVisible(true);
  });
}

// ============================================================================
// 2. GOOGLE MEET API
// ============================================================================
export interface MeetSpaceInfo {
  name: string;
  meetingUri: string;
  meetingCode: string;
  config?: { accessType?: string };
}

export async function createMeetSpace(accessToken: string, accessType: 'OPEN' | 'TRUSTED' | 'RESTRICTED' = 'OPEN'): Promise<MeetSpaceInfo> {
  return await wsFetch<MeetSpaceInfo>('https://meet.googleapis.com/v2/spaces', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      config: {
        accessType,
      },
    }),
  });
}

export async function listMeetConferenceRecords(accessToken: string): Promise<any[]> {
  const data = await wsFetch<{ conferenceRecords?: any[] }>(
    'https://meet.googleapis.com/v2/conferenceRecords?pageSize=10',
    accessToken,
  );
  return Array.isArray(data.conferenceRecords) ? data.conferenceRecords : [];
}

// ============================================================================
// 3. GOOGLE FORMS API
// ============================================================================
export async function listDriveFilesByMime(
  accessToken: string,
  mimeType: string,
  pageSize = 15,
): Promise<Array<{ id: string; name: string; webViewLink?: string; modifiedTime?: string }>> {
  const q = encodeURIComponent(`mimeType = '${mimeType}' and trashed = false`);
  const fields = encodeURIComponent('files(id,name,webViewLink,modifiedTime)');
  const data = await wsFetch<{ files?: any[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=${pageSize}&fields=${fields}`,
    accessToken,
  );
  return Array.isArray(data.files) ? data.files : [];
}

export async function createGoogleForm(accessToken: string, title: string, documentTitle?: string) {
  return await wsFetch<any>('https://forms.googleapis.com/v1/forms', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      info: {
        title: title.trim(),
        documentTitle: (documentTitle || title).trim(),
      },
    }),
  });
}

export async function getGoogleForm(accessToken: string, formId: string) {
  const safeId = encodeURIComponent(formId.trim());
  return await wsFetch<any>(`https://forms.googleapis.com/v1/forms/${safeId}`, accessToken);
}

export async function getGoogleFormResponses(accessToken: string, formId: string) {
  const safeId = encodeURIComponent(formId.trim());
  const data = await wsFetch<{ responses?: any[] }>(
    `https://forms.googleapis.com/v1/forms/${safeId}/responses`,
    accessToken,
  );
  return Array.isArray(data.responses) ? data.responses : [];
}

export async function addQuestionToGoogleForm(
  accessToken: string,
  formId: string,
  questionTitle: string,
) {
  const safeId = encodeURIComponent(formId.trim());
  return await wsFetch<any>(`https://forms.googleapis.com/v1/forms/${safeId}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          createItem: {
            item: {
              title: questionTitle.trim(),
              questionItem: {
                question: {
                  required: true,
                  textQuestion: { paragraph: false },
                },
              },
            },
            location: { index: 0 },
          },
        },
      ],
    }),
  });
}

// ============================================================================
// 4. GOOGLE TASKS API
// ============================================================================
export interface GoogleTaskList {
  id: string;
  title: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
}

export async function listTaskLists(accessToken: string): Promise<GoogleTaskList[]> {
  const data = await wsFetch<{ items?: GoogleTaskList[] }>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists',
    accessToken,
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function listTasks(accessToken: string, taskListId: string): Promise<GoogleTaskItem[]> {
  const safeListId = encodeURIComponent(taskListId.trim());
  const data = await wsFetch<{ items?: GoogleTaskItem[] }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${safeListId}/tasks?showCompleted=true&showHidden=true&maxResults=40`,
    accessToken,
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function createTask(
  accessToken: string,
  taskListId: string,
  title: string,
  notes?: string,
  dueIso?: string,
): Promise<GoogleTaskItem> {
  const safeListId = encodeURIComponent(taskListId.trim());
  return await wsFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${safeListId}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        title: title.trim(),
        notes: notes?.trim() || undefined,
        due: dueIso ? new Date(dueIso).toISOString() : undefined,
      }),
    },
  );
}

export async function toggleTaskStatus(
  accessToken: string,
  taskListId: string,
  task: GoogleTaskItem,
): Promise<GoogleTaskItem> {
  const safeListId = encodeURIComponent(taskListId.trim());
  const safeTaskId = encodeURIComponent(task.id.trim());
  const nextStatus = task.status === 'completed' ? 'needsAction' : 'completed';
  return await wsFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${safeListId}/tasks/${safeTaskId}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        id: task.id,
        status: nextStatus,
      }),
    },
  );
}

export async function deleteTask(
  accessToken: string,
  taskListId: string,
  taskId: string,
): Promise<void> {
  const safeListId = encodeURIComponent(taskListId.trim());
  const safeTaskId = encodeURIComponent(taskId.trim());
  await wsFetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${safeListId}/tasks/${safeTaskId}`,
    accessToken,
    { method: 'DELETE' },
  );
}

// ============================================================================
// 5. GMAIL API
// ============================================================================
export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export async function listGmailMessages(
  accessToken: string,
  maxResults = 10,
): Promise<GmailMessageSummary[]> {
  const listData = await wsFetch<{ messages?: Array<{ id: string; threadId: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
    accessToken,
  );
  const refs = Array.isArray(listData.messages) ? listData.messages : [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.slice(0, maxResults).map(async (ref) => {
      const msg = await wsFetch<any>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        accessToken,
      );
      const headers: Array<{ name: string; value: string }> = msg?.payload?.headers || [];
      const getHeader = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
      return {
        id: ref.id,
        threadId: ref.threadId,
        subject: getHeader('Subject') || '(No Subject)',
        from: getHeader('From') || 'Unknown Sender',
        date: getHeader('Date') || '',
        snippet: String(msg?.snippet || ''),
      };
    }),
  );
  return details;
}

function encodeBase64UrlUtf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sendGmailMessage(
  accessToken: string,
  to: string,
  subject: string,
  body: string,
) {
  const mime = [
    `To: ${to.trim()}`,
    `Subject: ${subject.trim()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    body,
  ].join('\r\n');

  return await wsFetch<any>('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      raw: encodeBase64UrlUtf8(mime),
    }),
  });
}

export async function trashGmailMessage(accessToken: string, messageId: string) {
  const safeId = encodeURIComponent(messageId.trim());
  return await wsFetch<any>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${safeId}/trash`,
    accessToken,
    { method: 'POST' },
  );
}

// ============================================================================
// 6. GOOGLE DOCS API
// ============================================================================
export async function createGoogleDoc(accessToken: string, title: string, initialText?: string) {
  const doc = await wsFetch<any>('https://docs.googleapis.com/v1/documents', accessToken, {
    method: 'POST',
    body: JSON.stringify({ title: title.trim() }),
  });

  if (initialText && initialText.trim() && doc.documentId) {
    await appendTextToGoogleDoc(accessToken, doc.documentId, initialText);
  }
  return doc;
}

export async function getGoogleDoc(accessToken: string, documentId: string) {
  const safeId = encodeURIComponent(documentId.trim());
  const doc = await wsFetch<any>(`https://docs.googleapis.com/v1/documents/${safeId}`, accessToken);
  const bodyContent = Array.isArray(doc?.body?.content) ? doc.body.content : [];
  let text = '';
  for (const el of bodyContent) {
    const elems = el?.paragraph?.elements;
    if (Array.isArray(elems)) {
      for (const run of elems) {
        if (run?.textRun?.content) {
          text += run.textRun.content;
        }
      }
    }
  }
  return {
    documentId: String(doc.documentId || documentId),
    title: String(doc.title || 'Untitled Document'),
    text,
  };
}

export async function appendTextToGoogleDoc(
  accessToken: string,
  documentId: string,
  textToAppend: string,
) {
  const safeId = encodeURIComponent(documentId.trim());
  return await wsFetch<any>(
    `https://docs.googleapis.com/v1/documents/${safeId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              endOfSegmentLocation: {},
              text: `\n${textToAppend}`,
            },
          },
        ],
      }),
    },
  );
}

// ============================================================================
// 7. GOOGLE SHEETS API (Never assumes Sheet1 — reads metadata first)
// ============================================================================
export async function createSpreadsheet(
  accessToken: string,
  title: string,
  initialRows?: string[][],
) {
  const created = await wsFetch<any>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title.trim() },
    }),
  });

  if (initialRows && initialRows.length > 0 && created.spreadsheetId) {
    const firstSheetTitle = created?.sheets?.[0]?.properties?.title || 'Sheet1';
    await appendSpreadsheetRows(accessToken, created.spreadsheetId, firstSheetTitle, initialRows);
  }
  return created;
}

export async function getSpreadsheetValues(accessToken: string, spreadsheetId: string) {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const meta = await wsFetch<any>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=spreadsheetId,properties.title,sheets.properties`,
    accessToken,
  );
  const sheetTitle = meta?.sheets?.[0]?.properties?.title;
  if (!sheetTitle) {
    return {
      spreadsheetId,
      title: meta?.properties?.title || 'Spreadsheet',
      sheetTitle: '',
      rows: [] as string[][],
    };
  }
  const range = encodeURIComponent(`${sheetTitle}!A1:Z30`);
  const valuesData = await wsFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${range}`,
    accessToken,
  );
  return {
    spreadsheetId,
    title: meta?.properties?.title || 'Spreadsheet',
    sheetTitle,
    rows: Array.isArray(valuesData.values) ? valuesData.values : [],
  };
}

export async function appendSpreadsheetRows(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rows: string[][],
) {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const range = encodeURIComponent(`${sheetTitle}!A1`);
  return await wsFetch<any>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${range}:append?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        values: rows,
      }),
    },
  );
}

// ============================================================================
// 8. GOOGLE CALENDAR API
// ============================================================================
export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  htmlLink?: string;
}

export async function listCalendarEvents(accessToken: string): Promise<CalendarEventItem[]> {
  const timeMin = encodeURIComponent(new Date(Date.now() - 7 * 86400 * 1000).toISOString());
  const data = await wsFetch<{ items?: CalendarEventItem[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin}&singleEvents=true&orderBy=startTime&maxResults=20`,
    accessToken,
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function createCalendarEvent(
  accessToken: string,
  params: { summary: string; description?: string; date: string; startTime: string; endTime: string },
) {
  const tzOffset = '+05:00'; // Asia/Karachi default offset
  const startDateTime = `${params.date}T${params.startTime}:00${tzOffset}`;
  const endDateTime = `${params.date}T${params.endTime}:00${tzOffset}`;

  return await wsFetch<CalendarEventItem>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        summary: params.summary.trim(),
        description: params.description?.trim() || undefined,
        start: { dateTime: startDateTime },
        end: { dateTime: endDateTime },
      }),
    },
  );
}

export async function deleteCalendarEvent(accessToken: string, eventId: string): Promise<void> {
  const safeId = encodeURIComponent(eventId.trim());
  await wsFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${safeId}`,
    accessToken,
    { method: 'DELETE' },
  );
}

// ============================================================================
// 9. GOOGLE SLIDES API
// ============================================================================
export async function createPresentation(accessToken: string, title: string) {
  return await wsFetch<any>('https://slides.googleapis.com/v1/presentations', accessToken, {
    method: 'POST',
    body: JSON.stringify({ title: title.trim() }),
  });
}

export async function getPresentation(accessToken: string, presentationId: string) {
  const safeId = encodeURIComponent(presentationId.trim());
  return await wsFetch<any>(`https://slides.googleapis.com/v1/presentations/${safeId}`, accessToken);
}

// ============================================================================
// 10. GOOGLE CHAT API
// ============================================================================
export async function listChatSpaces(accessToken: string) {
  const data = await wsFetch<{ spaces?: any[] }>(
    'https://chat.googleapis.com/v1/spaces?pageSize=20',
    accessToken,
  );
  return Array.isArray(data.spaces) ? data.spaces : [];
}

export async function listChatMessages(accessToken: string, spaceName: string) {
  const safeSpace = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
  const data = await wsFetch<{ messages?: any[] }>(
    `https://chat.googleapis.com/v1/${safeSpace}/messages?pageSize=20`,
    accessToken,
  );
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function sendChatMessage(accessToken: string, spaceName: string, text: string) {
  const safeSpace = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
  return await wsFetch<any>(`https://chat.googleapis.com/v1/${safeSpace}/messages`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ text: text.trim() }),
  });
}

// ============================================================================
// 11. GOOGLE KEEP API (Enterprise domain-wide delegation capable accounts)
// ============================================================================
export async function listKeepNotes(accessToken: string) {
  const data = await wsFetch<{ notes?: any[] }>(
    'https://keep.googleapis.com/v1/notes?pageSize=20',
    accessToken,
  );
  return Array.isArray(data.notes) ? data.notes : [];
}

export async function createKeepNote(accessToken: string, title: string, text: string) {
  return await wsFetch<any>('https://keep.googleapis.com/v1/notes', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      title: title.trim(),
      body: {
        text: { text: text.trim() },
      },
    }),
  });
}

// ============================================================================
// 12. GOOGLE CONTACTS (PEOPLE API)
// ============================================================================
export interface GoogleContactPerson {
  resourceName: string;
  etag?: string;
  displayName: string;
  email: string;
  phone: string;
  organization: string;
}

export async function listContacts(accessToken: string): Promise<GoogleContactPerson[]> {
  const data = await wsFetch<{ connections?: any[] }>(
    'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations&pageSize=30',
    accessToken,
  );
  const rows = Array.isArray(data.connections) ? data.connections : [];
  return rows.map((p) => ({
    resourceName: String(p.resourceName || ''),
    etag: p.etag,
    displayName: p.names?.[0]?.displayName || 'Unnamed Contact',
    email: p.emailAddresses?.[0]?.value || '',
    phone: p.phoneNumbers?.[0]?.value || '',
    organization: p.organizations?.[0]?.name || '',
  }));
}

export async function createContact(
  accessToken: string,
  params: { givenName: string; familyName?: string; email?: string; phone?: string },
) {
  return await wsFetch<any>(
    'https://people.googleapis.com/v1/people:createContact',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        names: [{ givenName: params.givenName.trim(), familyName: params.familyName?.trim() || '' }],
        emailAddresses: params.email?.trim() ? [{ value: params.email.trim() }] : undefined,
        phoneNumbers: params.phone?.trim() ? [{ value: params.phone.trim() }] : undefined,
      }),
    },
  );
}

export async function deleteContact(accessToken: string, resourceName: string) {
  await wsFetch(
    `https://people.googleapis.com/v1/${resourceName}:deleteContact`,
    accessToken,
    { method: 'DELETE' },
  );
}

// ============================================================================
// 13. GOOGLE CLASSROOM API
// ============================================================================
export async function listClassroomCourses(accessToken: string) {
  const data = await wsFetch<{ courses?: any[] }>(
    'https://classroom.googleapis.com/v1/courses?pageSize=20',
    accessToken,
  );
  return Array.isArray(data.courses) ? data.courses : [];
}

export async function listCourseAnnouncements(accessToken: string, courseId: string) {
  const safeId = encodeURIComponent(courseId.trim());
  const data = await wsFetch<{ announcements?: any[] }>(
    `https://classroom.googleapis.com/v1/courses/${safeId}/announcements?pageSize=15`,
    accessToken,
  );
  return Array.isArray(data.announcements) ? data.announcements : [];
}

export async function createCourseAnnouncement(
  accessToken: string,
  courseId: string,
  text: string,
) {
  const safeId = encodeURIComponent(courseId.trim());
  return await wsFetch<any>(
    `https://classroom.googleapis.com/v1/courses/${safeId}/announcements`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        text: text.trim(),
        state: 'PUBLISHED',
      }),
    },
  );
}

export async function listCourseWork(accessToken: string, courseId: string) {
  const safeId = encodeURIComponent(courseId.trim());
  const data = await wsFetch<{ courseWork?: any[] }>(
    `https://classroom.googleapis.com/v1/courses/${safeId}/courseWork?pageSize=15`,
    accessToken,
  );
  return Array.isArray(data.courseWork) ? data.courseWork : [];
}
