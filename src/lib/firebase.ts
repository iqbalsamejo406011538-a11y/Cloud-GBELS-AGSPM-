import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  GOOGLE_WORKSPACE_SCOPES,
  USERINFO_SCOPES,
  WORKSPACE_CORE_USER_SCOPES,
} from './googleWorkspaceScopes';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

function initCloudFirestore(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      databaseId
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

/* CRITICAL: Always pass firebaseConfig.firestoreDatabaseId explicitly */
export const db: Firestore = initCloudFirestore();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
      displayName?: string | null;
      photoUrl?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

if (typeof window !== 'undefined') {
  testConnection().catch(() => {});
}

setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('Firebase persistence notice:', err);
});

export const googleAuthProvider = new GoogleAuthProvider();
GOOGLE_WORKSPACE_SCOPES.forEach((scope) => googleAuthProvider.addScope(scope));

export interface WorkspaceAccountProfile {
  email: string;
  displayName: string;
  photoURL?: string | null;
}

// Strictly in-memory OAuth access token & Workspace profile cache (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;
let cachedWorkspaceProfile: WorkspaceAccountProfile | null = null;
let gisClientLoadPromise: Promise<boolean> | null = null;

export const WORKSPACE_AUTH_EVENT = 'gbels-workspace-auth-updated';

function getActiveWorkspaceUser(): WorkspaceAccountProfile | User | null {
  return cachedWorkspaceProfile || auth.currentUser;
}

function emitWorkspaceAuthUpdated(
  token: string | null,
  profileOrUser: WorkspaceAccountProfile | User | null
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(WORKSPACE_AUTH_EVENT, {
      detail: { token, user: profileOrUser },
    })
  );
}

export function setInMemoryWorkspaceToken(
  token: string | null,
  ttlSeconds = 3300,
  profile?: WorkspaceAccountProfile | null
): void {
  cachedAccessToken = token;
  cachedTokenExpiresAt = token ? Date.now() + Math.max(60, ttlSeconds - 120) * 1000 : 0;
  if (profile !== undefined) {
    cachedWorkspaceProfile = profile;
  } else if (!token) {
    cachedWorkspaceProfile = null;
  }
  emitWorkspaceAuthUpdated(cachedAccessToken, getActiveWorkspaceUser());
}

export function getInMemoryWorkspaceToken(): string | null {
  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt) {
    return cachedAccessToken;
  }
  return null;
}

export function getWorkspaceAccountProfile(): WorkspaceAccountProfile | null {
  if (cachedWorkspaceProfile) return cachedWorkspaceProfile;
  const cur = auth.currentUser;
  if (cur?.email && cachedAccessToken && Date.now() < cachedTokenExpiresAt) {
    return {
      email: cur.email,
      displayName: cur.displayName || cur.email,
      photoURL: cur.photoURL,
    };
  }
  return null;
}

export function clearInMemoryWorkspaceToken(): void {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  cachedWorkspaceProfile = null;
  emitWorkspaceAuthUpdated(null, null);
}

export function preloadGisClient(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as any).google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve(true);
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return Promise.resolve(false);
  }
  if (gisClientLoadPromise) return gisClientLoadPromise;

  gisClientLoadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      const checkInterval = window.setInterval(() => {
        if ((window as any).google?.accounts?.oauth2?.initTokenClient) {
          window.clearInterval(checkInterval);
          resolve(true);
        }
      }, 80);
      window.setTimeout(() => {
        window.clearInterval(checkInterval);
        const ready = Boolean((window as any).google?.accounts?.oauth2?.initTokenClient);
        if (!ready) gisClientLoadPromise = null;
        resolve(ready);
      }, 6000);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const ready = Boolean((window as any).google?.accounts?.oauth2?.initTokenClient);
      if (!ready) gisClientLoadPromise = null;
      resolve(ready);
    };
    script.onerror = () => {
      gisClientLoadPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return gisClientLoadPromise;
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<WorkspaceAccountProfile | null> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const email = String(data?.email || '').trim();
    const displayName = String(data?.name || email || 'Google User').trim();
    const photoURL = data?.picture ? String(data.picture) : null;
    if (!email && !displayName) return null;
    return { email, displayName, photoURL };
  } catch {
    return null;
  }
}

