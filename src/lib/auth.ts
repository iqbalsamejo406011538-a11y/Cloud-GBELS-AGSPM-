import { AppUser, AuthSession, UserRole } from '../types';
import { loadPermanentRecord, savePermanentRecord } from './indexedDBStorage';

export const APP_USERS_STORAGE_KEY = 'gbels_app_users_v1';
export const ACTIVE_SESSION_STORAGE_KEY = 'gbels_active_auth_session_v1';
export const AUTH_CACHE_NAME = 'gbels-auth-persistence-v1';
const AUTH_SESSION_CACHE_URL = '/__gbels_auth_session.json';
const AUTH_USERS_CACHE_URL = '/__gbels_app_users.json';

function toUserSnapshot(user: AppUser): Omit<AppUser, 'passwordHash' | 'passwordSalt'> {
  return {
    id: user.id,
    name: user.name,
    mobileNumber: user.mobileNumber,
    cnic: user.cnic,
    username: user.username,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    ...(user.email ? { email: user.email } : {}),
    ...(user.firebaseUid ? { firebaseUid: user.firebaseUid } : {}),
    ...(user.staffAccountId ? { staffAccountId: user.staffAccountId } : {}),
    ...(user.displayRoleLabel ? { displayRoleLabel: user.displayRoleLabel } : {}),
    ...(user.permissions ? { permissions: user.permissions } : {}),
    ...(user.authMode ? { authMode: user.authMode } : {})
  };
}

function snapshotToAppUser(snapshot: Omit<AppUser, 'passwordHash' | 'passwordSalt'>): AppUser {
  return {
    ...snapshot,
    passwordHash: '',
    passwordSalt: ''
  };
}

async function requestPersistentBrowserStorage(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Ignore on browsers without persist()
  }
}

async function writeAuthCache(url: string, data: unknown | null): Promise<void> {
  try {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    const cache = await window.caches.open(AUTH_CACHE_NAME);
    if (data === null) {
      await cache.delete(url);
    } else {
      await cache.put(
        url,
        new Response(JSON.stringify(data), {
          headers: { 'Content-Type': 'application/json' }
        })
      );
    }
  } catch {
    // Ignore CacheStorage restriction
  }
}

async function readAuthCache<T>(url: string): Promise<T | null> {
  try {
    if (typeof window === 'undefined' || !('caches' in window)) return null;
    const cache = await window.caches.open(AUTH_CACHE_NAME);
    const match = await cache.match(url);
    if (!match) return null;
    return (await match.json()) as T;
  } catch {
    return null;
  }
}

