export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed';

export type Outcome = 'order_placed' | 'no_order' | 'closed' | 'follow_up';

export const OUTCOME_LABELS: Record<Outcome, string> = {
  order_placed: 'Order placed',
  no_order: 'No order',
  closed: 'Shop closed',
  follow_up: 'Follow up',
};

export interface Visit {
  id: string; // UUID created on the phone, so resending is always safe
  shopName: string;
  outcome: Outcome;
  note: string;
  createdAt: string; // UTC, ISO 8601
  status: SyncStatus;
  attempts: number; // times sent so far
  lastError: string | null;
}
