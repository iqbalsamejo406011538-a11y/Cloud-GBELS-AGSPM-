import {
  buildBackupBytesIncremental,
  createAbortError,
  parseAndValidateBackupInput,
  throwIfAborted,
  type BackupProgress,
  type BackupSummaryStats,
} from './backupCodec';

export type { BackupProgress, BackupSummaryStats };

function canUseWebWorker(): boolean {
  return typeof window !== 'undefined' && typeof Worker !== 'undefined';
}

function createBackupWorker(): Worker {
  return new Worker(new URL('../workers/backupWorker.ts', import.meta.url), { type: 'module' });
}

function runWorkerTask<T>(
  createRequest: (requestId: string) => { message: any; transfer?: Transferable[] },
  resultType: string,
  options?: { signal?: AbortSignal; onProgress?: (p: BackupProgress) => void }
): Promise<T> {
  throwIfAborted(options?.signal);

  return new Promise<T>((resolve, reject) => {
    const requestId = `bkp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    let worker: Worker;
    try {
      worker = createBackupWorker();
    } catch (err) {
      reject(err);
      return;
    }

    let settled = false;
    const cleanup = () => {
      if (options?.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
      try {
        worker.terminate();
      } catch {
        // ignore termination failures
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      try {
        worker.postMessage({ type: 'CANCEL', requestId });
      } catch {
        // ignore
      }
      cleanup();
      reject(createAbortError());
    };

    if (options?.signal) {
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    worker.onmessage = (ev: MessageEvent) => {
      if (settled) return;
      const data = ev.data || {};
      if (data.requestId !== requestId) return;

      if (data.type === 'PROGRESS') {
        options?.onProgress?.(data.progress);
        return;
      }

      if (data.type === resultType) {
        settled = true;
        cleanup();
        resolve(data as T);
        return;
      }

      if (data.type === 'ERROR') {
        settled = true;
        cleanup();
        const err = new Error(data.error || 'Backup worker task failed');
        if (data.name) err.name = data.name;
        reject(err);
      }
    };

    worker.onerror = (ev: ErrorEvent) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(ev.message || 'Web Worker execution error'));
    };

    const { message, transfer } = createRequest(requestId);
    if (transfer && transfer.length > 0) {
      worker.postMessage(message, transfer);
    } else {
      worker.postMessage(message);
    }
  });
}

export async function stringifyBackupOffThread(
  payload: Record<string, any>,
  options?: { signal?: AbortSignal; onProgress?: (p: BackupProgress) => void }
): Promise<{ blob: Blob; byteLength: number; stats: BackupSummaryStats }> {
  throwIfAborted(options?.signal);

  if (canUseWebWorker()) {
    try {
      const res = await runWorkerTask<{
        buffer: ArrayBuffer;
        byteLength: number;
        stats: BackupSummaryStats;
      }>(
        (requestId) => ({
          message: { type: 'STRINGIFY_BACKUP', requestId, payload },
        }),
        'RESULT_STRINGIFY',
        options
      );
      const blob = new Blob([res.buffer], { type: 'application/json' });
      return { blob, byteLength: res.byteLength, stats: res.stats };
    } catch (err: any) {
      if (err?.name === 'AbortError' || options?.signal?.aborted) {
        throw err;
      }
      // Graceful fallback if worker instantiation fails under strict CSP/older WebView
    }
  }

  const { bytes, stats } = await buildBackupBytesIncremental(
    payload,
    options?.onProgress,
    () => Boolean(options?.signal?.aborted),
    true
  );
  throwIfAborted(options?.signal);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/json' });
  return { blob, byteLength: bytes.byteLength, stats };
}

export async function parseBackupOffThread(
  input: string | File | ArrayBuffer,
  options?: { signal?: AbortSignal; onProgress?: (p: BackupProgress) => void }
): Promise<{ data: Record<string, any>; stats: BackupSummaryStats }> {
  throwIfAborted(options?.signal);

  let workerInput: string | ArrayBuffer;
  if (typeof File !== 'undefined' && input instanceof File) {
    options?.onProgress?.({ percent: 8, stage: `Loading file (${(input.size / (1024 * 1024)).toFixed(2)} MB)...` });
    workerInput = await input.arrayBuffer();
  } else {
    workerInput = input as string | ArrayBuffer;
  }

  throwIfAborted(options?.signal);

  if (canUseWebWorker()) {
    try {
      const transfer: Transferable[] | undefined =
        workerInput instanceof ArrayBuffer ? [workerInput] : undefined;
      const res = await runWorkerTask<{ data: Record<string, any>; stats: BackupSummaryStats }>(
        (requestId) => ({
          message: { type: 'PARSE_BACKUP', requestId, input: workerInput },
          transfer,
        }),
        'RESULT_PARSE',
        options
      );
      return { data: res.data, stats: res.stats };
    } catch (err: any) {
      if (err?.name === 'AbortError' || options?.signal?.aborted) {
        throw err;
      }
      // If buffer was transferred and worker crashed before parse, re-read if File was supplied
      if (typeof File !== 'undefined' && input instanceof File && workerInput instanceof ArrayBuffer && workerInput.byteLength === 0) {
        workerInput = await input.arrayBuffer();
      }
    }
  }

  return parseAndValidateBackupInput(
    workerInput,
    options?.onProgress,
    () => Boolean(options?.signal?.aborted)
  );
}
