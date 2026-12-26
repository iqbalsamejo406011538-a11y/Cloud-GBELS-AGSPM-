export interface HolidayEntry {
  date: string; // YYYY-MM-DD
  title: string; // Holiday name / reason
  sindhiTitle?: string;
  details?: string; // Detailed holiday description / instructions
  category?: 'Gazetted Public Holiday' | 'Sindh Provincial Holiday' | 'Educational Closure' | 'Religious Holiday' | 'Local / School Holiday';
  notificationRef?: string;
}

export type HolidaysMap = { [dateKey: string]: string | HolidayEntry };

export const HOLIDAYS_UPDATED_EVENT = 'gbels-holidays-updated';

export const DEFAULT_PAKISTAN_SINDH_HOLIDAYS: { [dateKey: string]: HolidayEntry } = {
  // 2025 Gazetted & Regional Holidays
  '2025-02-05': { date: '2025-02-05', title: 'Kashmir Solidarity Day', sindhiTitle: 'يڪجهتي ڪشمير ڏينهن', category: 'Gazetted Public Holiday', details: 'National public holiday observed across Pakistan in solidarity with Kashmir.' },
  '2025-03-23': { date: '2025-03-23', title: 'Pakistan Day', sindhiTitle: 'قرارداد پاڪستان ڏينهن', category: 'Gazetted Public Holiday', details: 'Commemorating the Lahore Resolution of 23 March 1940.' },
  '2025-04-04': { date: '2025-04-04', title: 'Z.A. Bhutto Martyrdom Anniversary', sindhiTitle: 'شهيد ذوالفقار علي ڀٽو ورسي', category: 'Sindh Provincial Holiday', notificationRef: 'Govt of Sindh Notification', details: 'Provincial holiday notified by Government of Sindh.' },
  '2025-05-01': { date: '2025-05-01', title: 'Labour Day', sindhiTitle: 'عالمي مزدور ڏينهن', category: 'Gazetted Public Holiday', details: 'International Workers Day gazetted holiday.' },
  '2025-08-14': { date: '2025-08-14', title: 'Independence Day of Pakistan', sindhiTitle: 'آزاديءَ جو ڏينهن (يومِ آزادي)', category: 'Gazetted Public Holiday', details: 'National Independence Day celebration and public holiday.' },
  '2025-09-06': { date: '2025-09-06', title: 'Defence Day of Pakistan', sindhiTitle: 'دفاع پاڪستان ڏينهن', category: 'Gazetted Public Holiday', details: 'Defence Day commemoration.' },
  '2025-09-11': { date: '2025-09-11', title: 'Quaid-e-Azam Death Anniversary', sindhiTitle: 'قائد اعظم محمد علي جناح ورسي', category: 'Gazetted Public Holiday', details: 'Death anniversary of Quaid-e-Azam Muhammad Ali Jinnah.' },
  '2025-11-09': { date: '2025-11-09', title: 'Iqbal Day', sindhiTitle: 'يوم اقبال', category: 'Gazetted Public Holiday', details: 'Birth anniversary of Allama Muhammad Iqbal.' },
  '2025-12-25': { date: '2025-12-25', title: 'Quaid-e-Azam Day / Christmas', sindhiTitle: 'قائد اعظم جنم ڏينهن ۽ ڪرسمس', category: 'Gazetted Public Holiday', details: 'Birth anniversary of Quaid-e-Azam Muhammad Ali Jinnah and Christmas.' },
  '2025-12-27': { date: '2025-12-27', title: 'Shaheed Benazir Bhutto Martyrdom Anniversary', sindhiTitle: 'شهيد محترمه بينظير ڀٽو ورسي', category: 'Sindh Provincial Holiday', notificationRef: 'Govt of Sindh Notification', details: 'Provincial public holiday across Sindh.' },

  // 2026 Gazetted & Regional Holidays
  '2026-02-05': { date: '2026-02-05', title: 'Kashmir Solidarity Day', sindhiTitle: 'يڪجهتي ڪشمير ڏينهن', category: 'Gazetted Public Holiday', details: 'National public holiday observed across Pakistan in solidarity with Kashmir.' },
  '2026-03-20': { date: '2026-03-20', title: 'Eid-ul-Fitr (Day 1)', sindhiTitle: 'عيد الفطر (پهريون ڏينهن)', category: 'Religious Holiday', details: 'Eid-ul-Fitr religious public holiday.' },
  '2026-03-21': { date: '2026-03-21', title: 'Eid-ul-Fitr (Day 2)', sindhiTitle: 'عيد الفطر (ٻيو ڏينهن)', category: 'Religious Holiday', details: 'Eid-ul-Fitr religious public holiday.' },
  '2026-03-22': { date: '2026-03-22', title: 'Eid-ul-Fitr (Day 3)', sindhiTitle: 'عيد الفطر (ٽيون ڏينهن)', category: 'Religious Holiday', details: 'Eid-ul-Fitr religious public holiday.' },
  '2026-03-23': { date: '2026-03-23', title: 'Pakistan Day', sindhiTitle: 'قرارداد پاڪستان ڏينهن', category: 'Gazetted Public Holiday', details: 'Commemorating the Lahore Resolution of 23 March 1940.' },
  '2026-04-04': { date: '2026-04-04', title: 'Z.A. Bhutto Martyrdom Anniversary', sindhiTitle: 'شهيد ذوالفقار علي ڀٽو ورسي', category: 'Sindh Provincial Holiday', notificationRef: 'Govt of Sindh Notification', details: 'Provincial holiday notified by Government of Sindh.' },
  '2026-05-01': { date: '2026-05-01', title: 'Labour Day', sindhiTitle: 'عالمي مزدور ڏينهن', category: 'Gazetted Public Holiday', details: 'International Workers Day gazetted holiday.' },
  '2026-05-27': { date: '2026-05-27', title: 'Eid-ul-Adha (Day 1)', sindhiTitle: 'عيد الاضحيٰ (پهريون ڏينهن)', category: 'Religious Holiday', details: 'Eid-ul-Adha religious public holiday.' },
  '2026-05-28': { date: '2026-05-28', title: 'Eid-ul-Adha (Day 2)', sindhiTitle: 'عيد الاضحيٰ (ٻيو ڏينهن)', category: 'Religious Holiday', details: 'Eid-ul-Adha religious public holiday.' },
  '2026-05-29': { date: '2026-05-29', title: 'Eid-ul-Adha (Day 3)', sindhiTitle: 'عيد الاضحيٰ (ٽيون ڏينهن)', category: 'Religious Holiday', details: 'Eid-ul-Adha religious public holiday.' },
  '2026-06-25': { date: '2026-06-25', title: 'Ashura (9th Muharram)', sindhiTitle: 'عاشورو (9 محرم الحرام)', category: 'Religious Holiday', details: '9th Muharram Ashura public holiday.' },
  '2026-06-26': { date: '2026-06-26', title: 'Ashura (10th Muharram)', sindhiTitle: 'عاشورو (10 محرم الحرام)', category: 'Religious Holiday', details: '10th Muharram Ashura public holiday.' },
  '2026-08-14': { date: '2026-08-14', title: 'Independence Day of Pakistan', sindhiTitle: 'آزاديءَ جو ڏينهن (يومِ آزادي)', category: 'Gazetted Public Holiday', details: 'National Independence Day celebration and public holiday.' },
  '2026-08-26': { date: '2026-08-26', title: 'Eid Milad-un-Nabi ﷺ (12 Rabi-ul-Awwal)', sindhiTitle: 'عيد ميلاد النبي ﷺ (12 ربيع الاول)', category: 'Religious Holiday', details: '12th Rabi-ul-Awwal Eid Milad-un-Nabi public holiday.' },
  '2026-09-06': { date: '2026-09-06', title: 'Defence Day of Pakistan', sindhiTitle: 'دفاع پاڪستان ڏينهن', category: 'Gazetted Public Holiday', details: 'Defence Day commemoration.' },
  '2026-09-11': { date: '2026-09-11', title: 'Quaid-e-Azam Death Anniversary', sindhiTitle: 'قائد اعظم محمد علي جناح ورسي', category: 'Gazetted Public Holiday', details: 'Death anniversary of Quaid-e-Azam Muhammad Ali Jinnah.' },
  '2026-11-09': { date: '2026-11-09', title: 'Iqbal Day', sindhiTitle: 'يوم اقبال', category: 'Gazetted Public Holiday', details: 'Birth anniversary of Allama Muhammad Iqbal.' },
  '2026-12-25': { date: '2026-12-25', title: 'Quaid-e-Azam Day / Christmas', sindhiTitle: 'قائد اعظم جنم ڏينهن ۽ ڪرسمس', category: 'Gazetted Public Holiday', details: 'Birth anniversary of Quaid-e-Azam Muhammad Ali Jinnah and Christmas.' },
  '2026-12-27': { date: '2026-12-27', title: 'Shaheed Benazir Bhutto Martyrdom Anniversary', sindhiTitle: 'شهيد محترمه بينظير ڀٽو ورسي', category: 'Sindh Provincial Holiday', notificationRef: 'Govt of Sindh Notification', details: 'Provincial public holiday across Sindh.' },

  // 2027 Gazetted & Regional Holidays
  '2027-02-05': { date: '2027-02-05', title: 'Kashmir Solidarity Day', sindhiTitle: 'يڪجهتي ڪشمير ڏينهن', category: 'Gazetted Public Holiday', details: 'National public holiday observed across Pakistan in solidarity with Kashmir.' },
  '2027-03-23': { date: '2027-03-23', title: 'Pakistan Day', sindhiTitle: 'قرارداد پاڪستان ڏينهن', category: 'Gazetted Public Holiday', details: 'Commemorating the Lahore Resolution of 23 March 1940.' },
  '2027-04-04': { date: '2027-04-04', title: 'Z.A. Bhutto Martyrdom Anniversary', sindhiTitle: 'شهيد ذوالفقار علي ڀٽو ورسي', category: 'Sindh Provincial Holiday', notificationRef: 'Govt of Sindh Notification', details: 'Provincial holiday notified by Government of Sindh.' },
  '2027-05-01': { date: '2027-05-01', title: 'Labour Day', sindhiTitle: 'عالمي مزدور ڏينهن', category: 'Gazetted Public Holiday', details: 'International Workers Day gazetted holiday.' },
  '2027-08-14': { date: '2027-08-14', title: 'Independence Day of Pakistan', sindhiTitle: 'آزاديءَ جو ڏينهن (يومِ آزادي)', category: 'Gazetted Public Holiday', details: 'National Independence Day celebration and public holiday.' },
  '2027-09-06': { date: '2027-09-06', title: 'Defence Day of Pakistan', sindhiTitle: 'دفاع پاڪستان ڏينهن', category: 'Gazetted Public Holiday', details: 'Defence Day commemoration.' },
  '2027-11-09': { date: '2027-11-09', title: 'Iqbal Day', sindhiTitle: 'يوم اقبال', category: 'Gazetted Public Holiday', details: 'Birth anniversary of Allama Muhammad Iqbal.' },
  '2027-12-25': { date: '2027-12-25', title: 'Quaid-e-Azam Day / Christmas', sindhiTitle: 'قائد اعظم جنم ڏينهن ۽ ڪرسمس', category: 'Gazetted Public Holiday', details: 'Birth anniversary of Quaid-e-Azam Muhammad Ali Jinnah and Christmas.' },
  '2027-12-27': { date: '2027-12-27', title: 'Shaheed Benazir Bhutto Martyrdom Anniversary', sindhiTitle: 'شهيد محترمه بينظير ڀٽو ورسي', category: 'Sindh Provincial Holiday', notificationRef: 'Govt of Sindh Notification', details: 'Provincial public holiday across Sindh.' }
};

