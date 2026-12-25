import type { SyncStatus, Visit } from '@/visits/types';

import { createFakeApi } from './fakeApi';
import { createSyncEngine, RETRY_DELAYS_MS, SEND_TIMEOUT_MS } from './syncEngine';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function makeVisit(id: string, status: SyncStatus = 'pending'): Visit {
  return {
    id,
    shopName: 'Shop',
    outcome: 'no_order',
    note: '',
    createdAt: '2026-01-01T09:00:00.000Z',
    status,
    attempts: 0,
    lastError: null,
  };
}

/** The real engine and fake API, with an array in place of SQLite. */
function setup(...visits: Visit[]) {
  const network = { online: true };
  const database: { failNext?: SyncStatus } = {}; // makes the next write of this status fail
  const api = createFakeApi(async () => network.online);
  const sendVisit = jest.fn(api.sendVisit);

  const resetSyncingToPending = jest.fn(async () => {
    for (const visit of visits) if (visit.status === 'syncing') visit.status = 'pending';
  });

  const engine = createSyncEngine({
    listUnsyncedVisits: async () =>
      visits.filter((visit) => visit.status !== 'synced').map((visit) => ({ ...visit })),
    updateStatus: async (id, status, attempts, lastError) => {
      if (database.failNext === status) {
        database.failNext = undefined;
        throw new Error('Database error');
      }
      Object.assign(visits.find((visit) => visit.id === id)!, { status, attempts, lastError });
    },
    resetSyncingToPending,
    sendVisit,
  });

  const sentIds = () => sendVisit.mock.calls.map(([visit]) => visit.id);
  return { engine, visits, network, database, api, sendVisit, sentIds, resetSyncingToPending };
}

const passTime = (ms: number) => jest.advanceTimersByTimeAsync(ms);

test('fails, then succeeds on retry', async () => {
  const { engine, visits, network } = setup(makeVisit('a'));
  network.online = false;

  engine.sync();
  await passTime(1000);
  expect(visits[0]).toMatchObject({ status: 'failed', attempts: 1, lastError: 'No connection' });

  network.online = true;
  await passTime(RETRY_DELAYS_MS[0] + 1000);
  expect(visits[0]).toMatchObject({ status: 'synced', attempts: 2, lastError: null });
});

test('creates no duplicate when the server saves but the reply is lost', async () => {
  const { engine, visits, network, api, sentIds } = setup(makeVisit('a'));

  engine.sync();
  await passTime(400); // the request has arrived, the reply has not
  expect(api.stored.size).toBe(1);
  network.online = false;
  await passTime(600);
  expect(visits[0].status).toBe('failed');

  network.online = true;
  await passTime(RETRY_DELAYS_MS[0] + 1000);
  expect(sentIds()).toEqual(['a', 'a']);
  expect(api.stored.size).toBe(1);
  expect(visits[0].status).toBe('synced');
});

test('recovers a visit stuck in syncing on launch', async () => {
  const stuck = makeVisit('a', 'syncing');
  const { engine, visits, sentIds, resetSyncingToPending } = setup(stuck);

  engine.sync();
  await passTime(1000);

  expect(resetSyncingToPending).toHaveBeenCalledTimes(1);
  expect(sentIds()).toEqual(['a']);
  expect(visits[0].status).toBe('synced');
});

test('two simultaneous sync calls send each visit once', async () => {
  const { engine, visits, sentIds } = setup(makeVisit('a'), makeVisit('b'));

  const both = Promise.all([engine.sync(), engine.sync()]);
  await passTime(5000);
  await both;

  expect(sentIds()).toEqual(['a', 'b']);
  expect(visits.map((visit) => visit.status)).toEqual(['synced', 'synced']);
});

test('sends a visit that was added during a run', async () => {
  const { engine, visits, sentIds } = setup(makeVisit('a'));

  engine.sync();
  await passTime(100);
  visits.push(makeVisit('b'));
  engine.sync();
  await passTime(5000);

  expect(sentIds()).toEqual(['a', 'b']);
});

test('stops after the last retry until the next trigger', async () => {
  const { engine, visits, network, sentIds } = setup(makeVisit('a'));
  network.online = false;

  engine.sync();
  await passTime(600_000);
  expect(sentIds()).toHaveLength(1 + RETRY_DELAYS_MS.length);
  expect(visits[0].status).toBe('failed');

  network.online = true;
  engine.sync();
  await passTime(1000);
  expect(visits[0].status).toBe('synced');
});

test('a request that never answers does not block other visits', async () => {
  const { engine, visits, sendVisit, sentIds } = setup(makeVisit('a'), makeVisit('b'));
  sendVisit.mockImplementationOnce(() => new Promise(() => {}));

  engine.sync();
  await passTime(SEND_TIMEOUT_MS + 1000);
  expect(visits.map((visit) => visit.status)).toEqual(['failed', 'synced']);

  await passTime(RETRY_DELAYS_MS[0] + 1000);
  expect(sentIds()).toEqual(['a', 'b', 'a']);
  expect(visits[0].status).toBe('synced');
});

test('a failed database write is retried without creating a duplicate', async () => {
  const { engine, visits, database, api } = setup(makeVisit('a'), makeVisit('b'));
  database.failNext = 'synced';

  engine.sync();
  await passTime(RETRY_DELAYS_MS[0] + 5000);

  expect(visits.map((visit) => visit.status)).toEqual(['synced', 'synced']);
  expect(api.stored.size).toBe(2);
});
