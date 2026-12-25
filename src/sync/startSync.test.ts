import NetInfo from '@react-native-community/netinfo';

import type { Visit } from '@/visits/types';

import { startSync } from './startSync';


const mockVisit = { id: 'a', status: 'pending', attempts: 0, lastError: null } as Visit;

jest.mock('@/db/visits', () => ({
  listUnsyncedVisits: async () => (mockVisit.status === 'synced' ? [] : [{ ...mockVisit }]),
  updateStatus: async (_id: string, status: string, attempts: number, lastError: string | null) => {
    Object.assign(mockVisit, { status, attempts, lastError });
  },
  resetSyncingToPending: async () => {},
}));

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { fetch: jest.fn(), addEventListener: jest.fn(() => () => {}) },
}));

const NO_SIGNAL = { isConnected: false, isInternetReachable: false };
const WIFI_WITHOUT_INTERNET = { isConnected: true, isInternetReachable: false };
const ONLINE = { isConnected: true, isInternetReachable: true };

function setNetwork(state: typeof ONLINE) {
  jest.mocked(NetInfo.fetch).mockResolvedValue(state as never);
  const listener = jest.mocked(NetInfo.addEventListener).mock.calls[0]?.[0];
  listener?.(state as never);
}

test('syncs by itself when the internet comes back', async () => {
  jest.useFakeTimers();
  setNetwork(NO_SIGNAL);
  const stop = startSync();

  await jest.advanceTimersByTimeAsync(600_000); 
  expect(mockVisit).toMatchObject({ status: 'failed', lastError: 'No connection' });
  const attempts = mockVisit.attempts;

  setNetwork(NO_SIGNAL);
  setNetwork(WIFI_WITHOUT_INTERNET);
  await jest.advanceTimersByTimeAsync(5000);
  expect(mockVisit.attempts).toBe(attempts);

  setNetwork(ONLINE);
  await jest.advanceTimersByTimeAsync(1000);
  expect(mockVisit.status).toBe('synced');

  stop();
  jest.useRealTimers();
});