export async function requestGisAccessToken(options: {
  scopes: string[];
  hint?: string;
  prompt?: string;
  timeoutMs?: number;
}): Promise<{ accessToken: string; ttlSeconds: number; profile: WorkspaceAccountProfile | null }> {
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId) {
    throw new Error('Google OAuth Client ID is not configured.');
  }

  // Call initTokenClient synchronously if already preloaded to preserve click user-activation
  let initTokenClient = (window as any).google?.accounts?.oauth2?.initTokenClient;
  if (!initTokenClient) {
    const loaded = await preloadGisClient();
    initTokenClient = (window as any).google?.accounts?.oauth2?.initTokenClient;
    if (!loaded || !initTokenClient) {
      throw new Error('Google Sign-In service could not load. Please check internet connection and try again.');
    }
  }

  const rawResult = await new Promise<{ accessToken: string; ttlSeconds: number }>((resolve, reject) => {
    let settled = false;
    const finishOk = (tok: string, ttl: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({ accessToken: tok, ttlSeconds: ttl });
    };
    const finishErr = (err: Error & { code?: string }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(err);
    };

    const timer = window.setTimeout(() => {
      const e = new Error('Google sign-in timed out. Please try again.') as Error & { code?: string };
      e.code = 'timeout';
      finishErr(e);
    }, options.timeoutMs ?? 90_000);

    try {
      const uniqueScopes = Array.from(new Set(options.scopes)).join(' ');
      const config: Record<string, any> = {
        client_id: clientId,
        scope: uniqueScopes,
        callback: (resp: any) => {
          if (resp?.access_token && !resp?.error) {
            finishOk(String(resp.access_token), Number(resp.expires_in) || 3500);
          } else {
            const code = String(resp?.error || 'oauth_failed');
            const desc = resp?.error_description || code;
            const e = new Error(desc) as Error & { code?: string };
            e.code = code;
            finishErr(e);
          }
        },
        error_callback: (err: any) => {
          const code = String(err?.type || 'popup_error');
          const msg =
            code === 'popup_closed'
              ? 'Google sign-in popup was closed before completing.'
              : code === 'popup_failed_to_open'
              ? 'Pop-up was blocked by your browser. Please allow pop-ups and tap again.'
              : err?.message || 'Google sign-in failed.';
          const e = new Error(msg) as Error & { code?: string };
          e.code = code;
          finishErr(e);
        },
      };
      if (options.hint) config.hint = options.hint;
      if (options.prompt !== undefined) config.prompt = options.prompt;

      const client = initTokenClient(config);
      const override: Record<string, any> = {};
      if (options.prompt !== undefined) override.prompt = options.prompt;
      if (options.hint) {
        override.hint = options.hint;
        override.login_hint = options.hint;
      }
      client.requestAccessToken(override);
    } catch (err: any) {
      const e = new Error(err?.message || 'Unable to open Google sign-in.') as Error & { code?: string };
      e.code = 'gis_exception';
      finishErr(e);
    }
  });

  const profile = await fetchGoogleUserInfo(rawResult.accessToken);
  return { ...rawResult, profile };
}

export const initWorkspaceAuth = (
  onAuthSuccess?: (user: WorkspaceAccountProfile | User, token: string) => void,
  onAuthFailure?: (user: WorkspaceAccountProfile | User | null) => void
) => {
  const handleCustomUpdate = (ev: Event) => {
    const customEv = ev as CustomEvent<{
      token?: string | null;
      user?: WorkspaceAccountProfile | User | null;
    }>;
    const token = customEv.detail?.token ?? getInMemoryWorkspaceToken();
    const user = customEv.detail?.user ?? getActiveWorkspaceUser();
    if (token && user && onAuthSuccess) {
      onAuthSuccess(user, token);
    } else if (!token && onAuthFailure) {
      onAuthFailure(null);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(WORKSPACE_AUTH_EVENT, handleCustomUpdate);
    preloadGisClient().catch(() => {});
  }

  const unsubFirebase = onAuthStateChanged(auth, (fbUser: User | null) => {
    const activeToken = getInMemoryWorkspaceToken();
    if (activeToken) {
      const activeUser = cachedWorkspaceProfile || fbUser;
      if (activeUser && onAuthSuccess) {
        onAuthSuccess(activeUser, activeToken);
      }
      return;
    }
    if (!isSigningIn && onAuthFailure) {
      onAuthFailure(cachedWorkspaceProfile || fbUser);
    }
  });

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(WORKSPACE_AUTH_EVENT, handleCustomUpdate);
    }
    unsubFirebase();
  };
};