export function normalizeDateString(dateStr: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const parts = trimmed.split(/[\/\-\.]/);
  if (parts.length === 3) {
    let y = parts[0];
    let m = parts[1];
    let d = parts[2];
    // If format is DD-MM-YYYY
    if (parts[2].length === 4) {
      y = parts[2];
      m = parts[1];
      d = parts[0];
    }
    const yNum = parseInt(y, 10);
    const mNum = parseInt(m, 10);
    const dNum = parseInt(d, 10);
    if (!isNaN(yNum) && !isNaN(mNum) && !isNaN(dNum)) {
      return `${yNum}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
    }
  }
  return trimmed;
}

import { loadPermanentRecord, savePermanentRecord } from './indexedDBStorage';
import { compactLocalStorageCaches } from './storage';
import { syncSharedConfigDoc, CLOUD_CONFIG_UPDATED_EVENT } from './firestoreSync';

const STORAGE_KEY = 'sindh_school_custom_holidays_db';
const DELETED_DEFAULTS_KEY = 'sindh_school_deleted_default_holidays';
const HOLIDAYS_META_KEY = 'sindh_school_holidays_meta';

interface HolidaysMeta {
  updatedAt: number;
}

let memoryHolidaysCache: HolidaysMap | null = null;
let memoryDeletedDefaultsCache: Set<string> | null = null;
let lastKnownUpdatedAt = 0;

function safeLocalSetItem(key: string, value: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    try {
      compactLocalStorageCaches();
      localStorage.setItem(key, value);
      return true;
    } catch (err2) {
      console.warn(`LocalStorage write deferred for "${key}" (saved permanently in IndexedDB):`, err2);
      return false;
    }
  }
}

function getLocalMetaUpdatedAt(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(HOLIDAYS_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HolidaysMeta;
      if (parsed && typeof parsed.updatedAt === 'number') {
        return parsed.updatedAt;
      }
    }
  } catch {
    // ignore
  }
  return 0;
}

function getDeletedDefaultKeys(): Set<string> {
  if (memoryDeletedDefaultsCache !== null) {
    return new Set(memoryDeletedDefaultsCache);
  }
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(DELETED_DEFAULTS_KEY) : null;
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return new Set(arr.map(k => normalizeDateString(String(k))));
      }
    }
  } catch (e) {
    console.error('Error reading deleted holiday keys:', e);
  }
  return new Set();
}

function buildMergedHolidays(
  storedMap: Record<string, any> | null | undefined,
  deletedDefaults: Set<string>
): HolidaysMap {
  const base: HolidaysMap = {};
  Object.entries(DEFAULT_PAKISTAN_SINDH_HOLIDAYS).forEach(([k, val]) => {
    const normK = normalizeDateString(k);
    if (!deletedDefaults.has(normK)) {
      base[normK] = val;
    }
  });

  if (storedMap && typeof storedMap === 'object') {
    Object.entries(storedMap).forEach(([k, val]) => {
      const normK = normalizeDateString(k);
      if (val && typeof val === 'object' && (val as any).deleted) {
        delete base[normK];
      } else if (val) {
        base[normK] = val as string | HolidayEntry;
      }
    });
  }
  return base;
}

export function getStoredHolidays(): HolidaysMap {
  if (memoryHolidaysCache !== null) {
    return { ...memoryHolidaysCache };
  }

  const deletedDefaults = getDeletedDefaultKeys();
  let parsedStored: Record<string, any> | null = null;

  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        parsedStored = parsed;
      }
    }
  } catch (e) {
    console.error('Error loading stored holidays:', e);
  }

  return buildMergedHolidays(parsedStored, deletedDefaults);
}

export function saveStoredHolidays(holidays: HolidaysMap): void {
  try {
    const normalizedSaved = new Map<string, string | HolidayEntry>();
    Object.entries(holidays || {}).forEach(([k, val]) => {
      if (!val) return;
      const normK = normalizeDateString(k);
      normalizedSaved.set(normK, typeof val === 'string' ? val : { ...val, date: normK });
    });

    const deletedDefaults: string[] = [];
    Object.keys(DEFAULT_PAKISTAN_SINDH_HOLIDAYS).forEach(defKey => {
      const normDef = normalizeDateString(defKey);
      if (!normalizedSaved.has(normDef)) {
        deletedDefaults.push(normDef);
      }
    });

    const objToStore: HolidaysMap = {};
    normalizedSaved.forEach((val, key) => {
      objToStore[key] = val;
    });

    const updatedAt = Date.now();
    lastKnownUpdatedAt = updatedAt;
    memoryHolidaysCache = { ...objToStore };
    memoryDeletedDefaultsCache = new Set(deletedDefaults);

    // 1. Always save permanently to IndexedDB Vault first (immune to localStorage quota)
    const meta: HolidaysMeta = { updatedAt };
    savePermanentRecord(STORAGE_KEY, objToStore).catch(e =>
      console.warn('Vault save error for holidays:', e)
    );
    savePermanentRecord(DELETED_DEFAULTS_KEY, deletedDefaults).catch(e =>
      console.warn('Vault save error for deleted holiday keys:', e)
    );
    savePermanentRecord(HOLIDAYS_META_KEY, meta).catch(e =>
      console.warn('Vault save error for holiday meta:', e)
    );

    // 2. Also persist to localStorage with automatic cache-compaction recovery if quota is tight
    safeLocalSetItem(STORAGE_KEY, JSON.stringify(objToStore));
    safeLocalSetItem(DELETED_DEFAULTS_KEY, JSON.stringify(deletedDefaults));
    safeLocalSetItem(HOLIDAYS_META_KEY, JSON.stringify(meta));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(HOLIDAYS_UPDATED_EVENT));
      syncSharedConfigDoc('holidays', 'calendar', {
        customHolidays: objToStore,
        deletedDefaultHolidays: deletedDefaults
      }).catch(err => console.warn('Cloud sync warning for holidays:', err));
    }
  } catch (e) {
    console.error('Error saving holidays:', e);
  }
}

export function upsertHolidays(entries: HolidayEntry[]): HolidaysMap {
  const current = getStoredHolidays();
  const updated: HolidaysMap = { ...current };
  entries.forEach(entry => {
    const normDate = normalizeDateString(entry.date);
    if (!normDate) return;
    updated[normDate] = {
      ...entry,
      date: normDate
    };
  });
  saveStoredHolidays(updated);
  return updated;
}

export function removeHolidayByDate(dateStr: string): HolidaysMap {
  const norm = normalizeDateString(dateStr);
  const current = getStoredHolidays();
  const updated: HolidaysMap = { ...current };
  delete updated[dateStr];
  delete updated[norm];
  saveStoredHolidays(updated);
  return updated;
}

export async function hydrateHolidaysFromVaultAsync(): Promise<HolidaysMap> {
  if (typeof window === 'undefined') return getStoredHolidays();
  try {
    const [vaultMap, vaultDeleted, vaultMeta] = await Promise.all([
      loadPermanentRecord<HolidaysMap | null>(STORAGE_KEY),
      loadPermanentRecord<string[] | null>(DELETED_DEFAULTS_KEY),
      loadPermanentRecord<HolidaysMeta | null>(HOLIDAYS_META_KEY)
    ]);

    const localRaw = localStorage.getItem(STORAGE_KEY);
    const localUpdatedAt = Math.max(lastKnownUpdatedAt, getLocalMetaUpdatedAt());
    const vaultUpdatedAt = vaultMeta?.updatedAt || 0;

    // If IndexedDB has a saved holiday record and either localStorage is missing it OR IndexedDB is newer/equal
    if (vaultMap && typeof vaultMap === 'object' && (!localRaw || vaultUpdatedAt >= localUpdatedAt)) {
      const deletedSet = new Set<string>(
        Array.isArray(vaultDeleted) ? vaultDeleted.map(k => normalizeDateString(String(k))) : []
      );
      const merged = buildMergedHolidays(vaultMap, deletedSet);
      memoryHolidaysCache = { ...merged };
      memoryDeletedDefaultsCache = deletedSet;
      if (vaultUpdatedAt > lastKnownUpdatedAt) {
        lastKnownUpdatedAt = vaultUpdatedAt;
      }

      safeLocalSetItem(STORAGE_KEY, JSON.stringify(merged));
      safeLocalSetItem(DELETED_DEFAULTS_KEY, JSON.stringify(Array.from(deletedSet)));
      if (vaultMeta) {
        safeLocalSetItem(HOLIDAYS_META_KEY, JSON.stringify(vaultMeta));
      }

      window.dispatchEvent(new Event(HOLIDAYS_UPDATED_EVENT));
      return merged;
    }

    // One-time migration: if localStorage already had custom holidays but IndexedDB didn't yet, persist them to IndexedDB
    if (localRaw && !vaultMap) {
      const current = getStoredHolidays();
      const deletedArr = Array.from(getDeletedDefaultKeys());
      const meta: HolidaysMeta = { updatedAt: localUpdatedAt || Date.now() };
      memoryHolidaysCache = { ...current };
      await Promise.all([
        savePermanentRecord(STORAGE_KEY, current),
        savePermanentRecord(DELETED_DEFAULTS_KEY, deletedArr),
        savePermanentRecord(HOLIDAYS_META_KEY, meta)
      ]);
      return current;
    }
  } catch (e) {
    console.warn('Error hydrating holidays from IndexedDB vault:', e);
  }
  return getStoredHolidays();
}

export function resetDefaultHolidays(): HolidaysMap {
  try {
    const current = getStoredHolidays();
    if (typeof window !== 'undefined') {
      localStorage.removeItem(DELETED_DEFAULTS_KEY);
    }
    memoryDeletedDefaultsCache = new Set();
    savePermanentRecord(DELETED_DEFAULTS_KEY, []).catch(() => {});
    const merged: HolidaysMap = { ...current, ...DEFAULT_PAKISTAN_SINDH_HOLIDAYS };
    saveStoredHolidays(merged);
    return merged;
  } catch (e) {
    console.error('Error resetting default holidays:', e);
    return { ...DEFAULT_PAKISTAN_SINDH_HOLIDAYS };
  }
}

if (typeof window !== 'undefined') {
  hydrateHolidaysFromVaultAsync().catch(() => {});
  window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, () => {
    memoryHolidaysCache = null;
    memoryDeletedDefaultsCache = null;
    window.dispatchEvent(new Event(HOLIDAYS_UPDATED_EVENT));
  });
}

export interface FormattedMonthHoliday {
  dateKey: string;
  dayNum: number;
  dayName: string;
  sindhiDayName: string;
  title: string;
  sindhiTitle: string;
  details: string;
  category: string;
  notificationRef?: string;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SINDHI_DAY_NAMES = ['آچر', 'سومر', 'اڱارو', 'اربع', 'خميس', 'جمعو', 'ڇنڇر'];

export interface DateHolidayDetail {
  dateKey: string;
  isHoliday: boolean;
  isSunday: boolean;
  isCustomHoliday: boolean;
  dayName: string;
  sindhiDayName: string;
  title: string;
  sindhiTitle: string;
  details: string;
  category: string;
  notificationRef?: string;
}

export function getHolidayDetailsForDate(
  dateStr: string,
  holidays: HolidaysMap
): DateHolidayDetail {
  const norm = normalizeDateString(dateStr);
  const parts = norm.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) {
    return {
      dateKey: norm,
      isHoliday: false,
      isSunday: false,
      isCustomHoliday: false,
      dayName: '',
      sindhiDayName: '',
      title: '',
      sindhiTitle: '',
      details: '',
      category: ''
    };
  }

  const [y, m, d] = parts;
  const dateObj = new Date(y, m - 1, d);
  const dow = dateObj.getDay();
  const dayName = DAY_NAMES[dow] || '';
  const sindhiDayName = SINDHI_DAY_NAMES[dow] || '';
  const altKey = `${y}-${m}-${d}`;
  const rawVal = holidays[norm] || holidays[altKey];
  const isSunday = dow === 0;

  if (rawVal) {
    if (typeof rawVal === 'string') {
      return {
        dateKey: norm,
        isHoliday: true,
        isSunday,
        isCustomHoliday: true,
        dayName,
        sindhiDayName,
        title: rawVal,
        sindhiTitle: '',
        details: '',
        category: 'Local / School Holiday'
      };
    }
    return {
      dateKey: norm,
      isHoliday: true,
      isSunday,
      isCustomHoliday: true,
      dayName,
      sindhiDayName,
      title: rawVal.title || 'School Holiday',
      sindhiTitle: rawVal.sindhiTitle || '',
      details: rawVal.details || '',
      category: rawVal.category || 'Gazetted Public Holiday',
      notificationRef: rawVal.notificationRef
    };
  }

  if (isSunday) {
    return {
      dateKey: norm,
      isHoliday: true,
      isSunday: true,
      isCustomHoliday: false,
      dayName,
      sindhiDayName,
      title: 'Sunday Weekly Holiday',
      sindhiTitle: 'آچر — هفتيوار عام موڪل',
      details: 'Regular weekly Sunday school closure (excluded from working-day attendance).',
      category: 'Weekly Off (Sunday)'
    };
  }

  return {
    dateKey: norm,
    isHoliday: false,
    isSunday: false,
    isCustomHoliday: false,
    dayName,
    sindhiDayName,
    title: '',
    sindhiTitle: '',
    details: '',
    category: ''
  };
}

export function getMonthNonSundayHolidays(
  year: number,
  month: number,
  holidays: HolidaysMap
): FormattedMonthHoliday[] {
  const targetYear = Number(year);
  const targetMonth = Number(month);
  const results: FormattedMonthHoliday[] = [];
  const processedKeys = new Set<string>();

  Object.entries(holidays || {}).forEach(([rawDateKey, val]) => {
    if (!val) return;
    const normalizedKey = normalizeDateString(rawDateKey);
    if (processedKeys.has(normalizedKey)) return;

    // Parse date components
    const parts = normalizedKey.split('-');
    if (parts.length !== 3) return;
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);

    if (isNaN(y) || isNaN(m) || isNaN(d)) return;
    if (y !== targetYear || m !== targetMonth) return;

    const dateObj = new Date(y, m - 1, d);
    const dayOfWeek = dateObj.getDay();

    // Exclude Sundays (Sunday ky elawa)
    if (dayOfWeek === 0) {
      return;
    }

    let title = '';
    let sindhiTitle = '';
    let details = '';
    let category = 'Gazetted Public Holiday';
    let notificationRef = '';

    if (typeof val === 'string') {
      title = val;
    } else if (typeof val === 'object' && val !== null) {
      title = val.title || '';
      sindhiTitle = val.sindhiTitle || '';
      details = val.details || '';
      category = val.category || 'Gazetted Public Holiday';
      notificationRef = val.notificationRef || '';
    }

    if (!title.trim()) return;
    processedKeys.add(normalizedKey);

    results.push({
      dateKey: normalizedKey,
      dayNum: d,
      dayName: DAY_NAMES[dayOfWeek],
      sindhiDayName: SINDHI_DAY_NAMES[dayOfWeek],
      title,
      sindhiTitle,
      details,
      category,
      notificationRef
    });
  });

  // Sort chronologically by day of month
  return results.sort((a, b) => a.dayNum - b.dayNum);
}
