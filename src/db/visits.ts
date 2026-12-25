import { openDatabaseSync } from 'expo-sqlite';

import type { Outcome, SyncStatus, Visit } from '@/visits/types';

// All SQLite code lives in this file.

const db = openDatabaseSync('visits.db');

db.execSync(`
  CREATE TABLE IF NOT EXISTS visits (
    id TEXT PRIMARY KEY NOT NULL,
    shopName TEXT NOT NULL,
    outcome TEXT NOT NULL,
    note TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    status TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    lastError TEXT
  );
`);

const listeners = new Set<() => void>();

export function onVisitsChanged(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyChanged() {
  listeners.forEach((listener) => listener());
}

/** Saving the same ID twice keeps one visit, so a repeated Save cannot create a duplicate. */
export async function addVisit(input: {
  id: string;
  shopName: string;
  outcome: Outcome;
  note: string;
}) {
  await db.runAsync(
    `INSERT INTO visits (id, shopName, outcome, note, createdAt, status) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO NOTHING`,
    [
      input.id,
      input.shopName,
      input.outcome,
      input.note,
      new Date().toISOString(),
      'pending' satisfies SyncStatus,
    ]
  );
  notifyChanged();
}

/** Visits from today, by the phone's local day, newest first. */
export async function listTodaysVisits() {
  const { start, end } = localDayInUtc();
  return db.getAllAsync<Visit>(
    'SELECT * FROM visits WHERE createdAt >= ? AND createdAt < ? ORDER BY createdAt DESC',
    [start, end]
  );
}

/** Every visit that still has to reach the server, from any day, oldest first. */
export async function listUnsyncedVisits() {
  return db.getAllAsync<Visit>('SELECT * FROM visits WHERE status != ? ORDER BY createdAt', [
    'synced' satisfies SyncStatus,
  ]);
}

/** How many visits still have to reach the server, from any day. */
export async function countUnsyncedVisits() {
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM visits WHERE status != ?',
    ['synced' satisfies SyncStatus]
  );
  return row?.count ?? 0;
}

export async function updateStatus(
  id: string,
  status: SyncStatus,
  attempts: number,
  lastError: string | null
) {
  await db.runAsync('UPDATE visits SET status = ?, attempts = ?, lastError = ? WHERE id = ?', [
    status,
    attempts,
    lastError,
    id,
  ]);
  notifyChanged();
}

/** If the app was killed while sending, those visits are still marked "syncing". */
export async function resetSyncingToPending() {
  await db.runAsync('UPDATE visits SET status = ? WHERE status = ?', [
    'pending' satisfies SyncStatus,
    'syncing' satisfies SyncStatus,
  ]);
  notifyChanged();
}

/**
 * Local midnight to the next local midnight, as UTC ISO strings.
 * toISOString() always has the same format, so comparing the text compares the times.
 */
function localDayInUtc() {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const start = midnight.toISOString();
  midnight.setDate(midnight.getDate() + 1);
  return { start, end: midnight.toISOString() };
}