/**
 * Primary Firebase Cloud Authentication using Google Sign-In (signInWithPopup).
 * Used ONLY by Admin and Teachers for Firestore RBAC login (never injects scopeless token into Workspace/Drive).
 */
export const signInCloudPortalWithGoogle = async (): Promise<User> => {
  try {
    isSigningIn = true;
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } finally {
    isSigningIn = false;
  }
};

/**
 * Optional Email/Password Firebase Sign-In (requires Email/Password provider enabled in Firebase Console).
 */
export const signInCloudPortalWithEmailPassword = async (
  email: string,
  password: string
): Promise<User> => {
  try {
    isSigningIn = true;
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    return result.user;
  } finally {
    isSigningIn = false;
  }
};

/**
 * Workspace OAuth Login via GIS Token Client (isolated from Firebase School RBAC session
 * so any Google account can grant Workspace/Drive permissions without replacing or logging out auth.currentUser).
 */
export const signInWithGoogle = async (options?: {
  switchAccount?: boolean;
}): Promise<{ user: WorkspaceAccountProfile | User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;

    if (clientId && typeof window !== 'undefined') {
      const hint = !options?.switchAccount
        ? cachedWorkspaceProfile?.email || auth.currentUser?.email || undefined
        : undefined;
      const prompt = options?.switchAccount ? 'select_account' : 'consent';

      try {
        const res = await requestGisAccessToken({
          scopes: [...GOOGLE_WORKSPACE_SCOPES, ...USERINFO_SCOPES],
          hint,
          prompt,
        });
        const profile: WorkspaceAccountProfile = res.profile || {
          email: hint || auth.currentUser?.email || 'Connected Google Account',
          displayName: auth.currentUser?.displayName || hint || 'Google User',
          photoURL: auth.currentUser?.photoURL || null,
        };
        setInMemoryWorkspaceToken(res.accessToken, res.ttlSeconds, profile);
        return { user: profile, accessToken: res.accessToken };
      } catch (err: any) {
        const code = String(err?.code || '').toLowerCase();
        const msg = String(err?.message || '').toLowerCase();
        const scopeIssue =
          code === 'invalid_scope' ||
          code === 'access_denied' ||
          msg.includes('invalid_scope') ||
          msg.includes('scope') ||
          msg.includes('admin_policy');
        if (scopeIssue) {
          // Retry with clean user-delegated Workspace core scopes for consumer Gmail accounts
          const fallbackRes = await requestGisAccessToken({
            scopes: WORKSPACE_CORE_USER_SCOPES,
            hint,
            prompt: 'consent',
          });
          const profile: WorkspaceAccountProfile = fallbackRes.profile || {
            email: hint || auth.currentUser?.email || 'Connected Google Account',
            displayName: auth.currentUser?.displayName || hint || 'Google User',
            photoURL: auth.currentUser?.photoURL || null,
          };
          setInMemoryWorkspaceToken(fallbackRes.accessToken, fallbackRes.ttlSeconds, profile);
          return { user: profile, accessToken: fallbackRes.accessToken };
        }
        throw err;
      }
    }

    // Fallback when GIS client ID is unavailable
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    const provider = new GoogleAuthProvider();
    GOOGLE_WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
    if (auth.currentUser?.email) {
      provider.setCustomParameters({ login_hint: auth.currentUser.email });
    }
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to retrieve Google OAuth access token. Please try again.');
    }
    const profile: WorkspaceAccountProfile = {
      email: result.user.email || '',
      displayName: result.user.displayName || result.user.email || 'Google User',
      photoURL: result.user.photoURL,
    };
    setInMemoryWorkspaceToken(credential.accessToken, 3500, profile);
    return { user: profile, accessToken: credential.accessToken };
  } finally {
    isSigningIn = false;
  }
};

/**
 * Disconnects Google Workspace / Drive OAuth session ONLY without logging the user out of the School SMS.
 */
export const logOutWorkspace = async (): Promise<void> => {
  clearInMemoryWorkspaceToken();
};

export const logOut = async (): Promise<void> => {
  clearInMemoryWorkspaceToken();
  await signOut(auth);
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in with Google to sync Cloud SQL data.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
