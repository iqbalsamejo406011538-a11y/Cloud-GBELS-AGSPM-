import {
  buildBackupBytesIncremental,
  parseAndValidateBackupInput,
  type BackupProgress,
} from '../lib/backupCodec';

interface WorkerCtx {
  postMessage: (message: any, transfer?: Transferable[]) => void;
  onmessage: ((ev: MessageEvent) => void) | null;
}

const ctx = self as unknown as WorkerCtx;
const cancelledIds = new Set<string>();

ctx.onmessage = async (ev: MessageEvent) => {
  const msg = ev.data || {};
  const requestId = String(msg.requestId || '');

  if (msg.type === 'CANCEL') {
    if (requestId) cancelledIds.add(requestId);
    return;
  }

  const isCancelled = () => cancelledIds.has(requestId);
  const report = (progress: BackupProgress) => {
    if (isCancelled()) return;
    ctx.postMessage({ type: 'PROGRESS', requestId, progress });
  };

  try {
    if (msg.type === 'STRINGIFY_BACKUP') {
      const { bytes, stats } = await buildBackupBytesIncremental(
        msg.payload || {},
        report,
        isCancelled,
        false
      );
      if (isCancelled()) {
        cancelledIds.delete(requestId);
        return;
      }
      const buffer = bytes.buffer;
      ctx.postMessage(
        { type: 'RESULT_STRINGIFY', requestId, buffer, byteLength: bytes.byteLength, stats },
        [buffer]
      );
      return;
    }

    if (msg.type === 'PARSE_BACKUP') {
      const { data, stats } = await parseAndValidateBackupInput(msg.input, report, isCancelled);
      if (isCancelled()) {
        cancelledIds.delete(requestId);
        return;
      }
      ctx.postMessage({ type: 'RESULT_PARSE', requestId, data, stats });
      return;
    }

    ctx.postMessage({ type: 'ERROR', requestId, error: `Unknown worker task: ${String(msg.type)}` });
  } catch (err: any) {
    cancelledIds.delete(requestId);
    ctx.postMessage({
      type: 'ERROR',
      requestId,
      name: err?.name || 'Error',
      error: err?.message || 'Backup worker failed',
    });
  }
};