// Pure-JS SHA-256 fallback so hashing works 100% offline even on insecure contexts where crypto.subtle may be absent
function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = H[0], b = H[1], c = H[2], d = H[3];
    let e = H[4], f = H[5], g = H[6], h = H[7];

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map(n => n.toString(16).padStart(8, '0'))
    .join('');
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const payload = `${salt}::gbels-agspm::${password}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(payload);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback below
    }
  }
  return sha256FallbackHex(payload);
}

function generateSalt(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint8Array(12);
    window.crypto.getRandomValues(arr);
    return Array.from(arr)
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function formatCnicInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function formatMobileInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 4) return digits;
  return `${digits.slice(0, 4)}-${digits.slice(4)}`;
}

export function getStoredUsers(): AppUser[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(APP_USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistUsersSync(users: AppUser[]): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(APP_USERS_STORAGE_KEY, JSON.stringify(users));
    } catch {
      // Ignore storage error
    }
  }
  savePermanentRecord(APP_USERS_STORAGE_KEY, users).catch(() => {});
  writeAuthCache(AUTH_USERS_CACHE_URL, users).catch(() => {});
}

export async function hydrateUsersFromVaultAsync(): Promise<AppUser[]> {
  const localUsers = getStoredUsers();
  const [vaultUsers, cacheUsers] = await Promise.all([
    loadPermanentRecord<AppUser[]>(APP_USERS_STORAGE_KEY).catch(() => null),
    readAuthCache<AppUser[]>(AUTH_USERS_CACHE_URL).catch(() => null)
  ]);

  const byId = new Map<string, AppUser>();
  [
    ...(Array.isArray(cacheUsers) ? cacheUsers : []),
    ...(Array.isArray(vaultUsers) ? vaultUsers : []),
    ...localUsers
  ].forEach(u => {
    if (u && u.id) byId.set(u.id, u);
  });

  if (byId.size === 0) return [];

  const merged = Array.from(byId.values()).sort(
    (a, b) => Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '')
  );
  // Guarantee first created user stays admin if at least one admin doesn't exist
  if (merged.length > 0 && !merged.some(u => u.role === 'admin')) {
    merged[0] = { ...merged[0], role: 'admin' };
  }
  persistUsersSync(merged);
  return merged;
}

export function getActiveSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.userId && parsed.username) {
      return parsed as AuthSession;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function getActiveAuthenticatedUser(): AppUser | null {
  const session = getActiveSession();
  if (!session) return null;
  const users = getStoredUsers();
  const found = users.find(
    u => u.id === session.userId || normalizeUsername(u.username) === normalizeUsername(session.username)
  );
  if (found) {
    if (found.isActive === false) return null;
    return found;
  }
  // Fallback to embedded snapshot in session so user stays signed in even if user list wasn't hydrated yet
  if (session.userSnapshot && session.userSnapshot.isActive !== false) {
    return snapshotToAppUser(session.userSnapshot);
  }
  return null;
}

export async function restoreAuthenticatedUserAsync(): Promise<AppUser | null> {
  requestPersistentBrowserStorage().catch(() => {});

  const users = await hydrateUsersFromVaultAsync();
  let session = getActiveSession();
  if (!session) {
    const vaultSession = await loadPermanentRecord<AuthSession>(ACTIVE_SESSION_STORAGE_KEY).catch(() => null);
    if (vaultSession && vaultSession.userId) {
      session = vaultSession;
    }
  }
  if (!session) {
    const cacheSession = await readAuthCache<AuthSession>(AUTH_SESSION_CACHE_URL).catch(() => null);
    if (cacheSession && cacheSession.userId) {
      session = cacheSession;
    }
  }

  if (!session) return null;

  const found = users.find(
    u => u.id === session!.userId || normalizeUsername(u.username) === normalizeUsername(session!.username)
  );
  if (found) {
    if (found.isActive === false) return null;
    // Keep session mirrored across all 3 offline persistence layers
    const healedSession: AuthSession = {
      ...session,
      role: found.role,
      staySignedIn: true,
      userSnapshot: toUserSnapshot(found)
    };
    saveSession(healedSession);
    return found;
  }

  if (session.userSnapshot && session.userSnapshot.isActive !== false) {
    saveSession({ ...session, staySignedIn: true });
    return snapshotToAppUser(session.userSnapshot);
  }
  return null;
}

function saveSession(session: AuthSession | null): void {
  if (typeof window !== 'undefined') {
    try {
      if (session) {
        window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore
    }
  }
  savePermanentRecord(ACTIVE_SESSION_STORAGE_KEY, session).catch(() => {});
  writeAuthCache(AUTH_SESSION_CACHE_URL, session).catch(() => {});
}

export interface RegisterPayload {
  name: string;
  mobileNumber: string;
  cnic: string;
  username: string;
  password: string;
  confirmPassword: string;
}

export async function registerUser(
  payload: RegisterPayload
): Promise<{ ok: true; user: AppUser } | { ok: false; error: string }> {
  const name = payload.name.trim();
  const mobileDigits = payload.mobileNumber.replace(/\D/g, '');
  const cnicDigits = payload.cnic.replace(/\D/g, '');
  const usernameRaw = payload.username.trim();
  const usernameNorm = normalizeUsername(usernameRaw);
  const password = payload.password;
  const confirmPassword = payload.confirmPassword;

  if (name.length < 2) {
    return { ok: false, error: 'Please enter your full name.' };
  }
  if (mobileDigits.length < 10 || mobileDigits.length > 15) {
    return { ok: false, error: 'Enter a valid mobile number (e.g. 03XX-XXXXXXX).' };
  }
  if (cnicDigits.length !== 13) {
    return { ok: false, error: 'CNIC must contain 13 digits (XXXXX-XXXXXXX-X).' };
  }
  if (!/^[a-z0-9._-]{3,32}$/.test(usernameNorm)) {
    return {
      ok: false,
      error: 'Username must be 3–32 characters using letters, numbers, dots, or underscores.'
    };
  }
  if (password.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters long.' };
  }
  if (password !== confirmPassword) {
    return { ok: false, error: 'Password and Confirm Password do not match.' };
  }

  const existingUsers = await hydrateUsersFromVaultAsync();
  if (existingUsers.some(u => normalizeUsername(u.username) === usernameNorm)) {
    return { ok: false, error: 'This username is already registered. Choose another or sign in.' };
  }

  // First signed-up user is strictly assigned Admin role; all subsequent sign-ups default to User
  const assignedRole: UserRole = existingUsers.length === 0 ? 'admin' : 'user';
  const salt = generateSalt();
  const passwordHash = await hashPassword(password, salt);

  const newUser: AppUser = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    mobileNumber: formatMobileInput(mobileDigits),
    cnic: formatCnicInput(cnicDigits),
    username: usernameRaw,
    passwordHash,
    passwordSalt: salt,
    role: assignedRole,
    isActive: true,
    createdAt: new Date().toISOString()
  };

  const updatedUsers = [...existingUsers, newUser];
  persistUsersSync(updatedUsers);

  return { ok: true, user: newUser };
}

export function warmOfflineAppCache(): void {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'GBELS_WARM_OFFLINE_CACHE' });
    }
    navigator.serviceWorker.ready
      .then(reg => {
        reg.active?.postMessage({ type: 'GBELS_WARM_OFFLINE_CACHE' });
      })
      .catch(() => {});
  } catch {
    // Ignore when Service Worker is unavailable
  }
}

export async function signInUser(
  usernameInput: string,
  passwordInput: string
): Promise<{ ok: true; user: AppUser } | { ok: false; error: string }> {
  const usernameNorm = normalizeUsername(usernameInput);
  if (!usernameNorm || !passwordInput) {
    return { ok: false, error: 'Enter both Username and Password to sign in.' };
  }

  const users = await hydrateUsersFromVaultAsync();
  const user = users.find(u => normalizeUsername(u.username) === usernameNorm);
  if (!user) {
    return { ok: false, error: 'No account found with this username.' };
  }
  if (user.isActive === false) {
    return { ok: false, error: 'This account is currently disabled by Admin.' };
  }

  const candidateHash = await hashPassword(passwordInput, user.passwordSalt);
  if (candidateHash !== user.passwordHash) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }

  const updatedUser: AppUser = {
    ...user,
    lastLoginAt: new Date().toISOString()
  };
  const updatedList = users.map(u => (u.id === updatedUser.id ? updatedUser : u));
  persistUsersSync(updatedList);

  saveSession({
    userId: updatedUser.id,
    username: updatedUser.username,
    role: updatedUser.role,
    signedInAt: new Date().toISOString(),
    staySignedIn: true,
    userSnapshot: toUserSnapshot(updatedUser)
  });

  requestPersistentBrowserStorage().catch(() => {});
  warmOfflineAppCache();

  return { ok: true, user: updatedUser };
}

export function persistCloudUserSession(user: AppUser): void {
  const cloudUser: AppUser = {
    ...user,
    authMode: 'firebase_cloud',
    lastLoginAt: new Date().toISOString()
  };
  saveSession({
    userId: cloudUser.id,
    username: cloudUser.username,
    role: cloudUser.role,
    signedInAt: new Date().toISOString(),
    staySignedIn: true,
    userSnapshot: toUserSnapshot(cloudUser)
  });
  requestPersistentBrowserStorage().catch(() => {});
  warmOfflineAppCache();
}

export function signOutUser(): void {
  saveSession(null);
}

export function updateAppUserRole(
  targetUserId: string,
  nextRole: UserRole
): { ok: true; users: AppUser[] } | { ok: false; error: string } {
  const users = getStoredUsers();
  const target = users.find(u => u.id === targetUserId);
  if (!target) return { ok: false, error: 'User not found.' };

  if (target.role === 'admin' && nextRole !== 'admin') {
    const adminCount = users.filter(u => u.role === 'admin').length;
    if (adminCount <= 1) {
      return { ok: false, error: 'At least one Admin account is required in the system.' };
    }
  }

  const updated = users.map(u => (u.id === targetUserId ? { ...u, role: nextRole } : u));
  persistUsersSync(updated);
  return { ok: true, users: updated };
}

export interface DeviceSchoolSummary {
  schoolName?: string;
  shortName?: string;
  semisCode?: string;
  schoolAddress?: string;
  latitude?: string;
  longitude?: string;
}

export interface DeviceTransferPayload {
  v: 1;
  users: AppUser[];
  autoLoginUserId?: string;
  autoLoginUsername?: string;
  schoolSummary?: DeviceSchoolSummary;
  createdAt: string;
}

export const PREFILL_SIGNIN_STORAGE_KEY = 'gbels_prefill_signin_username';

function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64UrlUtf8(b64u: string): string {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildDeviceShareUrl(options: {
  baseUrl?: string;
  includeAutoLoginUser?: AppUser | null;
  schoolSummary?: DeviceSchoolSummary | null;
}): string {
  const fallbackBase =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://localhost:3000/';
  const cleanBase = (options.baseUrl || fallbackBase).split('#')[0].split('?')[0];

  const storedUsers = getStoredUsers();
  const payloadUsers =
    storedUsers.length > 0
      ? storedUsers
      : options.includeAutoLoginUser
      ? [options.includeAutoLoginUser]
      : [];

  const payload: DeviceTransferPayload = {
    v: 1,
    users: payloadUsers,
    ...(options.includeAutoLoginUser
      ? {
          autoLoginUserId: options.includeAutoLoginUser.id,
          autoLoginUsername: options.includeAutoLoginUser.username
        }
      : {}),
    ...(options.schoolSummary ? { schoolSummary: options.schoolSummary } : {}),
    createdAt: new Date().toISOString()
  };

  const encoded = encodeBase64UrlUtf8(JSON.stringify(payload));
  return `${cleanBase}#device_sync=${encoded}`;
}

