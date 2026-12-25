import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { AppState } from 'react-native';

import { listUnsyncedVisits, resetSyncingToPending, updateStatus } from '@/db/visits';

import { createFakeApi } from './fakeApi';
import { createSyncEngine } from './syncEngine';

/**
 * True on mobile data or Wi-Fi with internet. Wi-Fi can be connected without internet, so both
 * values matter. `isInternetReachable` is null until the phone has checked.
 */
function isOnline({ isConnected, isInternetReachable }: NetInfoState) {
  return isConnected === true && isInternetReachable !== false;
}

const api = createFakeApi(async () => isOnline(await NetInfo.fetch()));

const engine = createSyncEngine({
  listUnsyncedVisits,
  updateStatus,
  resetSyncingToPending,
  sendVisit: api.sendVisit,
});

/** Starts a sync in the background. Visits stay in SQLite whatever happens. */
export function syncNow() {
  engine.sync();
}

/** Syncs on launch, on return to the foreground and on reconnect. Returns a stop function. */
export function startSync() {
  syncNow();

  const appState = AppState.addEventListener('change', (next) => {
    if (next === 'active') syncNow();
  });

  let wasOnline = true; // so the first report, sent right away, does not sync twice
  const unsubscribe = NetInfo.addEventListener((state) => {
    const online = isOnline(state);
    if (online && !wasOnline) syncNow();
    wasOnline = online;
  });

  return () => {
    appState.remove();
    unsubscribe();
  };
}
