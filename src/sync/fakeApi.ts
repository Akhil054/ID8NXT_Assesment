import type { Visit } from '@/visits/types';

const DELAY_MS = 300; // each way

export function createFakeApi(isOnline: () => Promise<boolean>) {
  const stored = new Map<string, Visit>(); // in memory only: empty again after a restart

  async function sendVisit(visit: Visit) {
    await delay();
    if (!(await isOnline())) throw new Error('No connection');

    if (!stored.has(visit.id)) stored.set(visit.id, visit);

    await delay();
    if (!(await isOnline())) throw new Error('Connection lost before the reply');
  }

  return { sendVisit, stored };
}

function delay() {
  return new Promise((resolve) => setTimeout(resolve, DELAY_MS));
}