export async function consumeIncomingDeviceShareFromUrl(
  onSchoolSync?: (summary: DeviceSchoolSummary) => void
): Promise<{
  importedCount: number;
  autoSignedInUser: AppUser | null;
  prefillUsername: string | null;
} | null> {
  if (typeof window === 'undefined') return null;

  const hash = window.location.hash || '';
  const search = window.location.search || '';
  let rawToken = '';

  const hashMatch = hash.match(/device_sync=([^&]+)/);
  if (hashMatch && hashMatch[1]) {
    rawToken = decodeURIComponent(hashMatch[1]);
  } else {
    const queryMatch = search.match(/[?&]device_sync=([^&]+)/);
    if (queryMatch && queryMatch[1]) {
      rawToken = decodeURIComponent(queryMatch[1]);
    }
  }

  if (!rawToken) return null;

  try {
    // Strip transfer token from URL immediately so it does not linger in browser history
    window.history.replaceState(null, '', window.location.pathname);
  } catch {
    // Ignore history error
  }

  try {
    const jsonStr = decodeBase64UrlUtf8(rawToken);
    const parsed = JSON.parse(jsonStr) as Partial<DeviceTransferPayload>;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.users)) {
      return null;
    }

    const incomingUsers = parsed.users.filter(
      (u): u is AppUser =>
        Boolean(u && typeof u.id === 'string' && typeof u.username === 'string' && u.username.trim().length > 0)
    );

    const existing = await hydrateUsersFromVaultAsync();
    const mergedMap = new Map<string, AppUser>();
    existing.forEach(u => mergedMap.set(normalizeUsername(u.username), u));

    let importedCount = 0;
    incomingUsers.forEach(u => {
      const key = normalizeUsername(u.username);
      if (!mergedMap.has(key)) {
        mergedMap.set(key, u);
        importedCount += 1;
      } else {
        // Update hash/role/details if imported entry has full credentials and local does not
        const current = mergedMap.get(key)!;
        if (!current.passwordHash && u.passwordHash) {
          mergedMap.set(key, { ...current, ...u });
        }
      }
    });

    const mergedList = Array.from(mergedMap.values()).sort(
      (a, b) => Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '')
    );
    if (mergedList.length > 0 && !mergedList.some(u => u.role === 'admin')) {
      mergedList[0] = { ...mergedList[0], role: 'admin' };
    }
    if (mergedList.length > 0) {
      persistUsersSync(mergedList);
    }

    if (parsed.schoolSummary && onSchoolSync) {
      onSchoolSync(parsed.schoolSummary);
    }

    let autoSignedInUser: AppUser | null = null;
    if (parsed.autoLoginUserId || parsed.autoLoginUsername) {
      const target = mergedList.find(
        u =>
          (parsed.autoLoginUserId && u.id === parsed.autoLoginUserId) ||
          (parsed.autoLoginUsername &&
            normalizeUsername(u.username) === normalizeUsername(parsed.autoLoginUsername))
      );
      if (target && target.isActive !== false) {
        saveSession({
          userId: target.id,
          username: target.username,
          role: target.role,
          signedInAt: new Date().toISOString(),
          staySignedIn: true,
          userSnapshot: toUserSnapshot(target)
        });
        requestPersistentBrowserStorage().catch(() => {});
        warmOfflineAppCache();
        autoSignedInUser = target;
      }
    }

    const prefillUsername =
      !autoSignedInUser && incomingUsers.length > 0
        ? parsed.autoLoginUsername || incomingUsers[0].username
        : null;

    if (prefillUsername) {
      try {
        window.sessionStorage.setItem(PREFILL_SIGNIN_STORAGE_KEY, prefillUsername);
      } catch {
        // Ignore storage error
      }
    }

    return {
      importedCount,
      autoSignedInUser,
      prefillUsername
    };
  } catch {
    return null;
  }
}
