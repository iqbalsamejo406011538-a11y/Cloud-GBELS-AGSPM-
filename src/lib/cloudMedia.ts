import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { loadPermanentRecord, savePermanentRecord } from './indexedDBStorage';
import { SCHOOL_DOC_ID } from './cloudRbac';
import { isAbortError, throwIfAborted, yieldToMain, type BackupProgress } from './backupCodec';

const INLINE_STRING_LIMIT = 90_000;
const INLINE_BYTE_LIMIT = 140_000;
const CHUNK_CHAR_SIZE = 200_000;
const CHUNK_MAX_BYTES = 520_000;
const MAX_CHUNKS_ALLOWED = 40;
export const BLOB_REF_PREFIX = 'blob://';

const memoryBlobCache = new Map<string, string>();
const inflightBlobReads = new Map<string, Promise<string>>();

export function fnv1aHash(str: string): string {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function utf8ByteLength(str: string): number {
  if (!str) return 0;
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * Clamps a string so neither UTF-16 code units nor UTF-8 bytes exceed the specified bounds.
 */
export function clampStrUtf8(val: unknown, maxChars: number, maxBytes = maxChars * 3): string {
  const s = val === undefined || val === null ? '' : String(val);
  let out = s.length > maxChars ? s.slice(0, maxChars) : s;
  if (utf8ByteLength(out) <= maxBytes) return out;
  let lo = 0;
  let hi = out.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (utf8ByteLength(out.slice(0, mid)) <= maxBytes) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return out.slice(0, lo);
}

/**
 * Deterministically converts any ID into a Firestore-safe ID matching ^[a-zA-Z0-9_-]{1,128}$.
 * Accepts optional item fallback object so legacy records missing `.id` still produce
 * the exact same deterministic ID on repeated runs.
 */
export function toFirestoreSafeId(
  rawId: string | number | undefined | null,
  prefix = 'rec',
  fallbackSeed?: unknown
): string {
  let raw = String(rawId ?? '').trim();
  if (!raw && fallbackSeed !== undefined) {
    try {
      raw = `${prefix}_${fnv1aHash(JSON.stringify(fallbackSeed) || prefix)}`;
    } catch {
      raw = '';
    }
  }
  if (!raw) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }
  const normalized = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (normalized === raw && normalized.length >= 1 && normalized.length <= 128) {
    return normalized;
  }
  const suffix = fnv1aHash(raw);
  const head = (normalized || prefix).slice(0, 110);
  return `${head}_${suffix}`.slice(0, 128);
}

/**
 * Recursively removes undefined values and non-finite numbers so Firestore mutations never fail.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    if (value instanceof Date) {
      return value.toISOString() as unknown as T;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

export function clampStr(val: unknown, maxLen: number): string {
  const s = val === undefined || val === null ? '' : String(val);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function optionalStr(val: unknown, maxLen: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val);
  if (s === '') return '';
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function optionalStrUtf8(val: unknown, maxBytes: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val);
  if (s === '') return '';
  return clampStrUtf8(s, maxBytes, maxBytes);
}

export function nonEmptyTrimmedUtf8(val: unknown, fallback: string, maxBytes: number): string {
  const s = String(val ?? '').trim();
  const chosen = s.length > 0 ? s : fallback;
  return clampStrUtf8(chosen, maxBytes, maxBytes);
}

export function safeNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Compresses large data:image/* Data URLs on client canvas so student/teacher portraits stay fast & compact.
 */
export async function compressImageDataUrlForCloud(
  dataUrl: string,
  maxDimension = 720,
  targetMaxLength = INLINE_STRING_LIMIT
): Promise<string> {
  if (!dataUrl || typeof window === 'undefined' || !dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }
  if (dataUrl.length <= targetMaxLength) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.width || maxDimension;
        let h = img.height || maxDimension;
        if (w > maxDimension || h > maxDimension) {
          if (w > h) {
            h = Math.max(1, Math.round((h * maxDimension) / w));
            w = maxDimension;
          } else {
            w = Math.max(1, Math.round((w * maxDimension) / h));
            h = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        const hasAlpha = dataUrl.startsWith('data:image/png') || dataUrl.startsWith('data:image/webp');
        if (hasAlpha) {
          const webp = canvas.toDataURL('image/webp', 0.8);
          if (webp.length <= targetMaxLength) {
            resolve(webp);
            return;
          }
        }

        const qualities = [0.76, 0.62, 0.48, 0.36];
        for (const q of qualities) {
          const candidate = canvas.toDataURL('image/jpeg', q);
          if (candidate.length <= targetMaxLength) {
            resolve(candidate);
            return;
          }
        }

        // Progressive smaller dimension passes so student/teacher portraits fit inline cleanly (<90KB)
        const fallbackScales: Array<{ maxDim: number; quality: number }> = [
          { maxDim: 480, quality: 0.64 },
          { maxDim: 360, quality: 0.56 },
          { maxDim: 260, quality: 0.52 },
        ];
        let bestCandidate = canvas.toDataURL('image/jpeg', 0.48);
        for (const step of fallbackScales) {
          if (bestCandidate.length <= targetMaxLength) {
            resolve(bestCandidate);
            return;
          }
          const ratio = Math.min(step.maxDim / Math.max(w, h), 1);
          const sw = Math.max(100, Math.round(w * ratio));
          const sh = Math.max(100, Math.round(h * ratio));
          canvas.width = sw;
          canvas.height = sh;
          ctx.drawImage(img, 0, 0, sw, sh);
          const candidate = canvas.toDataURL('image/jpeg', step.quality);
          if (candidate.length < bestCandidate.length) {
            bestCandidate = candidate;
          }
          if (candidate.length <= targetMaxLength) {
            resolve(candidate);
            return;
          }
        }
        resolve(bestCandidate);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function splitContentIntoSafeChunks(content: string): string[] {
  const chunks: string[] = [];
  let offset = 0;
  while (offset < content.length && chunks.length < MAX_CHUNKS_ALLOWED) {
    let end = Math.min(content.length, offset + CHUNK_CHAR_SIZE);
    let slice = content.slice(offset, end);
    if (utf8ByteLength(slice) > CHUNK_MAX_BYTES) {
      let lo = 1;
      let hi = slice.length;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (utf8ByteLength(slice.slice(0, mid)) <= CHUNK_MAX_BYTES) {
          lo = mid;
        } else {
          hi = mid - 1;
        }
      }
      end = offset + Math.max(1, lo);
      slice = content.slice(offset, end);
    }
    chunks.push(slice);
    offset = end;
  }
  return chunks;
}

/**
 * Splits large payloads into <520KB UTF-8 Firestore chunks under schools/main/file_blobs/{blobId}/chunks/{chunkId}.
 * Blob IDs are content-versioned so updates never collide with immutable `allow update: if false` chunk rules.
 */
export async function uploadChunkedBlobToCloud(
  rawBlobId: string,
  content: string,
  mimeType = 'text/plain',
  schoolId = SCHOOL_DOC_ID,
  options?: { signal?: AbortSignal; onProgress?: (p: BackupProgress) => void }
): Promise<string> {
  const signal = options?.signal;
  const onProgress = options?.onProgress;
  throwIfAborted(signal);

  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Cannot upload cloud file without an authenticated user.');
  }
  if (!content) {
    return toFirestoreSafeId(rawBlobId, 'blob');
  }

  const chunks = splitContentIntoSafeChunks(content);
  const clampedContent = chunks.join('');
  const contentSig = `${fnv1aHash(clampedContent)}_${clampedContent.length}`;
  const safeBlobId = toFirestoreSafeId(`${rawBlobId}_${contentSig}`, 'blob');

  const cached = memoryBlobCache.get(safeBlobId);
  if (cached === clampedContent) {
    return safeBlobId;
  }

  const totalChunks = chunks.length;
  const blobMetaPath = `schools/${schoolId}/file_blobs/${safeBlobId}`;
  try {
    const metaRef = doc(db, 'schools', schoolId, 'file_blobs', safeBlobId);
    const getServerDocOrFallback = async (ref: typeof metaRef) => {
      try {
        return await getDocFromServer(ref);
      } catch {
        return await getDoc(ref);
      }
    };
    const isTsLike = (val: unknown) =>
      val instanceof Timestamp ||
      (Boolean(val) &&
        typeof val === 'object' &&
        typeof (val as any).toMillis === 'function' &&
        typeof (val as any).seconds === 'number');

    const existingMeta = await getServerDocOrFallback(metaRef);
    const existingLength = existingMeta.exists() ? existingMeta.data()?.totalLength : -1;
    const existingChunks = existingMeta.exists() ? existingMeta.data()?.totalChunks : -1;

    if (
      existingMeta.exists() &&
      existingLength === clampedContent.length &&
      existingChunks === totalChunks
    ) {
      const firstChunkRef = doc(db, 'schools', schoolId, 'file_blobs', safeBlobId, 'chunks', 'chunk_000');
      const firstChunkSnap = await getServerDocOrFallback(firstChunkRef).catch(() => null);
      if (firstChunkSnap?.exists()) {
        memoryBlobCache.set(safeBlobId, clampedContent);
        savePermanentRecord(`cloud_blob_${safeBlobId}`, clampedContent).catch(() => {});
        return safeBlobId;
      }
    }

    const safeMime = clampStrUtf8(mimeType || 'text/plain', 120, 120) || 'text/plain';
    const writeMetaRepair = async (serverMetaData?: Record<string, any>) => {
      const cleanMeta: Record<string, any> = {
        id: safeBlobId,
        mimeType: safeMime,
        totalChunks,
        totalLength: clampedContent.length,
        uploadedByUid: uid,
        createdAt:
          serverMetaData && isTsLike(serverMetaData.createdAt)
            ? serverMetaData.createdAt
            : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(metaRef, cleanMeta);
    };

    if (existingMeta.exists()) {
      const metaData = existingMeta.data() || {};
      const allowedMetaKeys = new Set([
        'id',
        'mimeType',
        'totalChunks',
        'totalLength',
        'uploadedByUid',
        'createdAt',
        'updatedAt',
      ]);
      const hasValidCreatedAt = isTsLike(metaData.createdAt);
      const needsRepair =
        metaData.id !== safeBlobId ||
        !hasValidCreatedAt ||
        Object.keys(metaData).some((k) => !allowedMetaKeys.has(k));

      try {
        if (!needsRepair) {
          await updateDoc(metaRef, {
            mimeType: safeMime,
            totalChunks,
            totalLength: clampedContent.length,
            uploadedByUid: uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await writeMetaRepair(metaData);
        }
      } catch (metaErr: any) {
        const lowerMsg = String(metaErr?.code || metaErr?.message || '').toLowerCase();
        if (lowerMsg.includes('permission') || lowerMsg.includes('invalid-argument')) {
          const freshMeta = await getServerDocOrFallback(metaRef).catch(() => null);
          await writeMetaRepair(freshMeta?.exists() ? freshMeta.data() : undefined);
        } else {
          throw metaErr;
        }
      }
    } else {
      await writeMetaRepair(undefined);
    }

    // Write only chunks confirmed missing on the server (immutable chunks reject overwrites)
    const missingIndices: number[] = [];
    if (existingMeta.exists()) {
      const checks = await Promise.all(
        Array.from({ length: totalChunks }, async (_, i) => {
          const chunkId = `chunk_${String(i).padStart(3, '0')}`;
          const chunkRef = doc(db, 'schools', schoolId, 'file_blobs', safeBlobId, 'chunks', chunkId);
          const snap = await getServerDocOrFallback(chunkRef).catch(() => null);
          if (snap === null) return i;
          return snap.exists() ? null : i;
        })
      );
      checks.forEach((idx) => {
        if (idx !== null) missingIndices.push(idx);
      });
    } else {
      for (let i = 0; i < totalChunks; i++) missingIndices.push(i);
    }

    const CHUNKS_PER_BATCH = 6;
    const batches: Array<number[]> = [];
    for (let start = 0; start < missingIndices.length; start += CHUNKS_PER_BATCH) {
      batches.push(missingIndices.slice(start, start + CHUNKS_PER_BATCH));
    }

    // Commit in small pairs with event-loop yields so mobile RAM and network queues stay smooth
    const PARALLEL_BATCHES = 2;
    let uploadedChunks = totalChunks - missingIndices.length;
    for (let b = 0; b < batches.length; b += PARALLEL_BATCHES) {
      throwIfAborted(signal);
      const group = batches.slice(b, b + PARALLEL_BATCHES);
      await Promise.all(
        group.map(async (slice) => {
          const batch = writeBatch(db);
          for (const i of slice) {
            const chunkId = `chunk_${String(i).padStart(3, '0')}`;
            const chunkRef = doc(db, 'schools', schoolId, 'file_blobs', safeBlobId, 'chunks', chunkId);
            batch.set(chunkRef, {
              id: chunkId,
              index: i,
              content: chunks[i],
              updatedByUid: uid,
              createdAt: serverTimestamp(),
            });
          }
          try {
            await batch.commit();
          } catch (chunkErr: any) {
            const lowerMsg = String(chunkErr?.code || chunkErr?.message || '').toLowerCase();
            if (!(lowerMsg.includes('permission') || lowerMsg.includes('already-exists'))) {
              throw chunkErr;
            }
            // Individual recovery: content-addressed chunks are immutable; skip chunks already stored on server
            for (const i of slice) {
              const chunkId = `chunk_${String(i).padStart(3, '0')}`;
              const chunkRef = doc(db, 'schools', schoolId, 'file_blobs', safeBlobId, 'chunks', chunkId);
              const existingChunk = await getServerDocOrFallback(chunkRef).catch(() => null);
              if (existingChunk?.exists()) {
                continue;
              }
              await setDoc(chunkRef, {
                id: chunkId,
                index: i,
                content: chunks[i],
                updatedByUid: uid,
                createdAt: serverTimestamp(),
              });
            }
          }
          uploadedChunks += slice.length;
        })
      );
      if (onProgress) {
        const pct = Math.min(99, Math.round((uploadedChunks / Math.max(1, totalChunks)) * 100));
        onProgress({
          percent: pct,
          stage: `Uploading cloud chunks (${uploadedChunks}/${totalChunks})...`,
        });
      }
      await yieldToMain(0);
    }

    throwIfAborted(signal);
    memoryBlobCache.set(safeBlobId, clampedContent);
    savePermanentRecord(`cloud_blob_${safeBlobId}`, clampedContent).catch(() => {});
    return safeBlobId;
  } catch (error) {
    if (isAbortError(error)) throw error;
    handleFirestoreError(error, OperationType.WRITE, blobMetaPath);
  }
}

export async function downloadChunkedBlobFromCloud(
  rawBlobId: string,
  schoolId = SCHOOL_DOC_ID,
  options?: { signal?: AbortSignal; onProgress?: (p: BackupProgress) => void }
): Promise<string> {
  const signal = options?.signal;
  const onProgress = options?.onProgress;
  throwIfAborted(signal);

  const safeBlobId = toFirestoreSafeId(rawBlobId.replace(BLOB_REF_PREFIX, ''), 'blob');
  const mem = memoryBlobCache.get(safeBlobId);
  if (mem !== undefined) return mem;

  if (!signal && !onProgress) {
    const inflight = inflightBlobReads.get(safeBlobId);
    if (inflight) return inflight;
  }

  const loader = (async () => {
    try {
      const idb = await loadPermanentRecord<string>(`cloud_blob_${safeBlobId}`).catch(() => null);
      if (typeof idb === 'string' && idb.length > 0) {
        throwIfAborted(signal);
        memoryBlobCache.set(safeBlobId, idb);
        return idb;
      }

      onProgress?.({ percent: 15, stage: 'Downloading cloud backup chunks...' });
      const q = query(
        collection(db, 'schools', schoolId, 'file_blobs', safeBlobId, 'chunks'),
        orderBy('index', 'asc'),
        limit(MAX_CHUNKS_ALLOWED)
      );
      const snap = await getDocs(q);
      throwIfAborted(signal);

      const parts: Array<{ index: number; content: string }> = [];
      snap.forEach((d) => {
        const data = d.data();
        parts.push({
          index: Number(data?.index ?? 0),
          content: String(data?.content ?? ''),
        });
      });
      parts.sort((a, b) => a.index - b.index);
      const joined = parts.map((p) => p.content).join('');
      if (joined) {
        memoryBlobCache.set(safeBlobId, joined);
        savePermanentRecord(`cloud_blob_${safeBlobId}`, joined).catch(() => {});
      }
      return joined;
    } catch (error) {
      if (isAbortError(error)) throw error;
      handleFirestoreError(error, OperationType.LIST, `schools/${schoolId}/file_blobs/${safeBlobId}/chunks`);
    } finally {
      inflightBlobReads.delete(safeBlobId);
    }
  })();

  if (!signal && !onProgress) {
    inflightBlobReads.set(safeBlobId, loader);
  }
  return loader;
}

/**
 * Compresses images when needed, or offloads oversized fields (>90K chars or >140KB UTF-8) to chunked blobs
 * and returns either an inline string or `blob://<blobId>` reference.
 */
export async function prepareFieldForCloud(
  rawBlobId: string,
  value: string | undefined,
  mimeType = 'application/octet-stream'
): Promise<string | undefined> {
  if (!value) return value;
  if (value.startsWith(BLOB_REF_PREFIX)) return value;

  let working = value;
  if (
    working.startsWith('data:image/') &&
    (working.length > INLINE_STRING_LIMIT || utf8ByteLength(working) > INLINE_BYTE_LIMIT)
  ) {
    working = await compressImageDataUrlForCloud(working, 720, INLINE_STRING_LIMIT);
  }
  if (working.length <= INLINE_STRING_LIMIT && utf8ByteLength(working) <= INLINE_BYTE_LIMIT) {
    return working;
  }

  const blobId = await uploadChunkedBlobToCloud(rawBlobId, working, mimeType);
  return `${BLOB_REF_PREFIX}${blobId}`;
}

export async function resolveFieldFromCloud(value: string | undefined): Promise<string | undefined> {
  if (!value || !value.startsWith(BLOB_REF_PREFIX)) return value;
  const blobId = value.slice(BLOB_REF_PREFIX.length);
  if (!blobId) return '';
  try {
    return await downloadChunkedBlobFromCloud(blobId);
  } catch {
    return '';
  }
}
