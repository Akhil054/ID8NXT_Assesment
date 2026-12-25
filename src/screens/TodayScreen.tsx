import { useEffect, useState } from 'react';
import { AppState, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { countUnsyncedVisits, listTodaysVisits, onVisitsChanged } from '@/db/visits';
import { syncNow } from '@/sync/startSync';
import { OUTCOME_LABELS, type SyncStatus, type Visit } from '@/visits/types';

const BADGES: Record<SyncStatus, { label: string; color: string; backgroundColor: string }> = {
  pending: { label: 'Pending', color: '#7a4a00', backgroundColor: '#fff0cc' },
  syncing: { label: 'Syncing…', color: '#1e40af', backgroundColor: '#dfe8ff' },
  synced: { label: 'Synced', color: '#14612f', backgroundColor: '#d9f5e3' },
  failed: { label: 'Failed', color: '#a11616', backgroundColor: '#fde2e2' },
};

export function TodayScreen({ onLogVisit }: { onLogVisit: () => void }) {
  const { visits, unsyncedCount, loadFailed } = useTodaysVisits();

  return (
    <SafeAreaView style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        Today&apos;s visits
      </Text>
      <UnsyncedBar count={unsyncedCount} />
      {loadFailed && <Text style={styles.message}>Could not load visits.</Text>}
      <FlatList
        data={visits}
        keyExtractor={(visit) => visit.id}
        renderItem={({ item }) => <VisitRow visit={item} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          // `visits` is undefined until the first load, so this does not flash on opening.
          visits && <Text style={styles.message}>No visits yet today. Log your first one below.</Text>
        }
      />
      <Pressable accessibilityRole="button" style={styles.logButton} onPress={onLogVisit}>
        <Text style={styles.logButtonText}>Log a visit</Text>
      </Pressable>
    </SafeAreaView>
  );
}

/** Counts visits from every day, so Retry also covers ones that are not in today's list. */
function UnsyncedBar({ count }: { count: number }) {
  if (count === 0) return null;

  return (
    <View style={styles.bar}>
      <Text style={styles.barText}>
        {count} {count === 1 ? 'visit' : 'visits'} not synced
      </Text>
      <Pressable accessibilityRole="button" hitSlop={12} onPress={syncNow}>
        <Text style={styles.retry}>Retry</Text>
      </Pressable>
    </View>
  );
}

function VisitRow({ visit }: { visit: Visit }) {
  const { label, color, backgroundColor } = BADGES[visit.status];
  const time = new Date(visit.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.shopName}>{visit.shopName}</Text>
        <Text style={styles.details}>
          {OUTCOME_LABELS[visit.outcome]} · {time}
        </Text>
        {visit.note !== '' && <Text style={styles.details}>{visit.note}</Text>}
        {visit.status === 'failed' && <Text style={styles.error}>{visit.lastError}</Text>}
      </View>
      <Text style={[styles.badge, { color, backgroundColor }]}>{label}</Text>
    </View>
  );
}

function useTodaysVisits() {
  const [visits, setVisits] = useState<Visit[]>();
  const [unsyncedCount, setUnsyncedCount] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let latestLoad = 0;

    async function load() {
      const thisLoad = ++latestLoad;
      try {
        const [today, unsynced] = await Promise.all([listTodaysVisits(), countUnsyncedVisits()]);
        if (thisLoad !== latestLoad) return; // a newer load has already started
        setVisits(today);
        setUnsyncedCount(unsynced);
        setLoadFailed(false);
      } catch (error) {
        console.error('Could not load visits', error);
        if (thisLoad !== latestLoad) return;
        setLoadFailed(true);
      }
    }

    load();
    const unsubscribe = onVisitsChanged(load);
    // Reload when the app is reopened, in case the day has changed.
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') load();
    });

    return () => {
      latestLoad = -1;
      unsubscribe();
      appState.remove();
    };
  }, []);

  return { visits, unsyncedCount, loadFailed };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f4f5f7' },
  title: { padding: 16, fontSize: 26, fontWeight: '700', color: '#16181d' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#c4c9d2',
    backgroundColor: '#fff',
  },
  barText: { fontSize: 16, color: '#16181d' },
  retry: { fontSize: 16, fontWeight: '600', color: '#1d4ed8' },
  list: { padding: 16, gap: 12 },
  message: { marginTop: 32, textAlign: 'center', color: '#5b6270', fontSize: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 16,
    borderRadius: 10,
    backgroundColor: '#fff',
  },
  rowMain: { flex: 1, gap: 4 },
  shopName: { fontSize: 17, fontWeight: '600', color: '#16181d' },
  details: { fontSize: 14, color: '#5b6270' },
  error: { fontSize: 14, color: '#a11616' },
  badge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    overflow: 'hidden',
    fontSize: 13,
    fontWeight: '600',
  },
  logButton: { margin: 16, padding: 16, borderRadius: 10, backgroundColor: '#1d4ed8' },
  logButtonText: { color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
});
