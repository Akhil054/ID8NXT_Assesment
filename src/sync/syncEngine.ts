import type { SyncStatus, Visit } from '@/visits/types';

// Pure sync logic: no UI, SQLite or NetInfo here. Everything is passed in.
interface SyncDeps {
  listUnsyncedVisits: () => Promise<Visit[]>;
  updateStatus: (
    id: string,
    status: SyncStatus,
    attempts: number,
    lastError: string | null
  ) => Promise<void>;
  resetSyncingToPending: () => Promise<void>;
  sendVisit: (visit: Visit) => Promise<void>;
}

export const RETRY_DELAYS_MS = [60_000, 60_000, 60_000, 60_000]; // 4 retries, 1 minute apart
export const SEND_TIMEOUT_MS = 15_000;

export function createSyncEngine(deps: SyncDeps) {
  let currentRun: Promise<void> | null = null;
  let syncRequested = false; 
  let endWait: (() => void) | null = null; 
  let recovered = false;

  function sync(): Promise<void> {
    if (currentRun) {
      syncRequested = true;
      endWait?.();
    } else {
      currentRun = run();
    }
    return currentRun;
  }

  async function run() {
    try {
      let retries = 0;
      while (true) {
        syncRequested = false;
        const allSent = await syncRound();

        if (!syncRequested) {
          if (allSent || retries === RETRY_DELAYS_MS.length) return;
          await waitToRetry(RETRY_DELAYS_MS[retries]);
          retries++;
        }
        if (syncRequested) retries = 0; 
      }
    } finally {
      currentRun = null;
    }
  }

  
  async function syncRound() {
    try {
      // First round since launch: anything still "syncing" was cut off when the app closed.
      if (!recovered) {
        await deps.resetSyncingToPending();
        recovered = true;
      }

      let allSent = true;
      for (const visit of await deps.listUnsyncedVisits()) {
        if (!(await sendOne(visit))) allSent = false;
      }
      return allSent;
    } catch (error) {
      console.error('Sync round failed', error);
      return false;
    }
  }

  async function sendOne(visit: Visit) {
    const attempts = visit.attempts + 1;
    try {
      await deps.updateStatus(visit.id, 'syncing', attempts, visit.lastError);
      await withTimeout(deps.sendVisit(visit));
      await deps.updateStatus(visit.id, 'synced', attempts, null);
      return true;
    } catch (error) {
      // If only the "synced" write failed, the visit is sent again and the server ignores it.
      const message = error instanceof Error ? error.message : String(error);
      await deps.updateStatus(visit.id, 'failed', attempts, message);
      return false;
    }
  }

  async function waitToRetry(ms: number) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      endWait = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    endWait = null;
  }

  return { sync };
}

/** Without this, one request that never answers would block every later sync. */
async function withTimeout(request: Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('No reply from the server')), SEND_TIMEOUT_MS);
  });
  try {
    await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
